import { Global, Module } from "@nestjs/common";
import { EventStores } from "./event-stores";

/**
 * The event store, shared by everything that reads or writes the queue.
 *
 * Global, and depending on nothing of this service's own, because the two ends
 * that need it sit on opposite sides of the graph: the subscriber fills the
 * inbox, and the announcer — which the state module reaches through the outbox
 * module — fills the outbox. A module either of them imported would close a
 * cycle between them.
 */
@Global()
@Module({
    providers: [EventStores],
    exports: [EventStores],
})
export class ResilientMqModule {}
