import { Logger } from "@nestjs/common";
import * as resilientLogger from "@resilientmq/core/dist/logger/logger";
import type { LogLevel } from "@resilientmq/core";

/**
 * Routes ResilientMQ diagnostics through the configured Nest logger.
 *
 * It patches the library's build module (`@resilientmq/core/dist/logger/logger`)
 * rather than its entry point: the entry point only re-exports a getter onto
 * the export the library's internals call, so patching there would compile,
 * run, and silently log nothing.
 */
export default class ResilientMqLoggingAdapter {
    private static readonly logger = new Logger("ResilientMQ");
    private static configured = false;

    /**
     * Installs the adapter once for the current process.
     *
     * Nothing here is allowed to fail loudly: it decides where the library's
     * diagnostics are written, not whether the service works, and a throw here
     * once stopped the publisher from ever connecting. It is marked configured
     * first, so a failure is reported once and not retried on every message.
     *
     * Both `log` and `isLogLevelEnabled` are replaced with `defineProperty`,
     * because a namespace of getters makes a plain assignment fail silently.
     * `isLogLevelEnabled` always answers true, and the library level is set to
     * `debug`: this adapter decides nothing by level — the Nest logger does —
     * and some call sites, publisher confirmations among them, check that flag
     * before ever calling `log`.
     */
    public static configure(): void {
        if (this.configured) return;

        this.configured = true;

        try {
            Object.defineProperty(resilientLogger, "log", {
                configurable: true,
                writable: true,
                value: (level: LogLevel, message: string, ...details: unknown[]) =>
                    this.write(level, message, details),
            });

            Object.defineProperty(resilientLogger, "isLogLevelEnabled", {
                configurable: true,
                writable: true,
                value: () => true,
            });

            resilientLogger.setLogLevel("debug");
            resilientLogger.setLogTimestamps(false);
        } catch (error) {
            this.logger.warn(
                "ResilientMQ diagnostics could not be routed through this logger "
                + "and will be written to the console as the library writes them",
                error,
            );
        }
    }

    /**
     * Writes one library message at the corresponding Nest severity.
     *
     * A publish the broker returned as unroutable is downgraded to debug: the
     * library already records it as UNROUTABLE in its own metrics, and it has
     * no level of its own for it, so it would otherwise surface as an error.
     * Every other error still logs as one.
     *
     * @param level - The library's level.
     * @param message - The library's message.
     * @param details - Whatever the library passed alongside it.
     */
    private static write(level: LogLevel, message: string, details: unknown[]): void {
        if (level === "error" && this.isUnroutablePublish(details)) {
            this.logger.debug(message, ...details);

            return;
        }

        if (level === "error") this.logger.error(message, ...details);
        else if (level === "warn") this.logger.warn(message, ...details);
        else if (level === "debug") this.logger.debug(message, ...details);
        else if (level === "info") this.logger.log(message, ...details);
    }

    /**
     * Whether an 'error'-level diagnostic is really just a message the broker
     * returned as unroutable, rather than a genuine failure.
     *
     * @param details - Whatever the library passed alongside the message —
     *                  the underlying `Error`, when there is one.
     * @returns True when one of them is the library's own unroutable error.
     */
    private static isUnroutablePublish(details: unknown[]): boolean {
        return details.some((detail) => detail instanceof Error && /unroutable/i.test(detail.message));
    }
}
