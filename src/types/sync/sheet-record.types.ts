/**
 * Shared shape of a synchronized sheet row for the JSON-backed sheets
 * (ASIGN and FP092).
 */
export interface ISheetRecord {
    id?: number;
    recordKey: string;
    rowData: Record<string, unknown>;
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

/** The four canonical CAI-CAA roles; every area has one of each, assigned or not. */
export const CAI_CAA_ROLES = ["CAI", "Apoyo a CAI", "CAA", "Apoyo a CAA"] as const;
export type CaiCaaRoleName = (typeof CAI_CAA_ROLES)[number];

/** Teachers marked with "X" for one canonical role of an area. */
export interface CaiCaaRoleSnapshot {
    role: CaiCaaRoleName;
    teachers: string[];
}

/** One area from the CAI-CAA sheet, always containing all four canonical roles. */
export interface CaiCaaAreaSnapshot {
    code: string;
    roles: CaiCaaRoleSnapshot[];
}

/** One coordinator cell: the column header is the role, the cell is the teacher. */
export interface CourseCoordinatorSnapshot {
    role: string;
    teacher: string;
}

/** One course from the COORDINADORES sheet with its coordinator assignments. */
export interface CourseSnapshot {
    code: string;
    name: string | null;
    areaCode: string;
    coordinators: CourseCoordinatorSnapshot[];
}
