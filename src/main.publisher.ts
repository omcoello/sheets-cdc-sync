import "reflect-metadata";
import { Logger } from "@nestjs/common";
import RuntimeContext from "./runtime/runtime-context";
import { EventPublisherService } from "./modules/outbox/event-publisher.service";

/**
 * `publisher` — sends what this service has to tell the rest of the platform.
 *
 * One replica only. Announcements are written into the outbox by whichever
 * process recorded a change, inside the transaction that recorded it; this
 * process only empties that table in order, and being alone is what keeps an
 * announcement from being sent twice.
 *
 * It holds nothing in memory, so stopping it loses nothing: what was waiting is
 * still waiting when it comes back.
 *
 * @returns Resolves once the outbox is being emptied.
 */
async function bootstrap(): Promise<void> {
    const context = await RuntimeContext.create("publisher");

    context.enableShutdownHooks();

    await context.get(EventPublisherService).start();

    Logger.log("Emptying the outbox as it fills", "Publisher");
}

RuntimeContext.run("Publisher", bootstrap);
