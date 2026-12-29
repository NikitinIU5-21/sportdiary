# Issue #227 — missing compatibility files: restricted Preview

Diagnostic [52594266518](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52594266518) reported exactly three missing files compared with the tracked application tree at `ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7`. All other tracked baseline files matched. This is a partial installation, not a fully installed SHA. The failed generic Preview must not be bypassed by claiming that the full tree exists.

| File (under `lift-diary-private/`) | Reviewed Git blob | SHA-256 |
|---|---|---|
| equipment-compatibility.php | `0b219573306a70201522448793361d78ef2ff4d8` | `e017b2664b8c6deb658be2a1179c9486571eb5b2d43b2fb3797d7ecd413d845a` |
| equipment-compatibility.sql | `2b82cb5d05f8120ea3474d0f6d41dec13b132421` | `96117d896f6c80eaaf6905042d1c24c74461c853528484239041e781a00e2d7c` |
| migrate-equipment-compatibility.php | `6fcce3aea731baf10b756b8b9e1b1265a70e53a2` | `543621d34399c6641953fa842131e3afd524e87896a40784585be06d1ca775b8` |

## Preview procedure

Use existing [Deploy REG.RU](../.github/workflows/reg-deploy.yml) on main. Set baseline to the exact reference above, check `preview_missing_compatibility`, leave `apply` unchecked. This special baseline input denotes the reference tree, not a claim that the three files exist. The driver requires an explicit false Apply, checks Git ancestry and the exact reviewed blobs in both reference and main, and sends the full reference manifest and only the three blobs. The remote checks every tracked file: only these three must be absent, every other file must match its SHA-256. Symlinks and other invalid deployment paths are rejected. No migration, PHP execution, database connection, staging or application write occurs in the special remote operation. Existing SSH and operation locking are reused; the normal deploy branch and its strict baseline checks are unchanged.

Required Preview markers: `EQUIPMENT_COMPATIBILITY_FILES_PREVIEW_OK`, `PREVIEW_ONLY`, `PRODUCTION_FILES_NOT_MODIFIED`, `SSH_REMOTE_OPERATION_OK`; exactly three `WOULD_ADD` lines. A matching result does not authorize Apply. Any later installation requires separate explicit approval and a fresh verification; no Apply implementation is added here. The 196 previously loaded catalogue records are untouched, including 55 inactive compatibility links; aggregates 011/015 and deferred rows remain excluded. No UI, inventory, schema or availability changes.

Status: pending CI and production read-only Preview; do not report success until run evidence is recorded in Issue #227 / PR.
