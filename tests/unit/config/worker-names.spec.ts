import { describe, expect, it } from "vitest";
import { WORKERS } from "../../../src/modules/queue/workers.registry";
import { ServiceEnvironmentSchema } from "../../../src/config/schemas/service.schema";

/**
 * The names a deployment may ask for exist in two places that the compiler
 * cannot tie together: the keys of a plain object, and the members of a zod
 * enum. Nothing fails to build when they disagree — the environment accepts a
 * name and then the entry point refuses it, which is a container that starts,
 * throws, and restarts for ever. This is the tie.
 */
describe("the workers a deployment may ask for", () => {
    it("are the same in the environment and in the entry point", () => {
        expect(Object.keys(WORKERS).sort())
            .toEqual([...ServiceEnvironmentSchema.WORKER_KINDS].sort());
    });

    it("run retention alongside the example worker rather than on its own", () => {
        expect(WORKERS.example.map((worker) => worker.name)).toEqual(["ExampleWorker", "RetentionWorker"]);
    });
});
