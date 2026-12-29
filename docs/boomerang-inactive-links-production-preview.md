# Boomerang inactive link population — production READ ONLY Preview (#227)

**PREVIEW_OK; READ_ONLY_ROLLBACK.** 2026-12-29 18:49:48 UTC (21:49 MSK), authorized REG.RU Shell. No writes or migration performed.

Exact package: [boomerang-inactive-links-preview-payload.json](./boomerang-inactive-links-preview-payload.json), pinned commit `cf8dc24176e6ee4da73c59d719ffea02a62f40ad`, blob `039ce40c3e0d3704154f69c0c461cc333879efee` verified on GitHub and REG.RU. Source merge `b99f4a723d8cd23c3efcd7b416bef1fa86f86509`, source draft preview plan blob `3e6d250706c9e1d621645bcd873c39178abfab24`, candidate index blob `a987f248faa9b837714c2349cf93f64e9e172d8c`, approved global payload original blob `5470e13e1ab6c8de2604b0ac991fec8e7eaa7148`. Prior approval: [Issue #227](https://github.com/NikitinIU5-21/sportdiary/issues/227#issuecomment-8196108214).

| Target | Current rows | Proposed | Inactive state |
| --- | ---: | ---: | --- |
| gym_equipment_profile_links | 0 | 21 | needs_review; curated |
| gym_equipment_mode_config | 0 | 39 | enabled=0 |
| exercise_equipment_compatibility | 0 | 55 | needs_review; unknown |
| Total | 0 | 115 | No runtime approval |

Offline checks: unique 21/39/55 PKs, approved global payload IDs/revisions/modes referenced exactly, candidate-index fields preserved verbatim in source_plan_row evidence, all 45 requirement-set alternatives from 41 rows embedded as non-importable evidence. 14 direct, 40 conditional, 1 support-only; no rows 7/26/40/41/43 and no aggregate cards 011/015. All physical/photo/exercise-specific checks, accessory alternatives, distinct item/equal weight/bench and loaded-variant conditions preserved. Reviewer identity/timestamps are null; compatibility creation/update timestamps to be generated only at a separately approved import. The three arrays alone are proposed rows.

Production checks in READ ONLY:
- Packet hash, exact table column sets, InnoDB, exact ordered primary keys, 0 current rows, 0 collisions. FK constraint counts 3/2/3 and their mappings matched repository SQL; unique composite link target (equipment_id,profile_id,profile_revision) exists; zero triggers on each target.
- Each of 21 source cards belongs to active Boomerang gym, active/legacy verified, has exactly one active presence-confirmed instance, references current active profile and approved revision. All 39 target modes approved. All 55 legacy pairs still present, referencing 54 distinct active global exercises. No physical configuration is inferred from data presence or legacy verification.
- Club overall: 28 active cards, 30 active instances, 28 present. Two requirement tables absent (0). The 45 alternatives remain evidence only; no requirements-table records proposed.
- Exact terminal summary: `PREVIEW_OK cards=21 modes=39 links=55 exercises=54 requirement_sets=45 UTC=2026-12-29 18:49:48`; `READ_ONLY_ROLLBACK`; follow-up `SCHEMA_READ_ONLY_ROLLBACK`.

This checks reference integrity and current state, not actual physical configuration nor a real insertion test. No production Apply, no activation, no inventory/UI/schema changes, no CI/CD modifications. Existing 81 approved records remain the source targets. Before any separately authorized Apply recheck pinned blob, fresh schema/PK/FK, conflicts, parent statuses, legacy pairs and instance presence in one guarded transaction; fail closed. No activation of any of the 55 before physical/configuration/requirement review.
