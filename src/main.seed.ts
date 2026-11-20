import "reflect-metadata";
import { Logger } from "@nestjs/common";
import RuntimeContext from "./runtime/runtime-context";
import { ExampleRegistrationService } from "./modules/example/example-registration.service";

/**
 * `seed` — writes the rows every deployment needs to exist.
 *
 * Run on every deployment, after the migrations: every registration it runs is
 * idempotent, so a row already there is left exactly as it is. Add a line per
 * capability that has rows to seed.
 *
 * @returns Resolves once every registration has run.
 */
async function bootstrap(): Promise<void> {
    const context = await RuntimeContext.create("seed");

    try {
        const registrations = await context.get(ExampleRegistrationService).registerAll();

        for (const { uuid, outcome } of registrations) Logger.log(`example ${uuid}: ${outcome}`, "Seed");
    } finally {
        await context.close();
    }
}

RuntimeContext.run("Seed", bootstrap);
