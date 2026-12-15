import json,sys,os,subprocess,hashlib,base64,tempfile,urllib.request,uuid
from pathlib import Path
data=json.loads(sys.stdin.readline())
os.umask(0o077)
dest=Path.home()/'www/mysportdairy.ru/legal'
if dest.is_symlink() or (dest.exists() and any(dest.iterdir())):raise RuntimeError('Existing legal content')
key=Path.home()/'.msd-legal-20261215.pem'
fields=json.loads(subprocess.check_output(['openssl','pkeyutl','-decrypt','-inkey',str(key),'-pkeyopt','rsa_padding_mode:oaep','-pkeyopt','rsa_oaep_md:sha256'],input=base64.b64decode(data['sealed'])))
if set(data['pages'])!={'terms.html','privacy.html','consent.html','oauth.html'}:raise ValueError('Unexpected files')
stage=Path(tempfile.mkdtemp(dir=Path.home(),prefix='.legal-release-'))
def verify(name,content):
    if hashlib.sha256(content).hexdigest()!=data['expected'][name]:raise RuntimeError('Mismatch '+name)
for name,template in data['pages'].items():
    for i,field in enumerate(fields):template=template.replace('{{FIELD'+str(i)+'}}',field)
    verify(name,template.encode())
    (stage/name).write_bytes(template.encode())
    (stage/name).chmod(0o644)
stage.chmod(0o755)
stage.replace(dest)
try:
    for name in data['pages']:
        with urllib.request.urlopen('https://mysportdiary.ru/legal/'+name+'?check='+uuid.uuid4().hex,timeout=12) as res:
            verify(name,res.read())
    with urllib.request.urlopen('https://mysportdiary.ru/api/registration',timeout=12) as res:
        if json.load(res).get('enabled') is not False:raise RuntimeError('Registration flag changed')
except BaseException:
    dest.rename(stage)
    stage.chmod(0o700)
    raise
key.unlink()
print('LEGAL_LIVE_OK')
