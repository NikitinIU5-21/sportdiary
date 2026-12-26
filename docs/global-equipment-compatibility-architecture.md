# Global equipment catalogue and cross-club exercise compatibility

Status: architecture proposal for Issue #227. Documentation-only branch; no runtime behaviour, database, API, catalogue or production changes.

## 1. Product outcome

Maintain one shared exercise catalogue. Each club maintains its own installed equipment inventory, but equipment that uses the same validated global profile and movement mode can reuse the same reviewed exercise-compatibility rules.

When a new club is connected:
- existing exercises are not copied or recreated;
- the club's equipment is linked to an existing global equipment profile, or a new profile is proposed and reviewed;
- compatible exercises are suggested from the shared catalogue;
- only reviewed/confirmed compatibility is exposed as confirmed availability to athletes.

The global profile describes a model or equipment capability. The club equipment record describes what is actually installed at that club. Physical equipment instances remain the existing separate concept. Equipment history and usage analytics are out of scope.

## 2. Current implementation findings

Verified against `main` at baseline `613454e7cfa18334e439fcabbeef0db7c6f200f9`:

- `generator-wizard.js::gymChoices(data, catalog)` currently builds `gym.links` exclusively from `machine.exerciseIds` for non-archived, verified equipment in each gym.
- `availableCatalog(catalog, "gym", gym)` includes only exercises present in that direct-link map.
- `gym-workout-fit.js::workoutFit()` treats those links as evidence that an exercise is available in the selected gym; its replacement flow also uses the existing exercise-to-exercise comparison.
- `gym-anatomy.js::machineAnatomicalAreas()` currently derives a machine's anatomical areas from primary muscles of the linked exercises. This is the reverse dependency that the movement-profile pilot is intended to remove.
- `muscle-classification.js` already provides detailed muscle classification and roles: `primary`, `secondary`, and `stabilizer`.
- Current equipment records contain fields such as `id`, `gymId`, `name`, `brand`, `model`, `groups`, `resistance`, `quantity`, `verified`, `notes`, `setup`, and `exerciseIds`.
- The existing public inventory example `boomerang-016` is a verified cable lat-pulldown record with direct `exerciseIds`. These links must remain usable during migration.

The shared exercise catalogue exists today, but cross-club availability is not yet inferred from reusable equipment profiles. A new club currently needs direct exercise links on its own equipment records.

## 3. Logical data model

This is a logical model, not a final SQL migration. Exact storage and API contracts must be designed against the current private gym API and deployed schema before implementation.

### 3.1 Global movement-pattern dictionary

A stable, versioned dictionary of movement patterns, for example:
- `vertical-pull`
- `horizontal-pull`
- `shoulder-extension`
- `horizontal-shoulder-abduction`
- later: press, elbow flexion/extension, knee flexion/extension, hip hinge, squat, etc.

Each pattern has a stable ID, localized name, category, concise biomechanical definition and optional explicitly reviewed compatibility relationships. Similar names are not enough to establish compatibility.

### 3.2 Global equipment profile

Represents a reusable equipment model or capability class. Suggested logical fields:
- stable `profileId`;
- manufacturer and model identifiers, when known;
- display name and equipment class;
- profile revision;
- resistance mechanism;
- required/available attachments and adjustment capabilities;
- review status and evidence/source;
- one or more movement modes.

A profile must not be identified by a guessed manufacturer model number. If the exact model is unknown, use a clearly named capability profile and keep manufacturer/model unverified.

### 3.3 Movement mode

A mode is one independently usable movement configuration of an equipment profile. Examples:
- multi-press: horizontal press, incline press, overhead press;
- pec-deck: chest fly, reverse fly;
- dual-axis machine: row, reverse fly;
- cable station: a configured cable movement, with pulley position and attachment requirements.

Suggested fields:
- stable `modeId` within a profile;
- localized name;
- one primary movement pattern and optional secondary patterns;
- muscle links using existing muscle keys and roles;
- mechanical constraints: movement plane, direction, support/seat configuration, grip/attachment requirements, unilateral/bilateral capability where verified;
- resistance mechanism;
- evidence and review status.

A mode is not a physical equipment instance and does not create an equipment history.

