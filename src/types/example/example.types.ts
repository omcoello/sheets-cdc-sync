/**
 * What became of one example the subscriber was told about.
 *
 * `stale` is the answer to an event older than what is stored: it is
 * discarded rather than overwriting newer data.
 */
export type ExampleRecordOutcome = "created" | "updated" | "stale";

/** What the seed did with one example it was asked to make sure exists. */
export interface ExampleRegistration {
    uuid: string;
    outcome: "created" | "alreadyThere";
}

