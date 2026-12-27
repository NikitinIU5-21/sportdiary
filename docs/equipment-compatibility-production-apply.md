# Equipment compatibility schema — production Apply

This is a separate, explicitly gated operation. It creates only the 11 empty global equipment-compatibility catalogue tables. It does not seed catalogue rows, create equipment profiles, link club equipment, alter exercises, or deploy application files.

## Required matching Preview

- Successful read-only Preview run: `52090375510`
- Preview result: `EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=PENDING`
- Preview workflow: `.github/workflows/reg-equipment-compatibility-preview.yml`
- Installed production baseline: `2163ab94021f91d8793b9ebba63b76933e0ccb6b`
- Reviewed source Git blob IDs are pinned in `scripts/reg_driver.py` and the remote guard.

The Apply workflow checks the exact Preview run metadata and log markers, verifies its commit is an ancestor of the current reviewed `main`, and the remote operation repeats the live schema Preview before and after the backup.

## Apply safety sequence

1. Require branch `main`, exact installed baseline, exact successful Preview run, Preview state `PENDING`, and typed confirmation `APPLY EQUIPMENT COMPATIBILITY SCHEMA`.
2. Verify the currently installed application file manifest and the exact reviewed SQL/PHP source bundle.
3. Run health checks.
4. Create a full backup (application files and database dump), verify its checksums, and print the backup ID.
5. Re-run the read-only schema Preview after the backup; abort if the state changed.
6. Run only the reviewed migration CLI with `--apply` from a private temporary directory.
7. Verify all 11 tables, their columns, primary keys, foreign keys, checks, and InnoDB engines through the schema validator.
8. Recheck the installed application baseline and health.

The Apply workflow has no application deployment and no data-seeding operation. The only success result is `EQUIPMENT_COMPATIBILITY_SCHEMA_APPLY_OK` with `EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=READY` and a verified backup ID.

## Important MySQL limitation

MySQL DDL statements such as `CREATE TABLE` implicitly commit; this is not a single rollback-capable transaction. If the migration is interrupted after some tables have been created, the operation fails closed and requires manual schema inspection against the verified full backup before any retry. Do not blindly rerun it and do not manually drop tables without a separately reviewed recovery plan.

## Run procedure

Open `.github/workflows/reg-equipment-compatibility-schema-apply.yml` on `main`. Leave the baseline and Preview run ID at their reviewed values. The confirmation field defaults to `NO`; the workflow must not be started until the user explicitly approves the production schema installation and enters the exact confirmation phrase.

No Apply has been run as part of preparing this workflow.
