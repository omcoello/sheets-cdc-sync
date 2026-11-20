import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessStatus, type ProcessQueue } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { RetentionCleanupDetails } from "../../types/queue/process-details.types";

/**
 * Removes what has outlived its purpose.
 *
 * Several tables grow without anybody deciding to grow them, and each of them
 * is bounded by a different question:
 *
 * - **`resilientmq_metric_events`** is one row per publish, confirm and claim.
 *   It is written outside the message path so it never slows anything down, but
 *   nothing else bounds it.
 * - **`resilientmq_inbox_events`** and **`resilientmq_outbox_events`** each
 *   record that a message was applied or published; nothing reads either
 *   again once that has happened.
 * - **`process_queue`** rows that reached an end are read by nothing once the
 *   work is over, and rows that never will — stranded by a dead replica, or
 *   parked behind a dependency that never arrives — are read by nothing either,
 *   just later.
 * - **`webservice_log`** is one row per remote call.
 *
 * Deletes are bounded per pass rather than run to completion. A sweep that holds
 * a worker for as long as the table is large is a worker doing nothing else, and
 * the next pass finds whatever this one left.
 */
@Injectable()
export class RetentionCleanupProcessor implements ProcessRunner {
    private readonly logger = new Logger(RetentionCleanupProcessor.name);

    /** Milliseconds in a day, for turning the configured days into a window. */
    private static readonly A_DAY_MS = 24 * 60 * 60 * 1000;

    /**
     * How recently a `PROCESSING` row must have been touched to count as work
     * a worker is holding right now rather than work a dead replica left
     * behind.
     */
    private static readonly HELD_RECENTLY_MS = 900_000;

    /** How many rows one pass removes. */
    private readonly batchSize: number;

    /** How long the metrics of the message store are kept. */
    private readonly metricDays: number;

    /** How long a consumed inbox row or a published outbox row is kept. */
    private readonly eventDays: number;

