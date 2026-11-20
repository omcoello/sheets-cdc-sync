/**
 * An answer a source gave with a status of its own.
 *
 * Kept apart from a request that never arrived, because only one of the two
 * says anything about whether asking again is worth it.
 */
export class SourceRefusal extends Error {
    public readonly status: number;

    /** What `Retry-After` asked for, in milliseconds, when it asked for anything. */
    public readonly retryAfterMs: number | null;

    public constructor(message: string, status: number, retryAfter: string | null) {
        super(message);

        this.name = "SourceRefusal";
        this.status = status;
        this.retryAfterMs = SourceRefusal.millisecondsOf(retryAfter);
    }

    /**
     * Reads `Retry-After`, which is either seconds or a date.
     *
     * @param retryAfter - The header, when there was one.
     * @returns Milliseconds to wait, or null when it said nothing usable.
     */
    private static millisecondsOf(retryAfter: string | null): number | null {
        if (!retryAfter) return null;

        const seconds = Number(retryAfter);

        if (!Number.isNaN(seconds)) return Math.max(0, seconds * 1000);

        const instant = new Date(retryAfter).getTime();

        return Number.isNaN(instant) ? null : Math.max(0, instant - Date.now());
    }
}
