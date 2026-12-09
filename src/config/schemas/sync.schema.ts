import { z } from "zod";

/**
 * Configuration for the Google Sheets CDC sync.
 *
 * GIDs and header rows can be overridden per sheet via environment variables so
 * deployments (and CAI-CAA, whose gid is assigned later) do not require a code
 * change.
 */
export class SyncEnvironmentSchema {
    /** A variable that must be a non-negative integer, however spelled. */
    private static readonly nonNegativeInteger = z.coerce.number().int().min(0);

    private static readonly headerRow = z.coerce.number().int().min(0);

    public static readonly shape = {
        /** Spreadsheet whose tabs are read through the Sheets API. */
        SHEET_ID: z.string().min(1),

        /**
         * Service-account key used to read the spreadsheet.
         *
         * Relative paths resolve from the working directory. The spreadsheet
         * must be shared with the key's `client_email`.
         */
        GOOGLE_SERVICE_ACCOUNT_FILE: z.string().min(1).default("google-service-account.json"),

        /** How many days of sync audit logs to keep. */
        DAYS_TO_KEEP_LOGS: SyncEnvironmentSchema.nonNegativeInteger.default(15),

        // ASIGN
        SHEET_ASIGN_GID: z.string().min(1).default("1486651786"),
        SHEET_ASIGN_HEADER_ROW: SyncEnvironmentSchema.headerRow.default(1),

        // FP092
        SHEET_FP092_GID: z.string().min(1).default("1541466562"),
        SHEET_FP092_HEADER_ROW: SyncEnvironmentSchema.headerRow.default(0),

        // COORDINADORES
        SHEET_COORDINADORES_GID: z.string().min(1).default("482798911"),
        SHEET_COORDINADORES_HEADER_ROW: SyncEnvironmentSchema.headerRow.default(0),

        // CAI-CAA (new; gid provided via environment when available)
        SHEET_CAI_CAA_GID: z.string().min(1).default("0"),
        SHEET_CAI_CAA_HEADER_ROW: SyncEnvironmentSchema.headerRow.default(0),
    };
}
