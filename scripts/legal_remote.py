import json,sys,os,subprocess
from pathlib import Path
json.loads(sys.stdin.readline())
os.umask(0o077)
dest=Path.home()/'www/mysportdairy.ru/legal'
if dest.is_symlink() or (dest.exists() and any(dest.iterdir())):raise RuntimeError('Existing legal content')
key=Path.home()/'.msd-legal-20261215.pem'
if not key.exists():
    subprocess.run(['openssl','genrsa','-out',str(key),'3072'],check=True,stderr=subprocess.DEVNULL)
subprocess.run(['openssl','rsa','-in',str(key),'-pubout'],check=True)
