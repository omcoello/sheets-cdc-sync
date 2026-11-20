import "reflect-metadata";
import { Logger } from "@nestjs/common";
import RuntimeContext from "./runtime/runtime-context";
import { EventSubscriberService } from "./modules/events/event-subscriber.service";

/**
 * `subscriber` — consumes what the upstream services put on the bus.
 *
 * Its own process, so a burst of events can never hold up the
 * workers. The shutdown is ordered by hand: the consumer has to stop taking
 * messages and finish the ones it holds before the database it writes them to
 * is disconnected, and the framework's hooks give no such order.
 *
 * @returns Resolves once the consumer has stopped.
 */
async function bootstrap(): Promise<void> {
    const context = await RuntimeContext.create("subscriber");
    const subscriber = context.get(EventSubscriberService);

    await subscriber.start();

    await RuntimeContext.stopOn("Subscriber", ["SIGTERM", "SIGINT"], async (signal) => {
        Logger.log(`Received ${signal}, finishing the messages in hand`, "Subscriber");

        await subscriber.stop();
        await context.close();
    });
}

RuntimeContext.run("Subscriber", bootstrap);
