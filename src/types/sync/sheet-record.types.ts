/**
 * Shared shape of a synchronized sheet record as stored in Postgres.
 */
export interface ISheetRecord {
    id?: number;
    recordKey: string;
    rowData: Record<string, unknown>;
    isActive: boolean;
    readonly createdAt?: Date;
    readonly updatedAt?: Date;
}

/** Outcome of diffing one sheet against the database. */
export interface SyncSummary {
    sheetName: string;
    inserts: number;
    updates: number;
    deletes: number;
    duplicates: number;
}

/** A single transformed/normalized row ready to be compared and stored. */
export interface NormalizedRow {
    recordKey: string;
    rowData: Record<string, unknown>;
}

export type CsvRow = Record<string, string | null>;
