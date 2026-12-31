"""REG.RU operations. Runs only on the server; never exports backup data."""
import base64
import datetime
import fcntl
import gzip
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import shlex
import stat
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import urllib.error
import uuid

ROOTS = ("www/mysportdairy.ru", "lift-diary-private")
ID = re.compile(r"[0-9]{8}T[0-9]{6}Z-[0-9a-f]{12}")
SHA = re.compile(r"[0-9a-f]{64}")
COMMIT = re.compile(r"[0-9a-f]{40}")
GYM_INSTALL_FILES = {"gym.sql","migrate-gym.php","gym.php","gym-seed.json"} | {"gym-seed-media/boomerang-%03d-%d.webp"%(i,j) for i in range(1,5) for j in (1,2)}
BODY_V6_SQL = {"lift-diary-private/body-photos.sql","lift-diary-private/body-photos-back-migration.sql"}
GYM_PASS_BACKUP_FILES = tuple(ROOTS[0]+"/"+n for n in ("gym.js","app.js","index.html","sw.js"))
GYM_MIGRATION_FILES = {ROOTS[1]+"/"+n for n in ("gym.sql","migrate-gym.php")}
QR_SCHEMA_FILES = {ROOTS[1]+"/"+n for n in ("gym-instances.sql","gym-qr.sql","gym-qr-analytics.sql","migrate-gym-instances.php","migrate-gym-qr.php","migrate-gym-qr-analytics.php","migrate-gym-qr-release.php")}
CLUB_SCHEMA_FILES = {ROOTS[1]+"/"+n for n in ("gym-club-access.sql","migrate-gym-club-access.php")}
EQUIPMENT_COMPATIBILITY_REVIEWED_BASELINE = "2163ab94021f91d8793b9ebba63b76933e0ccb6b"
EQUIPMENT_COMPATIBILITY_REVIEWED_CHANGED = {
    "lift-diary-private/account-purge-fk-contract.json",
    "lift-diary-private/account-purge.php",
    "lift-diary-private/equipment-compatibility.php",
    "lift-diary-private/equipment-compatibility.sql",
    "lift-diary-private/migrate-equipment-compatibility.php",
}
EQUIPMENT_COMPATIBILITY_NEW = {
    "lift-diary-private/equipment-compatibility.php",
    "lift-diary-private/equipment-compatibility.sql",
    "lift-diary-private/migrate-equipment-compatibility.php",
}
EQUIPMENT_COMPATIBILITY_BUNDLE = {
    "migrate-equipment-compatibility.php", "storage.php", "validation.php",
    "gym.php", "equipment-compatibility.php", "equipment-compatibility.sql",
}
CLUB_UPDATE_FILES = {ROOTS[1]+"/"+n for n in ("api.php","gym-club-access.php")} | {ROOTS[0]+"/"+n for n in ("app.js","club-admin.js","club-join.js","index.html","rest-timer.js","rest-ui.js","style.css","sw.js")}
CLUB_UPDATE_BASE = "215fecf4254d00bcc4f08a8f8b5944d58dd4d8a6"
ACCOUNT_ROLE_RELEASE_BASE = "528fca217fb4a24a8b9e6b381a0b6b5aa8160027"
ACCOUNT_ROLE_RELEASE_FILES = {"lift-diary-private/account-admin.php","lift-diary-private/api.php","lift-diary-private/gym-club-access.php","lift-diary-private/gym.php","lift-diary-private/migrate-account-types.php","lift-diary-private/schema.sql","lift-diary-private/storage.php","www/mysportdairy.ru/app.js","www/mysportdairy.ru/club-admin.js","www/mysportdairy.ru/index.html","www/mysportdairy.ru/sw.js"}
ACCOUNT_ROLE_MIGRATION_FILES = {"lift-diary-private/migrate-account-types.php","lift-diary-private/schema.sql"}
CLUB_ADMIN_AUDIT_BASE = "65bb8876c9b10237b59cdd93c3c4d5e33a8d1dc9"
CLUB_ADMIN_AUDIT_NEW = {ROOTS[1]+"/"+n for n in ("club-admin-audit.php","club-admin-audit.sql","migrate-club-admin-audit.php")}
CLUB_ADMIN_AUDIT_FILES = CLUB_ADMIN_AUDIT_NEW | {ROOTS[1]+"/"+n for n in ("account-admin.php","api.php","gym-club-access.php")} | {ROOTS[0]+"/"+n for n in ("app.js","club-admin.js","index.html","sw.js")}
QR_CATEGORY_UPGRADE_BASE = "62606530ef72c7c5c844292fa29538700ac58b24"
QR_CATEGORY_UPGRADE_FILES = {ROOTS[1]+"/"+n for n in ("account-purge-fk-contract.json","equipment-requirements-matcher.php","gym-qr.php","gym-qr.sql","gym.php","migrate-gym-qr-release.php")} | {ROOTS[0]+"/"+n for n in ("generator-wizard.js","gym-qr.js","gym.js","gym-anatomy.js","sw.js")}
QR_RELEASE_BUNDLE = {"gym.php","gym-instances.php","gym-qr.php","gym-qr-analytics.php","gym-instances.sql","gym-qr.sql","gym-qr-analytics.sql","migrate-gym-qr-release.php"}

# Exact, first-install Recovery preview; not accepted by deploy or staging.
RECOVERY_PREVIEW_FILES = set([
    "lift-diary-private/api.php",
    "lift-diary-private/migrate-recovery-journal.php",
    "lift-diary-private/personal-backup.php",
    "lift-diary-private/privacy-export.php",
    "lift-diary-private/recovery-journal.php",
    "lift-diary-private/recovery-journal.sql",
    "lift-diary-private/recovery-schema.php",
    "www/mysportdairy.ru/.htaccess",
    "www/mysportdairy.ru/account.js",
    "www/mysportdairy.ru/app.js",
    "www/mysportdairy.ru/coach.js",
    "www/mysportdairy.ru/index.html",
    "www/mysportdairy.ru/navigation-ui.js",
    "www/mysportdairy.ru/personal-backup.js",
    "www/mysportdairy.ru/recovery-journal-api.mjs",
    "www/mysportdairy.ru/recovery-journal-form.mjs",
    "www/mysportdairy.ru/recovery-journal.mjs",
    "www/mysportdairy.ru/recovery-load.mjs",
    "www/mysportdairy.ru/recovery-map.mjs",
    "www/mysportdairy.ru/recovery-model.mjs",
    "www/mysportdairy.ru/recovery-recommendations.mjs",
    "www/mysportdairy.ru/recovery-state.mjs",
    "www/mysportdairy.ru/recovery-ui.mjs",
    "www/mysportdairy.ru/recovery.css",
    "www/mysportdairy.ru/sw.js"
])
RECOVERY_PREVIEW_NEW = set([
    "lift-diary-private/migrate-recovery-journal.php",
    "lift-diary-private/recovery-journal.php",
    "lift-diary-private/recovery-journal.sql",
    "lift-diary-private/recovery-schema.php",
    "www/mysportdairy.ru/recovery-journal-api.mjs",
    "www/mysportdairy.ru/recovery-journal-form.mjs",
    "www/mysportdairy.ru/recovery-journal.mjs",
    "www/mysportdairy.ru/recovery-load.mjs",
    "www/mysportdairy.ru/recovery-map.mjs",
    "www/mysportdairy.ru/recovery-model.mjs",
    "www/mysportdairy.ru/recovery-recommendations.mjs",
    "www/mysportdairy.ru/recovery-state.mjs",
    "www/mysportdairy.ru/recovery-ui.mjs",
    "www/mysportdairy.ru/recovery.css"
])

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def allowed(name):
    p = PurePosixPath(name)
    require(str(p) == name and not p.is_absolute() and ".." not in p.parts
            and any(name.startswith(r + "/") for r in ROOTS), "Invalid release path")
    require(all(re.fullmatch(r"[a-zA-Z0-9_.-]+", x) for x in p.parts), "Unsupported filename")
    deny = {"config.php", "config.local.php", "secrets.php", "push-keys.php",
            "admin-first-login.txt", ".push-cron.lock", ".maintenance-cron.lock", "logs", "sessions", "uploads",
            "user-data", "storage", "cache", "backup", "backups", ".ssh"}
    require(not any(x.lower() in deny or x.lower().startswith(".env") for x in p.parts),
            "Runtime or credential path forbidden")
    require(p.suffix.lower() not in {".pem", ".key", ".p12", ".pfx", ".log", ".sqlite", ".sqlite3", ".db", ".dump", ".bak", ".zip", ".tar", ".gz"}, "Forbidden extension")
    return p

def safe_path(root, name):
    parts = allowed(name).parts
    p = root
    for part in parts:
        p = p / part
        require(not p.is_symlink(), "Symlink in deployment path: " + name)
    require(not p.exists() or p.is_file(), "Not a regular deployment file: " + name)
    return p

def private_root(home):
    p = home / ".lift-release-backups"
    require(not p.is_symlink(), "Unsafe backup directory")
    p.mkdir(mode=0o700, exist_ok=True)
    require(p.is_dir() and p.stat().st_uid == os.getuid() and stat.S_IMODE(p.stat().st_mode) == 0o700, "Backup directory must be owned by user and mode 700")
    return p

def atomic_write(path, data, mode=0o600):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".lift-tmp-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as f:
            os.fchmod(f.fileno(), mode)
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

def atomic_copy(path, source, mode=0o600):
    if not isinstance(source,Path):
        atomic_write(path,source,mode)
        return
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,tmp=tempfile.mkstemp(prefix=".lift-tmp-",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as out,source.open("rb") as src:
            os.fchmod(out.fileno(),mode)
            shutil.copyfileobj(src,out,1024*1024)
            out.flush()
            os.fsync(out.fileno())
        os.replace(tmp,path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

def write_json(path, obj):
    atomic_write(path, (json.dumps(obj, sort_keys=True) + "\n").encode())

def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))

def db_dump(home, out):
    config = home / ROOTS[1] / "config.php"
    require(config.is_file() and not config.is_symlink(), "Server config.php unavailable")
    code = '$c=require $argv[1]; echo json_encode(array_intersect_key($c,array_flip(["db_host","db_port","db_name","db_user","db_password"])), JSON_THROW_ON_ERROR);'
    try:
        r = subprocess.run(["php", "-d", "display_errors=0", "-r", code, str(config)], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=30)
        cfg = json.loads(r.stdout)
        def quote(value):
            v = str(value)
            require(not any(ord(c) < 32 or ord(c) == 127 for c in v), "Unsupported DB option character")
            return '"' + v.replace("\\", "\\\\").replace('"', '\\"') + '"'
        database = cfg["db_name"]
        require(isinstance(database, str) and re.fullmatch(r"[a-zA-Z0-9_$-]+", database) and not database.startswith("-"), "Unsupported DB name")
        opts = {"host": cfg["db_host"], "port": cfg.get("db_port", 3306), "user": cfg["db_user"], "password": cfg["db_password"], "default-character-set": "utf8mb4"}
        with tempfile.TemporaryDirectory(prefix=".db-", dir=out.parent) as temp:
            cnf = Path(temp) / "client.cnf"
            atomic_write(cnf, ("[client]\n" + "\n".join(k + "=" + quote(v) for k,v in opts.items()) + "\n").encode())
            arg = "--defaults-file=" + str(cnf)
            sql = "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND (ENGINE IS NULL OR ENGINE<>'InnoDB')"
            check = subprocess.run(["mysql", arg, "--batch", "--skip-column-names", "--database="+database, "--execute="+sql], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=30)
            require(check.stdout.strip() == b"0", "Non-InnoDB tables: maintenance backup required")
            with out.open("xb") as f:
                subprocess.run(["mysqldump", arg, "--single-transaction", "--quick", "--skip-lock-tables", "--no-tablespaces", "--hex-blob", "--triggers", "--routines", "--events", "--databases", database], stdout=f, stderr=subprocess.DEVNULL, check=True, timeout=600)
        require(out.stat().st_size > 100, "Database dump empty")
    except Exception:
        raise RuntimeError("Database backup failed (credentials and database details suppressed); no deployment performed") from None

# Shared backup scopes. Unknown/mixed operations always fall back to full.
BACKUP_RESERVE = 64 * 1024 * 1024
STATIC_SUFFIXES = {".js",".mjs",".css",".html",".json",".webmanifest",".webp",".png",
                   ".jpg",".jpeg",".svg",".glb",".bin",".txt",".woff2"}

def release_backup_kind(operation, names):
    if operation in {"deploy","motion_calibration_release","motion_wrist_release"} and names and all(
            n.startswith(ROOTS[0]+"/") and PurePosixPath(n).suffix.lower() in STATIC_SUFFIXES
            for n in names):
        return "files"
    return "full"

def backup_capacity(store, needed):
    fs=os.statvfs(store)
    policy=store/"backup-policy.json"
    if os.path.lexists(policy):
        st=os.lstat(policy)
        require(stat.S_ISREG(st.st_mode) and st.st_uid==os.getuid() and st.st_nlink==1 and
                stat.S_IMODE(st.st_mode)==0o600 and st.st_size<=4096,"Unsafe backup capacity policy")
        obj=read_json(policy)
        require(isinstance(obj,dict) and set(obj)=={"max_store_bytes"} and type(obj["max_store_bytes"]) is int and
                obj["max_store_bytes"]>0,"Invalid backup capacity policy")
        require(tree_bytes(store)+needed<=obj["max_store_bytes"],"Managed backup store budget exceeded")
    require(fs.f_bavail*fs.f_frsize >= needed+BACKUP_RESERVE and fs.f_favail >= 32,
            "Insufficient filesystem capacity for verified backup (provider quota may be lower)")

def tree_bytes(root):
    total=0
    for base,dirs,files in os.walk(root,followlinks=False):
        for name in files:
            st=os.lstat(Path(base)/name)
            if stat.S_ISREG(st.st_mode):total+=st.st_size
    return total

def backup(home, store, kind="full", paths=(), purpose="operation"):
    require(kind in {"full","files","database"} and purpose in {"operation","daily"} and
            (purpose!="daily" or kind=="full"),"Invalid backup scope")
    # Conservative uncompressed file estimate and largest existing SQL dump.
    sql_estimate=max([BACKUP_RESERVE]+[
        p.stat().st_size for p in store.glob("*/database.sql")
        if not p.is_symlink() and p.is_file() and not p.parent.is_symlink() and ID.fullmatch(p.parent.name)])
    needed=(sum(tree_bytes(home/r) for r in ROOTS)+sql_estimate if kind=="full" else
            sql_estimate if kind=="database" else
            sum(safe_path(home,n).stat().st_size for n in paths if safe_path(home,n).exists()))
    backup_capacity(store,needed)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:12]
    dest = store / stamp
    dest.mkdir(mode=0o700)
    try:
        sums={}
        if kind=="full":
            with tarfile.open(dest / "files.tar.gz", "w:gz", dereference=False) as t:
                for name in ROOTS:
                    t.add(home / name, arcname=name)
            (dest/"files.tar.gz").chmod(0o600)
            with tarfile.open(dest / "files.tar.gz", "r:gz") as t:
                names = set(t.getnames())
                require(all(r in names for r in ROOTS), "Incomplete files archive")
            with gzip.open(dest / "files.tar.gz", "rb") as f:
                while f.read(1024 * 1024):
                    pass
            sums["files.tar.gz"]=digest(dest/"files.tar.gz")
        if kind in {"full","database"}:
            db_dump(home, dest / "database.sql")
            (dest/"database.sql").chmod(0o600)
            sums["database.sql"]=digest(dest/"database.sql")
        if kind=="files":
            (dest/"previous").mkdir(mode=0o700)
            for name in sorted(paths):
                source=safe_path(home,name)
                if source.exists():
                    saved=safe_path(dest/"previous",name)
                    atomic_copy(saved,source)
                    sums["previous/"+name]=digest(saved)
        write_json(dest/"backup-meta.json",{"version":1,"kind":kind,"purpose":purpose})
        write_json(dest/"checksums.json",sums)
        verify_backup(dest)
        print("BACKUP_KIND="+kind,flush=True)
        print("BACKUP_ID=" + stamp, flush=True)
        return dest
    except Exception as exc:
        shutil.rmtree(dest)
        if isinstance(exc,OSError):
            raise RuntimeError("Backup write failed; errno="+str(exc.errno)+"; no deployment performed") from None
        raise

def backup_metadata(dest):
    path=dest/"backup-meta.json"
    if not os.path.lexists(path):
        return {"version":0,"kind":"full","purpose":"legacy"}
    require(path.is_file() and not path.is_symlink() and path.stat().st_size<=4096,"Unsafe backup metadata")
    meta=read_json(path)
    require(isinstance(meta,dict) and set(meta)=={"version","kind","purpose"} and meta["version"]==1 and
            meta["kind"] in {"full","files","database"} and meta["purpose"] in {"operation","daily"} and
            (meta["purpose"]!="daily" or meta["kind"]=="full"),"Unknown backup metadata")
    return meta

def verify_backup(dest):
    meta=backup_metadata(dest)
    sumsfile=dest/"checksums.json"
    require(sumsfile.is_file() and not sumsfile.is_symlink(),"Unsafe backup checksums")
    sums=read_json(sumsfile)
    require(isinstance(sums,dict),"Invalid backup checksums")
    kind=meta["kind"]
    if kind=="full":
        require(set(sums)=={"files.tar.gz","database.sql"},"Missing backup checksum")
    elif kind=="database":
        require(set(sums)=={"database.sql"},"Missing database checksum")
    else:
        require(all(n.startswith("previous/") for n in sums),"Unexpected rollback checksum")
    for n,h in sums.items():
        path=safe_path(dest/"previous",n[len("previous/"):]) if kind=="files" else dest/n
        require(path.is_file() and not path.is_symlink() and isinstance(h,str) and SHA.fullmatch(h) and
                digest(path)==h,"Backup checksum mismatch")
    return meta


def manifest(obj):
    require(isinstance(obj, dict) and len(obj) > 0, "Empty manifest")
    for p,h in obj.items():
        allowed(p)
        require(isinstance(h,str) and SHA.fullmatch(h), "Invalid checksum")
    return obj

def current(p):
    return digest(p) if p.exists() else None

FLOOR_MAP_FILES = set(["lift-diary-private/account-purge.php","lift-diary-private/account-purge-fk-contract.json","lift-diary-private/gym-floor-map-endpoint.php","lift-diary-private/gym-floor-map-variants.php","lift-diary-private/gym-floor-map-variants.sql","lift-diary-private/migrate-gym-floor-map.php","www/mysportdairy.ru/gym-floor-map-client.mjs","www/mysportdairy.ru/gym-floor-map-editor-session.mjs","www/mysportdairy.ru/gym-floor-map-editor.js","www/mysportdairy.ru/sw.js"])
FLOOR_MAP_NEW = set(["lift-diary-private/gym-floor-map-variants.php","lift-diary-private/gym-floor-map-variants.sql"])

EQUIPMENT_REQUIREMENTS_RELEASE_HASHES = {
    "lift-diary-private/account-purge-fk-contract.json": "b3eab0f52f7dd354ffc5613e6faad31a958418b4c2b353cd9aac528fba7dc9eb",
    "lift-diary-private/account-purge.php": "aab8fe150377e07903d55d6fee817fec9dda97ad285b36a53e784d7ba47cf936",
    "lift-diary-private/equipment-characteristics.php": "b4a7ffef6b922a08575bca36e1efc91b410517b70549322045292e22b0231da3",
    "lift-diary-private/equipment-requirements-matcher.php": "e29e140a668184eae70836a4d3d276278c121016dbf2399d8b2d114c64721ad0",
    "lift-diary-private/equipment-requirements.php": "7ed5707c94861e7d16da3d3ef0904bda77a63e3545f9047de4661730b43046f6",
    "lift-diary-private/equipment-requirements.sql": "26b92dc48d3fc43590118581b683beb931ae6ed94557dfe5ec3e84636b75cf7c",
    "lift-diary-private/gym.php": "d76615684d8a52ef65159e5c365e80c80febb8b8f8e5984fcf01a28b03c6f8f8",
    "lift-diary-private/migrate-equipment-requirements.php": "d41da14a1d42ebc78f05cdf9bdb06a46816b9bddd1a018f0bb271adae0f4c3fd"
}
EQUIPMENT_REQUIREMENTS_RELEASE_BASE = "ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7"
EQUIPMENT_REQUIREMENTS_RELEASE_NEW = {ROOTS[1]+"/"+name for name in (
    "equipment-characteristics.php","equipment-requirements-matcher.php","equipment-requirements.php",
    "equipment-requirements.sql","migrate-equipment-requirements.php")}

