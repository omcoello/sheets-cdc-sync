import { Injectable, Logger } from "@nestjs/common";
import { ProcessType } from "@prisma/client";
import { ProcessQueueService } from "../queue/process-queue.service";
import { ExampleService } from "../example/example.service";
import type { ResyncRequest } from "../../types/resync/resync-request.types";

/**
 * Queues work again, by hand.
 *
 * Run as a job when something was missed — events lost, data changed in bulk
 * upstream. It only queues; the worker does the work, so the job finishes in
 * seconds whatever the size of the request. Queueing is idempotent, so running
 * it twice queues nothing new while the first run's work is still waiting.
 */
@Injectable()
export class ManualResyncService {
    private readonly logger = new Logger(ManualResyncService.name);

    public constructor(
        private readonly queue: ProcessQueueService,
        private readonly examples: ExampleService,
    ) {}

    /**
     * Queues the processing of the examples asked for.
     *
     * @param request - Which examples, why and who asked.
     * @returns How many were queued.
     */
    public async request(request: ResyncRequest): Promise<number> {
        const uuids = request.exampleUuids === "all" ? await this.examples.allUuids() : request.exampleUuids;

        const queued = await this.queue.enqueueMany(
            ProcessType.EXAMPLE_PROCESS,
            uuids.map((exampleUuid) => ({
                exampleUuid,
                reason: request.reason,
                requestedBy: request.requestedBy,
            })),
        );

        this.logger.log(`Queued ${queued} of ${uuids.length} example(s) for ${request.requestedBy}: ${request.reason}`);

        return queued;
    }
}
