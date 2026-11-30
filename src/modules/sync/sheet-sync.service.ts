import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getPrismaInstance } from "@didactika/prisma-entity";
import {
    CAI_CAA_ROLES,
    type CaiCaaAreaSnapshot,
    type CaiCaaRoleName,
    type CourseSnapshot,
    type CsvRow,
    type NormalizedRow,
    type SyncSummary,
} from "../../types/sync/sheet-record.types";
import {
    buildAsignRows,
    buildCaiCaaRows,
    buildCourseRows,
    buildFp092Rows,
    type SheetDefinition,
} from "./sheet-config";
import { getGoogleSheetCsvUrl, getRowDifferences, parseCsv } from "./sheet-csv.utils";

interface StoredRecord {
    id: number;
    recordKey: string;
    rowData: Record<string, unknown>;
}

type RecordModelKey = "asignRecord" | "fp092Record";

interface RecordSheetTarget {
    kind: "record";
    definition: SheetDefinition;
    modelKey: RecordModelKey;
}

interface CaiCaaSheetTarget {
    kind: "caiCaa";
    definition: Omit<SheetDefinition, "transform"> & {
        transform: (rows: CsvRow[]) => CaiCaaAreaSnapshot[];
    };
}

interface CourseSheetTarget {
    kind: "course";
    definition: Omit<SheetDefinition, "transform"> & {
        transform: (rows: CsvRow[]) => CourseSnapshot[];
    };
}

type SheetTarget = RecordSheetTarget | CaiCaaSheetTarget | CourseSheetTarget;

/**
 * Synchronizes the configured Google Sheets into Postgres.
 *
 * ASIGN and FP092 keep one JSON-backed row per sheet record. CAI-CAA and
 * COORDINADORES are stored in normalized 3NF tables that share `area` and
 * `teacher` lookups, but keep separate role tables for each domain.
 */
@Injectable()
export class SheetSyncService {
    private readonly logger = new Logger(SheetSyncService.name);

    public constructor(private readonly config: ConfigService) {}

    public async syncAll(): Promise<SyncSummary[]> {
        const summaries: SyncSummary[] = [];
        const targets = this.buildTargets();

        for (const target of targets) {
            const gid = target.definition.gid?.trim();
            if (!gid || gid === "0") {
                this.logger.warn(
                    `Skipping sheet ${target.definition.name}: gid is not configured (set SHEET_${target.definition.name.replace(/[^A-Z0-9]/g, "_")}_GID).`,
                );
                continue;
            }

            try {
                let summary: SyncSummary;
                if (target.kind === "caiCaa") {
                    summary = await this.syncCaiCaa(target);
                } else if (target.kind === "course") {
                    summary = await this.syncCourses(target);
                } else {
                    summary = await this.syncSheet(target);
                }
                summaries.push(summary);
            } catch (error) {
                this.logger.error(
                    `Failed to sync sheet ${target.definition.name}: ${error instanceof Error ? error.message : String(error)}`,
                    error instanceof Error ? error.stack : undefined,
                );
            }
        }

        await this.cleanOldLogs();
        return summaries;
    }

    private async syncSheet(target: RecordSheetTarget): Promise<SyncSummary> {
        const { definition, modelKey } = target;
        this.logger.log(`--- Processing Sheet: ${definition.name} ---`);

        const rows = await this.fetchSheet(definition);
        const normalized = definition.transform(rows as CsvRow[]);
        const { unique, duplicateKeys } = this.deduplicate(normalized);

        const summary: SyncSummary = {
            sheetName: definition.name,
            inserts: 0,
            updates: 0,
            deletes: 0,
            duplicates: duplicateKeys.length,
        };

        const prisma = getPrismaInstance();

        await prisma.$transaction(async (tx) => {
            const delegate = (tx as any)[modelKey];
            const logDelegate = (tx as any).syncLog;

            const storedRows = (await delegate.findMany()) as Array<{
                id: number;
                recordKey: string;
                rowData: unknown;
            }>;

            const dbState = new Map<string, StoredRecord>();
            for (const r of storedRows) {
                dbState.set(r.recordKey, {
                    id: r.id,
                    recordKey: r.recordKey,
                    rowData: (r.rowData ?? {}) as Record<string, unknown>,
                });
            }

            // duplicate warnings
            for (const dupKey of duplicateKeys) {
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "DUPLICATE_WARNING",
                        recordKey: dupKey,
                        changes: {
                            warning:
                                "Duplicate primary key found in Google Sheets. Only the first occurrence was processed.",
                        },
                    },
                });
            }
            if (duplicateKeys.length > 0) {
                this.logger.warn(
                    `Duplicate keys detected in '${definition.name}': ${duplicateKeys.join(", ")}. Ignoring duplicates to protect DB integrity.`,
                );
            }

