# Boomerang — production Apply of inactive compatibility data

Issue #227; source PR #248 (merged). Owner expressly authorized only these 115 inactive records. Executed manually using authenticated REG.RU Shell on 2026-12-29 at 18:58:13 UTC (21:58:13 MSK).

## Exact source

- Merge commit: `9b72431855983498bca40786daccd0a2ec5dbb98`.
- Source: `docs/boomerang-inactive-links-preview-payload.json`.
- Git blob SHA-1: `039ce40c3e0d3704154f69c0c461cc333879efee`. Verified on server using SHA-1 over Git blob header plus exact downloaded bytes before parsing.
- Existing PR checks: CI 52589993920 and Equipment characteristics 52589993914 successful.
- Prior read-only preview: 21 cards, 39 mode configurations, 55 candidate links, 54 exercises, 45 requirement sets represented in evidence; no requirement tables present.

## Execution and safeguards

Fresh read-only schema inspection verified three empty targets, FK mappings, unique local target, and zero triggers. Boomerang: 28 active cards, 30 active instances, 28 present instances. No requirement tables. In the write session FK enforcement was on; strict SQL mode and SERIALIZABLE isolation were used. All three empty target sets were checked with FOR UPDATE, exact DDL SHA-256, count and primary-key uniqueness; source card/instance presence, active profile, approved revision/approved mode and existing non-archived exercise references were checked before insertion. No DDL or migration. Insert-only prepared statements; no upsert, deletion or update. Every written row was read back by its key and all payload fields compared, including JSON evidence and reason codes. Compatibility timestamps were generated at insertion; all 55 had non-null equal created/updated timestamps. The transaction would roll back on any exception or mismatch; commit was performed only after verification.

| Target | Before | Inserted / read back | Status after |
|---|---:|---:|---|
| gym_equipment_profile_links | 0 | 21 | needs_review; reviewer null |
| gym_equipment_mode_config | 0 | 39 | enabled=0 |
| exercise_equipment_compatibility | 0 | 55 | needs_review / unknown; reviewer null |
| Total | 0 | 115 | inactive |

Observed terminal output:
```
PRECHECK_OK protected_sha256=03150685012ccea6fda546a111de819b17c85370671a0a7f809506c6f02aec9b
VERIFIED gym_equipment_profile_links 21
VERIFIED gym_equipment_mode_config 39
VERIFIED exercise_equipment_compatibility 55
INACTIVE_COMMIT_OK 115 protected_sha256=03150685012ccea6fda546a111de819b17c85370671a0a7f809506c6f02aec9b UTC=2026-12-29T18:58:13+00:00
```

## Independent post-commit READ ONLY check

The separate session returned exactly 21 needs_review local links, 39 disabled configurations, 55 needs_review/unknown compatibility rows; 21 active profiles, 21 approved revisions, 39 approved global modes; requirement tables count 0. The independent protected snapshot matched: `03150685012ccea6fda546a111de819b17c85370671a0a7f809506c6f02aec9b`; session ended with `POST_READ_ONLY_ROLLBACK`.

Snapshot covers ordered exercise id/owner/archived, gym location identity/status/revision, equipment identity/data/status/revision/photo count, complete instance rows, complete global profile/revision/mode rows, and counts of five other catalog tables. This is a database dependency check, not a live UI or availability endpoint test.

## Scope / remaining work

- All original evidence, reason codes and physical/configuration limitations retained. This Apply does not confirm equipment configuration, actual capability or runtime eligibility.
- Aggregated inventory positions 011/015 and deferred/new-mode source rows 7/26/40/41/43 were excluded from this source package; do not activate them.
- No availability activation, schema, inventory, UI, CI/CD or application deployment changes; no requirement tables created.
- Do not rerun this insert-only package: targets are no longer empty.
- Next: separately review physical/configuration constraints and prepare a scoped read-only activation Preview; super-admin approval is required before any status or enabled flag changes. Requirement evidence remains documentary until a separately agreed implementation.
