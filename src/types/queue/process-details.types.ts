import type { ProcessType } from "@prisma/client";

/**
 * What a process payload is, and what it is not.
 *
 * It says what the work is about: which record, which target.
 * Whether a process is due, who holds it and what its last error said are
 * columns on the row, because the queue itself reads them and JSON cannot be
 * indexed.
 *
 * @packageDocumentation
 */

/** What every payload may carry, whatever kind of work it is. */
export interface ProcessDetailsBase {
    /**
     * How the last run was classified, when a classifier decided rather than the
     * error speaking for itself. Also carries why work was cancelled.
     */
    lastReason?: string;

    /**
     * How many times the work has come back to wait for something.
     *
     * Waiting costs no attempt, so this is what keeps waiting from being
     * endless: something that is not coming never arrives, and without a count
     * work waiting for a record that will never exist would be retried for
     * ever.
     */
    waits?: number;

    /**
     * Why the work was deliberately not done.
     *
     * Kept apart from lastReason because it is not about a run going one way or
     * another: it is the answer itself, and the one somebody reads when they
     * ask why something was never done.
     */
    skippedReason?: string;
}

/**
 * One example to process.
 *
 * Named by the example's uuid alone: two requests to process the same example
 * while one is still waiting are the same work. `reason` and `requestedBy` say
 * why it was asked for and are deliberately not part of its identity.
 */
export interface ExampleProcessDetails extends ProcessDetailsBase {
    exampleUuid: string;
    /** What asked for it, for when somebody wonders why the row appeared. */
    reason: string;
    /** Who asked for it, when it was asked for by hand (`main.resync.ts`). */
    requestedBy?: string;
}

/** Rows past their retention window. */
export interface RetentionCleanupDetails extends ProcessDetailsBase {
    /** What is being swept. */
    target:
        | "metric_event"
        | "received_event"
        | "published_event"
        | "finished_process"
        | "stale_process"
        | "webservice_log";
}

/**
 * Every shape the payload can take, keyed by the process type.
 *
 * Keeping them in one map is what lets a process be narrowed by its type rather
 * than read as loose JSON.
 */
export interface ProcessDetailsByType {
    [ProcessType.EXAMPLE_PROCESS]: ExampleProcessDetails;
    [ProcessType.RETENTION_CLEANUP]: RetentionCleanupDetails;
}

/** The payload of any process, whatever its type. */
export type ProcessDetails = ProcessDetailsByType[ProcessType];
