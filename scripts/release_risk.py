"""Conservative release risk classifier. Unknown paths fail closed to Major."""
import argparse
import json
import re
import subprocess
from pathlib import PurePosixPath

WEB = "www/mysportdairy.ru/"
PRIVATE = "lift-diary-private/"
FAST_MODULES = {"motion-calibration.js", "motion-gym-pass-engine.js", "motion-gym-pass.js", "gym.css"}
SHELL = {"app.js", "index.html", "sw.js"}
SPECIAL = {
    "scripts/migrations.json", "scripts/schema-contract.json", "scripts/migration_engine.php",
    "scripts/mysql_fixture_schema.php", "scripts/mysql_schema_metadata.php",
    "scripts/migration_preview.php", "scripts/onboarding_migration_apply.php",
    "scripts/auth-schema-migration.php", "scripts/body_v6_migration.php",
    "scripts/workout_library_release.php", "scripts/reg_remote.py", "scripts/reg_driver.py",
}
SECURITY = re.compile(r"(?:auth|account|privacy|consent|backup|retention|login|oauth|coach|analytics|metrika|api|pwa)", re.I)
VERSION = re.compile(r"([?&](?:v|rev)=)[a-zA-Z0-9._-]+")
def git(*args):
    return subprocess.check_output(["git", *args])
def changed(base, head):
    return [p.decode() for p in git("diff", "--no-renames", "--name-only", "-z", base, head).split(b"\0") if p]
def deployed(p):
    return p.startswith((WEB, PRIVATE))
def version_only(path, before, after):
    if path == "sw.js":
        try:
            a,b=before.splitlines(),after.splitlines()
            if a[2:]!=b[2:] or len(a)<3 or len(b)<3:return False
            if not (a[0].startswith('const CACHE=') and b[0].startswith('const CACHE=')):return False
            if a[0]==b[0]:return False
            # Only additive precache entries, no removal or worker code change.
            prefix='const assets=[...new Set('
            suffix=')];'
            if not all(x.startswith(prefix) and x.endswith(suffix) for x in (a[1],b[1])):return False
            aa=json.loads(a[1][len(prefix):-len(suffix)])
            bb=json.loads(b[1][len(prefix):-len(suffix)])
            return all(isinstance(x,str) for x in aa+bb) and set(aa)<=set(bb) and all(x.startswith("/") and not x.startswith("//") for x in bb)
        except (ValueError,TypeError,IndexError):return False
    if path in {"app.js","index.html"}:
        # Only version strings on import / stylesheet / script lines may change.
        a,b=before.splitlines(),after.splitlines()
        if len(a)!=len(b):return False
        for x,y in zip(a,b):
            if x==y:continue
            if not (x.lstrip().startswith("import ") or (path=="index.html" and ("<script " in x or "<link " in x))):return False
            if VERSION.sub(r"\1VERSION",x)!=VERSION.sub(r"\1VERSION",y):return False
        return True
    return False
def classify(paths, shell_ok):
    level=0
    for p in paths:
        if p.startswith("docs/") or p in {"README.md","CHANGELOG.md"}:continue
        if p in SPECIAL or p.startswith(PRIVATE) or p.startswith(".github/"):level=max(level,3);continue
        if p.startswith("scripts/"):
            # Only known motion tests are eligible for fast.
            if p in {"scripts/test_motion_gym_pass.mjs","scripts/test_motion_calibration.mjs","scripts/test_workout_history_browser.mjs"}:level=max(level,1)
            else:level=max(level,3)
            continue
        if not p.startswith(WEB):level=max(level,3);continue
        rel=p[len(WEB):]
        if rel in SHELL:
            level=max(level,1 if shell_ok.get(rel,False) else 3);continue
        if rel in FAST_MODULES:level=max(level,1);continue
        if rel.startswith(".") or rel.endswith((".php",".sql")) or SECURITY.search(rel):level=max(level,3);continue
        if PurePosixPath(rel).suffix.lower() in {".js",".css",".svg",".png",".jpg",".jpeg",".webp",".json",".glb"}:level=max(level,2)
        else:level=max(level,3)
    return ["none","fast","standard","major"][level]
