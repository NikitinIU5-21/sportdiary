# Physical schema and API proposal: global equipment compatibility

Status: draft design for Issue #227. This is a proposal, not executable SQL. No live schema, API, catalogue or production data is changed.

Baseline: main `613454e7cfa18334e439fcabbeef0db7c6f200f9`. Related logical architecture: PR #228, `docs/global-equipment-compatibility-architecture.md`.

## 1. Existing contracts verified

- `gym_locations`: club identity, name/location, archive flag and revision.
- `gym_equipment`: equipment card ID, `gym_id`, JSON `data`, JSON `photos`, archive flag and revision.
- `gym_equipment_instances`: separate physical units with their own identity, inventory number, zone, presence confirmation and revision.
- `gym.php` validates equipment JSON, validates `exerciseIds` against active global exercises, writes transactionally and uses optimistic revision checks.
- `exercises` has composite primary key `(owner,id)`; global exercises use `owner=''`. Muscle detail is already part of the exercise catalogue.
- `gymChoices()` and `workoutFit()` currently use direct `machine.exerciseIds` links.
- Existing gym schema installation is CLI-only, supports `--preview|--apply`, checks for partial/incompatible schema and refuses unknown states.

The new global catalogue must not be stored only inside club equipment JSON. It must remain separate from physical equipment instances.

## 2. Proposed relational tables

All tables InnoDB. Use stable ASCII/BINARY IDs, utf8mb4 display text, explicit foreign keys, optimistic revisions and immutable approved profile revisions. Final DDL must be checked against the production MySQL version and existing migration conventions.

### 2.1 `movement_patterns`

Global controlled dictionary:
- `id VARCHAR(64) ASCII/BINARY PRIMARY KEY`
- `name VARCHAR(120) NOT NULL`, `category VARCHAR(64) NOT NULL`, `definition TEXT NOT NULL`
- `status ENUM('draft','active','retired') NOT NULL`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`, created/updated timestamps.

Example IDs: `vertical-pull`, `horizontal-pull`, `horizontal-press`, `knee-extension`. Broad groups such as «Спина» are not movement patterns.

### 2.2 `equipment_profiles`

Stable reusable equipment model/capability identity:
- `id VARCHAR(64) ASCII/BINARY PRIMARY KEY`
- `manufacturer VARCHAR(120) NOT NULL DEFAULT ''`, `model VARCHAR(120) NOT NULL DEFAULT ''`
- `profile_kind ENUM('manufacturer_model','capability_class') NOT NULL`
- `status ENUM('draft','active','retired') NOT NULL`
- `current_revision INT UNSIGNED NOT NULL`, created/updated timestamps.

A capability-class profile is allowed when the exact manufacturer/model is unknown. Text similarity alone never proves two models identical.

### 2.3 `equipment_profile_revisions`

Immutable reviewable versions:
- `profile_id`, `revision INT UNSIGNED`, `display_name VARCHAR(160)`
- `equipment_class VARCHAR(64)`, `resistance_type VARCHAR(64)`
- `profile_data JSON` for evidence and non-relational configuration facts only
- `status ENUM('draft','review','approved','retired')`
- `created_by VARCHAR(48)`, `created_at DATETIME(6)`
- PK `(profile_id,revision)`; FK to `equipment_profiles`.

An approved revision is immutable. Any meaningful edit creates a new revision. `current_revision` advances only after approval.

### 2.4 `equipment_profile_modes`

Each independent mode in a profile revision:
- `profile_id`, `profile_revision`, `mode_id VARCHAR(64) ASCII/BINARY`
- `name VARCHAR(120)`, `mode_data JSON` (plane, direction, support, grip, attachment and configuration constraints)
- `status ENUM('draft','approved','retired')`
- PK `(profile_id,profile_revision,mode_id)`
- FK to `equipment_profile_revisions`.

Multi-function equipment has multiple modes. Exercises never leak from one mode into another.

### 2.5 `equipment_mode_patterns`

Explicit pattern links for each mode:
- `profile_id, profile_revision, mode_id, pattern_id`
- `role ENUM('primary','secondary')`
- PK `(profile_id,profile_revision,mode_id,pattern_id)`
- FKs to the exact mode and `movement_patterns`.

Do not infer movement patterns from the existing broad `groups` array.

### 2.6 `exercise_movement_patterns`

Reviewed movement metadata for global exercises:
- `owner VARCHAR(48) ASCII/BINARY NOT NULL DEFAULT ''`
- `exercise_id VARCHAR(100) ASCII/BINARY NOT NULL`
- `pattern_id VARCHAR(64) ASCII/BINARY NOT NULL`
- `role ENUM('primary','secondary')`, `source ENUM('curated','legacy_review')`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`
- PK `(owner,exercise_id,pattern_id)`
- composite FK `(owner,exercise_id)` to `exercises(owner,id)`; FK to pattern.
- CHECK `owner=''` (plus mandatory application-level validation).

