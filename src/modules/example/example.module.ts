import { Module } from "@nestjs/common";
import { QueueModule } from "../queue/queue.module";
import { ExampleService } from "./example.service";
import { ExampleRegistrationService } from "./example-registration.service";

/**
 * The example capability: what is held, how it is read and how it is created.
 *
 * Loaded by the subscriber, the seed and the resync job. The worker side lives
 * in {@link ExampleProcessingModule}, so a process that only reads or records
 * examples never builds a mailer or an announcer.
 */
@Module({
    imports: [QueueModule],
    providers: [ExampleService, ExampleRegistrationService],
    exports: [ExampleService, ExampleRegistrationService],
})
export class ExampleModule {}
