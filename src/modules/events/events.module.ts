import { Module } from "@nestjs/common";
import { QueueModule } from "../queue/queue.module";
import { ResilientMqModule } from "../resilientmq/resilientmq.module";
import { ExampleModule } from "../example/example.module";
import { EventSubscriberService } from "./event-subscriber.service";
import { EventSubscriptionRegistry } from "./event-subscription.registry";
import { PublishedEventReader } from "./published-event.reader";
import { UpstreamEventSource } from "./sources/upstream.event-source";
import { ExampleCreatedEventHandler } from "./handlers/example-created.event-handler";

/**
 * What arrives on the bus, and what is done with it.
 *
 * Each publisher has a source class saying how it spells its types, each event
 * a handler, and the registry puts the subscriptions together. Handlers reach
 * the capabilities they write to only through those capabilities' modules.
 */
@Module({
    imports: [QueueModule, ResilientMqModule, ExampleModule],
    providers: [
        PublishedEventReader,
        UpstreamEventSource,
        ExampleCreatedEventHandler,
        EventSubscriptionRegistry,
        EventSubscriberService,
    ],
    exports: [PublishedEventReader, ExampleCreatedEventHandler, EventSubscriberService],
})
export class EventsModule {}
