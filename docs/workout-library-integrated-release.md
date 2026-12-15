# Integrated library release candidate

Combines PRs #82, #83, #84 and #85. This branch is for review and joint CI, not production deployment.

- 55 shared single-session workouts, including five stretching and mobility routines.
- 20 new exercises with audited tracking; all stretching routines are classified as equipment-free by GYM-FIT.
- Existing six templates, personal diary and administrator edits preserved.
- Integrated offline cache revision and regression test.
- Videos: URL format is tested, actual video playback/technique is not verified. Do not claim verified playback. Illustrations are excluded until individually checked.
- Release requires exact-SHA green checks, a production backup, review of existing exercise conflicts and explicit seed execution using the existing private CLI. Existing one-shot REG.RU workflow is pinned to a different release; do not reuse it. Production remains unchanged.

## Production operation candidate
Dedicated `library_release` SSH operation: manifest verification, existing schema audit with no pending onboarding migration, read-only catalog preflight, verified file/database backup, second preflight, atomic asset installation, health check, transactional additive seed. Existing templates/exercises are not overwritten. Conflicting stretching IDs or edited stretching instructions block the release. On failure files roll back; a successful additive seed is not destructively undone after a later journal failure. A new exact-SHA one-shot workflow is required after these tests pass. Production baseline confirmed by prior successful main deployment `cbbbdb5515fd00422a4a85b736f330e458ee062a` (run 49415042914), but live manifest still must match.
