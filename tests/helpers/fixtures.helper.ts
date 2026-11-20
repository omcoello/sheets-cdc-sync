import type { PrismaService } from "../../src/database/prisma.service";

/**
 * The rows a test case needs to exist before it starts.
 *
 * Every one of these is idempotent, so a case can ask for what it needs
 * without knowing what another case already asked for.
 */
export default class Fixtures {
    /**
     * An example, as though the subscriber had recorded it.
     *
     * @param prisma - The test database.
     * @param uuid - The example.
     * @param sourceUpdatedAt - When the newest event about it happened.
     * @returns Resolves once it is there.
     */
    public static async example(
        prisma: PrismaService,
        uuid: string,
        sourceUpdatedAt = new Date("2026-01-01T00:00:00Z"),
    ): Promise<void> {
        await prisma.example.upsert({
            where: { uuid },
            create: { uuid, name: `Example ${uuid.slice(0, 8)}`, sourceUpdatedAt },
            update: {},
        });
    }
}
