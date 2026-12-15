# Production MySQL schema inventory

**Snapshot:** 2026-12-14  
**Source:** production REG.RU MySQL metadata, workflow [49341501239](https://github.com/NikitinIU5-21/sportdiary/actions/runs/49341501239)  
**Purpose:** plan personal-data retention and safe account deletion.

## Method and safety

The production operation uses the server-side database configuration without returning it, starts a MySQL `READ ONLY` transaction, and runs fixed `SELECT` statements only against `information_schema` (`TABLES`, `COLUMNS`, `STATISTICS`, `KEY_COLUMN_USAGE`, `REFERENTIAL_CONSTRAINTS`, `TRIGGERS`). It then rolls back the transaction.

No application table rows, user content, passwords, database name, host, credentials, column defaults, or data dumps were read or returned. No DDL/DML, migration, backup, or production-file change was performed. The result is a schema-only snapshot, not a content audit.

## Results

| Metadata | Production result |
|---|---:|
| Tables/views reported | 33 |
| Columns | 139 |
| Index entries | 68 |
| Foreign-key column entries | 24 |
| Triggers | 0 |
| Tables using InnoDB | 33 of 33 |
| Expected tables in `scripts/schema-contract.json` | 27 |
| Missing expected tables/columns | 0 |
| Additional production tables | 6 |

All 27 tables and required columns in the current schema contract are present. Six additional production tables are present:

- `external_identities`
- `external_registration_consents`
- `generator_preferences`
- `gym_equipment`
- `gym_locations`
- `lift_schema_migrations`

The 33 production tables are:

`accounts`, `achievement_plan_history`, `achievement_settings`, `anatomy_extra_access`, `body_drafts`, `body_measurements`, `body_photo_access`, `body_photo_audit`, `body_photo_settings`, `body_photos`, `body_profiles`, `catalog_guard`, `coach_audit`, `coach_links`, `coach_roles`, `exercise_media_blobs`, `exercise_media_links`, `exercises`, `external_identities`, `external_registration_consents`, `generator_preferences`, `gym_equipment`, `gym_locations`, `help_catalog`, `lift_schema_migrations`, `login_attempts`, `push_events`, `push_settings`, `push_subscriptions`, `records`, `rest_settings`, `sessions`, `shared_templates`.

## Data groups and deletion implications

- **Accounts and authentication:** `accounts`, `sessions`, `login_attempts`, `external_identities`, `external_registration_consents`. The external identity table stores a stable provider subject; consent rows retain the accepted document versions and timestamp.
- **Training diary:** `records` stores JSON workout/plan/template data; `achievement_plan_history` stores versioned plan data; `exercises` includes owner-scoped and shared catalog entries.
- **Body measurements and photos:** `body_profiles`, `body_measurements`, `body_drafts`, `body_photos`, `body_photo_access`, `body_photo_audit`, `body_photo_settings`. Photo bytes are stored in `body_photos.content`; draft photo data can also be stored in `body_drafts.photo_data`.
- **Coach relationships and audit:** `coach_roles`, `coach_links`, `coach_audit`. Audit rows can refer to both an actor and another athlete.
- **Push notifications:** `push_settings`, `push_subscriptions`, `push_events`. Subscription JSON contains endpoint/key material and must be treated as sensitive.
- **Shared/system data:** `achievement_settings`, `catalog_guard`, `help_catalog`, `shared_templates`, `gym_locations`, `gym_equipment`, `exercise_media_blobs`, `lift_schema_migrations`. These are not automatically owned by one athlete.

Important relationships:

1. Deleting an account does **not** automatically cascade to `sessions`, `records`, or `achievement_plan_history`; their foreign keys use `NO ACTION`. A purge must explicitly and safely handle these child rows.
2. Several account-owned tables do cascade from `accounts`, including body profiles/measurements/drafts, photo access, coach links/roles, external identities/consents, push data, and rest/generator settings. Cascades must be included in the reviewed plan, not assumed.
3. `body_photos` references `body_measurements` by owner and day and cascades with that measurement.
4. `exercise_media_links` cascades with its exercise, but its hash reference to `exercise_media_blobs` is `NO ACTION`. A media blob may be shared; delete it only after confirming that no remaining link references it.
5. `coach_audit` and `body_photo_audit` have no foreign keys. They can contain cross-account references and free-text reasons; deleting or retaining them requires an explicit audit-retention and minimization rule.
6. `exercises.owner` has no foreign key to `accounts`; personal exercises need explicit handling. Shared exercises/templates and global catalogs must remain intact.
7. `gym_equipment` references `gym_locations` with `NO ACTION`; neither should be treated as account-owned data.

## Current retention behavior found in code

| Data | Current behavior | Gap |
|---|---|---|
| Sessions | Expire after 7 days (`SESSION_SECONDS=604800`); expired rows are cleaned during successful login | No dedicated scheduled cleanup found |
| Login/registration attempt buckets | User/IP buckets use 15 minutes; global registration bucket uses 1 hour | Expired rows are cleaned opportunistically during API/authentication activity, not by a dedicated scheduled job |
| Push events | `push-cron.php` deletes events older than 30 days | Depends on the push cron actually being scheduled |
| Body photos | Manual user/admin deletion and FK cascade are implemented | Automatic age-based deletion is explicitly disabled; legacy `max_days` is ignored |
| Training records | Soft deletion via `records.deleted` | No physical retention cleanup found |
| Coach/photo audit | Audit rows are written | No expiry cleanup found; cross-account references need a deliberate policy |
| Release backups | `.lift-release-backups` stores a files archive and SQL dump with SHA-256 checksums; directory permissions are restricted | Checksums provide integrity, not encryption; no automatic expiry/pruning found in the release script |
| Hosting-provider backups and server logs | Not inspected | Must be confirmed with REG.RU |

## Account deletion is not ready for production

The production database does **not** currently contain `account_deletion_requests`. A separate SQL file exists in the repository, but it is not part of the current `scripts/migrations.json` release manifest. The request UI/API and purge fixture must remain disabled until a separately reviewed migration and production purge process are ready.

The fixture purge routine already treats the current set of production tables as an explicit allowlist, but it is restricted to CLI execution against `lift_fixture`. It is not a production deletion tool. Production execution would additionally require a controlled maintenance window, stopping all writers, a verified backup and restore plan, handling of cross-account audit rows, shared media, login-attempt buckets, and a post-purge residual-data check.

## Recommended next steps — not yet activated

1. Add a scheduled, idempotent cleanup for already-expired sessions and login/registration attempt buckets. Their expiry is already defined by the application; this does not establish a retention period for diary content.
2. Preserve the approved manual-only photo policy; keep the legacy `max_days` field inert and test that old photos/draft photos survive scheduled cleanup.
3. Approve separate retention periods and minimization rules for `coach_audit`, `body_photo_audit`, consent evidence, and login-attempt data.
4. Confirm the retention and encryption of release backups, hosting backups, and server logs with REG.RU. Propose a finite release-backup window only after confirming rollback and recovery requirements.
5. Add and review the deletion-request migration, then re-audit the production schema before any account-deletion flag is enabled.

**Status:** read-only production schema inventory completed successfully. Production database and application files were not modified.


## Confirmed photo-retention decision

The product owner confirmed on 2026-12-14 that photos in «Моё тело» are stored until the athlete manually deletes them. There is no automatic age-based expiry. The historical body_photo_settings.max_days column remains only for schema compatibility and is not read by photo policy code; its existing production value and SQL default of 52 are inert. The total storage quota remains active. Deleting a measurement day also deletes its associated photos through the existing foreign-key cascade; explicit photo removal remains available in the photo form and administrator tools.


## Addendum 2026-12-15 — photo-consent event ledger
A fresh read-only REG.RU preflight (workflow 49639652056) confirmed that the five checked core tables exist, but `body_photo_consent_events` does not. This is an additive event ledger required for server-photo grant/withdraw history; the application fails closed for issuing photo consent while the table is absent. The reviewed SQL already exists at `scripts/body-photo-consent-events.sql`; it was not applied in production. The schema-only auth migration is being extended to include this third table, with drift detection and backup-before-apply guard. Do not enable server photo consent until the table exists and a post-migration read-only audit confirms its exact columns, indexes and FK. No production DDL has been executed.

## Addendum 2026-12-15 — cryptography runtime
The same preflight reports PHP CLI 8.2.36 with PDO MySQL available but Sodium AEAD and secretstream unavailable. This means the current CLI runtime cannot perform the implemented photo or archive encryption. This is not yet a finding about the web PHP-FPM runtime or alternate PHP binaries. Keep `photo_cipher_mode=off`; inspect available PHP runtimes and ask REG.RU to enable/confirm Sodium before provisioning keys or enabling encryption.
