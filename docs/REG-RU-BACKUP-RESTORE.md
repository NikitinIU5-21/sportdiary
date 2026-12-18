# REG.RU backup and isolated MySQL restore verification

## Release order

1. Review the exact `main` commit and require successful CI.
2. Run the club administrator audit workflow in Preview mode. Preview is read-only and does not create the audit table or publish files.
3. For Apply, the remote release process creates a fresh private backup of the current production files and database.
4. The backup is checksum-verified. Files are restored into a private temporary directory and compared with the reviewed baseline manifest.
5. The SQL dump is imported into a disposable local MySQL instance created under the private backup directory. The instance listens on a Unix socket only (`--skip-networking`), is not connected to production, and is terminated and removed after the test.
6. The test verifies that the dump imports successfully and that the restored target database contains base tables. Only aggregate counts and status markers are written to logs; SQL contents and rows are never printed or uploaded as artifacts.
7. Only after the restore test succeeds may the additive audit-table migration and reviewed application files be applied.

## Fail-closed behavior

- Missing MySQL server/client binaries, initialization failure, import error, missing tables, or cleanup failure blocks the release.
- The Apply workflow requires the same-run backup restore success marker and the exact reviewed target SHA.
- A successful Preview run ID is still required by the workflow, but it does not substitute for testing the fresh backup created during Apply.
- No production database restore is attempted. The temporary MySQL instance is separate and networking is disabled.
- SQL dumps and backup files must never be attached to GitHub artifacts or emitted to Actions logs.

## Operational notes

The temporary MySQL instance runs as the hosting account (never as root), inside a mode-restricted temporary directory under the private backup store. The database name is read from the private server configuration and validated before use as an identifier. The test uses no production connection credentials for the temporary instance.

If the hosting environment cannot run a disposable MySQL server, stop and investigate the environment. Do not bypass the restore test or proceed with Apply.
