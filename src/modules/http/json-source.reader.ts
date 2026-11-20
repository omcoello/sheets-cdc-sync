import { Logger } from "@nestjs/common";
import pLimit from "p-limit";
import { SourceRefusal } from "./errors/source-refusal.error";
import { SourceSilence } from "./errors/source-silence.error";
import type { LimitFunction } from "p-limit";
import type { JsonSourceLimits } from "../../types/http/json-source.types";

/**
 * Asks a service outside this one for json, and keeps asking when that is what
 * the answer deserves.
 *
 * One of these per source rather than one for all of them: the number of
 * requests in flight is what a source is protected by, and sharing that number
 * between two sources would let a slow one hold up the other.
 *
 * A refusal that says when to come back is obeyed. A 429 carrying `Retry-After`
 * is answered at the instant it names, and anything else worth trying again
 * backs off exponentially with jitter, because failures arrive in batches and
 * without jitter every waiter wakes at once.
 */
export class JsonSourceReader {
    /** The longest a backoff waits, however many attempts have failed. */
    private static readonly LONGEST_WAIT_MS = 30_000;

    /** Where the backoff starts when the source answered something. */
    private static readonly WAIT_AFTER_REFUSAL_MS = 500;

    /** Where it starts when the source did not answer at all. */
    private static readonly WAIT_AFTER_SILENCE_MS = 4_000;

    private readonly logger: Logger;

    private readonly limits: JsonSourceLimits;

    /** How many requests may be in flight at once, shared by the whole process. */
    private readonly inFlight: LimitFunction;

    public constructor(private readonly source: string, limits: JsonSourceLimits) {
        this.logger = new Logger(`${source} reader`);
        this.limits = limits;
        this.inFlight = pLimit(limits.maxConcurrency);
    }

    /**
     * Requests one address, trying again when the answer says it is worth it.
     *
     * @param url - The address to request.
     * @returns The body of the answer.
     * @throws Error when the source refuses for good, or keeps refusing.
     */
    public async get<TAnswer>(url: string): Promise<TAnswer> {
        return await this.inFlight(() => this.keepAsking<TAnswer>(url));
    }

    /**
     * Asks for one address until it answers or until the attempts run out.
     *
     * @param url - The address to request.
     * @returns The body of the answer.
     * @throws Error when the source refuses for good, or keeps refusing.
     */
    private async keepAsking<TAnswer>(url: string): Promise<TAnswer> {
        let lastError: Error = new Error(`${this.source} never answered ${url}`);

        for (let attempt = 1; attempt <= this.limits.maxAttempts; attempt++) {
            try {
                return await this.askOnce<TAnswer>(url);
            } catch (error) {
                lastError = error instanceof Error ? error : new Error(String(error));

                if (!this.isWorthRetrying(lastError) || attempt === this.limits.maxAttempts) {
                    throw lastError;
                }

                const wait = this.waitFor(lastError, attempt);

                this.logger.warn(
                    `${lastError.message}. Trying again in ${wait}ms `
                    + `(${attempt}/${this.limits.maxAttempts})`,
                );

                await new Promise((resolve) => { setTimeout(resolve, wait); });
            }
        }

        throw lastError;
    }

    /**
     * Requests one address, once.
     *
     * @param url - The address to request.
     * @returns The body of the answer.
     * @throws SourceRefusal when the source answers with a status of its own,
     *         and SourceSilence when the request never got that far.
     */
    private async askOnce<TAnswer>(url: string): Promise<TAnswer> {
        const askedAt = Date.now();
        const answer = await this.fetchOrSayWhy(url, askedAt);

        if (!answer.ok) {
            throw new SourceRefusal(
                `${this.source} answered ${answer.status} for ${url}`,
                answer.status,
                answer.headers.get("retry-after"),
            );
        }

        return await answer.json() as TAnswer;
    }

    /**
     * Makes the request, and says what was being asked when it fails.
     *
     * What `fetch` throws on a timeout is "The operation was aborted due to
     * timeout" and nothing else: no address, no duration. In a campaign of
     * thousands of requests that is a warning nobody can act on, so the
     * failure is given the two facts that make it actionable.
     *
     * @param url - The address to request.
     * @param askedAt - When the attempt started.
     * @returns The answer, whatever its status.
     * @throws SourceSilence when there was no answer at all.
     */
    private async fetchOrSayWhy(url: string, askedAt: number): Promise<Response> {
        try {
            return await fetch(url, {
                headers: { accept: "application/json" },
                signal: AbortSignal.timeout(this.limits.timeoutMs),
            });
        } catch (error) {
            throw new SourceSilence(this.source, url, Date.now() - askedAt, error);
        }
    }

    /**
     * Whether a failure is one that a later attempt might not meet.
     *
     * @param error - What the attempt threw.
     * @returns True when trying again is worth it.
     */
    private isWorthRetrying(error: Error): boolean {
        if (!(error instanceof SourceRefusal)) return true;

        return error.status === 429 || error.status >= 500;
    }

    /**
     * How long to wait before trying again.
     *
     * A refusal that names an instant is obeyed. Anything else backs off
     * exponentially, half of the wait fixed and half of it random, so that a
     * batch of failures does not wake as one and no attempt comes back at
     * once either.
     *
     * A source that ran out of time is waited for far longer than one that
     * refused. A refusal is cheap: it was decided and answered. A timeout
     * means the source is still working on the last request when the next one
     * arrives, and coming back a third of a second later is adding load to
     * something that is already behind.
     *
     * @param error - What the attempt threw.
     * @param attempt - Which attempt just failed, counting from one.
     * @returns Milliseconds to wait.
     */
    private waitFor(error: Error, attempt: number): number {
        if (error instanceof SourceRefusal && error.retryAfterMs !== null) {
            return error.retryAfterMs;
        }

        const base = error instanceof SourceSilence
            ? JsonSourceReader.WAIT_AFTER_SILENCE_MS
            : JsonSourceReader.WAIT_AFTER_REFUSAL_MS;
        const window = Math.min(
            JsonSourceReader.LONGEST_WAIT_MS,
            base * 2 ** (attempt - 1),
        );

        return Math.floor(window / 2 + Math.random() * (window / 2));
    }
}