def plan(home, payload):
    old, new = manifest(payload["baseline"]), manifest(payload["target"])
    require(COMMIT.fullmatch(payload["baseline_commit"]) and COMMIT.fullmatch(payload["target_commit"]), "Invalid commit")
    require(old.keys() <= new.keys(), "Deletion requires manual release")
    changed = sorted(p for p in new if old.get(p) != new[p])
    gym = payload.get("operation") == "gym_release"
    if gym:
        require(all(ROOTS[1]+"/"+n in changed and ROOTS[1]+"/"+n not in old for n in GYM_INSTALL_FILES), "Gym first installation requires exact new migration and seed files")
    qr = payload.get("operation") == "gym_qr_release"
    qr_upgrade = qr and payload.get("qr_presence_upgrade") is True
    presence_files = {ROOTS[1]+"/"+n for n in ("gym-instances.php","gym-instances.sql","gym-presence-audit.sql","gym-qr.php","migrate-gym-instances.php","migrate-gym-qr-release.php")} | {ROOTS[0]+"/"+n for n in ("app.js","gym-instances.js","gym-qr-center.js","gym-qr.js","gym.css","gym.js","index.html","sw.js")}
    qr_category = qr and payload.get("qr_category_upgrade") is True
    if qr_category:
        require(not qr_upgrade and payload["baseline_commit"] == QR_CATEGORY_UPGRADE_BASE, "Category upgrade requires reviewed baseline")
        require(set(old)==set(new) and set(changed)==QR_CATEGORY_UPGRADE_FILES, "Category upgrade requires exact reviewed files")
        if payload["apply"]:
            require(re.fullmatch(r"[1-9][0-9]{0,19}",payload.get("preview_id","")) and payload.get("confirmation")=="PUBLISH CATEGORY QR", "Category upgrade requires verified Preview and confirmation")
    if qr_upgrade:
        require(payload["baseline_commit"]=="cca984269b189240cd436b8fe4da867d02167eff","Presence upgrade requires reviewed baseline")
        require(set(changed)==presence_files and set(new)-set(old)=={ROOTS[1]+"/gym-presence-audit.sql"},"Presence upgrade requires exact reviewed files")
    if qr and not qr_upgrade and not qr_category:
        require(QR_SCHEMA_FILES <= set(changed) and not (QR_SCHEMA_FILES & set(old)), "QR first release requires exact new migration files")
        require(all(ROOTS[1]+"/"+n in changed for n in QR_RELEASE_BUNDLE), "Incomplete QR migration bundle")
    body_v6 = payload.get("operation") == "body_v6_release"
    if body_v6:
        require(BODY_V6_SQL <= set(changed), "Body V6 release requires both reviewed SQL files")
    club = payload.get("operation") == "gym_club_access_release"
    if club:
        if payload.get("club_access_update") is True:
            require(payload["baseline_commit"] == CLUB_UPDATE_BASE, "Club update requires installed access baseline")
            require(set(old) == set(new) and set(changed) == CLUB_UPDATE_FILES, "Club update requires exact reviewed files and no schema changes")
        else:
            require(CLUB_SCHEMA_FILES <= set(changed) and not (CLUB_SCHEMA_FILES & set(old)), "Club release requires exact new schema files")
    aead=payload.get("operation")=="gym_code_aead_release"
    if aead:
        # Main accumulated the merged QR label/center changes after the last installed
        # baseline. This is the complete reviewed ten-file *additive-free* bundle.
        reviewed={ROOTS[1]+"/gym-club-access.php",ROOTS[1]+"/gym-club-access.sql"} | {ROOTS[0]+"/"+n for n in (
            "app.js","club-admin.js","gym-qr-center.js","gym-qr-labels.js","gym.css","gym.js","index.html","sw.js")}
        require(payload.get("baseline_commit")=="5d115c1d1bfe4ff3f2aae37fd1c0869a1c6e888d","AEAD release requires the confirmed installed baseline")
        require(set(old)==set(new) and set(changed)==reviewed,"AEAD release requires exact reviewed ten-file set")
        require(type(payload.get("apply")) is bool,"Explicit AEAD preview/apply required")
    roles=payload.get("operation")=="account_role_release"
    if roles:
        require(payload.get("baseline_commit")==ACCOUNT_ROLE_RELEASE_BASE and set(changed)==ACCOUNT_ROLE_RELEASE_FILES,
                "Role release requires exact reviewed additive file set")
        require(set(new)-set(old)=={"lift-diary-private/migrate-account-types.php"},
                "Role release cannot install other new files")
        require(type(payload.get("apply")) is bool,"Explicit role preview/apply required")
    audit=payload.get("operation")=="club_admin_audit_release"
    if audit:
        require(payload.get("baseline_commit")==CLUB_ADMIN_AUDIT_BASE and set(changed)==CLUB_ADMIN_AUDIT_FILES,
                "Club admin audit release requires exact reviewed additive file set")
        require(set(new)-set(old)==CLUB_ADMIN_AUDIT_NEW and type(payload.get("apply")) is bool,
                "Club admin audit release cannot install other files")
    if payload.get("operation") in {"motion_calibration_release","motion_wrist_release"}:
        wrist=payload.get("operation")=="motion_wrist_release"
        expected={ROOTS[0]+"/"+n for n in ("app.js","index.html","motion-calibration.js","motion-gym-pass.js","sw.js")}
        if wrist:
            expected.add(ROOTS[0]+"/motion-gym-pass-engine.js")
            require(payload.get("baseline_commit")=="9b186b62d9d8e70a27c86a9d86d253d76eb33096","Exact wrist baseline required")
        require(set(changed)==expected and set(old)==set(new),"Motion release requires exact existing files")
        require(type(payload.get("apply")) is bool,"Explicit motion mode required")
        if payload["apply"]:
            require(payload.get("confirmation")==("PUBLISH MOTION WRIST" if wrist else "PUBLISH MOTION CALIBRATION") and isinstance(payload.get("preview_id"),str) and re.fullmatch(r"[0-9]+",payload["preview_id"]),"Motion preview confirmation required")
    recovery=payload.get("operation")=="recovery_release"
    if recovery:
        require(set(changed)==RECOVERY_PREVIEW_FILES and set(new)-set(old)==RECOVERY_PREVIEW_NEW,"Recovery release requires exact reviewed file set")
        require(type(payload.get("apply")) is bool and isinstance(payload.get("schema_apply_id"),str) and re.fullmatch(r"[0-9]+",payload["schema_apply_id"]),"Recovery release requires verified schema Apply")
        if payload["apply"]:
            require(payload.get("confirmation")=="APPLY RECOVERY APP" and isinstance(payload.get("preview_id"),str) and re.fullmatch(r"[0-9]+",payload["preview_id"]),"Recovery release requires confirmed app Preview")
        else:
            require("preview_id" not in payload and "confirmation" not in payload,"Invalid Recovery preview arguments")
    promo=payload.get("operation")=="club_promo_release"
    if promo:
        require(set(changed)==CLUB_PROMO_PREVIEW_FILES and set(new)-set(old)==CLUB_PROMO_PREVIEW_NEW,"Club promotion release requires exact reviewed file set")
        require(type(payload.get("apply")) is bool and isinstance(payload.get("schema_apply_id"),str) and re.fullmatch(r"[0-9]+",payload["schema_apply_id"]),"Club promotion release requires verified schema Apply")
        if payload["apply"]:
            require(payload.get("confirmation")=="APPLY CLUB PROMO APP" and isinstance(payload.get("preview_id"),str) and re.fullmatch(r"[0-9]+",payload["preview_id"]),"Club promotion release requires confirmed app Preview")
        else:
            require("preview_id" not in payload and "confirmation" not in payload,"Invalid Club promotion preview arguments")
    floor_map=payload.get("operation")=="floor_map_release"
    if floor_map:
        require(set(changed)==FLOOR_MAP_FILES and set(new)-set(old)==FLOOR_MAP_NEW,"Floor map release requires exact reviewed files")
        require(type(payload.get("apply")) is bool,"Explicit floor map mode required")
        if payload["apply"]:
            require(payload.get("confirmation")=="APPLY FLOOR MAP" and isinstance(payload.get("preview_id"),str) and re.fullmatch(r"[0-9]+",payload["preview_id"]) and payload.get("preview_state") in {"pending","ready"},"Confirmed floor map Preview required")
    requirements_release=payload.get("operation")=="equipment_requirements_release"
    if requirements_release:
        require(payload.get("baseline_commit")==EQUIPMENT_REQUIREMENTS_RELEASE_BASE and len(old)==1138 and len(new)==1143
                and set(changed)==set(EQUIPMENT_REQUIREMENTS_RELEASE_HASHES)
                and set(new)-set(old)==EQUIPMENT_REQUIREMENTS_RELEASE_NEW
                and all(new[name]==sha for name,sha in EQUIPMENT_REQUIREMENTS_RELEASE_HASHES.items()),
                "Requirements runtime release requires exact reviewed eight files")
        require(type(payload.get("apply")) is bool,"Requirements runtime release requires explicit mode")
        if payload["apply"]:
            require(payload.get("confirmation")=="PUBLISH REQUIREMENTS RUNTIME"
                    and re.fullmatch(r"[1-9][0-9]{0,19}",payload.get("preview_id",""))
                    and payload.get("reviewed_sha")==payload["target_commit"],
                    "Requirements runtime Apply requires exact reviewed Preview")
        else:
            require(not ({"confirmation","preview_id","reviewed_sha"} & set(payload)), "Unexpected requirements Apply parameters")
    for name in changed:
        p = allowed(name)
        wardrobe_fit=name.startswith(ROOTS[0]+"/avatar/wardrobe/fit/") and p.suffix.lower()==".bin"
        reviewed_root_config=name==ROOTS[0]+"/.htaccess"
        gym_exception=(gym and name in GYM_MIGRATION_FILES or qr and name in QR_SCHEMA_FILES or club and name in CLUB_SCHEMA_FILES) and name not in old
        require((aead and name==ROOTS[1]+"/gym-club-access.sql") or (roles and name in ACCOUNT_ROLE_MIGRATION_FILES) or (audit and name in CLUB_ADMIN_AUDIT_NEW) or (qr_upgrade and name in presence_files) or (qr_category and name in QR_CATEGORY_UPGRADE_FILES) or gym_exception or (body_v6 and name in BODY_V6_SQL) or (recovery and name in RECOVERY_PREVIEW_NEW) or (promo and name in CLUB_PROMO_PREVIEW_FILES) or (floor_map and name in FLOOR_MAP_NEW) or (requirements_release and name in EQUIPMENT_REQUIREMENTS_RELEASE_NEW) or reviewed_root_config or wardrobe_fit or p.suffix.lower() in {".php",".js",".css",".html",".json",".webmanifest",".webp",".png",".jpg",".jpeg",".svg",".glb",".mjs",".txt",".woff2"}, "Manual review required for " + name)
        require((roles and name in ACCOUNT_ROLE_MIGRATION_FILES) or (audit and name in CLUB_ADMIN_AUDIT_NEW) or (qr_upgrade and name in presence_files) or (qr_category and name in QR_CATEGORY_UPGRADE_FILES) or gym_exception or (recovery and name in RECOVERY_PREVIEW_NEW) or (promo and name in CLUB_PROMO_PREVIEW_FILES) or (floor_map and name in FLOOR_MAP_NEW) or (floor_map and name==ROOTS[1]+"/migrate-gym-floor-map.php") or (requirements_release and name in EQUIPMENT_REQUIREMENTS_RELEASE_NEW) or not (p.name.startswith("migrate-") or p.name in {"install.php","composer.json","composer.lock"} or p.name.startswith("uninstall")), "Migration/dependency changes require manual release")
    drift = [name for name,h in old.items() if current(safe_path(home,name)) != h]
    require(not drift, "Baseline differs: " + ", ".join(drift[:12]) + " (total " + str(len(drift)) + ")")
    require(all(current(safe_path(home,n)) is None for n in new.keys() - old.keys()), "New file conflicts with existing untracked file")
    staged=payload.get("staged_blobs")
    source=staged if staged is not None else payload["blobs"]
    require(set(source) == set(changed), "Incomplete changed file payload")
    blobs = {}
    for name in changed:
        if staged is not None:
            data=source[name]
            require(isinstance(data,Path) and data.is_file() and not data.is_symlink() and digest(data)==new[name],"Release blob checksum mismatch")
        else:
            data = base64.b64decode(source[name], validate=True)
            require(hashlib.sha256(data).hexdigest() == new[name], "Release blob checksum mismatch")
        blobs[name] = data
    if recovery:
        apache=ROOTS[0]+"/.htaccess"
        existing=safe_path(home,apache).read_bytes()
        expected=existing.replace(b"(js|css|webmanifest|",b"(js|mjs|css|webmanifest|").replace(b"AddType application/manifest+json .webmanifest",b"AddType application/manifest+json .webmanifest\nAddType text/javascript .mjs")
        require(expected!=existing and blobs[apache]==expected,"Unreviewed Recovery Apache change")
        require(blobs[ROOTS[1]+"/recovery-journal.sql"]==RECOVERY_CREATE_SQL.encode("utf-8"),"Unreviewed Recovery SQL")
    if promo:
        require(blobs[ROOTS[1]+"/gym-promo.sql"]==CLUB_PROMO_CREATE_SQL.encode("utf-8"),"Unreviewed promotion SQL")
    return old, new, blobs

def health():
    url = "https://mysportdiary.ru"
    nonce = uuid.uuid4().hex
    with urllib.request.urlopen(url + "/?release_check=" + nonce, timeout=15) as r:
        require(r.geturl().startswith(url + "/") and r.status == 200 and b"app.js" in r.read(2*1024*1024), "Homepage check failed")
    try:
        with urllib.request.urlopen(url + "/api/state?release_check=" + nonce, timeout=15):
            raise RuntimeError("Unexpected authenticated endpoint response")
    except urllib.error.HTTPError as e:
        require(e.geturl().startswith(url + "/") and e.code == 401 and isinstance(json.loads(e.read(65536)).get("error"), str), "API smoke check failed")

def verify_avatar_headers():
    """Verify effective HTTP security headers, not only the Apache source."""
    def policy(path):
        url="https://mysportdiary.ru"+path+"?release_check="+uuid.uuid4().hex
        with urllib.request.urlopen(url,timeout=20) as response:
            require(response.status==200 and response.geturl().startswith("https://mysportdiary.ru/"),"Avatar policy HTTP check failed")
            values=response.headers.get_all("Content-Security-Policy") or []
            require(len(values)==1,"Expected one effective Content-Security-Policy")
            directives={}
            for part in values[0].split(";"):
                words=part.split()
                if words:directives[words[0]]=set(words[1:])
            return directives,response.headers.get_all("X-Frame-Options") or []
    main,_=policy("/")
    viewer,xfo=policy("/avatar/wardrobe/viewer/index.html")
    require(main.get("frame-ancestors")=={"'none'"} and main.get("frame-src")=={"'self'","https://www.youtube-nocookie.com"},"Diary frame policy mismatch")
    require(viewer.get("frame-ancestors")=={"'self'"} and viewer.get("frame-src")=={"'none'"} and xfo==["SAMEORIGIN"],"Avatar frame policy mismatch")
    require(viewer.get("script-src")=={"'self'"} and viewer.get("style-src")=={"'self'"} and viewer.get("worker-src")=={"'self'"} and viewer.get("img-src")=={"'self'","data:","blob:"} and viewer.get("connect-src")=={"'self'","blob:"},"Avatar resource policy mismatch")
    print("AVATAR_HTTP_SECURITY_HEADERS_OK",flush=True)

def restore(home, dest, journal):
    # Validate all live paths and backups before the first write.
    for name, row in journal["files"].items():
        p = safe_path(home,name)
        h = current(p)
        require(h in {row["before"], row["after"]}, "Rollback conflict: " + name)
        if row["before"] is not None:
            saved = safe_path(dest / "previous",name)
            require(saved.is_file() and digest(saved) == row["before"], "Rollback copy mismatch")
    for name,row in journal["files"].items():
        p = safe_path(home,name)
        if current(p) == row["before"]:
            continue
        if row["before"] is None:
            p.unlink()
        else:
            atomic_copy(p, safe_path(dest / "previous",name), row["mode"])
        require(current(p) == row["before"], "Rollback verification failed")
    journal["state"] = "rolled_back"
    write_json(dest / "journal.json", journal)

def active(store):
    f = store / "active.json"
    if not f.exists():
        return None
    stamp = read_json(f)["id"]
    require(ID.fullmatch(stamp), "Invalid active deployment")
    dest = store / stamp
    require(dest.is_dir() and not dest.is_symlink(), "Active deployment missing")
    return dest

def run_floor_map_migration(home,store,blobs,apply=False):
    """Stage only the reviewed additive floor-map bundle outside the web root."""
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".floor-map-install-",dir=store) as tmp:
        folder=Path(tmp)
        for name in ("gym-floor-map.php","gym-floor-map.sql"):
            atomic_copy(folder/name,safe_path(home,ROOTS[1]+"/"+name),0o600)
        for name in ("gym-floor-map-variants.php","gym-floor-map-variants.sql","migrate-gym-floor-map.php"):
            atomic_copy(folder/name,blobs[ROOTS[1]+"/"+name],0o600)
        for name in ("storage.php","validation.php","gym.php"):
            atomic_copy(folder/name,safe_path(home,ROOTS[1]+"/"+name),0o600)
        try:
            result=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(folder/"migrate-gym-floor-map.php"),"--apply" if apply else "--preview",str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
        except (subprocess.SubprocessError,OSError):
            raise RuntimeError("Floor map migration refused; inspect schema before retry") from None
        lines=result.stdout.decode("utf-8","replace").splitlines()
        if apply:
            require(lines==["GYM_FLOOR_MAP_SCHEMA_READY","GYM_FLOOR_MAP_VARIANTS_SCHEMA_READY"],"Invalid floor map Apply result")
            return "ready"
        require(len(lines)==3 and lines[0] in {"GYM_FLOOR_MAP_SCHEMA_STATE=PENDING","GYM_FLOOR_MAP_SCHEMA_STATE=READY"} and lines[1] in {"GYM_FLOOR_MAP_VARIANTS_SCHEMA_STATE=PENDING","GYM_FLOOR_MAP_VARIANTS_SCHEMA_STATE=READY"} and lines[2]=="GYM_FLOOR_MAP_PREVIEW_OK","Invalid floor map Preview result")
        return "pending" if lines[0].endswith("PENDING") or lines[1].endswith("PENDING") else "ready"

def run_gym_migration(home,store,blobs,apply=False):
    """Run only the reviewed first-install bundle; DB credentials remain on host."""
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".gym-install-",dir=store) as tmp:
        folder=Path(tmp)
        for name in sorted(GYM_INSTALL_FILES):
            atomic_copy(folder/name,blobs[ROOTS[1]+"/"+name],0o600)
        # Reuse the already verified live DB helper, without changing production files.
        for name in ("storage.php","validation.php"):
            atomic_copy(folder/name,safe_path(home,ROOTS[1]+"/"+name),0o600)
        try:
            result=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(folder/"migrate-gym.php"),"--apply" if apply else "--preview",str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=120,check=True)
        except (subprocess.SubprocessError,OSError):
            raise RuntimeError("Gym migration failed; inspect additive tables before retry") from None
        lines=result.stdout.decode("utf-8","replace").splitlines()
        marker="GYM_CATALOG_INSTALLED" if apply else "GYM_MIGRATION_PREVIEW_OK"
        require(marker in lines,"Missing gym migration success marker")
        for line in lines:
            if line in {"GYM_SCHEMA_STATE=PENDING","GYM_SCHEMA_STATE=READY","GYM_SEED_PHOTOS=8",marker}:print(line,flush=True)

def run_body_v6_migration(home,store,payload,apply):
    code=payload.get("body_v6_migration_code")
    require(isinstance(code,str) and 0<len(code)<12000,"Missing reviewed Body V6 migration")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".body-v6-migration-",dir=store) as tmp:
        target=Path(tmp)/"migrate.php"
        atomic_write(target,code.encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(target),"--apply" if apply else "--preview",str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
        except (subprocess.SubprocessError,OSError):
            raise RuntimeError("Body V6 migration refused; inspect schema and backups locally") from None
        lines=p.stdout.decode("utf-8","replace").splitlines()
        marker="BODY_V6_MIGRATION_READY" if apply else "BODY_V6_MIGRATION_PREVIEW_OK"
        states=[v for v in lines if v in {"BODY_V6_SCHEMA_STATE=PENDING","BODY_V6_SCHEMA_STATE=READY"}]
        require(marker in lines and len(states)==1 and (not apply or states[0].endswith("=READY")),"Invalid Body V6 migration result")
        print(states[0],flush=True)
        print(marker,flush=True)

def run_qr_migration(home,store,blobs,apply=False):
    """Use only the exact reviewed additive QR bundle; never print config or row values."""
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".gym-qr-install-",dir=store) as tmp:
        folder=Path(tmp)
        for name in sorted(QR_RELEASE_BUNDLE | {"gym-presence-audit.sql"}):
            key=ROOTS[1]+"/"+name
            source=blobs.get(key,safe_path(home,key))
            if name=="gym-presence-audit.sql" and key not in blobs and not source.is_file():continue
            atomic_copy(folder/name,source,0o600)
        for name in ("storage.php","validation.php"):
            atomic_copy(folder/name,safe_path(home,ROOTS[1]+"/"+name),0o600)
        try:
            result=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(folder/"migrate-gym-qr-release.php"),"--apply" if apply else "--preview",str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
        except (subprocess.SubprocessError,OSError):
            raise RuntimeError("QR migration failed; inspect additive tables before retry") from None
        lines=result.stdout.decode("utf-8","replace").splitlines()
        marker="GYM_QR_RELEASE_SCHEMA_READY" if apply else "GYM_QR_RELEASE_PREVIEW_OK"
        states=[v for v in lines if v in {"GYM_QR_RELEASE_SCHEMA_STATE=PENDING","GYM_QR_RELEASE_SCHEMA_STATE=UPGRADE","GYM_QR_RELEASE_SCHEMA_STATE=READY"}]
        require(marker in lines and len(states)==1,"Invalid QR migration result")
        print(states[0],flush=True)
        print(marker,flush=True)
        return states[0]

def run_club_admin_audit_migration(home,store,blobs,apply=False):
    """Stage verified additive migration outside the web root; never export row values."""
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".club-admin-audit-",dir=store) as tmp:
        folder=Path(tmp)
        for path in sorted(CLUB_ADMIN_AUDIT_NEW):
            atomic_copy(folder/Path(path).name,blobs[path],0o600)
        for name in ("storage.php","validation.php","gym.php"):
            atomic_copy(folder/name,safe_path(home,ROOTS[1]+"/"+name),0o600)
        atomic_copy(folder/"gym-club-access.php",blobs[ROOTS[1]+"/gym-club-access.php"],0o600)
        try:
            preflight='require $argv[1]; require $argv[2]; $db=connectDatabase(require $argv[3]); if(gymClubAccessState($db)!=="ready")exit(2); query($db,"SELECT login,display_login,login_key,admin,account_type,active,temporary,generation FROM accounts LIMIT 0"); echo "READY";'
            checked=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",preflight,str(folder/"storage.php"),str(folder/"gym-club-access.php"),str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
            require(checked.stdout==b"READY","Invalid prerequisite schema check")
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(folder/"migrate-club-admin-audit.php"),"--apply" if apply else "--preview",str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
            result=json.loads(p.stdout)
        except Exception:
            raise RuntimeError("Club admin audit migration refused; details suppressed") from None
        require(isinstance(result,dict) and set(result)=={"before","after"} and result["before"] in {"pending","ready"} and result["after"] in {"pending","ready"},"Invalid club admin audit migration result")
        require(result["after"]=="ready" if apply else result["after"]==result["before"],"Invalid club admin audit migration state")
        print("CLUB_ADMIN_AUDIT_SCHEMA_STATE="+result["after"].upper(),flush=True)
        return result["after"]

