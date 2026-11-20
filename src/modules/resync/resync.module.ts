import { Module } from "@nestjs/common";
import { QueueModule } from "../queue/queue.module";
import { ExampleModule } from "../example/example.module";
import { ManualResyncService } from "./manual-resync.service";

/** Queues work again by hand. Loaded only by the resync job. */
@Module({
    imports: [QueueModule, ExampleModule],
    providers: [ManualResyncService],
    exports: [ManualResyncService],
})
export class ResyncModule {}
