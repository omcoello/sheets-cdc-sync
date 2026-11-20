import "reflect-metadata";
import { Logger } from "@nestjs/common";
import RuntimeContext from "./runtime/runtime-context";
import { SheetSyncService } from "./modules/sync/sheet-sync.service";

/**
 * `sync` — pulls the configured Google Sheets, diffs them against Postgres,
 * persists inserts/updates/soft-deletes and audit logs, then exits.
 *
 * Run on a schedule (cron) or by hand: `npm run dev:sync`.
 */
async function bootstrap(): Promise<void> {
    const context = await RuntimeContext.create("sync");

    try {
        const summaries = await context.get(SheetSyncService).syncAll();

        for (const summary of summaries) {
            Logger.log(
                `${summary.sheetName}: ${summary.inserts} inserts, ${summary.updates} updates, ${summary.deletes} deletes, ${summary.duplicates} duplicate warnings`,
                "Sync",
            );
        }
    } finally {
        await context.close();
    }
}

RuntimeContext.run("Sync", bootstrap);