def run_library_seed(home,store,payload,blobs,apply=False):
    """Run the exact reviewed additive seed with a read-only preflight."""
    code=payload.get("library_seed_code")
    require(isinstance(code,str) and 0<len(code)<20000,"Missing reviewed library seed")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".workout-library-",dir=store) as tmp:
        folder=Path(tmp)
        for name in ("storage.php","validation.php","catalog.json","catalog-expansion.json","shared-templates.json"):
            path=ROOTS[1]+"/"+name
            source=blobs[path] if path in blobs else safe_path(home,path)
            atomic_copy(folder/name,source,0o600)
            require(digest(folder/name)==payload["target"][path],"Library bundle checksum mismatch")
        atomic_write(folder/"release.php",code.encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(folder/"release.php"),"--apply" if apply else "--preview",str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=180)
        except (subprocess.SubprocessError,OSError):
            raise RuntimeError("Workout library seed refused; no row values exported") from None
        lines=p.stdout.decode("utf-8","replace").splitlines()
        marker="LIBRARY_SEED_OK" if apply else "LIBRARY_PREVIEW_OK"
        require(marker in lines and "LIBRARY_TEMPLATES=55" in lines and "LIBRARY_STRETCH_EXERCISES=20" in lines,"Missing library verification")
        for line in lines:
            if line in {marker,"LIBRARY_TEMPLATES=55","LIBRARY_STRETCH_EXERCISES=20"} or re.fullmatch(r"LIBRARY_MISSING_(?:TEMPLATES|EXERCISES)=\d+",line):print(line,flush=True)

def recovery_release_schema_ready(home,store,payload,blobs):
    schema=ROOTS[1]+"/recovery-schema.php"
    source=blobs[schema].decode("utf-8")
    preview={k:payload[k] for k in ("baseline_commit","target_commit","baseline","target")}
    preview.update(operation="recovery_schema_preview",apply=False,schema_code=source)
    require(recovery_schema_preview(home,store,preview,emit=False)=="ready","Recovery schema Apply must be complete")

def club_promo_release_schema_ready(home,store,payload,blobs):
    schema=ROOTS[1]+"/gym-promo-schema.php"
    source=blobs[schema].decode("utf-8")
    preview={k:payload[k] for k in ("baseline_commit","target_commit","baseline","target")}
    preview.update(operation="club_promo_schema_preview",apply=False,schema_code=source)
    require(club_promo_schema_preview(home,store,preview,emit=False)=="ready","Club promotion schema Apply must be complete")

def verify_recovery_http(target):
    url="https://mysportdiary.ru"
    for name in sorted(RECOVERY_PREVIEW_NEW):
        if not name.endswith(".mjs"):continue
        path=name[len(ROOTS[0]):]
        with urllib.request.urlopen(url+path+"?release_check="+uuid.uuid4().hex,timeout=20) as response:
            require(response.status==200 and response.geturl().startswith(url+path+"?"),"Recovery module HTTP check failed")
            require(response.headers.get_content_type() in {"text/javascript","application/javascript"},"Recovery module MIME mismatch")
            require(hashlib.sha256(response.read(2*1024*1024)).hexdigest()==target[name],"Recovery module HTTP checksum mismatch")
    try:
        with urllib.request.urlopen(url+"/api/recovery/journal?day=2026-01-01&release_check="+uuid.uuid4().hex,timeout=15):
            raise RuntimeError("Unexpected anonymous Recovery response")
    except urllib.error.HTTPError as e:
        require(e.code==401 and e.geturl().startswith(url+"/api/recovery/journal?") and isinstance(json.loads(e.read(65536)).get("error"),str),"Anonymous Recovery API check failed")
    print("RECOVERY_HTTP_SMOKE_OK",flush=True)

# Read-only runtime acceptance, including the inactive production rows. The
# fixture must remain pending and matcher-managed exercises must remain empty.
REQUIREMENTS_RUNTIME_CHECK = r'''
require_once $argv[1].'/storage.php';
require_once $argv[1].'/equipment-requirements-matcher.php';
$db=connectDatabase(require $argv[2]);
$db->exec('START TRANSACTION READ ONLY');
try {
 if(equipmentRequirementsState($db)!=='pending')throw new RuntimeException('Unexpected requirements schema state');
 $checks=[
  "SELECT COUNT(*) FROM equipment_profiles WHERE status='active'"=>21,
  "SELECT COUNT(*) FROM equipment_profiles"=>21,
  "SELECT COUNT(*) FROM equipment_profile_revisions WHERE status='approved'"=>21,
  "SELECT COUNT(*) FROM equipment_profile_revisions"=>21,
  "SELECT COUNT(*) FROM equipment_profile_modes WHERE status='approved'"=>39,
  "SELECT COUNT(*) FROM equipment_profile_modes"=>39,
  "SELECT COUNT(*) FROM gym_equipment_profile_links WHERE status='needs_review'"=>21,
  "SELECT COUNT(*) FROM gym_equipment_profile_links"=>21,
  "SELECT COUNT(*) FROM gym_equipment_mode_config WHERE enabled=0"=>39,
  "SELECT COUNT(*) FROM gym_equipment_mode_config"=>39,
  "SELECT COUNT(*) FROM exercise_equipment_compatibility WHERE status='needs_review' AND match_class='unknown'"=>55,
  "SELECT COUNT(*) FROM exercise_equipment_compatibility"=>55
 ];
 foreach($checks as $q=>$n)if((int)$db->query($q)->fetchColumn()!==$n)throw new RuntimeException('Inactive baseline changed');
 $gyms=$db->query("SELECT id FROM gym_locations WHERE archived=0 ORDER BY id")->fetchAll(PDO::FETCH_COLUMN);
 if(count($gyms)!==1)throw new RuntimeException('Gym inventory scope changed');
 foreach($gyms as $id){
  $r=equipmentRequirementsGymMatches($db,$id);
  if($r['state']!=='ready'||$r['managed']!==[]||$r['matches']!==[])throw new RuntimeException('Runtime would change exercise availability');
 }
 $db->rollBack();
 echo "REQUIREMENTS_RUNTIME_INACTIVE_MATCHER_OK\n";
} catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
'''

def requirements_runtime_check(folder,config):
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",
                          str(folder/"migrate-equipment-requirements.php"),"--preview",str(config)],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=120,check=True)
        require(p.stdout.decode("utf-8").splitlines()==["EQUIPMENT_REQUIREMENTS_SCHEMA_STATE=PENDING","EQUIPMENT_REQUIREMENTS_PREVIEW_OK"],
                "Requirements schema must still be PENDING")
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",REQUIREMENTS_RUNTIME_CHECK,str(folder),str(config)],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=120,check=True)
        require(p.stdout.decode("utf-8").splitlines()==["REQUIREMENTS_RUNTIME_INACTIVE_MATCHER_OK"],
                "Requirements matcher preflight output invalid")
    except (OSError,subprocess.SubprocessError,UnicodeError):
        raise RuntimeError("Requirements runtime read-only check failed; details suppressed") from None
    print("REQUIREMENTS_SCHEMA_STATE=PENDING",flush=True)
    print("REQUIREMENTS_RUNTIME_INACTIVE_MATCHER_OK",flush=True)

def requirements_release_preflight(home,store,blobs):
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".requirements-runtime-preview-",dir=store) as tmp:
        folder=Path(tmp)
        for name in ("storage.php","validation.php","equipment-compatibility.php"):
            atomic_copy(folder/name,safe_path(home,ROOTS[1]+"/"+name))
        for path in EQUIPMENT_REQUIREMENTS_RELEASE_HASHES:
            atomic_copy(folder/PurePosixPath(path).name,blobs[path])
        requirements_runtime_check(folder,config)

