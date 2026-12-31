"""Build trusted Git payload; send it over pinned SSH, never download backups."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys
import tempfile
import time

ROOTS = ["www/mysportdairy.ru", "lift-diary-private"]
CLUB_ACCESS_REVIEWED_TREES = {
    "c1f926c77b28984699f59168b5bd98ab507282ca": "ab4fc2e8dac6283dda61184ce5d199b4c82e8238",
    "faa18b5d876d408b5f5b36be774101e51eafb02e": "49e181d9054206249892548dc32715891fbf4864",
    "215fecf4254d00bcc4f08a8f8b5944d58dd4d8a6": "fa064f6bd47e6bc2079b8d210c9988b5164ce39e",
}
GYM_PASS_BACKUP_FILES = tuple(ROOTS[0]+"/"+n for n in ("gym.js","app.js","index.html","sw.js"))
def git(*args):
    return subprocess.check_output(["git",*args])
def tree(commit):
    result = {}
    for row in git("ls-tree","-r","-z",commit,"--",*ROOTS).split(b"\0"):
        if not row:
            continue
        meta, name = row.split(b"\t",1)
        mode,kind,oid = meta.decode().split()
        if mode != "100644" or kind != "blob":
            raise RuntimeError("Unsupported Git file mode")
        result[name.decode()] = oid
    return result
def content(oid):
    return git("cat-file","blob",oid)
def manifest(entries):
    return {name:hashlib.sha256(content(oid)).hexdigest() for name,oid in entries.items()}
# Keep the SSH command short. Send the reviewed Python source as a single
# base64 line, then JSON on stdin. The same text stream is used by both.
BOOTSTRAP = "import base64,sys; print('REMOTE_PYTHON_STARTED',flush=True); exec(compile(base64.b64decode(sys.stdin.readline(),validate=False),'<reg_remote>','exec'),{'__name__':'__main__'})"
PYTHON_CANDIDATES = ("python3", "python3.8", "python3.9", "python3.10", "python3.11", "python3.12", "python3.13", "/usr/local/bin/python3", "/usr/bin/python3.8", "/opt/alt/python38/bin/python3", "/opt/alt/python38/bin/python3.8", "/opt/rh/rh-python38/root/usr/bin/python3")
PYTHON_PROBE = "import sys; print(sys.version.split()[0],flush=True); sys.exit(0 if sys.version_info >= (3,8) else 1)"
def remote_command(candidates=PYTHON_CANDIDATES):
    names = " ".join(shlex.quote(p) for p in candidates)
    return ("for p in " + names + "; do "
            'command -v "$p" >/dev/null 2>&1 || continue; '
            'printf "PYTHON_CANDIDATE=%s\\n" "$p"; '
            'if "$p" -c ' + shlex.quote(PYTHON_PROBE) + ' </dev/null; then '
            'exec "$p" -c ' + shlex.quote(BOOTSTRAP) + "; fi; done; "
            'echo "NO_SUPPORTED_PYTHON: 3.8+ required" >&2; exit 1')
def remote_input(code, payload):
    return base64.b64encode(code.encode("utf-8")) + b"\n" + json.dumps(payload).encode("utf-8") + b"\n"
def write_release_stream(f,code,payload,entries):
    """Bound memory: send a small JSON header followed by individually hashed chunks."""
    names=sorted(entries)
    if len(names)>2000:
        raise RuntimeError("Too many changed files for one release")
    f.write(remote_input(code,{**payload,"stream_names":names}))
    total=0
    for name in names:
        h=hashlib.sha256()
        size=0
        with subprocess.Popen(["git","cat-file","blob",entries[name]],stdout=subprocess.PIPE) as proc:
            try:
                for block in iter(lambda:proc.stdout.read(65536),b""):
                    size+=len(block)
                    total+=len(block)
                    if size>32*1024*1024 or total>512*1024*1024:
                        raise RuntimeError("Release exceeds streaming size limit")
                    h.update(block)
                    f.write(base64.b64encode(block)+b"\n")
            except Exception:
                proc.kill()
                raise
            if proc.wait()!=0:
                raise RuntimeError("Git blob read failed")
        if h.hexdigest()!=payload["target"][name]:
            raise RuntimeError("Git blob checksum mismatch")
        f.write(b"\n")
    print("RELEASE_STREAM_BYTES="+str(total),flush=True)


# Fixed-size independently verified chunks of raw concatenated changed blobs.
# Separate short SSH commands; only acknowledged bytes count as progress.
PART_SIZE=16*1024*1024
def prepare_parts(folder,entries,payload):
    names=sorted(entries)
    if len(names)>2000:
        raise RuntimeError("Too many changed files")
    files=[]
    parts=[]
    total=0
    buf=bytearray()
    def flush():
        if not buf:return
        p=folder/("part-%04d"%len(parts))
        p.write_bytes(buf)
        parts.append({"size":len(buf),"sha256":hashlib.sha256(buf).hexdigest()})
        buf.clear()
    for name in names:
        data=content(entries[name])
        size=len(data)
        if size>32*1024*1024 or total+size>512*1024*1024:
            raise RuntimeError("Release exceeds size limit")
        if hashlib.sha256(data).hexdigest()!=payload["target"][name]:
            raise RuntimeError("Git blob checksum mismatch")
        files.append({"name":name,"size":size})
        total+=size
        offset=0
        while offset<size:
            n=min(PART_SIZE-len(buf),size-offset)
            buf.extend(data[offset:offset+n])
            offset+=n
            if len(buf)==PART_SIZE:flush()
    flush()
    spec={"baseline_commit":payload["baseline_commit"],"baseline":payload["baseline"],"target":payload["target"],"files":files,"parts":parts}
    # Target commit is intentionally omitted: tooling-only commits can reuse identical data.
    release_id=hashlib.sha256(json.dumps(spec,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    return release_id,spec,total

def send_request(args,code,request,*,part=None,timeout=240):
    # A small protocol prefix followed by base64 lines; no huge SSH command arguments.
    with tempfile.TemporaryFile() as f:
        f.write(remote_input(code,request))
        if part is not None:
            with part.open("rb") as src:
                for block in iter(lambda:src.read(65536),b""):
                    f.write(base64.b64encode(block)+b"\n")
        f.seek(0)
        # Capture bounded protocol output; no untrusted stderr or credentials logged.
        try:
            result=subprocess.run(args,stdin=f,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
        except subprocess.TimeoutExpired as e:
            for line in (e.stdout or b"").decode("utf-8","replace").splitlines():
                if line.startswith(("PYTHON_CANDIDATE=","REMOTE_PYTHON_STARTED","STAGE_","PART_")):print(line,flush=True)
            print("SSH_REQUEST_TIMEOUT operation="+request["operation"]+" seconds="+str(timeout),flush=True)
            raise
    if result.returncode:
        # Remote diagnostics are from reviewed code, but only allow fixed safe markers.
        for line in result.stdout.decode("utf-8","replace").splitlines():
            if line.startswith(("PYTHON_CANDIDATE=","REMOTE_PYTHON_STARTED","STAGE_","PART_")):print(line,flush=True)
        for line in result.stderr.decode("utf-8","replace").splitlines():
            if line.startswith("FAILED: "):print(line[:500],flush=True)
        raise RuntimeError("SSH request failed: exit "+str(result.returncode))
    return result.stdout.decode("utf-8","replace").splitlines()

def request_retry(args,code,request,*,part=None,timeout=240):
    for attempt in range(1,4):
        try:return send_request(args,code,request,part=part,timeout=timeout)
        except (RuntimeError,subprocess.TimeoutExpired):
            print("SSH_REQUEST_RETRY operation="+request["operation"]+" attempt="+str(attempt),flush=True)
            if attempt==3:raise
            time.sleep(attempt*2)

def resumable_release(args,code,payload,entries,folder):
    rid,spec,total=prepare_parts(folder,entries,payload)
    print("RELEASE_ID="+rid,flush=True)
    print("RELEASE_TOTAL_BYTES="+str(total),flush=True)
    print("RELEASE_PARTS="+str(len(spec["parts"])),flush=True)
    common={"release_id":rid,"spec":spec}
    started=time.monotonic()
    lines=request_retry(args,code,{"operation":"stage_status",**common},timeout=60)
    states=[x for x in lines if x.startswith("STAGE_PRESENT=")]
    if len(states)!=1:raise RuntimeError("Missing staging acknowledgement")
    present=json.loads(states[0].split("=",1)[1])
    if not isinstance(present,list) or any(type(i) is not int or i<0 or i>=len(spec["parts"]) for i in present) or len(set(present))!=len(present):
        raise RuntimeError("Invalid staging acknowledgement")
    done=sum(spec["parts"][i]["size"] for i in present)
    reused=done
    print("RESUMED_BYTES="+str(done),flush=True)
    def progress():
        elapsed=max(.001,time.monotonic()-started)
        print("DELIVERY_PROGRESS bytes=%d/%d percent=%.2f new_MiB_per_sec=%.2f"%(done,total,100*done/max(1,total),(done-reused)/1048576/elapsed),flush=True)
    progress()
    for i,part in enumerate(spec["parts"]):
        if i in present:continue
        print("SENDING_PART=%d/%d bytes=%d"%(i+1,len(spec["parts"]),part["size"]),flush=True)
        req={"operation":"stage_part",**common,"part_index":i}
        lines=request_retry(args,code,req,part=folder/("part-%04d"%i))
        ack="PART_VERIFIED=%d:%s"%(i,part["sha256"])
        if ack not in lines:raise RuntimeError("Missing part checksum acknowledgement")
        done+=part["size"]
        progress()
    # Do NOT retry final apply: if connection is lost, inspect journal/site first.
    print("ALL_PARTS_ACKNOWLEDGED="+str(done),flush=True)
    request={**payload,**common,"operation":"stage_finish","finish_operation":payload["operation"]}
    lines=send_request(args,code,request,timeout=900)
    for line in lines:print(line,flush=True)
    if "STAGE_FINISH_OK" not in lines:raise RuntimeError("Missing final staging acknowledgement")

def validate_release_migrations(operation, migrations):
    if not isinstance(migrations, list):
        raise RuntimeError("Invalid migration manifest")
    expected = [{"id":"202612130001_onboarding_data","table":"accounts","column":"onboarding_data","type":"JSON"}]
    if operation == "gym_release" and migrations:
        raise RuntimeError("Gym first installation requires an empty migration manifest")
    if operation in {"deploy","onboarding_release","gym_qr_release","library_release","gym_club_access_release","gym_code_aead_release"} and migrations != expected:
        raise RuntimeError("Only exact onboarding migration is allowed")
    return migrations

MISSING_COMPATIBILITY_REFERENCE = "ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7"
MISSING_COMPATIBILITY_BLOBS = {
    "lift-diary-private/equipment-compatibility.php": "0b219573306a70201522448793361d78ef2ff4d8",
    "lift-diary-private/equipment-compatibility.sql": "2b82cb5d05f8120ea3474d0f6d41dec13b132421",
    "lift-diary-private/migrate-equipment-compatibility.php": "6fcce3aea731baf10b756b8b9e1b1265a70e53a2",
}


def missing_compatibility_preview_payload(baseline, target, github_sha, apply):
    if baseline != MISSING_COMPATIBILITY_REFERENCE or target != github_sha or apply != "false":
        raise RuntimeError("Missing compatibility files require exact reference, main checkout and explicit Preview")
    subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
    entries, main_entries = tree(baseline), tree(target)
    if any(entries.get(name) != oid or main_entries.get(name) != oid for name,oid in MISSING_COMPATIBILITY_BLOBS.items()):
        raise RuntimeError("Missing compatibility file blobs differ from reviewed reference")
    expected = manifest(entries)
    return {"operation":"equipment_compatibility_files_preview","apply":False,"reference_commit":baseline,
            "expected":expected,"blobs":{name:base64.b64encode(content(oid)).decode("ascii")
                                             for name,oid in MISSING_COMPATIBILITY_BLOBS.items()}}


def missing_compatibility_apply_payload(baseline,target,github_sha,apply,confirmation,preview_id,reviewed_sha):
    if (apply!="true" or confirmation!="RESTORE_THREE_COMPATIBILITY_FILES"
            or not re.fullmatch(r"[1-9][0-9]{0,19}",preview_id)
            or reviewed_sha!=target):
        raise RuntimeError("File-only Apply requires explicit confirmation, verified Preview and reviewed main SHA")
    payload=missing_compatibility_preview_payload(baseline,target,github_sha,"false")
    if len(payload["expected"])!=1138:
        raise RuntimeError("Incomplete reviewed reference manifest")
    payload.update(operation="equipment_compatibility_files_apply",apply=True,confirmation=confirmation)
    return payload


def restored_compatibility_schema_payload(baseline, target, github_sha, apply):
    if baseline != MISSING_COMPATIBILITY_REFERENCE or target != github_sha or apply != "false":
        raise RuntimeError("Restored schema check requires exact reference and explicit Preview")
    subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
    entries=tree(baseline)
    if len(entries)!=1138 or any(entries.get(name)!=oid for name,oid in MISSING_COMPATIBILITY_BLOBS.items()):
        raise RuntimeError("Restored reference manifest differs from review")
    expected=manifest(entries)
    names=("migrate-equipment-compatibility.php","storage.php","validation.php","gym.php","equipment-compatibility.php","equipment-compatibility.sql")
    return dict(operation="equipment_compatibility_schema_preview",apply=False,baseline_commit=baseline,
                target_commit=target,baseline=expected,target=expected,
                equipment_compatibility_files={name:content(entries["lift-diary-private/"+name]).decode("utf-8") for name in names})


# Fixed, reviewed #227 runtime-only release. No schema or catalogue writes here.
EQUIPMENT_REQUIREMENTS_RELEASE_BLOBS = {
    "lift-diary-private/account-purge-fk-contract.json": "9eccea9beae91eba392249116d23dc6a10b56b9e",
    "lift-diary-private/account-purge.php": "bb0e856b748a1bc7cfb693bf1a7393a81b63b7fc",
    "lift-diary-private/equipment-characteristics.php": "f0a8071807d6ca7218c22ca4e13301773ec6404b",
    "lift-diary-private/equipment-requirements-matcher.php": "34b482f6509041a561ac46b657b603ba021ee0ba",
    "lift-diary-private/equipment-requirements.php": "8c19b3af4913ecbd2f0c1672cdc8b6cd28624e36",
    "lift-diary-private/equipment-requirements.sql": "b6a919f41365c6b2b6ac653da3baa7a1b1822306",
    "lift-diary-private/gym.php": "90eda5ce1463336e0d624dd51ecb3d858748d57b",
    "lift-diary-private/migrate-equipment-requirements.php": "1038f9055172f86dddbe9eecbfcb951b79f209f7"
}

def equipment_requirements_release_payload(baseline, target, github_sha, apply, confirmation="", preview_id="", reviewed_sha=""):
    if baseline != MISSING_COMPATIBILITY_REFERENCE or target != github_sha or apply not in {"false","true"}:
        raise RuntimeError("Requirements release needs exact baseline, main checkout and explicit mode")
    if apply=="true":
        if confirmation!="PUBLISH REQUIREMENTS RUNTIME" or not re.fullmatch(r"[1-9][0-9]{0,19}",preview_id) or reviewed_sha!=target:
            raise RuntimeError("Requirements runtime Apply needs exact successful Preview and confirmation")
    elif confirmation or preview_id or reviewed_sha:
        raise RuntimeError("Requirements Preview accepts no Apply parameters")
    subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
    old_tree,new_tree=tree(baseline),tree(target)
    changed={name for name in set(old_tree)|set(new_tree) if old_tree.get(name)!=new_tree.get(name)}
    if len(old_tree)!=1138 or len(new_tree)!=1143 or set(old_tree)-set(new_tree) or changed!=set(EQUIPMENT_REQUIREMENTS_RELEASE_BLOBS) or any(new_tree.get(name)!=oid for name,oid in EQUIPMENT_REQUIREMENTS_RELEASE_BLOBS.items()):
        raise RuntimeError("Requirements release differs from exact reviewed eight Git blobs")
    payload=dict(operation="equipment_requirements_release",apply=apply=="true",baseline_commit=baseline,
                 target_commit=target,baseline=manifest(old_tree),target=manifest(new_tree),
                 blobs={name:base64.b64encode(content(oid)).decode("ascii") for name,oid in EQUIPMENT_REQUIREMENTS_RELEASE_BLOBS.items()})
    if apply=="true":
        payload.update(confirmation=confirmation,preview_id=preview_id,reviewed_sha=reviewed_sha)
    return payload


def main():
    if os.environ.get("GITHUB_REF") != "refs/heads/main":
        raise RuntimeError("Main branch required")
    operation = os.environ["OPERATION"]
    if operation not in {"deletion_schema","backup","deploy","rollback","verify_restore","schema_audit","schema_inventory","migration_preview","gym_release","gym_links","gym_inventory","onboarding_release","gym_qr_release","body_v6_release","library_release","auth_schema","retention_cron","backup_inventory","backup_inventory_diagnostic","backup_rotation_preview","backup_rotation_apply","backup_daily","gym_club_access_schema","gym_club_access_release","gym_code_aead_release","account_role_preview","account_role_release","club_admin_audit_release","recovery_schema_preview","recovery_schema_apply","recovery_release","motion_calibration_release","motion_wrist_release","club_promo_schema_preview","club_promo_schema_apply","club_promo_release","floor_map_release","staging_inventory","equipment_compatibility_schema_preview","equipment_compatibility_schema_apply","equipment_compatibility_files_preview","equipment_compatibility_files_apply","equipment_requirements_release"}:
        raise RuntimeError("Invalid operation")
    # Temporary removal of manual support-confirmation gate; pinned host verification remains mandatory.
    print("NOTICE: external SSH fingerprint not independently confirmed; strict pinned host verification remains enabled", flush=True)
    payload = {"operation":operation,"apply":os.environ.get("APPLY") == "true"}
    stream_entries = None
    if operation in {"deploy","migration_preview","gym_release","onboarding_release","gym_qr_release","body_v6_release","library_release","gym_club_access_release","gym_code_aead_release","account_role_release","club_admin_audit_release"}:
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Full baseline SHA and current main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        migrations = validate_release_migrations(operation, json.loads(Path("scripts/migrations.json").read_text(encoding="utf-8")))
        if operation == "gym_qr_release" and os.environ.get("QR_CATEGORY_UPGRADE") == "true":
            if baseline != "62606530ef72c7c5c844292fa29538700ac58b24" or os.environ.get("QR_REVIEWED_SHA") != target or os.environ.get("APPLY") not in {"true","false"} or os.environ.get("QR_PRESENCE_UPGRADE") == "true":
                raise RuntimeError("Category upgrade requires exact reviewed baseline, target and explicit mode")
            payload["qr_category_upgrade"] = True
            if payload["apply"]:
                preview=os.environ.get("PREVIEW_RUN_ID","")
                confirmation=os.environ.get("CONFIRMATION","")
                if not re.fullmatch(r"[1-9][0-9]{0,19}",preview) or confirmation!="PUBLISH CATEGORY QR":
                    raise RuntimeError("Category upgrade requires verified Preview and confirmation")
                payload.update(preview_id=preview,confirmation=confirmation)
        if operation == "gym_qr_release" and os.environ.get("QR_PRESENCE_UPGRADE") == "true":
            if baseline != "cca984269b189240cd436b8fe4da867d02167eff" or os.environ.get("QR_REVIEWED_SHA") != target or os.environ.get("APPLY") not in {"true","false"}:
                raise RuntimeError("Presence upgrade requires exact reviewed baseline, target and explicit mode")
            payload["qr_presence_upgrade"] = True
        if operation == "gym_club_access_release":
            reviewed = CLUB_ACCESS_REVIEWED_TREES
            if baseline not in reviewed or tree(target) != tree(reviewed[baseline]):
                raise RuntimeError("Club release requires exact reviewed application tree and installed baseline")
            if baseline == "215fecf4254d00bcc4f08a8f8b5944d58dd4d8a6":
                payload["club_access_update"] = True
            payload["club_access_files"] = {name:Path("lift-diary-private",name).read_text(encoding="utf-8")
                                            for name in ("migrate-gym-club-access.php","storage.php","validation.php","gym.php","gym-club-access.php","gym-club-access.sql")}
        if operation=="gym_code_aead_release":
            if os.environ.get("APPLY") not in {"true","false"}:
                raise RuntimeError("Explicit AEAD preview/apply required")
            reviewed=os.environ.get("AEAD_REVIEWED_SHA","")
            if not re.fullmatch("[0-9a-f]{40}",reviewed) or target!=reviewed:
                raise RuntimeError("AEAD release requires exact reviewed target SHA")
            if baseline!="5d115c1d1bfe4ff3f2aae37fd1c0869a1c6e888d" or tree(target)!=tree("6cc32aa32fa2e3823418b242beac2181700ade4c"):
                raise RuntimeError("AEAD release requires exact installed baseline and reviewed ten-file application tree")
            payload["club_access_files"]={name:Path("lift-diary-private",name).read_text(encoding="utf-8")
                for name in ("migrate-gym-club-access.php","storage.php","validation.php","gym.php","gym-club-access.php","gym-club-access.sql")}
        if operation=="club_admin_audit_release":
            if os.environ.get("APPLY") not in {"true","false"} or baseline!="65bb8876c9b10237b59cdd93c3c4d5e33a8d1dc9" or tree(target)!=tree("f564bc66473de8ca5d3a7ffdc9dc86e2e664cffd"):
                raise RuntimeError("Club administrator release requires exact reviewed app tree, baseline and explicit mode")
        if operation=="account_role_release":
            if os.environ.get("APPLY") not in {"true","false"} or baseline!="528fca217fb4a24a8b9e6b381a0b6b5aa8160027" or tree(target)!=tree("21fa711dda32a628aa78b1fd037cf8814f9f3cbc"):
                raise RuntimeError("Role release requires exact reviewed app tree, baseline and explicit mode")
            payload["role_release_files"]={name:Path("scripts",name).read_text(encoding="utf-8")
                for name in ("club_admin_role_preview.php","account_role_additive.php")}
        old,new = tree(baseline),tree(target)
        a,b = manifest(old),manifest(new)
        payload.update(baseline_commit=baseline,target_commit=target,baseline=a,target=b)
        stream_entries={p:oid for p,oid in new.items() if a.get(p)!=b[p]}
        if operation == "library_release":
            payload["library_seed_code"] = Path("scripts/workout_library_release.php").read_text(encoding="utf-8")
        if operation == "body_v6_release":
            payload["body_v6_migration_code"] = Path("scripts/body_v6_migration.php").read_text(encoding="utf-8")
        if operation in {"deploy","migration_preview","onboarding_release","gym_qr_release","library_release","gym_club_access_release","gym_code_aead_release"}:
            if operation == "migration_preview" and payload["apply"]:
                raise RuntimeError("Production migration apply is disabled")
            payload["contract"] = json.loads(Path("scripts/schema-contract.json").read_text(encoding="utf-8"))
            payload["expected_metadata"] = json.loads(Path(os.environ["EXPECTED_SCHEMA_PATH"]).read_text(encoding="utf-8"))
            payload["preview_files"] = {name:Path("scripts",name).read_text(encoding="utf-8") for name in ("migration_engine.php","mysql_schema_metadata.php","migration_preview.php","migrations.json")}
            if operation in {"onboarding_release","gym_qr_release","library_release","gym_club_access_release","gym_code_aead_release"}:
                payload["preview_files"]["onboarding_migration_apply.php"] = Path("scripts/onboarding_migration_apply.php").read_text(encoding="utf-8")
    elif operation=="deletion_schema":
        baseline=os.environ["BASELINE"]
        target=git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch(r"[0-9a-f]{40}",baseline) or target!=os.environ["GITHUB_SHA"] or target!=os.environ["DELETION_REVIEWED_SHA"] or os.environ.get("APPLY") not in {"true","false"}:
            raise RuntimeError("Exact reviewed deletion schema mode required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        payload.update(baseline_commit=baseline,target_commit=target,baseline=manifest(tree(baseline)),schema_code=Path("scripts/account-deletion-schema.php").read_text(encoding="utf-8"))
        if payload["apply"]:
            preview=os.environ.get("DELETION_PREVIEW_ID","")
            state=os.environ.get("DELETION_PREVIEW_STATE","")
            if not re.fullmatch(r"[0-9]+",preview) or state not in {"PENDING","READY"} or os.environ.get("DELETION_CONFIRMATION")!="CREATE ACCOUNT DELETION TABLE":
                raise RuntimeError("Explicit reviewed deletion schema approval required")
            payload.update(preview_id=preview,preview_state=state,confirmation="CREATE ACCOUNT DELETION TABLE")
    elif operation in {"backup_rotation_preview","backup_rotation_apply","backup_daily"}:
        baseline=os.environ["BASELINE"]
        target=git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch(r"[0-9a-f]{40}",baseline) or target!=os.environ["GITHUB_SHA"]:
            raise RuntimeError("Exact installed baseline and main checkout required")
        if os.environ.get("APPLY") not in {"true","false"}:
            raise RuntimeError("Explicit backup lifecycle mode required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        payload.update(baseline_commit=baseline,baseline=manifest(tree(baseline)))
        if operation=="backup_rotation_preview" and payload["apply"]:
            raise RuntimeError("Rotation Preview is read-only")
        if operation=="backup_rotation_apply":
            approved=os.environ.get("BACKUP_PLAN_SHA256","")
            if not payload["apply"] or os.environ.get("BACKUP_CONFIRMATION")!="DELETE REVIEWED BACKUPS" or not re.fullmatch(r"[0-9a-f]{64}",approved):
                raise RuntimeError("Exact approved rotation plan and explicit confirmation required")
            payload.update(plan_sha256=approved,confirmation="DELETE REVIEWED BACKUPS")
        if operation=="backup_daily" and payload["apply"]:
            confirmation=os.environ.get("BACKUP_CONFIRMATION")
            if confirmation not in {"CREATE DAILY BACKUP","CREATE DAILY BACKUP AND ROTATE"}:
                raise RuntimeError("Explicit daily backup approval required")
            payload["confirmation"]=confirmation
    elif operation in {"backup_inventory","backup_inventory_diagnostic"}:
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch(r"[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Exact installed backup inventory baseline and main checkout required")
        if os.environ.get("APPLY") == "true":
            raise RuntimeError("Backup inventory is strictly read-only")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        # Inventory checks installed files against baseline on the server.
        # Unpublished changes in main must not prevent read-only diagnostics.
        gym_baseline = "4c100b42fd1ac888777425fcd06fc6d6d1d3892c"
        gym_tree = tree(gym_baseline)
        if not set(GYM_PASS_BACKUP_FILES) <= set(gym_tree):
            raise RuntimeError("Missing one-off rollback source manifest")
        payload.update(baseline_commit=baseline,baseline=manifest(tree(baseline)),
                       gym_pass_baseline=manifest({n:gym_tree[n] for n in GYM_PASS_BACKUP_FILES}))
    elif operation == "retention_cron":
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Exact installed baseline and main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        if tree(baseline) != tree(target):
            raise RuntimeError("Retention scheduling requires unchanged application files")
        payload.update(baseline_commit=baseline,baseline=manifest(tree(baseline)))
    elif operation == "auth_schema":
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Exact baseline and main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        # The schema-only operation may run even while unreleased code is in Git.
        # Always verify the actual installed baseline; never upload application files.
        payload.update(baseline_commit=baseline,baseline=manifest(tree(baseline)),
                       auth_schema_code=Path("scripts/auth-schema-migration.php").read_text(encoding="utf-8"))
    elif operation in {"motion_calibration_release","motion_wrist_release"}:
        wrist=operation=="motion_wrist_release"
        baseline=os.environ["BASELINE"]
        target=git("rev-parse","HEAD").decode().strip()
        if baseline!=("9b186b62d9d8e70a27c86a9d86d253d76eb33096" if wrist else "9a92334c35a08c9271c7cd6ea4060384e63aeea7") or target!=os.environ["GITHUB_SHA"] or target!=os.environ.get("MOTION_REVIEWED_SHA") or os.environ.get("APPLY") not in {"true","false"}:
            raise RuntimeError("Exact motion release baseline, target and mode required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        old,new=manifest(tree(baseline)),manifest(tree(target))
        expected={"www/mysportdairy.ru/"+n for n in ("app.js","index.html","motion-calibration.js","motion-gym-pass.js","sw.js")}
        if wrist: expected.add("www/mysportdairy.ru/motion-gym-pass-engine.js")
        if set(old)!=set(new) or {n for n in new if old[n]!=new[n]}!=expected or new!=manifest(tree("152f7ef30a73d6d93da39b1e4ddefe236ed6133b" if wrist else "4ce1194c88226b7d0926a0c6038b78190307e749")):
            raise RuntimeError("Unexpected motion release package")
        if payload["apply"]:
            if os.environ.get("MOTION_CONFIRMATION")!=("PUBLISH MOTION WRIST" if wrist else "PUBLISH MOTION CALIBRATION") or not re.fullmatch(r"[0-9]+",os.environ.get("MOTION_PREVIEW_ID","")):
                raise RuntimeError("Confirmed preview required")
            payload.update(confirmation=os.environ["MOTION_CONFIRMATION"],preview_id=os.environ["MOTION_PREVIEW_ID"])
        entries=tree(target)
        payload.update(baseline_commit=baseline,target_commit=target,baseline=old,target=new,blobs={n:base64.b64encode(content(entries[n])).decode("ascii") for n in expected})
    elif operation == "floor_map_release":
        from floor_map_release_plan import build_plan
        baseline=os.environ["BASELINE"]
        target=git("rev-parse","HEAD").decode().strip()
        mode=os.environ.get("APPLY")
        if mode not in {"true","false"} or target!=os.environ["GITHUB_SHA"] or target!=os.environ.get("FLOOR_MAP_REVIEWED_SHA"):
            raise RuntimeError("Floor map release requires explicit mode, exact reviewed main")
        if mode=="true":
            preview_id=os.environ.get("FLOOR_MAP_PREVIEW_ID","")
            confirmation=os.environ.get("FLOOR_MAP_CONFIRMATION","")
            if not re.fullmatch(r"[0-9]+",preview_id) or confirmation!="APPLY FLOOR MAP":
                raise RuntimeError("Floor map release requires explicit confirmation and matching app Preview")
            preview_state=os.environ.get("FLOOR_MAP_PREVIEW_STATE","")
            if preview_state not in {"pending","ready"}:raise RuntimeError("Invalid Preview state")
            payload.update(preview_id=preview_id,confirmation=confirmation,preview_state=preview_state)
        package=build_plan(Path("."),baseline,target)
        package_paths={f["path"] for f in package["files"]}
        old={n:h for n,h in manifest(tree(baseline)).items() if n in package_paths}
        new={n:h for n,h in manifest(tree(target)).items() if n in package_paths}
        entries=tree(target)
        files={f["path"]:base64.b64encode(content(entries[f["path"]])).decode("ascii") for f in package["files"]}
        payload.update(baseline_commit=baseline,target_commit=target,baseline=old,target=new,blobs=files)
        if len(json.dumps(payload).encode("utf-8"))>3*1024*1024:
            raise RuntimeError("Floor map package exceeds bounded direct preview size")
    elif operation == "recovery_release":
        from recovery_release_plan import build_plan
        baseline=os.environ["BASELINE"]
        target=git("rev-parse","HEAD").decode().strip()
        mode=os.environ.get("APPLY")
        schema_apply_id=os.environ.get("RECOVERY_SCHEMA_APPLY_ID","")
        if mode not in {"true","false"} or target!=os.environ["GITHUB_SHA"] or target!=os.environ.get("RECOVERY_REVIEWED_SHA") or not re.fullmatch(r"[0-9]+",schema_apply_id):
            raise RuntimeError("Recovery release requires explicit mode, exact reviewed main and verified schema Apply")
        if mode=="true":
            preview_id=os.environ.get("RECOVERY_APP_PREVIEW_ID","")
            confirmation=os.environ.get("RECOVERY_APP_CONFIRMATION","")
            if not re.fullmatch(r"[0-9]+",preview_id) or confirmation!="APPLY RECOVERY APP":
                raise RuntimeError("Recovery release requires explicit confirmation and matching app Preview")
            payload.update(preview_id=preview_id,confirmation=confirmation)
        package=build_plan(Path("."),baseline,target)
        old,new=manifest(tree(baseline)),manifest(tree(target))
        entries=tree(target)
        files={f["path"]:base64.b64encode(content(entries[f["path"]])).decode("ascii") for f in package["files"]}
        payload.update(baseline_commit=baseline,target_commit=target,baseline=old,target=new,blobs=files,schema_apply_id=schema_apply_id)
        if len(json.dumps(payload).encode("utf-8"))>3*1024*1024:
            raise RuntimeError("Recovery package exceeds bounded direct preview size")
    elif operation == "club_promo_release":
        from club_promo_release_plan import build_plan
        baseline=os.environ["BASELINE"]
        target=git("rev-parse","HEAD").decode().strip()
        mode=os.environ.get("APPLY")
        schema_apply_id=os.environ.get("CLUB_PROMO_SCHEMA_APPLY_ID","")
        if mode not in {"true","false"} or target!=os.environ["GITHUB_SHA"] or target!=os.environ.get("CLUB_PROMO_REVIEWED_SHA") or not re.fullmatch(r"[0-9]+",schema_apply_id):
            raise RuntimeError("Club promotion release requires explicit mode, exact reviewed main and verified schema Apply")
        if mode=="true":
            preview_id=os.environ.get("CLUB_PROMO_APP_PREVIEW_ID","")
            confirmation=os.environ.get("CLUB_PROMO_APP_CONFIRMATION","")
            if not re.fullmatch(r"[0-9]+",preview_id) or confirmation!="APPLY CLUB PROMO APP":
                raise RuntimeError("Club promotion release requires explicit confirmation and matching app Preview")
            payload.update(preview_id=preview_id,confirmation=confirmation)
        package=build_plan(Path("."),baseline,target)
        old,new=manifest(tree(baseline)),manifest(tree(target))
        entries=tree(target)
        files={f["path"]:base64.b64encode(content(entries[f["path"]])).decode("ascii") for f in package["files"]}
        payload.update(baseline_commit=baseline,target_commit=target,baseline=old,target=new,blobs=files,schema_apply_id=schema_apply_id)
        if len(json.dumps(payload).encode("utf-8"))>3*1024*1024:
            raise RuntimeError("Club promotion package exceeds bounded direct preview size")
    elif operation in {"recovery_schema_preview","recovery_schema_apply"}:
        from recovery_release_plan import build_plan
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        applying=operation=="recovery_schema_apply"
        if os.environ.get("APPLY") != ("true" if applying else "false") or target != os.environ["GITHUB_SHA"] or target != os.environ.get("RECOVERY_REVIEWED_SHA"):
            raise RuntimeError("Recovery requires explicit read-only or Apply mode and exact reviewed main SHA")
        if applying:
            confirmation=os.environ.get("RECOVERY_CONFIRMATION","")
            preview_id=os.environ.get("RECOVERY_PREVIEW_ID","")
            preview_state=os.environ.get("RECOVERY_PREVIEW_STATE","")
            if confirmation!="APPLY RECOVERY SCHEMA" or not re.fullmatch(r"[0-9]+",preview_id) or preview_state not in {"pending","ready"}:
                raise RuntimeError("Recovery Apply requires verified Preview metadata and explicit confirmation")
        package = build_plan(Path("."),baseline,target)
        old = manifest(tree(baseline))
        new = dict(old)
        new.update({f["path"]:f["sha256"] for f in package["files"]})
        # Verify the source is the reviewed Git blob, never an uncommitted local file.
        source = content(tree(target)["lift-diary-private/recovery-schema.php"]).decode("utf-8")
        payload.update(baseline_commit=baseline,target_commit=target,baseline=old,target=new,schema_code=source)
        if applying:
            sql=content(tree(target)["lift-diary-private/recovery-journal.sql"]).decode("utf-8")
            payload.update(schema_sql=sql,preview_id=preview_id,preview_state=preview_state,confirmation=confirmation)
    elif operation in {"club_promo_schema_preview","club_promo_schema_apply"}:
        from club_promo_release_plan import build_plan
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        applying=operation=="club_promo_schema_apply"
        if os.environ.get("APPLY") != ("true" if applying else "false") or target != os.environ["GITHUB_SHA"] or target != os.environ.get("CLUB_PROMO_REVIEWED_SHA"):
            raise RuntimeError("Club promotion requires explicit read-only or Apply mode and exact reviewed main SHA")
        if applying:
            confirmation=os.environ.get("CLUB_PROMO_CONFIRMATION","")
            preview_id=os.environ.get("CLUB_PROMO_PREVIEW_ID","")
            preview_state=os.environ.get("CLUB_PROMO_PREVIEW_STATE","")
            if confirmation!="APPLY CLUB PROMO SCHEMA" or not re.fullmatch(r"[0-9]+",preview_id) or preview_state not in {"pending","ready"}:
                raise RuntimeError("Club promotion Apply requires verified Preview metadata and explicit confirmation")
        package = build_plan(Path("."),baseline,target)
        old = manifest(tree(baseline))
        new = dict(old)
        new.update({f["path"]:f["sha256"] for f in package["files"]})
        # Verify the source is the reviewed Git blob, never an uncommitted local file.
        source = content(tree(target)["lift-diary-private/gym-promo-schema.php"]).decode("utf-8")
        payload.update(baseline_commit=baseline,target_commit=target,baseline=old,target=new,schema_code=source)
        if applying:
            sql=content(tree(target)["lift-diary-private/gym-promo.sql"]).decode("utf-8")
            payload.update(schema_sql=sql,preview_id=preview_id,preview_state=preview_state,confirmation=confirmation)
    elif operation == "account_role_preview":
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if os.environ.get("APPLY") != "false" or not re.fullmatch(r"[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Account role preview requires explicit read-only mode and exact main baseline")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        payload.update(baseline_commit=baseline,baseline=manifest(tree(baseline)),
                       role_preview_code=Path("scripts/club_admin_role_preview.php").read_text(encoding="utf-8"))
    elif operation == "equipment_requirements_release":
        payload=equipment_requirements_release_payload(os.environ["BASELINE"],git("rev-parse","HEAD").decode().strip(),
            os.environ["GITHUB_SHA"],os.environ.get("APPLY"),os.environ.get("CONFIRMATION",""),
            os.environ.get("PREVIEW_RUN_ID",""),os.environ.get("REVIEWED_SHA",""))
    elif operation == "equipment_compatibility_files_preview":
        payload = missing_compatibility_preview_payload(os.environ["BASELINE"],git("rev-parse","HEAD").decode().strip(),
                                                        os.environ["GITHUB_SHA"],os.environ.get("APPLY"))
    elif operation == "equipment_compatibility_files_apply":
        payload=missing_compatibility_apply_payload(os.environ["BASELINE"],git("rev-parse","HEAD").decode().strip(),
            os.environ["GITHUB_SHA"],os.environ.get("APPLY"),os.environ.get("CONFIRMATION",""),
            os.environ.get("PREVIEW_RUN_ID",""),os.environ.get("REVIEWED_SHA",""))
    elif operation == "equipment_compatibility_schema_preview" and os.environ["BASELINE"] == MISSING_COMPATIBILITY_REFERENCE:
        payload=restored_compatibility_schema_payload(os.environ["BASELINE"],git("rev-parse","HEAD").decode().strip(),
                                                      os.environ["GITHUB_SHA"],os.environ.get("APPLY"))
    elif operation in {"equipment_compatibility_schema_preview","equipment_compatibility_schema_apply"}:
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        reviewed_baseline = "2163ab94021f91d8793b9ebba63b76933e0ccb6b"
        reviewed_blobs = {
            "lift-diary-private/account-purge-fk-contract.json": "10c1c3ea429a6c17d2416dc0810eee7b7914bb1f",
            "lift-diary-private/account-purge.php": "702a903c5f20effc592b22caf9e91712b68790be",
            "lift-diary-private/equipment-compatibility.php": "0b219573306a70201522448793361d78ef2ff4d8",
            "lift-diary-private/equipment-compatibility.sql": "2b82cb5d05f8120ea3474d0f6d41dec13b132421",
            "lift-diary-private/migrate-equipment-compatibility.php": "6fcce3aea731baf10b756b8b9e1b1265a70e53a2",
        }
        applying=operation=="equipment_compatibility_schema_apply"
        if os.environ.get("APPLY") != ("true" if applying else "false") or baseline != reviewed_baseline or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Equipment compatibility schema requires exact reviewed baseline, main SHA and operation mode")
        if applying:
            preview_id=os.environ.get("PREVIEW_RUN_ID","")
            preview_state=os.environ.get("PREVIEW_STATE","")
            confirmation=os.environ.get("CONFIRMATION","")
            if preview_id!="52090375510" or preview_state!="PENDING" or confirmation!="APPLY EQUIPMENT COMPATIBILITY SCHEMA":
                raise RuntimeError("Equipment compatibility Apply requires the exact successful PENDING Preview and explicit confirmation")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        old_tree,new_tree=tree(baseline),tree(target)
        old,new=manifest(old_tree),manifest(new_tree)
        changed_paths=sorted(name for name in set(old)|set(new) if old.get(name)!=new.get(name))
        if changed_paths != sorted(reviewed_blobs) or any(new_tree.get(name)!=oid for name,oid in reviewed_blobs.items()):
            raise RuntimeError("Equipment compatibility schema source tree differs from reviewed blobs")
        payload.update(baseline_commit=baseline,target_commit=target,baseline=old,target=new,
                       equipment_compatibility_files={name:Path("lift-diary-private",name).read_text(encoding="utf-8")
                           for name in ["migrate-equipment-compatibility.php","storage.php","validation.php","gym.php","equipment-compatibility.php","equipment-compatibility.sql"]})
        if applying:
            payload.update(preview_id=preview_id,preview_state=preview_state,confirmation=confirmation)
    elif operation == "gym_club_access_schema":
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Exact installed baseline and current main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        payload.update(baseline_commit=baseline,baseline=manifest(tree(baseline)),
                       club_access_files={name:Path("lift-diary-private",name).read_text(encoding="utf-8")
                                          for name in ("migrate-gym-club-access.php","storage.php","validation.php","gym.php","gym-club-access.php","gym-club-access.sql")})
    elif operation == "gym_inventory":
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Exact baseline and main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        if tree(baseline) != tree(target):
            raise RuntimeError("Gym link update must not change installed files")
        payload.update(baseline=manifest(tree(baseline)),
                       code=Path("scripts/gym-inventory-import.php").read_text(),
                       plan=Path("scripts/gym-inventory-005-028.json").read_text())
    elif operation == "gym_links":
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Exact baseline and main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        if tree(baseline) != tree(target):
            raise RuntimeError("Gym link update must not change installed files")
        payload.update(baseline=manifest(tree(baseline)),
                       link_plan=json.loads(Path("scripts/gym-link-plan.json").read_text(encoding="utf-8")),
                       link_code=Path("scripts/gym-link-update.php").read_text(encoding="utf-8"),
                       exercises=json.loads(Path("scripts/gym-new-exercises.json").read_text(encoding="utf-8")))
    elif operation == "rollback":
        payload["backup_id"] = os.environ["BACKUP_ID"]
    elif operation == "verify_restore":
        payload["backup_id"] = os.environ["BACKUP_ID"]
        baseline = os.environ["BASELINE"]
        if not re.fullmatch("[0-9a-f]{40}",baseline):
            raise RuntimeError("Full backup baseline SHA required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,os.environ["GITHUB_SHA"]],check=True)
        payload["baseline"] = manifest(tree(baseline))
    elif operation == "schema_audit":
        payload["contract"] = json.loads(Path("scripts/schema-contract.json").read_text(encoding="utf-8"))
    elif operation == "schema_inventory":
        if payload["apply"]:
            raise RuntimeError("Production schema inventory is read-only")
    elif operation == "staging_inventory":
        baseline=os.environ["BASELINE"]
        target=git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch(r"[0-9a-f]{40}",baseline) or target!=os.environ["GITHUB_SHA"] or os.environ.get("APPLY")!="false":
            raise RuntimeError("Staging inventory requires exact installed baseline and read-only mode")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        payload.update(baseline_commit=baseline,baseline=manifest(tree(baseline)))
    host,port,user = (os.environ[n] for n in ("SSH_HOST","SSH_PORT","SSH_USER"))
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]*",host) or not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_-]*",user) or not port.isdecimal() or not 1<=int(port)<=65535:
        raise RuntimeError("Invalid connection settings")
    os.umask(0o077)
    with tempfile.TemporaryDirectory() as tmp:
        key,known = Path(tmp)/"key",Path(tmp)/"known_hosts"
        for name,p in (("SSH_PRIVATE_KEY",key),("SSH_KNOWN_HOSTS",known)):
            val = os.environ.pop(name)
            if not val.strip():
                raise RuntimeError("Missing connection secret")
            p.write_text(val.replace("\r","").strip()+"\n",encoding="utf-8")
            p.chmod(0o600)
        # Stream the reviewed script and payload through the authenticated channel.
        code = Path("scripts/reg_remote.py").read_text(encoding="utf-8")
        args=["ssh","-T","-F","/dev/null","-i",str(key),"-p",port,
              "-o","BatchMode=yes","-o","IdentitiesOnly=yes","-o","StrictHostKeyChecking=yes",
              "-o","UserKnownHostsFile="+str(known),"-o","GlobalKnownHostsFile=/dev/null",
              "-o","HostKeyAlgorithms=ssh-ed25519","-o","PasswordAuthentication=no",
              "-o","KbdInteractiveAuthentication=no","-o","ForwardAgent=no","-o","ClearAllForwardings=yes",
              "-o","ConnectTimeout=15","-o","ConnectionAttempts=1","-o","ServerAliveInterval=20","-o","ServerAliveCountMax=3",
              user+"@"+host,remote_command()]
        print("SSH_REMOTE_OPERATION_START", flush=True)
        if stream_entries is None:
            result = subprocess.run(args,input=remote_input(code,payload))
        else:
            # Independent, resumable pieces; staging is private and persists between runs.
            resumable_release(args,code,payload,stream_entries,Path(tmp))
            print("SSH_REMOTE_OPERATION_OK",flush=True)
            return
        if result.returncode:
            print("SSH_REMOTE_OPERATION_FAILED: exit " + str(result.returncode),file=sys.stderr,flush=True)
            sys.exit(1)
        print("SSH_REMOTE_OPERATION_OK", flush=True)
if __name__=="__main__":
    main()


