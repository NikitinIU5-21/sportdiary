#!/usr/bin/env bash
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test ! -e lift-diary-private/config.php
tmp=$(mktemp -d)
pid=''
trap 'rm -f lift-diary-private/config.php; if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi; rm -rf "$tmp"' EXIT
umask 077
cat > lift-diary-private/config.php <<'PHP'
<?php return ['db_host'=>'127.0.0.1','db_name'=>'lift_fixture','db_user'=>'lift_fixture','db_password'=>'fixture-only-password','origin'=>'http://localhost:8765','require_https'=>false];
PHP
php -S localhost:8765 -t www/mysportdairy.ru scripts/onboarding-http-router.php > "$tmp/server.log" 2>&1 &
pid=$!
for i in $(seq 1 50); do
 if curl -fsS http://localhost:8765/ >/dev/null; then break; fi
 sleep 0.2
done
url=http://localhost:8765/api
request() {
 local expected=$1; shift
 local actual
 actual=$(curl -sS -o "$tmp/response" -w '%{http_code}' "$@")
 if [ "$actual" != "$expected" ]; then
  echo "Expected HTTP $expected, got $actual"; cat "$tmp/response"; cat "$tmp/server.log"; exit 1
 fi
}
request 401 "$url/gym/floor-map?gym=floor-map-fixture"
request 401 "$url/gym/floor-map/admin?gym=floor-map-fixture"
request 403 -H 'Origin: https://invalid.example' -H 'Content-Type: application/json' -d '{}' "$url/gym/floor-map/admin"
echo GYM_FLOOR_MAP_HTTP_ANONYMOUS_AND_ORIGIN_OK

request 200 -c "$tmp/admin.cookies" -H 'Origin: http://localhost:8765' -H 'Content-Type: application/json' -d '{"login":"floor-map-admin-fixture","password":"fixture-password"}' "$url/login"
request 200 -b "$tmp/admin.cookies" "$url/gym/floor-map/admin?gym=floor-map-fixture"
python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))["draftRevision"] == 10' "$tmp/response"
request 200 -b "$tmp/admin.cookies" "$url/gym/floor-map?gym=floor-map-fixture"
python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))["publication"]["revision"] == 6' "$tmp/response"
request 409 -b "$tmp/admin.cookies" -H 'Origin: http://localhost:8765' -H 'Content-Type: application/json' -d '{"gym":"floor-map-fixture","action":"createFloor","expectedRevision":8,"name":"Stale HTTP"}' "$url/gym/floor-map/admin"
request 200 -b "$tmp/admin.cookies" -H 'Origin: http://localhost:8765' -H 'Content-Type: application/json' -d '{}' "$url/logout"
request 401 -b "$tmp/admin.cookies" "$url/gym/floor-map/admin?gym=floor-map-fixture"
echo GYM_FLOOR_MAP_HTTP_ADMIN_SESSION_OK

for role in member manager foreign; do
 request 200 -c "$tmp/$role.cookies" -H 'Origin: http://localhost:8765' -H 'Content-Type: application/json' -d "{\"login\":\"floor-map-$role-fixture\",\"password\":\"fixture-password\"}" "$url/login"
done
request 200 -b "$tmp/member.cookies" "$url/gym/floor-map?gym=floor-map-fixture"
python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))["publication"]["revision"] == 6' "$tmp/response"
request 403 -b "$tmp/member.cookies" "$url/gym/floor-map/admin?gym=floor-map-fixture"
request 403 -b "$tmp/member.cookies" -H 'Origin: http://localhost:8765' -H 'Content-Type: application/json' -d '{"gym":"floor-map-fixture","action":"createFloor","expectedRevision":10,"name":"Denied"}' "$url/gym/floor-map/admin"
request 200 -b "$tmp/manager.cookies" "$url/gym/floor-map/admin?gym=floor-map-fixture"
python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))["draftRevision"] == 10' "$tmp/response"
request 403 -b "$tmp/foreign.cookies" "$url/gym/floor-map/admin?gym=floor-map-fixture"
request 403 -b "$tmp/foreign.cookies" "$url/gym/floor-map?gym=floor-map-fixture"
echo GYM_FLOOR_MAP_HTTP_CLUB_ROLES_OK

# Restore the shared fixture's pre-HTTP role state before downstream ACL tests.
php -r '
$db=new PDO("mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4","lift_fixture","fixture-only-password",[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->beginTransaction();
$logins=["floor-map-manager-fixture","floor-map-foreign-fixture"];
$db->prepare("DELETE FROM gym_club_staff WHERE account_login IN (?,?)")->execute($logins);
$db->prepare("DELETE FROM sessions WHERE login IN (?,?)")->execute($logins);
$db->prepare("DELETE FROM accounts WHERE login IN (?,?)")->execute($logins);
$db->prepare("UPDATE gym_memberships SET status=? WHERE gym_id=? AND account_login=?")->execute(["suspended","floor-map-fixture","floor-map-member-fixture"]);
$db->commit();
'
echo GYM_FLOOR_MAP_HTTP_FIXTURE_CLEANUP_OK
