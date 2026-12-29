# Production global equipment catalogue approval — Issue #227

## 2026-12-29 — authorized Preview + Apply (PR #246)

**Result: APPROVAL_COMMIT_OK 81.** REG.RU Shell, post-commit verification at 2026-12-29 18:44:23.494869 UTC (21:44 MSK).

Source: [immutable global draft payload](https://github.com/NikitinIU5-21/sportdiary/blob/b99f4a723d8cd23c3efcd7b416bef1fa86f86509/docs/boomerang-global-draft-payload.json), merge commit `b99f4a723d8cd23c3efcd7b416bef1fa86f86509`, Git blob `5470e13e1ab6c8de2604b0ac991fec8e7eaa7148`. Prior draft population: [Issue #227 evidence](https://github.com/NikitinIU5-21/sportdiary/issues/227#issuecomment-8195927193).

| Table | Before | After | Count |
| --- | --- | --- | ---: |
| equipment_profiles | draft | active | 21 |
| equipment_profile_revisions | review | approved | 21 |
| equipment_profile_modes | draft | approved | 39 |

Preview locked the three target tables, matched every source field (including JSON) of all 81 rows to the pinned payload, checked exact counts/old statuses, InnoDB, zero target triggers, eight empty protected tables and absence of the two requirements tables. Only after PREVIEW_OK did the same SERIALIZABLE transaction update statuses, modes first, revisions second, profiles last. Full row readback matched the pre-update rows with only status changed (timestamps unchanged); every update affected the expected count. Strict SQL was applied to the temporary connection only. Rollback guard on any mismatch or exception; COMMIT succeeded.

### Availability verification

Inspected deployed `lift-diary-private/gym.php`: `gymActiveExercises` selects global non-archived exercises; `gymList` uses legacy gym equipment JSON `exerciseIds`, verified flag, active gyms/cards and presence-confirmed non-archived instances. No new profile/compatibility reads were found in deployed private/public PHP apart from account-purge bookkeeping. The installed workout generator validates the existing equipment category list.

A SHA-256 snapshot of ordered query results for exercise IDs/owners/archived flags, gym locations, gym equipment JSON/archived/revision/photo count, and all instance rows was identical before and after the updates and in an independent post-commit READ ONLY transaction:
`bdf5189cc8d06b168955598c7fad7e96fbf065d712d019ae6037fb1be0923026`.

Post-commit counts: 21 active profiles, 21 approved revisions, 39 approved modes. All eight protected tables remained zero: movement_patterns, equipment_mode_patterns, exercise_movement_patterns, gym_equipment_profile_links, gym_equipment_mode_config, exercise_equipment_compatibility, equipment_catalog_proposals, equipment_catalog_audit.

Scope: no links activated, no new rows, no migration, no schema, inventory, UI or deployment change. This proves unchanged data inputs of deployed availability logic, not a browser end-to-end athlete acceptance test. No physical equipment configuration automatically confirmed; aggregates 011/015 remain excluded from atomic accounting. The 55 conceptually/conditionally agreed candidate links remain not activated; deferred/separate rows remain unapproved. Any subsequent activation requires its own approved Preview + Apply.

The original payload is immutable evidence of draft-population input, not a current production status export.