def deploy(home,store,payload):
    prior = active(store)
    if prior:
        require(read_json(prior / "journal.json")["state"] in {"deployed","rolled_back"}, "Incomplete deployment: rollback required")
    old,new,blobs = plan(home,payload)
    print("CHANGED_FILES=" + str(len(blobs)), flush=True)
    for name in blobs:
        print("  " + name, flush=True)
    gym=payload.get("operation")=="gym_release"
    onboarding=payload.get("operation")=="onboarding_release"
    library=payload.get("operation")=="library_release"
    body_v6=payload.get("operation")=="body_v6_release"
    qr=payload.get("operation")=="gym_qr_release"
    club=payload.get("operation") in {"gym_club_access_release","gym_code_aead_release"}
    roles=payload.get("operation")=="account_role_release"
    audit=payload.get("operation")=="club_admin_audit_release"
    regular = payload.get("operation") == "deploy"
    recovery = payload.get("operation") == "recovery_release"
    promo = payload.get("operation") == "club_promo_release"
    motion = payload.get("operation") in {"motion_calibration_release","motion_wrist_release"}
    wrist = payload.get("operation") == "motion_wrist_release"
    floor_map=payload.get("operation")=="floor_map_release"
    requirements_release=payload.get("operation")=="equipment_requirements_release"
    if requirements_release:requirements_release_preflight(home,store,blobs)
    if floor_map:
        floor_state=run_floor_map_migration(home,store,blobs,False)
        print("FLOOR_MAP_SCHEMA_STATE="+floor_state.upper(),flush=True)
        if payload["apply"]:require(floor_state==payload["preview_state"],"Floor map schema changed since Preview")
    if recovery: recovery_release_schema_ready(home,store,payload,blobs)
    if promo: club_promo_release_schema_ready(home,store,payload,blobs)
    if regular:run_onboarding_migration(home,store,payload,False)
    if audit:audit_state=run_club_admin_audit_migration(home,store,blobs,False)
    if roles:role_state=run_account_role_additive(home,store,payload,False)
    if club:
        run_onboarding_migration(home,store,payload,False)
        require(run_gym_club_access_schema(home,store,payload,False)=="READY","Club schema must already be READY")
    if qr:
        run_onboarding_migration(home,store,payload,False)
        qr_state=run_qr_migration(home,store,blobs,False)
        if payload.get("qr_category_upgrade"):
            require(qr_state=="GYM_QR_RELEASE_SCHEMA_STATE=UPGRADE", "Category upgrade requires legacy QR schema")
    if body_v6:run_body_v6_migration(home,store,payload,False)
    if gym:run_gym_migration(home,store,blobs,False)
    if onboarding:run_onboarding_migration(home,store,payload,False)
    if library:
        run_onboarding_migration(home,store,payload,False)
        run_library_seed(home,store,payload,blobs,False)
    if not payload.get("apply") or not blobs:
        if motion:print("MOTION_WRIST_PREVIEW_ONLY" if wrist else "MOTION_CALIBRATION_PREVIEW_ONLY",flush=True)
        if recovery:print("RECOVERY_APP_PREVIEW_ONLY",flush=True)
        if promo:print("CLUB_PROMO_APP_PREVIEW_ONLY",flush=True)
        if requirements_release:
            plan(home,payload)
            print("REQUIREMENTS_RUNTIME_PREVIEW_OK",flush=True)
            print("PRODUCTION_SCHEMA_NOT_MODIFIED",flush=True)
            print("PRODUCTION_FILES_NOT_MODIFIED",flush=True)
        print("PREVIEW_ONLY" if not payload.get("apply") else "NO_CHANGES", flush=True)
        return
    health()
    kind=release_backup_kind(payload.get("operation"),blobs)
    dest = backup(home,store,kind,blobs) if kind=="files" else backup(home,store)
    if motion:
        verify_backup(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
    if floor_map:
        verify_backup(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
    # Recheck after backup, before changing anything.
    plan(home,payload)
    if requirements_release:
        verify_backup(dest)
        verify_sql_media(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
        requirements_release_preflight(home,store,blobs)
    if regular:run_onboarding_migration(home,store,payload,False)
    if recovery:
        verify_backup(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
        recovery_release_schema_ready(home,store,payload,blobs)
    if promo:
        verify_backup(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
        club_promo_release_schema_ready(home,store,payload,blobs)
    if club:
        verify_backup(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
        run_onboarding_migration(home,store,payload,False)
        require(run_gym_club_access_schema(home,store,payload,False)=="READY","Club schema changed since preflight")
    if roles:
        verify_backup(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
        require(run_account_role_additive(home,store,payload,False)==role_state,"Role preflight changed after backup")
    if audit:
        verify_backup(dest)
        print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
        require(run_club_admin_audit_migration(home,store,blobs,False)==audit_state,"Club audit schema changed since preflight")
    journal = {"state":"applying","baseline_commit":payload["baseline_commit"],"target_commit":payload["target_commit"],"files":{}}
    for name in blobs:
        p = safe_path(home,name)
        mode = stat.S_IMODE(p.stat().st_mode) if p.exists() else 0o644
        if p.exists():
            saved=safe_path(dest / "previous",name)
            if backup_metadata(dest)["kind"]=="files":
                require(saved.is_file() and digest(saved)==old[name],"Compact rollback snapshot mismatch")
            else:
                atomic_copy(saved,p)
        journal["files"][name] = {"before":old.get(name),"after":new[name],"mode":mode}
    write_json(dest / "journal.json",journal)
    if backup_metadata(dest)["kind"]=="files":
        verify_backup(dest)
        verify_journal(dest)
    write_json(store / "active.json",{"id":dest.name})
    try:
        if floor_map:
            require(run_floor_map_migration(home,store,blobs,False)==floor_state,"Floor map schema changed after backup")
            require(run_floor_map_migration(home,store,blobs,True)=="ready","Floor map migration failed")
            require(run_floor_map_migration(home,store,blobs,False)=="ready","Floor map postcondition failed")
            print("FLOOR_MAP_SCHEMA_READY",flush=True)
            print("FLOOR_MAP_VARIANTS_SCHEMA_READY",flush=True)
        if audit:
            require(run_club_admin_audit_migration(home,store,blobs,True)=="ready","Club admin audit migration postcondition failed")
        if roles:
            require(run_account_role_additive(home,store,payload,True)=="READY","Role migration postcondition failed")
        if body_v6:
            verify_backup(dest)
            run_body_v6_migration(home,store,payload,False)
            run_body_v6_migration(home,store,payload,True)
        if gym:run_gym_migration(home,store,blobs,True)
        if qr:
            verify_backup(dest)
            if payload.get("qr_category_upgrade"):
                verify_sql_media(dest)
                print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
            run_onboarding_migration(home,store,payload,False)
            require(run_qr_migration(home,store,blobs,False)==qr_state,"QR schema changed since preflight")
            run_qr_migration(home,store,blobs,True)
            require(run_qr_migration(home,store,blobs,False)=="GYM_QR_RELEASE_SCHEMA_STATE=READY","QR postcondition failed")
        if onboarding:
            verify_backup(dest)
            run_onboarding_migration(home,store,payload,False)
            run_onboarding_migration(home,store,payload,True)
        if library:
            verify_backup(dest)
            run_onboarding_migration(home,store,payload,False)
            run_library_seed(home,store,payload,blobs,False)
        # Install new assets before existing entrypoints; cache worker last.
        def order(name):
            return (3 if name.endswith("/sw.js") else 2 if name.endswith("/index.html") else 1 if name in old else 0,name)
        for name in sorted(blobs,key=order):
            data=blobs[name]
            p = safe_path(home,name)
            require(current(p) == old.get(name), "File changed during deployment")
            atomic_copy(p,data,journal["files"][name]["mode"])
            require(current(p) == new[name], "Installed checksum mismatch")
        require(all(current(safe_path(home,n)) == h for n,h in new.items()), "Final manifest mismatch")
        if requirements_release:
            requirements_runtime_check(home/ROOTS[1],home/ROOTS[1]/"config.php")
        health()
        if ROOTS[0]+"/.htaccess" in blobs:
            verify_avatar_headers()
        if recovery:
            require(recovery_schema_metadata(home,blobs[ROOTS[1]+"/recovery-schema.php"].decode("utf-8"))=="ready","Recovery schema post-release check failed")
            verify_recovery_http(new)
        if promo:
            require(club_promo_schema_metadata(home,blobs[ROOTS[1]+"/gym-promo-schema.php"].decode("utf-8"))=="ready","Promotion schema post-release check failed")
        if audit:
            require(run_club_admin_audit_migration(home,store,blobs,False)=="ready","Club audit schema post-release check failed")
            print("CLUB_ADMIN_AUDIT_RELEASE_SCHEMA_READY",flush=True)
        if roles:
            require(run_account_role_additive(home,store,payload,False)=="READY","Role schema post-release check failed")
            print("ACCOUNT_ROLE_RELEASE_SCHEMA_READY",flush=True)
        if library:run_library_seed(home,store,payload,blobs,True)
        if club:
            require(run_gym_club_access_schema(home,store,payload,False)=="READY","Club schema post-release check failed")
            print("CLUB_ACCESS_RELEASE_SCHEMA_READY",flush=True)
        journal["state"] = "deployed"
        write_json(dest / "journal.json",journal)
        if motion:print("MOTION_WRIST_APPLY_OK" if wrist else "MOTION_CALIBRATION_APPLY_OK",flush=True)
        if recovery:print("RECOVERY_APP_APPLY_OK",flush=True)
        if promo:print("CLUB_PROMO_APP_APPLY_OK",flush=True)
        if requirements_release:
            print("REQUIREMENTS_RUNTIME_APPLY_OK",flush=True)
            print("PRODUCTION_SCHEMA_NOT_MODIFIED",flush=True)
        print("DEPLOYED_COMMIT=" + payload["target_commit"], flush=True)
    except Exception:
        restore(home,dest,journal)
        print("FILES_ROLLED_BACK; ADDITIVE_LIBRARY_ROWS_MAY_REMAIN" if library else "FILES_ROLLED_BACK; ADDITIVE_SCHEMA_MAY_REMAIN" if (onboarding or body_v6 or qr or roles or audit) else "FILES_ROLLED_BACK; ADDITIVE_GYM_TABLES_MAY_REMAIN" if gym else "FILES_ROLLED_BACK; DATABASE_NOT_CHANGED_BY_ROLLBACK",flush=True)
        raise RuntimeError("Deployment failed; file rollback completed") from None

def rollback(home,store,payload):
    dest = active(store)
    require(dest is not None and payload.get("backup_id") == dest.name, "Only latest deployment can be rolled back")
    journal = read_json(dest / "journal.json")
    if backup_metadata(dest)["kind"]=="files":verify_journal(dest)
    require(journal["state"] in {"applying","deployed"}, "No rollback needed")
    verify_backup(dest)
    print("ROLLBACK_ID=" + dest.name,flush=True)
    print("FILES=" + str(len(journal["files"])),flush=True)
    if not payload.get("apply"):
        print("PREVIEW_ONLY",flush=True)
        return
    restore(home,dest,journal)
    health()
    print("FILES_ROLLED_BACK; DATABASE_NOT_CHANGED_BY_ROLLBACK",flush=True)


def verify_restore(home, store, payload):
    """Restore files in a private temporary directory; never execute backup code or SQL."""
    stamp = payload.get("backup_id", "")
    require(isinstance(stamp,str) and ID.fullmatch(stamp), "Invalid backup ID")
    dest = store / stamp
    require(dest.is_dir() and not dest.is_symlink(), "Backup directory unavailable")
    meta=verify_backup(dest)
    if meta["kind"]=="database":
        verify_sql_media(dest)
        print("SQL_DUMP_CHECKSUM_AND_MARKERS_OK",flush=True)
        return
    if meta["kind"]=="files":
        journal=verify_journal(dest)
        expected=manifest(payload["baseline"])
        require(all(expected.get(n)==row["before"] for n,row in journal["files"].items()),"Rollback differs from baseline")
        with tempfile.TemporaryDirectory(prefix=".restore-check-",dir=store) as tmp:
            target=Path(tmp)
            for n,row in journal["files"].items():
                if row["before"] is not None:
                    atomic_copy(safe_path(target,n),safe_path(dest/"previous",n))
                    require(current(safe_path(target,n))==row["before"],"Restored rollback checksum mismatch")
            print("COMPACT_FILES_RESTORE_VERIFIED",flush=True)
        return
    for name in ("files.tar.gz","database.sql","checksums.json"):
        p = dest / name
        require(p.is_file() and not p.is_symlink(), "Missing or unsafe backup file")
    verify_backup(dest)
    expected = manifest(payload["baseline"])
    with tempfile.TemporaryDirectory(prefix=".restore-check-",dir=store) as tmp:
        target = Path(tmp)
        with tarfile.open(dest / "files.tar.gz","r:gz") as t:
            members = t.getmembers()
            seen = set()
            total = 0
            for member in members:
                name = member.name
                path = PurePosixPath(name)
                require(not path.is_absolute() and ".." not in path.parts and str(path)==name, "Unsafe archive path")
                require(name in ROOTS or any(name.startswith(r+"/") for r in ROOTS), "Unexpected archive member")
                require(name not in seen, "Duplicate archive member")
                seen.add(name)
                require(member.isdir() or member.isfile(), "Archive contains unsupported link or special file")
                total += member.size
            require(total <= shutil.disk_usage(target).free, "Insufficient space for restore test")
            # No archive permissions, ownership, links or timestamps are applied.
            for member in members:
                path = target / member.name
                if member.isdir():
                    path.mkdir(parents=True,exist_ok=True)
                else:
                    path.parent.mkdir(parents=True,exist_ok=True)
                    with t.extractfile(member) as src, path.open("xb") as dst:
                        shutil.copyfileobj(src,dst,1024*1024)
                    require(path.stat().st_size == member.size, "Restored file size mismatch")
            require(all((target/r).is_dir() for r in ROOTS), "Restored project directories missing")
        require(all(current(safe_path(target,name))==h for name,h in expected.items()), "Restored files differ from baseline")
        print("RESTORED_TRACKED_FILES="+str(len(expected)),flush=True)
        print("FILES_RESTORE_VERIFIED",flush=True)
        with (dest/"database.sql").open("rb") as f:
            head=f.read(4096)
            f.seek(max(0,(dest/"database.sql").stat().st_size-8192))
            tail=f.read()
        require(b"MySQL dump" in head and b"Dump completed on" in tail, "SQL dump format/completion markers missing")
        print("SQL_DUMP_CHECKSUM_AND_MARKERS_OK",flush=True)
    print("TEMP_RESTORE_REMOVED",flush=True)


def check_schema(contract, rows):
    require(isinstance(contract,dict) and contract, "Empty schema contract")
    observed = {}
    for table, engine, column in rows:
        observed.setdefault(table, {"engine":engine,"columns":set()})["columns"].add(column)
    missing = 0
    for table, columns in sorted(contract.items()):
        require(re.fullmatch(r"[a-z][a-z0-9_]*",table) and isinstance(columns,list) and columns
                and all(isinstance(c,str) and re.fullmatch(r"[a-z][a-z0-9_]*",c) for c in columns), "Invalid schema contract")
        info=observed.get(table)
        if info is None:
            print("MISSING_TABLE="+table,flush=True)
            missing += 1
            continue
        if info["engine"] != "InnoDB":
            print("UNEXPECTED_ENGINE="+table,flush=True)
            missing += 1
        for column in sorted(set(columns)-info["columns"]):
            print("MISSING_COLUMN="+table+"."+column,flush=True)
            missing += 1
    print("EXPECTED_TABLES="+str(len(contract)),flush=True)
    print("SCHEMA_ISSUES="+str(missing),flush=True)
    require(missing==0,"Schema contract mismatch; do not apply migrations blindly")
    print("SCHEMA_CONTRACT_OK",flush=True)

def schema_audit(home, payload):
    config = home / ROOTS[1] / "config.php"
    require(config.is_file() and not config.is_symlink(),"Server config unavailable")
    # Fixed metadata SELECT; no row values, DDL, DML, credentials or schema name are logged.
    code = '''$c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('START TRANSACTION READ ONLY');
    $s=$db->query("SELECT t.TABLE_NAME,t.ENGINE,c.COLUMN_NAME FROM information_schema.TABLES t JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA=t.TABLE_SCHEMA AND c.TABLE_NAME=t.TABLE_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_TYPE='BASE TABLE'");
    echo json_encode($s->fetchAll(PDO::FETCH_NUM),JSON_THROW_ON_ERROR);
    $db->rollBack();'''
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",code,str(config)],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=60)
        rows=json.loads(p.stdout)
    except Exception:
        raise RuntimeError("Read-only database metadata query failed; details suppressed") from None
    check_schema(payload["contract"],rows)
    print("DATABASE_NOT_MODIFIED",flush=True)


def metadata_signatures(metadata, tables):
    require(isinstance(metadata,dict) and set(metadata)=={"columns","indexes","foreign_keys"},"Invalid metadata format")
    columns={}
    for row in metadata["columns"]:
        require(isinstance(row,list) and len(row)==7,"Invalid column metadata")
        if row[0] in tables:
            columns[tuple(row[:2])]=tuple(row[2:])
    groups={}
    for key,width in (("indexes",9),("foreign_keys",9)):
        grouped={}
        for row in metadata[key]:
            require(isinstance(row,list) and len(row)==width,"Invalid constraint metadata")
            if row[0] in tables:
                grouped.setdefault(tuple(row[:2]),[]).append(tuple(row[2:]))
        signatures=set()
        for (table,name),rows in grouped.items():
            pos=1 if key=="indexes" else 0
            rows=tuple(sorted(rows,key=lambda x:int(x[pos])))
            # Index/foreign key names can differ across historical installs.
            signatures.add((table, name=="PRIMARY" if key=="indexes" else False,rows))
        groups[key]=signatures
    return columns,groups

def compare_metadata(expected,observed,contract):
    tables=set(contract)
    a,ag=metadata_signatures(expected,tables)
    b,bg=metadata_signatures(observed,tables)
    require(set(a)=={(t,c) for t,cols in contract.items() for c in cols},"Fixture metadata does not match expected column contract")
    differences=0
    for (table,col),signature in sorted(a.items()):
        if b.get((table,col))!=signature:
            print("COLUMN_DEFINITION_DIFF="+table+"."+col,flush=True)
            differences+=1
    print("EXPECTED_COLUMN_DEFINITIONS="+str(len(a)),flush=True)
    for key in ("indexes","foreign_keys"):
        missing=ag[key]-bg[key]
        for table in sorted(tables):
            count=sum(1 for row in missing if row[0]==table)
            if count:
                print("MISSING_"+key.upper()+"="+table+":"+str(count),flush=True)
        print("EXPECTED_"+key.upper()+"="+str(len(ag[key])),flush=True)
        differences+=len(missing)
    print("DETAILED_SCHEMA_ISSUES="+str(differences),flush=True)
    require(differences==0,"Detailed schema mismatch; production migration blocked")
    print("DETAILED_SCHEMA_CONTRACT_OK",flush=True)


def run_onboarding_migration(home,store,payload,apply):
    # Narrow explicit release mode; never accept arbitrary migration manifests.
    files=payload["preview_files"]
    preview_names={"migration_engine.php","mysql_schema_metadata.php","migration_preview.php","migrations.json"}
    apply_name="onboarding_migration_apply.php"
    require(set(files) in (preview_names,preview_names|{apply_name}),"Incomplete onboarding migration code")
    require(not apply or apply_name in files,"Onboarding apply code missing")
    expected=[{"id":"202612130001_onboarding_data","table":"accounts","column":"onboarding_data","type":"JSON"}]
    require(json.loads(files["migrations.json"])==expected,"Only exact onboarding migration is allowed")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Server config unavailable")
    if not apply:schema_audit(home,payload)
    with tempfile.TemporaryDirectory(prefix=".onboarding-migration-",dir=store) as tmp:
        target=Path(tmp)
        for name in sorted(files):
            atomic_write(target/name,files[name].encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(target/("onboarding_migration_apply.php" if apply else "migration_preview.php")),str(config)],
                             stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=180)
            result=json.loads(p.stdout)
        except Exception:
            raise RuntimeError("Onboarding migration failed; inspect ledger before retry (database details suppressed)") from None
        if apply:
            require(result.get("ready") is True and result.get("applied") in [[],[expected[0]["id"]]],"Onboarding migration postcondition failed")
            print("ONBOARDING_MIGRATION_READY",flush=True)
        else:
            compare_metadata(payload["expected_metadata"],result["metadata"],payload["contract"])
            require(result["pending"] in [[],[expected[0]["id"]]],"Unexpected pending migrations")
            if payload.get("operation") in {"deploy","gym_qr_release","library_release","gym_club_access_release","gym_code_aead_release"}:
                require(not result["pending"],"Onboarding migration must already be installed before regular deploy")
            print("ONBOARDING_MIGRATION_PENDING="+str(len(result["pending"])),flush=True)

def deletion_request_schema_state(expected, observed):
    """Compare only the reviewed deletion-request table, without changing SQL."""
    table = "account_deletion_requests"
    a, ag = metadata_signatures(expected, {table})
    b, bg = metadata_signatures(observed, {table})
    require(set(a) == {(table, "owner"), (table, "requested_at")}, "Deletion request fixture contract missing")
    require(len(ag["indexes"]) == 1 and len(ag["foreign_keys"]) == 1, "Deletion request fixture constraints missing")
    if not b and not any(bg.values()):
        return "PENDING"
    return "READY" if a == b and ag == bg else "BLOCKED"


def deletion_schema_run(home,store,payload,apply=False):
    code=payload["schema_code"]
    require(isinstance(code,str) and code.startswith("<?php\n") and len(code)<16000,"Invalid deletion schema code")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    php=code[len("<?php\n"):]+'''
$c=require $argv[1];
$db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
if($argv[2]==='preview'){
    $db->exec('START TRANSACTION READ ONLY');
    try { echo deletionSchemaState($db); } finally { $db->exec('ROLLBACK'); }
}else{
    if(deletionSchemaState($db)!=='PENDING')throw new RuntimeException('Schema changed');
    $db->exec("CREATE TABLE account_deletion_requests (owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE) ENGINE=InnoDB");
    echo deletionSchemaState($db);
}
'''
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",php,str(config),"apply" if apply else "preview"],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=180)
        state=p.stdout.decode().strip()
    except Exception:
        raise RuntimeError("Deletion schema operation failed; inspect schema and backup before retry") from None
    require(state in {"PENDING","READY","BLOCKED"},"Invalid deletion schema result")
    return state

def deletion_schema_operation(home,store,payload):
    # Schema-only operation: no file deployment or account purge.
    apply=payload.get("apply")
    require(type(apply) is bool,"Explicit deletion schema mode required")
    require(COMMIT.fullmatch(payload.get("baseline_commit","")) and COMMIT.fullmatch(payload.get("target_commit","")),"Invalid reviewed commits")
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},"Incomplete deployment")
    baseline=manifest(payload["baseline"])
    def check_baseline():
        require(all(current(safe_path(home,n))==v for n,v in baseline.items()),"Installed baseline differs")
    check_baseline()
    state=deletion_schema_run(home,store,payload)
    print("ACCOUNT_DELETION_SCHEMA="+state,flush=True)
    require(state!="BLOCKED","Incompatible deletion schema")
    if not apply:
        print("DELETION_SCHEMA_PREVIEW_ONLY",flush=True)
        print("DATABASE_NOT_MODIFIED",flush=True)
        return
    require(payload.get("confirmation")=="CREATE ACCOUNT DELETION TABLE" and payload.get("preview_state")==state and re.fullmatch(r"[0-9]+",payload.get("preview_id","")),"Explicit matching Preview approval required")
    if state=="READY":
        print("DELETION_SCHEMA_ALREADY_READY",flush=True)
        return
    health()
    dest=backup(home,store)
    verify_backup(dest)
    verify_sql_media(dest)
    print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
    check_baseline()
    require(deletion_schema_run(home,store,payload)=="PENDING","Schema changed after backup")
    require(deletion_schema_run(home,store,payload,True)=="READY","DDL post-check failed; inspect before retry")
    check_baseline()
    health()
    print("ACCOUNT_DELETION_SCHEMA=READY",flush=True)
    print("DELETION_SCHEMA_APPLY_OK",flush=True)

def migration_preview(home,store,payload):
    require(payload.get("apply") is False,"Production migration apply is disabled")
    old,new,blobs=plan(home,payload)
    print("BASELINE_FILES_VERIFIED="+str(len(old)),flush=True)
    print("CHANGED_FILES="+str(len(blobs)),flush=True)
    schema_audit(home,payload)
    names={"migration_engine.php","mysql_schema_metadata.php","migration_preview.php","migrations.json"}
    files=payload["preview_files"]
    require(set(files)==names,"Incomplete preview code")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Server config unavailable")
    with tempfile.TemporaryDirectory(prefix=".migration-preview-",dir=store) as tmp:
        target=Path(tmp)
        for name in sorted(names):
            atomic_write(target/name,files[name].encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(target/"migration_preview.php"),str(config)],
                             stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=60)
            result=json.loads(p.stdout)
        except Exception:
            raise RuntimeError("Read-only migration preview failed; database details suppressed") from None
        compare_metadata(payload["expected_metadata"],result["metadata"],payload["contract"])
        state=deletion_request_schema_state(payload["expected_metadata"],result["metadata"])
        print("ACCOUNT_DELETION_SCHEMA="+state,flush=True)
        require(state!="BLOCKED","Deletion request schema mismatch")
        pending=result["pending"]
        require(isinstance(pending,list) and all(isinstance(x,str) and re.fullmatch(r"[0-9]{12}_[a-z0-9_]{1,48}",x) for x in pending),"Invalid pending migration result")
        print("PENDING_MIGRATIONS="+str(len(pending)),flush=True)
        for name in pending:
            print("PENDING="+name,flush=True)
    print("MIGRATION_PREVIEW_ONLY",flush=True)
    print("PRODUCTION_MIGRATION_APPLY_DISABLED",flush=True)
    print("DATABASE_NOT_MODIFIED",flush=True)

def receive_release_stream(source,payload,stage):
    names=payload["stream_names"]
    old,new=manifest(payload["baseline"]),manifest(payload["target"])
    require(isinstance(names,list) and len(names)<=2000 and all(isinstance(n,str) for n in names),"Invalid stream names")
    expected=sorted(n for n in new if old.get(n)!=new[n])
    require(names==expected,"Incomplete changed file stream")
    require("blobs" not in payload and "staged_blobs" not in payload,"Ambiguous stream payload")
    staged={}
    total=0
    for i,name in enumerate(names):
        target=stage/str(i)
        h=hashlib.sha256()
        size=0
        with target.open("xb") as out:
            while True:
                line=source.readline(87386)
                require(line.endswith("\n"),"Truncated or oversized release chunk")
                if line=="\n":
                    break
                data=base64.b64decode(line[:-1],validate=True)
                require(0<len(data)<=65536,"Invalid release chunk size")
                size+=len(data)
                total+=len(data)
                require(size<=32*1024*1024 and total<=512*1024*1024,"Release exceeds streaming size limit")
                out.write(data)
                h.update(data)
        require(h.hexdigest()==new[name],"Release blob checksum mismatch")
        staged[name]=target
    require(source.read(1)=="","Unexpected trailing release data")
    payload["staged_blobs"]=staged
    print("STREAM_FILES_VERIFIED="+str(len(staged)),flush=True)
    print("STREAM_BYTES_VERIFIED="+str(total),flush=True)
    # Host filesystem check (provider quotas can be stricter).
    require(shutil.disk_usage(stage).free>=2*total+64*1024*1024,"Insufficient free space for staged release and backup")


# Private content-addressed staging. The operation lock covers status, part
# verification and final application. No part operation can write live files.
PART_SIZE=16*1024*1024
def staging_spec(payload):
    spec=payload["spec"]
    require(isinstance(spec,dict) and set(spec)=={"baseline_commit","baseline","target","files","parts"},"Invalid staging manifest")
    require(isinstance(spec["baseline_commit"],str) and COMMIT.fullmatch(spec["baseline_commit"]),"Invalid baseline commit")
    old,new=manifest(spec["baseline"]),manifest(spec["target"])
    require(old.keys()<=new.keys(),"Deletion requires manual release")
    files,parts=spec["files"],spec["parts"]
    require(isinstance(files,list) and len(files)<=2000 and isinstance(parts,list) and len(parts)<=32,"Invalid staging counts")
    expected=sorted(n for n in new if old.get(n)!=new[n])
    require(all(isinstance(f,dict) and set(f)=={"name","size"} and type(f["size"]) is int and 0<=f["size"]<=32*1024*1024 for f in files),"Invalid file size")
    require([f["name"] for f in files]==expected,"Incomplete staged file list")
    total=sum(f["size"] for f in files)
    require(total<=512*1024*1024,"Release too large")
    require(all(isinstance(p,dict) and set(p)=={"size","sha256"} and type(p["size"]) is int and 0<p["size"]<=PART_SIZE and isinstance(p["sha256"],str) and SHA.fullmatch(p["sha256"]) for p in parts),"Invalid part metadata")
    require(sum(p["size"] for p in parts)==total and all(p["size"]==PART_SIZE for p in parts[:-1]),"Incorrect part lengths")
    require(len(parts)==(total+PART_SIZE-1)//PART_SIZE,"Incorrect part count")
    rid=hashlib.sha256(json.dumps(spec,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    require(payload["release_id"]==rid,"Staging manifest checksum mismatch")
    return spec,rid,total

def secure_dir(path):
    require(not path.is_symlink(),"Unsafe staging directory")
    path.mkdir(mode=0o700,exist_ok=True)
    require(path.is_dir() and path.stat().st_uid==os.getuid() and stat.S_IMODE(path.stat().st_mode)==0o700,"Unsafe staging permissions")
    return path

def stage_path(store,rid):
    root=secure_dir(store/"staged-release-v1")
    path=root/rid
    # Empty, correctly named staging directories contain no resumable bytes.
    # Called under operation.lock; rmdir never removes a nonempty directory.
    if not path.exists():
        for candidate in sorted(root.iterdir()):
            if re.fullmatch(r"[0-9a-f]{64}",candidate.name) and not candidate.is_symlink() and candidate.is_dir() and not any(candidate.iterdir()):
                candidate.rmdir()
                print("EMPTY_STAGING_REMOVED="+candidate.name,flush=True)
        require(len(list(root.iterdir()))<4,"Staging store full; inspect old staging directories")
    return secure_dir(path)

def part_path(stage,i):
    p=stage/("part-%04d"%i)
    require(not p.is_symlink() and (not p.exists() or p.is_file()),"Unsafe staged part")
    return p

def valid_part(path,part):
    return path.is_file() and path.stat().st_size==part["size"] and digest(path)==part["sha256"]

def staging_inventory(home,store,payload):
    require(payload.get("apply") is False,"Staging inventory is strictly read-only")
    baseline=manifest(payload.get("baseline"))
    require(all(current(safe_path(home,name))==value for name,value in baseline.items()),
            "Installed baseline differs; refusing staging inventory")
    root=store/"staged-release-v1"
    if root.is_symlink():
        raise RuntimeError("Unsafe staging root")
    if not root.exists():
        print("STAGING_ROOT_PRESENT=0",flush=True)
        print("STAGING_DIRECTORY_COUNT=0",flush=True)
        return
    require(root.is_dir(),"Staging root is not a directory")
    entries=sorted(root.iterdir(),key=lambda p:p.name)
    require(len(entries)<=100,"Unexpected staging directory count")
    now=datetime.datetime.now(datetime.timezone.utc).timestamp()
    report=[]
    for path in entries:
        require(not path.is_symlink(),"Symlink in staging root")
        require(path.is_dir(),"Unexpected non-directory staging entry")
        st=path.stat()
        files=[]
        total=0
        for child in sorted(path.iterdir(),key=lambda p:p.name):
            require(not child.is_symlink(),"Symlink in staging directory")
            if child.is_file():
                size=child.stat().st_size
                total+=size
                valid_name=bool(re.fullmatch(r"part-[0-9]{4}",child.name))
                item={"name":child.name,"bytes":size,"kind":"part" if valid_name else "unexpected"}
                if valid_name:
                    item["sha256"]=digest(child)
                files.append(item)
            else:
                files.append({"name":child.name,"kind":"unexpected-directory"})
        report.append({"release_id":path.name,"age_seconds":max(0,int(now-st.st_mtime)),
                       "directory_bytes":total,"files":files})
    print("STAGING_ROOT_PRESENT=1",flush=True)
    print("STAGING_DIRECTORY_COUNT="+str(len(report)),flush=True)
    print("STAGING_INVENTORY_JSON="+json.dumps(report,sort_keys=True,separators=(",",":")),flush=True)

def stage_status(home,store,payload,source):
    spec,rid,total=staging_spec(payload)
    require(source.read(1)=="","Unexpected staging payload")
    # Verify live baseline before creating or cleaning staging directories.
    require(all(current(safe_path(home,n))==h for n,h in spec["baseline"].items()),"Baseline differs before staging")
    require(all(current(safe_path(home,n)) is None for n in spec["target"].keys()-spec["baseline"].keys()),"New file conflicts before staging")
    stage=stage_path(store,rid)
    present=[i for i,p in enumerate(spec["parts"]) if valid_part(part_path(stage,i),p)]
    remaining=total-sum(spec["parts"][i]["size"] for i in present)
    require(shutil.disk_usage(stage).free>=remaining+2*total+64*1024*1024,"Insufficient disk space for staging and installation")
    print("STAGE_PRESENT="+json.dumps(present),flush=True)

def stage_part(store,payload,source):
    spec,rid,total=staging_spec(payload)
    i=payload["part_index"]
    require(type(i) is int and 0<=i<len(spec["parts"]),"Invalid part index")
    stage=stage_path(store,rid)
    p=spec["parts"][i]
    target=part_path(stage,i)
    # Always read and hash the incoming part, even when re-sent after a lost ACK.
    fd,tmp=tempfile.mkstemp(prefix=".incoming-",dir=stage)
    try:
        h=hashlib.sha256()
        size=0
        with os.fdopen(fd,"wb") as out:
            while True:
                line=source.readline(87386)
                if line=="":break
                require(line.endswith("\n"),"Truncated or oversized part")
                data=base64.b64decode(line[:-1],validate=True)
                require(0<len(data)<=65536,"Invalid part chunk")
                size+=len(data)
                require(size<=p["size"],"Part exceeds expected size")
                h.update(data)
                out.write(data)
            require(size==p["size"] and h.hexdigest()==p["sha256"],"Part checksum mismatch")
            out.flush()
            os.fsync(out.fileno())
        os.replace(tmp,target)
        print("PART_VERIFIED=%d:%s"%(i,p["sha256"]),flush=True)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)

def stage_finish(home,store,payload,source):
    spec,rid,total=staging_spec(payload)
    require(source.read(1)=="","Unexpected final payload")
    require(payload["finish_operation"] in {"deploy","migration_preview","gym_release","onboarding_release","gym_qr_release","body_v6_release","library_release","gym_club_access_release","gym_code_aead_release","account_role_release","club_admin_audit_release"},"Invalid finish operation")
    require(all(payload[k]==spec[k] for k in ("baseline_commit","baseline","target")),"Final manifest differs")
    require(isinstance(payload.get("target_commit"),str) and COMMIT.fullmatch(payload["target_commit"]),"Invalid target commit")
    stage=stage_path(store,rid)
    paths=[part_path(stage,i) for i in range(len(spec["parts"]))]
    require(all(valid_part(path,p) for path,p in zip(paths,spec["parts"])),"Missing or corrupt staged part")
    require(shutil.disk_usage(stage).free>=2*total+64*1024*1024,"Insufficient disk space for finalization")
    with tempfile.TemporaryDirectory(prefix=".assemble-",dir=store) as tmp:
        folder=Path(tmp)
        staged={}
        idx=0
        src=None
        left=0
        try:
            for j,f in enumerate(spec["files"]):
                dest=folder/str(j)
                h=hashlib.sha256()
                remaining=f["size"]
                with dest.open("xb") as out:
                    while remaining:
                        if left==0:
                            if src is not None:src.close()
                            require(idx<len(paths),"Incomplete staged bytes")
                            src=paths[idx].open("rb")
                            left=spec["parts"][idx]["size"]
                            idx+=1
                        data=src.read(min(remaining,left,1024*1024))
                        require(bool(data),"Truncated staged bytes")
                        h.update(data);out.write(data)
                        left-=len(data);remaining-=len(data)
                require(h.hexdigest()==spec["target"][f["name"]],"Assembled file checksum mismatch")
                staged[f["name"]]=dest
            require(left==0 and idx==len(paths),"Unexpected staged bytes")
        finally:
            if src is not None:src.close()
        final={k:v for k,v in payload.items() if k not in {"spec","release_id","finish_operation","operation"}}
        final["operation"]=payload["finish_operation"]
        final["staged_blobs"]=staged
        print("STREAM_FILES_VERIFIED="+str(len(staged)),flush=True)
        print("STREAM_BYTES_VERIFIED="+str(total),flush=True)
        dispatch(home,store,final)
    # Keep successful preview parts for the apply run. Remove only this exact
    # verified stage after successful application; backup/journal remain.
    if payload.get("apply") and payload["finish_operation"] in {"deploy","gym_release","onboarding_release","gym_qr_release","body_v6_release","library_release","gym_club_access_release","gym_code_aead_release","account_role_release","club_admin_audit_release"}:
        shutil.rmtree(stage)
    print("STAGE_FINISH_OK",flush=True)

def main():
    require(sys.version_info >= (3, 8), "Python 3.8 or newer required")
    os.umask(0o077)
    header=sys.stdin.readline(4*1024*1024+1)
    require(header.endswith("\n") and len(header)<=4*1024*1024,"Invalid release header")
    payload = json.loads(header)
    require("staged_blobs" not in payload,"Invalid external staged payload")
    home = Path.home().resolve()
    for name in ROOTS:
        p = home
        for part in PurePosixPath(name).parts:
            p = p / part
            require(not p.is_symlink() and p.is_dir(), "Project directory missing or symlinked")
    store = private_root(home)
    lock = store / "operation.lock"
    require(not lock.is_symlink(), "Unsafe lock")
    with lock.open("a") as f:
        fcntl.flock(f,fcntl.LOCK_EX | fcntl.LOCK_NB)
        if payload["operation"]=="staging_inventory":
            staging_inventory(home,store,payload)
        elif payload["operation"]=="stage_status":
            stage_status(home,store,payload,sys.stdin)
        elif payload["operation"]=="stage_part":
            stage_part(store,payload,sys.stdin)
        elif payload["operation"]=="stage_finish":
            stage_finish(home,store,payload,sys.stdin)
        elif "stream_names" in payload:
            require(payload["operation"] in {"deploy","migration_preview","gym_release","onboarding_release","gym_qr_release","body_v6_release","library_release","gym_club_access_release","gym_code_aead_release","account_role_release","club_admin_audit_release"},"Unexpected release stream")
            with tempfile.TemporaryDirectory(prefix=".release-stream-",dir=store) as tmp:
                receive_release_stream(sys.stdin,payload,Path(tmp))
                dispatch(home,store,payload)
        else:
            dispatch(home,store,payload)

def run_gym_links(home,store,payload,apply):
    code,plan=payload["link_code"],payload["link_plan"]
    require(isinstance(code,str) and len(code)<20000 and isinstance(plan,list) and len(plan)==4,"Invalid gym link bundle")
    with tempfile.TemporaryDirectory(prefix=".gym-links-",dir=store) as tmp:
        folder=Path(tmp)
        atomic_write(folder/"update.php",code.encode("utf-8"))
        write_json(folder/"plan.json",plan)
        write_json(folder/"exercises.json",payload["exercises"])
        try:
            result=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(folder/"update.php"),"--apply" if apply else "--preview",str(home/ROOTS[1]),str(folder/"plan.json"),str(folder/"exercises.json")],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=60,check=True)
        except (subprocess.SubprocessError,OSError):
            raise RuntimeError("Gym link update refused: inspect active exercises or equipment revisions") from None
        lines=result.stdout.decode("utf-8","replace").splitlines()
        marker="GYM_LINKS_APPLY_OK" if apply else "GYM_LINKS_PREVIEW_OK"
        require(marker in lines and "GYM_LINKS_TOTAL=11" in lines,"Missing gym link result")
        pending=[line for line in lines if re.fullmatch(r"GYM_LINKS_PENDING=[0-4]",line)]
        require(len(pending)==1,"Invalid gym link result")
        for line in lines:
            if re.fullmatch(r"GYM_LINKS_(PENDING|ALREADY)=[0-4]",line) or line in {marker,"GYM_LINKS_TOTAL=11"}:print(line,flush=True)
        added=[line for line in lines if re.fullmatch(r"GYM_NEW_EXERCISES_PENDING=[0-5]",line)]
        require(len(added)==1,"Invalid exercise count")
        print(added[0],flush=True)
        return int(pending[0].split("=")[1])+int(added[0].split("=")[1])

def gym_links(home,store,payload):
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},"Incomplete deployment: rollback required")
    baseline=manifest(payload["baseline"])
    require(all(current(safe_path(home,name))==h for name,h in baseline.items()),"Baseline differs before gym link update")
    pending=run_gym_links(home,store,payload,False)
    if not payload.get("apply") or not pending:
        print("GYM_LINKS_NO_CHANGES" if payload.get("apply") else "PREVIEW_ONLY",flush=True)
        return
    health()
    dest=backup(home,store,"database")
    verify_backup(dest)
    require(all(current(safe_path(home,name))==h for name,h in baseline.items()),"Baseline differs after backup")
    # PHP rechecks all four revisions and active IDs under a single DB transaction.
    run_gym_links(home,store,payload,True)
    require(run_gym_links(home,store,payload,False)==0,"Gym link verification failed")
    health()
    print("GYM_LINKS_VERIFIED",flush=True)

def gym_inventory(home,store,payload):
    import zipfile
    prior=active(store)
    require(prior and read_json(prior/"journal.json")["state"]=="deployed","Expected active deployment")
    baseline=manifest(payload["baseline"])
    def check():
        require(all(current(safe_path(home,n))==h for n,h in baseline.items()),"Installed files differ from workout release")
    check()
    archive=store/"gym-media-005-028.zip"
    require(not archive.is_symlink() and archive.is_file() and archive.stat().st_size<4000000,"Missing private media")
    raw=archive.read_bytes()
    require(hashlib.sha256(raw).hexdigest()=="ba009af19f1afd4b439f234f9777e83b39ac30d8b495fd5750297d24bc7969a2","Media checksum mismatch")
    import io
    with tempfile.TemporaryDirectory(dir=store) as tmp:
        folder=Path(tmp)
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            rows=json.loads(z.read("manifest.json"))
            require(len(rows)==41,"Incomplete media")
            for row in rows:
                name=row["file"]
                require(re.fullmatch(r"boomerang-0[0-2][0-9]-[1-5]\.webp",name),"Invalid filename")
                data=z.read(name)
                require(hashlib.sha256(data).hexdigest()==row["sha256"],"Photo mismatch")
                atomic_write(folder/name,data)
        print("MEDIA_VERIFIED=41",flush=True)
        atomic_write(folder/"import.php",payload["code"].encode())
        atomic_write(folder/"gym-inventory-005-028.json",payload["plan"].encode())
        def run(mode):
            proc=subprocess.run(["php","-d","log_errors=0",str(folder/"import.php"),mode,str(home/ROOTS[1]),tmp],capture_output=True,timeout=120)
            if proc.returncode:
                detail=proc.stderr.decode("ascii","ignore").strip()
                if re.fullmatch(r"GYM_INVENTORY_FAILED (L[0-9]+|dependency)( inactive links: [a-z0-9,-]+)?",detail):
                    print(detail,flush=True)
                raise RuntimeError("Inventory refused at "+mode)
            r=json.loads(proc.stdout)
            counts=(r["pending"],r["existing"],r["newExercises"])
            print(mode,counts,flush=True)
            return counts
        pending=run("--preview")
        require(pending in [(24,0,9),(0,24,0)],"Unexpected partial inventory")
        health()
        if not payload.get("apply"):
            return
        if pending[0]:
            dest=backup(home,store)
            verify_backup(dest)
            check()
            require(run("--apply")==pending,"Unexpected applied counts")
        require(run("--preview")== (0,24,0),"Inventory verification failed")
        health()
        print("GYM_INVENTORY_VERIFIED",flush=True)

def run_auth_schema(home,store,payload,apply):
    code=payload.get("auth_schema_code")
    require(isinstance(code,str) and 0<len(code)<24000,"Missing reviewed auth schema migration")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".auth-schema-migration-",dir=store) as tmp:
        target=Path(tmp)/"migrate.php"
        atomic_write(target,code.encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(target),"--apply" if apply else "--preview",str(config)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
            result=json.loads(p.stdout)
        except Exception:
            raise RuntimeError("Auth schema migration refused; inspect schema and backups locally") from None
        allowed=["external_identities","external_registration_consents"]
        require(isinstance(result,dict) and set(result)=={"pending","applied","ready"},"Invalid auth schema result")
        pending,applied,ready=result["pending"],result["applied"],result["ready"]
        require(isinstance(pending,list) and pending==[n for n in allowed if n in pending],"Invalid pending auth tables")
        require(isinstance(applied,list) and applied==(pending if apply else []) and ready is (apply or not pending),"Invalid auth schema postcondition")
        print("AUTH_SCHEMA_PENDING="+str(len(pending)),flush=True)
        for name in pending:print("AUTH_SCHEMA_TABLE="+name,flush=True)
        print("AUTH_SCHEMA_READY" if ready else "AUTH_SCHEMA_PREVIEW_OK",flush=True)
        return pending

def auth_schema(home,store,payload):
    require(type(payload.get("apply")) is bool,"Explicit preview/apply required")
    require(COMMIT.fullmatch(payload.get("baseline_commit","")),"Invalid baseline commit")
    old=manifest(payload["baseline"])
    require("target" not in payload and "blobs" not in payload,"Schema-only operation cannot upload files")
    def check_baseline():
        require(all(current(safe_path(home,n))==h for n,h in old.items()),"Auth schema baseline differs")
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},"Incomplete deployment")
    check_baseline()
    pending=run_auth_schema(home,store,payload,False)
    if not payload["apply"]:
        print("AUTH_SCHEMA_PREVIEW_ONLY",flush=True)
        return
    if not pending:
        print("AUTH_SCHEMA_ALREADY_READY",flush=True)
        return
    health()
    dest=backup(home,store)
    verify_backup(dest)
    check_baseline()
    require(run_auth_schema(home,store,payload,False)==pending,"Auth schema changed since preflight")
    run_auth_schema(home,store,payload,True)
    check_baseline()
    health()
    print("AUTH_SCHEMA_APPLY_OK",flush=True)


