# REG.RU: read-only account-role preflight

Related to issue #130 and application PR #131 (tested commit 88fa66e).

This tooling is intentionally separate from application files. It does not merge or deploy PR #131. Its workflow runs a synthetic fixture on pull requests; SSH is restricted to manual workflow_dispatch on main after fixture success.

1. Confirm the full installed application baseline from the latest successful REG.RU publication.
2. Run `REG.RU account role preview` from main with that exact baseline SHA.
3. Review only aggregate counts: current/legacy schema status, athlete and super-admin identities, typed club-admin candidates to preserve or delete, all active and revoked staff assignments, athletes associated with old staff history.
4. If the schema is legacy (PENDING), all non-platform accounts are treated as athletes; do not infer dedicated club administrators from old staff rows.
5. The remote code checks the installed application manifest before and after the operation, runs the SQL inside a read-only transaction, accepts no apply, and emits no account identifiers. The preview has no application deployment or database migration.
6. Reconcile results with the latest classifier in PR #131. A future apply must use the exact reviewed migration and cleanup plan, verified backup, a fresh preflight and separate authorization. Repeat preview if database or branch state changes.

The typed-schema preview uses the same preservation-reference classifier as PR #131 at 88fa66e. Keep the two classifiers aligned if the cleanup rules change.
