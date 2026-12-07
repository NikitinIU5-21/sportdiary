"""Import only the reviewed, content-addressed wardrobe asset bundle into the feature branch."""
import hashlib
import pathlib
import re
import stat
import sys
import zipfile

ROOT=pathlib.Path.cwd()
PREFIX="www/mysportdairy.ru/avatar/wardrobe/"
PRIVATE="lift-diary-private/wardrobe-contract.json"
EXPECTED_SHA="5aef358c2483cba9307bbb49afb959b299554ea8a33c0f586f22281df09a3127"
archive=pathlib.Path(sys.argv[1])
h=hashlib.sha256()
with archive.open("rb") as f:
    for block in iter(lambda:f.read(1024*1024),b""):
        h.update(block)
if h.hexdigest()!=EXPECTED_SHA:
    raise RuntimeError("Archive SHA-256 mismatch")
with zipfile.ZipFile(archive) as z:
    entries=z.infolist()
    assert len(entries)==464 and sum(x.file_size for x in entries)==287802907
    seen=set()
    for entry in entries:
        name=entry.filename
        p=pathlib.PurePosixPath(name)
        if (entry.is_dir() or p.is_absolute() or str(p)!=name or ".." in p.parts
                or name in seen or stat.S_ISLNK(entry.external_attr>>16)
                or not (name.startswith(PREFIX) or name==PRIVATE)
                or p.suffix not in {".js",".json",".html",".txt",".glb",".bin",".webp",".png",".jpg"}
                or not all(re.fullmatch(r"[a-zA-Z0-9_.-]+",part) for part in p.parts)):
            raise RuntimeError("Unexpected archive member")
        target=ROOT.joinpath(*p.parts)
        if target.exists() or any(q.is_symlink() for q in target.parents):
            raise RuntimeError("Import would overwrite existing file")
        seen.add(name)
    if PRIVATE not in seen or PREFIX+"viewer/index.html" not in seen:
        raise RuntimeError("Incomplete wardrobe archive")
    for entry in entries:
        p=ROOT/entry.filename;p.parent.mkdir(parents=True,exist_ok=True)
        with z.open(entry) as src,p.open("xb") as dst:
            for block in iter(lambda:src.read(1024*1024),b""):dst.write(block)
print("AVATAR_ASSET_IMPORT_OK",len(seen))
