export type CsvRow = Record<string, string | null>;

/** Parses a CSV text into rows, preserving empty cells as null. */
export function parseCsv(text: string, headerRow = 0): CsvRow[] {
    const table = parseCsvTable(text);
    if (table.length === 0 || headerRow >= table.length) return [];

    const headers = table[headerRow].map((h) => (h ?? "").trim());
    const rows: CsvRow[] = [];

    for (let i = headerRow + 1; i < table.length; i++) {
        const values = table[i];
        if (values.length === 1 && isEmpty(values[0])) continue;

        const row: CsvRow = {};
        for (let c = 0; c < headers.length; c++) {
            const header = headers[c];
            if (!header) continue;
            row[header] = normalizeCell(values[c]);
        }
        rows.push(row);
    }

    return rows;
}

/** Builds the direct CSV export URL for a Google Sheet tab. */
export function getGoogleSheetCsvUrl(sheetId: string, gid: string): string {
    return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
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

function parseCsvTable(text: string): (string | null)[][] {
    const rows: (string | null)[][] = [];
    let row: (string | null)[] = [];
    let field = "";
    let inQuotes = false;
    let i = 0;

    // Strip UTF-8 BOM if present
    if (text.charCodeAt(0) === 0xfeff) i = 1;

    while (i < text.length) {
        const char = text[i];

        if (inQuotes) {
            if (char === '"') {
                if (i + 1 < text.length && text[i + 1] === '"') {
                    field += '"';
                    i += 2;
                    continue;
                }
                inQuotes = false;
                i++;
                continue;
            }
            field += char;
            i++;
            continue;
        }

        if (char === '"') {
            inQuotes = true;
            i++;
            continue;
        }

        if (char === ",") {
            row.push(field);
            field = "";
            i++;
            continue;
        }

        if (char === "\r") {
            row.push(field);
            field = "";
            rows.push(row);
            row = [];
            i++;
            if (i < text.length && text[i] === "\n") i++;
            continue;
        }

        if (char === "\n") {
            row.push(field);
            field = "";
            rows.push(row);
            row = [];
            i++;
            continue;
        }

        field += char;
        i++;
    }

    // last field
    if (field.length > 0 || row.length > 0 || inQuotes) {
        row.push(field);
        rows.push(row);
    }

    return rows;
}