Keep existing exercise IDs and detailed muscle-role metadata. Personal exercises stay outside the global mapping.

### 2.7 `gym_equipment_profile_links`

Maps one installed club equipment card to a reviewed global profile revision:
- `equipment_id VARCHAR(64) ASCII/BINARY PRIMARY KEY`
- `profile_id`, `profile_revision INT UNSIGNED`
- `status ENUM('suggested','confirmed','rejected','needs_review')`
- `match_source ENUM('manual','curated','rule_suggested')`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`
- `reviewed_by VARCHAR(48) NULL`, `reviewed_at DATETIME(6) NULL`
- FK to `gym_equipment(id)`; composite FK to `equipment_profile_revisions`.

A club equipment card points to one profile revision at a time. Club-specific differences are mode restrictions, not forks of global profiles.

### 2.8 `gym_equipment_mode_config`

Club-specific enabled/disabled mode configuration:
- `equipment_id`, `profile_id`, `profile_revision`, `mode_id`
- `enabled BOOLEAN NOT NULL`, `reason VARCHAR(500) NOT NULL DEFAULT ''`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`
- PK `(equipment_id,mode_id)`
- composite FK to the equipment profile link and exact profile mode.

Recommended: include profile_id/revision to enforce the composite FK at database level. No row means the mode is not enabled until the club configuration is reviewed.

### 2.9 `exercise_equipment_compatibility`