def run_gym_club_access_schema(home,store,payload,apply):
    files=payload.get("club_access_files")
    names={"migrate-gym-club-access.php","storage.php","validation.php","gym.php","gym-club-access.php","gym-club-access.sql"}
    require(isinstance(files,dict) and set(files)==names,"Incomplete club access migration bundle")
    require(all(isinstance(value,str) and 0<len(value)<100000 for value in files.values()),"Invalid club access migration source")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".gym-club-access-migration-",dir=store) as tmp:
        target=Path(tmp)
        for name in sorted(names):
            atomic_write(target/name,files[name].encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",
                              str(target/"migrate-gym-club-access.php"),
                              "--apply" if apply else "--preview",str(config)],
                             stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
            lines=p.stdout.decode("utf-8","replace").splitlines()
        except Exception:
            raise RuntimeError("Club access schema operation refused; inspect schema and backups locally") from None
        if apply:
            require(lines==["GYM_CLUB_ACCESS_SCHEMA_READY"],"Invalid club access apply result")
            print("GYM_CLUB_ACCESS_SCHEMA_READY",flush=True)
            return "READY"
        states=[line for line in lines if re.fullmatch(r"GYM_CLUB_ACCESS_SCHEMA_STATE=(PENDING|UPGRADE_PENDING|READY)",line)]
        require(len(states)==1 and "GYM_CLUB_ACCESS_PREVIEW_OK" in lines and len(lines)==2,
                "Invalid club access preview result")
        state=states[0].split("=",1)[1]
        print("GYM_CLUB_ACCESS_SCHEMA_STATE="+state,flush=True)
        print("GYM_CLUB_ACCESS_PREVIEW_OK",flush=True)
        return state

EQUIPMENT_COMPATIBILITY_PREVIEW_RUN_ID = "52090375510"
EQUIPMENT_COMPATIBILITY_APPLY_CONFIRMATION = "APPLY EQUIPMENT COMPATIBILITY SCHEMA"


MISSING_COMPATIBILITY_REFERENCE = "ca4fdf3d8e1e3fbb8b00b8b9be6f4862616375f7"
MISSING_COMPATIBILITY_HASHES = {
    "lift-diary-private/equipment-compatibility.php": "e017b2664b8c6deb658be2a1179c9486571eb5b2d43b2fb3797d7ecd413d845a",
    "lift-diary-private/equipment-compatibility.sql": "96117d896f6c80eaaf6905042d1c24c74461c853528484239041e781a00e2d7c",
    "lift-diary-private/migrate-equipment-compatibility.php": "543621d34399c6641953fa842131e3afd524e87896a40784585be06d1ca775b8",
}


def equipment_compatibility_files_preview(home,payload,emit=True):
    """Read-only repair plan; never calls deploy, PHP, SQL, backup or staging."""
    require(set(payload)=={"operation","apply","reference_commit","expected","blobs"}
            and payload["operation"]=="equipment_compatibility_files_preview" and payload["apply"] is False,
            "Invalid missing compatibility Preview payload")
    require(payload["reference_commit"]==MISSING_COMPATIBILITY_REFERENCE,"Wrong reviewed reference")
    expected=manifest(payload["expected"])
    blobs=payload["blobs"]
    require(isinstance(blobs,dict) and set(blobs)==set(MISSING_COMPATIBILITY_HASHES), "Expected exactly three reviewed blobs")
    require(all(expected.get(name)==want for name,want in MISSING_COMPATIBILITY_HASHES.items()),"Reference file hash mismatch")
    for name,want in MISSING_COMPATIBILITY_HASHES.items():
        require(isinstance(blobs[name],str) and hashlib.sha256(base64.b64decode(blobs[name],validate=True)).hexdigest()==want,
                "Reviewed blob hash mismatch: "+name)
    for name,want in expected.items():
        actual=current(safe_path(home,name))
        if name in MISSING_COMPATIBILITY_HASHES:
            require(actual is None,"Expected missing file already exists: "+name)
        else:
            require(actual==want,"Installed baseline differs: "+name)
    if emit:
        print("REFERENCE_COMMIT="+payload["reference_commit"],flush=True)
        print("MATCHING_BASELINE_FILES="+str(len(expected)-len(MISSING_COMPATIBILITY_HASHES)),flush=True)
        for name,want in sorted(MISSING_COMPATIBILITY_HASHES.items()):
            print("WOULD_ADD="+name+"|SHA256="+want,flush=True)
        print("EQUIPMENT_COMPATIBILITY_FILES_PREVIEW_OK",flush=True)
        print("PREVIEW_ONLY",flush=True)
        print("PRODUCTION_FILES_NOT_MODIFIED",flush=True)

def equipment_compatibility_files_apply(home,store,payload):
    """Restore only the three reviewed absent files, with the existing rollback journal."""
    require(payload.get("apply") is True
            and payload.get("operation")=="equipment_compatibility_files_apply"
            and payload.get("confirmation")=="RESTORE_THREE_COMPATIBILITY_FILES",
            "Explicit file-only Apply confirmation required")
    preview={k:v for k,v in payload.items() if k!="confirmation"}
    preview.update(operation="equipment_compatibility_files_preview",apply=False)
    expected=manifest(payload["expected"])
    require(len(expected)==1138,"Incomplete reviewed reference manifest")
    equipment_compatibility_files_preview(home,preview,emit=False)
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},
                "Incomplete deployment: rollback required")
    dest=backup(home,store,"files",sorted(MISSING_COMPATIBILITY_HASHES))
    equipment_compatibility_files_preview(home,preview,emit=False)
    journal={"state":"applying","baseline_commit":MISSING_COMPATIBILITY_REFERENCE,
             "target_commit":MISSING_COMPATIBILITY_REFERENCE,
             "files":{name:{"before":None,"after":want,"mode":0o644}
                      for name,want in MISSING_COMPATIBILITY_HASHES.items()}}
    write_json(dest/"journal.json",journal)
    verify_backup(dest)
    verify_journal(dest)
    write_json(store/"active.json",{"id":dest.name})
    created=[]
    try:
        for name,want in sorted(MISSING_COMPATIBILITY_HASHES.items()):
            path=safe_path(home,name)
            data=base64.b64decode(payload["blobs"][name],validate=True)
            fd,tmp=tempfile.mkstemp(prefix=".lift-restore-",dir=path.parent)
            try:
                with os.fdopen(fd,"wb") as out:
                    os.fchmod(out.fileno(),0o644)
                    out.write(data)
                    out.flush()
                    os.fsync(out.fileno())
                identity=os.stat(tmp)
                os.link(tmp,path)
                created.append((path,identity.st_dev,identity.st_ino))
            finally:
                os.unlink(tmp)
        require(all(current(safe_path(home,name))==want for name,want in expected.items()),
                "Restored baseline verification failed")
        journal["state"]="deployed"
        write_json(dest/"journal.json",journal)
    except BaseException:
        for path,dev,ino in reversed(created):
            info=path.lstat()
            require((info.st_dev,info.st_ino)==(dev,ino)
                    and current(path)==expected[path.relative_to(home).as_posix()],
                    "Restore rollback conflict: "+str(path))
            path.unlink()
        require(all(current(safe_path(home,name)) is None for name in MISSING_COMPATIBILITY_HASHES),
                "Restore rollback conflict: manual review required")
        journal["state"]="rolled_back"
        write_json(dest/"journal.json",journal)
        print("FILES_ROLLED_BACK; DATABASE_NOT_CHANGED_BY_ROLLBACK",flush=True)
        raise
    print("RESTORED_REFERENCE_COMMIT="+MISSING_COMPATIBILITY_REFERENCE,flush=True)
    print("MATCHING_BASELINE_FILES="+str(len(expected)),flush=True)
    print("EQUIPMENT_COMPATIBILITY_FILES_APPLY_OK",flush=True)


def equipment_compatibility_schema_preview(home,store,payload,emit=True):
    # This operation is intentionally Preview-only. It never uploads application files,
    # creates a backup, or invokes the install mode of the equipment migration.
    require(set(payload)=={"operation","apply","baseline_commit","target_commit","baseline","target","equipment_compatibility_files"}
            and payload.get("operation")=="equipment_compatibility_schema_preview" and payload.get("apply") is False,
            "Equipment compatibility schema operation is strictly read-only")
    restored=payload.get("baseline_commit")==MISSING_COMPATIBILITY_REFERENCE
    require(COMMIT.fullmatch(payload.get("target_commit","")) and
            (payload.get("baseline_commit")==EQUIPMENT_COMPATIBILITY_REVIEWED_BASELINE or (restored and emit)),
            "Equipment compatibility Preview requires the exact installed baseline and a full main commit SHA")
    old,new=manifest(payload["baseline"]),manifest(payload["target"])
    changed={name for name in set(old)|set(new) if old.get(name)!=new.get(name)}
    if restored:
        require(not changed and len(old)==1138 and
                all(old.get(name)==digest for name,digest in MISSING_COMPATIBILITY_HASHES.items()),
                "Restored schema Preview requires the complete reviewed reference")
    else:
        require(changed==EQUIPMENT_COMPATIBILITY_REVIEWED_CHANGED,
                "Equipment compatibility Preview source file set differs from review")
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},
                "Incomplete deployment: rollback required")
    require(all(current(safe_path(home,name))==value for name,value in old.items()),
            "Installed application baseline differs")
    if not restored:
        require(all(current(safe_path(home,name)) is None for name in EQUIPMENT_COMPATIBILITY_NEW
                    if name.startswith(ROOTS[1]+"/")),
                "Equipment compatibility schema files already exist on production; manual review required")
    files=payload["equipment_compatibility_files"]
    require(isinstance(files,dict) and set(files)==EQUIPMENT_COMPATIBILITY_BUNDLE,
            "Incomplete equipment compatibility Preview bundle")
    for name,source in files.items():
        path=ROOTS[1]+"/"+name
        require(isinstance(source,str) and 0<len(source)<200000,
                "Invalid equipment compatibility source file")
        require(path in new and hashlib.sha256(source.encode("utf-8")).hexdigest()==new[path],
                "Equipment compatibility source checksum mismatch")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".equipment-compatibility-preview-",dir=store) as tmp:
        target=Path(tmp)
        for name in sorted(EQUIPMENT_COMPATIBILITY_BUNDLE):
            atomic_write(target/name,files[name].encode("utf-8"))
        try:
            p=subprocess.run([ "php","-d","display_errors=0","-d","log_errors=0",
                               str(target/"migrate-equipment-compatibility.php"),"--preview",str(config)],
                             stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=120,check=True)
            lines=p.stdout.decode("utf-8","replace").splitlines()
        except Exception:
            raise RuntimeError("Equipment compatibility read-only schema Preview failed; database details suppressed") from None
    states=[line for line in lines if re.fullmatch(r"EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=(PENDING|READY)",line)]
    require(len(states)==1 and lines==[states[0],"EQUIPMENT_COMPATIBILITY_PREVIEW_OK"],
            "Invalid equipment compatibility Preview result")
    state=states[0].split("=",1)[1]
    require(all(current(safe_path(home,name))==value for name,value in old.items()),
            "Installed baseline changed during equipment compatibility Preview")
    if emit:
        print("EQUIPMENT_COMPATIBILITY_SCHEMA_STATE="+state,flush=True)
        print("EQUIPMENT_COMPATIBILITY_PREVIEW_OK",flush=True)
        print("EQUIPMENT_COMPATIBILITY_PREVIEW_ONLY",flush=True)
        print("PRODUCTION_SCHEMA_NOT_MODIFIED",flush=True)
    return state


