import "reflect-metadata";
import { Logger } from "@nestjs/common";
import RuntimeContext from "./runtime/runtime-context";
import { WORKERS, type WorkerName } from "./modules/queue/workers.registry";
import type { BaseWorker } from "./modules/queue/base.worker";

/**
 * Reads which worker deployment this is, and refuses anything else.
 *
 * @returns The requested worker name.
 * @throws Error when `WORKER_TYPE` is missing or names no worker.
 */
function requestedWorker(): WorkerName {
    const requested = process.env.WORKER_TYPE;
    const available = Object.keys(WORKERS).join(", ");

    if (!requested) throw new Error(`WORKER_TYPE is not set. Available workers: ${available}`);

    if (!(requested in WORKERS)) {
        throw new Error(`No worker named ${requested}. Available: ${available}`);
    }

    return requested as WorkerName;
}

/**
 * `example` (and every other worker name) — runs the worker loops of one deployment, chosen by
 * `WORKER_TYPE` through {@link WORKERS}.
 *
 * A deployment per kind of work, so they scale and fail on their own. Where a
 * deployment has several loops they run together, each with its own timings
 * and claims.
 *
 * The framework's shutdown hooks are deliberately not enabled: they would
 * disconnect the database while a worker is still writing back what it just
 * did. Each worker stops itself on the signal, and only once every loop has
 * stopped is the context closed.
 *
 * @returns Resolves when every worker has stopped.
 */
async function bootstrap(): Promise<void> {
    const name = requestedWorker();
    const context = await RuntimeContext.create(name);

    const workers = WORKERS[name].map((worker) => context.get<BaseWorker>(worker));

    await Promise.all(workers.map(async (worker) => await worker.start()));

    Logger.log("Every loop has stopped; closing what is left open", "Worker");

    await context.close();
}

RuntimeContext.run("Worker", bootstrap);
