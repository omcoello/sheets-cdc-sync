import { Injectable } from "@nestjs/common";
import type { EventMessage, EventProcessConfig } from "@resilientmq/core";
import { UpstreamEventSource } from "./sources/upstream.event-source";
import { ExampleCreatedEventHandler } from "./handlers/example-created.event-handler";

/**
 * Which events this service listens for, and what answers each of them.
 *
 * The one list of subscriptions. Adding an event is a reader method, a handler
 * and one entry here; a type nobody subscribed to is the worst kind of failure,
 * because everything keeps running and the data quietly stops arriving.
 */
@Injectable()
export class EventSubscriptionRegistry {
    public constructor(
        private readonly upstream: UpstreamEventSource,
        private readonly examplesCreated: ExampleCreatedEventHandler,
    ) {}

    /**
     * Every subscription, ready for the consumer.
     *
     * One entry per event type: the consumer keys them by `type`, so a second
     * entry with the same type would silently replace the first instead of
     * adding a second handler.
     *
     * @returns One entry per event type, with what handles it.
     */
    public build(): EventProcessConfig[] {
        return [
            {
                type: this.upstream.exampleCreatedType,
                handler: (message: EventMessage) => this.examplesCreated.handle(message),
            },
        ];
    }
}