def equipment_compatibility_schema_apply(home,store,payload):
    required={"operation","apply","baseline_commit","target_commit","baseline","target",
              "equipment_compatibility_files","preview_id","preview_state","confirmation"}
    require(set(payload)==required and payload.get("operation")=="equipment_compatibility_schema_apply"
            and payload.get("apply") is True
            and payload.get("preview_id")==EQUIPMENT_COMPATIBILITY_PREVIEW_RUN_ID
            and payload.get("preview_state")=="PENDING"
            and payload.get("confirmation")==EQUIPMENT_COMPATIBILITY_APPLY_CONFIRMATION,
            "Explicit confirmed equipment compatibility schema Apply required")
    preview={k:v for k,v in payload.items() if k not in {"preview_id","preview_state","confirmation"}}
    preview.update(operation="equipment_compatibility_schema_preview",apply=False)
    state=equipment_compatibility_schema_preview(home,store,preview,emit=False)
    require(state==payload["preview_state"],"Equipment compatibility schema state changed since reviewed Preview")
    require(state=="PENDING","Equipment compatibility Apply only accepts the reviewed PENDING state")
    health()
    dest=backup(home,store)
    verify_backup(dest)
    print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
    require(equipment_compatibility_schema_preview(home,store,preview,emit=False)==state,
            "Equipment compatibility schema changed after backup")
    files=payload["equipment_compatibility_files"]
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".equipment-compatibility-apply-",dir=store) as tmp:
        target=Path(tmp)
        for name in sorted(EQUIPMENT_COMPATIBILITY_BUNDLE):
            atomic_write(target/name,files[name].encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",
                              str(target/"migrate-equipment-compatibility.php"),"--apply",str(config)],
                             stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=240,check=True)
            lines=p.stdout.decode("utf-8","replace").splitlines()
        except Exception:
            raise RuntimeError("Equipment compatibility schema Apply interrupted; verified full backup exists; manual schema inspection required before retry") from None
    require(lines==["EQUIPMENT_COMPATIBILITY_SCHEMA_READY"],
            "Equipment compatibility schema Apply returned an invalid result; manual schema inspection required")
    require(all(current(safe_path(home,name))==value for name,value in manifest(payload["baseline"]).items()),
            "Installed application baseline changed during equipment compatibility Apply")
    require(equipment_compatibility_schema_preview(home,store,preview,emit=False)=="READY",
            "Equipment compatibility schema post-Apply verification failed; verified backup exists")
    health()
    print("EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=READY",flush=True)
    print("EQUIPMENT_COMPATIBILITY_SCHEMA_APPLY_OK",flush=True)


def gym_club_access_schema(home,store,payload):
    require(payload.get("operation")=="gym_club_access_schema" and type(payload.get("apply")) is bool,
            "Explicit club access preview/apply required")
    require(COMMIT.fullmatch(payload.get("baseline_commit","")),"Invalid installed baseline commit")
    require("target" not in payload and "blobs" not in payload,"Club access schema operation cannot upload application files")
    baseline=manifest(payload["baseline"])
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},
                "Incomplete deployment: rollback required")
    def check_baseline():
        require(all(current(safe_path(home,name))==digest for name,digest in baseline.items()),
                "Installed application baseline differs")
    check_baseline()
    state=run_gym_club_access_schema(home,store,payload,False)
    if not payload["apply"]:
        print("GYM_CLUB_ACCESS_PREVIEW_ONLY",flush=True)
        print("PRODUCTION_SCHEMA_NOT_MODIFIED",flush=True)
        return
    if state=="READY":
        print("GYM_CLUB_ACCESS_ALREADY_READY",flush=True)
        return
    require(state in {"PENDING","UPGRADE_PENDING"},"Unexpected club access schema state")
    health()
    dest=backup(home,store)
    verify_backup(dest)
    print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
    check_baseline()
    require(run_gym_club_access_schema(home,store,payload,False)==state,
            "Club access schema changed since preflight")
    run_gym_club_access_schema(home,store,payload,True)
    check_baseline()
    health()
    require(run_gym_club_access_schema(home,store,payload,False)=="READY",
            "Club access schema post-apply verification failed")
    print("GYM_CLUB_ACCESS_SCHEMA_APPLY_OK",flush=True)

ACCOUNT_ROLE_PREVIEW_FIELDS = {"club_admin_accounts","convert_to_athlete","delete_dedicated_admins",
    "club_staff_assignments","athlete_accounts","super_admin_accounts","active_staff_assignments",
    "revoked_staff_assignments","athlete_accounts_with_staff_history"}

def run_account_role_additive(home,store,payload,apply):
    files=payload.get("role_release_files")
    names={"club_admin_role_preview.php","account_role_additive.php"}
    require(isinstance(files,dict) and set(files)==names and
            all(isinstance(v,str) and 0<len(v)<30000 for v in files.values()),
            "Invalid account role migration bundle")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".account-role-release-",dir=store) as tmp:
        folder=Path(tmp)
        for name,value in files.items():atomic_write(folder/name,value.encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",
                str(folder/"account_role_additive.php"),"--apply" if apply else "--preview",str(config)],
                stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
            result=json.loads(p.stdout)
        except Exception:
            raise RuntimeError("Account role migration refused; inspect schema and backups; details suppressed") from None
    require(isinstance(result,dict) and set(result)==ACCOUNT_ROLE_PREVIEW_FIELDS|{"schema_state"},
            "Invalid role migration counts")
    require(result["schema_state"] in ("PENDING","READY") and
        all(type(result[k]) is int and result[k]>=0 for k in ACCOUNT_ROLE_PREVIEW_FIELDS),
        "Invalid role migration output")
    require(result["super_admin_accounts"]==1 and all(result[k]==0 for k in ACCOUNT_ROLE_PREVIEW_FIELDS
        if k not in {"athlete_accounts","super_admin_accounts"}),"Role migration refused: cleanup would be required")
    if apply:require(result["schema_state"]=="READY","Role migration did not complete")
    print("ROLE_MIGRATION_STATE="+result["schema_state"],flush=True)
    print("ROLE_MIGRATION_ATHLETE_ACCOUNTS="+str(result["athlete_accounts"]),flush=True)
    print("ROLE_MIGRATION_SUPER_ADMIN_ACCOUNTS=1",flush=True)
    return result["schema_state"]

def account_role_preview(home,store,payload):
    require(set(payload)=={"operation","apply","baseline_commit","baseline","role_preview_code"}
            and payload.get("operation")=="account_role_preview" and payload.get("apply") is False,
            "Account role operation is strictly read-only")
    require(COMMIT.fullmatch(payload.get("baseline_commit","")),"Invalid installed baseline commit")
    old=manifest(payload["baseline"])
    require(bool(old),"Empty application baseline")
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},
                "Incomplete deployment: rollback required")
    def check_baseline():
        require(all(current(safe_path(home,n))==value for n,value in old.items()),
                "Installed application baseline differs")
    check_baseline()
    code=payload["role_preview_code"]
    require(isinstance(code,str) and 0<len(code)<30000,"Invalid role preview source")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    with tempfile.TemporaryDirectory(prefix=".account-role-preview-",dir=store) as tmp:
        script=Path(tmp)/"preview.php"
        atomic_write(script,code.encode("utf-8"))
        try:
            p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0",str(script),str(config)],
                             stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
            result=json.loads(p.stdout)
        except Exception:
            raise RuntimeError("Read-only account role preview failed; database details suppressed") from None
    require(isinstance(result,dict) and set(result)==ACCOUNT_ROLE_PREVIEW_FIELDS|{"schema_state"},
            "Invalid account role preview output")
    require(result["schema_state"] in ("PENDING","READY") and
            all(type(result[k]) is int and result[k]>=0 for k in ACCOUNT_ROLE_PREVIEW_FIELDS),
            "Invalid account role preview counts")
    require(result["club_admin_accounts"]==result["convert_to_athlete"]+result["delete_dedicated_admins"]
            and result["club_staff_assignments"]==result["active_staff_assignments"]+result["revoked_staff_assignments"]
            and result["athlete_accounts_with_staff_history"]<=result["athlete_accounts"],
            "Inconsistent account role preview totals")
    check_baseline()
    print("ACCOUNT_ROLE_SCHEMA_STATE="+result["schema_state"],flush=True)
    for k in sorted(ACCOUNT_ROLE_PREVIEW_FIELDS):
        print("ACCOUNT_ROLE_"+k.upper()+"="+str(result[k]),flush=True)
    print("ACCOUNT_ROLE_PREVIEW_ONLY",flush=True)
    print("PRODUCTION_SCHEMA_NOT_MODIFIED",flush=True)

def recovery_schema_preview(home,store,payload,emit=True):
    # No uploads, backups, Apply or application row reads in this operation.
    require(set(payload)=={"operation","apply","baseline_commit","target_commit","baseline","target","schema_code"}
            and payload.get("operation")=="recovery_schema_preview" and payload.get("apply") is False,
            "Recovery operation is strictly read-only")
    require(COMMIT.fullmatch(payload.get("baseline_commit","")) and COMMIT.fullmatch(payload.get("target_commit","")),"Invalid reviewed commits")
    old,new=manifest(payload["baseline"]),manifest(payload["target"])
    require(set(old)<=set(new) and set(new)-set(old)==RECOVERY_PREVIEW_NEW,"Unexpected Recovery additions or removals")
    require({n for n in new if old.get(n)!=new[n]}==RECOVERY_PREVIEW_FILES,"Unexpected Recovery file set")
    code=payload["schema_code"]
    require(isinstance(code,str) and code.startswith("<?php\n") and len(code)<16000 and
            hashlib.sha256(code.encode("utf-8")).hexdigest()==new[ROOTS[1]+"/recovery-schema.php"],
            "Recovery schema source checksum mismatch")
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},"Incomplete deployment")
    def check_baseline():
        require(all(current(safe_path(home,n))==value for n,value in old.items()),"Installed Recovery baseline differs")
        require(all(current(safe_path(home,n)) is None for n in RECOVERY_PREVIEW_NEW),"Unexpected pre-existing Recovery files")
    check_baseline()
    state=recovery_schema_metadata(home,code)
    check_baseline()
    if emit:
        print("RECOVERY_SCHEMA_STATE="+state.upper(),flush=True)
        print("RECOVERY_PREVIEW_ONLY",flush=True)
        print("PRODUCTION_SCHEMA_NOT_MODIFIED",flush=True)
    return state

def recovery_schema_metadata(home,code):
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    # Execute reviewed metadata functions without installing any source on the server.
    php=code[len("<?php\n"):]+'''
    function query(PDO $db,string $sql,mixed ...$args): PDOStatement {
      $s=$db->prepare($sql);$s->execute($args);return $s;
    }
    $c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    $db->exec('START TRANSACTION READ ONLY');
    try {
      $col=query($db,"SELECT COLUMN_TYPE,CHARACTER_SET_NAME,COLLATION_NAME,IS_NULLABLE,COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts' AND COLUMN_NAME='login'")->fetch(PDO::FETCH_NUM);
      if($col!==['varchar(48)','ascii','ascii_bin','NO','PRI'])throw new RuntimeException('Incompatible owner');
      $engine=query($db,"SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts' AND TABLE_TYPE='BASE TABLE'")->fetchColumn();
      if(strtolower((string)$engine)!=='innodb')throw new RuntimeException('Incompatible owner table');
      echo json_encode(['schema_state'=>recoverySchemaState($db)],JSON_THROW_ON_ERROR),PHP_EOL;
    }finally{$db->exec('ROLLBACK');}
    '''
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",php,str(config)],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=90,check=True)
        result=json.loads(p.stdout)
    except Exception:
        raise RuntimeError("Read-only Recovery schema preview failed; details suppressed") from None
    require(isinstance(result,dict) and set(result)=={"schema_state"} and result["schema_state"] in {"pending","ready"},
            "Invalid Recovery schema preview result")
    return result["schema_state"]

# Only the reviewed additive statement may be executed by the schema-only Apply.
RECOVERY_CREATE_SQL = "CREATE TABLE IF NOT EXISTS recovery_journal (\n owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,\n day DATE NOT NULL,\n data JSON NOT NULL,\n revision BIGINT UNSIGNED NOT NULL,\n PRIMARY KEY (owner,day),\n FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;\n"

def recovery_schema_apply(home,store,payload):
    require(set(payload)=={"operation","apply","baseline_commit","target_commit","baseline","target","schema_code",
                           "schema_sql","preview_id","preview_state","confirmation"}
            and payload.get("operation")=="recovery_schema_apply" and payload.get("apply") is True
            and payload.get("confirmation")=="APPLY RECOVERY SCHEMA"
            and isinstance(payload.get("preview_id"),str) and re.fullmatch(r"[0-9]+",payload["preview_id"])
            and payload.get("preview_state") in {"pending","ready"},
            "Explicit confirmed Recovery schema Apply required")
    sql=payload["schema_sql"]
    require(sql==RECOVERY_CREATE_SQL and hashlib.sha256(sql.encode("utf-8")).hexdigest()==
            payload["target"].get(ROOTS[1]+"/recovery-journal.sql"),"Recovery SQL differs from reviewed additive statement")
    preview={k:v for k,v in payload.items() if k not in {"schema_sql","preview_id","preview_state","confirmation"}}
    preview.update(operation="recovery_schema_preview",apply=False)
    state=recovery_schema_preview(home,store,preview,emit=False)
    require(state==payload["preview_state"],"Recovery schema state changed since reviewed Preview")
    if state=="ready":
        print("RECOVERY_SCHEMA_STATE=READY",flush=True)
        print("RECOVERY_SCHEMA_ALREADY_READY",flush=True)
        return
    require(state=="pending","Unexpected Recovery schema state")
    health()
    dest=backup(home,store)
    verify_backup(dest)
    print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
    require(recovery_schema_preview(home,store,preview,emit=False)==state,"Recovery schema changed after backup")
    # Use only the checksum-bound reviewed metadata functions and exact additive DDL.
    php=payload["schema_code"][len("<?php\n"):]+'''
    function query(PDO $db,string $sql,mixed ...$args): PDOStatement {
      $s=$db->prepare($sql);$s->execute($args);return $s;
    }
    $c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    if(recoverySchemaState($db)!=='pending')throw new RuntimeException('Schema changed before Apply');
    $db->exec($argv[2]);
    echo json_encode(['schema_state'=>recoverySchemaState($db)],JSON_THROW_ON_ERROR),PHP_EOL;
    '''
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",php,str(config),sql],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
        result=json.loads(p.stdout)
    except Exception:
        raise RuntimeError("Recovery schema Apply interrupted; inspect verified backup and schema before retry") from None
    require(result=={"schema_state":"ready"},"Recovery schema Apply result invalid")
    require(recovery_schema_preview(home,store,preview,emit=False)=="ready","Recovery schema post-Apply check failed")
    health()
    print("RECOVERY_SCHEMA_STATE=READY",flush=True)
    print("RECOVERY_SCHEMA_APPLY_OK",flush=True)

CLUB_PROMO_PREVIEW_FILES = set(["lift-diary-private/api.php","lift-diary-private/gym-promo-schema.php","lift-diary-private/gym-promo.php","lift-diary-private/gym-promo.sql","lift-diary-private/gym-qr.php","lift-diary-private/gym.php","lift-diary-private/migrate-gym-promo.php","www/mysportdairy.ru/app.js","www/mysportdairy.ru/club-admin.js","www/mysportdairy.ru/gym-qr.js","www/mysportdairy.ru/gym-workout-fit-ui.js","www/mysportdairy.ru/gym.js","www/mysportdairy.ru/index.html","www/mysportdairy.ru/recovery-ui.mjs","www/mysportdairy.ru/sw.js"])
CLUB_PROMO_PREVIEW_NEW = set(["lift-diary-private/gym-promo-schema.php","lift-diary-private/gym-promo.php","lift-diary-private/gym-promo.sql","lift-diary-private/migrate-gym-promo.php"])

def club_promo_schema_preview(home,store,payload,emit=True):
    # No uploads, backups, Apply or application row reads in this operation.
    require(set(payload)=={"operation","apply","baseline_commit","target_commit","baseline","target","schema_code"}
            and payload.get("operation")=="club_promo_schema_preview" and payload.get("apply") is False,
            "Club promotion operation is strictly read-only")
    require(COMMIT.fullmatch(payload.get("baseline_commit","")) and COMMIT.fullmatch(payload.get("target_commit","")),"Invalid reviewed commits")
    old,new=manifest(payload["baseline"]),manifest(payload["target"])
    require(set(old)<=set(new) and set(new)-set(old)==CLUB_PROMO_PREVIEW_NEW,"Unexpected Club promotion additions or removals")
    require({n for n in new if old.get(n)!=new[n]}==CLUB_PROMO_PREVIEW_FILES,"Unexpected Club promotion file set")
    code=payload["schema_code"]
    require(isinstance(code,str) and code.startswith("<?php\n") and len(code)<16000 and
            hashlib.sha256(code.encode("utf-8")).hexdigest()==new[ROOTS[1]+"/gym-promo-schema.php"],
            "Club promotion schema source checksum mismatch")
    prior=active(store)
    if prior:
        require(read_json(prior/"journal.json")["state"] in {"deployed","rolled_back"},"Incomplete deployment")
    def check_baseline():
        require(all(current(safe_path(home,n))==value for n,value in old.items()),"Installed Club promotion baseline differs")
        require(all(current(safe_path(home,n)) is None for n in CLUB_PROMO_PREVIEW_NEW),"Unexpected pre-existing Club promotion files")
    check_baseline()
    state=club_promo_schema_metadata(home,code)
    check_baseline()
    if emit:
        print("CLUB_PROMO_SCHEMA_STATE="+state.upper(),flush=True)
        print("CLUB_PROMO_PREVIEW_ONLY",flush=True)
        print("PRODUCTION_SCHEMA_NOT_MODIFIED",flush=True)
    return state

def club_promo_schema_metadata(home,code):
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    # Execute reviewed metadata functions without installing any source on the server.
    php=code[len("<?php\n"):]+'''
    function query(PDO $db,string $sql,mixed ...$args): PDOStatement {
      $s=$db->prepare($sql);$s->execute($args);return $s;
    }
    $c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    $db->exec('START TRANSACTION READ ONLY');
    try {
      $col=query($db,"SELECT COLUMN_TYPE,CHARACTER_SET_NAME,COLLATION_NAME,IS_NULLABLE,COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_locations' AND COLUMN_NAME='id'")->fetch(PDO::FETCH_NUM);
      if($col!==['varchar(64)','ascii','ascii_bin','NO','PRI'])throw new RuntimeException('Incompatible owner');
      $engine=query($db,"SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_locations' AND TABLE_TYPE='BASE TABLE'")->fetchColumn();
      if(strtolower((string)$engine)!=='innodb')throw new RuntimeException('Incompatible owner table');
      echo json_encode(['schema_state'=>gymPromoSchemaState($db)],JSON_THROW_ON_ERROR),PHP_EOL;
    }finally{$db->exec('ROLLBACK');}
    '''
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",php,str(config)],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=90,check=True)
        result=json.loads(p.stdout)
    except Exception:
        raise RuntimeError("Read-only Club promotion schema preview failed; details suppressed") from None
    require(isinstance(result,dict) and set(result)=={"schema_state"} and result["schema_state"] in {"pending","ready"},
            "Invalid Club promotion schema preview result")
    return result["schema_state"]

# Only the reviewed additive statement may be executed by the schema-only Apply.
CLUB_PROMO_CREATE_SQL = "CREATE TABLE gym_promotions (\n gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,\n enabled TINYINT UNSIGNED NOT NULL DEFAULT 0,\n show_qr TINYINT UNSIGNED NOT NULL DEFAULT 1,\n show_program TINYINT UNSIGNED NOT NULL DEFAULT 1,\n show_gym TINYINT UNSIGNED NOT NULL DEFAULT 1,\n title VARCHAR(160) NOT NULL,\n body VARCHAR(1000) NOT NULL,\n cta VARCHAR(160) NOT NULL,\n contact VARCHAR(255) NOT NULL DEFAULT '',\n link VARCHAR(512) NOT NULL DEFAULT '',\n revision BIGINT UNSIGNED NOT NULL DEFAULT 1,\n updated_at DATETIME(6) NOT NULL,\n PRIMARY KEY (gym_id),\n CONSTRAINT gym_promotions_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;\n\nCREATE TABLE gym_promo_daily (\n gym_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,\n day DATE NOT NULL,\n placement ENUM('qr','program','gym') CHARACTER SET ascii COLLATE ascii_bin NOT NULL,\n impressions BIGINT UNSIGNED NOT NULL DEFAULT 0,\n clicks BIGINT UNSIGNED NOT NULL DEFAULT 0,\n PRIMARY KEY (gym_id,day,placement),\n CONSTRAINT gym_promo_daily_gym_fk FOREIGN KEY (gym_id) REFERENCES gym_locations(id)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;\n"

