import type { NormalizedRow, CsvRow } from "../../types/sync/sheet-record.types";
import { isEmpty, nullifyEmpty, pick } from "./sheet-csv.utils";

export interface SheetDefinition {
    name: string;
    gid: string;
    headerRow: number;
    /** Transform raw CSV rows into normalized records with unique keys. */
    transform: (rows: CsvRow[]) => NormalizedRow[];
}

export function buildAsignRows(rows: CsvRow[]): NormalizedRow[] {
    const result: NormalizedRow[] = [];
    for (const row of rows) {
        const code = pick(row, ["Código", "Codigo", "Code", "code"]);
        if (!code) continue;

        const pt = pick(row, ["P/T", "P\\T", "PT"]);
        const role = pt && pt.toLowerCase() === "x" ? "Lead Instructor" : "Collaborating Instructor";
        const language = pick(row, ["Idioma", "Language", "language", "Lang"]) ?? null;

        const rowData = nullifyEmpty({
            ...row,
            role,
            language,
        } as Record<string, unknown>);

        result.push({ recordKey: code, rowData });
    }
    return result;
}

export function buildFp092Rows(rows: CsvRow[]): NormalizedRow[] {
    const result: NormalizedRow[] = [];
    for (const row of rows) {
        const area = pick(row, ["Área", "Area", "area"]);
        if (!area) continue;

        const rowData = nullifyEmpty({ ...row } as Record<string, unknown>);
        // Preserve column names exactly as they appear; no normalization beyond nullifying empties.
        result.push({ recordKey: area, rowData });
    }
    return result;
}

export function buildCoordinadoresRows(rows: CsvRow[]): NormalizedRow[] {
    const result: NormalizedRow[] = [];
    for (const row of rows) {
        const code = pick(row, ["Código", "Codigo", "Code", "code"]);
        const area = pick(row, ["Área", "Area", "area"]);
        if (!code || !area) continue;

        // Exclude AdditionalInvisibleCoordinator from stored row data
        const rowDataObj: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
            if (k === "AdditionalInvisibleCoordinator") continue;
            rowDataObj[k] = v;
        }

        const rowData = nullifyEmpty(rowDataObj);
        const recordKey = `${code}|${area}`;
        result.push({ recordKey, rowData });
    }
    return result;
}

/**
 * CAI-CAA: each source row has (area, role) and teacher names in other columns.
 * For every teacher column where the cell is "X"/"x", emit a record
 * `area|role|teacher` so we can answer both "roles a teacher has in an area"
 * and "roles teachers have in an area".
 */
export function buildCaiCaaRows(rows: CsvRow[]): NormalizedRow[] {
    const result: NormalizedRow[] = [];

    for (const row of rows) {
        const area = pick(row, ["Área", "Area", "area"]);
        const role = pick(row, ["Rol", "Role", "role"]);
        if (!area || !role) continue;

        for (const [column, value] of Object.entries(row)) {
            if (isAreaColumn(column) || isRoleColumn(column)) continue;
            if (isEmpty(value)) continue;
            if (String(value).trim().toLowerCase() !== "x") continue;

            const teacher = column.trim();
            if (!teacher) continue;

            const recordKey = `${area}|${role}|${teacher}`;
            const rowData = nullifyEmpty({
                area,
                role,
                teacher,
            } as Record<string, unknown>);

            result.push({ recordKey, rowData });
        }
    }

    return result;
}

function isAreaColumn(name: string): boolean {
    const n = name.trim().toLowerCase();
    return n === "área" || n === "area";
}

function isRoleColumn(name: string): boolean {
    const n = name.trim().toLowerCase();
    return n === "rol" || n === "role";
}
