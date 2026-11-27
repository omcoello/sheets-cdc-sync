import { z } from "zod";

/**
 * Where the data lives.
 *
 * The parts are declared here as well as the connection string they compose,
 * because a variable this service reads is declared here before it is read
 * anywhere: the parts are put together before Nest starts, so nothing else
 * would ever name them, and a variable nobody names is a variable nobody
 * checks.
 */
export class DatabaseEnvironmentSchema {
    /** A variable that must be a positive integer, however the environment spells it. */
    private static readonly positiveInteger = z.coerce.number().int().positive();

    public static derive(source: Record<string, unknown>): Record<string, unknown> {
        return {
            DB_USERNAME: source.DB_USERNAME ?? source.DB_USER,
            DB_PASSWORD: source.DB_PASSWORD ?? source.DB_PASS,
        };
    }

    public static readonly shape = {
        DATABASE_URL: z.string().min(1),

        /** Host the database runs on. Under docker compose, the container name. */
        DB_HOST: z.string().min(1).default("localhost"),
        DB_PORT: DatabaseEnvironmentSchema.positiveInteger.default(5432),
        DB_NAME: z.string().min(1).default("sheets-cdc-sync"),
        DB_USERNAME: z.string().min(1).default("postgres"),
        DB_PASSWORD: z.string().default("postgres"),

        /**
         * How many connections one process opens.
         *
         * A worker runs several pieces of work at once and each of them queries,
         * so the pool has to be wider than one connection per kind of work.
         */
        DB_CONNECTION_LIMIT: DatabaseEnvironmentSchema.positiveInteger.default(25),

        /** How many seconds a query waits for a free connection. */
        DB_POOL_TIMEOUT: DatabaseEnvironmentSchema.positiveInteger.default(20),

        /** Milliseconds an interactive transaction waits for a connection. */
        DB_TRANSACTION_MAX_WAIT_MS: DatabaseEnvironmentSchema.positiveInteger.default(30_000),

        /** Milliseconds an interactive transaction may run. Prisma defaults to 5000. */
        DB_TRANSACTION_TIMEOUT_MS: DatabaseEnvironmentSchema.positiveInteger.default(300_000),

        /** True if the database is fronted by a transaction-mode PgBouncer, which changes how Prisma connects. */
        DB_PGBOUNCER: z
            .enum(["true", "false"])
            .default("false")
            .transform((value) => value === "true"),
    };
}
