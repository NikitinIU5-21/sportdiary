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
            "admin-first-login.txt", ".push-cron.lock", "logs", "sessions", "uploads",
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

def backup(home, store):
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:12]
    dest = store / stamp
    dest.mkdir(mode=0o700)
    try:
        with tarfile.open(dest / "files.tar.gz", "w:gz", dereference=False) as t:
            for name in ROOTS:
                t.add(home / name, arcname=name)
        with tarfile.open(dest / "files.tar.gz", "r:gz") as t:
            names = set(t.getnames())
            require(all(r in names for r in ROOTS), "Incomplete files archive")
        with gzip.open(dest / "files.tar.gz", "rb") as f:
            while f.read(1024 * 1024):
                pass
        db_dump(home, dest / "database.sql")
        sums = {n: digest(dest / n) for n in ("files.tar.gz", "database.sql")}
        write_json(dest / "checksums.json", sums)
        verify_backup(dest)
        print("BACKUP_ID=" + stamp, flush=True)
        return dest
    except Exception:
        shutil.rmtree(dest)
        raise

def verify_backup(dest):
    sums = read_json(dest / "checksums.json")
    require(set(sums) == {"files.tar.gz", "database.sql"}, "Missing backup checksum")
    require(all(digest(dest / n) == h for n,h in sums.items()), "Backup checksum mismatch")

def manifest(obj):
    require(isinstance(obj, dict) and len(obj) > 0, "Empty manifest")
    for p,h in obj.items():
        allowed(p)
        require(isinstance(h,str) and SHA.fullmatch(h), "Invalid checksum")
    return obj

def current(p):
    return digest(p) if p.exists() else None

def plan(home, payload):
    old, new = manifest(payload["baseline"]), manifest(payload["target"])
    require(COMMIT.fullmatch(payload["baseline_commit"]) and COMMIT.fullmatch(payload["target_commit"]), "Invalid commit")
    require(old.keys() <= new.keys(), "Deletion requires manual release")
    changed = sorted(p for p in new if old.get(p) != new[p])
    for name in changed:
        p = allowed(name)
        require(p.suffix.lower() in {".php",".js",".css",".html",".json",".webmanifest",".webp",".png",".jpg",".jpeg",".svg",".glb",".txt",".woff2"}, "Manual review required for " + name)
        require(not (p.name.startswith("migrate-") or p.name in {"install.php","composer.json","composer.lock"} or p.name.startswith("uninstall")), "Migration/dependency changes require manual release")
    drift = [name for name,h in old.items() if current(safe_path(home,name)) != h]
    require(not drift, "Baseline differs: " + ", ".join(drift[:12]) + " (total " + str(len(drift)) + ")")
    require(all(current(safe_path(home,n)) is None for n in new.keys() - old.keys()), "New file conflicts with existing untracked file")
    require(set(payload["blobs"]) == set(changed), "Incomplete changed file payload")
    blobs = {}
    for name in changed:
        data = base64.b64decode(payload["blobs"][name], validate=True)
        require(hashlib.sha256(data).hexdigest() == new[name], "Release blob checksum mismatch")
        blobs[name] = data
    return old, new, blobs

def health():
    url = "https://mysportdairy.ru"
    nonce = uuid.uuid4().hex
    with urllib.request.urlopen(url + "/?release_check=" + nonce, timeout=15) as r:
        require(r.geturl().startswith(url + "/") and r.status == 200 and b"app.js" in r.read(2*1024*1024), "Homepage check failed")
    try:
        with urllib.request.urlopen(url + "/api/state?release_check=" + nonce, timeout=15):
            raise RuntimeError("Unexpected authenticated endpoint response")
    except urllib.error.HTTPError as e:
        require(e.geturl().startswith(url + "/") and e.code == 401 and isinstance(json.loads(e.read(65536)).get("error"), str), "API smoke check failed")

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
            atomic_write(p, safe_path(dest / "previous",name).read_bytes(), row["mode"])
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

def deploy(home,store,payload):
    prior = active(store)
    if prior:
        require(read_json(prior / "journal.json")["state"] in {"deployed","rolled_back"}, "Incomplete deployment: rollback required")
    old,new,blobs = plan(home,payload)
    print("CHANGED_FILES=" + str(len(blobs)), flush=True)
    for name in blobs:
        print("  " + name, flush=True)
    if not payload.get("apply") or not blobs:
        print("PREVIEW_ONLY" if not payload.get("apply") else "NO_CHANGES", flush=True)
        return
    health()
    dest = backup(home,store)
    # Recheck after backup, before changing anything.
    plan(home,payload)
    journal = {"state":"applying","baseline_commit":payload["baseline_commit"],"target_commit":payload["target_commit"],"files":{}}
    for name in blobs:
        p = safe_path(home,name)
        mode = stat.S_IMODE(p.stat().st_mode) if p.exists() else 0o644
        if p.exists():
            atomic_write(safe_path(dest / "previous",name), p.read_bytes())
        journal["files"][name] = {"before":old.get(name),"after":new[name],"mode":mode}
    write_json(dest / "journal.json",journal)
    write_json(store / "active.json",{"id":dest.name})
    try:
        for name,data in blobs.items():
            p = safe_path(home,name)
            require(current(p) == old.get(name), "File changed during deployment")
            atomic_write(p,data,journal["files"][name]["mode"])
            require(current(p) == new[name], "Installed checksum mismatch")
        require(all(current(safe_path(home,n)) == h for n,h in new.items()), "Final manifest mismatch")
        health()
        journal["state"] = "deployed"
        write_json(dest / "journal.json",journal)
        print("DEPLOYED_COMMIT=" + payload["target_commit"], flush=True)
    except Exception:
        restore(home,dest,journal)
        print("FILES_ROLLED_BACK; DATABASE_NOT_CHANGED_BY_ROLLBACK",flush=True)
        raise RuntimeError("Deployment failed; file rollback completed") from None

def rollback(home,store,payload):
    dest = active(store)
    require(dest is not None and payload.get("backup_id") == dest.name, "Only latest deployment can be rolled back")
    journal = read_json(dest / "journal.json")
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
        # Read only; this checks format markers, NOT database restore.
        with (dest/"database.sql").open("rb") as f:
            head=f.read(4096)
            f.seek(max(0,(dest/"database.sql").stat().st_size-8192))
            tail=f.read()
        require(b"MySQL dump" in head and b"Dump completed on" in tail, "SQL dump format/completion markers missing")
        print("SQL_DUMP_CHECKSUM_AND_MARKERS_OK",flush=True)
        print("DATABASE_RESTORE_NOT_TESTED",flush=True)
        print("ISOLATED_MYSQL_BINARY="+("AVAILABLE" if shutil.which("mysqld") else "NOT_FOUND"),flush=True)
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

def main():
    require(sys.version_info >= (3, 8), "Python 3.8 or newer required")
    os.umask(0o077)
    payload = json.load(sys.stdin)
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
        mode = payload["operation"]
        if mode == "backup":
            backup(home,store)
        elif mode == "deploy":
            deploy(home,store,payload)
        elif mode == "rollback":
            rollback(home,store,payload)
        elif mode == "verify_restore":
            verify_restore(home,store,payload)
        elif mode == "schema_audit":
            schema_audit(home,payload)
        else:
            raise RuntimeError("Unknown operation")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        # Never emit arbitrary subprocess stderr or database credentials.
        print("FAILED: " + (str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr)
        sys.exit(1)
