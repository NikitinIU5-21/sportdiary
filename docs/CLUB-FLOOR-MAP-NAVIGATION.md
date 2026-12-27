# Club floor map and equipment location navigation

**Status:** architecture proposal; no production changes.  
**Product scope:** MySportDiary club floor-plan constructor and athlete-facing equipment location navigation.  
**Related issue:** [#214](https://github.com/NikitinIU5-21/sportdiary/issues/214)

## 1. Product decision

Provide one interactive map per club, with floor and room switching.

The primary athlete entry points are:

1. **My Gym** equipment card: `Where is it?`
2. **Exercise inside a composed workout:** `Where is this machine?`, only when that exercise is associated with equipment in the selected club.

Do not add this navigation action to the QR equipment passport in the first release. A person scanning a QR sticker on a machine is already standing at that machine; QR passports keep their current information/purpose.

When opened from either entry point, the map selects the correct floor and room, zooms to the placement, and highlights the exact physical equipment instance.

## 2. Verified existing building blocks

The current repository already contains:

- `gym_equipment` as the club equipment model/catalog source.
- `gym_equipment_instances` in `lift-diary-private/gym-instances.sql`, with stable `id`, `equipment_id`, inventory number, batch metadata, `zone`, archive/presence state and revision.
- `gym-instances.php` and `www/mysportdairy.ru/gym-instances.js` for the physical-instance registry.
- `gym-club-access.php` and `gym-club-access.sql` for club staff, memberships and access codes.
- `www/mysportdairy.ru/gym.js` for My Gym cards and the existing photo URL pattern `./api/gym/photo?id={equipmentId}&position={n}`.
- `gym-workout-fit.js` / `gym-workout-fit-ui.js` for workout-to-club equipment fit and club selection.
- `plan-map.js` / `plan-map-engine.js` currently implement the training muscle-load map; these names must not be mistaken for the floor-plan constructor. The floor-plan UI/engine should use distinct module names.

### Important schema observations

- The instance table currently has no `gym_id`; it references `gym_equipment.id`. The owning club must be derived and validated through the equipment model (or an explicit future FK design), not assumed from an instance row.
- `gym_equipment_instances.zone` is a free-text zone, not a normalized floor/room relation.
- An equipment model and a physical instance are different identities. Multiple instances can share one `equipment_id`, but each must have its own placement.
- Existing workout-fit logic associates exercise catalog entries with equipment models. That does not, by itself, identify one physical instance. The UI must handle zero/one/many matching placed instances explicitly.
- Existing gym photo storage/API should be reused; floor-map records must not duplicate image files or create a second equipment catalog.

## 3. Proposed domain model

Use the existing club and equipment model as authoritative parents. Add a normalized spatial layer:

### `gym_floor_levels`
- `id` CHAR(32) ASCII binary PK
- `gym_id` VARCHAR(64) ASCII binary NOT NULL FK to `gym_locations(id)`
- `name` VARCHAR(100) NOT NULL (e.g. Ground floor, 1st floor, Basement)
- `sort_order` INT NOT NULL
- `revision` INT UNSIGNED NOT NULL DEFAULT 1
- `archived_at` DATETIME(6) NULL
- timestamps

### `gym_floor_rooms`
- `id` CHAR(32) ASCII binary PK
- `gym_id` VARCHAR(64) ASCII binary NOT NULL
- `floor_id` CHAR(32) ASCII binary NOT NULL
- `name` VARCHAR(120) NOT NULL
- `sort_order` INT NOT NULL
- `revision` INT UNSIGNED NOT NULL DEFAULT 1
- `archived_at` DATETIME(6) NULL
- composite FK `(floor_id, gym_id)` to levels to prevent cross-club room assignment

### `gym_floor_plans`
One current editable plan per room initially; support versioning separately.
- `id` CHAR(32) ASCII binary PK
- `gym_id`, `floor_id`, `room_id`
- `name` VARCHAR(120) NOT NULL
- `layout_json` JSON NOT NULL: room boundary/walls, windows, doors, stairs, emergency exits, scale/unit metadata and other architectural elements
- `revision` INT UNSIGNED NOT NULL DEFAULT 1
- `published_revision` INT UNSIGNED NULL
- `updated_by` VARCHAR(48) ASCII binary
- timestamps
- unique/foreign-key constraints must enforce room/floor/club consistency

### `gym_equipment_placements`
One placement per physical instance in a room (unless a later product decision explicitly permits multiple positions).
- `instance_id` CHAR(32) ASCII binary PK/FK to `gym_equipment_instances(id)`
- `gym_id`, `floor_id`, `room_id`
- `x`, `y`, `width`, `depth` DECIMAL values in metres
- `rotation_deg` DECIMAL
- `revision` INT UNSIGNED NOT NULL DEFAULT 1
- `updated_by` and timestamps
- composite constraints must prevent a placement from pointing to a room in another club
- active placement must resolve through instance -> equipment model -> same club

### Publication/version history

Do not expose an administrator's in-progress edits to athletes. Add an immutable published snapshot/revision record (or equivalent revision table) so that:
- admin edits are drafts;
- publish atomically advances the published revision for the room/map;
- athletes read only published snapshots;
- rollback republishes a prior valid revision without destructive rewriting.

Final column types and FK details are subject to inspection of the live schema's exact collations and keys before writing migrations.

## 4. Workout exercise resolution

The workout exercise is first matched to equipment models using the existing gym-workout-fit relationship/catalog mapping.

Then resolve active physical instances and placements for the selected club:

- **No model match:** do not render the location action.
- **No placed active instances:** render a clear unavailable/not-yet-mapped message or omit the action according to UX review; never invent a location.
- **Exactly one placed instance:** open the map directly to it.
- **Multiple placed instances of the same model:** show a compact chooser (zone/room and inventory label) before opening the map. Do not select an arbitrary instance.
- **Specific instance already selected in My Gym:** open that exact instance directly.

Archived instances and unconfirmed/disabled equipment must follow the existing club visibility rules; do not make hidden equipment discoverable through the map.

## 5. Athlete map UX

- Club map shell with floor selector and room selector.
- Search equipment by displayed name.
- `Show whole club` / `Show whole floor` reset actions.
- Deep-link state identifies club + floor + room + instance; it must not grant access or contain secret credentials.
- On open: validate visibility, select floor/room, zoom to placement and show a distinct focus ring/marker plus equipment label.
- Provide nearby equipment/room landmarks for orientation.
- Pan and zoom must work on mouse, touch and mobile.
- If the published plan or placement is unavailable, show an explicit state and a route back to the equipment/workout screen.

## 6. API contract (proposed)

Public/member read:
- `GET gym/floor-map?gym={gymId}` — list visible floors/rooms and published metadata only.
- `GET gym/floor-map/room?room={roomId}` — published room geometry and visible placements.
- `GET gym/equipment-location?instance={instanceId}` — resolve a member-visible instance to published floor/room/placement.

Admin writes (authenticated club staff/super-admin only):
- create/update/archive floor;
- create/update/archive room;
- save draft room geometry;
- create/update/remove instance placement;
- publish a room/map revision;
- read revision history and restore a previous revision.

Use the repository's existing request/router conventions; these paths are logical names, not claims that endpoints already exist. Every write must validate the actor's club role server-side, validate all parent-child club relationships, and use optimistic revision checks to prevent lost updates. Public reads must enforce membership/club visibility policy and return only published data.

## 7. Workout and My Gym integration

### My Gym
Add `Where is it?` to an equipment card only when there is a resolvable placement in the currently selected club. If the equipment model has several instances, show instance/zone choices.

### Workout
Add the action inside the exercise card/details only when the current workout is fitted to a club and the exercise maps to equipment in that club. Resolve one or many physical instances using the rules in section 4.

Keep QR passport behavior unchanged in this release.

## 8. Migration and implementation sequence

1. Read-only schema audit of `gym_locations`, `gym_equipment`, `gym_equipment_instances`, club staff/membership and relevant indexes/collations.
2. Confirm current exercise-to-equipment mapping and workout data contract; document any ambiguity before implementation.
3. Add schema contract tests and reversible/guarded migration for floors, rooms, plans/revisions and placements.
4. Implement server API with role checks, ownership checks, optimistic revisions and published-only athlete reads.
5. Integrate floor/room selection into the accepted HTML constructor; bind placed objects to physical instance IDs.
6. Add My Gym entry point.
7. Add workout exercise entry point and multi-instance chooser.
8. Add browser, API, MySQL and regression tests.
9. Preview deployment only after CI is green; no production Apply until separately confirmed by the user.

## 9. Acceptance tests

- A club can contain multiple floors and rooms; room coordinates are independent.
- A placement cannot reference a room or equipment instance belonging to another club.
- Two identical machine models with different instance IDs highlight different positions.
- My Gym opens the selected instance; workout opens the sole match or asks the athlete to choose among multiple instances.
- QR passport has no new navigation button in this scope.
- Draft changes are invisible to athletes until publication.
- Moving an instance updates its location for both My Gym and workout entry points after publication.
- Archived/unconfirmed/unplaced equipment is not falsely shown as available.
- Existing gym photos are reused and not copied.
- Unauthorized staff cannot write another club's plan.
- Revision conflict returns a safe conflict response; no silent overwrite.
- Existing My Gym, workout composition and training flows remain regression-green.
- All numeric spatial dimensions are stored and presented in metres.

## Implementation supersession
The current implementation uses atomic club-wide publication, not independent room publication. See CLUB-FLOOR-MAP-DATA-MODEL.md for the implemented schema and current acceptance status. QR cards remain unchanged.


## REG.RU release validation: ES modules

The guarded REG.RU release validator explicitly allows reviewed application file extensions. The floor-map client is shipped as `www/mysportdairy.ru/gym-floor-map-client.mjs`; `.mjs` must therefore be present in the validator's extension allowlist. Without it, Preview stops with `Manual review required` even when the file is part of the exact reviewed floor-map package. This is a validation-policy correction only: unknown extensions remain blocked, package manifests and SHA checks remain mandatory, and Preview remains read-only. Regression coverage is in `scripts/test_reg_remote.py`.