            const processedKeys = new Set<string>();

            for (const row of unique) {
                processedKeys.add(row.recordKey);
                const existing = dbState.get(row.recordKey);

                if (!existing) {
                    await delegate.create({
                        data: {
                            recordKey: row.recordKey,
                            rowData: row.rowData,
                        },
                    });
                    await logDelegate.create({
                        data: {
                            sheetName: definition.name,
                            action: "INSERT",
                            recordKey: row.recordKey,
                            changes: { new_data: row.rowData },
                        },
                    });
                    summary.inserts++;
                } else {
                    const differences = getRowDifferences(existing.rowData, row.rowData);
                    if (Object.keys(differences).length > 0) {
                        await delegate.update({
                            where: { id: existing.id },
                            data: { rowData: row.rowData },
                        });
                        await logDelegate.create({
                            data: {
                                sheetName: definition.name,
                                action: "UPDATE",
                                recordKey: row.recordKey,
                                changes: differences,
                            },
                        });
                        summary.updates++;
                    }
                }
            }

            // delete missing
            for (const [key, existing] of dbState.entries()) {
                if (processedKeys.has(key)) continue;
                await delegate.delete({ where: { id: existing.id } });
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "DELETE",
                        recordKey: key,
                        changes: { deleted_data: existing.rowData },
                    },
                });
                summary.deletes++;
            }
        });

        this.emitSummary(definition.name, summary);
        return summary;
    }

    private async syncCaiCaa(target: CaiCaaSheetTarget): Promise<SyncSummary> {
        const { definition } = target;
        this.logger.log(`--- Processing Sheet: ${definition.name} ---`);

        const rows = await this.fetchSheet(definition);
        const areas = definition.transform(rows as CsvRow[]);

        const summary: SyncSummary = {
            sheetName: definition.name,
            inserts: 0,
            updates: 0,
            deletes: 0,
            duplicates: 0,
        };

        const prisma = getPrismaInstance();

        await prisma.$transaction(async (tx) => {
            const db = tx as any;
            const areaDelegate = db.area;
            const roleDelegate = db.role;
            const teacherDelegate = db.teacher;
            const assignmentDelegate = db.caiCaa;
            const logDelegate = db.syncLog;

            // The canonical roles exist even before the first sheet has assignments.
            const roleIds = new Map<CaiCaaRoleName, number>();
            for (const name of CAI_CAA_ROLES) {
                const role = await roleDelegate.upsert({
                    where: { name },
                    create: { name },
                    update: {},
                });
                roleIds.set(name, role.id);
            }

            // Desired assignments, keyed the same way as the audit log: area|role|teacher.
            const desired = new Map<
                string,
                { areaId: number; roleId: number; teacherId: number; area: string; role: string; teacher: string }
            >();

            for (const area of areas) {
                const areaRow = await areaDelegate.upsert({
                    where: { code: area.code },
                    create: { code: area.code },
                    update: {},
                });

                for (const { role, teachers } of area.roles) {
                    const roleId = roleIds.get(role)!;

                    for (const teacher of teachers) {
                        const teacherRow = await teacherDelegate.upsert({
                            where: { name: teacher },
                            create: { name: teacher },
                            update: {},
                        });
                        const key = `${area.code}|${role}|${teacher}`;
                        desired.set(key, {
                            areaId: areaRow.id,
                            roleId,
                            teacherId: teacherRow.id,
                            area: area.code,
                            role,
                            teacher,
                        });
                    }
                }
            }

            const existingAssignments = await assignmentDelegate.findMany({
                include: { area: true, role: true, teacher: true },
            });

            const state = new Map<
                string,
                { id: number; area: string; role: string; teacher: string }
            >();
            for (const assignment of existingAssignments) {
                const areaCode = assignment.area.code;
                const roleName = assignment.role.name;
                const key = `${areaCode}|${roleName}|${assignment.teacher.name}`;
                state.set(key, {
                    id: assignment.id,
                    area: areaCode,
                    role: roleName,
                    teacher: assignment.teacher.name,
                });
            }

            for (const [key, value] of desired) {
                if (state.has(key)) continue;
                await assignmentDelegate.create({
                    data: {
                        areaId: value.areaId,
                        roleId: value.roleId,
                        teacherId: value.teacherId,
                    },
                });
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "INSERT",
                        recordKey: key,
                        changes: {
                            new_data: { area: value.area, role: value.role, teacher: value.teacher },
                        },
                    },
                });
                summary.inserts++;
            }

            for (const [key, existing] of state.entries()) {
                if (desired.has(key)) continue;
                await assignmentDelegate.delete({ where: { id: existing.id } });
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "DELETE",
                        recordKey: key,
                        changes: {
                            deleted_data: {
                                area: existing.area,
                                role: existing.role,
                                teacher: existing.teacher,
                            },
                        },
                    },
                });
                summary.deletes++;
            }
        });

        this.emitSummary(definition.name, summary);
        return summary;
    }

    private async syncCourses(target: CourseSheetTarget): Promise<SyncSummary> {
        const { definition } = target;
        this.logger.log(`--- Processing Sheet: ${definition.name} ---`);

        const rows = await this.fetchSheet(definition);
        const courses = definition.transform(rows as CsvRow[]);
        const { unique, duplicateKeys } = this.deduplicateCourses(courses);

        const summary: SyncSummary = {
            sheetName: definition.name,
            inserts: 0,
            updates: 0,
            deletes: 0,
            duplicates: duplicateKeys.length,
        };

        const prisma = getPrismaInstance();

        await prisma.$transaction(async (tx) => {
            const db = tx as any;
            const areaDelegate = db.area;
            const courseDelegate = db.course;
            const roleDelegate = db.courseCoordinatorRole;
            const teacherDelegate = db.teacher;
            const coordinatorDelegate = db.courseCoordinator;
            const logDelegate = db.syncLog;

            for (const dupKey of duplicateKeys) {
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "DUPLICATE_WARNING",
                        recordKey: dupKey,
                        changes: {
                            warning:
                                "Duplicate course code found in Google Sheets. Only the first occurrence was processed.",
                        },
                    },
                });
            }
            if (duplicateKeys.length > 0) {
                this.logger.warn(
                    `Duplicate course codes detected in '${definition.name}': ${duplicateKeys.join(", ")}.`,
                );
            }

            const desired = new Map<
                string,
                { courseId: number; roleId: number; teacherId: number; courseCode: string; role: string; teacher: string }
            >();
            const processedCourseIds = new Set<number>();

            for (const course of unique) {
                const areaRow = await areaDelegate.upsert({
                    where: { code: course.areaCode },
                    create: { code: course.areaCode },
                    update: {},
                });

                const existingCourse = await courseDelegate.findUnique({ where: { code: course.code } });
                let courseId: number;

                if (!existingCourse) {
                    const created = await courseDelegate.create({
                        data: { code: course.code, name: course.name, areaId: areaRow.id },
                    });
                    courseId = created.id;
                    await logDelegate.create({
                        data: {
                            sheetName: definition.name,
                            action: "INSERT",
                            recordKey: course.code,
                            changes: {
                                new_data: { code: course.code, name: course.name, area: course.areaCode },
                            },
                        },
                    });
                    summary.inserts++;
                } else {
                    courseId = existingCourse.id;
                    if (existingCourse.name !== course.name || existingCourse.areaId !== areaRow.id) {
                        const before = { name: existingCourse.name, areaId: existingCourse.areaId };
                        await courseDelegate.update({
                            where: { id: existingCourse.id },
                            data: { name: course.name, areaId: areaRow.id },
                        });
                        await logDelegate.create({
                            data: {
                                sheetName: definition.name,
                                action: "UPDATE",
                                recordKey: course.code,
                                changes: {
                                    before,
                                    after: { name: course.name, areaId: areaRow.id },
                                },
                            },
                        });
                        summary.updates++;
                    }
                }

                processedCourseIds.add(courseId);

                for (const coordinator of course.coordinators) {
                    const roleRow = await roleDelegate.upsert({
                        where: { name: coordinator.role },
                        create: { name: coordinator.role },
                        update: {},
                    });
                    const teacherRow = await teacherDelegate.upsert({
                        where: { name: coordinator.teacher },
                        create: { name: coordinator.teacher },
                        update: {},
                    });
                    const key = `${course.code}|${coordinator.role}|${coordinator.teacher}`;
                    desired.set(key, {
                        courseId,
                        roleId: roleRow.id,
                        teacherId: teacherRow.id,
                        courseCode: course.code,
                        role: coordinator.role,
                        teacher: coordinator.teacher,
                    });
                }
            }

            // Removing a course cascades its coordinators; no Cartesian rows exist.
            const allCourses = await courseDelegate.findMany();
            for (const course of allCourses) {
                if (processedCourseIds.has(course.id)) continue;
                await courseDelegate.delete({ where: { id: course.id } });
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "DELETE",
                        recordKey: course.code,
                        changes: { deleted_data: { code: course.code, name: course.name } },
                    },
                });
                summary.deletes++;
            }

            const existingCoordinators = await coordinatorDelegate.findMany({
                include: { course: true, role: true, teacher: true },
            });

            const state = new Map<string, { id: number }>();
            for (const coordinator of existingCoordinators) {
                const key = `${coordinator.course.code}|${coordinator.role.name}|${coordinator.teacher.name}`;
                state.set(key, { id: coordinator.id });
            }

            for (const [key, value] of desired) {
                if (state.has(key)) continue;
                await coordinatorDelegate.create({
                    data: {
                        courseId: value.courseId,
                        roleId: value.roleId,
                        teacherId: value.teacherId,
                    },
                });
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "INSERT",
                        recordKey: key,
                        changes: {
                            new_data: {
                                course: value.courseCode,
                                role: value.role,
                                teacher: value.teacher,
                            },
                        },
                    },
                });
                summary.inserts++;
            }

            for (const [key, existing] of state.entries()) {
                if (desired.has(key)) continue;
                await coordinatorDelegate.delete({ where: { id: existing.id } });
                await logDelegate.create({
                    data: {
                        sheetName: definition.name,
                        action: "DELETE",
                        recordKey: key,
                        changes: { deleted_data: key },
                    },
                });
                summary.deletes++;
            }
        });

        this.emitSummary(definition.name, summary);
        return summary;
    }

    private emitSummary(sheetName: string, summary: SyncSummary): void {
        this.logger.log(
            `Result for '${sheetName}': ${summary.inserts} Inserts, ${summary.updates} Updates, ${summary.deletes} Deletes.`,
        );
        if (summary.inserts > 0) {
            this.logger.log(`[*] Ready to emit INSERT event with ${summary.inserts} records.`);
        }
        if (summary.updates > 0) {
            this.logger.log(`[*] Ready to emit UPDATE event with ${summary.updates} records.`);
        }
        if (summary.deletes > 0) {
            this.logger.log(`[*] Ready to emit DELETE event with ${summary.deletes} records.`);
        }
    }

    private async fetchSheet(
        definition: Pick<SheetDefinition, "name" | "gid" | "headerRow">,
    ): Promise<CsvRow[]> {
        const sheetId = this.config.getOrThrow<string>("SHEET_ID");
        const url = getGoogleSheetCsvUrl(sheetId, definition.gid);

        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to download sheet ${definition.name}: HTTP ${response.status}`);
        }
        const text = await response.text();
        return parseCsv(text, definition.headerRow) as CsvRow[];
    }

    private deduplicate(rows: NormalizedRow[]): { unique: NormalizedRow[]; duplicateKeys: string[] } {
        const seen = new Set<string>();
        const unique: NormalizedRow[] = [];
        const duplicateKeysSet = new Set<string>();

        for (const row of rows) {
            if (seen.has(row.recordKey)) {
                duplicateKeysSet.add(row.recordKey);
                continue;
            }
            seen.add(row.recordKey);
            unique.push(row);
        }

        return { unique, duplicateKeys: [...duplicateKeysSet] };
    }

    private deduplicateCourses(courses: CourseSnapshot[]): {
        unique: CourseSnapshot[];
        duplicateKeys: string[];
    } {
        const seen = new Set<string>();
        const unique: CourseSnapshot[] = [];
        const duplicateKeysSet = new Set<string>();

        for (const course of courses) {
            if (seen.has(course.code)) {
                duplicateKeysSet.add(course.code);
                continue;
            }
            seen.add(course.code);
            unique.push(course);
        }

        return { unique, duplicateKeys: [...duplicateKeysSet] };
    }

    private async cleanOldLogs(): Promise<void> {
        const days = this.config.get<number>("DAYS_TO_KEEP_LOGS") ?? 15;
        const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const prisma = getPrismaInstance();
        const result = await (prisma as any).syncLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
        this.logger.log(`Maintenance: Cleaned ${result.count} logs older than ${days} days.`);
    }

    private buildTargets(): SheetTarget[] {
        return [
            {
                kind: "record",
                definition: {
                    name: "ASIGN",
                    gid: this.config.getOrThrow<string>("SHEET_ASIGN_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_ASIGN_HEADER_ROW"),
                    transform: buildAsignRows,
                },
                modelKey: "asignRecord",
            },
            {
                kind: "record",
                definition: {
                    name: "FP092",
                    gid: this.config.getOrThrow<string>("SHEET_FP092_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_FP092_HEADER_ROW"),
                    transform: buildFp092Rows,
                },
                modelKey: "fp092Record",
            },
            {
                kind: "course",
                definition: {
                    name: "COORDINADORES",
                    gid: this.config.getOrThrow<string>("SHEET_COORDINADORES_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_COORDINADORES_HEADER_ROW"),
                    transform: buildCourseRows,
                },
            },
            {
                kind: "caiCaa",
                definition: {
                    name: "CAI-CAA",
                    gid: this.config.getOrThrow<string>("SHEET_CAI_CAA_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_CAI_CAA_HEADER_ROW"),
                    transform: buildCaiCaaRows,
                },
            },
        ];
    }
}
