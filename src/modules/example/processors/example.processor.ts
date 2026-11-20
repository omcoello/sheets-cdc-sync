import { Injectable } from "@nestjs/common";
import type { ProcessQueue } from "@prisma/client";
import { runTransaction } from "@didactika/prisma-entity";
import { ExampleService } from "../example.service";
import { ExampleProcessedAnnouncer } from "../../outbox/example-processed.announcer";
import { ExampleNoticeService } from "../../mail/example-notice.service";
import type { ProcessOutcome, ProcessRunner } from "../../../types/queue/process-queue.types";
import type { ExampleProcessDetails } from "../../../types/queue/process-details.types";

/**
 * Processes one example: the template for a unit of background work.
 *
 * Every expected ending is returned as an outcome; only an unexpected
 * exception escapes `run()`, and `BaseWorker` records it as failed and retries
 * it until `maxAttempts`.
 *
 * The row is marked processed and the announcement is written into the outbox
 * **in one transaction**, so the two cannot disagree. The mail goes after the
 * commit: a broken SMTP server must not undo, or repeat, the processing.
 */
@Injectable()
export class ExampleProcessor implements ProcessRunner {
    public constructor(
        private readonly examples: ExampleService,
        private readonly announcer: ExampleProcessedAnnouncer,
        private readonly notices: ExampleNoticeService,
    ) {}

    /**
     * Processes one example.
     *
     * @param process - The claimed process.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const details = process.details as unknown as ExampleProcessDetails;
        const example = await this.examples.findByUuid(details.exampleUuid);

        if (!example) {
            return { id: process.id, result: "skipped", reason: `example ${details.exampleUuid} is not held` };
        }

        const processedAt = new Date();

        await runTransaction(async () => {
            await this.examples.markProcessed(example.uuid, processedAt);
            await this.announcer.announce({ ...example, processedAt });
        });

        return await this.notify(process.id, example.uuid, example.name, processedAt);
    }

    /**
     * Sends the notice, turning a mail failure into a documented outcome.
     *
     * The processing has already committed, so a failure here is reported on
     * the row rather than retried: a retry would process and announce again.
     *
     * @param id - The process.
     * @param exampleUuid - The example.
     * @param exampleName - Its name.
     * @param processedAt - When it was processed.
     * @returns `succeeded`, with the reason the notice was not sent when it was not.
     */
    private async notify(
        id: number,
        exampleUuid: string,
        exampleName: string,
        processedAt: Date,
    ): Promise<ProcessOutcome> {
        try {
            const sent = await this.notices.send({ exampleUuid, exampleName, processedAt });

            return { id, result: "succeeded", reason: sent ? undefined : "this deployment sends no mail" };
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);

            return { id, result: "succeeded", reason: `processed; the notice was not sent: ${message}` };
        }
    }
}
