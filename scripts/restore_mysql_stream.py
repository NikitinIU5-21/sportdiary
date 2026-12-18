#!/usr/bin/env python3
"""Import a streamed REG.RU SQL backup into the disposable Actions MySQL service.

The SQL dump is accepted only on stdin. It is never written to disk, printed,
uploaded as an artifact, or included in diagnostics.
"""
import os
import re
import subprocess
import sys


def run_mysql(container, args, *, input_bytes=None, stream=None):
    command = ["docker", "exec", "-i", container, "mysql", "--binary-mode=1",
               "--protocol=socket", "-uroot", *args]
    env = os.environ.copy()
    env["MYSQL_PWD"] = env.pop("RESTORE_MYSQL_ROOT_PASSWORD", "")
    if not env["MYSQL_PWD"]:
        raise RuntimeError("Restore service credentials unavailable")
    return subprocess.run(command, input=input_bytes, stdin=stream,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          env=env, check=True, timeout=1800)


def main():
    if len(sys.argv) != 3:
        raise RuntimeError("Usage: restore_mysql_stream.py CONTAINER_ID DATABASE")
    container, database = sys.argv[1:]
    if not re.fullmatch(r"[a-f0-9]{12,64}", container):
        raise RuntimeError("Invalid MySQL service container identifier")
    if not re.fullmatch(r"[A-Za-z0-9_$-]{1,64}", database) or database.startswith("-"):
        raise RuntimeError("Invalid restored database identifier")
    # mysql reads the dump directly from this process' stdin; no temporary dump.
    run_mysql(container, ["--force"], stream=sys.stdin.buffer)
    result = run_mysql(container, ["--batch", "--skip-column-names",
        "--execute=SELECT COUNT(*) FROM information_schema.TABLES "
        "WHERE TABLE_SCHEMA='" + database + "' AND TABLE_TYPE='BASE TABLE'"])
    raw = result.stdout.strip()
    if not raw.isdigit() or int(raw) < 1:
        raise RuntimeError("Restored database has no base tables")
    print("RUNNER_DATABASE_RESTORE_VERIFIED")
    print("RESTORED_DATABASE_TABLES=" + raw.decode("ascii"))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Never forward mysql stderr or SQL content.
        message = str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__
        print("RESTORE_FAILED: " + message, file=sys.stderr)
        sys.exit(1)
