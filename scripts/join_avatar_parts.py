"""Reassemble the exact reviewed Stage 30 archive; never import unchecked bytes."""
import hashlib
from pathlib import Path
import sys

source, output = map(Path, sys.argv[1:])
names = [f"Lift-Avatar-Stage30-Web.{i:03d}" for i in range(1, 19)]
expected_size = 187359329
chunk_size = 10485760
expected_hash = "5aef358c2483cba9307bbb49afb959b299554ea8a33c0f586f22281df09a3127"
if {p.name for p in source.iterdir()} != set(names):
    raise RuntimeError("Expected exactly 18 named archive parts")
for i, name in enumerate(names):
    p = source / name
    size = chunk_size if i < 17 else expected_size - 17 * chunk_size
    if not p.is_file() or p.is_symlink() or p.stat().st_size != size:
        raise RuntimeError("Invalid archive part: " + name)
h = hashlib.sha256()
with output.open("xb") as dst:
    for name in names:
        with (source / name).open("rb") as src:
            for block in iter(lambda: src.read(1024 * 1024), b""):
                h.update(block)
                dst.write(block)
if output.stat().st_size != expected_size or h.hexdigest() != expected_hash:
    output.unlink()
    raise RuntimeError("Archive SHA-256 or size mismatch")
print("AVATAR_ARCHIVE_REASSEMBLED_OK")
