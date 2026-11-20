# Sheet sync (CDC)

This module pulls configured Google Sheets tabs as CSV, transforms them into normalized records, and diffs them against Postgres tables (one per sheet), mirroring the Python `sheets-postgres-diff-sync` behavior.

## Run

```bash
# apply migrations (creates per-sheet tables + sync_log)
npm run prisma:deploy   # or: npx prisma migrate dev

# generate client and run the sync once
npm run dev             # or: npm run dev:sync (watch)
```

Requires `SHEET_ID` and DB connection vars in `.env` (supports `DB_USER`/`DB_PASS` or `DB_USERNAME`/`DB_PASSWORD`, defaults to `delegate_processing`).

## Sheets

| Sheet | Table | Record key | Notes |
|---|---|---|---|
| ASIGN | `asign_record` | `Código` | Adds `role` (Lead/Collaborating from `P/T`) and `language` field; stores all columns. |
| FP092 | `fp092_record` | `Área` | Stores all columns exactly as named (including `_ES/_EN/_PT/_FR` and `_2/_3` suffixes). |
| COORDINADORES | `coordinadores_record` | `Código\|Área` | Omits `AdditionalInvisibleCoordinator`; stores coordinator columns for grouping by area/code. |
| CAI-CAA | `cai_caa_record` | `area\|role\|teacher` | Emits one record per `X` assignment (teacher = column name); set `SHEET_CAI_CAA_GID` (and header row if needed). |

Actions are audited in `sync_log` (`INSERT`/`UPDATE`/`DELETE`/`DUPLICATE_WARNING`); logs older than `DAYS_TO_KEEP_LOGS` are purged after each run. Events are staged as log messages after commit ("ready to emit...").
