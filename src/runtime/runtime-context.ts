import { Logger, type INestApplicationContext } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import LoggingConfig from "../config/logging.config";
import type { RuntimeName } from "../config/schemas/runtime/runtime.schema";

/**
 * How every entry point of the service starts and dies.
 *
 * One image runs several processes, one per `src/main.<name>.ts`. Each of them
 * has to do the same three things in the same order, and the order is the
 * whole rule:
 *
 * 1. Name its runtime in `RUNTIME_NAME`, because `app.module.ts` reads that
 *    name **at import** to decide which modules to load and the environment
 *    validator reads it to decide which variables to require.
 * 2. Configure logging, before anything is logged and before Nest builds a
 *    logger of its own.
 * 3. Only then import `app.module.ts` and build the context.
 */
export default class RuntimeContext {
    /**
     * Builds the application context of one runtime.
     *
     * Shutdown hooks are left to the caller: a worker or the subscriber orders
     * its own shutdown, and the framework's hooks would disconnect the
     * database while they are still writing back.
     *
     * @param runtime - The process being started.
     * @returns The application context, with only that runtime's modules.
     */
    public static async create(runtime: RuntimeName): Promise<INestApplicationContext> {
        process.env.RUNTIME_NAME = runtime;

        LoggingConfig.configure();

        const { AppModule } = await import("../app.module");

        return await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });
    }

    /**
     * Runs an entry point, and exits non-zero when it throws.
     *
     * @param label - The logging context of the entry point.
     * @param bootstrap - What the entry point does.
     */
    public static run(label: string, bootstrap: () => Promise<void>): void {
        bootstrap().catch((error: unknown) => {
            Logger.error(
                error instanceof Error ? error.message : String(error),
                error instanceof Error ? error.stack : undefined,
                label,
            );

            process.exit(1);
        });
    }

    /**
     * Runs something once, on the first of these signals.
     *
     * @param label - The logging context of the entry point.
     * @param signals - The signals to stop on.
     * @param stop - What to do when one arrives.
     * @returns Resolves once the stopping has finished.
     */
    public static async stopOn(
        label: string,
        signals: readonly NodeJS.Signals[],
        stop: (signal: NodeJS.Signals) => Promise<void>,
    ): Promise<void> {
        await new Promise<void>((resolve) => {
            let stopping = false;

            for (const signal of signals) {
                process.on(signal, () => {
                    if (stopping) return;

                    stopping = true;

                    stop(signal)
                        .catch((error: unknown) => {
                            Logger.error(
                                error instanceof Error ? error.message : String(error),
                                error instanceof Error ? error.stack : undefined,
                                label,
                            );
                        })
                        .finally(resolve);
                });
            }
        });
    }
}
