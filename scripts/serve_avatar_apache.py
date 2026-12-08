#!/usr/bin/env python3
"""Start a real Apache instance for integration tests, with production .htaccess."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

root=Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix="lift-apache-") as tmp:
    config=Path(tmp)/"httpd.conf"
    config.write_text(f'''
ServerRoot "{tmp}"
ServerName 127.0.0.1
Listen 127.0.0.1:8766
PidFile "{tmp}/httpd.pid"
ErrorLog /dev/stderr
LogLevel warn
LoadModule mpm_event_module /usr/lib/apache2/modules/mod_mpm_event.so
LoadModule authz_core_module /usr/lib/apache2/modules/mod_authz_core.so
LoadModule headers_module /usr/lib/apache2/modules/mod_headers.so
LoadModule rewrite_module /usr/lib/apache2/modules/mod_rewrite.so
LoadModule dir_module /usr/lib/apache2/modules/mod_dir.so
LoadModule mime_module /usr/lib/apache2/modules/mod_mime.so
TypesConfig /etc/mime.types
DocumentRoot "{root}"
RequestHeader set X-Forwarded-Proto "https" early
<Directory "{root}">
    AllowOverride All
    Require all granted
</Directory>
''',encoding="utf-8")
    # exec-free wrapper remains alive to clean up its temporary config.
    p=subprocess.Popen(["/usr/sbin/apache2","-f",str(config),"-DFOREGROUND"])
    try:sys.exit(p.wait())
    finally:
        if p.poll() is None:p.terminate()
