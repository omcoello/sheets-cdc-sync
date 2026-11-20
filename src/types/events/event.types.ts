/** What every event carries, whoever published it. */
export interface PublishedEventEnvelope {
    /** The event itself, for tracing a row back to it. */
    uuid: string;
    /** When it happened, which is what orders it against what is already here. */
    firedAt: Date;
}

/**
 * The event that says an example was created upstream.
 *
 * The template for a consumed event: the envelope, then only the fields this
 * service reads, already validated and typed by `PublishedEventReader`.
 */
export interface ExampleCreatedEvent {
    envelope: PublishedEventEnvelope;
    exampleUuid: string;
    name: string;
}