PROMOTION_PR_PATHS = {
    WEB+"gym.js", WEB+"gym-qr.js", WEB+"gym-workout-fit-ui.js",
    WEB+"club-admin.js", "scripts/test-gym-promo-browser.cjs",
    "scripts/test_gym_promo_ui.mjs",
}
PR_PROFILES = {
    "promotion": PROMOTION_PR_PATHS,
    "body": {WEB+"body-guide.js", WEB+"body-guide-static.js",
             "scripts/test_body_guide.mjs", "scripts/test_body_guide_browser.mjs",
             "scripts/test_body_visible_browser.mjs"},
    "motion": {WEB+"motion-calibration.js", WEB+"motion-gym-pass-engine.js",
               WEB+"motion-gym-pass.js", "scripts/test_motion_gym_pass.mjs",
               "scripts/test_motion_calibration.mjs"},
    "gym-map": {WEB+"plan-map-engine.js", WEB+"plan-map-art.js",
                "scripts/test_plan_map.mjs"},
    "workout": {WEB+"workout-set-ui.js", "scripts/test-workout-set-ui.mjs",
                "scripts/test-workout-shared-ui.mjs", "scripts/test_workout_history_ux.mjs",
                "scripts/test_workout_history_browser.mjs"},
    "catalog": {WEB+"workout-library.css", WEB+"gym-anatomy.js",
                WEB+"workout-library-map.js"},
    "planner": {WEB+"workout-generator-engine.js", WEB+"workout-generator.js"},
    "recovery": {WEB+"recovery.css", "scripts/test-recovery-journal-browser.mjs"},
}

def test_profile(paths, shell_ok):
    """PR-only optimization; never changes deployment risk."""
    substantive = []
    for p in paths:
        if p.startswith("docs/") or p in {"README.md", "CHANGELOG.md"}:
            continue
        if p.startswith(WEB) and p[len(WEB):] in SHELL:
            if not shell_ok.get(p[len(WEB):], False):
                return "default"
            continue
        substantive.append(p)
    matches = [name for name, allowed in PR_PROFILES.items()
               if substantive and set(substantive) <= allowed]
    if len(matches) == 1 and matches[0] not in {"catalog", "planner"}:
        return matches[0]
    # Catalog and planner need dedicated coverage before targeted execution.
    return "default"

def analyze(base,head):
    files=changed(base,head)
    safe={}
    for rel in SHELL:
        if WEB+rel not in files:continue
        try:safe[rel]=version_only(rel,git("show",base+":"+WEB+rel).decode(),git("show",head+":"+WEB+rel).decode())
        except (subprocess.CalledProcessError,UnicodeDecodeError):safe[rel]=False
    return {"test_profile":test_profile(files,safe),"risk":classify(files,safe),"deploy":any(deployed(p) for p in files),"special":any(p in SPECIAL or p.endswith(".sql") for p in files),"paths":files}
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("base");parser.add_argument("head");parser.add_argument("--production-base");parser.add_argument("--full",action="store_true")
    args=parser.parse_args()
    immediate=analyze(args.base,args.head)
    if args.production_base:
        prod=analyze(args.production_base,args.head)
        # Re-evaluate the cumulative deployable diff; old CI-only commits do not
        # permanently promote every future app release to Major.
        paths=[p for p in prod["paths"] if deployed(p) or p in SPECIAL or p.endswith(".sql")]
        safe={}
        for rel in SHELL:
            if WEB+rel in paths:
                try:safe[rel]=version_only(rel,git("show",args.production_base+":"+WEB+rel).decode(),git("show",args.head+":"+WEB+rel).decode())
                except (subprocess.CalledProcessError,UnicodeDecodeError):safe[rel]=False
        rank=["none","fast","standard","major"]
        immediate["production_risk"]=classify(paths,safe)
        immediate["risk"]=rank[max(rank.index(immediate["risk"]),rank.index(immediate["production_risk"]))]
        immediate.update(deploy=prod["deploy"],special=prod["special"],production_paths=paths)
    if args.full:immediate["risk"]="major"
    immediate["pipeline_only"]=all(p.startswith(".github/workflows/") or p.startswith("docs/") or p in {"scripts/release_risk.py","scripts/test_release_risk.py"} for p in immediate["paths"])
    print(json.dumps(immediate,ensure_ascii=False))
if __name__=="__main__":main()
