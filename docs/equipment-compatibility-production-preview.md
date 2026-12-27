# Equipment compatibility schema — production Preview

The equipment compatibility catalogue has a dedicated production Preview. Do not use the generic `reg-migration-preview.yml`: that workflow previews entries from `scripts/migrations.json`, while this feature has its own guarded installer.

## Reviewed source pair

- Installed production baseline: `2163ab94021f91d8793b9ebba63b76933e0ccb6b`
- Reviewed application source: exact five changed application paths and their Git blob IDs are pinned in `scripts/reg_driver.py`; this remains valid when the reviewed PR is merged and `main` receives a new merge SHA.
- Dedicated workflow: `.github/workflows/reg-equipment-compatibility-preview.yml`
- Remote operation: `equipment_compatibility_schema_preview`

The driver pins the exact production baseline, exact changed application-file set, and exact reviewed Git blob IDs. It accepts the current `main` SHA only after checking that its application tree contains precisely those reviewed changes; this allows the reviewed PR merge commit without weakening the source lock. The operation rejects Apply mode, arbitrary file additions, source checksum mismatches, installed-file drift, and an incomplete prior deployment.

## What Preview does

1. Confirms the installed application files still match the exact production baseline.
2. Confirms the three new migration source files are not already present on production.
3. Copies only the six reviewed PHP/SQL support files into a private temporary directory.
4. Runs `migrate-equipment-compatibility.php --preview` against the existing private REG.RU config.
5. The installer opens a MySQL `READ ONLY` transaction, inspects parent tables and all 11 equipment-catalogue tables, then rolls back the read-only transaction.
6. Reports only `PENDING` (all 11 tables absent) or `READY` (the complete schema matches). Partial or incompatible schemas fail closed.

The Preview never executes the SQL file, never invokes `--apply`, never writes application files, never creates a backup, and never modifies production data or schema. Temporary files are removed when the operation exits.

## Run

Open the dedicated workflow on `main`, choose **Run workflow**, and enter the installed baseline SHA above. Do not substitute the target SHA for the baseline.

## Apply boundary

This workflow has no Apply mode. A separate, explicitly reviewed migration Apply workflow is required after a successful Preview, review of its state, backup strategy, and user confirmation. Do not weaken the generic REG.RU SQL allowlist to make this Preview pass.