def club_promo_schema_apply(home,store,payload):
    require(set(payload)=={"operation","apply","baseline_commit","target_commit","baseline","target","schema_code",
                           "schema_sql","preview_id","preview_state","confirmation"}
            and payload.get("operation")=="club_promo_schema_apply" and payload.get("apply") is True
            and payload.get("confirmation")=="APPLY CLUB PROMO SCHEMA"
            and isinstance(payload.get("preview_id"),str) and re.fullmatch(r"[0-9]+",payload["preview_id"])
            and payload.get("preview_state") in {"pending","ready"},
            "Explicit confirmed Club promotion schema Apply required")
    sql=payload["schema_sql"]
    require(sql==CLUB_PROMO_CREATE_SQL and hashlib.sha256(sql.encode("utf-8")).hexdigest()==
            payload["target"].get(ROOTS[1]+"/gym-promo.sql"),"Club promotion SQL differs from reviewed additive statement")
    preview={k:v for k,v in payload.items() if k not in {"schema_sql","preview_id","preview_state","confirmation"}}
    preview.update(operation="club_promo_schema_preview",apply=False)
    state=club_promo_schema_preview(home,store,preview,emit=False)
    require(state==payload["preview_state"],"Club promotion schema state changed since reviewed Preview")
    if state=="ready":
        print("CLUB_PROMO_SCHEMA_STATE=READY",flush=True)
        print("CLUB_PROMO_SCHEMA_ALREADY_READY",flush=True)
        return
    require(state=="pending","Unexpected Club promotion schema state")
    health()
    dest=backup(home,store)
    verify_backup(dest)
    print("VERIFIED_BACKUP_ID="+dest.name,flush=True)
    require(club_promo_schema_preview(home,store,preview,emit=False)==state,"Club promotion schema changed after backup")
    # Use only the checksum-bound reviewed metadata functions and exact additive DDL.
    php=payload["schema_code"][len("<?php\n"):]+'''
    function query(PDO $db,string $sql,mixed ...$args): PDOStatement {
      $s=$db->prepare($sql);$s->execute($args);return $s;
    }
    $c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    if(gymPromoSchemaState($db)!=='pending')throw new RuntimeException('Schema changed before Apply');
    foreach(explode(';',$argv[2]) as $statement)if(trim($statement)!=='')$db->exec($statement);
    echo json_encode(['schema_state'=>gymPromoSchemaState($db)],JSON_THROW_ON_ERROR),PHP_EOL;
    '''
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Missing server config")
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",php,str(config),sql],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=180,check=True)
        result=json.loads(p.stdout)
    except Exception:
        raise RuntimeError("Club promotion schema Apply interrupted; inspect verified backup and schema before retry") from None
    require(result=={"schema_state":"ready"},"Club promotion schema Apply result invalid")
    require(club_promo_schema_preview(home,store,preview,emit=False)=="ready","Club promotion schema post-Apply check failed")
    health()
    print("CLUB_PROMO_SCHEMA_STATE=READY",flush=True)
    print("CLUB_PROMO_SCHEMA_APPLY_OK",flush=True)

def schema_inventory(home,payload):
    # Read-only metadata inventory. Never selects application rows or writes schema/data.
    require(payload=={"operation":"schema_inventory","apply":False},"Schema inventory is read-only")
    config=home/ROOTS[1]/"config.php"
    require(config.is_file() and not config.is_symlink(),"Server config unavailable")
    code='''$c=require $argv[1];
    $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('START TRANSACTION READ ONLY');
    try {
        $queries=[
            'tables'=>"SELECT TABLE_NAME,TABLE_TYPE,COALESCE(ENGINE,'') FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME",
            'columns'=>"SELECT TABLE_NAME,COLUMN_NAME,LOWER(COLUMN_TYPE),IS_NULLABLE,COLUMN_KEY,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION",
            'indexes'=>"SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COALESCE(COLUMN_NAME,''),COALESCE(SUB_PART,0),COALESCE(COLLATION,''),INDEX_TYPE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
            'foreign_keys'=>"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,(k.REFERENCED_TABLE_SCHEMA=DATABASE()),r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
            'triggers'=>"SELECT EVENT_OBJECT_TABLE,TRIGGER_NAME,ACTION_TIMING,EVENT_MANIPULATION FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY EVENT_OBJECT_TABLE,TRIGGER_NAME"
        ];
        $result=[];
        foreach($queries as $name=>$sql) {
            $result[$name]=array_map(fn($row)=>array_map(fn($v)=>(string)$v,$row),$db->query($sql)->fetchAll(PDO::FETCH_NUM));
        }
        echo json_encode($result,JSON_THROW_ON_ERROR),PHP_EOL;
    } finally {
        $db->exec('ROLLBACK');
    }'''
    try:
        p=subprocess.run(["php","-d","display_errors=0","-d","log_errors=0","-r",code,str(config)],
                         stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=90)
        result=json.loads(p.stdout)
        require(set(result)=={"tables","columns","indexes","foreign_keys","triggers"},"Incomplete metadata inventory")
        require(all(isinstance(result[k],list) for k in result),"Invalid metadata inventory")
    except Exception:
        raise RuntimeError("Read-only production schema inventory failed; details suppressed") from None
    counts={key:len(value) for key,value in result.items()}
    print("SCHEMA_INVENTORY_BEGIN",flush=True)
    print(json.dumps(result,ensure_ascii=True,separators=(",",":")),flush=True)
    print("SCHEMA_INVENTORY_COUNTS="+json.dumps(counts,sort_keys=True),flush=True)
    print("DATABASE_NOT_MODIFIED",flush=True)
    print("SCHEMA_INVENTORY_END",flush=True)

# User cron is managed only after the installed code is verified. Never print
# the existing crontab: other jobs may contain secrets or account identifiers.
RETENTION_CRON_MARKER = b"# MySportDiary retention-managed-v1"
RETENTION_CRON_SCRIPT = ROOTS[1]+"/maintenance-cron.php"

def read_user_crontab(crontab):
    env={**os.environ,"LC_ALL":"C"}
    p=subprocess.run([crontab,"-l"],stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=env,timeout=20)
    if p.returncode==1 and not p.stdout and re.fullmatch(rb"no crontab for [^\r\n]+\r?\n?",p.stderr):
        return b""
    require(p.returncode==0 and len(p.stdout)<=65536 and b"\x00" not in p.stdout,"Cannot safely read user crontab")
    return p.stdout

def retention_cron_line(php,script):
    for value in (str(php),str(script)):
        require(value.startswith("/") and re.fullmatch(r"[a-zA-Z0-9_./-]+",value),"Unsupported cron executable or script path")
    return ("17 3 * * * "+shlex.quote(str(php))+" -d display_errors=0 -d log_errors=0 "+shlex.quote(str(script))+" --apply >/dev/null ").encode()+RETENTION_CRON_MARKER

def retention_cron_plan(original,line):
    matches=[]
    for raw in original.splitlines():
        if raw.lstrip().startswith(b"#"):
            continue
        if b"maintenance-cron.php" in raw or RETENTION_CRON_MARKER in raw:
            matches.append(raw)
    require(not matches or matches==[line],"Conflicting retention cron entry; manual review required")
    if matches:
        return original
    return original+(b"\n" if original and not original.endswith(b"\n") else b"")+line+b"\n"

def run_retention_cli(php,script,apply):
    p=subprocess.run([php,"-d","display_errors=0","-d","log_errors=0",str(script),"--apply" if apply else "--preview"],
                     stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=120)
    require(p.returncode==0,"Retention CLI failed; no diagnostic data returned")
    lines=p.stdout.decode("ascii","strict").splitlines()
    fields={"RETENTION_MODE="+("apply" if apply else "preview"),
            "RETENTION_APPLY_OK" if apply else "RETENTION_PREVIEW_ONLY"}
    prefixes=["RETENTION_EXPIRED_SESSIONS","RETENTION_EXPIRED_LOGIN_ATTEMPTS"]
    if apply:
        prefixes+=["RETENTION_DELETED_SESSIONS","RETENTION_DELETED_LOGIN_ATTEMPTS","RETENTION_REMAINING_SESSIONS","RETENTION_REMAINING_LOGIN_ATTEMPTS"]
    require(len(lines)==len(fields)+len(prefixes) and fields<=set(lines),"Invalid retention CLI result")
    for prefix in prefixes:
        found=[x for x in lines if re.fullmatch(prefix+r"=[0-9]+",x)]
        require(len(found)==1,"Invalid retention count")
        if prefix.startswith("RETENTION_DELETED_"):
            require(int(found[0].split("=")[1])<=10000,"Unexpected retention deletion count")
    for line in lines:print(line,flush=True)

def private_backup_tree(folder):
    """Enumerate regular owned files only; never traverse symlinks or hardlinks."""
    st=os.lstat(folder)
    require(stat.S_ISDIR(st.st_mode) and st.st_uid==os.getuid() and stat.S_IMODE(st.st_mode)==0o700,
            "Unsafe backup directory")
    result={}
    for base,dirs,files in os.walk(folder,followlinks=False,onerror=lambda exc: (_ for _ in ()).throw(exc)):
        for name in sorted(dirs+files):
            path=Path(base)/name
            st=os.lstat(path)
            require(st.st_uid==os.getuid() and not (stat.S_IMODE(st.st_mode)&0o022),"Unsafe backup permissions")
            if name in dirs:
                require(stat.S_ISDIR(st.st_mode),"Unsafe backup subtree")
            else:
                require(stat.S_ISREG(st.st_mode) and st.st_nlink==1,"Unsafe backup member")
                result[path.relative_to(folder).as_posix()]=st
    return result

def verify_journal(dest, members=None):
    members=private_backup_tree(dest) if members is None else members
    require("journal.json" in members and members["journal.json"].st_size<=4*1024*1024,"Missing/oversized journal")
    journal=read_json(dest/"journal.json")
    require(isinstance(journal,dict) and set(journal)=={"state","baseline_commit","target_commit","files"} and
            journal["state"] in {"applying","deployed","rolled_back"} and
            all(isinstance(journal[k],str) and COMMIT.fullmatch(journal[k]) for k in ("baseline_commit","target_commit")) and
            isinstance(journal["files"],dict) and journal["files"],"Unknown journal format")
    expected={}
    for name,row in journal["files"].items():
        allowed(name)
        require(isinstance(row,dict) and set(row)=={"before","after","mode"} and
                isinstance(row["after"],str) and SHA.fullmatch(row["after"]) and
                type(row["mode"]) is int and 0<=row["mode"]<=0o777 and
                (row["before"] is None or isinstance(row["before"],str) and SHA.fullmatch(row["before"])),
                "Invalid rollback journal entry")
        if row["before"] is not None:
            expected["previous/"+name]=row["before"]
    require(set(expected)=={n for n in members if n.startswith("previous/")} and
            all(digest(dest/n)==h for n,h in expected.items()),"Rollback dependency mismatch")
    if backup_metadata(dest)["kind"]=="files":
        require(read_json(dest/"checksums.json")==expected,"Compact rollback manifest mismatch")
    return journal

def backup_hold_ids(store):
    path=store/"backup-holds.json"
    if not os.path.lexists(path):return set()
    st=os.lstat(path)
    require(stat.S_ISREG(st.st_mode) and st.st_uid==os.getuid() and st.st_nlink==1 and
            stat.S_IMODE(st.st_mode)==0o600 and st.st_size<=65536,"Unsafe backup holds")
    obj=read_json(path)
    require(isinstance(obj,dict) and set(obj)=={"ids"} and isinstance(obj["ids"],list) and
            all(isinstance(n,str) and ID.fullmatch(n) for n in obj["ids"]),"Invalid backup holds")
    return set(obj["ids"])

def rotation_item(folder, active_id, holds, now):
    row={"id":folder.name,"kind":"unknown","purpose":"unknown","bytes":0,"fingerprint":None,"reasons":[]}
    try:
        created=datetime.datetime.strptime(folder.name[:16],"%Y%m%dT%H%M%SZ").replace(tzinfo=datetime.timezone.utc)
        require(created<=now,"Future backup date")
        members=private_backup_tree(folder)
        row["bytes"]=sum(st.st_size for st in members.values())
        meta=verify_backup(folder)
        row.update(kind=meta["kind"],purpose=meta["purpose"])
        if meta["kind"]=="full":verify_full_recovery_media(folder,checksums_verified=True)
        elif meta["kind"]=="database":verify_sql_media(folder)
        names=set(members)
        expected={"checksums.json"}
        if meta["version"]:expected.add("backup-meta.json")
        if meta["kind"] in {"full","database"}:expected.add("database.sql")
        if meta["kind"]=="full":expected.add("files.tar.gz")
        if "journal.json" in names:
            require(meta["kind"]!="database","Unexpected database journal")
            journal=verify_journal(folder,members)
            expected.add("journal.json")
            expected.update("previous/"+name for name,r in journal["files"].items() if r["before"] is not None)
            if journal["state"]=="applying":row["reasons"].append("unfinished")
        else:
            require(meta["kind"]!="files" and not (folder/"previous").exists(),"Unfinished rollback snapshot")
        require(names==expected,"Unrecognized backup contents")
        # No unexpected empty folders, either.
        permitted_dirs={str(PurePosixPath(n).parent) for n in names}
        permitted_dirs|={str(p) for n in list(permitted_dirs) for p in PurePosixPath(n).parents}
        if "journal.json" in names:permitted_dirs.add("previous")
        require(all(p.relative_to(folder).as_posix() in permitted_dirs for p in folder.rglob("*") if p.is_dir()),
                "Unrecognized backup subtree")
        # The existing checksums bind the archive bodies; metadata and stats bind the plan.
        row["fingerprint"]=hashlib.sha256(json.dumps({
            "files":{n:[st.st_size,st.st_mtime_ns,st.st_ino,st.st_mode] for n,st in sorted(members.items())},
            "checksums":digest(folder/"checksums.json"),
            "journal":digest(folder/"journal.json") if "journal.json" in names else None,
            "metadata":digest(folder/"backup-meta.json") if meta["version"] else None
        },sort_keys=True).encode()).hexdigest()
        if meta["kind"]!="files" and now-created<datetime.timedelta(hours=72) and meta["purpose"]!="daily":
            row["reasons"].append("database_window_72h")
        if meta["kind"]=="files" and active_id and folder.name>=active_id:
            row["reasons"].append("not_superseded")
    except (OSError,ValueError,TypeError,KeyError,RuntimeError,tarfile.TarError,EOFError):
        row["reasons"].append("unsafe_or_unrecognized")
    if folder.name==active_id:row["reasons"].append("active_rollback")
    if folder.name in holds:row["reasons"].append("hold")
    return row

