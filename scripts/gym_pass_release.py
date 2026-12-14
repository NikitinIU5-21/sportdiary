import re, os, tempfile, subprocess, sys
from pathlib import Path
from reg_driver import remote_command, remote_input
def run():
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
        args=["ssh","-T","-F","/dev/null","-i",str(key),"-p",port,
              "-o","BatchMode=yes","-o","IdentitiesOnly=yes","-o","StrictHostKeyChecking=yes",
              "-o","UserKnownHostsFile="+str(known),"-o","GlobalKnownHostsFile=/dev/null",
              "-o","HostKeyAlgorithms=ssh-ed25519","-o","PasswordAuthentication=no",
              "-o","KbdInteractiveAuthentication=no","-o","ForwardAgent=no","-o","ClearAllForwardings=yes",
              "-o","ConnectTimeout=15","-o","ConnectionAttempts=1","-o","ServerAliveInterval=20","-o","ServerAliveCountMax=3",
              user+"@"+host,remote_command()]
        names=['gym.js','app.js','index.html','sw.js']
        root='www/mysportdairy.ru/'
        payload={n:[subprocess.check_output(['git','show','0129d39cd48f548cc20ae2252a3e3afa2dde1277:'+root+n]).decode(),Path(root+n).read_text()] for n in names}
        subprocess.run(args,input=remote_input(Path('scripts/gym_pass_remote.py').read_text(),payload),check=True,timeout=300)
run()
