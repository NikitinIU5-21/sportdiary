# REG.RU: unified backup lifecycle (#182)

**Candidate implementation, not activated in production.** Previous inventory
[51086749438](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51086749438)
reported 64 full copies / 12,858,532,049 logical bytes of main backup files.
The current count and reclaimable bytes must come from the new Preview, not
that historical aggregate or the synthetic test.

## Scope selection

| Operation | Backup before writes |
| --- | --- |
| Standard deploy containing only public static files; motion releases | Exact previous changed files, checksum manifest and rollback journal; added files recorded for removal |
| Transactional gym link update | SQL-only with checksum |
| PHP or mixed changes; first installs, role/club/QR/body/recovery/schema migrations, library seeding, gym inventory/media | Full files + SQL |
| Unknown or unclassified mutation | Full (or operation refused by existing guards) |
| Daily maintenance | Full, one verified daily snapshot per UTC date |

Existing preflight, baseline checksum, lock, postcondition, and rollback guards
remain. A compact snapshot does not recover the whole site or SQL; it restores
the exact changed files from the active release, including removal of additions.
SQL-only snapshots have no application rollback journal. Full backups keep the
existing tar.gz and SQL format. Version-1 backup-meta.json records scope and
purpose; legacy full backups without metadata are recognized. Verify-restore
tests use a private temporary directory, never execute production SQL.
CI restores a synthetic SQL-only dump into the disposable MySQL service.

## Retention and old journals

- Keep at least three checksum- and structure-verified full copies, preferably
  from three distinct UTC dates (prefer daily copies on the same date).
- Keep full operation/legacy and database-only copies for 72 hours after creation.
  This conservative window includes old full archives whose historical purpose
  is not encoded. No weekly or monthly retention tier.
- Keep the active rollback snapshot until superseded by a verified release.
  A completed historical journal alone does not protect a copy forever. Validate
  exact journal format, previous files and hashes before classifying it.
- Explicit holds: private 0600 backup-holds.json with {"ids":["<backup-id>"]}.
  Unknown files, malformed checksums/journals, incomplete snapshots, links and
  unsafe permissions are protected, not automatically repaired. Legacy 0644
  members under a private 0700 owned directory are accepted only if not
  writable by other users; no hard links. Unknown root objects are never deleted.
- If active pointer/installed manifest do not match or fewer than three verified
  full copies remain, the plan refuses deletion. A rolled-back journal refers to
  the baseline rather than target commit.

## Preview → separate approved Apply

Use workflow reg-backup-lifecycle-preview.yml on **main**, with exact currently
installed baseline, after CI. It emits BACKUP_ROTATION_PLAN_JSON: each managed
ID, format, logical bytes (including previous and journal), reason, decision,
candidate total and plan_sha256. No backup contents or application data are
exported. The old inventory uses the same planner for aggregate rotation
numbers; use exact Preview for approval.

Only after independent review/restore validation and explicit operator approval,
manually dispatch reg-backup-lifecycle-apply.yml with operation
backup_rotation_apply, current reviewed main SHA, baseline, the exact plan SHA
and confirmation DELETE REVIEWED BACKUPS. It rechecks active pointer, holds,
all checksums, archive structure, SQL completion markers, and the same plan under
the existing operation lock. Each candidate is revalidated and renamed to an
isolated quarantine path immediately before removal; audit intent/result are
fsynced. Interrupted quarantine is preserved for manual review. A failed
verification prevents deletion; a partial execution requires fresh Preview.
Logical size is not a promise of provider quota savings.

## Daily schedule (not active)

The daily operation is idempotent by UTC date for verified daily copies.
Manual workflow offers only a separately confirmed CREATE DAILY BACKUP
(no deletion). The remote driver also implements CREATE DAILY BACKUP AND ROTATE,
which first creates/validates today's full snapshot then plans and revalidates
rotation; **this combined mode is not exposed by the workflow** until explicit
approval for automation. Intended GitHub Actions schedule: 03:17 UTC daily,
using the existing reg-production-operations concurrency group and remote
operation.lock. The schedule trigger is commented out and the job is manual-only.
Enabling requires a follow-up reviewed workflow change, an exact installed SHA
source, opt-in and alerting. No server crontab changes are needed or included.

## Capacity and limits

Preflight filesystem available bytes/inodes, estimated uncompressed file sizes
and largest historical SQL dump, plus 64 MiB free reserve. An optional private
0600 backup-policy.json can enforce a managed-store byte budget
({"max_store_bytes": 2147483648}). No budget file is created by this PR.
Provider account quota can be smaller than statvfs; the preflight is an estimate,
not a provider quota query. On failures there is no automatic pruning to make
space, no deployment, and OS errno is reported when available. Start with
read-only Preview, then separately authorize initial cleanup if space is low.

A checksum and structural validation are not a full disaster-recovery drill.
Production restore of SQL, off-site encrypted copies, REG.RU quota API support
and daily activation remain separate acceptance steps. This policy is for the
test stage and must be reconsidered before onboarding real users.