### 3.4 Club equipment record

The existing club-specific equipment record remains the source of truth for what is installed:
- existing equipment ID and `gymId`;
- existing display name, quantity, zone, photos, setup and verification fields;
- optional reference to a global `profileId` and selected profile revision;
- optional local capability/attachment overrides;
- enabled/disabled mode IDs for that actual installed configuration;
- local review status.

If a club has an older or incomplete version of a model, local overrides can restrict modes. A global profile must not imply that every configuration of the model has every accessory or operating mode.

### 3.5 Exercise movement metadata

The existing exercise catalogue and its IDs remain canonical. Additive metadata describes:
- one or more movement patterns, with one primary pattern where appropriate;
- required equipment/capabilities and permitted resistance families;
- movement mechanics and attachment requirements;
- existing detailed muscle links and their roles;
- optional execution/technique variant information when it materially changes compatibility.

Do not clone an exercise per club or per equipment model. If two records describe genuinely different techniques or exercise identities, keep them distinct according to catalogue governance; equipment compatibility alone is not a reason to duplicate them.

### 3.6 Compatibility relation

A compatibility record connects one exercise to one equipment movement mode, not merely to a broad equipment group.

Suggested logical fields:
- `exerciseId`;
- `profileId` and `modeId`;
- profile/mode revision evaluated;
- status: `suggested`, `confirmed`, `rejected`, `needs_review`;
- match class: `exact`, `strong`, `partial`, `incompatible`, `unknown`;
- machine-readable reason codes and human-readable explanation;
- evidence/provenance: rule-generated, curator-reviewed, club override, or legacy manual link;
- reviewer and timestamps where the current audit model permits.

A confirmed global compatibility can be reused by clubs linked to the same validated profile/mode revision, subject to local configuration restrictions. A club-specific exception must not rewrite the global rule.

## 4. Matching and review rules

Use a deterministic, explainable rules engine. Do not use a language model as the authority for exercise availability.

### Stage A — hard compatibility gates

Reject or mark unknown where:
- required equipment, attachment or configuration is absent;
- the movement cannot physically be performed with the mode;
- the mode is disabled or not verified for the installed configuration;
- the exercise is archived, removed, personal, or otherwise not eligible for global recommendations.

Unknown metadata must produce `unknown/needs_review`, not a guessed positive match.

### Stage B — positive evidence

Evaluate in this order:
1. exact primary movement-pattern match, or an explicitly approved compatible pattern relation;
2. match of target muscles using exact existing muscle keys and `primary` role;
3. mechanical compatibility: plane, direction, support, grip and attachment requirements;
4. resistance compatibility;
5. supporting-muscle overlap as a secondary signal only.

A broad group such as «Спина» is never sufficient. Supporting or stabilizing muscle overlap alone must never create a positive match.

### Result classes

- `exact`: movement pattern and mechanics match; target-muscle evidence is consistent.
- `strong`: the movement is mechanically valid and target-muscle evidence is strong, with a known non-critical variation.
- `partial`: useful as an alternative, but differs in movement or emphasis; keep separate from primary recommendations.
- `incompatible`: a hard constraint fails.
- `unknown`: required metadata is missing or unverified.

Do not rely on an arbitrary percentage as the only decision rule. If a numeric score is later introduced for sorting within a class, preserve the hard gates and show reason codes.

### Publication policy

- Automatically generated matches start as `suggested`.
- Only confirmed global rules or confirmed local overrides can contribute to confirmed athlete-facing availability.
- The platform super-administrator owns the global catalogue and is the sole approver of global equipment profiles, revisions, movement patterns and compatibility rules. Club administrators may submit proposals and configure equipment only in their managed clubs, but cannot approve or edit global catalogue records. Proposals remain non-public until super-administrator approval.
- Rejected suggestions must not reappear as new suggestions unless the relevant exercise, mode or profile revision changes.

## 5. Profile reuse across clubs

1. Club A has equipment linked to global profile P, mode M, revision R.
2. Compatibility rules for P/M/R are reviewed and confirmed.
3. Club B adds the same model and links its equipment record to P/M/R.
4. The system reuses the reviewed exercise compatibility without duplicating exercises or manually creating each direct link.
5. Club B's local configuration can disable unavailable modes or attachments.
6. If the equipment is a different model or cannot be confidently matched, the system proposes a profile mapping for review rather than silently reusing one.

