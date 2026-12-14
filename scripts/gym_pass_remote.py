import sys,json,tempfile,shutil,urllib.request,uuid
from pathlib import Path
data=json.loads(sys.stdin.readline())
root=Path.home()/'www/mysportdairy.ru'
backup=Path(tempfile.mkdtemp(prefix='.gym-pass-',dir=Path.home()))
if list(data)!=['gym.js','app.js','index.html','sw.js']:raise ValueError('Unexpected files')
for name,(before,after) in data.items():
    p=root/name
    if p.is_symlink() or p.read_bytes()!=before.encode():raise RuntimeError('Baseline mismatch '+name)
    shutil.copy2(p,backup/name)
def replace(name,value):
    stage=backup/'stage'
    stage.write_bytes(value.encode())
    stage.chmod((backup/name).stat().st_mode & 0o777)
    stage.replace(root/name)
try:
    for name,pair in data.items():replace(name,pair[1])
    for name,pair in data.items():
        with urllib.request.urlopen('https://mysportdiary.ru/'+name+'?check='+uuid.uuid4().hex,timeout=12) as res:
            if res.read()!=pair[1].encode():raise RuntimeError('Verification failed '+name)
    print('GYM_PASS_LIVE')
except BaseException:
    for name,pair in data.items():replace(name,pair[0])
    raise
