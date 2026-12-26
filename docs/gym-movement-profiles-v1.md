# Gym movement profiles — pilot v1

Status: implementation pilot on a feature branch; not integrated into production UI or recommendation logic.

## Goal

Introduce an explicit movement-profile data contract so equipment is no longer classified only through the broad muscle groups of its linked exercises. Preserve the existing exercise catalogue, muscle taxonomy, equipment records, club access, QR flows, physical instances and workout history semantics. Equipment/workout history is explicitly out of scope.

## Current baseline

- Base branch: `main`
- Baseline commit: `613454e7cfa18334e439fcabbeef0db7c6f200f9`
- Existing equipment catalogue and links are maintained by the current gym module and inventory scripts.
- `gym-anatomy.js` currently exports `matchingEquipment` and `machineAreaLabels`; consumers in `gym.js` depend on this contract.
- `gym-workout-fit.js` uses current gym links to assess equipment availability. This pilot must not silently change that behavior.
- Existing muscle keys and role semantics remain authoritative.

## Target concepts

1. Equipment card: physical model/card already represented by the gym catalogue.
2. Movement profile: a distinct operating mode of that equipment, with one primary movement pattern and optional secondary patterns.
3. Anatomy: muscle keys from the existing taxonomy, with roles `primary`, `secondary`, or `stabilizer`.
4. Exercise: existing catalogue entity; one exercise may be compatible with multiple equipment profiles.
5. Matching: a later explicit compatibility layer. Muscle-group overlap alone must never establish a match.

## Initial movement-pattern IDs

- `vertical-pull` — Вертикальная тяга
- `horizontal-pull` — Горизонтальная тяга
- `shoulder-extension` — Разгибание плеча
- `horizontal-shoulder-abduction` — Горизонтальное отведение плеча

The pilot intentionally starts with only patterns needed by the five back-equipment profiles. The complete pattern dictionary is a later reviewed expansion, not an excuse to add unvalidated IDs.

## Pilot equipment

- `boomerang-006`: chest-supported linear row — horizontal pull.
- `boomerang-008`: Hammer Strength Pullover — shoulder extension.
- `boomerang-009`: plate-loaded horizontal row — horizontal pull.
- `boomerang-016`: cable lat pulldown — vertical pull.
- `boomerang-018`: CYBEX VR2 Dual Axis — row mode; secondary shoulder horizontal-abduction mode remains noted but requires physical confirmation before separate activation.

All profiles are marked `functional-profile-proposed`. They are not verified claims about exact model/handle availability. Candidate exercise links are only retained where an existing catalogue ID is known. Empty `exerciseIds` is intentional and means "not approved yet", not "no suitable exercises exist".

## Compatibility and migration rules

- Additive only: no existing exercise ID is renamed, deleted or rewritten by this pilot.
- No changes to the current gym API, SQL schema, QR, instance, club membership or workout persistence.
- Do not replace `gym-anatomy.js` matching behavior until an adapter and regression tests prove parity.
- Do not automatically publish proposed matches to athletes.
- Do not create duplicate exercise records merely to represent different equipment.
- Confirm physical equipment modes, grips and movement trajectories before promoting proposed profiles to verified.
- Keep equipment history and per-machine usage analytics out of scope.

## Pilot acceptance criteria

- Five unique equipment/profile records with confirmed stable IDs exist.
- Every primary/secondary pattern resolves in the pattern dictionary.
- Muscle keys use the existing taxonomy and roles are valid.
- Profile IDs and equipment IDs are unique.
- Unknown exercise associations remain empty/pending rather than inferred from "Спина".
- Existing gym matching and workout-fit tests remain unchanged and pass when integration is later attempted.

## Next implementation stages

1. Review this data contract and verify muscle keys against the current taxonomy.
2. Add the complete movement-pattern dictionary.
3. Add a compatibility engine and admin review workflow in a separate vertical release.
4. Integrate with existing gym matching only after regression tests.
5. Extend profiles from back to chest, shoulders, arms, legs, core and universal equipment.
6. Preview and manual acceptance before any production Apply.

## Excluded from this pilot

The original four seed equipment records are explicitly described as untouched by the public inventory 005–028. The current public source files do not expose a stable equipment ID for the previously discussed #001 Chest/Back record. It is therefore excluded from this pilot rather than assigning a guessed ID. Reintroduce it only after resolving its actual database/catalog identifier from the authoritative seed data.
