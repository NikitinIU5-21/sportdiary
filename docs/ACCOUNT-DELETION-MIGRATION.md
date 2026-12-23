# Account deletion request schema migration (#201)

Scope: create only `account_deletion_requests` using `scripts/account-deletion-requests.sql`. Do not deploy application files, enable deletion, purge accounts, rotate backups or change permissions.

## Evidence
- Production baseline e4cd2227adc1db2c5ad02e07c0e656f7215174df; targeted Preview 51325876636 PENDING.
- Full backup 51329688025; inventory 51330669311: 12/12 checksums valid.
- Restore verification 51331199910: 1115 files restored in temporary directory; SQL checksum and markers valid. SQL import not tested.

## Apply contract (implementation pending)
- Separate manual schema-only workflow, default read-only, exact reviewed main SHA and installed baseline, successful matching Preview, explicit confirmation. No general migration Apply.
- Verify installed baseline, no incomplete deployment, compatible accounts owner column and InnoDB engine. Check target object type, engine, exact columns/defaults, primary key and foreign key rules. Refuse incompatible objects.
- Under existing operations lock, create fresh full backup, verify checksum and SQL markers, repeat baseline and schema checks. Execute only exact reviewed CREATE TABLE, no DROP/ALTER or user data changes. Require READY after DDL; if interrupted, inspect before retry. Never automatically restore production SQL.
- Keep deletion feature gate off. Test absent, compatible, incompatible, repeated execution, failed backup and changed state. SQL restore and metadata visibility remain separate audit limitations.