Reviewed compatibility between one global exercise and one exact equipment movement mode:
- `owner VARCHAR(48) ASCII/BINARY NOT NULL DEFAULT ''`, `exercise_id VARCHAR(64) ASCII/BINARY NOT NULL`
- `profile_id`, `profile_revision`, `mode_id`
- `status ENUM('suggested','confirmed','rejected','needs_review')`
- `match_class ENUM('exact','strong','partial','incompatible','unknown')`
- `reason_codes JSON NOT NULL`, `evidence JSON NOT NULL`
- `provenance ENUM('rule_generated','curator_reviewed','legacy_manual')`
- `reviewed_by VARCHAR(48) NULL`, `reviewed_at DATETIME(6) NULL`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`, created/updated timestamps
- unique key `(owner,exercise_id,profile_id,profile_revision,mode_id)`
- composite FK `(owner,exercise_id)` to `exercises(owner,id)`
- composite FK `(profile_id,profile_revision,mode_id)` to `equipment_profile_modes`
- CHECK `owner=''` plus application-level validation.

Compatibility is revision-specific. Re-evaluating a new profile revision creates new results; previous decisions remain auditable.

### 2.10 Audit

The existing `club_admin_audit` is specialized for club-admin account lifecycle events (create/disable/enable/password reset) and cannot safely represent global profile/revision/compatibility changes. Reuse its transaction-and-actor-validation conventions, but add a dedicated global catalogue audit table (or a verified generic audit service if one is found) with actor, entity type/ID, action, previous/new revision, reason and timestamp. Record curator approvals and club proposals/configuration changes. This is a configuration audit only, not equipment usage history.

## 3. API boundaries

Keep current `/api/gym` and `/api/gym/admin` response contracts backward compatible. Do not send the full global catalogue in every gym list response.

Proposed routes (adapt exact dispatcher syntax to current API conventions):
- `GET /api/equipment-profiles` — paginated profile search/status.
- `GET /api/equipment-profiles/{id}` — profile, revisions and modes.
- `POST /api/equipment-profiles` — create draft; global curator only.
- `POST /api/equipment-profiles/{id}/revisions` — create draft revision.
- `POST /api/equipment-profiles/{id}/revisions/{revision}/review` — approve/reject with reason.
- `GET /api/equipment-compatibility?equipmentId=...` — read-only compatibility view for a club equipment card.
- `POST /api/equipment-compatibility/review` — confirm/reject a suggestion.
- `PUT /api/gym/admin/equipment-profile` — link club equipment to a profile revision and configure modes.

Permissions:
- Global catalogue owner and approver: platform super-administrator only. This role controls global movement patterns, equipment profiles, profile revisions and global compatibility approvals.
- Club admins may submit proposals for a new/changed global profile or compatibility rule, and may link/configure equipment only within clubs they manage. Their submissions remain draft/suggested until approved by the platform super-administrator.
- Club admins cannot create or edit approved global profiles, approve global profile revisions, or confirm global compatibility relations.
- Club admins may confirm only local equipment configuration (for example, which already-approved modes are actually available on their installed equipment), within their club scope.
- Athlete/public QR: confirmed and club-enabled compatibility only.
- Preserve temporary-account restrictions and existing club access checks.

All writes require strict schema validation, reference checks, transaction, optimistic revision, idempotency where appropriate and audit. Client input must never directly promote a suggestion to confirmed.

## 4. Read model and integration

Do not change `gymChoices()` in the first implementation.

First build a read-only server resolver returning:
- legacy direct links;
- confirmed profile-derived links;
- source (legacy/global profile);
- profile revision and mode IDs;
- match class and explanation.

It must not rewrite `gym_equipment.data.exerciseIds`.

After comparison fixtures pass, integrate incrementally:
1. Preserve all existing verified legacy links.
2. Add only confirmed profile-derived links for confirmed club mappings and enabled modes.
3. Keep unreviewed suggestions out of availability.
4. Deduplicate exercise IDs deterministically while retaining supporting equipment/mode references.
5. Keep `gym-anatomy.js` legacy fallback until movement modes are curated.

## 5. Migration and rollout

1. Confirm this proposal against production MySQL version and audit conventions. Permission ownership is decided: platform super-administrator owns/approves the global catalogue; club admins submit proposals and configure only their own club equipment.
2. Add CLI-only schema preflight with `--preview|--apply`; refuse partial/incompatible schema.
3. First migration creates empty tables only. No seeds, profile links, exercise metadata or legacy link changes.
4. Add MySQL fixtures for FKs, uniqueness, revision immutability, permissions, rollback and idempotent preview.
5. Seed movement patterns in a separate reviewed migration.
6. Curate exercise patterns and profile/mode revisions as separately reviewed data.
7. Run read-only compatibility calculation for Boomerang and compare every proposed match with manual links.
8. Add admin review UI/API.
9. Integrate read model into generator/workout-fit incrementally.
10. Preview on REG.RU and manually accept. Production Apply requires separate explicit approval.

No production SQL is run as part of this proposal.

## 6. Required tests

- clean schema accepted; partial/mismatched schema rejected;
- preview is read-only and apply repeat-safe/atomic;
- missing exercise/profile/mode/pattern/equipment FKs rejected;
- personal exercises cannot enter global compatibility;
- only approved profile revisions can be confirmed;
- approved revisions immutable;
- mode from another profile revision rejected;
- disabled local mode yields no availability;
- club A cannot access or mutate club B mapping;
- club admin cannot approve global profile/compatibility;
- club admin can submit a proposal but it remains non-public until super-admin approval;
- club admin can configure enabled modes only for equipment in managed clubs;
- platform super-admin actions produce audit;
- suggested/rejected/needs_review never appear in athlete availability;
- legacy `exerciseIds` behaviour unchanged;
- duplicate legacy/profile-derived links collapse deterministically;
- no physical instance, QR, workout or exercise IDs modified by schema migration;
- concurrent revision mismatch fails safely.

## 7. Decisions required before executable DDL

Permission model is decided:
- Platform super-administrator owns the global catalogue and is the sole approver of global profiles, revisions, movement patterns and global compatibility.
- Club administrators may submit profile/compatibility proposals and configure their own club's installed equipment and enabled modes.
- Club proposals remain draft/suggested and never become athlete-visible until approved by the platform super-administrator.
- Club administrators cannot approve or directly edit global catalogue records.

Remaining technical checks before executable DDL:
1. Audit finding: `club_admin_audit` is purpose-built for club-admin account lifecycle events, so it is not a suitable direct sink for catalogue changes. Design a dedicated global catalogue audit table unless a generic audit service is verified.
2. CI currently tests against MySQL 8.0. Production REG.RU MySQL version and CHECK constraint behaviour remain to be verified; retain application-level validation regardless.
3. Implement strict composite FK for local mode configuration.

Do not implement until these technical checks and the physical model are reviewed.

## 8. Out of scope

No equipment history/usage analytics; no changes to physical instance registry, QR navigation or club access; no per-club exercise copies; no broad-group auto-matching; no rewrite of existing `exerciseIds`; no production Apply without separate approval.


## Implementation checkpoint — PR #230

The first empty-schema implementation is in PR #230:
- 11 empty InnoDB tables, including club-submitted proposals and dedicated global catalogue audit.
- Guarded CLI `--preview|--apply` installer.
- Schema-state verification for parent tables, table set/engines, column contracts, primary keys, foreign-key counts and global-exercise CHECK constraints.
- MySQL fixture tests for preview non-mutation, empty migration, idempotence, foreign keys, mode/profile consistency, global-only exercise mappings, proposals, audit and malformed-schema rejection.

This is still a review branch. It does not seed data or change existing equipment/exercise links. Production is untouched. The migration test is included in `mysql-migration-tests.yml`; CI result is pending.
