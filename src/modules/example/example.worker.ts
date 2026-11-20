import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessType } from "@prisma/client";
import { RoutedWorker } from "../queue/routed.worker";
import { ProcessQueueService } from "../queue/process-queue.service";
import { ExampleProcessor } from "./processors/example.processor";
import type { ProcessRoutes } from "../../types/queue/process-queue.types";

/**
 * `WORKER_TYPE=example` — processes the examples the subscriber and the seed queued.
 *
 * | Process           | Runner                     | At once              | What it does |
 * | ----------------- | -------------------------- | -------------------- | ------------ |
 * | `EXAMPLE_PROCESS` | {@link ExampleProcessor}   | `EXAMPLE_CLAIM_SIZE` | Marks one example processed, announces it and mails the notice. |
 *
 * Claiming, leasing, retrying and shutting down live in `BaseWorker`; a worker
 * only declares its routes and its timings.
 */
@Injectable()
export class ExampleWorker extends RoutedWorker {
    protected readonly name = "example";

    protected readonly routes: ProcessRoutes;

    protected readonly maxAttempts: number;

    protected readonly minIntervalMs: number;

    /** The longest a quiet worker sleeps between passes. */
    protected readonly maxIntervalMs = 30_000;

    public constructor(config: ConfigService, queue: ProcessQueueService, examples: ExampleProcessor) {
        super(queue);

        this.maxAttempts = config.getOrThrow<number>("EXAMPLE_MAX_ATTEMPTS");
        this.minIntervalMs = config.getOrThrow<number>("EXAMPLE_IDLE_DELAY_MS");

        this.routes = {
            [ProcessType.EXAMPLE_PROCESS]: {
                runner: examples,
                concurrency: config.getOrThrow<number>("EXAMPLE_CLAIM_SIZE"),
            },
        };
    }
}
