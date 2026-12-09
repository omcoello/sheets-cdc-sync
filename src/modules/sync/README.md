# Sheet sync (CDC)

This module reads configured Google Sheets tabs through the Sheets API as a service account, transforms them, and diffs them against Postgres. ASIGN and FP092 keep one JSON-backed row per sheet record. CAI-CAA and COORDINADORES use normalized 3NF tables that share `area` and `teacher` lookups but keep separate role tables for each domain.

## Credentials

The spreadsheet is private, so every tab is read as a Google service account:

1. In Google Cloud, create (or reuse) a project with the **Google Sheets API** enabled and a service account with no roles.
2. Create a JSON key for that service account and save it in the project root as `google-service-account.json`. The name is also the default of `GOOGLE_SERVICE_ACCOUNT_FILE`; set that variable to point elsewhere. Relative paths resolve from the working directory.
3. Share the spreadsheet with the key's `client_email` (Viewer is enough). The sync cannot see any tab that is not shared with it.
4. Keep the key out of git — `*service-account*.json` is already ignored.

The scope requested is `https://www.googleapis.com/auth/spreadsheets.readonly`. Values are read with `FORMATTED_VALUE`, so numbers and dates arrive as they appear in the sheet, exactly as the previous CSV export produced them.

## Run

```bash
# apply migrations (creates all tables and sync_log)
npm run prisma:deploy   # or: npx prisma migrate dev

# generate client and run the sync once
npm run dev             # or: npm run dev:sync (watch)
```

Requires `SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_FILE` (defaults to `google-service-account.json`) and DB connection vars in `.env` (supports `DB_USER`/`DB_PASS` or `DB_USERNAME`/`DB_PASSWORD`, defaults to `delegate_processing`).

## Sheets

| Sheet | Tables | Audit record key | Notes |
|---|---|---|---|
| ASIGN | `asign` | `Código` | Adds `role` (Lead/Collaborating from `P/T`) and `language`; stores all columns. |
| FP092 | `fp092` | `Área` | Stores all columns exactly as named (including `_ES/_EN/_PT/_FR` and `_2/_3` suffixes). |
| COORDINADORES | `course`, `course_coordinator`, `course_coordinator_role` | `<course_code>\|<area_code>` | One course row plus one row per coordinator column; the column header is the role and the cell is the teacher. |
| CAI-CAA | `cai_caa`, `area`, `role`, `teacher` | `area\|role\|teacher` | One row per assignment; all four canonical roles are derived with `CROSS JOIN` in queries, not stored as a Cartesian table. |

## Shared lookups

- `area(code)` — area code from either sheet.
- `teacher(name)` — teacher name from either sheet.
- `role(name)` — CAI/CAA roles only: `CAI`, `Apoyo a CAI`, `CAA`, `Apoyo a CAA`.
- `course_coordinator_role(name)` — coordinator roles for the course sheet. Populated from the coordinator column headers until the definitive role list is supplied.

Never materialize the four CAI/CAA roles per area as rows. There is no `cai_caa_area_role` / `area_roles` bridge: build it at query time with `CROSS JOIN`.

## CAI-CAA queries

```sql
-- Roles held by teacher X in area M
SELECT r.name
FROM cai_caa a
JOIN area area ON area.id = a.area_id
JOIN role r ON r.id = a.role_id
JOIN teacher t ON t.id = a.teacher_id
WHERE area.code = 'M'
  AND t.name = 'Santiago Brie';

-- Teachers for each of the four roles of area M (empty array when unassigned)
SELECT r.name AS role,
       COALESCE(array_agg(t.name ORDER BY t.name) FILTER (WHERE a.id IS NOT NULL), '{}'::text[]) AS teachers
FROM area
CROSS JOIN role r
LEFT JOIN cai_caa a
       ON a.area_id = area.id
      AND a.role_id = r.id
LEFT JOIN teacher t ON t.id = a.teacher_id
WHERE area.code = 'M'
  AND r.name IN ('CAI', 'Apoyo a CAI', 'CAA', 'Apoyo a CAA')
GROUP BY area.id, r.id, r.name
ORDER BY array_position(ARRAY['CAI','Apoyo a CAI','CAA','Apoyo a CAA'], r.name);
```

## Course coordinator queries

```sql
-- All coordinator roles and teachers for a course
SELECT c.code, c.name, r.name AS role, t.name AS teacher
FROM course c
JOIN course_coordinator cc ON cc.course_id = c.id
JOIN course_coordinator_role r ON r.id = cc.role_id
JOIN teacher t ON t.id = cc.teacher_id
WHERE c.code = 'AUCGPAU###2016-FNBR'
ORDER BY r.name;

-- Courses and their area for a given coordinator teacher
SELECT DISTINCT c.code, c.name, a.code AS area
FROM course c
JOIN area a ON a.id = c.area_id
JOIN course_coordinator cc ON cc.course_id = c.id
JOIN teacher t ON t.id = cc.teacher_id
WHERE t.name = 'Santiago Brie';
```

Actions are audited in `sync_log` (`INSERT`/`UPDATE`/`DELETE`/`DUPLICATE_WARNING`); logs older than `DAYS_TO_KEEP_LOGS` are purged after each run. Events are staged as log messages after commit ("ready to emit...").
