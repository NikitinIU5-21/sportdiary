# Public registration readiness — staged release

## Closed release already installed
Production commit b88a0496fcbc0b3152b5ef52b4e9877c4f595acc. Backup verified by release run 49327461646. Local registration, external sign-in and deletion flags remain off. Manual account administration and existing password login remain available.

## Additive database changes
- scripts/yandex-identities-schema.sql: external_identities, unique provider+subject and owner+provider. No names or email.
- scripts/external-registration-consents.sql: external_registration_consents, owner FK, provider (local/yandex/vk), document version and digest evidence.
- scripts/account-deletion-requests.sql: defer until separately reviewed retention and production purge procedure exists.

The existing MigrationEngine only supports additive columns. Do not copy CREATE TABLE scripts into the old manifest or apply manually against production. Next: implement dedicated additive schema preview/apply with exact structural checks, migration lock, backup, preservation of existing account data, idempotency, and tests for partial migration/drift. No production table created in this branch.

## Shared approval gate
Local signup now needs both self_registration_enabled and external_registration_enabled, the approved version, and SHA-256 digests of the three actual HTML files under /legal/. Browser presents three separate unchecked required controls. Server verifies exact version, revision and affirmative booleans. Consent evidence is inserted in the account transaction with provider=local. Existing admin-created accounts are not migrated or required to re-register. This is a technical approval gate, not a legal opinion.

Before enabling any public sign-in: confirm actual operator identity, contact, retention, legal bases, provider permissions and data handling. Product decision (2026-12-15): no blanket 18+ rule, no mandatory age or birthdate input at registration/sign-in, no age imported from OAuth. Review minors' legal capacity, representative consent when necessary, and an appropriate procedure without assuming that absence of age information proves capacity; publish reviewed legal documents only then. Evaluate processing before redirect to OAuth provider; require appropriate notice and legal basis before transfer, not only after return. Verify real provider redirect/token endpoints and permissions, actual sign-in, and existing-account linking. Review health/body data handling and existing users' lawful basis separately. No guessed operator details or legal approval. Keep flags disabled until these conditions and migration checks are satisfied.


## Dedicated auth schema migration
Added scripts/auth-schema-migration.php and the schema-only reg_driver/reg_remote operation auth_schema. Fixed CREATE TABLE statements are checked against the reviewed SQL files. Preview and apply both check parent account key, InnoDB, exact columns/defaults, unique indexes, FK and triggers. A database-specific advisory lock serializes the migration. Existing valid tables are never dropped or recreated; mismatches stop before DDL. Because MySQL DDL is not transactional across tables, a partial valid installation can resume, and failures must never trigger automatic DROP. Tests use synthetic data, prove drift blocks all DDL, repeat-run safety, and unchanged preexisting account rows. Remote operation checks installed manifest, public features are off, makes and verifies a fresh backup before any DDL, rechecks pending state and baseline, applies only the two tables, and checks server health. No app files uploaded. Deletion schema excluded. Production preview and apply are separate, exact-main operations; do not run apply until fixture and production preview are green.

## Approved photo diary product direction (2026-12-15)
All new ordinary accounts should have the photo diary available by default, without individual admin approval; server storage is the default choice, with optional device-only storage. Preserve explicit existing restrictions, global and individual administrative switches, and separate opt-in coach access. Availability is not consent to upload. Do not activate production-wide server uploads until lawful basis, notices/consent where required, protection, deletion and mode-transition tests are ready. See docs/RETENTION-POLICY.md. Existing implementation still defaults to none for missing access rows. This update changes documentation only.
