import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import RuntimeContext from "./runtime/runtime-context";
import { ManualResyncService } from "./modules/resync/manual-resync.service";

/**
 * `resync` — asks for work to be done again, by hand.
 *
 * Run as a job when something was missed. It queues the work and exits; the
 * worker does it. See "Resynchronising by hand" in the README.
 *
 * @returns Resolves once the work is queued.
 */
async function bootstrap(): Promise<void> {
    const context = await RuntimeContext.create("resync");

    try {
        const config = context.get(ConfigService);

        const queued = await context.get(ManualResyncService).request({
            exampleUuids: config.getOrThrow<readonly string[] | "all">("RESYNC_EXAMPLE_UUIDS"),
            reason: config.getOrThrow<string>("RESYNC_REASON"),
            requestedBy: config.getOrThrow<string>("RESYNC_REQUESTED_BY"),
        });

        Logger.log(`Queued ${queued} example(s)`, "Resync");
    } finally {
        await context.close();
    }
}

RuntimeContext.run("Resync", bootstrap);
