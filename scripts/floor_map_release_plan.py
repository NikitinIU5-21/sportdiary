"""Build the exact first Floor map release manifest from Git only. Never connects to REG.RU."""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROOTS = ("www/mysportdairy.ru/", "lift-diary-private/")
EXPECTED = [
    "lift-diary-private/account-purge-fk-contract.json",
    "lift-diary-private/account-purge.php",
    "lift-diary-private/api.php",
    "lift-diary-private/gym-floor-map-draft.php",
    "lift-diary-private/gym-floor-map-endpoint.php",
    "lift-diary-private/gym-floor-map-geometry.php",
    "lift-diary-private/gym-floor-map-publication.php",
    "lift-diary-private/gym-floor-map.php",
    "lift-diary-private/gym-floor-map.sql",
    "lift-diary-private/migrate-gym-floor-map.php",
    "www/mysportdairy.ru/app.js",
    "www/mysportdairy.ru/boomerang-floor-plan-v8-5-club-equipment-photos.html",
    "www/mysportdairy.ru/gym-floor-map-adapter.mjs",
    "www/mysportdairy.ru/gym-floor-map-client.mjs",
    "www/mysportdairy.ru/gym-floor-map-editor-session.mjs",
    "www/mysportdairy.ru/gym-floor-map-editor.js",
    "www/mysportdairy.ru/gym-floor-map-editor.css",
    "www/mysportdairy.ru/gym-floor-map-view.mjs",
    "www/mysportdairy.ru/gym.js",
    "www/mysportdairy.ru/sw.js"
]
NEW = set([
    "lift-diary-private/gym-floor-map-draft.php",
    "lift-diary-private/gym-floor-map-endpoint.php",
    "lift-diary-private/gym-floor-map-geometry.php",
    "lift-diary-private/gym-floor-map-publication.php",
    "lift-diary-private/gym-floor-map.php",
    "lift-diary-private/gym-floor-map.sql",
    "lift-diary-private/migrate-gym-floor-map.php",
    "www/mysportdairy.ru/boomerang-floor-plan-v8-5-club-equipment-photos.html",
    "www/mysportdairy.ru/gym-floor-map-adapter.mjs",
    "www/mysportdairy.ru/gym-floor-map-client.mjs",
    "www/mysportdairy.ru/gym-floor-map-editor-session.mjs",
    "www/mysportdairy.ru/gym-floor-map-editor.js",
    "www/mysportdairy.ru/gym-floor-map-editor.css",
    "www/mysportdairy.ru/gym-floor-map-view.mjs"
])
SHA = re.compile(r"[0-9a-f]{40}")

def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args], stderr=subprocess.DEVNULL)

def build_plan(repo, baseline, reviewed):
    if not SHA.fullmatch(baseline) or not SHA.fullmatch(reviewed):
        raise ValueError("Full baseline and reviewed SHA required")
    if git(repo, "rev-parse", "HEAD").decode().strip() != reviewed:
        raise ValueError("Reviewed SHA does not match checkout HEAD")
    try:
        git(repo, "merge-base", "--is-ancestor", baseline, reviewed)
    except subprocess.CalledProcessError:
        raise ValueError("Baseline is not an ancestor of reviewed SHA") from None
    diff = git(repo, "diff", "--no-renames", "--name-status", "-z", baseline, reviewed, "--", *ROOTS)
    tokens = diff.decode("utf-8").rstrip("\0").split("\0") if diff else []
    if len(tokens) % 2:
        raise ValueError("Unexpected diff format")
    changed = {path: status for status, path in zip(tokens[::2], tokens[1::2])}
    if set(changed) != set(EXPECTED):
        unexpected = sorted(set(changed) - set(EXPECTED))
        missing = sorted(set(EXPECTED) - set(changed))
        raise ValueError("Floor map release differs from reviewed file set; unexpected="+str(unexpected)+", missing="+str(missing))
    files = []
    for path in EXPECTED:
        status = "A" if path in NEW else "M"
        if changed[path] != status:
            raise ValueError("Unexpected change type for " + path)
        entry = git(repo, "ls-tree", reviewed, "--", path).decode()
        if not entry.startswith("100644 blob "):
            raise ValueError("Expected ordinary non-executable file: " + path)
        content = git(repo, "show", reviewed + ":" + path)
        files.append({"path": path, "change": status, "bytes": len(content), "sha256": hashlib.sha256(content).hexdigest()})
    return {"operation":"floor-map-release-plan", "mode":"git-only", "baseline":baseline, "reviewed_sha":reviewed,
            "apply":False, "production_contacted":False, "files":files}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", required=True)
    parser.add_argument("--reviewed-sha", required=True)
    parser.add_argument("--repo", type=Path, default=Path("."))
    args = parser.parse_args()
    try:
        print(json.dumps(build_plan(args.repo, args.baseline, args.reviewed_sha), indent=2))
    except (ValueError, subprocess.CalledProcessError) as e:
        parser.exit(1, "Floor map release plan refused: "+str(e)+"\n")

if __name__ == "__main__":
    main()
