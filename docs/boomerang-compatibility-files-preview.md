# Issue #227 — missing compatibility files: restricted Preview

Diagnostic [52594266518](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52594266518) reported exactly three missing files compared with the tracked application tree at `ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7`. All other tracked baseline files matched. This is a partial installation, not a fully installed SHA. The failed generic Preview must not be bypassed by claiming that the full tree exists.

| File (under `lift-diary-private/`) | Reviewed Git blob | SHA-256 |
|---|---|---|
| equipment-compatibility.php | `0b219573306a70201522448793361d78ef2ff4d8` | `e017b2664b8c6deb658be2a1179c9486571eb5b2d43b2fb3797d7ecd413d845a` |
| equipment-compatibility.sql | `2b82cb5d05f8120ea3474d0f6d41dec13b132421` | `96117d896f6c80eaaf6905042d1c24c74461c853528484239041e781a00e2d7c` |
| migrate-equipment-compatibility.php | `6fcce3aea731baf10b756b8b9e1b1265a70e53a2` | `543621d34399c6641953fa842131e3afd524e87896a40784585be06d1ca775b8` |

## Preview procedure

Use existing [Deploy REG.RU](../.github/workflows/reg-deploy.yml) on main. Set baseline to the exact reference above, check `preview_missing_compatibility`, leave `apply` unchecked. This special baseline input denotes the reference tree, not a claim that the three files exist. The driver requires an explicit false Apply, checks Git ancestry and the exact reviewed blobs in both reference and main, and sends the full reference manifest and only the three blobs. The remote checks every tracked file: only these three must be absent, every other file must match its SHA-256. Symlinks and other invalid deployment paths are rejected. No migration, PHP execution, database connection, staging or application write occurs in the special remote operation. Existing SSH and operation locking are reused; the normal deploy branch and its strict baseline checks are unchanged.

Required Preview markers: `EQUIPMENT_COMPATIBILITY_FILES_PREVIEW_OK`, `PREVIEW_ONLY`, `PRODUCTION_FILES_NOT_MODIFIED`, `SSH_REMOTE_OPERATION_OK`; exactly three `WOULD_ADD` lines. A matching result does not authorize Apply. Any later installation requires separate explicit approval and a fresh verification; no Apply implementation was added in PR #251. The 196 previously loaded catalogue records are untouched, including 55 inactive compatibility links; aggregates 011/015 and deferred rows remain excluded. No UI, inventory, schema or availability changes.

## Verified result — 2026-12-29

