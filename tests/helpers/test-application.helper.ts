import { NestFactory } from "@nestjs/core";
import type { INestApplicationContext } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../src/database/prisma.service";
import TestDatabaseHelper from "./test-database.helper";

/**
 * The application, built once for a whole test file.
 *
 * Tests go through the real container rather than constructing services by
 * hand: what is being checked is the behaviour a deployment gets, and half of
 * that behaviour is how the pieces are wired together.
 */
export default class TestApplicationHelper {
    private static context: INestApplicationContext | null = null;
    private static resetStatement: string | null = null;

    /**
     * Starts the application against the test database.
     *
     * The application module is imported here rather than at the top of the
     * file, and that is the whole point of the method being asynchronous before
     * it awaits anything: the configuration is read and validated while the
     * module is being imported, so a test that points the service somewhere of
     * its own has to be able to set the variable first.
     *
     * @returns The running context.
     */
    public static async start(): Promise<INestApplicationContext> {
        if (this.context) return this.context;

        this.context = await this.build();

        return this.context;
    }

    /**
     * Builds the application against the test database.
     *
     * The application module is imported here rather than at the top of the
     * file, and that is the whole point of the method being asynchronous before
     * it awaits anything: the configuration is read and validated while the
     * module is being imported, so a test that points the service somewhere of
     * its own has to be able to set the variable first.
     *
     * @returns The application context.
     */
    private static async build(): Promise<INestApplicationContext> {
        TestDatabaseHelper.prepare();

        process.env.DATABASE_URL = TestDatabaseHelper.URL;

        // A key of the right size and nothing more. Stored secrets are
        // encrypted at rest and the environment check refuses to start without
        // one, so a test process needs its own — a fixed one, so a row written
        // by one case can be read back by another.
        process.env.SECURITY_CRYPTO_KEY ??= Buffer.alloc(32, 7).toString("base64");

        const { AppModule } = await import("../../src/app.module");

        return await NestFactory.createApplicationContext(AppModule, { logger: false });
    }

    /**
     * Resolves a provider from the running application.
     *
     * @param token - The provider to resolve.
     * @returns The instance the container holds.
     * @throws Error when the application has not been started.
     */
    public static get<T>(token: new (...args: never[]) => T): T {
        if (!this.context) throw new Error("The test application has not been started.");

        return this.context.get<T>(token);
    }

    /**
     * Empties every table, so each test starts from a known state.
     *
     * Every one of them and not only the ones holding something. They are
     * deleted in foreign-key order in one server-side statement: unlike a
     * schema-wide `TRUNCATE ... RESTART IDENTITY`, this does not take an
     * exclusive DDL lock on every table and sequence before every case. Tests
     * must treat generated ids as opaque values, just as production code does.
     *
     * @returns Resolves once the tables are empty.
     */
    public static async reset(): Promise<void> {
        const prisma = this.get(PrismaService);

        // A provider that caches rows by identifier must forget them here: the
        // tables are about to be emptied and the identifiers reused.

        this.resetStatement ??= await this.buildResetStatement(prisma);

        if (!this.resetStatement) return;

        await prisma.$executeRaw(Prisma.raw(this.resetStatement));
    }

    /**
     * Builds the stable cleanup statement once: migrations do not change while
     * an application context is running.
     *
     * @param prisma - The test database connection.
     * @returns A statement deleting every application table, or null for an
     * empty schema.
     */
    private static async buildResetStatement(prisma: PrismaService): Promise<string | null> {
        const [tables, foreignKeys] = await Promise.all([
            prisma.$queryRaw<{ tablename: string }[]>`
                SELECT tablename FROM pg_tables
                 WHERE schemaname = 'public'
                   AND tablename NOT LIKE '_prisma%'
            `,
            prisma.$queryRaw<{ child: string; parent: string }[]>`
                SELECT child.relname AS child, parent.relname AS parent
                  FROM pg_constraint definition
                  JOIN pg_class child ON child.oid = definition.conrelid
                  JOIN pg_namespace namespace ON namespace.oid = child.relnamespace
                  JOIN pg_class parent ON parent.oid = definition.confrelid
                 WHERE definition.contype = 'f'
                   AND namespace.nspname = 'public'
                   AND child.oid <> parent.oid
            `,
        ]);

        const remaining = new Set(tables.map(({ tablename }) => tablename));
        const ordered: string[] = [];

        while (remaining.size > 0) {
            const next = [...remaining].find((candidate) => !foreignKeys.some(
                ({ child, parent }) => parent === candidate && remaining.has(child),
            ));

            if (!next) {
                throw new Error(`Cannot reset tables with a foreign-key cycle: ${[...remaining].join(", ")}`);
            }

            ordered.push(next);
            remaining.delete(next);
        }

        if (ordered.length === 0) return null;

        const deletes = ordered
            .map((table) => `DELETE FROM ${this.quoteIdentifier("public")}.${this.quoteIdentifier(table)};`)
            .join("\n");

        return `DO $reset$ BEGIN\n${deletes}\nEND $reset$;`;
    }

    /** Quotes an identifier obtained from PostgreSQL's own catalogue. */
    private static quoteIdentifier(identifier: string): string {
        return `"${identifier.replaceAll('"', '""')}"`;
    }

    /**
     * Closes the application.
     *
     * @returns Resolves once it is closed.
     */
    public static async stop(): Promise<void> {
        await this.context?.close();

        this.context = null;
    }
}
