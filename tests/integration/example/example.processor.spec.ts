import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ProcessType } from "@prisma/client";
import TestApplicationHelper from "../../helpers/test-application.helper";
import Fixtures from "../../helpers/fixtures.helper";
import { ExampleProcessor } from "../../../src/modules/example/processors/example.processor";
import { ProcessQueueService } from "../../../src/modules/queue/process-queue.service";
import { PrismaService } from "../../../src/database/prisma.service";

const EXAMPLE = "22222222-2222-4222-8222-222222222222";
const A_WORKER = "TestWorker@host#1";

describe("processing an example", () => {
    let processor: ExampleProcessor;
    let queue: ProcessQueueService;
    let prisma: PrismaService;

    beforeAll(async () => {
        await TestApplicationHelper.start();

        processor = TestApplicationHelper.get(ExampleProcessor);
        queue = TestApplicationHelper.get(ProcessQueueService);
        prisma = TestApplicationHelper.get(PrismaService);
    });

    beforeEach(async () => {
        await TestApplicationHelper.reset();
    });

    afterAll(async () => {
        await TestApplicationHelper.stop();
    });

    it("marks it processed and writes its announcement into the outbox", async () => {
        await Fixtures.example(prisma, EXAMPLE);
        await queue.enqueue(ProcessType.EXAMPLE_PROCESS, { exampleUuid: EXAMPLE, reason: "test" });

        const [claimed] = await queue.claim([ProcessType.EXAMPLE_PROCESS], 1, A_WORKER);
        const outcome = await processor.run(claimed);

        expect(outcome.result).toBe("succeeded");
        expect((await prisma.example.findUniqueOrThrow({ where: { uuid: EXAMPLE } })).processedAt).not.toBeNull();
        expect(await prisma.resilientMqOutboxEvent.count({ where: { type: { endsWith: ".example_processed" } } }))
            .toBe(1);
    });

    it("skips an example that is not held, rather than retrying it", async () => {
        await queue.enqueue(ProcessType.EXAMPLE_PROCESS, { exampleUuid: EXAMPLE, reason: "test" });

        const [claimed] = await queue.claim([ProcessType.EXAMPLE_PROCESS], 1, A_WORKER);

        expect((await processor.run(claimed)).result).toBe("skipped");
    });
});
