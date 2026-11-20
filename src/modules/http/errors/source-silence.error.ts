/**
 * A request that never got an answer at all.
 *
 * A timeout, a refused connection, a socket that died mid-body. Kept apart from
 * a refusal because the two say different things: a refusal is the source
 * having an opinion, and this is the source not being there.
 *
 * It carries the address and how long it waited, because those are the two
 * facts anybody debugging a slow campaign needs and neither of them is in what
 * `fetch` throws: `AbortSignal.timeout` gives "The operation was aborted due to
 * timeout" and nothing else, which names no url and no duration and so cannot
 * be acted on.
 */
export class SourceSilence extends Error {
    /** The address that never answered. */
    public readonly url: string;

    /** How long it was waited for. */
    public readonly waitedMs: number;

    /** Whether the wait ran out, as opposed to the connection failing. */
    public readonly timedOut: boolean;

    public constructor(source: string, url: string, waitedMs: number, cause: unknown) {
        super(SourceSilence.sentence(source, url, waitedMs, cause));

        this.name = "SourceSilence";
        this.url = url;
        this.waitedMs = waitedMs;
        this.timedOut = SourceSilence.isATimeout(cause);
        this.cause = cause;
    }

    /**
     * What the failure reads as in a log.
     *
     * @param source - The service that was asked.
     * @param url - The address that never answered.
     * @param waitedMs - How long it was waited for.
     * @param cause - What the request threw.
     * @returns One sentence naming all of it.
     */
    private static sentence(
        source: string,
        url: string,
        waitedMs: number,
        cause: unknown,
    ): string {
        const what = this.isATimeout(cause)
            ? `did not answer within ${waitedMs}ms`
            : `could not be reached after ${waitedMs}ms`;

        return `${source} ${what}: ${url}`;
    }

    /**
     * Whether the request ran out of time rather than failing outright.
     *
     * @param cause - What the request threw.
     * @returns True when the wait is what ended it.
     */
    private static isATimeout(cause: unknown): boolean {
        return cause instanceof Error && cause.name === "TimeoutError";
    }
}
