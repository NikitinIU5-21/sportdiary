# Club-admin audit release: runner-side SQL restore verification

## Incident

Apply run [50358803462](https://github.com/NikitinIU5-21/sportdiary/actions/runs/50358803462) stopped in the remote restore preflight with:

`Isolated MySQL server/client unavailable; restore test blocked`

The REG.RU shared-hosting account does not provide `mysqld` and `mysql`. The current `verify_database_restore()` runs on REG.RU, so this is an environment mismatch, not a reason to weaken the restore gate.

## Required two-phase release

The production mutation must remain blocked until the *fresh backup created for this exact release* has been imported and checked in the disposable MySQL service on the Actions runner.

1. **Prepare on REG.RU (read-only with respect to app and DB schema).**
   - Verify exact reviewed baseline and target manifest.
   - Run audit migration preflight only.
   - Create a fresh backup and checksum manifest.
   - Persist a pending release record bound to target SHA, backup ID, manifest digest, and expiry.
   - Do not activate the deployment journal, run DDL, or replace app files.
2. **Stream backup SQL to Actions.**
   - A dedicated remote operation validates the pending record and backup checksum, then streams only `database.sql` as raw stdout after a fixed protocol header.
   - SSH stdout must be consumed as bytes. Never tee it, decode it, save it in workspace, attach it as an artifact, or print it.
   - The runner pipes the bytes directly to `scripts/restore_mysql_stream.py`, which imports stdin into the disposable MySQL service. The helper emits only a success marker and aggregate table count.
3. **Authorize Apply.**
   - Only after stream completion, MySQL import success, table verification, and cleanup, the runner requests a one-time authorization.
   - The authorization is bound to the exact target SHA, backup ID, pending release ID, and restore proof; it expires quickly and is consumed atomically.
   - REG.RU independently rechecks checksums, baseline, migration preflight, and proof binding before running DDL and publishing files.
4. **Failure behavior.**
   - Truncated stream, non-zero mysql exit, missing tables, mismatched SHA/backup ID, expired or replayed proof, and cleanup failure all block Apply.
   - A failed attempt leaves production schema and application files unchanged. Never retry a final Apply after an ambiguous SSH disconnect; inspect the server-side release journal first.

## Runner helper

`scripts/restore_mysql_stream.py` is the runner-side import/verification primitive. It accepts SQL only on stdin, uses the MySQL service container through `docker exec`, suppresses client stderr, never persists the dump, and reports only aggregate table count.

It is intentionally **not yet wired into the production workflow**. The remote prepare/stream/one-time-authorization protocol must be implemented and tested before the helper can be used as an Apply gate. Do not treat this helper alone as restore verification and do not rerun Apply until the full two-phase protocol is merged and a new Preview succeeds.

## Safety constraints

- Do not install MySQL on REG.RU shared hosting.
- Do not bypass or downgrade the database restore check.
- Keep production SQL and personal data out of GitHub logs, artifacts, and workspace files.
- Keep pinned SSH host-key verification.
- Keep the existing additive migration and exact-file allowlist.
