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

## Verified production outcome — 2026-12-30

- PR #255 merged at `9dc244094066282b5f9572ab969919bae7ec65e8`. All three CI checks passed.
- [Preview #47](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52725986482): success; exact eight files, schema PENDING, INACTIVE_MATCHER_OK, REQUIREMENTS_RUNTIME_PREVIEW_OK, PRODUCTION_SCHEMA_NOT_MODIFIED, PRODUCTION_FILES_NOT_MODIFIED.
- [File Apply #48](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52726467772): success; backup `20261230T100202Z-acae1b0291e9`; REQUIREMENTS_RUNTIME_APPLY_OK, INACTIVE_MATCHER_OK, PRODUCTION_SCHEMA_NOT_MODIFIED, DEPLOYED_COMMIT=9dc244094066282b5f9572ab969919bae7ec65e8, SSH_REMOTE_OPERATION_OK. This run did not execute DDL.
- In the authorized REG.RU Shell, all eight installed SHA-256 values matched the reviewed pins, backup SQL checksum verified independently (`BACKUP_SQL_CHECKSUM_OK=True`), release journal `deployed`. Existing CLI Preview returned PENDING and EQUIPMENT_REQUIREMENTS_PREVIEW_OK. Existing CLI Apply, under the existing operation lock, returned EQUIPMENT_REQUIREMENTS_SCHEMA_READY.
- Post-Apply CLI Preview: EQUIPMENT_REQUIREMENTS_SCHEMA_STATE=READY and EQUIPMENT_REQUIREMENTS_PREVIEW_OK.
- Independent production transaction START TRANSACTION READ ONLY, SELECT counts and grouped statuses, then ROLLBACK:

| Table | Count / state |
|---|---|
| exercise_equipment_requirement_sets | 0 |
| exercise_equipment_requirements | 0 |
| equipment_profiles | 21 |
| equipment_profile_revisions | 21 |
| equipment_profile_modes | 39 |
| gym_equipment_profile_links | 21 needs_review |
| gym_equipment_mode_config | 39 disabled |
| exercise_equipment_compatibility | 55 needs_review / unknown |
| gym_equipment | 28 |
| gym_equipment_instances | 30 |

- Independent READ ONLY call to installed `equipmentRequirementsGymMatches` for the one gym returned `{"state":"ready","managed":0,"matches":0}`. No new exercise availability from these requirements.
- No inventory deleted or reimported, no UI changes, no activation or requirement records inserted. Existing 115-record import unchanged.
- The owner authorized activation, but **55/55 remain inactive**: PR #254 has 14 direct and 5 mode/support-only candidates with a potential separate activation path; 36 are blocked on physical requirements (13 plate-loaded, 23 accessories). Production lacks separately tracked required accessories and characteristics; excluded aggregates 011/015 must not be used as substitute physical inventory. Do not waive co-presence, fabricate inventory, or equate principle compatibility with physical availability. Next: exact typed activation Preview using verified inventory, then transaction and runtime verification. Keep Issue #227 open.
