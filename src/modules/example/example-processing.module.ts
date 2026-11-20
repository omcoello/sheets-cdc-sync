import { Module } from "@nestjs/common";
import { QueueModule } from "../queue/queue.module";
import { OutboxModule } from "../outbox/outbox.module";
import { MailModule } from "../mail/mail.module";
import { ExampleModule } from "./example.module";
import { ExampleProcessor } from "./processors/example.processor";
import { ExampleWorker } from "./example.worker";

/**
 * The worker side of the example capability: its processor and its worker loop.
 *
 * Only the `example` worker runtime loads it, because it is the only one that
 * sends mail and writes announcements from queued work.
 */
@Module({
    imports: [QueueModule, ExampleModule, OutboxModule, MailModule],
    providers: [ExampleProcessor, ExampleWorker],
    exports: [ExampleWorker],
})
export class ExampleProcessingModule {}
