# Boomerang global catalog naming proposal — #227 / PR #246

**Review only. Not a seed, not canonical approval.** All IDs, role/class/resistance strings and mode mappings below are proposed global vocabulary (not new DB fields). Production reconciliation on 29.12.2026 found zero profile/mode/link rows, and neither of the existing requirement tables; no populated production vocabulary can be reused. Fixture tests use role names `free_weight` / `support`, classes `dumbbell` / `bench` / `adjustable_bench`; those are examples, not a complete approved taxonomy. Proposed additional tokens `machine`, `accessory` and resistance strings require owner review. Keep candidate manifest unchanged until approved.

## Evidence and bounds

- Historical inventory: [scripts/gym-inventory-005-028.json](../scripts/gym-inventory-005-028.json), blob `4f54756d5baec6052893559fa59410a542b3dded`; card name/brand/model/resistance metadata is historical.
- Original photo review: [protocol](boomerang-final-photo-review-2026-12-28.md), blob `e12978cf48c7e14a8f0e2fd4be7a6bf95c2ebb7b`; observations from earlier review, no new independent inspection here.
- [Production read-only audit](https://github.com/NikitinIU5-21/sportdiary/issues/227#issuecomment-8183147881): 21 candidate cards present in records, 55 legacy pairs, no active links in the new model. No local physical/configuration confirmation beyond recorded presence flags.
- [Candidate manifest](boomerang-population-candidate-manifest.json) retains all 55 rows, 39 proposed modes, 45 conceptual requirement alternatives and every original check. All unresolved FK/revisions and approval gates stay untouched.

## A. 21 proposed global capability classes

Use `profile_kind=capability_class` for these initial proposals (club-independent ID; any manufacturer/model metadata is a reference observation, not a restriction on a capability class). A manufacturer/model-specific record may be considered later, if actual model-specific mechanics demand it. Do not populate manufacturer/model columns of a generic class from a single club card. `none` below means the equipment supplies no independent resistance: external free weights or the athlete's own bodyweight may still be required. No load or unit inferred.

| Card | Historical name | Proposed global profile ID | Proposed role / class / resistance | Brand / model evidence | Source / caution |
|---|---|---|---|---|---|
| 005 | HOIST HD-1500 — мультижим | `capability_multi_press` | `machine` / `multi_press` / `weight_stack` | HOIST / HD-1500 | [#34](https://github.com/NikitinIU5-21/sportdiary/issues/34); exact model marking in historical photo review |
| 006 | Наклонная линейная тяга с упором грудью | `capability_chest_supported_linear_row` | `machine` / `chest_supported_linear_row` / `plate_loaded` | — / — | [#35](https://github.com/NikitinIU5-21/sportdiary/issues/35); linear guides, chest support and plate pins |
| 007 | Life Fitness — жим от груди сидя | `capability_seated_chest_press` | `machine` / `seated_chest_press` / `weight_stack` | Life Fitness / — | [#36](https://github.com/NikitinIU5-21/sportdiary/issues/36); CHEST PRESS is a function label, not a SKU |
| 008 | Hammer Strength — пуловер | `capability_lever_pullover` | `machine` / `lever_pullover` / `plate_loaded` | Hammer Strength / — | [#37](https://github.com/NikitinIU5-21/sportdiary/issues/37); PL-PO remains provisional |
| 010 | Бабочка / обратная бабочка | `capability_pec_fly_rear_delt` | `machine` / `pec_fly_rear_delt` / `weight_stack` | — / — | [#39](https://github.com/NikitinIU5-21/sportdiary/issues/39); Flex Fitness provisional; verify both configurations |
| 012 | Гравитрон — подтягивания и брусья | `capability_assisted_pullup_dip` | `machine` / `assisted_pullup_dip` / `assisted_counterweight` | — / — | [#41](https://github.com/NikitinIU5-21/sportdiary/issues/41); stack supplies assistance, never additional load |
| 013 | Скамья Скотта | `capability_preacher_curl_bench` | `support` / `preacher_curl_bench` / `none` | — / — | [#42](https://github.com/NikitinIU5-21/sportdiary/issues/42); support only; separate weight required |
| 014 | HOIST — гакк-приседания | `capability_hack_squat` | `machine` / `hack_squat` / `plate_loaded` | HOIST / — | [#43](https://github.com/NikitinIU5-21/sportdiary/issues/43); exact model not established; load source from inventory |
| 016 | Верхний блок — вертикальная тяга | `capability_lat_pulldown` | `machine` / `lat_pulldown` / `weight_stack` | — / — | [#45](https://github.com/NikitinIU5-21/sportdiary/issues/45); station and separate interchangeable handles |
| 017 | Регулируемая универсальная скамья | `capability_adjustable_bench` | `support` / `adjustable_bench` / `none` | — / — | [#46](https://github.com/NikitinIU5-21/sportdiary/issues/46); four coarse support modes remain draft; no angle values |
| 018 | CYBEX VR2 — горизонтальная тяга / задние дельты | `capability_dual_axis_row_rear_delt` | `machine` / `dual_axis_row_rear_delt` / `weight_stack` | CYBEX / VR2 Dual Axis Row / Rear Delt | [#47](https://github.com/NikitinIU5-21/sportdiary/issues/47); historical markings; row route 26 still deferred |
| 019 | Машина Смита | `capability_smith_machine` | `machine` / `smith_machine` / `plate_loaded` | — / — | [#48](https://github.com/NikitinIU5-21/sportdiary/issues/48); integrated bar not separate accessory; working plates and separate bench unresolved |
| 020 | Турник, брусья и пресс | `capability_power_tower` | `support` / `power_tower` / `none` | — / — | [#49](https://github.com/NikitinIU5-21/sportdiary/issues/49); bodyweight effort; actual forearm/back support and loops not confirmed |
| 021 | Сгибание ног лёжа | `capability_lying_leg_curl` | `machine` / `lying_leg_curl` / `weight_stack` | — / — | [#50](https://github.com/NikitinIU5-21/sportdiary/issues/50); lying variant only |
| 022 | Горизонтальная скамья со стойками | `capability_flat_barbell_bench_station` | `support` / `flat_barbell_bench_station` / `none` | — / — | [#51](https://github.com/NikitinIU5-21/sportdiary/issues/51); rack + bench is one observed station; external bar and plates separately; do not treat as separate portable bench |
| 023 | Hammer Strength — сгибание рук на бицепс | `capability_lever_preacher_curl` | `machine` / `lever_preacher_curl` / `plate_loaded` | Hammer Strength / — | [#52](https://github.com/NikitinIU5-21/sportdiary/issues/52); PL-BI remains provisional |
| 024 | Дельта-машина | `capability_seated_lateral_raise` | `machine` / `seated_lateral_raise` / `weight_stack` | — / — | [#53](https://github.com/NikitinIU5-21/sportdiary/issues/53); paired pads; independence not established |
| 025 | Impulse — сведение рук стоя | `capability_standing_lever_chest_fly` | `machine` / `standing_lever_chest_fly` / `plate_loaded` | Impulse / — | [#54](https://github.com/NikitinIU5-21/sportdiary/issues/54); IFP1206 remains provisional |
| 026 | Nautilus — регулируемая скамья для пресса | `capability_decline_crunch_bench` | `support` / `decline_crunch_bench` / `none` | Nautilus / — | [#55](https://github.com/NikitinIU5-21/sportdiary/issues/55); F3 provisional; mandatory leg support, effort is own bodyweight |
| 027 | HOIST — наклонный жим ногами | `capability_incline_leg_press` | `machine` / `incline_leg_press` / `plate_loaded` | HOIST / — | [#56](https://github.com/NikitinIU5-21/sportdiary/issues/56); CF-3355 in inventory but reviewed photos only establish brand; exact model pending |
| 028 | Четырёхблочный кроссовер | `capability_cable_crossover` | `machine` / `cable_crossover` / `weight_stack` | — / — | [#57](https://github.com/NikitinIU5-21/sportdiary/issues/57); simultaneous appropriate cable configurations and handles pending |

## B. External atomic item vocabulary

This is a minimal, conceptual accounting proposal, not proof of inventory. Source tokens are from the manifest; these classes and typed values need explicit review. For handle_type a single string cannot express multiple independent functional grips; preserve alternatives only after each actual handle is reviewed, do not manufacture a new multi-value field. No exact angles/diameters/connectors, no bundled inventory, no fictitious amounts.

| Manifest concept | Proposed role / class | Proposed existing characteristic | Physical gate |
|---|---|---|---|
| `fixed_ez_bar` | `free_weight / fixed_barbell` | bar_shape=ez | One independently counted fixed-weight EZ bar; weight known when required. |
| `ez_bar` | `free_weight / barbell` | bar_shape=ez | Separate loadable EZ bar. Loaded alternative also requires appropriate individual plates and collars. |
| `compatible_fixed_straight_bar` | `free_weight / fixed_barbell` | bar_shape=straight | One fixed straight bar; actual grip and suitability verified; not aggregate 011. |
| `compatible_straight_bar` | `free_weight / barbell` | bar_shape=straight | One loadable straight bar, appropriate separate plates/collars; not aggregate 015. |
| `compatible_plates` | `free_weight / weight_plate` | No condition assigned | Count separate plates; appropriate quantity/load and suitability pending. Do not prescribe count from photos. |
| `compatible_collars` | `accessory / collar` | No condition assigned | Count separate collars; suitability and quantity pending; not bundled with bar. |
| `dumbbell` | `free_weight / dumbbell` | weight_kg when required; equal_weight for pairs | One physical dumbbell per instance. Confirm matching known positive weight for two-item sets. |
| `overhand_handle` | `accessory / cable_handle` | handle_type unresolved | Could be several compatible grips; no inferred overlap with wide or straight. |
| `wide_handle` | `accessory / cable_handle` | handle_type unresolved | Actual wide suitable grip reviewed; no numeric width. |
| `neutral_handle` | `accessory / cable_handle` | handle_type unresolved | Actual neutral grip; no connector modeling. |
| `single_handle` | `accessory / cable_handle` | handle_type unresolved | Two distinct items for rows 53/54, not a duplicated handle. |
| `straight_handle` | `accessory / cable_handle` | handle_type unresolved | Actual appropriate straight grip; do not equate to overhead/wide automatically. |
| `rope_handle` | `accessory / cable_handle` | handle_type unresolved | One rope attachment; not two independently counted endpoints. |
| `separate_bench` | `support / adjustable_bench or bench` | Existing flat/incline/upright mode only | Separate suitable instance. Do not assume fixed rack bench 022 can be moved to Smith. |

## C. Targeted review checklist

- Club administrator: separately enumerate and confirm real physical grifs/fixed bars, dumbbells, disks, collars and cable handles, one item per instance; group identical objects by card only if their characteristics are identical. In the actual read-only audit 011/015 were aggregate records, not evidence for any of the component objects. Do not split them implicitly or assume historical 10–55 kg contents are still present. Other cards 001–004 are out of scope.
- For each distinct atom record the real shape/type and weight where applicable; check physical compatibility/suitability, working loading and safety conditions from the source matrix. Loaded variant rows 4,6,14,28–33,47,49,51,52 remain unresolved; null accessory list is not absence of a requirement. No number of plates/collars inferred.
- Club admin reviews each machine mode in the actual configuration; shared modes stay fail-closed until row checks are resolved. For 017 verify the coarse support positions; 020 free hang/loops not part of approved candidate routes; 028 simultaneous compatible working configuration not implied by photos.
- Super-admin reviews vocabulary, 21 canonical capability IDs and resistance semantics, all external item concepts and mode mapping before any actual FK or revision resolution. Rows 7,26,40,41,43 withheld; 011/015 excluded. No new profiles, links, requirements or local confirmations are created by this document.
- On a future approved draft seed, validate whole global catalog and cross-club behavior: confirmed direct/approved requirements suppress legacy fallback globally per exercise ID. Draft/review records must not change availability. Preserve direct alternate routes for 1/5; do not activate incomplete global coverage. Before activation require successful isolated integration tests, actual atom inventory and configuration review, exact reviewed SHA and separate approval.

No production data/schema/UI writes, no Apply. This is the owner review queue, not a live catalog.
