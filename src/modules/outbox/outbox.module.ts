import { Module } from "@nestjs/common";
import { ResilientMqModule } from "../resilientmq/resilientmq.module";
import { EventPublisherService } from "./event-publisher.service";
import { ExampleProcessedAnnouncer } from "./example-processed.announcer";

/**
 * What this service announces, and what sends it.
 *
 * The two are apart on purpose: an announcement is written in the transaction
 * that recorded the change, and sending it is a separate pass over a table that
 * may fail as often as it likes.
 */
@Module({
    imports: [ResilientMqModule],
    providers: [ExampleProcessedAnnouncer, EventPublisherService],
    exports: [ExampleProcessedAnnouncer, EventPublisherService],
})
export class OutboxModule {}
