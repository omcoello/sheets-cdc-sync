import type { CsvRow } from "../../types/sync/sheet-record.types";

/**
 * Parses the row arrays the Google Sheets API returns into header-keyed rows.
 *
 * Headers are trimmed, rows with no cells at all are skipped, and empty cells
 * become null — the same rules the CSV parser this replaced applied, so the
 * transformers see exactly the rows they saw before, only read over the API.
 *
 * @param values - Rows of formatted cell values, as returned by the API.
 * @param headerRow - Zero-based row that names the columns.
 * @returns One object per data row, keyed by header.
 */
export function parseSheetValues(values: string[][], headerRow = 0): CsvRow[] {
    if (values.length === 0 || headerRow >= values.length) return [];

    const headers = values[headerRow].map((header) => (header ?? "").trim());
    const rows: CsvRow[] = [];

    for (let i = headerRow + 1; i < values.length; i++) {
        const cells = values[i] ?? [];
        if (cells.every((cell) => isEmpty(cell))) continue;

        const row: CsvRow = {};
        for (let c = 0; c < headers.length; c++) {
            const header = headers[c];
            if (!header) continue;
            row[header] = normalizeCell(cells[c]);
        }
        rows.push(row);
    }

    return rows;
}

export function isEmpty(value: string | null | undefined): boolean {
    return value == null || String(value).trim() === "";
}

export function normalizeCell(value: string | null | undefined): string | null {
    if (value == null) return null;
    const v = String(value);
    if (v.trim() === "") return null;
    return v;
}

/** Returns a trimmed string value for a key, trying common name variants. */
export function pick(row: CsvRow, keys: string[]): string | null {
    for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(row, key)) {
            const val = row[key];
            return val == null ? null : String(val).trim() || null;
        }
    }
    return null;
}

/** Normalizes row data so empty strings become null (keeps explicit nulls). */
export function nullifyEmpty<T extends Record<string, unknown>>(obj: T): T {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
        if (v === undefined) {
            out[k] = null;
        } else if (typeof v === "string") {
            out[k] = v.trim() === "" ? null : v;
        } else {
            out[k] = v;
        }
    }
    return out as T;
}

/** Stable JSON-like comparison by stringifying normalized values. */
export function deepEqual(a: unknown, b: unknown): boolean {
    return stableStringify(a) === stableStringify(b);
}

export function stableStringify(value: unknown): string {
    if (value === null || value === undefined) return "null";
    if (Array.isArray(value)) {
        return `[${value.map(stableStringify).join(",")}]`;
    }
    if (typeof value === "object") {
        const obj = value as Record<string, unknown>;
        const keys = Object.keys(obj).sort();
        return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
    }
    return JSON.stringify(value);
}

/** Computes column-level differences between old and new row data. */
export function getRowDifferences(
    oldData: Record<string, unknown>,
    newData: Record<string, unknown>,
): Record<string, { old: unknown; new: unknown; status?: string }> {
    const differences: Record<string, { old: unknown; new: unknown; status?: string }> = {};

    for (const [key, newVal] of Object.entries(newData)) {
        const oldVal = oldData[key];
        if (!deepEqual(oldVal ?? null, newVal ?? null)) {
            differences[key] = { old: oldVal ?? null, new: newVal ?? null };
        }
    }

    for (const [key, oldVal] of Object.entries(oldData)) {
        if (!(key in newData)) {
            differences[key] = { old: oldVal ?? null, new: null, status: "column_removed" };
        }
    }

    return differences;
}

