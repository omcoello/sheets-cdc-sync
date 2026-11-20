import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ProcessStatus, ProcessType } from "@prisma/client";
import TestApplicationHelper from "../../helpers/test-application.helper";
import { ProcessQueueService } from "../../../src/modules/queue/process-queue.service";
import { PrismaService } from "../../../src/database/prisma.service";

const EXAMPLE = "33333333-3333-4333-8333-333333333333";
const OTHER_EXAMPLE = "44444444-4444-4444-8444-444444444444";
const A_WORKER = "TestWorker@host#1";
const ANOTHER_WORKER = "TestWorker@host#2";

describe("the process queue", () => {
    let queue: ProcessQueueService;
    let prisma: PrismaService;

    beforeAll(async () => {
        await TestApplicationHelper.start();

        queue = TestApplicationHelper.get(ProcessQueueService);
        prisma = TestApplicationHelper.get(PrismaService);
    });

    beforeEach(async () => {
        await TestApplicationHelper.reset();
    });

    afterAll(async () => {
        await TestApplicationHelper.stop();
    });

    it("queues the same work once, whatever reason it is asked for", async () => {
        const first = await queue.enqueue(ProcessType.EXAMPLE_PROCESS, { exampleUuid: EXAMPLE, reason: "one" });
        const second = await queue.enqueue(ProcessType.EXAMPLE_PROCESS, { exampleUuid: EXAMPLE, reason: "two" });

        expect(second.id).toBe(first.id);
        expect(await prisma.processQueue.count()).toBe(1);
    });

    it("collapses duplicates inside a batch", async () => {
        const queued = await queue.enqueueMany(ProcessType.EXAMPLE_PROCESS, [
            { exampleUuid: EXAMPLE, reason: "a" },
            { exampleUuid: EXAMPLE, reason: "b" },
            { exampleUuid: OTHER_EXAMPLE, reason: "c" },
        ]);

        expect(queued).toBe(2);
    });

    it("hands one process to one worker and never to two", async () => {
        await queue.enqueue(ProcessType.EXAMPLE_PROCESS, { exampleUuid: EXAMPLE, reason: "race" });

        const [mine, theirs] = await Promise.all([
            queue.claim([ProcessType.EXAMPLE_PROCESS], 1, A_WORKER),
            queue.claim([ProcessType.EXAMPLE_PROCESS], 1, ANOTHER_WORKER),
        ]);

        expect(mine.length + theirs.length).toBe(1);
    });

    it("releases the dedupe key once the work completed, so it can be asked for again", async () => {
        const first = await queue.enqueue(ProcessType.EXAMPLE_PROCESS, { exampleUuid: EXAMPLE, reason: "one" });

        await queue.claim([ProcessType.EXAMPLE_PROCESS], 1, A_WORKER);
        await queue.saveResults([{ id: first.id!, status: ProcessStatus.COMPLETED, attempts: 1 }]);

        const second = await queue.enqueue(ProcessType.EXAMPLE_PROCESS, { exampleUuid: EXAMPLE, reason: "two" });

        expect(second.id).not.toBe(first.id);
    });
});
