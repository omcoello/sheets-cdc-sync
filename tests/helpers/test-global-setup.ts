import TestDatabaseHelper from "./test-database.helper";

/**
 * Applies migrations once for the whole Vitest run.
 *
 * Test files are intentionally isolated and sequential because they share one
 * database. Preparing from each isolated application context would launch a
 * Prisma CLI process once per file; the schema only needs to be prepared once.
 */
export default function setup(): void {
    TestDatabaseHelper.prepare();
}
