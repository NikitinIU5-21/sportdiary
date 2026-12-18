# Guarded release: account roles (#130, #131)

Production preflight run 50340331578 (2026-12-18): legacy schema; 21 athlete accounts, 1 super admin; no club admin identities nor active/revoked assignments. No deletion or conversion required. This release intentionally refuses if any such cleanup is required; the earlier general cleanup utility is not executed.

Baseline: 528fca217fb4a24a8b9e6b381a0b6b5aa8160027. Reviewed application tree: 21fa711dda32a628aa78b1fd037cf8814f9f3cbc. Only eleven verified application files. The PWA shell and club-admin module versions are bumped.

1. Complete PR checks, including additive schema test in the dedicated role fixture and guarded deployment/rollback operations tests.
2. Merge preserving review commit ancestry, and wait for green CI for the exact main SHA. Ordinary auto publication must remain disabled for this major release.
3. Run **REG.RU account role release** on main with the exact main SHA, apply=false. This streams and verifies only the reviewed file set and repeats aggregate role preflight; no migration is executed.
4. Only after approval of the preview, run the same workflow with apply=true, matching successful preview run ID and explicit phrase PUBLISH ACCOUNT ROLES. It repeats preflight, creates and verifies private backup, records rollback journal, adds account_type and maps the sole legacy admin, then installs files and checks health and manifest.
5. The migration is additive. If file publication fails the journal restores old files; the additive column may remain and any incomplete schema state requires explicit review rather than a blind retry.
6. Confirm the new release and role counts, and smoke-test sign-in and role boundaries. Never expose athlete data or credentials in logs.

Do not merge PR #127/#129/#124/#115 as part of this role-only release. Their compatibility must be handled separately.
