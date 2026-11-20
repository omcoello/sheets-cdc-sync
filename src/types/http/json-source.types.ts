/** How much a source is allowed to be asked of, and how hard. */
export interface JsonSourceLimits {
    /** How long one request may take before it is given up on. */
    timeoutMs: number;
    /** How many times one address is asked for before the failure stands. */
    maxAttempts: number;
    /** How many requests may be in flight at once, shared by the whole process. */
    maxConcurrency: number;
}
