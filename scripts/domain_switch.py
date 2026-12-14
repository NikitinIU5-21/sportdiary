from pathlib import Path
import sys,json,os,tempfile,shutil,uuid,urllib.request as http,urllib.error
data=json.loads(sys.stdin.readline())
home=Path.home()
old=home/'www/mysportdairy.ru'
new=home/'www/mysportdiary.ru'
def require(ok,msg):
    if not ok: raise RuntimeError(msg)
for name,(before,after) in data.items():
    require((old/name).read_text()==before,'Baseline mismatch '+name)
require(not new.is_symlink() and 'https://mysportdairy.ru' in (new/'.htaccess').read_text(),'Unexpected domain directory')
backup=Path(tempfile.mkdtemp(prefix='.domain-backup-',dir=home))
for name in data: shutil.copy2(old/name,backup/name)
def replace(name,value):
    temp=backup/'stage'
    temp.write_text(value)
    temp.chmod((backup/name).stat().st_mode & 0o777)
    temp.replace(old/name)
class Direct(http.HTTPRedirectHandler):
    def redirect_request(self,*args): return None
def check(host,path,status,location=None,origin=None):
    url='https://'+host+path
    req=http.Request(url,data=b'{' if origin else None,headers={'Origin':'https://'+origin} if origin else {})
    try: r=http.build_opener(Direct()).open(req,timeout=12)
    except urllib.error.HTTPError as e: r=e
    print(host,path,r.status,flush=True)
    require(r.status==status and (not location or r.headers.get('Location')==location),'routing failed')
    if status==200: require(b'app.js' in r.read(100000),'missing app')
    if status==401: require('error' in json.load(r),'missing API')
    r.close()
a='mysportdairy.ru'
b='mysportdiary.ru'
q='/?check='+uuid.uuid4().hex
check(a,q,200)
check(b,q,302,'https://'+a+q)
try:
    replace('api.php',data['api.php'][1])
    new.rename(backup/'previous')
    new.symlink_to(old,target_is_directory=True)
    check(b,q,200)
    check(b,'/api/state',401)
    check(b,'/api/state',400,origin=b)
    check(b,'/api/state',403,origin=a)
    replace('.htaccess',data['.htaccess'][1])
    check(a,q,302,'https://'+b+q)
    check(b,q,200)
    check(b,'/api/state',401)
    check(a,'/api/state',401)
except BaseException:
    replace('.htaccess',data['.htaccess'][0])
    if new.is_symlink(): new.unlink()
    if (backup/'previous').exists(): (backup/'previous').rename(new)
    replace('api.php',data['api.php'][0])
    print('ROLLED BACK')
    raise
print('ROUTING OK')