- PR [#251](https://github.com/NikitinIU5-21/sportdiary/pull/251) merged as `03e6843ea2d6d745a1253ed2f1732f52be29d941` after [CI](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52595415881), [Equipment characteristics](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52595415892) and [account role fixture](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52595415919) passed.
- [Production read-only Preview 52596236070](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52596236070) succeeded with `preview_missing_compatibility=true`, `apply=false`, reference `ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7`.
- Remote log: `MATCHING_BASELINE_FILES=1135`, exactly three `WOULD_ADD` lines with the SHA-256 values above; `EQUIPMENT_COMPATIBILITY_FILES_PREVIEW_OK`, `PREVIEW_ONLY`, `PRODUCTION_FILES_NOT_MODIFIED`, `SSH_REMOTE_OPERATION_OK` all present. All 184 operation unit tests passed; the isolated schema export step was skipped for this special mode.
- No production files or database modified. No Apply, migrations, activation or UI changes. The reference remains a partial installed tree; the three files are still missing. A separately approved and reviewed file-only Apply mechanism is required before restoration. Do not treat this successful Preview as authorization or proof of installation.


## File-only restoration candidate (Issue #227)

A separate review adds a deliberately restricted operation to the existing Deploy REG.RU workflow. The normal deployment and original Preview remain unchanged. Production Apply is **not authorized by this document**.

1. After PR review and successful CI, run Deploy REG.RU on main with baseline `ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7`, `preview_missing_compatibility=true`, `restore_missing_compatibility=false` and `apply=false`. Record the current main SHA and successful Preview run ID. The historical run 52596236070 is evidence only; a new run is necessary after merging this candidate.
2. Only after explicit owner approval, the separate file-only mode requires `restore_missing_compatibility=true`, `preview_missing_compatibility=false`, `apply=true`, `restore_confirmation=RESTORE_THREE_COMPATIBILITY_FILES`, the fresh successful `restore_preview_run_id` and `restore_reviewed_sha` equal to the current main SHA. The workflow verifies the run metadata and exact Preview markers; the driver rechecks ancestry and reviewed blobs.
3. Before any restoration, remote runs the same preflight on all 1138 reference paths: 1135 must match, three must be absent. It refuses an unfinished active deployment. Existing compact file-only backup and rollback journal record that the three paths were absent; no database dump or migration is invoked. The journal targets the historical reference, not the current main application's tree. The existing active pointer records the repair.
4. Only the three hash-pinned files are created with the normal new-file mode 0644 using no-overwrite hard links. All 1138 reference hashes are rechecked. On a handled failure the operation removes only files it created, checking inode and digest first, and records rollback. On process loss or a conflicting external change, the applying journal remains for manual inspection and existing rollback Preview; do not retry blindly. A forced termination can leave a temporary sibling file requiring inspection. No multi-file filesystem transaction is claimed.
5. Required successful result: `EQUIPMENT_COMPATIBILITY_FILES_APPLY_OK`, `MATCHING_BASELINE_FILES=1138`, `RESTORED_REFERENCE_COMMIT=ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7`, `SSH_REMOTE_OPERATION_OK`. This would establish reference-file completeness, not activate compatibility, migrate the schema, or deploy newer application files.

Local temporary-directory tests cover the eight special Preview/Apply cases, including exact restoration, checked rollback journal, refusal of incorrect confirmation/manifest/conflicts, injected second-file failure and driver gates. All eight passed. CI and fresh production Preview remain pending at publication of this candidate. No production Apply or database operation was executed; existing 196 records and the 55 inactive links remain outside this release.

## Completed restoration — 2026-12-29

PR #252 merged as `532fe039a660e2f1533e080a3d0d05531a38e34c` after successful CI [52597761428](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52597761428). Fresh read-only [Preview 52598643118](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52598643118) confirmed 1135 matching paths and exactly three absent files with the reviewed hashes. After explicit owner approval, [file-only Apply 52599250322](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52599250322) succeeded: reviewed Preview guard passed, 188 tests passed, `BACKUP_KIND=files`, `RESTORED_REFERENCE_COMMIT=ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7`, `MATCHING_BASELINE_FILES=1138`, `EQUIPMENT_COMPATIBILITY_FILES_APPLY_OK`, `SSH_REMOTE_OPERATION_OK`. This supersedes the earlier pending/partial-install status above. No schema migration or compatibility activation was performed. Next: separate read-only schema Preview; no further Apply authorized.

## Restored schema Preview adaptation

Run 52719684969 failed before SSH because the old schema guard expected an older baseline and absent compatibility files. The reviewed restored-reference Preview uses the exact 1138-path manifest and source bundle from the installed reference, not newer main application files. The remote checks every hash before and after the read-only PHP Preview; the restored path refuses internal Apply preflight (`emit=False`). Existing schema Apply guards remain unchanged. No production schema result yet; CI and a fresh Preview are required.

## Production schema verification — 2026-12-30

[Preview 52720910929](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52720910929) on merged PR #253 succeeded, 190 tests passed; actual remote output `EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=READY`, `EQUIPMENT_COMPATIBILITY_PREVIEW_OK`, `PRODUCTION_SCHEMA_NOT_MODIFIED`, `SSH_REMOTE_OPERATION_OK`. No schema Apply required. This result concerns the base compatibility schema only, not the separate requirements tables or activation. Offline review of the 55 inactive source links confirms all retain physical-configuration pending and runtime approval false; 14 direct, 40 conditional, 1 support. Exclusions 7/26/40/41/43 and aggregates 011/015 retained. No activation authorized.
