import { Injectable, Logger } from "@nestjs/common";
import { JobWebServiceStatus } from "@prisma/client";
import WebserviceLogEntity from "./entities/webservice-log.entity";
import type { WebserviceCallContext } from "../../types/observability/webservice-log.interface";

/** One call waiting to be persisted, and who is waiting to hear it landed. */
interface PendingWebserviceLog {
    entry: {
        webserviceName: string;
        status: JobWebServiceStatus;
        details: Record<string, unknown>;
    };
    resolve: () => void;
}

/**
 * Keeps the trail of what this service asked remote web services for, and how
 * it went.
 *
 * Many web services report a failure inside a 200 body, so a remote that is
 * rate-limiting, or holding a token that expired last week, looks from the
 * outside exactly like one with nothing to give. This trail is what tells
 * those apart: wrap every remote call a processor makes in {@link record}.
 * Import `ObservabilityModule` in the module whose processors call out.
 */
@Injectable()
export class WebserviceLogService {
    private readonly logger = new Logger(WebserviceLogService.name);
    private readonly pending: PendingWebserviceLog[] = [];
    private flushScheduled = false;

    /**
     * Runs a remote call and records it.
     *
     * Wrapped rather than bracketed by hand, so the closing entry cannot be
     * forgotten on an early return and the error is seen here with its class
     * intact. Recording never changes the outcome: a failure to write the
     * trail is reported and swallowed, never thrown in place of the call's own
     * error.
     *
     * What the remote actually answered, not only that it answered. Many report
     * a logical failure inside a 200 as often as they throw one — a refusal
     * looks, without this, identical to an acceptance.
     *
     * @param webserviceName - Remote function being called.
     * @param context - What the call is about.
     * @param call - The call to make. Throw from here — including a logical
     *               refusal the remote answered 200 to — for it to be logged as a
     *               failure; a resolved value is logged as a success.
     * @returns Whatever the call returned.
     * @throws The original error the call threw, untouched.
     */
    public async record<T>(
        webserviceName: string,
        context: WebserviceCallContext,
        call: () => Promise<T>,
    ): Promise<T> {
        const startedAt = Date.now();

        try {
            const result = await call();

            await this.enqueue(webserviceName, JobWebServiceStatus.completed, {
                ...context,
                durationMs: Date.now() - startedAt,
                response: result,
            });

            return result;
        } catch (error) {
            await this.enqueue(webserviceName, JobWebServiceStatus.failed, {
                ...context,
                durationMs: Date.now() - startedAt,
                errorClass: error instanceof Error ? error.constructor.name : typeof error,
                errorMessage: error instanceof Error ? error.message : String(error),
            });

            throw error;
        }
    }

    /**
     * Adds a completed call to the current database batch.
     *
     * @param webserviceName - Remote function being called.
     * @param status - Outcome of the call.
     * @param details - Context and elapsed time.
     * @returns Resolves when the batch has been persisted or reported.
     */
    private enqueue(
        webserviceName: string,
        status: JobWebServiceStatus,
        details: Record<string, unknown>,
    ): Promise<void> {
        return new Promise<void>((resolve) => {
            this.pending.push({ resolve, entry: { webserviceName, status, details } });
            this.scheduleFlush();
        });
    }

    /** Coalesces calls completed in the same turn into one insert. */
    private scheduleFlush(): void {
        if (this.flushScheduled) return;

        this.flushScheduled = true;
        setImmediate(() => void this.flush());
    }

    /** Persists and resolves the pending audit batch. */
    private async flush(): Promise<void> {
        this.flushScheduled = false;
        const batch = this.pending.splice(0);

        if (batch.length === 0) return;

        try {
            await WebserviceLogEntity.createMany(
                batch.map(({ entry }) => entry),
                { parallel: false },
            );
        } catch (error) {
            this.reportOwnFailure(error);
        } finally {
            for (const item of batch) item.resolve();
            if (this.pending.length > 0) this.scheduleFlush();
        }
    }

    /**
     * Reports that the trail itself could not be written.
     *
     * Deliberately not thrown: losing a log entry is worth knowing about, and
     * never worth failing the call over.
     *
     * @param error - What went wrong while writing.
     */
    private reportOwnFailure(error: unknown): void {
        const reason = error instanceof Error ? error.message : String(error);

        this.logger.error(`Could not record a call: ${reason}`);
    }
}