This makes the global catalogue reusable while preserving each club's actual inventory and configuration.

## 6. Versioning and change safety

- Global profiles and movement modes are revisioned.
- Compatibility records refer to the revision they were reviewed against.
- A new profile revision does not silently rewrite club overrides or previously confirmed decisions.
- Changes to movement pattern, mechanics, attachments or primary muscle roles mark affected suggestions for review.
- Purely cosmetic metadata changes need not invalidate compatibility.
- Retain the previous revision long enough to compare and roll back a bad profile update.
- Any migration from legacy links must preserve provenance and be reversible.

## 7. Legacy migration and backwards compatibility

The existing `machine.exerciseIds` field remains authoritative during the transition.

Migration rules:
- Do not infer global compatibility automatically from legacy direct links. A manually selected link may encode local knowledge or a historical workaround.
- Preserve existing direct links and their current athlete-facing behaviour.
- Record their provenance as legacy/manual when a compatibility relation is later created.
- Introduce dual-read behaviour only after tests prove the result set is not reduced or broadened unexpectedly.
- Prefer confirmed profile compatibility for new cross-club matches; keep legacy links as a fallback until each record is reviewed.
- Never delete or rewrite existing exercise IDs, muscle classifications, club IDs, QR links or physical-instance references as part of this design stage.

## 8. Integration points

The implementation will eventually touch:
- `generator-wizard.js::gymChoices` — build per-gym availability from confirmed compatibility plus preserved legacy links.
- `availableCatalog` — expose only eligible exercises for the selected club.
- `gym-workout-fit.js::workoutFit` — validate and suggest replacements using the same compatibility evidence.
- `gym-anatomy.js::machineAnatomicalAreas` — derive equipment anatomy from movement-mode muscle metadata, with legacy fallback during migration.
- existing gym administration UI/API — profile linking, mode configuration, review and local overrides.

Do not change all of these in one release. Add a read-only compatibility calculation first, compare it with current direct links, then integrate one consumer at a time.

## 9. Acceptance scenarios

1. **Same model, two clubs:** both clubs reuse the same confirmed global profile/mode compatibility without duplicating exercises.
2. **Different model, same movement:** the engine suggests candidates based on explicit movement/mechanical/anatomical evidence; it does not assume equivalence from the muscle group.
3. **Multi-mode equipment:** exercises for one mode do not leak into another mode.
4. **Missing attachments:** a cable exercise requiring an unavailable attachment is not confirmed as available.
5. **Unverified equipment:** suggestions remain pending and are not athlete-visible as confirmed availability.
6. **Legacy links:** existing verified direct links continue to work unchanged.
7. **Profile revision:** affected mappings are marked for review; unrelated club settings remain unchanged.
8. **Universal equipment:** dumbbells, barbells, benches, Smith machines and cable stations use capability profiles rather than one misleading fixed muscle specialization.
9. **Workout fit:** availability and replacements remain deterministic and do not recommend personal, archived or removed exercises.
10. **Club isolation:** an equipment record and local override from one club never leaks into another club.

## 10. Delivery sequence

1. Complete and separately review the movement-profile pilot in PR #226.
2. Verify the pilot's muscle keys and equipment IDs against authoritative data.
3. Approve this logical model and define the physical schema/API based on the actual private gym storage.
4. Implement a read-only compatibility engine with fixtures for Boomerang.
5. Compare proposed results with existing `exerciseIds`; investigate every difference.
6. Add administrator review and global profile reuse.
7. Integrate `gymChoices`, anatomy filtering and workout-fit incrementally with regression tests.
8. Expand the profile catalogue to all Boomerang equipment and then other clubs.
9. Publish a Preview and complete manual acceptance before separately approved production Apply.

## 11. Explicit non-goals

- No equipment history, usage analytics or machine event log.
- No per-club copies of the exercise catalogue.
- No automatic rewriting of existing links.
- No changes to QR, club access, physical equipment instance identity or workout records in the design-only stage.
- No production Apply as part of this architecture proposal.