    /** How long a queue row is kept whatever its state. */
    private readonly processQueueDays: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
    ) {
        this.batchSize = config.getOrThrow<number>("RETENTION_BATCH_SIZE");
        this.metricDays = config.getOrThrow<number>("RETENTION_METRIC_DAYS");
        this.eventDays = config.getOrThrow<number>("RETENTION_EVENT_DAYS");
        this.processQueueDays = config.getOrThrow<number>("RETENTION_PROCESS_QUEUE_DAYS");
    }

    /**
     * Sweeps one target.
     *
     * @param process - The claimed process.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const details = process.details as unknown as RetentionCleanupDetails;

        const removed = await this.sweep(details.target);

        if (removed > 0) {
            this.logger.log(`Removed ${removed} row(s) of ${details.target}`);
        }

        return { id: process.id, result: "succeeded", reason: `removed ${removed}` };
    }

    /**
     * Removes one batch of whatever the target names.
     *
     * @param target - What is being swept.
     * @returns How many rows went.
     */
    private async sweep(target: RetentionCleanupDetails["target"]): Promise<number> {
        switch (target) {
            case "metric_event":
                return await this.sweepMetrics();
            case "received_event":
                return await this.sweepReceivedEvents();
            case "published_event":
                return await this.sweepPublishedEvents();
            case "finished_process":
                return await this.sweepFinishedProcesses();
            case "stale_process":
                return await this.sweepStaleProcesses();
            case "webservice_log":
                return await this.sweepWebserviceLogs();
            default:
                return 0;
        }
    }

    /**
     * Removes the metrics past their window.
     *
     * @returns How many metrics went.
     */
    private async sweepMetrics(): Promise<number> {
        const before = this.daysAgo(this.metricDays);

        const old = await this.prisma.resilientMqMetricEvent.findMany({
            where: { timestamp: { lte: before } },
            select: { id: true },
            take: this.batchSize,
        });

        if (old.length === 0) return 0;

        const { count } = await this.prisma.resilientMqMetricEvent.deleteMany({
            where: { id: { in: old.map((row) => row.id) } },
        });

        return count;
    }

    /**
     * Removes consumed inbox rows past the retention window.
     *
     * @returns How many rows went.
     */
    private async sweepReceivedEvents(): Promise<number> {
        return await this.sweepByCreatedAt(this.prisma.resilientMqInboxEvent, this.daysAgo(this.eventDays));
    }

    /**
     * Removes published outbox rows past the retention window.
     *
     * @returns How many rows went.
     */
    private async sweepPublishedEvents(): Promise<number> {
        return await this.sweepByCreatedAt(this.prisma.resilientMqOutboxEvent, this.daysAgo(this.eventDays));
    }

    /**
     * Removes queue work that has reached an end.
     *
     * Work still coming — `PENDING`/`RETRYING`/`PROCESSING` — is never touched
     * here, whatever its age: work can sit pending behind a
     * scheduled instant for a while, and this is not the sweep that decides
     * when that is too long. See {@link sweepStaleProcesses} for that.
     *
     * @returns How many rows went.
     */
    private async sweepFinishedProcesses(): Promise<number> {
        const before = this.daysAgo(this.eventDays);
        const finished = {
            status: {
                in: [
                    ProcessStatus.COMPLETED,
                    ProcessStatus.CANCELED,
                    ProcessStatus.FAILED,
                    ProcessStatus.MISSING_INFORMATION,
                    ProcessStatus.SKIPPED,
                ],
            },
            createdAt: { lte: before },
        };

        const old = await this.prisma.processQueue.findMany({
            where: finished,
            select: { id: true },
            take: this.batchSize,
        });

        if (old.length === 0) return 0;

        const { count } = await this.prisma.processQueue.deleteMany({
            where: { id: { in: old.map((row) => row.id) } },
        });

        return count;
    }

    /**
     * Removes queue rows past their age limit, whatever state they are left in.
     *
     * The sweep above only removes work that reached an end. This is the one
     * that removes what never will: work parked behind a dependency that never
     * arrives, or stranded by a replica that died mid-claim. A `PROCESSING` row
     * touched recently is left alone — the heartbeat says a worker is on it,
     * and deleting it would pull the row out from under a write still going.
     *
     * @returns How many rows went.
     */
    private async sweepStaleProcesses(): Promise<number> {
        const before = this.daysAgo(this.processQueueDays);
        const heldRecently = new Date(Date.now() - RetentionCleanupProcessor.HELD_RECENTLY_MS);

        const old = await this.prisma.processQueue.findMany({
            where: {
                createdAt: { lte: before },
                NOT: { status: ProcessStatus.PROCESSING, updatedAt: { gte: heldRecently } },
            },
            select: { id: true },
            take: this.batchSize,
        });

        if (old.length === 0) return 0;

        const { count } = await this.prisma.processQueue.deleteMany({
            where: { id: { in: old.map((row) => row.id) } },
        });

        return count;
    }

    /**
     * Removes remote call audit rows past the retention window.
     *
     * @returns How many rows went.
     */
    private async sweepWebserviceLogs(): Promise<number> {
        return await this.sweepByCreatedAt(this.prisma.webserviceLog, this.daysAgo(this.eventDays));
    }

    /**
     * Removes rows of a delegate created before an instant, one batch.
     *
     * @param delegate - The Prisma delegate to sweep.
     * @param before - Rows created at or before this instant go.
     * @returns How many rows went.
     */
    private async sweepByCreatedAt(
        delegate: {
            findMany(args: unknown): Promise<Array<{ id: string | number }>>;
            deleteMany(args: unknown): Promise<{ count: number }>;
        },
        before: Date,
    ): Promise<number> {
        const old = await delegate.findMany({
            where: { createdAt: { lte: before } },
            select: { id: true },
            take: this.batchSize,
        });

        if (old.length === 0) return 0;

        const { count } = await delegate.deleteMany({
            where: { id: { in: old.map((row) => row.id) } },
        });

        return count;
    }

    /**
     * The instant a number of days ago.
     *
     * @param days - How many days back.
     * @returns That instant.
     */
    private daysAgo(days: number): Date {
        return new Date(Date.now() - days * RetentionCleanupProcessor.A_DAY_MS);
    }
}
