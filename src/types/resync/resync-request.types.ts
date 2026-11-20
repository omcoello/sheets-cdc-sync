/** What the resync job asks for. */
export interface ResyncRequest {
    /** The examples to process again, or every one held. */
    exampleUuids: readonly string[] | "all";
    /** Why, written on every queued row. */
    reason: string;
    /** Who asked. */
    requestedBy: string;
}
