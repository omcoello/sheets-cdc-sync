import { Injectable, Logger } from "@nestjs/common";
import { ProcessType } from "@prisma/client";
import { runTransaction } from "@didactika/prisma-entity";
import ExampleEntity from "./entities/example.entity";
import { ProcessQueueService } from "../queue/process-queue.service";
import type { IExample } from "../../types/example/entities/example.interface";
import type { ExampleRecordOutcome } from "../../types/example/example.types";
import type { ExampleCreatedEvent } from "../../types/events/event.types";

/**
 * Owns the `example` table: what is held, and what is queued when it changes.
 *
 * The template for a domain service. Event handlers and processors call one
 * method here and nothing else; every write that must succeed or fail together
 * with the work it queues runs in one `runTransaction`, so a row is never saved
 * without the processing it promises.
 */
@Injectable()
export class ExampleService {
    private readonly logger = new Logger(ExampleService.name);

    public constructor(private readonly queue: ProcessQueueService) {}

    /**
     * Applies what the upstream service said about an example.
     *
     * Guarded against stale redelivery: an event older than the one already
     * applied is discarded, because the broker delivers at least once and in
     * no promised order.
     *
     * @param event - The event, already read and validated.
     * @returns What became of it.
     */
    public async record(event: ExampleCreatedEvent): Promise<ExampleRecordOutcome> {
        const stored = await this.findByUuid(event.exampleUuid);

        if (stored && stored.sourceUpdatedAt >= event.envelope.firedAt) {
            this.logger.debug(`Discarded event ${event.envelope.uuid}: example ${event.exampleUuid} is newer`);

            return "stale";
        }

        await runTransaction(async () => {
            await ExampleEntity.upsert({
                uuid: event.exampleUuid,
                name: event.name,
                sourceUpdatedAt: event.envelope.firedAt,
            });

            await this.queue.enqueue(ProcessType.EXAMPLE_PROCESS, {
                exampleUuid: event.exampleUuid,
                reason: `event ${event.envelope.uuid}`,
            });
        });

        return stored ? "updated" : "created";
    }

    /**
     * Writes down that an example was processed.
     *
     * @param uuid - The example.
     * @param processedAt - When it was processed.
     * @returns Resolves once it is written.
     */
    public async markProcessed(uuid: string, processedAt: Date): Promise<void> {
        await ExampleEntity.updateByFilter({ uuid }, { processedAt });
    }

    /**
     * Reads one example by its uuid.
     *
     * @param uuid - The example.
     * @returns The row, or null when it is not held here.
     */
    public async findByUuid(uuid: string): Promise<IExample | null> {
        return await ExampleEntity.findByFilter({ uuid }, { onlyOne: true }) as IExample | null;
    }

    /**
     * Every uuid held, for the resync job.
     *
     * @returns The uuids, in creation order.
     */
    public async allUuids(): Promise<readonly string[]> {
        const rows = await ExampleEntity.findByFilter({}, { orderBy: { id: "asc" } }) as IExample[];

        return rows.map((row) => row.uuid);
    }
}
