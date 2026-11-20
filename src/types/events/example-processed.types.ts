/**
 * The payload of `<app id>.example_processed`.
 *
 * A published payload is a contract with every consumer downstream, so its
 * fields are `snake_case` and never renamed: a change here is a breaking change
 * for them.
 */
export interface ExampleProcessedPayload {
    /** The identifier of this announcement. */
    uuid: string;
    /** When it was announced. */
    fired_at: Date;
    /** The example it is about. */
    example_uuid: string;
    name: string;
    processed_at: Date;
}
