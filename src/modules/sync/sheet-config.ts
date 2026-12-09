import {
    CAI_CAA_ROLES,
    type CaiCaaAreaSnapshot,
    type CaiCaaRoleName,
    type CourseSnapshot,
    type CsvRow,
    type NormalizedRow,
} from "../../types/sync/sheet-record.types";
import { nullifyEmpty, pick } from "./sheet-csv.utils";

export interface SheetDefinition {
    name: string;
    gid: string;
    headerRow: number;
    /** Transform raw sheet rows into normalized records with unique keys. */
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

/**
 * COORDINADORES: one row per course. `Código` and `Área` identify the course;
 * every coordinator column contributes a (role, teacher) pair where the column
 * header is the role and the cell value is the teacher.
 */
export function buildCourseRows(rows: CsvRow[]): CourseSnapshot[] {
    const byCode = new Map<
        string,
        { name: string | null; areaCode: string; roles: Map<string, Set<string>> }
    >();

    for (const row of rows) {
        const code = pick(row, ["Código", "Codigo", "Code", "code"]);
        const areaCode = pick(row, ["Área", "Area", "area"]);
        if (!code || !areaCode) continue;

        const name = pick(row, ["Nombre", "Name", "nombre"]) ?? null;
        let course = byCode.get(code);
        if (!course) {
            course = { name, areaCode, roles: new Map<string, Set<string>>() };
            byCode.set(code, course);
        }
        if (!course.name && name) course.name = name;

        for (const [column, value] of Object.entries(row)) {
            if (!isCoordinatorColumn(column)) continue;

            const role = column.trim();
            const teacher = String(value ?? "").trim();
            if (!role || !teacher) continue;

            let teachers = course.roles.get(role);
            if (!teachers) {
                teachers = new Set<string>();
                course.roles.set(role, teachers);
            }
            teachers.add(teacher);
        }
    }

    return [...byCode.entries()].map(([code, course]) => ({
        code,
        name: course.name,
        areaCode: course.areaCode,
        coordinators: [...course.roles.entries()].flatMap(([role, teachers]) =>
            [...teachers].map((teacher) => ({ role, teacher })),
        ),
    }));
}

/**
 * CAI-CAA: each source row has an area, a canonical role and teacher columns
 * marked with "X"/"x". The result is one snapshot per area that always includes
 * all four canonical roles; an unassigned role has an empty `teachers` array.
 */
export function buildCaiCaaRows(rows: CsvRow[]): CaiCaaAreaSnapshot[] {
    const byArea = new Map<string, Map<CaiCaaRoleName, Set<string>>>();

    for (const row of rows) {
        const code = pick(row, [
            "Área", "Area", "area",
            "Código", "Codigo", "Code", "code",
        ]);
        if (!code) continue;

        let roles = byArea.get(code);
        if (!roles) {
            roles = new Map<CaiCaaRoleName, Set<string>>();
            for (const role of CAI_CAA_ROLES) roles.set(role, new Set<string>());
            byArea.set(code, roles);
        }

        const roleValue = pick(row, ["Rol", "Role", "role"]);
        const role = roleValue ? normalizeCaiCaaRole(roleValue) : null;
        if (!role) continue;

        for (const [column, value] of Object.entries(row)) {
            if (isAreaColumn(column) || isRoleColumn(column) || isCodeColumn(column)) continue;
            if (String(value ?? "").trim().toLowerCase() !== "x") continue;

            const teacher = column.trim();
            if (teacher) roles.get(role)!.add(teacher);
        }
    }

    return [...byArea.entries()].map(([code, roles]) => ({
        code,
        roles: CAI_CAA_ROLES.map((role) => ({ role, teachers: [...roles.get(role)!] })),
    }));
}

/** Accepts accents and short forms such as "Apoyo CAI" or "apoyo a caa". */
function normalizeCaiCaaRole(value: string): CaiCaaRoleName | null {
    const normalized = value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");

    switch (normalized) {
        case "cai":
            return "CAI";
        case "apoyo cai":
        case "apoyo a cai":
            return "Apoyo a CAI";
        case "caa":
            return "CAA";
        case "apoyo caa":
        case "apoyo a caa":
            return "Apoyo a CAA";
        default:
            return null;
    }
}

function normalizeHeader(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "");
}

/** Matches "Coordinador 1", "CoordinadorAdicionalNoVisible" and "AdditionalInvisibleCoordinator". */
function isCoordinatorColumn(name: string): boolean {
    const normalized = normalizeHeader(name);
    return normalized.startsWith("coordinador") || normalized.includes("coordinator");
}

function isAreaColumn(name: string): boolean {
    const n = name.trim().toLowerCase();
    return n === "área" || n === "area";
}

function isRoleColumn(name: string): boolean {
    const n = name.trim().toLowerCase();
    return n === "rol" || n === "role";
}

function isCodeColumn(name: string): boolean {
    const n = name.trim().toLowerCase();
    return n === "código" || n === "codigo" || n === "code";
}
