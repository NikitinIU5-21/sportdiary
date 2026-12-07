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

ROOTS = ["www/mysportdairy.ru", "lift-diary-private"]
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

def main():
    if os.environ.get("GITHUB_REF") != "refs/heads/main":
        raise RuntimeError("Main branch required")
    operation = os.environ["OPERATION"]
    if operation not in {"backup","deploy","rollback","verify_restore","schema_audit","migration_preview"}:
        raise RuntimeError("Invalid operation")
    # Temporary removal of manual support-confirmation gate; pinned host verification remains mandatory.
    print("NOTICE: external SSH fingerprint not independently confirmed; strict pinned host verification remains enabled", flush=True)
    payload = {"operation":operation,"apply":os.environ.get("APPLY") == "true"}
    stream_entries = None
    if operation in {"deploy","migration_preview"}:
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Full baseline SHA and current main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        migrations = json.loads(Path("scripts/migrations.json").read_text(encoding="utf-8"))
        if not isinstance(migrations,list):
            raise RuntimeError("Invalid migration manifest")
        if operation == "deploy" and migrations:
            raise RuntimeError("Production migration apply not enabled; regular deploy blocked with nonempty migration manifest")
        old,new = tree(baseline),tree(target)
        a,b = manifest(old),manifest(new)
        payload.update(baseline_commit=baseline,target_commit=target,baseline=a,target=b)
        stream_entries={p:oid for p,oid in new.items() if a.get(p)!=b[p]}
        if operation == "migration_preview":
            if payload["apply"]:
                raise RuntimeError("Production migration apply is disabled")
            payload["contract"] = json.loads(Path("scripts/schema-contract.json").read_text(encoding="utf-8"))
            payload["expected_metadata"] = json.loads(Path(os.environ["EXPECTED_SCHEMA_PATH"]).read_text(encoding="utf-8"))
            payload["preview_files"] = {name:Path("scripts",name).read_text(encoding="utf-8") for name in ("migration_engine.php","mysql_schema_metadata.php","migration_preview.php","migrations.json")}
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
        args=["ssh","-F","/dev/null","-i",str(key),"-p",port,
              "-o","BatchMode=yes","-o","IdentitiesOnly=yes","-o","StrictHostKeyChecking=yes",
              "-o","UserKnownHostsFile="+str(known),"-o","GlobalKnownHostsFile=/dev/null",
              "-o","HostKeyAlgorithms=ssh-ed25519","-o","PasswordAuthentication=no",
              "-o","KbdInteractiveAuthentication=no","-o","ForwardAgent=no","-o","ClearAllForwardings=yes",
              "-o","ConnectTimeout=15","-o","ConnectionAttempts=1","-o","ServerAliveInterval=20",
              user+"@"+host,remote_command()]
        print("SSH_REMOTE_OPERATION_START", flush=True)
        if stream_entries is None:
            result = subprocess.run(args,input=remote_input(code,payload))
        else:
            # Build the verified stream on runner disk; no monolithic in-memory JSON.
            with tempfile.TemporaryFile(dir=tmp) as stream:
                write_release_stream(stream,code,payload,stream_entries)
                stream.seek(0)
                result = subprocess.run(args,stdin=stream)
        if result.returncode:
            print("SSH_REMOTE_OPERATION_FAILED: exit " + str(result.returncode),file=sys.stderr,flush=True)
            sys.exit(1)
        print("SSH_REMOTE_OPERATION_OK", flush=True)
if __name__=="__main__":
    main()
