import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ProcessStatus, ProcessType } from "@prisma/client";
import TestApplicationHelper from "../../helpers/test-application.helper";
import Fixtures from "../../helpers/fixtures.helper";
import { ExampleService } from "../../../src/modules/example/example.service";
import { PrismaService } from "../../../src/database/prisma.service";

const EXAMPLE = "11111111-1111-4111-8111-111111111111";

describe("the example service", () => {
    let examples: ExampleService;
    let prisma: PrismaService;

    beforeAll(async () => {
        await TestApplicationHelper.start();

        examples = TestApplicationHelper.get(ExampleService);
        prisma = TestApplicationHelper.get(PrismaService);
    });

    beforeEach(async () => {
        await TestApplicationHelper.reset();
    });

    afterAll(async () => {
        await TestApplicationHelper.stop();
    });

    it("records an example and queues its processing in the same transaction", async () => {
        const outcome = await examples.record({
            envelope: { uuid: "event-1", firedAt: new Date("2026-02-01T00:00:00Z") },
            exampleUuid: EXAMPLE,
            name: "Recorded",
        });

        expect(outcome).toBe("created");
        expect(await prisma.example.count({ where: { uuid: EXAMPLE } })).toBe(1);
        expect(await prisma.processQueue.count({
            where: { type: ProcessType.EXAMPLE_PROCESS, status: ProcessStatus.PENDING },
        })).toBe(1);
    });

    it("discards an event older than what is stored", async () => {
        await Fixtures.example(prisma, EXAMPLE, new Date("2026-03-01T00:00:00Z"));

        const outcome = await examples.record({
            envelope: { uuid: "event-old", firedAt: new Date("2026-02-01T00:00:00Z") },
            exampleUuid: EXAMPLE,
            name: "Stale",
        });

        expect(outcome).toBe("stale");
        expect((await prisma.example.findUniqueOrThrow({ where: { uuid: EXAMPLE } })).name).not.toBe("Stale");
    });
});
