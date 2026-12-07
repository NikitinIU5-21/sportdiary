import base64
import hashlib
import json
from pathlib import Path
import tempfile
import subprocess
import sys
import reg_driver as d
import unittest
from unittest.mock import patch
import reg_remote as r

def h(b):
    return hashlib.sha256(b).hexdigest()

class Operations(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home=Path(self.temp.name)
        for root in r.ROOTS:
            (self.home/root).mkdir(parents=True)
        self.store=r.private_root(self.home)
        self.name=r.ROOTS[0]+"/app.js"
        self.path=self.home/self.name
        self.path.write_bytes(b"old")
        self.added=r.ROOTS[0]+"/new.js"
        self.payload={"baseline_commit":"a"*40,"target_commit":"b"*40,
                      "baseline":{self.name:h(b"old")},
                      "target":{self.name:h(b"new"),self.added:h(b"added")},
                      "blobs":{self.name:base64.b64encode(b"new").decode(),self.added:base64.b64encode(b"added").decode()},
                      "apply":False}
    def fake_backup(self,*args):
        p=self.store/"20261207T000000Z-abcdef123456"
        p.mkdir()
        for name in ("files.tar.gz","database.sql"):
            (p/name).write_bytes(b"fixture")
        r.write_json(p/"checksums.json",{n:r.digest(p/n) for n in ("files.tar.gz","database.sql")})
        return p
    def test_backup_without_manual_confirmation_uses_strict_ssh(self):
        env = {"GITHUB_REF":"refs/heads/main","OPERATION":"backup",
               "SSH_HOST":"example.invalid","SSH_PORT":"22","SSH_USER":"fixture",
               "SSH_PRIVATE_KEY":"fixture-key","SSH_KNOWN_HOSTS":"fixture-host-key"}
        with patch.dict(d.os.environ,env,clear=True), patch.object(d.subprocess,"run") as run:
            run.return_value.returncode = 0
            d.main()
            args = run.call_args.args[0]
            self.assertIn("StrictHostKeyChecking=yes",args)
            self.assertTrue(any(x.startswith("UserKnownHostsFile=") for x in args))
            self.assertIn("GlobalKnownHostsFile=/dev/null",args)
            self.assertIn("PasswordAuthentication=no",args)
            payload = json.loads(run.call_args.kwargs["input"].splitlines()[1])
            self.assertEqual(payload["operation"],"backup")
            self.assertFalse(payload["apply"])
    def test_backup_without_pinned_key_is_rejected(self):
        env = {"GITHUB_REF":"refs/heads/main","OPERATION":"backup",
               "SSH_HOST":"example.invalid","SSH_PORT":"22","SSH_USER":"fixture",
               "SSH_PRIVATE_KEY":"fixture-key","SSH_KNOWN_HOSTS":""}
        with patch.dict(d.os.environ,env,clear=True), patch.object(d.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"Missing connection secret"):
                d.main()
            run.assert_not_called()
    def test_ssh_stream_transport(self):
        code = "import json,sys; print(json.load(sys.stdin)['marker'])\n# " + "x" * 25000
        payload = {"marker":"transport_ok"}
        result = subprocess.run([sys.executable,"-c",d.BOOTSTRAP],
            input=d.remote_input(code,payload),stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
        self.assertIn(b"REMOTE_PYTHON_STARTED",result.stdout)
        self.assertIn(b"transport_ok",result.stdout)
        self.assertLess(len(d.remote_command()),2048)
    def test_select_python_without_consuming_payload(self):
        result = subprocess.run(["sh","-c",d.remote_command(("/nonexistent/python",sys.executable))],
            input=d.remote_input("import json,sys; print(json.load(sys.stdin)['marker'])",{"marker":"selected_ok"}),
            stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
        self.assertIn(b"PYTHON_CANDIDATE=",result.stdout)
        self.assertIn(b"REMOTE_PYTHON_STARTED",result.stdout)
        self.assertIn(b"selected_ok",result.stdout)
    def test_missing_python_fails_closed(self):
        result = subprocess.run(["sh","-c",d.remote_command(("/nonexistent/python",))],
            input=b"unused",stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        self.assertNotEqual(result.returncode,0)
        self.assertIn(b"NO_SUPPORTED_PYTHON",result.stderr)
        self.assertNotIn(b"REMOTE_PYTHON_STARTED",result.stdout)
    def test_streaming_checksum(self):
        data = bytes(range(256)) * 10000
        self.path.write_bytes(data)
        self.assertEqual(r.digest(self.path), h(data))
        self.path.write_bytes(b"")
        self.assertEqual(r.digest(self.path), h(b""))
    def test_preview(self):
        r.deploy(self.home,self.store,self.payload)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
        self.assertIsNone(r.active(self.store))
    def test_drift(self):
        self.path.write_bytes(b"changed externally")
        with self.assertRaisesRegex(RuntimeError,"Baseline differs"):
            r.plan(self.home,self.payload)
    def test_deletion(self):
        self.payload["target"].pop(self.name)
        with self.assertRaisesRegex(RuntimeError,"Deletion"):
            r.plan(self.home,self.payload)
    def test_config(self):
        with self.assertRaises(RuntimeError):
            r.allowed("lift-diary-private/config.php")
    def test_symlink(self):
        (self.home/self.added).symlink_to(self.path)
        with self.assertRaisesRegex(RuntimeError,"Symlink"):
            r.plan(self.home,self.payload)
    def test_migration(self):
        name=r.ROOTS[1]+"/update.sql"
        self.payload["target"][name]=h(b"sql")
        with self.assertRaisesRegex(RuntimeError,"Manual review"):
            r.plan(self.home,self.payload)
    def test_deploy_rollback(self):
        self.payload["apply"]=True
        with patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,self.payload)
            self.assertEqual(self.path.read_bytes(),b"new")
            self.assertEqual((self.home/self.added).read_bytes(),b"added")
            r.rollback(self.home,self.store,{"backup_id":r.active(self.store).name,"apply":True})
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
    def test_health_failure_rolls_back(self):
        self.payload["apply"]=True
        with patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health",side_effect=[None,RuntimeError("test")]):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):
                r.deploy(self.home,self.store,self.payload)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
    def test_backup_failure_no_write(self):
        self.payload["apply"]=True
        with patch.object(r,"health"),patch.object(r,"backup",side_effect=RuntimeError("dump failed")):
            with self.assertRaisesRegex(RuntimeError,"dump failed"):
                r.deploy(self.home,self.store,self.payload)
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_rollback_conflict(self):
        self.payload["apply"]=True
        with patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,self.payload)
            self.path.write_bytes(b"external")
            with self.assertRaisesRegex(RuntimeError,"Rollback conflict"):
                r.rollback(self.home,self.store,{"backup_id":r.active(self.store).name,"apply":True})
        self.assertEqual(self.path.read_bytes(),b"external")
        self.assertTrue((self.home/self.added).exists())
    def test_verify_restore_files_and_sql_markers(self):
        dump=b"-- MySQL dump\n-- Dump completed on 2026-12-07\n"
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(dump)):
            dest=r.backup(self.home,self.store)
        r.verify_restore(self.home,self.store,{"backup_id":dest.name,"baseline":{self.name:h(b"old")}})
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse(any(self.store.glob(".restore-check-*")))
    def test_verify_restore_rejects_mismatch(self):
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(b"fixture")):
            dest=r.backup(self.home,self.store)
        with self.assertRaisesRegex(RuntimeError,"differ from baseline"):
            r.verify_restore(self.home,self.store,{"backup_id":dest.name,"baseline":{self.name:h(b"different")}})
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse(any(self.store.glob(".restore-check-*")))
    def test_verify_restore_rejects_symlink(self):
        (self.home/r.ROOTS[1]/"unsafe-link").symlink_to(self.path)
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(b"fixture")):
            dest=r.backup(self.home,self.store)
        with self.assertRaisesRegex(RuntimeError,"unsupported link"):
            r.verify_restore(self.home,self.store,{"backup_id":dest.name,"baseline":{self.name:h(b"old")}})
        self.assertFalse(any(self.store.glob(".restore-check-*")))
    def test_schema_contract_metadata(self):
        r.check_schema({"accounts":["login","hash"]},[["accounts","InnoDB","login"],["accounts","InnoDB","hash"],["other","InnoDB","data"]])
    def test_schema_contract_rejects_missing_column(self):
        with self.assertRaisesRegex(RuntimeError,"Schema contract mismatch"):
            r.check_schema({"accounts":["login","hash"]},[["accounts","InnoDB","login"]])
    def test_schema_contract_rejects_wrong_engine(self):
        with self.assertRaisesRegex(RuntimeError,"Schema contract mismatch"):
            r.check_schema({"accounts":["login"]},[["accounts","MyISAM","login"]])
    def test_schema_contract_rejects_missing_table(self):
        with self.assertRaisesRegex(RuntimeError,"Schema contract mismatch"):
            r.check_schema({"accounts":["login"]},[])
    def test_detailed_metadata_equivalent_constraint_names(self):
        a={"columns":[["accounts","login","varchar(48)","NO","ascii","ascii_bin",""]],
           "indexes":[["accounts","PRIMARY","0","1","login","0","A","BTREE","YES"]],
           "foreign_keys":[["accounts","old_fk","1","login","other","login","1","RESTRICT","CASCADE"]]}
        b=json.loads(json.dumps(a))
        b["foreign_keys"][0][1]="new_fk"
        r.compare_metadata(a,b,{"accounts":["login"]})
    def test_detailed_metadata_rejects_type_drift(self):
        a={"columns":[["accounts","login","varchar(48)","NO","ascii","ascii_bin",""]],"indexes":[],"foreign_keys":[]}
        b=json.loads(json.dumps(a))
        b["columns"][0][2]="varchar(20)"
        with self.assertRaisesRegex(RuntimeError,"Detailed schema mismatch"):
            r.compare_metadata(a,b,{"accounts":["login"]})
    def test_detailed_metadata_rejects_missing_index(self):
        a={"columns":[["accounts","login","varchar(48)","NO","ascii","ascii_bin",""]],
           "indexes":[["accounts","PRIMARY","0","1","login","0","A","BTREE","YES"]],"foreign_keys":[]}
        b=json.loads(json.dumps(a)); b["indexes"]=[]
        with self.assertRaisesRegex(RuntimeError,"Detailed schema mismatch"):
            r.compare_metadata(a,b,{"accounts":["login"]})
    def test_migration_preview_refuses_apply(self):
        with patch.object(r,"plan") as plan:
            with self.assertRaisesRegex(RuntimeError,"apply is disabled"):
                r.migration_preview(self.home,self.store,{"apply":True})
            plan.assert_not_called()
    def test_migration_release_requires_ack(self):
        with patch.object(r,"migration_preflight") as pre:
            with self.assertRaisesRegex(RuntimeError,"acknowledgement"):
                r.migration_release(self.home,self.store,{"apply":True})
            pre.assert_not_called()
    def test_migration_release_preview_has_no_writes(self):
        with patch.object(r,"migration_preflight",return_value=["202612080001_test"]),patch.object(r,"backup") as backup,patch.object(r,"deploy") as deploy:
            r.migration_release(self.home,self.store,{"apply":False})
            backup.assert_not_called()
            deploy.assert_not_called()
    def test_migration_release_failure_blocks_deploy(self):
        self.payload.update(apply=True,restore_risk_accepted=True)
        with patch.object(r,"migration_preflight",return_value=["202612080001_test"]),patch.object(r,"health"),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"migration_call",side_effect=RuntimeError("test DDL failure")):
            with self.assertRaisesRegex(RuntimeError,"test DDL failure"):
                r.migration_release(self.home,self.store,self.payload)
        self.assertTrue((self.store/"migration-block.json").is_file())
        with self.assertRaisesRegex(RuntimeError,"manual reconciliation"):
            r.deploy(self.home,self.store,self.payload)
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_migration_release_success_then_file_deploy(self):
        self.payload.update(apply=True,restore_risk_accepted=True)
        with patch.object(r,"migration_preflight",side_effect=[["202612080001_test"],["202612080001_test"],[]]),patch.object(r,"health"),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"migration_call",return_value=[]),patch.object(r,"deploy") as deploy:
            r.migration_release(self.home,self.store,self.payload)
            deploy.assert_called_once_with(self.home,self.store,self.payload)
        self.assertFalse((self.store/"migration-block.json").exists())
    def test_migration_release_backup_failure_no_ddl(self):
        self.payload.update(apply=True,restore_risk_accepted=True)
        with patch.object(r,"migration_preflight",return_value=["202612080001_test"]),patch.object(r,"health"),patch.object(r,"backup",side_effect=RuntimeError("backup failed")),patch.object(r,"migration_call") as call:
            with self.assertRaisesRegex(RuntimeError,"backup failed"):
                r.migration_release(self.home,self.store,self.payload)
            call.assert_not_called()
    def test_actual_file_archive(self):
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(b"fixture database dump")):
            dest=r.backup(self.home,self.store)
            r.verify_backup(dest)
            with r.tarfile.open(dest/"files.tar.gz") as t:
                self.assertEqual(t.extractfile(self.name).read(),b"old")
            (dest/"database.sql").write_bytes(b"tampered")
            with self.assertRaisesRegex(RuntimeError,"checksum mismatch"):
                r.verify_backup(dest)
if __name__=="__main__":
    unittest.main()
