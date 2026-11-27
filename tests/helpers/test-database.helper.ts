import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * The database the tests run against.
 *
 * Deliberately a different database from the one development uses: these tests
 * empty every table between cases.
 */
export default class TestDatabaseHelper {
    /** Hosts a `-test` sibling database may be derived on without being named. */
    private static readonly LOCAL_HOSTS = ["localhost", "127.0.0.1", "postgres", "shared-postgres"];

    /** Connection string the tests use, resolved once. */
    public static readonly URL = TestDatabaseHelper.resolveUrl();

    /** Whether the schema has already been applied in this process. */
    private static prepared = false;

    /**
     * Builds the connection string of the test database.
     *
     * Honours `TEST_DATABASE_URL` when set, which is what CI provides, and
     * otherwise points at a `-test` sibling of the configured database, so a
     * developer needs nothing beyond a running Postgres.
     *
     * @returns The connection string the tests must use.
     */
    private static resolveUrl(): string {
        const environmentFile = path.join(process.cwd(), ".env");

        if (existsSync(environmentFile)) process.loadEnvFile(environmentFile);

        if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;

        const user = process.env.DB_USERNAME ?? "postgres";
        const password = encodeURIComponent(process.env.DB_PASSWORD ?? "postgres");
        const host = process.env.DB_HOST ?? "localhost";

        // These tests migrate and empty the database they reach. A `.env`
        // pointed at a real server must never become that database by
        // default: a remote one is used only when named on purpose.
        if (!TestDatabaseHelper.LOCAL_HOSTS.includes(host)) {
            throw new Error(
                `Refusing to run the tests against ${host}: set TEST_DATABASE_URL to a disposable database.`,
            );
        }
        const port = process.env.DB_PORT ?? "5432";
        const name = `${process.env.DB_NAME ?? "sheets-cdc-sync"}-test`;

        return `postgresql://${user}:${password}@${host}:${port}/${name}?connection_limit=5`;
    }

    /**
     * Brings the test database up to the current schema, once per run.
     *
     * Applies the migrations rather than pushing the schema, so what the tests
     * run against is what a deployment would get.
     *
     * @returns Resolves once the schema is there.
     */
    public static prepare(): void {
        if (this.prepared || process.env.TEST_SCHEMA_READY === this.URL) return;

        process.env.DATABASE_URL = this.URL;

        execSync("npx prisma migrate deploy", {
            env: { ...process.env, DATABASE_URL: this.URL },
            stdio: "pipe",
        });

        this.prepared = true;
        process.env.TEST_SCHEMA_READY = this.URL;
    }
}
