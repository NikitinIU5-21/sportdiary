"""Real SQL-only backup and restore, strictly inside the disposable CI MySQL service."""
import os
from pathlib import Path
import re
import subprocess
import tempfile
from unittest.mock import patch

import reg_remote as remote

def main():
    container=os.environ["MYSQL_CONTAINER"]
    if not re.fullmatch(r"[a-f0-9]{64}",container):
        raise RuntimeError("Expected disposable Docker service ID")
    command=["docker","exec","-i","-e","MYSQL_PWD=fixture-root-password",container]
    def mysql(*args,input=None):
        return subprocess.run(command+["mysql","-uroot",*args],input=input,stdout=subprocess.PIPE,check=True).stdout
    # Isolated fixture schema; no production host/config/network arguments.
    mysql("-e","CREATE DATABASE backup_lifecycle_fixture; USE backup_lifecycle_fixture; CREATE TABLE sample(id INT PRIMARY KEY, label VARCHAR(50)); INSERT INTO sample VALUES (1,'synthetic'),(2,'restore');")
    expected=mysql("--batch","--skip-column-names","-e","SELECT * FROM backup_lifecycle_fixture.sample ORDER BY id")
    with tempfile.TemporaryDirectory() as tmp:
        home=Path(tmp)
        store=remote.private_root(home)
        def dump(_home,out):
            with out.open("xb") as f:
                subprocess.run(command+["mysqldump","-uroot","--single-transaction","--quick","--no-tablespaces",
                                        "--hex-blob","--triggers","--routines","--events","--databases","backup_lifecycle_fixture"],
                               stdout=f,check=True)
        with patch.object(remote,"db_dump",side_effect=dump):
            dest=remote.backup(home,store,"database")
        remote.verify_restore(home,store,{"backup_id":dest.name})
        mysql("-e","DROP DATABASE backup_lifecycle_fixture")
        mysql(input=(dest/"database.sql").read_bytes())
        assert mysql("--batch","--skip-column-names","-e","SELECT * FROM backup_lifecycle_fixture.sample ORDER BY id")==expected
        mysql("-e","DROP DATABASE backup_lifecycle_fixture")
    print("SYNTHETIC_SQL_ONLY_RESTORE_OK")

if __name__=="__main__":
    main()
