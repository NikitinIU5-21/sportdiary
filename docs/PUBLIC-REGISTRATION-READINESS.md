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

Before enabling any public sign-in: confirm actual operator identity, contact, age policy, retention, legal bases, provider permissions and data handling; publish reviewed legal documents only then. Evaluate processing before redirect to OAuth provider; require appropriate notice and legal basis before transfer, not only after return. Verify real provider redirect/token endpoints and permissions, actual sign-in, and existing-account linking. Review health/body data handling and existing users' lawful basis separately. No guessed operator details or legal approval. Keep flags disabled until these conditions and migration checks are satisfied.
