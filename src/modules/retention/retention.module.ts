import { Module } from "@nestjs/common";
import { QueueModule } from "../queue/queue.module";
import { RetentionCleanupProcessor } from "./retention-cleanup.processor";
import { RetentionWorker } from "./retention.worker";

/**
 * What is removed once nothing is asking about it any more.
 *
 * Loaded by the worker runtime its loop rides with — see {@link RetentionWorker}.
 */
@Module({
    imports: [QueueModule],
    providers: [RetentionCleanupProcessor, RetentionWorker],
    exports: [RetentionWorker],
})
export class RetentionModule {}