def rotation_plan(home,store,baseline_commit,baseline,now=None):
    """Read-only plan with explicit IDs, logical bytes, protection reasons and digest."""
    now=now or datetime.datetime.now(datetime.timezone.utc)
    require(COMMIT.fullmatch(baseline_commit),"Invalid rotation baseline")
    require(all(current(safe_path(home,n))==h for n,h in manifest(baseline).items()),"Installed rotation baseline differs")
    holds=backup_hold_ids(store)
    pointer=store/"active.json"
    st=os.lstat(pointer)
    require(stat.S_ISREG(st.st_mode) and st.st_uid==os.getuid() and st.st_nlink==1 and
            stat.S_IMODE(st.st_mode)==0o600 and st.st_size<=4096,"Unsafe active pointer")
    obj=read_json(pointer)
    require(isinstance(obj,dict) and set(obj)=={"id"} and isinstance(obj["id"],str) and ID.fullmatch(obj["id"]),
            "Invalid active pointer")
    active_id=obj["id"]
    journal=verify_journal(store/active_id)
    active_commit=journal["target_commit"] if journal["state"]=="deployed" else journal["baseline_commit"]
    require(journal["state"] in {"deployed","rolled_back"} and active_commit==baseline_commit,
            "Active release is incomplete or does not match installed baseline")
    require(all(current(safe_path(home,n))==r["after" if journal["state"]=="deployed" else "before"]
                for n,r in journal["files"].items()),"Active journal does not match installed files")
    rows=[rotation_item(p,active_id,holds,now) for p in sorted(store.iterdir(),reverse=True) if ID.fullmatch(p.name)]
    require(any(r["id"]==active_id and r["fingerprint"] and "unsafe_or_unrecognized" not in r["reasons"] for r in rows),
            "Active rollback snapshot failed verification")
    # Prefer newest daily snapshot on each of three distinct UTC dates. If
    # fewer dates exist, fill the minimum with newest other full snapshots.
    full=[r for r in rows if r["kind"]=="full" and r["fingerprint"] and "unfinished" not in r["reasons"]]
    selected=[]
    dates=set()
    for r in sorted(full,key=lambda r:(r["id"][:8],r["purpose"]=="daily",r["id"]),reverse=True):
        day=r["id"][:8]
        if day not in dates:
            selected.append(r);dates.add(day)
        if len(selected)==3:break
    for r in full:
        if len(selected)==3:break
        if r not in selected:selected.append(r)
    for r in selected:r["reasons"].append("minimum_full_copies")
    if len(selected)<3:
        for r in rows:r["reasons"].append("fewer_than_three_verified_full")
    for r in rows:
        r["reasons"]=sorted(set(r["reasons"]))
        r["action"]="keep" if r["reasons"] else "candidate"
    candidates=[r for r in rows if r["action"]=="candidate"]
    result={"version":1,"baseline":baseline_commit,"active":active_id,"holds":sorted(holds),
            "retained_full_ids":[r["id"] for r in selected],"items":rows,
            "candidate_count":len(candidates),"candidate_bytes":sum(r["bytes"] for r in candidates)}
    result["plan_sha256"]=hashlib.sha256(json.dumps(result,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    return result

def verify_full_recovery_media(dest,checksums_verified=False):
    if not checksums_verified:require(verify_backup(dest)["kind"]=="full","Full backup required")
    with tarfile.open(dest/"files.tar.gz","r:gz") as t:
        seen=set()
        for member in t:
            p=PurePosixPath(member.name)
            require(not p.is_absolute() and ".." not in p.parts and str(p)==member.name and
                    (member.name in ROOTS or any(member.name.startswith(r+"/") for r in ROOTS)) and
                    member.name not in seen and (member.isdir() or member.isfile()),"Unsafe recovery archive")
            seen.add(member.name)
        require(set(ROOTS)<=seen,"Incomplete recovery archive")
    verify_sql_media(dest)

def verify_sql_media(dest):
    with (dest/"database.sql").open("rb") as f:
        head=f.read(4096)
        f.seek(max(0,(dest/"database.sql").stat().st_size-8192))
        tail=f.read()
    require(b"MySQL dump" in head and b"Dump completed on" in tail,"Incomplete SQL dump")

def rotation_audit(store,event):
    path=store/"rotation-audit.jsonl"
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_APPEND|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"a") as out:
        st=os.fstat(out.fileno())
        require(stat.S_ISREG(st.st_mode) and st.st_uid==os.getuid() and st.st_nlink==1 and
                stat.S_IMODE(st.st_mode)==0o600,"Unsafe rotation audit")
        out.write(json.dumps(event,sort_keys=True)+"\n")
        out.flush();os.fsync(out.fileno())

def rotate_backups(home,store,baseline_commit,baseline,approved_sha):
    # Caller must hold main() operation.lock. No delete is exposed by Preview.
    require(isinstance(approved_sha,str) and SHA.fullmatch(approved_sha),"Exact approved plan required")
    plan=rotation_plan(home,store,baseline_commit,baseline)
    require(plan["plan_sha256"]==approved_sha and len(plan["retained_full_ids"])==3,"Rotation plan changed or insufficient copies")
    for name in plan["retained_full_ids"]:verify_full_recovery_media(store/name)
    require(rotation_plan(home,store,baseline_commit,baseline)["plan_sha256"]==approved_sha,"Rotation changed during verification")
    count=0
    for row in plan["items"]:
        if row["action"]!="candidate":continue
        name=row["id"]
        # Revalidate each exact tree and checksum before moving it out of the managed set.
        fresh=rotation_item(store/name,plan["active"],set(plan["holds"]),datetime.datetime.now(datetime.timezone.utc))
        require(fresh["fingerprint"]==row["fingerprint"] and not fresh["reasons"],"Candidate changed")
        quarantine=store/(".rotation-"+name)
        require(not os.path.lexists(quarantine),"Prior interrupted rotation requires review")
        rotation_audit(store,{"event":"delete_intent","id":name,"plan":approved_sha,"bytes":row["bytes"]})
        os.rename(store/name,quarantine)
        shutil.rmtree(quarantine)
        rotation_audit(store,{"event":"deleted","id":name,"plan":approved_sha,"bytes":row["bytes"]})
        count+=1
    print("BACKUP_ROTATION_DELETED="+str(count),flush=True)

def backup_lifecycle(home,store,payload):
    mode=payload["operation"]
    required={"operation","apply","baseline_commit","baseline"}
    require(type(payload.get("apply")) is bool,"Explicit backup lifecycle mode required")
    if mode=="backup_rotation_preview":
        require(set(payload)==required and payload["apply"] is False,"Rotation Preview is read-only")
        plan=rotation_plan(home,store,payload["baseline_commit"],payload["baseline"])
        print("BACKUP_ROTATION_PLAN_JSON="+json.dumps(plan,sort_keys=True),flush=True)
        # GitHub log secret masking can redact a contiguous SHA substring. Emit a spaced copy for exact manual approval.
        print("BACKUP_ROTATION_PLAN_SHA256_SPACED="+" ".join(plan["plan_sha256"]),flush=True)
        print("BACKUP_ROTATION_PREVIEW_ONLY",flush=True)
    elif mode=="backup_rotation_apply":
        require(set(payload)==required|{"plan_sha256","confirmation"} and payload["apply"] is True and
                payload["confirmation"]=="DELETE REVIEWED BACKUPS","Explicit rotation approval required")
        rotate_backups(home,store,payload["baseline_commit"],payload["baseline"],payload["plan_sha256"])
    elif mode=="backup_daily":
        auto=False
        if payload["apply"]:
            auto=payload.get("confirmation")=="CREATE DAILY BACKUP AND ROTATE"
            require(set(payload)==required|{"confirmation"} and
                    (auto or payload["confirmation"]=="CREATE DAILY BACKUP"),"Explicit daily backup approval required")
        else:
            require(set(payload)==required,"Invalid daily Preview")
        plan=rotation_plan(home,store,payload["baseline_commit"],payload["baseline"])
        today=datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d")
        existing=[r for r in plan["items"] if r["id"].startswith(today) and r["purpose"]=="daily" and
                  r["kind"]=="full" and r["fingerprint"]]
        if not payload["apply"]:
            print("BACKUP_DAILY_PREVIEW_ONLY",flush=True)
            print("BACKUP_DAILY_ALREADY_PRESENT="+str(int(bool(existing))),flush=True)
            return
        if existing:
            verify_full_recovery_media(store/existing[0]["id"])
            print("BACKUP_DAILY_ALREADY_PRESENT=1",flush=True)
        else:
            dest=backup(home,store,"full",(),"daily")
            verify_full_recovery_media(dest)
            print("BACKUP_DAILY_VERIFIED="+dest.name,flush=True)
        plan=rotation_plan(home,store,payload["baseline_commit"],payload["baseline"])
        print("BACKUP_ROTATION_PLAN_JSON="+json.dumps(plan,sort_keys=True),flush=True)
        if auto and plan["candidate_count"]:
            rotate_backups(home,store,payload["baseline_commit"],payload["baseline"],plan["plan_sha256"])
    else:raise RuntimeError("Unknown backup lifecycle operation")

def backup_inventory(home,store,payload):
    """Read backup metadata and verify hashes without exporting backup contents."""
    diagnostic=payload.get("operation")=="backup_inventory_diagnostic"
    require(set(payload)=={"operation","apply","baseline_commit","baseline","gym_pass_baseline"}
            and payload["operation"] in {"backup_inventory","backup_inventory_diagnostic"} and payload["apply"] is False,
            "Invalid read-only backup inventory payload")
    require(COMMIT.fullmatch(payload["baseline_commit"]),"Invalid backup inventory baseline")
    expected=manifest(payload["baseline"])
    require(bool(expected),"Empty reviewed baseline manifest")
    mismatches=[]
    for name,value in expected.items():
        actual=current(safe_path(home,name))
        if actual!=value:
            mismatches.append((name,value,actual))
    if not diagnostic:
        require(not mismatches,"Installed application differs from reviewed baseline")
    print("BACKUP_DIAGNOSTIC_BASELINE_COMMIT="+payload["baseline_commit"],flush=True)
    print("BACKUP_DIAGNOSTIC_FILE_MISMATCH_COUNT="+str(len(mismatches)),flush=True)
    for index,(name,want,actual) in enumerate(mismatches,1):
        print("BACKUP_DIAGNOSTIC_FILE_%03d=%s|EXPECTED=%s|ACTUAL=%s"%(index,name,want,actual or "MISSING"),flush=True)
    if diagnostic:
        print("BACKUP_DIAGNOSTIC_MODE_READ_ONLY=1",flush=True)
    for label,path in (("HOME",home),("BACKUP",store)):
        fs=os.statvfs(path)
        print("BACKUP_INVENTORY_"+label+"_AVAILABLE_BYTES="+str(fs.f_bavail*fs.f_frsize),flush=True)
        print("BACKUP_INVENTORY_"+label+"_AVAILABLE_INODES="+str(fs.f_favail),flush=True)
    gym_expected=payload["gym_pass_baseline"]
    require(isinstance(gym_expected,dict) and set(gym_expected)==set(GYM_PASS_BACKUP_FILES)
            and all(isinstance(v,str) and SHA.fullmatch(v) for v in gym_expected.values()),
            "Invalid one-off backup reference manifest")
    uid=os.getuid()
    issues=0
    checksum_ok=0
    checksum_failed=0
    permission_issues=0
    unknown_backup_children=0
    total_bytes=0
    dates=[]

    def metadata(path,kind,mode):
        try:
            st=os.lstat(path)
        except OSError:
            return None,False
        type_ok=stat.S_ISDIR(st.st_mode) if kind=="dir" else stat.S_ISREG(st.st_mode)
        return st, bool(type_ok and st.st_uid==uid and stat.S_IMODE(st.st_mode)==mode)

    active_id=None
    active_state="missing"
    active_target=None
    active_pointer_safe=False
    active_file=store/"active.json"
    if os.path.lexists(active_file):
        st,ok=metadata(active_file,"file",0o600)
        if ok and st.st_size<=4096:
            try:
                pointer=read_json(active_file)
                candidate=pointer.get("id") if isinstance(pointer,dict) else None
                if isinstance(candidate,str) and ID.fullmatch(candidate):
                    active_id=candidate
                    active_dir=store/candidate
                    dst,dok=metadata(active_dir,"dir",0o700)
                    journal=active_dir/"journal.json"
                    jst,jok=metadata(journal,"file",0o600)
                    if dok and jok and jst.st_size<=16384:
                        j=read_json(journal)
                        state=j.get("state") if isinstance(j,dict) else None
                        target=j.get("target_commit") if isinstance(j,dict) else None
                        if state in {"applying","deployed","rolled_back"}:
                            active_state=state
                            active_target=target if isinstance(target,str) and COMMIT.fullmatch(target) else None
                            active_pointer_safe=state in {"deployed","rolled_back"} and active_target is not None
            except (OSError,ValueError,TypeError):
                active_pointer_safe=False
        if not active_pointer_safe:
            issues+=1
            permission_issues+=1
        elif active_target != payload["baseline_commit"]:
            issues+=1

    candidates=[]
    root_extras=[]
    with os.scandir(store) as entries:
        for entry in entries:
            if ID.fullmatch(entry.name):
                candidates.append(entry.name)
            elif entry.name not in {"active.json","operation.lock","staged-release-v1"}:
                try:
                    st=entry.stat(follow_symlinks=False)
                    kind="DIR" if stat.S_ISDIR(st.st_mode) else "FILE" if stat.S_ISREG(st.st_mode) else "SYMLINK" if stat.S_ISLNK(st.st_mode) else "OTHER"
                    extension=os.path.splitext(entry.name)[1].lower()
                    if not (extension.startswith(".") and extension[1:].isalnum() and len(extension)<=9):extension="other"
                    root_extras.append((kind,stat.S_IMODE(st.st_mode),st.st_size if stat.S_ISREG(st.st_mode) else 0,extension))
                except OSError:
                    root_extras.append(("UNREADABLE",0,0,"UNREADABLE"))
    non_backup_entries=len(root_extras)
    candidates.sort()
    for index,name in enumerate(candidates,1):
        folder=store/name
        dst,dir_ok=metadata(folder,"dir",0o700)
        if not dir_ok:
            issues+=1
            permission_issues+=1
            print("BACKUP_ITEM_%02d=UNSAFE_DIRECTORY"%index,flush=True)
            continue
        names=set()
        try:
            with os.scandir(folder) as children:
                names={child.name for child in children}
        except OSError:
            names=set()
        if "backup-meta.json" in names:
            row=rotation_item(folder,active_id,backup_hold_ids(store),datetime.datetime.now(datetime.timezone.utc))
            total_bytes+=row["bytes"]
            if row["fingerprint"]:
                checksum_ok+=1
                dates.append(datetime.datetime.strptime(name[:16],"%Y%m%dT%H%M%SZ").replace(tzinfo=datetime.timezone.utc))
            else:
                checksum_failed+=1
                issues+=1
            print("BACKUP_ITEM_%02d_FORMAT=%s|%d|%s"%(index,row["kind"],row["bytes"],
                  "VERIFIED" if row["fingerprint"] else "CHECK"),flush=True)
            continue
        required={"files.tar.gz","database.sql","checksums.json"}
        unknown=names-required-{"journal.json","previous"}
        if unknown:
            unknown_backup_children+=len(unknown)
            issues+=1
        file_stats={}
        item_permission_ok=True
        permission_flags=[]
        if dst.st_uid!=uid:
            permission_flags.append("DIR_OWNER")
        if stat.S_IMODE(dst.st_mode)!=0o700:
            permission_flags.append("DIR_MODE_"+format(stat.S_IMODE(dst.st_mode),"04o"))
        for filename in sorted(required):
            st,ok=metadata(folder/filename,"file",0o600)
            if st is None:
                item_permission_ok=False
                permission_flags.append("MISSING_"+filename)
            else:
                if not stat.S_ISREG(st.st_mode):
                    item_permission_ok=False
                    permission_flags.append("TYPE_"+filename)
                if st.st_uid!=uid:
                    item_permission_ok=False
                    permission_flags.append("OWNER_"+filename)
                if stat.S_IMODE(st.st_mode)!=0o600:
                    item_permission_ok=False
                    permission_flags.append("MODE_"+filename+"_"+format(stat.S_IMODE(st.st_mode),"04o"))
                if st.st_size<=0:
                    item_permission_ok=False
                    permission_flags.append("EMPTY_"+filename)
                if stat.S_ISREG(st.st_mode) and st.st_uid==uid and st.st_size>0:
                    file_stats[filename]=st
        if "journal.json" in names:
            jst,jok=metadata(folder/"journal.json","file",0o600)
            if not jok or jst is None or jst.st_size>16384:
                item_permission_ok=False
                permission_flags.append("JOURNAL_METADATA")
        if "previous" in names:
            pst,pok=metadata(folder/"previous","dir",0o700)
            if not pok:
                item_permission_ok=False
                permission_flags.append("PREVIOUS_METADATA")
        if unknown:
            permission_flags.append("UNKNOWN_CHILDREN_"+str(len(unknown)))
        if not item_permission_ok:
            permission_issues+=1
            issues+=1
        item_total=sum(st.st_size for st in file_stats.values())
        total_bytes+=item_total
        checksums_valid=False
        if set(file_stats)==required and file_stats["checksums.json"].st_size<=4096:
            try:
                checks=read_json(folder/"checksums.json")
                if isinstance(checks,dict) and set(checks)=={"files.tar.gz","database.sql"} and all(
                    isinstance(checks[k],str) and SHA.fullmatch(checks[k]) for k in checks
                ):
                    checksums_valid=all(digest(folder/k)==checks[k] for k in ("files.tar.gz","database.sql"))
            except (OSError,ValueError,TypeError):
                checksums_valid=False
        if checksums_valid:
            checksum_ok+=1
        else:
            checksum_failed+=1
            issues+=1
        try:
            created=datetime.datetime.strptime(name[:16],"%Y%m%dT%H%M%SZ").replace(tzinfo=datetime.timezone.utc)
            dates.append(created)
            created_text=created.strftime("%Y-%m-%dT%H:%M:%SZ")
            age_days=max(0,int((datetime.datetime.now(datetime.timezone.utc)-created).total_seconds()//86400))
        except ValueError:
            created_text="UNKNOWN"
            age_days=-1
            issues+=1
        pointer_mark="ACTIVE_POINTER" if name==active_id else "OTHER"
        checksum_mark="HASH_OK" if checksums_valid else "HASH_FAILED"
        permission_mark="PRIVATE" if item_permission_ok and dir_ok else "CHECK"
        print("BACKUP_ITEM_%02d=%s|%d|%d|%d|%s|%s|%s|%d"%(index,created_text,age_days,
              file_stats.get("files.tar.gz").st_size if "files.tar.gz" in file_stats else 0,
              file_stats.get("database.sql").st_size if "database.sql" in file_stats else 0,
              checksum_mark,permission_mark,pointer_mark,1 if "previous" in names else 0),flush=True)
        if permission_flags:
            print("BACKUP_ITEM_%02d_FLAGS="%index+"|".join(permission_flags),flush=True)

    gym_count=0
    gym_verified=0
    gym_failed=0
    gym_permission_issues=0
    gym_total_bytes=0
    gym_mode_hardening=0
    gym_dates=[]
    with os.scandir(home) as entries:
        gym_names=sorted(e.name for e in entries if e.name.startswith(".gym-pass-"))
    for index,name in enumerate(gym_names,1):
        gym_count+=1
        folder=home/name
        st,dir_ok=metadata(folder,"dir",0o700)
        if not dir_ok or st is None:
            gym_failed+=1
            gym_permission_issues+=1
            issues+=1
            print("GYM_PASS_ITEM_%02d=UNSAFE_DIRECTORY"%index,flush=True)
            continue
        try:
            created=datetime.datetime.fromtimestamp(st.st_mtime,datetime.timezone.utc)
            gym_dates.append(created)
            created_text=created.strftime("%Y-%m-%dT%H:%M:%SZ")
        except (OverflowError,OSError,ValueError):
            created_text="UNKNOWN"
        names=set()
        with os.scandir(folder) as children:
            names={child.name for child in children}
        matched=set()
        total=0
        files_ok=True
        hardening=False
        file_status=[]
        for filename,expected_hash in gym_expected.items():
            short=filename.rsplit("/",1)[1]
            st_file,ok=metadata(folder/short,"file",0o600)
            # These legacy snapshots were made with copy2; a private 0700 parent
            # prevents traversal, but file modes may still need hardening.
            if st_file is None or not stat.S_ISREG(st_file.st_mode) or st_file.st_uid!=uid or st_file.st_size<=0:
                files_ok=False
                file_status.append(short+":MISSING_OR_UNSAFE")
                continue
            total+=st_file.st_size
            if stat.S_IMODE(st_file.st_mode)&0o077:
                hardening=True
            if digest(folder/short)==expected_hash:
                matched.add(short)
                file_status.append(short+":MATCH:"+format(stat.S_IMODE(st_file.st_mode),"04o"))
            else:
                files_ok=False
                file_status.append(short+":MISMATCH:"+format(stat.S_IMODE(st_file.st_mode),"04o"))
        extra=names-set(n.rsplit("/",1)[1] for n in gym_expected)
        if extra:
            files_ok=False
        gym_total_bytes+=total
        if hardening:
            gym_mode_hardening+=1
            issues+=1
        if files_ok and len(matched)==len(gym_expected):
            gym_verified+=1
            hash_mark="HASH_MATCH"
        else:
            gym_failed+=1
            issues+=1
            hash_mark="HASH_MISMATCH"
        mode_mark="PARENT_PRIVATE" if dir_ok else "CHECK"
        if hardening:
            mode_mark+="_FILE_MODE_HARDENING"
        print("GYM_PASS_ITEM_%02d=%s|%d|%s|%s|%s"%(index,created_text,len(matched),hash_mark,mode_mark,total),flush=True)
        print("GYM_PASS_ITEM_%02d_FILES="%index+"|".join(file_status),flush=True)

    print("BACKUP_INVENTORY_CURRENT_FILES_MATCH_BASELINE=1",flush=True)
    print("BACKUP_INVENTORY_MANAGED_COUNT="+str(len(candidates)),flush=True)
    print("BACKUP_INVENTORY_MANAGED_TOTAL_BYTES="+str(total_bytes),flush=True)
    print("BACKUP_INVENTORY_CHECKSUM_OK="+str(checksum_ok),flush=True)
    print("BACKUP_INVENTORY_CHECKSUM_FAILED="+str(checksum_failed),flush=True)
    print("BACKUP_INVENTORY_PERMISSION_ISSUES="+str(permission_issues),flush=True)
    print("BACKUP_INVENTORY_NON_BACKUP_ENTRIES="+str(non_backup_entries),flush=True)
    for index,(kind,mode,size,name) in enumerate(root_extras,1):
        print("BACKUP_ROOT_EXTRA_%02d=%s|%s|%d|EXT=%s"%(index,kind,format(mode,"04o"),size,name),flush=True)
    print("BACKUP_INVENTORY_UNKNOWN_BACKUP_CHILDREN="+str(unknown_backup_children),flush=True)
    print("BACKUP_INVENTORY_ACTIVE_POINTER_PRESENT="+str(int(active_id is not None)),flush=True)
    print("BACKUP_INVENTORY_ACTIVE_JOURNAL_STATE="+active_state,flush=True)
    print("BACKUP_INVENTORY_ACTIVE_JOURNAL_TARGET_MATCHES_CURRENT="+str(int(active_target==payload["baseline_commit"])),flush=True)
    print("BACKUP_INVENTORY_ACTIVE_POINTER_SAFE="+str(int(active_pointer_safe)),flush=True)
    print("BACKUP_INVENTORY_GYM_PASS_COUNT="+str(gym_count),flush=True)
    print("BACKUP_INVENTORY_GYM_PASS_TOTAL_BYTES="+str(gym_total_bytes),flush=True)
    print("BACKUP_INVENTORY_GYM_PASS_HASH_MATCH="+str(gym_verified),flush=True)
    print("BACKUP_INVENTORY_GYM_PASS_HASH_FAILED="+str(gym_failed),flush=True)
    print("BACKUP_INVENTORY_GYM_PASS_FILE_MODE_HARDENING="+str(gym_mode_hardening),flush=True)
    print("BACKUP_INVENTORY_GYM_PASS_PERMISSION_ISSUES="+str(gym_permission_issues),flush=True)
    if dates:
        print("BACKUP_INVENTORY_OLDEST_UTC="+min(dates).strftime("%Y-%m-%dT%H:%M:%SZ"),flush=True)
        print("BACKUP_INVENTORY_NEWEST_UTC="+max(dates).strftime("%Y-%m-%dT%H:%M:%SZ"),flush=True)
    if gym_dates:
        print("GYM_PASS_SNAPSHOT_OLDEST_UTC="+min(gym_dates).strftime("%Y-%m-%dT%H:%M:%SZ"),flush=True)
        print("GYM_PASS_SNAPSHOT_NEWEST_UTC="+max(gym_dates).strftime("%Y-%m-%dT%H:%M:%SZ"),flush=True)
    print("BACKUP_INVENTORY_ISSUES="+str(issues),flush=True)
    try:
        lifecycle=rotation_plan(home,store,payload["baseline_commit"],expected)
        print("BACKUP_ROTATION_KEEP_COUNT="+str(len(lifecycle["items"])-lifecycle["candidate_count"]),flush=True)
        print("BACKUP_ROTATION_CANDIDATE_COUNT="+str(lifecycle["candidate_count"]),flush=True)
        print("BACKUP_ROTATION_CANDIDATE_BYTES="+str(lifecycle["candidate_bytes"]),flush=True)
        print("BACKUP_ROTATION_PLAN_SHA256="+lifecycle["plan_sha256"],flush=True)
    except (OSError,ValueError,RuntimeError,TypeError,KeyError):
        print("BACKUP_ROTATION_PLAN_BLOCKED",flush=True)
    print("BACKUP_INVENTORY_READ_ONLY",flush=True)
    if diagnostic: print("BACKUP_DIAGNOSTIC_COMPLETED=1",flush=True)


def retention_cron(home,store,payload):
    require(set(payload)=={"operation","apply","baseline_commit","baseline"} and type(payload["apply"]) is bool,"Invalid retention cron payload")
    require(COMMIT.fullmatch(payload["baseline_commit"]),"Invalid installed baseline")
    old=manifest(payload["baseline"])
    require(RETENTION_CRON_SCRIPT in old,"Missing reviewed retention script")
    prior=active(store)
    require(prior and read_json(prior/"journal.json")["state"]=="deployed","No completed installed release")
    def check():
        require(all(current(safe_path(home,n))==h for n,h in old.items()),"Retention release baseline differs")
    check()
    script=safe_path(home,RETENTION_CRON_SCRIPT)
    php=shutil.which("php")
    cron=shutil.which("crontab")
    require(php and cron,"PHP CLI or user cron is unavailable")
    line=retention_cron_line(php,script)
    original=read_user_crontab(cron)
    planned=retention_cron_plan(original,line)
    run_retention_cli(php,script,False)
    print("RETENTION_CRON_ALREADY_PRESENT="+str(int(planned==original)),flush=True)
    print("PUSH_CRON_PRESENT="+str(int(any(b"push-cron.php" in l and not l.lstrip().startswith(b"#") for l in original.splitlines()))),flush=True)
    if not payload["apply"]:
        print("RETENTION_CRON_PREVIEW_ONLY",flush=True)
        return
    health()
    check()
    require(read_user_crontab(cron)==original,"Crontab changed during review; refusing overwrite")
    if planned!=original:
        result=subprocess.run([cron,"-"],input=planned,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=20)
        require(result.returncode==0,"User cron installation failed")
    require(read_user_crontab(cron)==planned,"Crontab verification failed; inspect manually")
    print("RETENTION_CRON_INSTALLED",flush=True)
    print("RETENTION_CRON_SCHEDULE=17 3 * * *",flush=True)
    # First execution validates the same fixed CLI invocation used by cron.
    run_retention_cli(php,script,True)
    health()
    print("RETENTION_CRON_FIRST_RUN_OK",flush=True)

def dispatch(home,store,payload):
    mode = payload["operation"]
    if mode == "backup":
        backup(home,store)
    elif mode in {"deploy","gym_release","onboarding_release","gym_qr_release","body_v6_release","library_release","gym_club_access_release","gym_code_aead_release","account_role_release","club_admin_audit_release","recovery_release","club_promo_release","motion_calibration_release","motion_wrist_release","floor_map_release","equipment_requirements_release"}:
        deploy(home,store,payload)
    elif mode == "rollback":
        rollback(home,store,payload)
    elif mode == "verify_restore":
        verify_restore(home,store,payload)
    elif mode == "schema_audit":
        schema_audit(home,payload)
    elif mode == "schema_inventory":
        schema_inventory(home,payload)
    elif mode == "auth_schema":
        auth_schema(home,store,payload)
    elif mode == "retention_cron":
        retention_cron(home,store,payload)
    elif mode in {"backup_inventory","backup_inventory_diagnostic"}:
        backup_inventory(home,store,payload)
    elif mode in {"backup_rotation_preview","backup_rotation_apply","backup_daily"}:
        backup_lifecycle(home,store,payload)
    elif mode == "gym_inventory":
        gym_inventory(home,store,payload)
    elif mode == "gym_links":
        gym_links(home,store,payload)
    elif mode == "deletion_schema":
        deletion_schema_operation(home,store,payload)
    elif mode == "migration_preview":
        migration_preview(home,store,payload)
    elif mode == "equipment_compatibility_files_preview":
        equipment_compatibility_files_preview(home,payload)
    elif mode == "equipment_compatibility_files_apply":
        equipment_compatibility_files_apply(home,store,payload)
    elif mode == "equipment_compatibility_schema_preview":
        equipment_compatibility_schema_preview(home,store,payload)
    elif mode == "equipment_compatibility_schema_apply":
        equipment_compatibility_schema_apply(home,store,payload)
    elif mode == "gym_club_access_schema":
        gym_club_access_schema(home,store,payload)
    elif mode == "account_role_preview":
        account_role_preview(home,store,payload)
    elif mode == "club_promo_schema_preview":
        club_promo_schema_preview(home,store,payload)
    elif mode == "club_promo_schema_apply":
        club_promo_schema_apply(home,store,payload)
    elif mode == "recovery_schema_preview":
        recovery_schema_preview(home,store,payload)
    elif mode == "recovery_schema_apply":
        recovery_schema_apply(home,store,payload)
    else:
        raise RuntimeError("Unknown operation")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        # Never emit arbitrary subprocess stderr or database credentials.
        print("FAILED: " + (str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr)
        sys.exit(1)


