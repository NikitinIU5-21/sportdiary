#!/usr/bin/env python3
"""Read-only public HTTPS checks for the domain migration; never sends credentials."""
import argparse
import ssl
import sys
import urllib.error
import urllib.request

PRIMARY = "mysportdiary.ru"
LEGACY = ("mysportdairy.ru", "mysportdiary.online")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def probe(opener, url):
    try:
        with opener.open(url, timeout=12) as response:
            return response.status, response.headers.get("Location", "")
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("Location", "")
    except (OSError, ValueError) as error:
        return None, type(error).__name__

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phase", choices=("parallel", "final"), required=True)
    args = parser.parse_args()
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    failures = []
    def check(url, status, location=None):
        actual, redirect = probe(opener, url)
        ok = actual == status and (location is None or redirect == location)
        print(("OK" if ok else "FAIL"), url, actual, redirect)
        if not ok:
            failures.append(url)
    check("https://" + PRIMARY + "/", 200)
    check("https://" + PRIMARY + "/api/state", 401)
    for host in LEGACY:
        if args.phase == "parallel" and host == LEGACY[0]:
            check("https://" + host + "/", 200)
            check("https://" + host + "/api/state", 401)
        elif args.phase == "final":
            for path in ("/", "/?domain_probe=1", "/api/state?domain_probe=1"):
                check("https://" + host + path, 301, "https://" + PRIMARY + path)
    return 1 if failures else 0

if __name__ == "__main__":
    sys.exit(main())
