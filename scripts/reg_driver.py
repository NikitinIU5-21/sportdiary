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
def remote_command():
    return "python3 -c " + shlex.quote(BOOTSTRAP)
def remote_input(code, payload):
    return base64.b64encode(code.encode("utf-8")) + b"\n" + json.dumps(payload).encode("utf-8") + b"\n"
def main():
    if os.environ.get("GITHUB_REF") != "refs/heads/main":
        raise RuntimeError("Main branch required")
    operation = os.environ["OPERATION"]
    if operation not in {"backup","deploy","rollback"}:
        raise RuntimeError("Invalid operation")
    if os.environ.get("HOST_KEY_VERIFIED") != "true":
        raise RuntimeError("Confirm REG.RU's official external host fingerprint before use")
    payload = {"operation":operation,"apply":os.environ.get("APPLY") == "true"}
    if operation == "deploy":
        baseline = os.environ["BASELINE"]
        target = git("rev-parse","HEAD").decode().strip()
        if not re.fullmatch("[0-9a-f]{40}",baseline) or target != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Full baseline SHA and current main checkout required")
        subprocess.run(["git","merge-base","--is-ancestor",baseline,target],check=True)
        old,new = tree(baseline),tree(target)
        a,b = manifest(old),manifest(new)
        payload.update(baseline_commit=baseline,target_commit=target,baseline=a,target=b,
            blobs={p:base64.b64encode(content(oid)).decode() for p,oid in new.items() if a.get(p)!=b[p]})
    elif operation == "rollback":
        payload["backup_id"] = os.environ["BACKUP_ID"]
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
        result = subprocess.run(args,input=remote_input(code,payload))
        if result.returncode:
            print("SSH_REMOTE_OPERATION_FAILED: exit " + str(result.returncode),file=sys.stderr,flush=True)
            sys.exit(1)
        print("SSH_REMOTE_OPERATION_OK", flush=True)
if __name__=="__main__":
    main()
