/**
 * One example record, as the `example` table holds it.
 *
 * The template for a Prisma-model interface: optional `id` and timestamps,
 * because a row being built has none yet; readonly timestamps, because the
 * database owns them.
 */
export interface IExample {
    id?: number;
    uuid: string;
    name: string;
    /** When the newest event applied to this row happened. */
    sourceUpdatedAt: Date;
    /** When the worker last processed it. Null until it has been. */
    processedAt?: Date | null;
    readonly createdAt?: Date;
    readonly updatedAt?: Date;
}
