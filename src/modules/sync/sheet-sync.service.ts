import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getPrismaInstance } from "@didactika/prisma-entity";
import type { CsvRow, NormalizedRow, SyncSummary } from "../../types/sync/sheet-record.types";
import {
    buildAsignRows,
    buildCaiCaaRows,
    buildCoordinadoresRows,
    buildFp092Rows,
    type SheetDefinition,
} from "./sheet-config";
import { getGoogleSheetCsvUrl, getRowDifferences, parseCsv } from "./sheet-csv.utils";

interface ActiveRecord {
    id: number;
    recordKey: string;
    rowData: Record<string, unknown>;
}

type SheetModelKey = "asignRecord" | "fp092Record" | "coordinadoresRecord" | "caiCaaRecord";

interface SheetTarget {
    definition: SheetDefinition;
    modelKey: SheetModelKey;
}

/**
 * Synchronizes the configured Google Sheets into Postgres.
 *
 * For each sheet: downloads CSV, transforms/normalizes rows, detects duplicates,
 * diffs against active DB rows (insert/update/soft-delete), writes audit logs,
 * commits in one transaction, then logs a "ready to emit" summary.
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
                const summary = await this.syncSheet(target);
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

    private async syncSheet(target: SheetTarget): Promise<SyncSummary> {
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

            const activeRows = (await delegate.findMany({ where: { isActive: true } })) as Array<{
                id: number;
                recordKey: string;
                rowData: unknown;
            }>;

            const dbState = new Map<string, ActiveRecord>();
            for (const r of activeRows) {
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
                            isActive: true,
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

            // soft-delete missing
            for (const [key, existing] of dbState.entries()) {
                if (processedKeys.has(key)) continue;
                await delegate.update({
                    where: { id: existing.id },
                    data: { isActive: false },
                });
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

    private async fetchSheet(definition: SheetDefinition): Promise<CsvRow[]> {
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
                definition: {
                    name: "ASIGN",
                    gid: this.config.getOrThrow<string>("SHEET_ASIGN_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_ASIGN_HEADER_ROW"),
                    transform: buildAsignRows,
                },
                modelKey: "asignRecord",
            },
            {
                definition: {
                    name: "FP092",
                    gid: this.config.getOrThrow<string>("SHEET_FP092_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_FP092_HEADER_ROW"),
                    transform: buildFp092Rows,
                },
                modelKey: "fp092Record",
            },
            {
                definition: {
                    name: "COORDINADORES",
                    gid: this.config.getOrThrow<string>("SHEET_COORDINADORES_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_COORDINADORES_HEADER_ROW"),
                    transform: buildCoordinadoresRows,
                },
                modelKey: "coordinadoresRecord",
            },
            {
                definition: {
                    name: "CAI-CAA",
                    gid: this.config.getOrThrow<string>("SHEET_CAI_CAA_GID"),
                    headerRow: this.config.getOrThrow<number>("SHEET_CAI_CAA_HEADER_ROW"),
                    transform: buildCaiCaaRows,
                },
                modelKey: "caiCaaRecord",
            },
        ];
    }
}
