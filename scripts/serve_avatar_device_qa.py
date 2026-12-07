"""Serve ONLY the isolated QA package, on a private IPv4 LAN, with no writes."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import ipaddress
import argparse

parser=argparse.ArgumentParser(description="Lift Diary isolated LAN device test")
parser.add_argument("--ip",required=True,help="Private LAN IPv4 address of this PC")
parser.add_argument("--port",default=8766,type=int)
args=parser.parse_args()
ip=ipaddress.ip_address(args.ip)
allowed=any(ip in ipaddress.ip_network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16"))
if ip.version!=4 or not allowed or not 1024<=args.port<=65535:
    parser.error("Use a private LAN IPv4 and nonprivileged port")
root=Path(__file__).resolve().parent
if not (root/"index.html").is_file() or not (root/"avatar"/"wardrobe"/"catalog.json").is_file():
    parser.error("Extract the entire isolated QA artifact first")

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):
        super().__init__(*a,directory=str(root),**kw)
    def list_directory(self,path):
        self.send_error(404)
    def translate_path(self,path):
        p=Path(super().translate_path(path)).resolve()
        if root not in p.parents and p!=root:
            return str(root/"__not_found__")
        rel=p.relative_to(root)
        if rel.parts and rel.parts[0] not in ("avatar","index.html"):
            return str(root/"__not_found__")
        return str(p)
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'")
        super().end_headers()

httpd=ThreadingHTTPServer((str(ip),args.port),Handler)
print(f"Open on phone on same Wi-Fi: http://{ip}:{args.port}/",flush=True)
print("Local isolated QA only. Do not expose port to Internet. Ctrl+C stops.",flush=True)
try:
    httpd.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    httpd.server_close()
