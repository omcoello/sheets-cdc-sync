import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessType } from "@prisma/client";
import { RoutedWorker } from "../queue/routed.worker";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RetentionCleanupProcessor } from "./retention-cleanup.processor";
import type { ProcessRoutes } from "../../types/queue/process-queue.types";
import type { RetentionCleanupDetails } from "../../types/queue/process-details.types";

/**
 * Runs inside `WORKER_TYPE=example` — removes what has outlived its purpose.
 *
 * | Process             | Runner                             | At once | What it does |
 * | ------------------- | ---------------------------------- | ------- | ------------ |
 * | `RETENTION_CLEANUP` | {@link RetentionCleanupProcessor}  | 1       | Bulk-deletes one target past its retention window (see {@link RetentionWorker.TARGETS}). |
 *
 * Every `RETENTION_SWEEP_INTERVAL_MS` it queues one sweep per target. Nothing
 * announces that something expired — time passing is what a waking worker
 * notices.
 *
 * A loop of its own but not a process of its own: a bulk delete competes for
 * Postgres, not for the event loop, and one at a time keeps it to a single
 * connection of the pool it shares with the worker it rides with.
 */
@Injectable()
export class RetentionWorker extends RoutedWorker {
    protected readonly name = "retention";

    protected readonly routes: ProcessRoutes;

    protected readonly maxAttempts = 3;

    /** A minute between passes. Nothing here is in a hurry. */
    protected readonly minIntervalMs = 60_000;

    protected readonly maxIntervalMs = 600_000;

    /** Everything that grows and has to be bounded. */
    private static readonly TARGETS: readonly RetentionCleanupDetails["target"][] = [
        "metric_event",
        "received_event",
        "published_event",
        "finished_process",
        "stale_process",
        "webservice_log",
    ];

    /** How long between sweeps. */
    private readonly sweepIntervalMs: number;

    /** When the last sweep was queued, so the next is not queued before it is due. */
    private lastSweptAt = 0;

    public constructor(
        config: ConfigService,
        queue: ProcessQueueService,
        cleanup: RetentionCleanupProcessor,
    ) {
        super(queue);

        this.sweepIntervalMs = config.getOrThrow<number>("RETENTION_SWEEP_INTERVAL_MS");

        this.routes = {
            [ProcessType.RETENTION_CLEANUP]: { runner: cleanup, concurrency: 1 },
        };
    }

    /**
     * Queues the sweeps, when they are due.
     *
     * The interval is held here rather than trusted to the loop: a pass that
     * completes work does not wait, so queueing sweeps between every pass made
     * each pass feed the next and swept about sixty times more often than
     * intended, paying a second and a half of round trips each time.
     *
     * @returns Resolves once whatever is due is queued.
     */
    protected override async onIdle(): Promise<void> {
        if (Date.now() - this.lastSweptAt < this.sweepIntervalMs) return;

        this.lastSweptAt = Date.now();

        for (const target of RetentionWorker.TARGETS) {
            await this.queue.enqueue(ProcessType.RETENTION_CLEANUP, { target });
        }
    }
}
