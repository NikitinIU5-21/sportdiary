# Floor-map data model and API contract

**Status:** design refinement completed; implementation not started.  
**Related:** [Issue #214](https://github.com/NikitinIU5-21/sportdiary/issues/214), [PR #215](https://github.com/NikitinIU5-21/sportdiary/pull/215)  
**Branch:** `docs/club-floor-map-navigation`  
**Scope:** documentation and read-only schema inspection only. No migration or production changes.

## 1. Verified existing schema

Source files inspected on `main`:

- `lift-diary-private/gym-instances.sql` — `gym_equipment_instances`
- `lift-diary-private/gym-club-access.sql` — staff and membership tables
- `lift-diary-private/gym-instances.php` — runtime schema contract
- `lift-diary-private/gym-club-access.php` — runtime schema contract
- `lift-diary-private/gym.php` — catalogue and member access rules

Confirmed contracts:

| Existing table | Relevant contract | Design consequence |
|---|---|---|
| `gym_locations` | referenced by club-access and equipment FKs as club parent; ID is VARCHAR(64) ASCII/ASCII_BIN | New club FK must use the same type/collation |
| `gym_equipment` | model ID VARCHAR(64) ASCII/ASCII_BIN; has `gym_id`; equipment data/photos are stored here | Use as authoritative model and club owner |
| `gym_equipment_instances` | ID CHAR(32) ASCII/ASCII_BIN; `equipment_id` VARCHAR(64) ASCII/ASCII_BIN; inventory_no BIGINT UNSIGNED AUTO_INCREMENT; zone VARCHAR(100); archived/presence_confirmed/revision | Placement identifies one physical instance; derive club through equipment_id |
| `gym_club_staff` | staff row links `gym_id` and `account_login`; active status represented by nullable `revoked_at` | Reuse existing club-admin authorization; never trust client role |
| `gym_memberships` | `gym_id` + `account_login`, status active/suspended | Member read access must follow current membership/club policy |
| workout fit | exercise-to-model compatibility produces `row.machines`; it does not select a physical instance | Add a second resolution step from model to active instances and published placements |

Important constraints:

- `gym_equipment_instances` does **not** contain `gym_id`. Do not add a duplicated ownership field unless a later measured query/performance need justifies it.
- `zone` is free text. It cannot safely represent normalized floor/room IDs.
- The model ID and instance ID are different identifiers.
- A model can have multiple physical instances; every placement must reference an instance ID.
- `plan-map.js` and `plan-map-engine.js` are the muscle-load map, not the physical room planner. New floor-map modules must have distinct names.

## 2. Proposed normalized model

All geometry is stored in metres. Coordinates are local to the room, not global to the club.

### `gym_floor_levels`

- `id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY`
- `gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `name VARCHAR(100) NOT NULL`
- `sort_order INT NOT NULL DEFAULT 0`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`
- `archived_at DATETIME(6) NULL`
- `created_at DATETIME(6) NOT NULL`, `updated_at DATETIME(6) NOT NULL`
- FK `gym_id -> gym_locations(id)`
- index `(gym_id, archived_at, sort_order)`
- unique parent key `(id, gym_id)` for tenant-safe child FKs

### `gym_floor_rooms`

- `id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY`
- `gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `floor_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `name VARCHAR(120) NOT NULL`
- `sort_order INT NOT NULL DEFAULT 0`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`
- `archived_at DATETIME(6) NULL`
- timestamps
- FK `gym_id -> gym_locations(id)`
- composite FK `(floor_id, gym_id) -> gym_floor_levels(id, gym_id)`
- unique parent key `(id, gym_id, floor_id)`
- index `(gym_id, floor_id, archived_at, sort_order)`

### `gym_floor_plans`

One plan per room in the first version; revision history is immutable and separately stored.

- `id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY`
- `gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `floor_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `room_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `name VARCHAR(120) NOT NULL`
- `layout_json JSON NOT NULL` — walls/room contour, windows, doors, stairs, emergency exits, scale metadata and architectural objects
- `revision INT UNSIGNED NOT NULL DEFAULT 1`
- `published_revision INT UNSIGNED NULL`
- `updated_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL`
- timestamps
- unique `(room_id)` and composite FK `(room_id, gym_id, floor_id) -> gym_floor_rooms(id, gym_id, floor_id)`
- FK `updated_by -> accounts(login)` if nullability and account lifecycle permit; otherwise audit actor stored according to existing audit convention

### `gym_floor_plan_revisions`

Immutable snapshots; separates administrator draft from athlete-visible publication.

- `id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY`
- `plan_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `revision INT UNSIGNED NOT NULL`
- `layout_json JSON NOT NULL`
- `created_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `created_at DATETIME(6) NOT NULL`
- `published_at DATETIME(6) NULL`
- `published_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL`
- unique `(plan_id, revision)`, FK to plan and account audit fields
- published revision pointer is advanced transactionally; athlete endpoints only read the published snapshot

### `gym_equipment_placements`

One active placement per physical instance in the initial release.

- `instance_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY`
- `gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `floor_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `room_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`
- `x_m DECIMAL(10,3) NOT NULL`, `y_m DECIMAL(10,3) NOT NULL`
- `width_m DECIMAL(10,3) NOT NULL`, `depth_m DECIMAL(10,3) NOT NULL`
- `rotation_deg DECIMAL(7,3) NOT NULL DEFAULT 0`
- `revision INT UNSIGNED NOT NULL DEFAULT 1`
- `updated_by VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL`
- timestamps
- FK `instance_id -> gym_equipment_instances(id)`
- composite FK `(room_id, gym_id, floor_id) -> gym_floor_rooms(id, gym_id, floor_id)`
- index `(gym_id, floor_id, room_id)`

**Ownership enforcement:** Because the instance table lacks `gym_id`, a composite SQL FK cannot directly prove that `instance_id` belongs to `gym_id`. Every write transaction must join instance -> equipment -> location and assert the derived `gym_equipment.gym_id` equals placement `gym_id`. Athlete reads must use the same join and current visibility predicates. Do not rely on client-provided IDs.

## 3. API contract (logical routes; adapt to existing router conventions)

### Member reads

- `GET gym/floor-map?gym_id={id}` — visible floors/rooms and published revision metadata.
- `GET gym/floor-map/room?room_id={id}` — published room layout and visible equipment placements.
- `GET gym/equipment-location?instance_id={id}` — resolves a member-visible physical instance to its published room/coordinates.

Responses must include stable IDs, display names, floor/room names, metre-based geometry and published revision. Do not return drafts or internal permission metadata.

### Club-admin writes

- floor create/update/archive;
- room create/update/archive;
- plan draft save with `expected_revision`;
- placement create/update/remove with `expected_revision`;
- publish revision;
- list and restore prior revisions.

All writes require authenticated server-side club-admin/super-admin authorization. Validate club ownership through parent records and equipment join. Use transactions and optimistic concurrency; return conflict (HTTP 409) on stale revisions.

## 4. Equipment resolution rules

1. My Gym entry from a selected equipment model resolves active, presence-confirmed physical instances in the selected club.
2. Workout entry first resolves compatible equipment models using the existing `row.machines` contract, then resolves active physical instances and published placements.
3. No model match: do not show navigation action.
4. No placed instance: show a clear not-mapped state; never fabricate coordinates.
5. One placed instance: open map directly.
6. Multiple placed instances: ask athlete to choose by inventory label and room/zone.
7. QR passport remains unchanged; no navigation button is added there in this release.

## 5. Migration safeguards

- Migration must be additive, idempotent/guarded and reversible where safe.
- Do not rewrite or backfill current equipment records automatically.
- Create empty floor/room/plan/placement tables; initial data entry is an explicit club-admin action.
- Validate exact live schema keys/collations and table names before final SQL.
- Add schema contract tests modelled on `gymRegistryState()` and `gymClubAccessState()`.
- Do not execute migration on production before CI, Preview, backup verification and separate explicit Apply approval.

## 6. Implementation status

| Work item | Status |
|---|---|
| Product scenario and entry points | Accepted |
| Read-only inspection of equipment, instance, access and workout-fit contracts | Completed from repository source |
| Normalized schema proposal | Drafted in this document |
| Final SQL migration | Not started |
| Schema contract tests | Not started |
| Server read/write API | Not started |
| Constructor floor/room integration | Not started |
| My Gym navigation button | Not started |
| Workout exercise navigation button | Not started |
| Browser/API/regression tests | Not started |
| Production deployment | Not started; no production changes |

## 7. Next implementation step

Before writing migration SQL, inspect exact `gym_locations` and `gym_equipment` CREATE TABLE definitions, key/index names, account-login nullability, and the repository's migration runner conventions. Then author migration + schema contract tests in the feature branch only.


## 8. Exact parent DDL and migration-runner findings (24.12.2026)

Additional source inspection completed:

- `lift-diary-private/gym.sql`: `gym_locations.id` is `VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY`; `gym_equipment.id` has the same type; `gym_equipment.gym_id` has the same type and FK to `gym_locations(id)`.
- `lift-diary-private/schema.sql`: `accounts.login` is `VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY`.
- `scripts/migration_engine.php` + `scripts/migrations.json`: the generic migration engine currently supports only adding nullable columns to existing tables. It does not create normalized tables, indexes, or foreign keys. Do not force this migration through the generic JSON manifest.
- Existing domain-specific installers (`gymRegistryInstall()`, `gymClubAccessInstall()`) use information_schema state checks, strict schema contracts, guarded installation and explicit CLI `--preview|--apply`. The floor-map module should follow this pattern with its own `gymFloorMapState()` and `gymFloorMapInstall()`.
- Existing test conventions use isolated MySQL fixture databases and assert pending -> install -> ready, idempotent install, endpoint permission failures, concurrency/revision checks, and invalid ownership.

### Refined DDL decisions

- Use the exact parent types above for `gym_id`, `updated_by`, and `created_by` references.
- Child tables should carry `gym_id` for tenant-scoped queries and composite FK enforcement to their floor/room parents.
- Because MySQL requires an indexed unique parent key for composite FKs, add explicit unique keys on `(id,gym_id)` for floors and `(id,gym_id,floor_id)` for rooms.
- Keep instance ownership derived by joining `gym_equipment_instances.equipment_id` to `gym_equipment.id`; placement writes must lock and validate this chain in one transaction.
- The migration must be a purpose-built domain installer (not `scripts/migration_engine.php`) because it creates several tables, unique/index keys, and foreign keys.
- Use InnoDB, explicit ASCII binary ID collations, UTC timestamps, and a schema-state validator that checks engines, column types/nullability/collations, required indexes and exact FK targets before returning `ready`.
- Installation must refuse partial/incompatible states; it must not silently repair schema drift.

### Current implementation gate

The exact parent DDL and installer pattern are now confirmed from repository source. The next coding step can be a feature-branch-only domain installer + schema-state validator + MySQL fixture test. It must not be executed against production.

## 9. Schema installer implementation status (24.12.2026)

Implemented in feature branch `feature/gym-floor-map-schema-release`:

- `lift-diary-private/gym-floor-map.sql`: five normalized InnoDB tables for floors, rooms, plans, immutable plan revisions and physical equipment placements.
- `lift-diary-private/gym-floor-map.php`: strict `information_schema` schema contract, exact column/index/FK validation, guarded idempotent installer. Partial or incompatible states are rejected.
- `lift-diary-private/migrate-gym-floor-map.php`: CLI-only `--preview|--apply`; Preview uses a read-only transaction and Apply runs only when explicitly invoked.
- `scripts/test-gym-floor-map-mysql.php`: isolated MySQL fixture coverage for pending/ready state, read-only Preview, repeatable installation, cross-club floor rejection, immutable revision uniqueness, physical-instance FK and schema drift.
- `.github/workflows/mysql-migration-tests.yml`: PHP lint and the new MySQL fixture test added to CI.

**Not yet implemented:** map read/write API, role checks for floor-map actions, constructor UI, athlete navigation, placement ownership validation in application transactions, browser tests and deployment.

The migration CLI has not been executed against production. The schema fixture has not yet been run in CI at the time of this document update.

## 10. Account deletion integration
CI 51580246620 passed floor-map schema tests but blocked account purge on unreviewed tables. The five club-owned tables and exact FK signatures are now reviewed. Actor references are explicitly cleared during purge, including nullable created_by; geometry, placements and revision content remain intact. Preview counts and content digest include affected rows; residual references block commit. Regression test added. New CI pending; no production migration.

## 11. Superseding publication architecture (24.12.2026)
CI #1601 passed on e1fa08a1f07c4d44f60d085e866b494c55b3f927. The per-room publication pointer described above is superseded before merge or deployment. Use a club-level state row (gym_id, draft_revision, published_revision) and immutable club-level revision snapshots (gym_id, revision, snapshot_json, created_at). Each snapshot contains floors, room transforms, room geometry and physical instance placements together. Publication locks the club state, validates ownership and expected draft revision, inserts a complete snapshot and changes the published pointer in one transaction. Restore creates a new revision. Athlete reads use only the published snapshot and current equipment visibility; no draft joins. No personal identifiers in snapshot JSON. Room-local coordinates require floor-relative room origin and rotation. Tests must cover moving an instance between rooms, concurrent publication, draft isolation, rollback, account purge and cross-club ownership. Existing per-room SQL is not yet corrected; CI success applies only to the earlier schema. No merge or production migration authorized.

## 12. Publication schema implementation
Seven tables now include club snapshot revisions and state; room origin and rotation added; room publication pointer removed. Room revision history remains for editing only. Account purge contract updated and pointer FK tests added. Snapshot creation, transactional publication, validation and draft isolation API tests remain outstanding. New CI not yet verified.

## 13. Publication domain service
CI #1606 passed on 51e2385 including publication FK and account purge tests. Added gym-floor-map-publication.php: published-only read with existing club membership ACL and live equipment visibility filter; explicit snapshot projection and placement ownership/dimension validation. Not HTTP-routed. Transactional state locking, draft writers, geometry JSON validation (including excluding personal data), snapshot publication and tests still required. No production changes.

## 14. Transactional publication primitive
Added gymFloorMapLockDraft and gymFloorMapPublish: transaction, existing management ACL, active club lock, state row lock, expected draft revision conflict, complete snapshot insert and pointer update, rollback on exceptions, idempotent same-revision publish. All draft writers must share this lock and increment draft_revision. Not exposed over HTTP. Geometry validation, draft writers and concurrency/rollback tests remain blockers. Commit 5216c2f.

## 15. Draft writer foundation
Added gym-floor-map-draft.php with shared transaction wrapper, revision increment and rollback, name validation, creation of floors and rooms with server-generated IDs and active parent ownership check. No HTTP exposure. Rename/archive, transforms, geometry and placements remain to implement; functional tests pending. Commit be0d887.

## 16. Draft node editing
Commit 16459b0 adds rename/reorder, room floor-relative translation/rotation and soft archive. Archive rejects active child rooms or existing placements; no cascade deletion. All operations share draft revision lock. Published snapshot unchanged. Geometry, placement editing, HTTP and functional tests pending.

## 17. Geometry draft contract v1
Commit 13d9c0e adds strict geometry allowlist: version=1, walls [{x1,y1,x2,y2}], objects [{type,x,y,width,depth,rotation}], types window/door/stairs/emergency_exit. Numeric metres rounded to 0.001, bounded coordinates, positive dimensions, nonzero walls, max 2000 each. No arbitrary metadata. Save uses shared draft lock and active room ownership. Editor adapter, publish-time revalidation, topology rules, placement operations and tests pending. No HTTP or production changes.

## 18. Physical equipment draft placement
77d674e adds placement upsert and removal under shared draft lock. Validates active room/floor, equipment model and instance ownership, presence, finite bounded coordinates and positive rounded dimensions. Instance PK ensures one placement; move updates existing row across floors. Removal deletes placement only, not registry. Published map unaffected until publication. Boundary/collision rules, HTTP and functional tests pending.

## 19. Published location lookup and history
Commit e85ab4a adds published-only location lookup by exactly one physical instance ID or equipment model ID, filtered by current club access and equipment visibility. Multiple matching placements returned, missing placement yields empty array. Admin-only revision history with bounded pagination. Restore not yet implemented; requires revalidation of historical geometry, ownership and current inventory. HTTP and tests pending.

## 20. Restore preview
83d9559 adds read-only admin preview of a historical club snapshot, current draft revision token and unavailable physical instance IDs. Inventory compatibility is not full restore validation. Actual restore must revalidate geometry and ownership under draft lock, reconstruct draft rows, increment revision and leave published pointer unchanged. No restore apply or HTTP yet.

## 21. Restore draft primitive
740f73e adds transactional restore of historical snapshot into new draft revision. Existing floor/room/plan identities required; unavailable inventory or cross-club placement blocks restore. Soft archive current structure, reactivate historical nodes, restore geometry and replace draft placements only. Published pointer unchanged. Missing historical identities fail closed; rooms without historical plan may retain an empty plan. Full snapshot structural validation and restore/concurrency tests required before HTTP exposure.

## 22. Domain validation and integration fixture
Shared geometry validator extracted; publication revalidates persisted geometry. Fixture exercises invalid geometry, ACL rejection, stale revision, publication, equipment move draft isolation, location lookup and historical restore/republication. CI not yet verified. True concurrent transactions, forced rollback, topology and HTTP ACL remain outstanding.

## 23. Verified domain fixture
CI #1627, run 51614401681, tested SHA 4a80d12135064cd3592bdd7209e3632323a4f8b1. MySQL job 159534818960 succeeded; logs confirm GYM_FLOOR_MAP_DOMAIN_PUBLICATION_RESTORE_OK, schema, purge and publication FK markers. Overall CI still running at observation. No deployment. Concurrent transactions, rollback and HTTP checks remain.

## 24. Rollback and ownership regression
305eea3 adds forced exception after draft mutation, checks rollback of room name, draft revision, published pointer and transaction closure. Also tests archive rejection for occupied room and cross-club room creation. Execution pending; true concurrent connections still outstanding.

## 25. Concurrent writer regression
1dcb365 adds two independent PDO connections, held draft lock and expected MySQL lock timeout, transaction closure, stale revision rejection and successful retry with refreshed revision. Published pointer must remain unchanged. Uses same fixture admin identity for both sessions; distinct administrator ACL coverage remains separate. CI execution pending.

## 26. Authenticated read HTTP API
0704350 wires GET /api/gym/floor-map?gym=ID (publication envelope) and GET /api/gym/equipment-location?gym=ID&instance=ID or equipment=ID. Existing authenticated dispatcher and member ACL reused; temporary/delegated sessions rejected, POST rejected, input validation and generic runtime failure response. Admin write routes not exposed. HTTP integration tests pending. CI #1632 was pending before this change.

## 27. Admin structure HTTP API
649d012 routes /api/gym/floor-map/admin. GET action=draft or history; POST action=createFloor/createRoom/editNode/archiveNode with gym and expectedRevision. Existing ACL and domain lock reused. Draft read currently uses snapshot builder; invalid/unavailable placements can block draft retrieval, requiring separate tolerant admin draft reader before UI integration. HTTP tests, geometry, placement and publication routes pending.

## 28. Admin geometry, placements and publication HTTP
CI #1636 on c87687d passed all required jobs and release gate; MySQL logs confirm rollback and concurrent writer markers. Publish skipped. Commit 066adf4 adds POST transformRoom, saveGeometry, placeEquipment, removeEquipment, publish, restoreDraft and GET restorePreview with revision. Numeric and layout input checks reuse domain validation. HTTP tests and tolerant draft reader remain pending; new commit not yet verified by CI.

## 29. Diagnostic draft reader
3d2227f enables admin-only diagnostic snapshot mode: invalid geometry becomes null with room issue, unavailable/invalid placements remain visible with issue codes. Strict publication unchanged. Fixture covers unavailable placement, blocked publish, unchanged published revision and correction. CI pending. UI must handle null geometry explicitly; HTTP tests remain.

## 30. Endpoint contract regression
CI #1640 green on b933922 including diagnostic marker. Added direct endpoint fixture checks for HTTP status, JSON envelopes, denied access, temporary session, stale and invalid revision, successful write and publication isolation. These invoke handlers directly, not network dispatcher/session authentication; full HTTP transport and real club membership cases remain pending. New CI pending.

CI #1641 failed in endpoint fixture because earlier progress output sent headers before http_response_code. Buffer fixture output from start; assertions unchanged. All seven prior floor map markers passed. Recheck pending.

## 31. Club role endpoint regression
CI #1642 fully green including endpoint status marker and release gate. Added actual membership via access-code activation, assigned and foreign club administrators, athlete write denial and suspended membership denial. Direct handlers only; network/session dispatcher test still pending. New CI pending.

## 32. Central account route policy
CI #1643 fully green. Network test preparation identified missing floor-map routes in accountRouteAllowed. Added admin route to admin-only policy and all three map routes to club/super admin allowlists; scoped handler authorization retained. Added central policy assertions. Full network test still pending; CI pending.

## 33. Real HTTP transport smoke
CI #1645 green after retry, without test changes. Added CI-only loopback PHP server using existing public entrypoint router, temporary fixture config, cleanup trap, anonymous 401 and foreign-origin POST 403 checks. Authenticated network sessions are not covered yet. New CI pending.

## 34. Authenticated HTTP administrator session
CI #1647 green with anonymous/origin marker. Corrected synthetic admin identity to super_admin and used application password hashing. Added actual login cookie, admin draft and published reads, stale write 409, logout and revoked-session 401. Club administrator and athlete network sessions remain pending. New CI pending.

## 35. Network club role isolation
CI #1648 fully green including admin session marker. Added actual login sessions for active athlete, assigned club admin and foreign club admin. Assert published-only athlete access, athlete write denial, assigned admin draft access, foreign club denial. Synthetic staff retained in disposable fixture for following HTTP step. New CI pending; no production change.

## 36. Shared fixture cleanup
CI #1649: all 13 floor map markers passed, downstream club ACL cleanup classification failed because synthetic staff remained. Added explicit transactional cleanup of the two synthetic staff identities and restoration of suspended member status after HTTP checks. Product logic unchanged; CI pending.

## 37. HTTP fixture session cleanup
CI #1650: 13 map markers passed; cleanup failed on sessions_ibfk_1. Delete sessions of the two synthetic staff accounts before deleting those accounts, in the existing transaction. No FK bypass or product changes. CI pending.

## 38. V8.5 editor integration
CI #1651 green (14 markers). Original HTML recovered, 72003 bytes, SHA256 019f061f96cc7329efe32dfb637667808d1aae10447ab58793722e52425a57da. Source uses room.polygon and items x/y/w/d/rot, model gymMachineId, kinds window/stairs/exit/custom/machine. Added pure forward adapter converting closed contour to walls, architectural types and explicit physical instance placements. Custom objects are reported unsupported, not silently discarded; persistence schema for these and reverse conversion, coordinate convention verification, atomic save and editor mounting remain pending. Adapter not wired or tested yet.

## 39. Reverse editor adapter
Added decodeEditorRoom for ordered closed contours, architectural objects and physical placements. Non-contour wall topology is rejected explicitly. Catalog metadata is resolved by instance ID. This is not yet a lossless editor round trip: custom objects, names/colors, wall height and display preferences require an explicit persistence contract; editor mounting and tests pending.

## 40. Custom object persistence
V8.5 source inspected: custom objects use name, color, work, x/y/w/d/rot. Geometry v1 now accepts custom and optional bounded name, six-digit hex color and nonnegative work for architecture objects; adapter encodes and decodes these fields. Existing payloads remain valid. No SQL change. Machine metadata, wall heights, UI preferences, tests and mounting remain pending.

## 41. Adapter regression
Added Node regression for concave contour, custom/exit metadata, physical instance catalog mapping, encode/decode/encode equality, duplicate or missing instance, invalid dimensions/coordinates, unsupported topology and object reporting. Wired into required MySQL fixture workflow. CI pending; this does not test the actual editor DOM or PHP round trip.

## 42. Custom metadata persistence regression
CI #1657 green, 15 markers. Extended MySQL domain fixture with closed contour and custom object; validates rejection of invalid color, negative work and oversized name; compares restored published room layout via direct API handler with normalized input. Existing fixture revision numbers unchanged. CI pending. Actual browser editor and network metadata write not covered by this test.

## 43. Editor transport
CI #1658 green (16 markers). Added same-origin FloorMapClient for draft load and revision-aware writes; concurrent calls blocked, write failure invalidates local revision, no automatic retry. Original V8.5 source remains available locally; not yet mounted. Atomic whole-room save and actual transport tests pending.

## 44. Atomic room save
Added saveRoom admin action: complete room geometry and placement set in one draft transaction and revision. Validates unique physical IDs, finite coordinates, active inventory and ownership. Omitted placements removed only from selected room; cross-room existing placement rejected (explicit move required). Published snapshot unchanged. Tests and editor wiring pending.

## 45. Atomic save regression
Added fixture assertions for unknown and duplicate instances, stale revision, unchanged draft on rejection, successful single revision increment and unchanged publication. Fixture-only revision reset preserves downstream HTTP test assumptions. CI pending.

## 46. Editor session integration
Added FloorMapEditorSession joining transport and adapter: load draft, select room, decode saved layout, block unsaved room switch, encode and atomically save, reload, explicit publication. Empty room supported; malformed geometry and unsupported objects fail closed. UI mounting and tests pending.

## 47. Accepted V8.5 source imported
Exact accepted HTML imported at `www/mysportdairy.ru/boomerang-floor-plan-v8-5-club-equipment-photos.html` in commit `6ca6e532431330fcc9f71e439593facf08f8225a`. Source bytes: 72003; SHA-256 `019f061f96cc7329efe32dfb637667808d1aae10447ab58793722e52425a57da`; fetched GitHub text matches the original source exactly. Original prototype still has browser-local saves/variants, hardcoded club-name lookup and model-level catalog (not physical instances). It is not production-ready or linked from the PWA yet. Integration must use the authenticated selected gym ID, actual confirmed physical instances from the registry, FloorMapEditorSession for server draft load/room switching/save/publish, and safe handling of user-provided names in the prototype DOM. Do not deploy the raw prototype. CI and UI verification pending.

## 48. Physical inventory catalog
Admin GET action=catalog returns confirmed active physical instances of the selected managed gym, model ID, inventory number, current draft room, name and photo count. No actor identities or raw photos returned. Existing permission gate applies. UI and CI verification pending; default dimensions remain editable estimates.

## 49. V8.5 UI wiring
Commit 57951be: original editor now uses selected gym query parameter, server draft, floor/room selectors and creation, physical catalog with duplicate instance prevention, atomic save and explicit publication. LocalStorage and local variant operations removed/disabled; import disabled pending validation. Empty rooms use editable 12×18 m starting rectangle, equipment default 1.2×0.8 m estimates, not measured dimensions. Not linked from PWA; browser/CI verification pending. Review unsaved switching, error recovery, DOM safety and default geometry before release.

## 50. Admin entry point
Added Планировка зала next to QR passports for a selected nonarchived club in gym administration. Navigates same-origin with encoded gym ID; server ACL remains authoritative. CI run 51654031739 was pending at inspection; browser acceptance and PWA cache revision review pending.

## 51. Athlete map
Published-only SVG room viewer with floor/room selectors, highlighted model matches, multiple-instance chooser, empty/error state and revision consistency check. Buttons added to athlete equipment detail and shared exercise equipment panel; QR unchanged. Exact workout-specific integration and selected club filtering require verification; browser and CI pending. No route guidance.

## 52. Fixture revision integrity
Removed artificial draft revision rollback after successful atomic room save. HTTP fixture now expects revision 10 while publication remains 6. CI verification pending.

## 53. CI and editor hardening
CI 1672 / 51654454539 completed successfully for 3a9d7cc; deployment skipped. Editor hardening prevents physical duplication, blocks interaction and keyboard editing during save, warns on unsaved navigation, escapes collision labels and fixes flexible numeric whitespace parsing. New changes require CI and dedicated editor browser acceptance; existing map browser jobs do not establish floor editor acceptance.

## 54. Selection and club context
CI 1673 (51655119536) succeeded for 8125b5a. Restore floor selection on rejected dirty navigation, restore room selector on decode failure, clear selection when empty, lock concurrent admin actions, remove Boomerang-specific catalog loading and export metadata. Dedicated browser acceptance remains pending.

## 55. Editor session regression
Added Node test for inline HTML script syntax, empty room, dirty navigation and publish guards, atomic save roundtrip, publication separation, conflict invalidation without retry, and discard. Wired into MySQL workflow. This is not a real browser UI test. CI 1674 was running at inspection; new test result pending.

## 56. Dedicated browser acceptance
CI 1676 passed all four floor-map fixture steps. Added isolated Playwright Chromium/WebKit test with mocked API for room selection, physical placement, draft save, publication and athlete SVG highlight. Separate workflow; results pending. Actual workout entry and real HTTP browser integration not covered by this test.

## 57. Browser initialization failure
CI 1678 passed; browser run 51657593904 failed because floor selector remained empty. Native fetch was stored as a method without binding its browser receiver; bind to globalThis and use object query defaults. Added initialization status diagnostics to browser test. Root cause hypothesis requires rerun confirmation. No release until dedicated acceptance succeeds.

## 58. Browser acceptance passed
Commit 0cffdb6: CI 1680 (51658306334) and dedicated browser acceptance 4 (51658306281) passed. Chromium and WebKit mock API journey covers room selection, physical placement, draft save, publication and athlete highlight. Actual workout entry and deployment remain pending.

## 59. PWA cache integration
Bump shell cache floor-map1; include four floor-map modules and refresh .mjs as executable assets with no-store. API remains excluded from service worker caching. Existing app openDialog mounts gym exercise equipment; actual workout entry and selected club semantics still require verification. PWA regression pending.

## 60. Workout context
Existing exercise-tools technique button opens exerciseDescription and mountGymExercise. Pass explicit workoutContext from that button; filter equipment by readTrainingGym(scope) only in workout context. No club preference means all authorized clubs. Preference is account-scoped, not persisted per workout; no claim of historical club binding. Browser acceptance of actual workout entry pending.

## 61. Exercise component browser regression
Dedicated Chromium/WebKit journey now mounts real mountGymExercise with workoutContext and two authorized clubs, asserts selected-club filtering and clicks actual navigation button. Full app workout screen still not exercised. CI 1685 and browser 9 were pending before this change.

## 62. Release preparation
CI 1686 and browser 10 passed at 67ce2a7. Architecture consolidated in 411f4d1. Generic REG.RU deploy rejects new migration SQL; preserve this guard. Git-only floor_map_release_plan.py enumerates 18 exact files (12 additions, 6 modifications) relative to branch base 0d149f4; actual installed baseline must be independently verified. Added fixture tests for exact package, extra/deleted files, wrong checkout and Apache injection. Dedicated remote migration and release workflow remain pending; no production contact.

## 63. Remote migration helper
Added run_floor_map_migration to reg_remote.py: private temporary bundle, existing live helpers, explicit Preview/Apply, strict result markers and suppressed credentials/errors. Not yet reachable from dispatch; exact release guard, backup orchestration and workflow still required. No production execution.

## 64. Guarded release workflow
Remote exact allowlist, full verified backup, schema pre/post checks and driver implemented. Manual reg-floor-map-release workflow requires current main, green push CI, exact baseline and matching successful Preview artifact for explicit APPLY FLOOR MAP. Schema DDL is additive and is not automatically undone by file rollback. Workflow not yet exercised; verify remote regression tests, HTTP CSP/editor compatibility and actual installed baseline before release.

## 65. Production CSP compatibility
Editor JS/CSS extracted to same-origin files; exact release manifest now 20 files (14 new, 6 modified). Browser fixture serves editor with production CSP and correct CSS MIME; session syntax test targets external JS. Inline style attributes still need review; no CSP relaxation. CI pending.

## 66. Static inline styles removed
All five static style attributes moved to external CSS, retaining original dimensions and spacing. CI 1699 and browser 22 were still running at previous head 2992db2; final head requires fresh verification. No production changes.


## 67. Production deployment and acceptance (2026-12-24)

- Issue #214; merged PR #216. Production SHA `6b409b0569a4b24627a7cb21fb4821b0d88cd04c`.
- Preview #1 (51665758525) rejected an outdated baseline because index.html was outside the reviewed manifest. Corrected baseline `5f145d4ce799ddd7a84d1d6f5354efbcdf4ac81d`; no guard bypass.
- Preview #2 (51666818152) succeeded: 20 files, 167 remote tests, schema PENDING.
- Authorized Apply (51667184160) succeeded. Actual remote log confirms verified backup, FLOOR_MAP_SCHEMA_READY, DEPLOYED_COMMIT matching reviewed SHA and SSH_REMOTE_OPERATION_OK. Backup identifier partially masked in log.
- Manual production acceptance remains pending: admin editor, floor/room creation, geometry and physical equipment persistence after reload, publication, athlete navigation from My Gym and workout, duplicate equipment selection, mobile UI and access isolation. Do not mark accepted until verified. No additional production changes authorized by this documentation update.

## 68. First-run acceptance fix
User reported plus button ineffective before creating floors/rooms. First patch hides editor until room selection, exposes setup instructions and automatically selects a sole floor/room. Browser regression must be updated for automatic selection and empty-club scenario. Catalog indicators, viewport placement, remembered selection and club-wide inventory (#217) remain pending. No production changes.

Floor/room setup panel is collapsible after room selection; active room summary remains visible. Before selection collapse is disabled to keep onboarding controls accessible. Browser verification pending.

Catalog now retains instances placed in other rooms with disabled controls, marks locally placed instances, and selects only the newly added object. Browser test updated for automatic selection, collapse and selected object. Empty-club fixture, viewport placement and CI results still pending.

Empty-club browser fixture now creates floor and room before adding equipment. New objects use SVG viewport center converted to room coordinates and clamped to room bounds; last room stored per club locally, validated against current draft on reopen. Browser results pending; irregular contour and extreme pan require verification.

CI #1710 and browser acceptance #30 passed for 2fb3d6f. Subsequent commit 5572b29 introduces club-wide presence batch on existing registry admin endpoint, with club lock, ownership/revision checks, all-or-nothing transaction and audit. No QR revocation. New backend requires dedicated fixture tests and UI; previous green CI does not cover it.

## 69. Club inventory (#217)
Existing gym/instances/admin endpoint extended with GET gym and POST club-presence-batch / club-create-batch. Club-wide operations lock club, validate permissions and revisions, use transaction and max 100 instances. Creation uses per-model batch key for retries, confirms presence by existing schema default, does not issue QR. Equipment section inventory dialog groups models, supports presence filters, selection and missing-count registration. Archive/restore, QR integration and dedicated tests pending. No production changes.

Club archive/restore: POST club-archive-batch validates all revisions and ownership, requires explicit confirmRevoke for archive, checks aggregate restoration capacity per model, revokes active QR on archive without removing placements or inventory numbers. UI archive filter and confirmation added. Corrected missing model checkbox rendering. Dedicated archive audit is not added; existing individual archive semantics retained. Tests and QR center entry pending.

QR center now opens the same inventory dialog and refreshes on close (3fc75c1). MySQL fixture extended for club list, stale batch rollback, presence, explicit archive confirmation, creation retry and restoration capacity. Cross-model, cross-club, QR revocation and UI regression still need dedicated assertions. CI pending.

Fixture 35d74fe adds cross-model presence and foreign-club rejection with unchanged local revision. These assertions are not yet verified by CI. Previous run #1721 started before this change.

QR MySQL fixture now asserts club-wide withdrawal retains tokens, archive revokes them, restore never resurrects them. CI verification pending; no deployment.

Browser acceptance 32be838 exercises actual inventory dialog in Chromium and WebKit against a mock API, selecting two models and confirming presence with revision assertions. Not a real server integration test. Final CI pending.

CI #1726: browser acceptance passed; MySQL reached analytics fixture but failed because preceding archive test revoked all eligible QR tokens. Fixture now reconfirms restored instances and issues new tokens, asserting old tokens remain revoked. Production code unchanged by this fix; rerun pending.

CI #1727 and browser #47 passed on 0e2f8c5. Final review identified changed-model-set retry loophole; club creation now compares entire existing batch model/count map and rejects mismatch (409). Regression added; fresh CI required before merge.


## 69. Named room-plan variants

- The editor's existing **Варианты планировки** panel now uses server-persisted snapshots scoped to the selected club and room.
- A variant stores the room geometry and the physical equipment placements as a snapshot; it does not replace the live draft or published revision when saved.
- **Сохранить вариант** creates a variant when none is selected. Selecting an existing variant and changing its name updates only that record's name and preserves its snapshot. After **Загрузить**, saving changes updates that same variant's snapshot; it never creates a duplicate during rename.
- Selecting an entry in the dropdown only selects it and fills the name field. **Загрузить** copies the selected snapshot into the editor and marks the draft dirty; the user must explicitly save the draft before publishing.
- **Удалить** removes only the selected variant. Variant names are unique within a room (case-insensitive database collation).
- Variants are isolated by gym and room. API operations reuse the existing club-management ACL, validate room ownership and active physical equipment, and reject duplicate names or stale/missing variant IDs.
- The additive `gym_floor_plan_variants` InnoDB table is installed by the existing guarded `migrate-gym-floor-map.php --preview|--apply` workflow. Preview reports both core map schema and variants schema states; Apply requires the existing release safeguards and verifies the new schema marker.
- Browser acceptance covers create, rename-in-place, select, load-to-editor, save-draft and delete. The live production migration and manual acceptance remain pending until an explicitly authorized release.
