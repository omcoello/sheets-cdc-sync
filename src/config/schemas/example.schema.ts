import { z } from "zod";

/**
 * How the example worker claims and paces its work, and how long the tables
 * that grow on their own are kept: the retention sweeps ride with this worker.
 *
 * The template for a capability's own section: one file per concern, every
 * variable prefixed by the section and given a default that says why it is
 * what it is.
 */
export class ExampleEnvironmentSchema {
    /** A variable that must be a positive integer, however the environment spells it. */
    private static readonly positiveInteger = z.coerce.number().int().positive();

    public static readonly shape = {
        /**
         * How many `EXAMPLE_PROCESS` rows run at once. Each holds a database
         * connection while it runs, so this stays well below `DB_CONNECTION_LIMIT`.
         */
        EXAMPLE_CLAIM_SIZE: ExampleEnvironmentSchema.positiveInteger.default(5),

        /** Milliseconds the worker waits between passes when it found nothing to do. */
        EXAMPLE_IDLE_DELAY_MS: ExampleEnvironmentSchema.positiveInteger.default(1_000),

        /** Times one piece of work is tried before it is left as failed. */
        EXAMPLE_MAX_ATTEMPTS: ExampleEnvironmentSchema.positiveInteger.default(5),

        /**
         * How long between one sweep for what is due to be let go and the next.
         * The sweeps are janitorial: nothing waits on them, and what they find
         * is measured in days.
         */
        RETENTION_SWEEP_INTERVAL_MS: ExampleEnvironmentSchema.positiveInteger.default(300_000),

        /** How many rows one retention pass removes. */
        RETENTION_BATCH_SIZE: ExampleEnvironmentSchema.positiveInteger.default(1_000),
        /** How long the metrics of the message store are kept. */
        RETENTION_METRIC_DAYS: ExampleEnvironmentSchema.positiveInteger.default(14),
        /** How long a consumed inbox row or a published outbox row is kept, and a webservice log row. */
        RETENTION_EVENT_DAYS: ExampleEnvironmentSchema.positiveInteger.default(30),
        /** How long a queue row is kept whatever its state, past which nothing claims it and nothing else removes it. */
        RETENTION_PROCESS_QUEUE_DAYS: ExampleEnvironmentSchema.positiveInteger.default(30),
    };
}
