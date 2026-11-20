import type { Type } from "@nestjs/common";
import { ExampleWorker } from "../example/example.worker";
import { RetentionWorker } from "../retention/retention.worker";
import type { BaseWorker } from "./base.worker";

/**
 * Which worker loops run for each value of `WORKER_TYPE`.
 *
 * | `WORKER_TYPE` | Loops                                              |
 * | ------------- | -------------------------------------------------- |
 * | `example`     | {@link ExampleWorker}, {@link RetentionWorker}     |
 *
 * Each worker's own TSDoc has the table of the process types it runs. A name
 * maps to a list because a loop of its own and a process of its own are two
 * questions: retention polls on its own timing but wakes once in a while for
 * one bulk delete, which is not a container's worth of work, so it rides with
 * another deployment and shares its connection pool.
 *
 * Kept apart from `main.worker.ts` so it can be read without starting anything.
 * The names must agree with `ServiceEnvironmentSchema.WORKER_KINDS`; the
 * compiler cannot check that, so `tests/unit/config/worker-names.spec.ts` does.
 */
export const WORKERS = {
    example: [ExampleWorker, RetentionWorker],
} satisfies Record<string, readonly Type<BaseWorker>[]>;

/** The names a deployment may ask for. */
export type WorkerName = keyof typeof WORKERS;
