# Runtime mapping gates — Issue #227

Owner confirmed the minimal matching scope again on 29.12.2026. Follow [minimal matching](equipment-minimal-matching-227.md). Exact angles, cable outlet counts and positions are not new typed characteristics. The experimental extensions and their tests were reverted to main. Use existing profiles, bench types, enabled modes, distinct physical items, equal known dumbbell weights, and existing typed characteristics. Physical configuration and suitability are confirmed by the club administrator; global compatibility remains under super-admin control.

All original physical checks in the 60-row ledger remain mandatory; they are evidence gates, not new engineering parameters. Rows 7/26/40/41/43 remain unapproved. Aggregates 011/015 excluded. The 55-row mapping draft is not executable or importable. No new schema, UI, runtime approvals or Apply.


## Production snapshot and proposed staged population (29.12.2026)

**Status: review only, no import, no activation.** The read-only audit is recorded in [#227](https://github.com/NikitinIU5-21/sportdiary/issues/227#issuecomment-8183147881) and [#246](https://github.com/NikitinIU5-21/sportdiary/pull/246#issuecomment-8183147555). Pinned source: `9545eb2972fa012d7d9cf29c4d99ac6d3e53442e`, candidate index blob `a987f248faa9b837714c2349cf93f64e9e172d8c`. Production has all 11 base tables, zero rows in each, and neither of the existing requirements-schema tables. All 55 legacy equipment/exercise pairs and 54 unique active global exercises exist, but no new runtime records. 22 source cards (005–028 except 011/015) exist, each with a single active presence-confirmed DB instance; 21 participate in the 55 rows (009 only has a deferred row). These flags do not attest configuration or accessory availability. No new schema design is proposed; applying the two already implemented requirement tables would be a separate, explicitly authorized migration.

### A. Profile / mode review queue

Candidate identifiers below are trace keys, **not approved canonical global IDs**. Before any draft seed, resolve against the global capability taxonomy, manufacturer/model and original photo/technique evidence. Do not equate club-card identity with global capability identity. A proposed revision 1 is permissible only for a genuinely new canonical profile after validation; current candidate revisions remain null. Map each mode with an appropriate movement pattern independently; the support-mode pattern is not automatically an exercise pattern. Keep global profile/revision/mode definitions distinct from local card links/mode enablement.

| Card | Provisional profile key | Mode keys and source rows |
|---|---|---|
| 005 | `capability_boomerang-005` | `horizontal_press` (1); `incline_press` (2); `vertical_press` (3) |
| 006 | `capability_boomerang-006` | `chest_supported_horizontal_row` (4) |
| 007 | `capability_boomerang-007` | `seated_chest_press` (5) |
| 008 | `capability_boomerang-008` | `lever_pullover` (6) |
| 010 | `capability_boomerang-010` | `pec_fly` (8); `rear_delt_fly` (9) |
| 012 | `capability_boomerang-012` | `assisted_pullup` (10); `assisted_dip` (11) |
| 013 | `capability_boomerang-013` | `preacher_curl_support` (12, 13) |
| 014 | `capability_boomerang-014` | `hack_squat` (14) |
| 016 | `capability_boomerang-016` | `lat_pulldown` (15, 16, 17, 18) |
| 017 | `capability_boomerang-017` | `adjustable_bench_support` (19, 20, 21, 22, 23, 24, 25) |
| 018 | `capability_boomerang-018` | `rear_delt` (27) |
| 019 | `capability_boomerang-019` | `smith_horizontal_press` (28); `smith_incline_press` (29); `smith_squat` (30); `smith_vertical_press` (31); `smith_split_squat` (32); `smith_reverse_lunge` (33) |
| 020 | `capability_boomerang-020` | `pullup` (34, 35, 36); `bodyweight_dip` (37, 38); `supported_knee_raise` (39, 42) |
| 021 | `capability_boomerang-021` | `lying_leg_curl` (44) |
| 022 | `capability_boomerang-022` | `bench_press_support` (45, 46) |
| 023 | `capability_boomerang-023` | `lever_preacher_curl` (47) |
| 024 | `capability_boomerang-024` | `lateral_raise` (48) |
| 025 | `capability_boomerang-025` | `standing_lever_chest_fly` (49) |
| 026 | `capability_boomerang-026` | `decline_crunch_support` (50) |
| 027 | `capability_boomerang-027` | `leg_press` (51, 52) |
| 028 | `capability_boomerang-028` | `cable_horizontal_adduction` (53, 54); `cable_shoulder_extension` (55); `cable_shoulder_abduction` (56); `cable_elbow_extension` (57, 58, 59); `cable_trunk_flexion` (60) |

Count: 21 profile candidates, 36 distinct candidate profile/mode pairs. No 009 profile seed, no 011/015, no deferred 7/26 and no separate-mode candidates 40/41/43 in this queue. Identical capabilities may share a global profile after explicit review; numbers are trace counts, not fixed canonical catalog cardinalities.

### B. Proposed requirements design (not runnable)

- Direct rows 1, 5, 8, 9, 10, 11, 27, 34, 35, 36, 37, 38, 44, 48: candidate direct compatibility route only. Require appropriate approved global revision/mode and explicit confirmed local link/enabled mode. The eventual match_class exact/strong must be reviewed, not inferred from the owner route.
- 40 conditional rows and 1 support-only row use proposed requirement-driven routing, including machine-only cases with a mandatory mode group. This avoids unconditional direct fallback. One set per complete alternative; AND groups within a set, OR across sets or equivalent within-group alternatives. Where the source offers fixed bar OR (bar + plates + collars), preserve the correlation with two complete alternatives, not independent optional groups. Initial conceptual count: 45 sets (41 rows + four additional alternative sets for 12, 25, 45, 46); not a final seed count.
- For row 50 specify `intrinsic_bodyweight=true` plus a mandatory decline bench/leg-fixation support group (NOT a no-equipment exercise); resistance is bodyweight. Every accessory and separate support below must be its own physical instance. Quantities of two handles or dumbbells require two distinct items; equal_weight only for dumbbell pairs.
- The following table is derived from the exact candidate index. Names are conceptual requirements, not accepted `equipment_role`/`equipment_class` or `handle_type` values. Keep all original physical, specific exercise and photo checks in the index; no automatic conversion from a text token to an approved class.

| Source row | Required concept / unresolved condition |
|---|---|
| 2 | mode 005/incline_press |
| 3 | mode 005/vertical_press |
| 4 | mode 006/chest_supported_horizontal_row; loaded variant unresolved |
| 6 | mode 008/lever_pullover; loaded variant unresolved |
| 12 | mode 013/preacher_curl_support; fixed_ez_bar OR ez_bar + compatible_plates + compatible_collars |
| 13 | mode 013/preacher_curl_support; dumbbell |
| 14 | mode 014/hack_squat; loaded variant unresolved |
| 15 | mode 016/lat_pulldown; overhand_handle |
| 16 | mode 016/lat_pulldown; wide_handle |
| 17 | mode 016/lat_pulldown; neutral_handle |
| 18 | mode 016/lat_pulldown; single_handle |
| 19 | mode 017/adjustable_bench_support; bench position: flat; dumbbell + dumbbell; equal known positive weights |
| 20 | mode 017/adjustable_bench_support; bench position: incline; dumbbell + dumbbell; equal known positive weights |
| 21 | mode 017/adjustable_bench_support; bench position: flat; dumbbell + dumbbell; equal known positive weights |
| 22 | mode 017/adjustable_bench_support; bench position: stable; dumbbell |
| 23 | mode 017/adjustable_bench_support; bench position: upright; dumbbell + dumbbell; equal known positive weights |
| 24 | mode 017/adjustable_bench_support; bench position: incline; dumbbell + dumbbell; equal known positive weights |
| 25 | mode 017/adjustable_bench_support; bench position: flat; fixed_ez_bar OR ez_bar + compatible_plates + compatible_collars |
| 28 | mode 019/smith_horizontal_press; separate bench: flat; loaded variant unresolved |
| 29 | mode 019/smith_incline_press; separate bench: incline; loaded variant unresolved |
| 30 | mode 019/smith_squat; loaded variant unresolved |
| 31 | mode 019/smith_vertical_press; separate bench: upright; loaded variant unresolved |
| 32 | mode 019/smith_split_squat; loaded variant unresolved |
| 33 | mode 019/smith_reverse_lunge; loaded variant unresolved |
| 39 | mode 020/supported_knee_raise |
| 42 | mode 020/supported_knee_raise |
| 45 | mode 022/bench_press_support; compatible_fixed_straight_bar OR compatible_straight_bar + compatible_plates + compatible_collars |
| 46 | mode 022/bench_press_support; compatible_fixed_straight_bar OR compatible_straight_bar + compatible_plates + compatible_collars |
| 47 | mode 023/lever_preacher_curl; loaded variant unresolved |
| 49 | mode 025/standing_lever_chest_fly; loaded variant unresolved |
| 50 | mode 026/decline_crunch_support; bodyweight + mandatory support |
| 51 | mode 027/leg_press; loaded variant unresolved |
| 52 | mode 027/leg_press; loaded variant unresolved |
| 53 | mode 028/cable_horizontal_adduction; single_handle + single_handle |
| 54 | mode 028/cable_horizontal_adduction; single_handle + single_handle |
| 55 | mode 028/cable_shoulder_extension; overhand_handle |
| 56 | mode 028/cable_shoulder_abduction; single_handle |
| 57 | mode 028/cable_elbow_extension; straight_handle |
| 58 | mode 028/cable_elbow_extension; rope_handle |
| 59 | mode 028/cable_elbow_extension; rope_handle |
| 60 | mode 028/cable_trunk_flexion; rope_handle |

### C. Explicit blockers before building a seed

1. **Canonical role/class and resistance:** schema has one equipment_class and one profile_data.equipment_role per profile revision, not per mode. Review multi-mode machines, support benches, free weights and accessories against real card identity and the existing matcher vocabulary. Accessory profiles/modes and atomic local instances are prerequisites, not invented from aggregate 011/015.
2. **Bench 017 (19–25):** current single adjustable_bench_support mode cannot itself distinguish flat, incline, upright and stable positions. Propose separate coarse position modes using existing mode tables, only after super-admin review; no angle or new characteristic. Until resolved, keep affected rows blocked. For source rows 28/29/31 Smith requires a physically separate bench of appropriate type; do not reuse Smith as the bench. (Card 019 is Smith.) Verify capability of bench and support separately.
3. **Shared modes:** 020 supported_knee_raise (39/42), 016 pulldown, 028 cable modes and other shared modes may have different row checks. Do not enable a shared mode and silently make all candidate exercises available; either all applicable row checks pass, or keep the affected route unapproved/disabled, or propose a separate coarse mode after review. Do not derive exercise_movement_patterns from a generic support-mode pattern (especially rows 19–25).
4. **Loaded variants:** rows 4, 6, 14, 28–33, 47, 49, 51, 52 require review of resistance/loading and any separate items. A null accessory list is not proof of no additional requirements. Do not fabricate plate quantities, attachment compatibility, weights, or configuration values.
5. Existing typed matching permits only weight_kg, handle_type, bar_shape, has_safety_stops, has_back_support, has_forearm_support; equal_weight is allocator-only. Unknown evidence fails closed. No connector, diameter, angle, cable outlet count, new fields, bundles or UI. Explicit coarse bench-type evidence must be expressed using existing profiles/modes, not a fictional typed key.
6. **Cross-club regression gate:** approved requirement sets or confirmed direct compatibility are global by exercise_id. The matcher suppresses old legacy links for managed exercises and requirements override direct compatibility for the same exercise. Do not approve a partial global catalog that removes valid availability elsewhere. Inventory and test alternative routes in other clubs before global activation. Both direct rows 1/5 share default-chest-press; keep both alternatives. With all records still in draft/review, current runtime must remain unchanged.

### D. Staged implementation and acceptance (separate authorizations)

1. Owner reviews canonical identifiers, minimal role/class vocabulary, bench positions and accessory/loaded alternatives. Retain all 60 source decisions, 55 candidate rows, and physical verification gates. Confirm no omitted route.
2. Build an offline candidate manifest with validated FK references and status gates, plus tests against existing SQL and matcher. Planned profile status draft; revision draft/review; mode draft; compatibility status needs_review; requirement sets draft/review; local links needs_review and mode config disabled. No confirmed/approved/active runtime records. Revision and real atomic accessory evidence must be resolved, not filled by guesswork. Source JSON remains review-only and is never imported directly.
3. Test in isolation using disposable fixtures: missing/archived item, unconfirmed local link, disabled mode, unknown typed value, single versus two distinct items, unequal/unknown dumbbell weights, correlated fixed/loaded bar alternatives, missing separate bench, row50 support-only, held rows excluded, no aggregate reuse, no accidental legacy suppression and other-club regression. A test-database migration for the existing requirements schema is not production authorization.
4. Only after code/data review, separately authorize a read-only production Preview for the exact proposed changes (current baseline and reviewed SHA, schema readiness, FK and precondition checks, deterministic counts and diff, no writes). Existing schema-only preview cannot show data changes; do not treat it as data proof. No new infrastructure in this planning step.
5. Separate written owner approval required for any production schema migration, draft seed or runtime activation. Production Apply remains prohibited. Global approval and local physical/configuration confirmation are independent; staged activation requires explicit acceptance, rollback strategy and regression evidence.

This document changes no database, UI, matcher, deployment or CI workflow. It is a proposal for super-admin agreement, not approval of any remaining physical/configuration check.


## Offline candidate package (29.12.2026)

The owner authorized proceeding with the minimal coarse bench-mode approach. [boomerang-population-candidate-manifest.json](boomerang-population-candidate-manifest.json) is a **review-only intermediate manifest**, not a seed, runtime export or importer. Its source is the unchanged 55-row candidate index and 60-row owner ledger. Counts: 21 profile trace keys, 39 proposed profile/mode keys (36 original, replacing one 017 support mode by flat/incline/upright/stable: net +3), 55 link candidates, 45 conceptual alternative sets for 41 requirement-driven rows. 14 direct candidates do not receive a set. No source mode or owner decision is overwritten.

All canonical profile IDs, revision numbers, equipment role/class, resistance, canonical mode IDs and runtime requirement FK triples are deliberately unresolved/null. No guessed accessory class, weights, plate counts, configuration, or physical evidence. Every candidate mode is draft and locally disabled; global compatibility and local link remain needs_review, requirements review, runtime_approved=false. Row 50 has bodyweight plus mandatory support; other intrinsic-bodyweight flags remain unresolved, not implicitly false. The manifest retains every source exercise/physical/photo check, including loaded-variant review, separate bench, equal-weight pairs and correlated complete bar alternatives. Mode pattern hints are not approved pattern assignments. Candidate rows and 011/015 exclusions remain as documented.

The existing [equipment characteristics test](../scripts/test-equipment-characteristics.php) now verifies source trace and owner decisions for each row, all proposed profile/mode references, status/FK gates, tight source coverage, complete correlated alternatives, bench positions, mandatory support and the actual allocator for distinct items, two handles, equal/unknown weights and missing support. It is executed by the already existing Equipment characteristics CI, without a new workflow. It does **not** substitute for database integration tests or actual configuration/other-club availability checks. Those remain prerequisites to any runtime activation. No production query, seed, schema or UI change took place during this stage.

## Direct activation review — 2026-12-30

Offline review only, source blob 039ce40c3e0d3704154f69c0c461cc333879efee. 14 direct rows, 8 cards, 11 distinct profile/mode pairs. All source rows retain physical_configuration_confirmed=false and runtime_approved=false. No eligible activation until physical evidence and global match class are confirmed. Shared card/profile confirmation must not enable other modes; all 41 non-direct rows remain inactive. No writes or migration authorized.

| Row | Card | Exercise | Mode | Physical check | Status |
|---|---|---|---|---|---|
| 1 | boomerang-005 | default-chest-press | horizontal_press | Рабочая траектория вперёд на уровне груди; опора спины. Отдельно проверить положение рычагов для этого режима. | pending |
| 5 | boomerang-007 | default-chest-press | seated_chest_press | Рукояти на середине груди и опора спины; проверить фактический ход вперёд. | pending |
| 8 | boomerang-010 | default-pec-deck | pec_fly | Спиной к опоре; сведение рычагов по дуге перед грудью. Проверить стартовые положения. | pending |
| 9 | boomerang-010 | default-reverse-pec-deck | rear_delt_fly | Лицом к опоре; обратное разведение на высоте плеч. Проверить предусмотренную перестановку. | pending |
| 10 | boomerang-012 | default-assisted-pullup | assisted_pullup | Перекладина и подвижная опора; проверить направление противовеса, доступный хват и платформу. | pending |
| 11 | boomerang-012 | gym-assisted-dip | assisted_dip | Брусья и подвижная опора противовеса; проверить реальную конфигурацию отдельно от подтягивания. | pending |
| 27 | boomerang-018 | gym-dual-axis-rear-delt-row | rear_delt | Положение рукоятей и движение локтей наружу на уровне плеч; отличить от обычной тяги и обратной бабочки. | pending |
| 34 | boomerang-020 | ext-b64491861d8ad75533b3 | pullup | Перекладина, устойчивость, хват и пространство под телом; собственный вес не инвентарный объект. | pending |
| 35 | boomerang-020 | ext-f5ab30e9abf389ed364b | pullup | Перекладина, устойчивость, хват и пространство под телом; собственный вес не инвентарный объект. | pending |
| 36 | boomerang-020 | ext-c1e9a4ec064cb9769069 | pullup | Перекладина, устойчивость, хват и пространство под телом; собственный вес не инвентарный объект. | pending |
| 37 | boomerang-020 | ext-b3de4054f2055b6a9fb2 | bodyweight_dip | Пара неподвижных брусьев, расстояние и устойчивость, свободная траектория; без противовеса. | pending |
| 38 | boomerang-020 | ext-43f76148764efaa39b94 | bodyweight_dip | Пара неподвижных брусьев, расстояние и устойчивость, свободная траектория; без противовеса. | pending |
| 44 | boomerang-021 | default-leg-curl | lying_leg_curl | Лежачая опора, совпадение коленной оси и рычага, валик над пятками. | pending |
| 48 | boomerang-024 | gym-machine-lateral-raise | lateral_raise | Сиденье, положение валиков, движение локтей в стороны; проверить ограничение траектории. | pending |

## Owner authorization — 2026-12-30

Owner explicitly confirms physical configuration for all 55 candidate links (14 direct, 40 conditional, 1 support-only) and authorizes production rollout and subsequent individual acceptance testing. This is owner attestation, not independent inspection. Preserve typed requirements and distinct physical inventory checks; exclude rows 7/26/40/41/43 and aggregates 011/015. Backup and validate before activation. No equipment deletion authorized now. Production activation remains pending execution.

## Live production preflight — 2026-12-30

Authorized REG.RU Shell, `START TRANSACTION READ ONLY` / `ROLLBACK`. Fresh observations: one gym, 28 equipment cards, 30 instance rows (28 present, one per card), 21 profiles, 21 revisions, 39 global modes, 21 local links, 39 local configurations and 55 existing compatibility rows. Both requirement tables are absent. All 28 cards have verified=true but no characteristics object. The cards 011/015 remain aggregated bar sets and are excluded. No separate dumbbell, handle, plate or collar card was observed. Production gym.php has no matcher integration and no equipment-requirements files were found in the application/private roots.

The exact [typed review package](boomerang-typed-requirements-production-review.json) resolves the main-mode FK and role/class from the pinned global payload, including three separate Smith bench groups. It retains all 55 rows, 45 conceptual sets, 48 typed main/bench groups, all original evidence checks and exclusions. Five mode/support-only rows (2,3,39,42,50) have no additional unresolved accessory group; 14 direct rows remain their own routes; 36 rows require atomic accessory inventory or resolved loading constraints. The owner has authorized all 55, which does not make missing physical inventory or unknown typed values match.

**No production Apply or schema migration performed in this preflight.** No new backup taken because no production mutation was started. Do not activate conditional rows as direct, fabricate accessories or change legacy availability by partial activation. Next steps: deploy the existing runtime and account-purge FK contract together via verified baseline Preview; backup and install the two reviewed requirement tables; resolve the missing atomic accessory profiles and inventory/plate-loaded quantity requirements; run exact row/FK status checks and a simulated availability diff including excluded source rows; activate in one transaction only after all gates pass. No reimport of the 115 records, no deletion, no UI change.

### Existing CI/CD Preview

[Deploy REG.RU #46](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52723769443) used baseline `ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7` and main `d600a97cf681ca664a4df32818b3f6544b0ba9b8`, apply=false and both file-repair flags false. Node check, Composer, Python tests and isolated fixture schema export passed. Remote operation failed closed: `FAILED: Manual review required for lift-diary-private/equipment-requirements.sql`. Do not bypass this guard or install the tables ahead of the updated account-purge FK contract. An explicitly reviewed narrow schema/file rollout through the existing process is needed. The typed-package regression checks passed [Equipment characteristics](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52723902470) at `0c08ed7a76dc85653b81716b395ba2f10ce813c3`; no local PHP binary was available. No production Apply or database mutation occurred.
