import { z } from "zod";

/** What the process is, where it listens, and which work it does. */
export class ServiceEnvironmentSchema {
    /** The workers a process may be started as. */
    public static readonly WORKER_KINDS = ["example"] as const;

    public static readonly shape = {
        SERVICE_NAME: z.string().min(1).default("sheets-cdc-sync"),
        SERVICE_ENVIRONMENT: z
            .enum(["development", "integration", "production"])
            .default("development"),

        /**
         * Which worker this process runs, read only by the worker entry point.
         *
         * Declared here all the same, because it is read before Nest starts and
         * a variable nobody declares is a variable nobody checks. The subscriber,
         * the publisher, the seed and the resync job are their own entry points
         * and ignore it.
         */
        WORKER_TYPE: z.enum(ServiceEnvironmentSchema.WORKER_KINDS).optional(),

        /**
         * What the logger shows, read before Nest starts.
         *
         * Declared here for the same reason as `WORKER_TYPE`: a variable nobody
         * declares is a variable nobody checks, and a typo would be a process
         * logging at a level nobody asked for, in silence.
         *
         * Left unset, production shows `error`, `warn` and `log`, and every
         * other environment adds `debug`. See {@link LoggingConfig}.
         */
        SERVICE_LOG_LEVEL: z
            .enum(["ERROR", "WARN", "WARNING", "INFO", "DEBUG", "VERBOSE", "TRACE", "NONE", "SILENT", "OFF"])
            .optional(),
    };
}
