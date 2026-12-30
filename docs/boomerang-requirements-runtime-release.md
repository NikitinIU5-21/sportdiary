# Issue #227 — exact requirements runtime release, no activation

Production preflight 2026-12-30: installed app reference `ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7` (1138 files). Main includes eight reviewed application files; standard Deploy Preview [#46](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52723769443) refused the new SQL filename by design. Do not relax ordinary Deploy. This change adds a narrow operation to the existing Deploy REG.RU workflow, not a workflow or service.

Exact eight paths, five new + three changed, Git blob IDs and SHA-256 are pinned independently in the driver and server. All 1138 installed paths must match, target has 1143 paths, no unrelated differences or conflicts. Includes matcher, character matcher, requirement SQL/validator/migration CLI, gym.php and both account-purge files. No schema DDL, records, inventory, UI or 55-link activation in this file release.

## Preview

On reviewed main, use existing Deploy REG.RU with baseline above, `equipment_requirements_runtime=true`, both three-file repair flags false, apply=false and blank Apply confirmation/run/SHA. The installed base compatibility schema must be ready; existing migration CLI must return PENDING in READ ONLY; reviewed staged matcher must show exactly 21 active profiles, 21 approved revisions, 39 approved modes, 21 needs_review local links, 39 disabled modes and 55 needs_review/unknown compatibility rows; one active gym and no managed/matched exercises. Unexpected schema/rows fail closed. No backup or file install in Preview. Success must contain REQUIREMENTS_RUNTIME_PREVIEW_OK and PRODUCTION_FILES_NOT_MODIFIED, with PENDING and INACTIVE_MATCHER_OK.

## File-only Apply

Only after a successful same-main Preview, use the same baseline/mode and apply=true, confirmation `PUBLISH REQUIREMENTS RUNTIME`, exact successful Preview run and reviewed main SHA. Workflow verifies run provenance and remote-step markers. The server verifies all hashes, repeats read-only preflight, creates and verifies the existing full backup including SQL dump, repeats preflight, writes the exact files using existing journal/rollback, verifies final manifest and checks the installed matcher in READ ONLY. On file/runtime failure, restore all eight paths. The two tables remain absent; no DB writes from this operation. Production activation is not part of this release.

## Separate schema step

After the runtime-only release is verified, use existing migrate-equipment-requirements.php --preview and then --apply only with verified fresh backup and authorization. The account-purge contract is installed before the two tables, ensuring the new foreign keys are reviewed. MySQL additive DDL is not transactional across both CREATE statements; stop and inspect on partial failure, never repeat blindly. Verify both tables READY, empty, matcher availability unchanged. Do not activate 55 links until typed requirement and atomic inventory gates in PR #254 are resolved. No equipment deletion/reimport, no excluded rows, no new infrastructure.

Tests: six targeted local Python tests passed: exact guard, read-only Preview, driver pins/confirmation, migration CLI read-only, backup then file install, rollback on runtime post-check failure. Existing Deploy workflow also runs its complete Python suite; local PHP CLI was unavailable.
