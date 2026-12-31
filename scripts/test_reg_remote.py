import base64
import hashlib
import io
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
    def test_release_file_allowlist_accepts_mjs_and_keeps_unknown_extensions_rejected(self):
        root=Path(__file__).resolve().parents[1]
        source=(root/"scripts/reg_remote.py").read_text(encoding="utf-8")
        self.assertIn('".mjs"',source)
        self.assertIn('"Manual review required for "',source)
        self.assertNotIn('".map"',source)

    def test_club_access_release_uses_confirmed_production_baseline_and_reviewed_app_tree(self):
        self.assertEqual(d.CLUB_ACCESS_REVIEWED_TREES["c1f926c77b28984699f59168b5bd98ab507282ca"], "ab4fc2e8dac6283dda61184ce5d199b4c82e8238")

    def test_club_access_schema_apply_requires_matching_preview_confirmation_and_backup(self):
        root=Path(__file__).resolve().parents[1]
        preview=(root/".github/workflows/reg-gym-club-access-preview.yml").read_text(encoding="utf-8")
        apply=(root/".github/workflows/reg-gym-club-access-schema-apply.yml").read_text(encoding="utf-8")
        self.assertIn("run-name: Club access schema preview ${{ inputs.baseline }}",preview)
        for marker in ("preview_run_id:","APPLY CLUB ACCESS SCHEMA",
                       '.head_sha == $sha','.path == ".github/workflows/reg-gym-club-access-preview.yml"',
                       '.display_title == ("Club access schema preview " + $baseline)',
                       "OPERATION: gym_club_access_schema","APPLY: 'true'",
                       "VERIFIED_BACKUP_ID=","GYM_CLUB_ACCESS_SCHEMA_APPLY_OK"):
            self.assertIn(marker,apply)
        # The post-apply preview is READY as well. Choose the success marker,
        # not READY itself, to distinguish a real migration from a no-op.
        self.assertIn("if grep -Fxq 'GYM_CLUB_ACCESS_SCHEMA_APPLY_OK'",apply)
        self.assertNotIn("if grep -Fxq 'GYM_CLUB_ACCESS_SCHEMA_STATE=READY'",apply)
        self.assertIn("GYM_CLUB_ACCESS_ALREADY_READY",apply)

    def test_regular_deploy_checks_applied_onboarding_migration_before_preview_and_apply(self):
        p={**self.payload,"operation":"deploy"}
        events=[]
        def migration(home,store,payload,apply):
            self.assertFalse(apply)
            events.append("migration_preview")
            return "READY"
        with patch.object(r,"run_onboarding_migration",side_effect=migration),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
            self.assertEqual(events,["migration_preview"])
            self.assertEqual(self.path.read_bytes(),b"old")
            events.clear()
            p["apply"]=True
            with patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()):
                r.deploy(self.home,self.store,p)
            self.assertEqual(events,["migration_preview","migration_preview"])
        self.assertEqual(self.path.read_bytes(),b"new")
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"deployed")

    def test_regular_deploy_refuses_pending_onboarding_migration_before_backup(self):
        p={**self.payload,"operation":"deploy","apply":True}
        calls=[]
        def pending(*args):
            calls.append("preview")
            raise RuntimeError("pending migration")
        with patch.object(r,"run_onboarding_migration",side_effect=pending),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaises(RuntimeError):
                r.deploy(self.home,self.store,p)
        self.assertEqual(calls,["preview"])
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertIsNone(r.active(self.store))

    def test_driver_allows_only_the_reviewed_migration_manifest_for_regular_deploy(self):
        expected=[{"id":"202612130001_onboarding_data","table":"accounts","column":"onboarding_data","type":"JSON"}]
        self.assertEqual(d.validate_release_migrations("deploy",expected),expected)
        self.assertEqual(d.validate_release_migrations("gym_release",[]),[])
        with self.assertRaises(RuntimeError):
            d.validate_release_migrations("gym_release",expected)
        for invalid in ([],[{"id":"other_migration"}],None):
            with self.assertRaises(RuntimeError):
                d.validate_release_migrations("deploy",invalid)

    def equipment_compatibility_preview_payload(self):
        names=r.EQUIPMENT_COMPATIBILITY_BUNDLE
        source_root=Path(__file__).resolve().parents[1]/"lift-diary-private"
        files={name:(source_root/name).read_text(encoding="utf-8") for name in names}
        baseline={}
        target={}
        # These support files already exist on production and must remain byte-identical.
        for name in ("storage.php","validation.php","gym.php"):
            path=r.ROOTS[1]+"/"+name
            data=files[name].encode()
            baseline[path]=h(data);target[path]=h(data)
        # Exact reviewed existing files changed by this schema-only source commit.
        for name in ("account-purge-fk-contract.json","account-purge.php"):
            path=r.ROOTS[1]+"/"+name
            old=b"old reviewed production source"
            baseline[path]=h(old);target[path]=h(b"new reviewed source")
            r.safe_path(self.home,path).write_bytes(old)
        for name in ("equipment-compatibility.php","equipment-compatibility.sql","migrate-equipment-compatibility.php"):
            path=r.ROOTS[1]+"/"+name
            target[path]=h(files[name].encode())
        for path,value in baseline.items():
            dest=r.safe_path(self.home,path)
            if not dest.exists():
                dest.parent.mkdir(parents=True,exist_ok=True)
                # The support files must match the source bundle exactly.
                name=path.rsplit("/",1)[1]
                dest.write_bytes(files[name].encode())
        for path in r.EQUIPMENT_COMPATIBILITY_NEW:
            if path.startswith(r.ROOTS[1]+"/"):
                self.assertFalse(r.safe_path(self.home,path).exists())
        (self.home/r.ROOTS[1]/"config.php").write_text("<?php /* fixture */")
        return {"operation":"equipment_compatibility_schema_preview","apply":False,
                "baseline_commit":r.EQUIPMENT_COMPATIBILITY_REVIEWED_BASELINE,
                "target_commit":"b"*40,
                "baseline":baseline,"target":target,"equipment_compatibility_files":files}

    def test_equipment_compatibility_schema_preview_is_read_only_and_exact(self):
        p=self.equipment_compatibility_preview_payload()
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,
                b"EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=PENDING\nEQUIPMENT_COMPATIBILITY_PREVIEW_OK\n")) as run, \
             patch.object(r,"backup") as backup,patch.object(r,"atomic_write",wraps=r.atomic_write) as write:
            r.dispatch(self.home,self.store,p)
            backup.assert_not_called()
            self.assertIn("--preview",run.call_args.args[0])
            self.assertNotIn("--apply",run.call_args.args[0])
            self.assertTrue(write.called)
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.EQUIPMENT_COMPATIBILITY_NEW
                            if n.startswith(r.ROOTS[1]+"/")))

    def test_equipment_compatibility_schema_preview_rejects_apply_drift_and_unreviewed_files(self):
        p=self.equipment_compatibility_preview_payload()
        with patch.object(r.subprocess,"run") as run:
            for bad in ({**p,"apply":True},{**p,"blobs":{}},
                        {**p,"target":{**p["target"],r.ROOTS[1]+"/unreviewed.php":h(b"x")}},
                        {**p,"equipment_compatibility_files":{**p["equipment_compatibility_files"],"equipment-compatibility.sql":"CREATE TABLE unsafe (id INT)"}}):
                with self.assertRaises(RuntimeError):
                    r.equipment_compatibility_schema_preview(self.home,self.store,bad)
            run.assert_not_called()

    def test_equipment_compatibility_driver_refuses_apply_before_ssh(self):
        import os
        with patch.dict(os.environ,{"GITHUB_REF":"refs/heads/main",
                                    "OPERATION":"equipment_compatibility_schema_preview",
                                    "BASELINE":r.EQUIPMENT_COMPATIBILITY_REVIEWED_BASELINE,
                                    "GITHUB_SHA":"b"*40,
                                    "APPLY":"true"},clear=True), \
             patch.object(d,"git",return_value=b"b"*40), \
             patch.object(d.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"exact reviewed baseline, main SHA and operation mode"):
                d.main()
            run.assert_not_called()

    def test_equipment_compatibility_preview_workflow_is_pinned_and_read_only(self):
        root=Path(__file__).resolve().parents[1]
        workflow=(root/".github/workflows/reg-equipment-compatibility-preview.yml").read_text(encoding="utf-8")
        for marker in ("OPERATION: equipment_compatibility_schema_preview","APPLY: 'false'",
                       "PRODUCTION_SCHEMA_NOT_MODIFIED","EQUIPMENT_COMPATIBILITY_PREVIEW_ONLY"):
            self.assertIn(marker,workflow)
        self.assertEqual(r.EQUIPMENT_COMPATIBILITY_REVIEWED_BASELINE,"2163ab94021f91d8793b9ebba63b76933e0ccb6b")

    def equipment_compatibility_apply_payload(self):
        p=self.equipment_compatibility_preview_payload()
        p.update(operation="equipment_compatibility_schema_apply",apply=True,
                 preview_id=r.EQUIPMENT_COMPATIBILITY_PREVIEW_RUN_ID,preview_state="PENDING",
                 confirmation=r.EQUIPMENT_COMPATIBILITY_APPLY_CONFIRMATION)
        return p

    def test_equipment_compatibility_apply_requires_exact_preview_and_confirmation(self):
        p=self.equipment_compatibility_apply_payload()
        with patch.object(r,"equipment_compatibility_schema_preview") as preview, \
             patch.object(r,"backup") as backup,patch.object(r.subprocess,"run") as run:
            bad=[
                {**p,"confirmation":"NO"},
                {**p,"preview_id":"123"},
                {**p,"preview_state":"READY"},
                {**p,"apply":False},
            ]
            for payload in bad:
                with self.assertRaises(RuntimeError):
                    r.equipment_compatibility_schema_apply(self.home,self.store,payload)
            preview.assert_not_called()
            backup.assert_not_called()
            run.assert_not_called()

    def test_equipment_compatibility_apply_verifies_preview_backup_and_post_state(self):
        p=self.equipment_compatibility_apply_payload()
        events=[]
        states=iter(["PENDING","PENDING","READY"])
        def preview(*args,**kwargs):
            events.append("preview")
            self.assertFalse(args[2]["apply"])
            self.assertEqual(args[2]["operation"],"equipment_compatibility_schema_preview")
            self.assertFalse(kwargs.get("emit",True))
            return next(states)
        def backup(*args):
            events.append("backup")
            return self.fake_backup()
        def verify(*args):
            events.append("verified")
        def ddl(*args,**kwargs):
            events.append("ddl")
            self.assertEqual(args[0][-2],"--apply")
            return subprocess.CompletedProcess([],0,b"EQUIPMENT_COMPATIBILITY_SCHEMA_READY\n")
        with patch.object(r,"equipment_compatibility_schema_preview",side_effect=preview), \
             patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_backup",side_effect=verify), \
             patch.object(r,"health"),patch.object(r.subprocess,"run",side_effect=ddl):
            r.equipment_compatibility_schema_apply(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","verified","preview","ddl","preview"])
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.EQUIPMENT_COMPATIBILITY_NEW
                            if n.startswith(r.ROOTS[1]+"/")))

    def test_equipment_compatibility_apply_aborts_on_preview_drift_or_backup_failure(self):
        p=self.equipment_compatibility_apply_payload()
        with patch.object(r,"equipment_compatibility_schema_preview",return_value="READY"), \
             patch.object(r,"backup") as backup,patch.object(r.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"since reviewed Preview"):
                r.equipment_compatibility_schema_apply(self.home,self.store,p)
            backup.assert_not_called()
            run.assert_not_called()
        with patch.object(r,"equipment_compatibility_schema_preview",return_value="PENDING"), \
             patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()), \
             patch.object(r,"verify_backup",side_effect=RuntimeError("checksum mismatch")), \
             patch.object(r,"health"),patch.object(r.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"checksum"):
                r.equipment_compatibility_schema_apply(self.home,self.store,p)
            run.assert_not_called()

    def test_equipment_compatibility_apply_workflow_is_pinned_and_requires_manual_confirmation(self):
        root=Path(__file__).resolve().parents[1]
        workflow=(root/".github/workflows/reg-equipment-compatibility-schema-apply.yml").read_text(encoding="utf-8")
        for marker in ("OPERATION: equipment_compatibility_schema_apply","APPLY: 'true'",
                       "APPLY EQUIPMENT COMPATIBILITY SCHEMA","52090375510",
                       "PRODUCTION_SCHEMA_NOT_MODIFIED","EQUIPMENT_COMPATIBILITY_SCHEMA_APPLY_OK",
                       "VERIFIED_BACKUP_ID=","gh run view"):
            self.assertIn(marker,workflow)
        self.assertIn("preview_run_id:",workflow)
        self.assertIn("actions: read",workflow)

    def test_equipment_compatibility_apply_driver_rejects_missing_confirmation_before_ssh(self):
        import os
        with patch.dict(os.environ,{"GITHUB_REF":"refs/heads/main",
                                    "OPERATION":"equipment_compatibility_schema_apply",
                                    "BASELINE":r.EQUIPMENT_COMPATIBILITY_REVIEWED_BASELINE,
                                    "GITHUB_SHA":"b"*40,"APPLY":"true",
                                    "PREVIEW_RUN_ID":"52090375510","PREVIEW_STATE":"PENDING",
                                    "CONFIRMATION":"NO"},clear=True), \
             patch.object(d,"git",return_value=b"b"*40),patch.object(d.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"exact successful PENDING Preview and explicit confirmation"):
                d.main()
            run.assert_not_called()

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
    def motion_payload(self):
        names={r.ROOTS[0]+"/"+n for n in ("app.js","index.html","motion-calibration.js","motion-gym-pass.js","sw.js")}
        for name in names:
            (self.home/name).write_bytes(b"old")
        return {"operation":"motion_calibration_release","apply":False,"baseline_commit":"a"*40,"target_commit":"b"*40,
                "baseline":dict.fromkeys(names,h(b"old")),"target":dict.fromkeys(names,h(b"new")),
                "blobs":dict.fromkeys(names,base64.b64encode(b"new").decode())}

    def test_wrist_preview_exact_six_files(self):
        p=self.motion_payload()
        name=r.ROOTS[0]+"/motion-gym-pass-engine.js"
        (self.home/name).write_bytes(b"old")
        p["operation"]="motion_wrist_release"
        p["baseline_commit"]="9b186b62d9d8e70a27c86a9d86d253d76eb33096"
        p["baseline"][name]=h(b"old")
        p["target"][name]=h(b"new")
        p["blobs"][name]=base64.b64encode(b"new").decode()
        with patch.object(r,"backup") as backup,patch.object(r,"run_onboarding_migration") as migration:
            r.dispatch(self.home,self.store,p)
            self.assertTrue(all((self.home/n).read_bytes()==b"old" for n in p["baseline"]))
            with self.assertRaises(RuntimeError):
                r.dispatch(self.home,self.store,{**p,"baseline_commit":"a"*40})
            with self.assertRaises(RuntimeError):
                r.dispatch(self.home,self.store,{**p,"apply":True,"confirmation":"PUBLISH MOTION CALIBRATION","preview_id":"123"})
            with self.assertRaises(RuntimeError):
                r.dispatch(self.home,self.store,{**p,"target":{**p["target"],name:h(b"old")}})
            backup.assert_not_called()
            migration.assert_not_called()
        with patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"),patch.object(r,"run_onboarding_migration") as migration:
            r.dispatch(self.home,self.store,{**p,"apply":True,"confirmation":"PUBLISH MOTION WRIST","preview_id":"123"})
            migration.assert_not_called()
            self.assertTrue(all((self.home/n).read_bytes()==b"new" for n in p["target"]))

    def test_motion_preview_no_write_and_exact_package(self):
        p=self.motion_payload()
        with patch.object(r,"backup") as backup,patch.object(r,"run_onboarding_migration") as migration:
            r.dispatch(self.home,self.store,p)
            backup.assert_not_called()
            migration.assert_not_called()
            self.assertTrue(all((self.home/n).read_bytes()==b"old" for n in p["baseline"]))
            with self.assertRaises(RuntimeError):
                r.deploy(self.home,self.store,{**p,"apply":True})
            with self.assertRaises(RuntimeError):
                r.deploy(self.home,self.store,{**p,"target":{**p["target"],self.added:h(b"added")}})
            backup.assert_not_called()

    def test_motion_apply_verified_backup_no_migration(self):
        p={**self.motion_payload(),"apply":True,"confirmation":"PUBLISH MOTION CALIBRATION","preview_id":"123"}
        with patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"),patch.object(r,"run_onboarding_migration") as migration:
            r.dispatch(self.home,self.store,p)
            migration.assert_not_called()
        self.assertTrue(all((self.home/n).read_bytes()==b"new" for n in p["target"]))
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"deployed")

    def body_v6_payload(self):
        p={**self.payload,"operation":"body_v6_release","baseline":dict(self.payload["baseline"]),"target":dict(self.payload["target"]),"blobs":dict(self.payload["blobs"])}
        for name in sorted(r.BODY_V6_SQL):
            if name.endswith("/body-photos.sql"):
                r.safe_path(self.home,name).write_bytes(b"old schema")
                p["baseline"][name]=h(b"old schema")
            p["target"][name]=h(b"new schema")
            p["blobs"][name]=base64.b64encode(b"new schema").decode()
        return p
    def test_account_role_preview_accepts_only_aggregate_read_only_results(self):
        p={"operation":"account_role_preview","apply":False,"baseline_commit":"a"*40,
           "baseline":dict(self.payload["baseline"]),"role_preview_code":"<?php /* preview */"}
        config=self.home/r.ROOTS[1]/"config.php"
        config.write_text("<?php /* fixture */")
        result=dict.fromkeys(r.ACCOUNT_ROLE_PREVIEW_FIELDS,0)
        result["schema_state"]="PENDING"
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,json.dumps(result).encode())) as run,patch.object(r,"backup") as backup:
            r.account_role_preview(self.home,self.store,p)
            backup.assert_not_called()
            self.assertEqual(run.call_args.args[0][-1],str(config))
            self.assertNotIn("--apply",run.call_args.args[0])
        self.assertEqual(self.path.read_bytes(),b"old")
        with patch.object(r.subprocess,"run") as run:
            with self.assertRaises(RuntimeError):
                r.account_role_preview(self.home,self.store,{**p,"apply":True})
            with self.assertRaises(RuntimeError):
                r.account_role_preview(self.home,self.store,{**p,"target":{}})
            with self.assertRaises(RuntimeError):
                r.account_role_preview(self.home,self.store,{**p,"baseline":{self.name:h(b"wrong")}})
            run.assert_not_called()
        result["private_login"]="not-allowed"
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,json.dumps(result).encode())):
            with self.assertRaises(RuntimeError):
                r.account_role_preview(self.home,self.store,p)

    def recovery_preview_payload(self):
        from recovery_release_plan import EXPECTED, NEW
        self.assertEqual(r.RECOVERY_PREVIEW_FILES,set(EXPECTED))
        self.assertEqual(r.RECOVERY_PREVIEW_NEW,NEW)
        old={}
        for name in set(EXPECTED)-NEW:
            path=r.safe_path(self.home,name)
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(b"old")
            old[name]=h(b"old")
        source=(Path(__file__).resolve().parents[1]/"lift-diary-private/recovery-schema.php").read_text(encoding="utf-8")
        self.assertTrue(source.startswith("<?php\n"))
        target=dict.fromkeys(EXPECTED,h(b"new"))
        target[r.ROOTS[1]+"/recovery-schema.php"]=h(source.encode())
        (self.home/r.ROOTS[1]/"config.php").write_text("<?php /* fixture */")
        return {"operation":"recovery_schema_preview","apply":False,"baseline_commit":"a"*40,"target_commit":"b"*40,
                "baseline":old,"target":target,"schema_code":source}

    def test_recovery_preview_metadata_only(self):
        p=self.recovery_preview_payload()
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,b'{"schema_state":"pending"}')) as run,patch.object(r,"backup") as backup,patch.object(r,"atomic_write") as write:
            r.dispatch(self.home,self.store,p)
            backup.assert_not_called()
            write.assert_not_called()
            args=run.call_args.args[0]
            self.assertTrue(args[-2].startswith("declare(strict_types=1);"))
            self.assertIn("START TRANSACTION READ ONLY",args[-2])
            self.assertIn("ROLLBACK",args[-2])
            self.assertNotIn("--apply",args)
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.RECOVERY_PREVIEW_NEW))

    def test_recovery_preview_refuses_apply_drift_and_upload(self):
        p=self.recovery_preview_payload()
        with patch.object(r.subprocess,"run") as run:
            for bad in ({**p,"apply":True},{**p,"blobs":{}},{**p,"schema_code":"<?php\n/* unknown */"},
                        {**p,"target":{**p["target"],r.ROOTS[0]+"/unreviewed.js":h(b"new")}}):
                with self.assertRaises(RuntimeError):
                    r.recovery_schema_preview(self.home,self.store,bad)
            self.path.write_bytes(b"changed")
            with self.assertRaisesRegex(RuntimeError,"baseline"):
                r.recovery_schema_preview(self.home,self.store,p)
            self.path.write_bytes(b"old")
            unexpected=r.safe_path(self.home,next(iter(r.RECOVERY_PREVIEW_NEW)))
            unexpected.write_bytes(b"unexpected")
            with self.assertRaisesRegex(RuntimeError,"pre-existing"):
                r.recovery_schema_preview(self.home,self.store,p)
            run.assert_not_called()

    def test_recovery_preview_refuses_unexpected_output(self):
        p=self.recovery_preview_payload()
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,b'{"schema_state":"ready","private":"unexpected"}')):
            with self.assertRaisesRegex(RuntimeError,"result"):
                r.recovery_schema_preview(self.home,self.store,p)

    def test_recovery_preview_driver_refuses_apply_before_ssh(self):
        import os
        with patch.dict(os.environ,{"GITHUB_REF":"refs/heads/main","OPERATION":"recovery_schema_preview",
                                    "BASELINE":"a"*40,"GITHUB_SHA":"b"*40,"RECOVERY_REVIEWED_SHA":"b"*40,"APPLY":"true"},clear=True),patch.object(d,"git",return_value=b"b"*40),patch.object(d.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"read-only"):
                d.main()
            run.assert_not_called()

    def recovery_apply_payload(self):
        p=self.recovery_preview_payload()
        p["target"][r.ROOTS[1]+"/recovery-journal.sql"]=h(r.RECOVERY_CREATE_SQL.encode())
        p.update(operation="recovery_schema_apply",apply=True,schema_sql=r.RECOVERY_CREATE_SQL,
                 preview_id="123",preview_state="pending",confirmation="APPLY RECOVERY SCHEMA")
        return p

    def test_recovery_apply_backup_before_ddl(self):
        p=self.recovery_apply_payload()
        events=[]
        states=iter(["pending","pending","ready"])
        def preview(*a,**kw):
            events.append("preview")
            self.assertFalse(a[2]["apply"])
            return next(states)
        def backup(*a):
            events.append("backup")
            return self.fake_backup()
        def verify(*a):
            events.append("verified")
        def ddl(*a,**kw):
            events.append("ddl")
            self.assertEqual(a[0][-1],r.RECOVERY_CREATE_SQL)
            return subprocess.CompletedProcess([],0,b'{"schema_state":"ready"}')
        with patch.object(r,"recovery_schema_preview",side_effect=preview),patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_backup",side_effect=verify),patch.object(r,"health"),patch.object(r.subprocess,"run",side_effect=ddl):
            r.dispatch(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","verified","preview","ddl","preview"])
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.RECOVERY_PREVIEW_NEW))

    def test_recovery_apply_refuses_bad_confirmation_and_other_sql(self):
        p=self.recovery_apply_payload()
        with patch.object(r,"recovery_schema_preview") as preview,patch.object(r,"backup") as backup,patch.object(r.subprocess,"run") as run:
            for bad in ({**p,"confirmation":"NO"},{**p,"preview_id":""},{**p,"schema_sql":"DROP TABLE accounts"},
                        {**p,"apply":False}):
                with self.assertRaises(RuntimeError):
                    r.recovery_schema_apply(self.home,self.store,bad)
            preview.assert_not_called()
            backup.assert_not_called()
            run.assert_not_called()

    def test_recovery_apply_rejects_state_drift_before_or_after_backup(self):
        p=self.recovery_apply_payload()
        with patch.object(r,"recovery_schema_preview",return_value="ready"),patch.object(r,"backup") as backup:
            with self.assertRaisesRegex(RuntimeError,"since reviewed Preview"):
                r.recovery_schema_apply(self.home,self.store,p)
            backup.assert_not_called()
        with patch.object(r,"recovery_schema_preview",side_effect=["pending","ready"]),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"health"),patch.object(r.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"after backup"):
                r.recovery_schema_apply(self.home,self.store,p)
            run.assert_not_called()

    def test_recovery_apply_ready_is_noop(self):
        p=self.recovery_apply_payload()
        p["preview_state"]="ready"
        with patch.object(r,"recovery_schema_preview",return_value="ready"),patch.object(r,"backup") as backup,patch.object(r.subprocess,"run") as run:
            r.recovery_schema_apply(self.home,self.store,p)
            backup.assert_not_called()
            run.assert_not_called()

    def test_recovery_apply_backup_verification_failure_stops_ddl(self):
        p=self.recovery_apply_payload()
        with patch.object(r,"recovery_schema_preview",return_value="pending"),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"verify_backup",side_effect=RuntimeError("checksum mismatch")),patch.object(r,"health"),patch.object(r.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"checksum"):
                r.recovery_schema_apply(self.home,self.store,p)
            run.assert_not_called()

    def club_promo_preview_payload(self):
        from club_promo_release_plan import EXPECTED, NEW
        self.assertEqual(r.CLUB_PROMO_PREVIEW_FILES,set(EXPECTED))
        self.assertEqual(r.CLUB_PROMO_PREVIEW_NEW,NEW)
        old={}
        for name in set(EXPECTED)-NEW:
            path=r.safe_path(self.home,name)
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(b"old")
            old[name]=h(b"old")
        source=(Path(__file__).resolve().parents[1]/"lift-diary-private/gym-promo-schema.php").read_text(encoding="utf-8")
        self.assertTrue(source.startswith("<?php\n"))
        target=dict.fromkeys(EXPECTED,h(b"new"))
        target[r.ROOTS[1]+"/gym-promo-schema.php"]=h(source.encode())
        (self.home/r.ROOTS[1]/"config.php").write_text("<?php /* fixture */")
        return {"operation":"club_promo_schema_preview","apply":False,"baseline_commit":"a"*40,"target_commit":"b"*40,
                "baseline":old,"target":target,"schema_code":source}

    def test_club_promo_preview_metadata_only(self):
        p=self.club_promo_preview_payload()
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,b'{"schema_state":"pending"}')) as run,patch.object(r,"backup") as backup,patch.object(r,"atomic_write") as write:
            r.dispatch(self.home,self.store,p)
            backup.assert_not_called()
            write.assert_not_called()
            args=run.call_args.args[0]
            self.assertTrue(args[-2].startswith("declare(strict_types=1);"))
            self.assertIn("START TRANSACTION READ ONLY",args[-2])
            self.assertIn("ROLLBACK",args[-2])
            self.assertNotIn("--apply",args)
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.CLUB_PROMO_PREVIEW_NEW))

    def test_club_promo_preview_refuses_apply_drift_and_upload(self):
        p=self.club_promo_preview_payload()
        with patch.object(r.subprocess,"run") as run:
            for bad in ({**p,"apply":True},{**p,"blobs":{}},{**p,"schema_code":"<?php\n/* unknown */"},
                        {**p,"target":{**p["target"],r.ROOTS[0]+"/unreviewed.js":h(b"new")}}):
                with self.assertRaises(RuntimeError):
                    r.club_promo_schema_preview(self.home,self.store,bad)
            drift=r.safe_path(self.home,next(iter(p["baseline"])))
            drift.write_bytes(b"changed")
            with self.assertRaisesRegex(RuntimeError,"baseline"):
                r.club_promo_schema_preview(self.home,self.store,p)
            drift.write_bytes(b"old")
            unexpected=r.safe_path(self.home,next(iter(r.CLUB_PROMO_PREVIEW_NEW)))
            unexpected.write_bytes(b"unexpected")
            with self.assertRaisesRegex(RuntimeError,"pre-existing"):
                r.club_promo_schema_preview(self.home,self.store,p)
            run.assert_not_called()

    def test_club_promo_preview_refuses_unexpected_output(self):
        p=self.club_promo_preview_payload()
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,b'{"schema_state":"ready","private":"unexpected"}')):
            with self.assertRaisesRegex(RuntimeError,"result"):
                r.club_promo_schema_preview(self.home,self.store,p)

    def test_club_promo_preview_driver_refuses_apply_before_ssh(self):
        import os
        with patch.dict(os.environ,{"GITHUB_REF":"refs/heads/main","OPERATION":"club_promo_schema_preview",
                                    "BASELINE":"a"*40,"GITHUB_SHA":"b"*40,"CLUB_PROMO_REVIEWED_SHA":"b"*40,"APPLY":"true"},clear=True),patch.object(d,"git",return_value=b"b"*40),patch.object(d.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"read-only"):
                d.main()
            run.assert_not_called()

    def club_promo_apply_payload(self):
        p=self.club_promo_preview_payload()
        p["target"][r.ROOTS[1]+"/gym-promo.sql"]=h(r.CLUB_PROMO_CREATE_SQL.encode())
        p.update(operation="club_promo_schema_apply",apply=True,schema_sql=r.CLUB_PROMO_CREATE_SQL,
                 preview_id="123",preview_state="pending",confirmation="APPLY CLUB PROMO SCHEMA")
        return p

    def test_club_promo_apply_backup_before_ddl(self):
        p=self.club_promo_apply_payload()
        events=[]
        states=iter(["pending","pending","ready"])
        def preview(*a,**kw):
            events.append("preview")
            self.assertFalse(a[2]["apply"])
            return next(states)
        def backup(*a):
            events.append("backup")
            return self.fake_backup()
        def verify(*a):
            events.append("verified")
        def ddl(*a,**kw):
            events.append("ddl")
            self.assertEqual(a[0][-1],r.CLUB_PROMO_CREATE_SQL)
            return subprocess.CompletedProcess([],0,b'{"schema_state":"ready"}')
        with patch.object(r,"club_promo_schema_preview",side_effect=preview),patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_backup",side_effect=verify),patch.object(r,"health"),patch.object(r.subprocess,"run",side_effect=ddl):
            r.dispatch(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","verified","preview","ddl","preview"])
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.CLUB_PROMO_PREVIEW_NEW))

    def test_club_promo_apply_refuses_bad_confirmation_and_other_sql(self):
        p=self.club_promo_apply_payload()
        with patch.object(r,"club_promo_schema_preview") as preview,patch.object(r,"backup") as backup,patch.object(r.subprocess,"run") as run:
            for bad in ({**p,"confirmation":"NO"},{**p,"preview_id":""},{**p,"schema_sql":"DROP TABLE accounts"},
                        {**p,"apply":False}):
                with self.assertRaises(RuntimeError):
                    r.club_promo_schema_apply(self.home,self.store,bad)
            preview.assert_not_called()
            backup.assert_not_called()
            run.assert_not_called()

    def test_club_promo_apply_rejects_state_drift_before_or_after_backup(self):
        p=self.club_promo_apply_payload()
        with patch.object(r,"club_promo_schema_preview",return_value="ready"),patch.object(r,"backup") as backup:
            with self.assertRaisesRegex(RuntimeError,"since reviewed Preview"):
                r.club_promo_schema_apply(self.home,self.store,p)
            backup.assert_not_called()
        with patch.object(r,"club_promo_schema_preview",side_effect=["pending","ready"]),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"health"),patch.object(r.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"after backup"):
                r.club_promo_schema_apply(self.home,self.store,p)
            run.assert_not_called()

    def test_club_promo_apply_ready_is_noop(self):
        p=self.club_promo_apply_payload()
        p["preview_state"]="ready"
        with patch.object(r,"club_promo_schema_preview",return_value="ready"),patch.object(r,"backup") as backup,patch.object(r.subprocess,"run") as run:
            r.club_promo_schema_apply(self.home,self.store,p)
            backup.assert_not_called()
            run.assert_not_called()

    def test_club_promo_apply_backup_verification_failure_stops_ddl(self):
        p=self.club_promo_apply_payload()
        with patch.object(r,"club_promo_schema_preview",return_value="pending"),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"verify_backup",side_effect=RuntimeError("checksum mismatch")),patch.object(r,"health"),patch.object(r.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"checksum"):
                r.club_promo_schema_apply(self.home,self.store,p)
            run.assert_not_called()

    def recovery_app_payload(self,apply=False):
        p=self.recovery_preview_payload()
        apache=r.ROOTS[0]+"/.htaccess"
        old=b"RewriteRule (js|css|webmanifest|\nAddType application/manifest+json .webmanifest\n"
        new=old.replace(b"(js|css|webmanifest|",b"(js|mjs|css|webmanifest|").replace(b"AddType application/manifest+json .webmanifest",b"AddType application/manifest+json .webmanifest\nAddType text/javascript .mjs")
        r.safe_path(self.home,apache).write_bytes(old)
        p["baseline"][apache]=h(old)
        files=dict.fromkeys(r.RECOVERY_PREVIEW_FILES,b"new")
        files[apache]=new
        files[r.ROOTS[1]+"/recovery-schema.php"]=p.pop("schema_code").encode()
        files[r.ROOTS[1]+"/recovery-journal.sql"]=r.RECOVERY_CREATE_SQL.encode()
        p["target"].update({n:h(data) for n,data in files.items()})
        p.update(operation="recovery_release",apply=apply,schema_apply_id="123",
                 blobs={n:base64.b64encode(data).decode() for n,data in files.items()})
        if apply:p.update(preview_id="456",confirmation="APPLY RECOVERY APP")
        return p

    def test_recovery_app_preview_no_writes_and_schema_ready(self):
        p=self.recovery_app_payload()
        with patch.object(r,"recovery_schema_preview",return_value="ready") as schema,patch.object(r,"backup") as backup,patch.object(r,"atomic_copy") as copy:
            r.deploy(self.home,self.store,p)
            schema.assert_called_once()
            backup.assert_not_called()
            copy.assert_not_called()
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))

    def test_recovery_app_refuses_pending_schema_and_unreviewed_bundle(self):
        p=self.recovery_app_payload(True)
        with patch.object(r,"recovery_schema_preview",return_value="pending"),patch.object(r,"backup") as backup:
            with self.assertRaisesRegex(RuntimeError,"schema Apply"):
                r.deploy(self.home,self.store,p)
            backup.assert_not_called()
        for bad in ({**p,"confirmation":"NO"},{**p,"schema_apply_id":""},
                    {**p,"target":{**p["target"],r.ROOTS[0]+"/other.js":h(b"new")}}):
            with self.assertRaises(RuntimeError):
                r.plan(self.home,bad)
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))

    def test_recovery_app_apply_verified_backup_and_no_ddl(self):
        p=self.recovery_app_payload(True)
        with patch.object(r,"recovery_schema_preview",return_value="ready") as preflight,patch.object(r,"recovery_schema_metadata",return_value="ready"),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"health"),patch.object(r,"verify_avatar_headers"),patch.object(r,"verify_recovery_http") as smoke,patch.object(r,"recovery_schema_apply") as ddl:
            r.deploy(self.home,self.store,p)
            self.assertEqual(preflight.call_count,2)
            ddl.assert_not_called()
            smoke.assert_called_once_with(p["target"])
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["target"].items()))
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"deployed")

    def test_recovery_app_smoke_failure_rolls_files_back(self):
        p=self.recovery_app_payload(True)
        with patch.object(r,"recovery_schema_preview",return_value="ready"),patch.object(r,"recovery_schema_metadata",return_value="ready"),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"health"),patch.object(r,"verify_avatar_headers"),patch.object(r,"verify_recovery_http",side_effect=RuntimeError("MIME")):
            with self.assertRaisesRegex(RuntimeError,"rollback"):
                r.deploy(self.home,self.store,p)
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.RECOVERY_PREVIEW_NEW))

    def club_promo_app_payload(self,apply=False):
        p=self.club_promo_preview_payload()
        files=dict.fromkeys(r.CLUB_PROMO_PREVIEW_FILES,b"new")
        files[r.ROOTS[1]+"/gym-promo-schema.php"]=p.pop("schema_code").encode()
        files[r.ROOTS[1]+"/gym-promo.sql"]=r.CLUB_PROMO_CREATE_SQL.encode()
        p["target"].update({n:h(data) for n,data in files.items()})
        p.update(operation="club_promo_release",apply=apply,schema_apply_id="123",
                 blobs={n:base64.b64encode(data).decode() for n,data in files.items()})
        if apply:p.update(preview_id="456",confirmation="APPLY CLUB PROMO APP")
        return p

    def test_club_promo_app_preview_no_writes_and_schema_ready(self):
        p=self.club_promo_app_payload()
        with patch.object(r,"club_promo_schema_preview",return_value="ready") as schema,patch.object(r,"backup") as backup,patch.object(r,"atomic_copy") as copy:
            r.deploy(self.home,self.store,p)
            schema.assert_called_once()
            backup.assert_not_called()
            copy.assert_not_called()
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))

    def test_club_promo_app_refuses_pending_schema_and_unreviewed_bundle(self):
        p=self.club_promo_app_payload(True)
        with patch.object(r,"club_promo_schema_preview",return_value="pending"),patch.object(r,"backup") as backup:
            with self.assertRaisesRegex(RuntimeError,"schema Apply"):
                r.deploy(self.home,self.store,p)
            backup.assert_not_called()
        for bad in ({**p,"confirmation":"NO"},{**p,"schema_apply_id":""},
                    {**p,"target":{**p["target"],r.ROOTS[0]+"/other.js":h(b"new")}}):
            with self.assertRaises(RuntimeError):
                r.plan(self.home,bad)
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))

    def test_club_promo_app_apply_verified_backup_and_no_ddl(self):
        p=self.club_promo_app_payload(True)
        with patch.object(r,"club_promo_schema_preview",return_value="ready") as preflight,patch.object(r,"club_promo_schema_metadata",return_value="ready"),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"health"),patch.object(r,"verify_avatar_headers"),patch.object(r,"club_promo_schema_apply") as ddl:
            r.deploy(self.home,self.store,p)
            self.assertEqual(preflight.call_count,2)
            ddl.assert_not_called()
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["target"].items()))
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"deployed")

    def test_club_promo_app_smoke_failure_rolls_files_back(self):
        p=self.club_promo_app_payload(True)
        with patch.object(r,"club_promo_schema_preview",return_value="ready"),patch.object(r,"club_promo_schema_metadata",side_effect=RuntimeError("Schema mismatch")),patch.object(r,"backup",side_effect=lambda *a:self.fake_backup()),patch.object(r,"health"),patch.object(r,"verify_avatar_headers"):
            with self.assertRaisesRegex(RuntimeError,"rollback"):
                r.deploy(self.home,self.store,p)
        self.assertTrue(all(r.current(r.safe_path(self.home,n))==value for n,value in p["baseline"].items()))
        self.assertTrue(all(not r.safe_path(self.home,n).exists() for n in r.CLUB_PROMO_PREVIEW_NEW))

    def test_recovery_app_http_smoke_checks_mime_hash_and_guest(self):
        from email.message import Message
        from urllib.error import HTTPError
        from urllib.parse import urlsplit
        class Reply:
            status=200
            def __init__(self,url,mime):
                self.url=url
                self.headers=Message()
                self.headers["Content-Type"]=mime
            def geturl(self):return self.url
            def read(self,*args):return b"module"
            def __enter__(self):return self
            def __exit__(self,*args):return False
        target={name:h(b"module") for name in r.RECOVERY_PREVIEW_NEW if name.endswith(".mjs")}
        def response(url,**kwargs):
            if urlsplit(url).path=="/api/recovery/journal":
                raise HTTPError(url,401,"Unauthorized",{},io.BytesIO(b'{"error":"Login"}'))
            return Reply(url,"text/javascript")
        with patch.object(r.urllib.request,"urlopen",side_effect=response) as request:
            r.verify_recovery_http(target)
            self.assertEqual(request.call_count,len(target)+1)
        with patch.object(r.urllib.request,"urlopen",side_effect=lambda url,**kw:Reply(url,"text/html")):
            with self.assertRaisesRegex(RuntimeError,"MIME"):
                r.verify_recovery_http(target)
        with patch.object(r.urllib.request,"urlopen",side_effect=response):
            with self.assertRaisesRegex(RuntimeError,"checksum"):
                r.verify_recovery_http(dict.fromkeys(target,h(b"wrong")))

    def role_release_payload(self):
        names=r.ACCOUNT_ROLE_RELEASE_FILES
        migration="lift-diary-private/migrate-account-types.php"
        old={}
        for name in names-{migration}:
            path=r.safe_path(self.home,name)
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(b"old")
            old[name]=h(b"old")
        return {"operation":"account_role_release","apply":False,
                "baseline_commit":r.ACCOUNT_ROLE_RELEASE_BASE,"target_commit":"b"*40,
                "baseline":old,"target":dict.fromkeys(names,h(b"new")),
                "blobs":dict.fromkeys(names,base64.b64encode(b"new").decode())}

    def test_role_release_preview_then_backup_before_additive_apply(self):
        p=self.role_release_payload()
        events=[]
        def migration(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            return "READY" if apply or "apply" in events else "PENDING"
        def backup(*args):
            events.append("backup")
            return self.fake_backup()
        with patch.object(r,"run_account_role_additive",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
            self.assertEqual(events,["preview"])
            p["apply"]=True
            r.deploy(self.home,self.store,p)
            self.assertEqual(events,["preview","preview","backup","preview","apply","preview"])
        self.assertEqual(r.safe_path(self.home,"www/mysportdairy.ru/app.js").read_bytes(),b"new")
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"deployed")

    def test_role_release_refuses_unreviewed_paths_and_rolls_back_after_apply_failure(self):
        p=self.role_release_payload()
        with self.assertRaises(RuntimeError):
            r.plan(self.home,{**p,"baseline_commit":"a"*40})
        with self.assertRaises(RuntimeError):
            r.plan(self.home,{**p,"target":{**p["target"],"www/mysportdairy.ru/extra.js":h(b"extra")}})
        p["apply"]=True
        with patch.object(r,"run_account_role_additive",side_effect=["PENDING","PENDING",RuntimeError("fixture")]),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):
                r.deploy(self.home,self.store,p)
        self.assertEqual(r.safe_path(self.home,"www/mysportdairy.ru/app.js").read_bytes(),b"old")
        self.assertFalse(r.safe_path(self.home,"lift-diary-private/migrate-account-types.php").exists())

    def club_admin_audit_release_payload(self):
        names=r.CLUB_ADMIN_AUDIT_FILES
        old={}
        for name in names-r.CLUB_ADMIN_AUDIT_NEW:
            path=r.safe_path(self.home,name)
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(b"old")
            old[name]=h(b"old")
        return {"operation":"club_admin_audit_release","apply":False,
                "baseline_commit":r.CLUB_ADMIN_AUDIT_BASE,"target_commit":"b"*40,
                "baseline":old,"target":dict.fromkeys(names,h(b"new")),
                "blobs":dict.fromkeys(names,base64.b64encode(b"new").decode())}

    def test_club_admin_audit_release_preview_backup_and_schema_before_files(self):
        p=self.club_admin_audit_release_payload()
        events=[]
        def migration(home,store,blobs,apply):
            if apply:self.assertEqual(self.path.read_bytes(),b"old")
            events.append("apply" if apply else "preview")
            return "ready" if "apply" in events else "pending"
        def backup(*args):
            events.append("backup")
            return self.fake_backup()
        with patch.object(r,"run_club_admin_audit_migration",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_restore"),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
            self.assertEqual(events,["preview"])
            p["apply"]=True
            r.deploy(self.home,self.store,p)
            self.assertEqual(events,["preview","preview","backup","preview","apply","preview"])
        self.assertEqual(self.path.read_bytes(),b"new")
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"deployed")

    def test_club_admin_audit_apply_is_blocked_when_backup_verification_fails(self):
        p=self.club_admin_audit_release_payload();p["apply"]=True
        calls=[]
        with patch.object(r,"run_club_admin_audit_migration",side_effect=lambda *a:calls.append(a[-1]) or "pending"), patch.object(r,"backup",side_effect=self.fake_backup), patch.object(r,"verify_backup",side_effect=RuntimeError("backup checksum mismatch")), patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"backup checksum mismatch"):
                r.deploy(self.home,self.store,p)
        self.assertEqual(calls,[False])
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertIsNone(r.active(self.store))

    def test_club_admin_audit_release_rejects_drift_and_rolls_back_after_failure(self):
        p=self.club_admin_audit_release_payload()
        with self.assertRaises(RuntimeError):r.plan(self.home,{**p,"baseline_commit":"a"*40})
        with self.assertRaises(RuntimeError):
            r.plan(self.home,{**p,"target":{**p["target"],"www/mysportdairy.ru/extra.js":h(b"extra")}})
        p["apply"]=True
        with patch.object(r,"run_club_admin_audit_migration",side_effect=["pending","pending",RuntimeError("fixture")]),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"verify_restore"),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse(r.safe_path(self.home,"lift-diary-private/club-admin-audit.sql").exists())

    def test_club_admin_audit_migration_requires_existing_club_schema(self):
        for name in ("config.php","storage.php","validation.php","gym.php"):
            (self.home/r.ROOTS[1]/name).write_text("<?php /* fixture */")
        blobs=dict.fromkeys(r.CLUB_ADMIN_AUDIT_NEW|{r.ROOTS[1]+"/gym-club-access.php"},b"<?php /* fixture */")
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,b"NOT_READY")) as run:
            with self.assertRaises(RuntimeError):r.run_club_admin_audit_migration(self.home,self.store,blobs,True)
            self.assertEqual(run.call_count,1)
        with patch.object(r.subprocess,"run",side_effect=[subprocess.CompletedProcess([],0,b"READY"),subprocess.CompletedProcess([],0,b'{"before":"pending","after":"pending"}')]) as run:
            self.assertEqual(r.run_club_admin_audit_migration(self.home,self.store,blobs,False),"pending")
            self.assertIn("--preview",run.call_args.args[0])
            self.assertNotIn("--apply",run.call_args.args[0])

    def test_library_preview_never_applies(self):
        p={**self.payload,"operation":"library_release"}
        with patch.object(r,"run_library_seed") as seed,patch.object(r,"run_onboarding_migration") as schema,patch.object(r,"backup") as backup:
            r.deploy(self.home,self.store,p)
            self.assertEqual(seed.call_args.args[-1],False)
            schema.assert_called_once_with(self.home,self.store,p,False)
            backup.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_library_backup_and_health_before_seed(self):
        p={**self.payload,"operation":"library_release","apply":True}
        events=[]
        def seed(home,store,payload,blobs,apply):
            events.append("apply" if apply else "preview")
            self.assertEqual(self.path.read_bytes(),b"new" if apply else b"old")
        def backup(*args):events.append("backup");return self.fake_backup()
        def health():events.append("health")
        with patch.object(r,"run_library_seed",side_effect=seed),patch.object(r,"run_onboarding_migration"),patch.object(r,"backup",side_effect=backup),patch.object(r,"health",side_effect=health):
            r.deploy(self.home,self.store,p)
        self.assertEqual(events,["preview","health","backup","preview","health","apply"])
        self.assertEqual(self.path.read_bytes(),b"new")
    def test_library_failed_seed_rolls_back_files(self):
        p={**self.payload,"operation":"library_release","apply":True}
        def seed(home,store,payload,blobs,apply):
            if apply:raise RuntimeError("fixture failure")
        with patch.object(r,"run_library_seed",side_effect=seed),patch.object(r,"run_onboarding_migration"),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaises(RuntimeError):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
    def test_body_v6_preview_never_applies(self):
        p=self.body_v6_payload()
        with patch.object(r,"run_body_v6_migration") as m,patch.object(r,"backup") as b:
            r.deploy(self.home,self.store,p)
            m.assert_called_once_with(self.home,self.store,p,False)
            b.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_body_v6_backup_before_apply_and_files(self):
        p=self.body_v6_payload();p["apply"]=True
        events=[]
        def migration(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            self.assertEqual(self.path.read_bytes(),b"old")
        def backup(*args):events.append("backup");return self.fake_backup()
        with patch.object(r,"run_body_v6_migration",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","preview","apply"])
        self.assertEqual(self.path.read_bytes(),b"new")
    def test_body_v6_failed_migration_rolls_back_files(self):
        p=self.body_v6_payload();p["apply"]=True
        with patch.object(r,"run_body_v6_migration",side_effect=[None,None,RuntimeError("migration failed")]),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
    def test_body_v6_unrelated_sql_rejected(self):
        p=self.body_v6_payload()
        name=r.ROOTS[1]+"/other.sql";p["target"][name]=h(b"sql");p["blobs"][name]=base64.b64encode(b"sql").decode()
        with self.assertRaisesRegex(RuntimeError,"Manual review required"):r.plan(self.home,p)
    def test_body_v6_sql_not_allowed_in_normal_deploy(self):
        p=self.body_v6_payload();p["operation"]="deploy"
        with self.assertRaisesRegex(RuntimeError,"Manual review required"):r.plan(self.home,p)

    def qr_payload(self):
        p={**self.payload,"operation":"gym_qr_release","baseline":dict(self.payload["baseline"]),"target":dict(self.payload["target"]),"blobs":dict(self.payload["blobs"])}
        for name in r.QR_SCHEMA_FILES | {r.ROOTS[1]+"/"+n for n in r.QR_RELEASE_BUNDLE}:
            p["target"][name]=h(b"fixture")
            p["blobs"][name]=base64.b64encode(b"fixture").decode()
        return p
    def test_qr_presence_upgrade_exact_bundle(self):
        names = {r.ROOTS[1]+"/"+n for n in ("gym-instances.php","gym-instances.sql","gym-presence-audit.sql","gym-qr.php","migrate-gym-instances.php","migrate-gym-qr-release.php")} | {r.ROOTS[0]+"/"+n for n in ("app.js","gym-instances.js","gym-qr-center.js","gym-qr.js","gym.css","gym.js","index.html","sw.js")}
        added = r.ROOTS[1]+"/gym-presence-audit.sql"
        old = {}
        for name in names-{added}:
            path = self.home/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(b"old")
            old[name] = h(b"old")
        p = {**self.payload,"operation":"gym_qr_release","qr_presence_upgrade":True,"apply":False,
             "baseline_commit":"cca984269b189240cd436b8fe4da867d02167eff",
             "baseline":old,"target":{name:h(b"new") for name in names},
             "blobs":{name:base64.b64encode(b"new").decode() for name in names}}
        r.plan(self.home,p)
        extra = r.ROOTS[1]+"/migrate-unrelated.php"
        p["target"][extra] = h(b"new")
        p["blobs"][extra] = base64.b64encode(b"new").decode()
        with self.assertRaisesRegex(RuntimeError,"exact reviewed files"):
            r.plan(self.home,p)

    def test_category_qr_exact_upgrade_bundle(self):
        names=r.QR_CATEGORY_UPGRADE_FILES
        for name in names:
            path=self.home/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(b"old")
        p={**self.payload,"operation":"gym_qr_release","qr_category_upgrade":True,"apply":False,
           "baseline_commit":r.QR_CATEGORY_UPGRADE_BASE,
           "baseline":{n:h(b"old") for n in names},"target":{n:h(b"new") for n in names},
           "blobs":{n:base64.b64encode(b"new").decode() for n in names}}
        r.plan(self.home,p)
        with patch.object(r,"run_qr_migration",return_value="GYM_QR_RELEASE_SCHEMA_STATE=UPGRADE") as migration,patch.object(r,"run_onboarding_migration"),patch.object(r,"backup") as backup:
            r.deploy(self.home,self.store,p)
            self.assertEqual([x.args[-1] for x in migration.call_args_list],[False])
            backup.assert_not_called()
        p["apply"]=True
        with self.assertRaisesRegex(RuntimeError,"verified Preview"):
            r.plan(self.home,p)
        p["apply"]=False
        p["baseline_commit"]="a"*40
        with self.assertRaisesRegex(RuntimeError,"reviewed baseline"):
            r.plan(self.home,p)
        p["baseline_commit"]=r.QR_CATEGORY_UPGRADE_BASE
        p["target"]["lift-diary-private/migrate-unrelated.php"]=h(b"new")
        with self.assertRaisesRegex(RuntimeError,"exact reviewed files"):
            r.plan(self.home,p)

    def test_qr_presence_workflow_shell_syntax(self):
        workflow = (Path(__file__).resolve().parents[1]/".github/workflows/reg-gym-presence-release.yml").read_text(encoding="utf-8")
        shell = workflow.split('python3 scripts/reg_driver.py | tee',1)[1]
        shell = "python3 scripts/reg_driver.py | tee"+shell
        subprocess.run(["bash","-n"],input=shell.encode(),check=True)
        self.assertIn("GYM_QR_RELEASE_SCHEMA_STATE=(UPGRADE|READY)$'",shell)
        self.assertNotIn("CLUB_ACCESS_RELEASE_SCHEMA_READY",shell)

    def test_qr_preview_only(self):
        p=self.qr_payload()
        with patch.object(r,"run_qr_migration",return_value="GYM_QR_RELEASE_SCHEMA_STATE=PENDING") as m,patch.object(r,"run_onboarding_migration") as o,patch.object(r,"backup") as b:
            r.deploy(self.home,self.store,p)
            self.assertEqual([x.args[-1] for x in m.call_args_list],[False])
            o.assert_called_once_with(self.home,self.store,p,False)
            b.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_qr_verified_backup_before_ddl(self):
        p=self.qr_payload();p["apply"]=True
        events=[]
        def migration(home,store,blobs,apply):
            events.append("apply" if apply else "preview")
            self.assertEqual(self.path.read_bytes(),b"old")
            return "GYM_QR_RELEASE_SCHEMA_STATE=READY" if len([e for e in events if e in {"preview","apply"}])>=3 else "GYM_QR_RELEASE_SCHEMA_STATE=PENDING"
        def backup(*args):events.append("backup");return self.fake_backup()
        with patch.object(r,"run_qr_migration",side_effect=migration),patch.object(r,"run_onboarding_migration"),patch.object(r,"backup",side_effect=backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","preview","apply","preview"])
        self.assertEqual(self.path.read_bytes(),b"new")
    def test_qr_partial_schema_failure_never_changes_files(self):
        p=self.qr_payload();p["apply"]=True
        with patch.object(r,"run_qr_migration",side_effect=["GYM_QR_RELEASE_SCHEMA_STATE=PENDING","GYM_QR_RELEASE_SCHEMA_STATE=PENDING",RuntimeError("partial schema")]),patch.object(r,"run_onboarding_migration"),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
    def test_qr_unrelated_sql_rejected(self):
        p=self.qr_payload()
        name=r.ROOTS[1]+"/other.sql";p["target"][name]=h(b"sql");p["blobs"][name]=base64.b64encode(b"sql").decode()
        with self.assertRaisesRegex(RuntimeError,"Manual review required"):r.plan(self.home,p)
    def test_qr_migrations_blocked_in_regular_deploy(self):
        p=self.qr_payload();p["operation"]="deploy"
        with self.assertRaisesRegex(RuntimeError,"Manual review required|Migration/dependency changes"):r.plan(self.home,p)
    def auth_schema_payload(self,apply=False):
        return {"operation":"auth_schema","baseline_commit":"a"*40,"baseline":{self.name:h(b"old")},"apply":apply}
    def test_auth_schema_preview_never_applies_or_backs_up(self):
        p=self.auth_schema_payload()
        with patch.object(r,"run_auth_schema",return_value=["external_identities"]) as m,patch.object(r,"backup") as b:
            r.auth_schema(self.home,self.store,p)
            m.assert_called_once_with(self.home,self.store,p,False)
            b.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_auth_schema_requires_verified_backup_before_apply(self):
        p=self.auth_schema_payload(True)
        events=[]
        def migration(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            return ["external_identities","external_registration_consents"]
        def backup(*args):
            events.append("backup")
            return self.fake_backup()
        with patch.object(r,"run_auth_schema",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"health"):
            r.auth_schema(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","preview","apply"])
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_auth_schema_invalid_baseline_stops_before_ddl(self):
        p=self.auth_schema_payload(True);self.path.write_bytes(b"drift")
        with patch.object(r,"run_auth_schema") as m,patch.object(r,"backup") as b:
            with self.assertRaisesRegex(RuntimeError,"baseline differs"):r.auth_schema(self.home,self.store,p)
            m.assert_not_called();b.assert_not_called()
    def test_auth_schema_no_file_upload(self):
        p=self.auth_schema_payload(True);p["target"]={}
        with patch.object(r,"run_auth_schema") as m:
            with self.assertRaisesRegex(RuntimeError,"cannot upload"):r.auth_schema(self.home,self.store,p)
            m.assert_not_called()
    def test_auth_schema_no_apply_if_preflight_changed(self):
        p=self.auth_schema_payload(True)
        with patch.object(r,"run_auth_schema",side_effect=[["external_identities"],[]]) as m,patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"changed since preflight"):r.auth_schema(self.home,self.store,p)
            self.assertEqual([x.args[-1] for x in m.call_args_list],[False,False])
    def club_access_schema_payload(self,apply=False):
        names=("migrate-gym-club-access.php","storage.php","validation.php","gym.php","gym-club-access.php","gym-club-access.sql")
        return {"operation":"gym_club_access_schema","baseline_commit":"a"*40,
                "baseline":{self.name:h(b"old")},"apply":apply,
                "club_access_files":{name:"<?php // fixture" for name in names}}
    def test_club_access_schema_preview_never_applies_or_backs_up(self):
        p=self.club_access_schema_payload()
        with patch.object(r,"run_gym_club_access_schema",return_value="PENDING") as migration,patch.object(r,"backup") as backup:
            r.gym_club_access_schema(self.home,self.store,p)
            migration.assert_called_once_with(self.home,self.store,p,False)
            backup.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_club_access_schema_apply_verifies_backup_before_ddl(self):
        p=self.club_access_schema_payload(True)
        events=[];states=["PENDING","PENDING","READY","READY"]
        def migration(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            return states.pop(0)
        def backup(*args):
            events.append("backup")
            return self.fake_backup()
        def verify(dest):
            events.append("verify")
        with patch.object(r,"run_gym_club_access_schema",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_backup",side_effect=verify),patch.object(r,"health"):
            r.gym_club_access_schema(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","verify","preview","apply","preview"])
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_club_access_upgrade_preview_and_apply(self):
        p=self.club_access_schema_payload()
        with patch.object(r,"run_gym_club_access_schema",return_value="UPGRADE_PENDING") as migration,patch.object(r,"backup") as backup:
            r.gym_club_access_schema(self.home,self.store,p)
            migration.assert_called_once_with(self.home,self.store,p,False)
            backup.assert_not_called()
        p=self.club_access_schema_payload(True)
        events=[];states=["UPGRADE_PENDING","UPGRADE_PENDING","READY","READY"]
        def migration(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            return states.pop(0)
        def backup(*args):
            events.append("backup")
            return self.fake_backup()
        with patch.object(r,"run_gym_club_access_schema",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_backup",side_effect=lambda dest:events.append("verify")),patch.object(r,"health"):
            r.gym_club_access_schema(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","verify","preview","apply","preview"])
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_club_access_upgrade_cli_marker(self):
        config=self.home/r.ROOTS[1]/"config.php";config.write_text("<?php return [];")
        p=self.club_access_schema_payload()
        output=b"GYM_CLUB_ACCESS_SCHEMA_STATE=UPGRADE_PENDING\nGYM_CLUB_ACCESS_PREVIEW_OK\n"
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,stdout=output)):
            self.assertEqual(r.run_gym_club_access_schema(self.home,self.store,p,False),"UPGRADE_PENDING")
    def test_club_access_schema_apply_aborts_if_preflight_changes(self):
        p=self.club_access_schema_payload(True)
        events=[];states=["PENDING","READY"]
        def migration(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            return states.pop(0)
        with patch.object(r,"run_gym_club_access_schema",side_effect=migration),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"changed since preflight"):
                r.gym_club_access_schema(self.home,self.store,p)
        self.assertEqual(events,["preview","preview"])
    def test_club_access_schema_already_ready_does_not_back_up(self):
        p=self.club_access_schema_payload(True)
        with patch.object(r,"run_gym_club_access_schema",return_value="READY") as migration,patch.object(r,"backup") as backup:
            r.gym_club_access_schema(self.home,self.store,p)
            migration.assert_called_once_with(self.home,self.store,p,False)
            backup.assert_not_called()
    def test_club_access_schema_rejects_baseline_drift_and_file_upload(self):
        p=self.club_access_schema_payload(True);self.path.write_bytes(b"drift")
        with patch.object(r,"run_gym_club_access_schema") as migration,patch.object(r,"backup") as backup:
            with self.assertRaisesRegex(RuntimeError,"baseline differs"):
                r.gym_club_access_schema(self.home,self.store,p)
            migration.assert_not_called();backup.assert_not_called()
        p=self.club_access_schema_payload();p["target"]={}
        with patch.object(r,"run_gym_club_access_schema") as migration:
            with self.assertRaisesRegex(RuntimeError,"cannot upload"):
                r.gym_club_access_schema(self.home,self.store,p)
            migration.assert_not_called()
    def test_run_club_access_schema_stages_exact_cli_bundle(self):
        config=self.home/r.ROOTS[1]/"config.php";config.write_text("<?php return [];")
        p=self.club_access_schema_payload()
        output=b"GYM_CLUB_ACCESS_SCHEMA_STATE=PENDING\nGYM_CLUB_ACCESS_PREVIEW_OK\n"
        def run(command,**kwargs):
            folder=Path(command[5]).parent
            self.assertEqual(set(x.name for x in folder.iterdir()),set(p["club_access_files"]))
            for name,content in p["club_access_files"].items():
                self.assertEqual((folder/name).read_text(),content)
            self.assertEqual(command[6],"--preview")
            return subprocess.CompletedProcess(command,0,stdout=output)
        with patch.object(r.subprocess,"run",side_effect=run):
            self.assertEqual(r.run_gym_club_access_schema(self.home,self.store,p,False),"PENDING")
    def test_run_club_access_schema_apply_requires_exact_success_marker(self):
        config=self.home/r.ROOTS[1]/"config.php";config.write_text("<?php return [];")
        p=self.club_access_schema_payload(True)
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,stdout=b"GYM_CLUB_ACCESS_SCHEMA_READY\n")) as run:
            self.assertEqual(r.run_gym_club_access_schema(self.home,self.store,p,True),"READY")
            self.assertEqual(run.call_args.args[0][6],"--apply")
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,stdout=b"unexpected\n")):
            with self.assertRaisesRegex(RuntimeError,"Invalid club access apply result"):
                r.run_gym_club_access_schema(self.home,self.store,p,True)
    def test_club_access_schema_driver_streams_only_reviewed_migration_sources(self):
        env={"GITHUB_REF":"refs/heads/main","OPERATION":"gym_club_access_schema","APPLY":"false",
             "BASELINE":"a"*40,"GITHUB_SHA":"b"*40,"SSH_HOST":"example.invalid","SSH_PORT":"22",
             "SSH_USER":"fixture","SSH_PRIVATE_KEY":"fixture-key","SSH_KNOWN_HOSTS":"fixture-host-key"}
        with patch.dict(d.os.environ,env,clear=True),patch.object(d,"git",return_value=b"b"*40),patch.object(d,"tree",return_value={self.name:"oid"}),patch.object(d,"manifest",return_value={self.name:h(b"old")}),patch.object(d.subprocess,"run") as run:
            run.return_value.returncode=0
            d.main()
            payload=json.loads(run.call_args.kwargs["input"].splitlines()[1])
            self.assertEqual(payload["operation"],"gym_club_access_schema")
            self.assertFalse(payload["apply"])
            self.assertEqual(set(payload["club_access_files"]),{"migrate-gym-club-access.php","storage.php","validation.php","gym.php","gym-club-access.php","gym-club-access.sql"})
            self.assertNotIn("target",payload);self.assertNotIn("blobs",payload)
    def club_release_payload(self,apply=False):
        p=json.loads(json.dumps(self.payload))
        p.update(operation="gym_club_access_release",apply=apply)
        for name in r.CLUB_SCHEMA_FILES:
            p["target"][name]=h(b"fixture")
            p["blobs"][name]=base64.b64encode(b"fixture").decode()
        return p
    def club_update_payload(self,apply=False):
        p={"operation":"gym_club_access_release","club_access_update":True,
           "baseline_commit":r.CLUB_UPDATE_BASE,"target_commit":"b"*40,
           "apply":apply,"baseline":{},"target":{},"blobs":{}}
        for name in sorted(r.CLUB_UPDATE_FILES):
            path=r.safe_path(self.home,name)
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(b"old")
            p["baseline"][name]=h(b"old")
            p["target"][name]=h(b"new")
            p["blobs"][name]=base64.b64encode(b"new").decode()
        return p
    def aead_release_payload(self):
        names={r.ROOTS[1]+"/gym-club-access.php",r.ROOTS[1]+"/gym-club-access.sql"} | {r.ROOTS[0]+"/"+n for n in (
            "app.js","club-admin.js","gym-qr-center.js","gym-qr-labels.js","gym.css","gym.js","index.html","sw.js")}
        for name in names:
            r.safe_path(self.home,name).write_bytes(b"old")
        return {"operation":"gym_code_aead_release","apply":False,"baseline_commit":"5d115c1d1bfe4ff3f2aae37fd1c0869a1c6e888d","target_commit":"b"*40,
                "baseline":{n:h(b"old") for n in names},"target":{n:h(b"new") for n in names},
                "blobs":{n:base64.b64encode(b"new").decode() for n in names}}

    def test_aead_release_preview_and_pending_guard(self):
        p=self.aead_release_payload()
        with patch.object(r,"run_onboarding_migration"),patch.object(r,"run_gym_club_access_schema",return_value="READY") as schema,patch.object(r,"backup") as backup:
            r.deploy(self.home,self.store,p)
            schema.assert_called_once_with(self.home,self.store,p,False)
            backup.assert_not_called()
        p["apply"]=True
        with patch.object(r,"run_onboarding_migration"),patch.object(r,"run_gym_club_access_schema",return_value="UPGRADE_PENDING"),patch.object(r,"backup") as backup:
            with self.assertRaises(RuntimeError):
                r.deploy(self.home,self.store,p)
            backup.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")

    def test_aead_release_apply_and_rollback(self):
        p=self.aead_release_payload()
        p["apply"]=True
        with patch.object(r,"run_onboarding_migration"),patch.object(r,"run_gym_club_access_schema",side_effect=["READY","READY","UPGRADE_PENDING"]) as schema,patch.object(r,"health"),patch.object(r,"backup",side_effect=self.fake_backup):
            with self.assertRaises(RuntimeError):
                r.deploy(self.home,self.store,p)
            self.assertTrue(all(not call.args[-1] for call in schema.call_args_list))
        self.assertTrue(all(r.safe_path(self.home,n).read_bytes()==b"old" for n in p["baseline"]))
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"rolled_back")

    def test_aead_release_rejects_wrong_installed_baseline(self):
        p=self.aead_release_payload()
        p["baseline_commit"]="a"*40
        with self.assertRaisesRegex(RuntimeError,"confirmed installed baseline"):
            r.plan(self.home,p)

    def test_aead_release_contains_exact_ten_reviewed_paths(self):
        p=self.aead_release_payload()
        expected={r.ROOTS[1]+"/gym-club-access.php",r.ROOTS[1]+"/gym-club-access.sql"} | {r.ROOTS[0]+"/"+n for n in (
            "app.js","club-admin.js","gym-qr-center.js","gym-qr-labels.js","gym.css","gym.js","index.html","sw.js")}
        self.assertEqual(set(p["target"]),expected)
        # Deleting a tracked path is rejected before the AEAD allowlist check.
        path=r.ROOTS[0]+"/gym-qr-labels.js"
        p["target"].pop(path)
        p["blobs"].pop(path)
        with self.assertRaisesRegex(RuntimeError,"Deletion requires manual release"):
            r.plan(self.home,p)
        # A missing change without deletion still violates the reviewed set.
        p=self.aead_release_payload()
        p["target"][path]=p["baseline"][path]
        p["blobs"].pop(path)
        with self.assertRaisesRegex(RuntimeError,"exact reviewed ten-file set"):
            r.plan(self.home,p)

    def test_aead_release_rejects_extra_files(self):
        p=self.aead_release_payload()
        p["target"][self.added]=h(b"extra")
        p["blobs"][self.added]=base64.b64encode(b"extra").decode()
        with self.assertRaises(RuntimeError):
            r.plan(self.home,p)

    def test_club_update_preview_rechecks_schema_without_backup(self):
        p=self.club_update_payload()
        with patch.object(r,"run_onboarding_migration") as onboarding,patch.object(r,"run_gym_club_access_schema",return_value="READY") as schema,patch.object(r,"backup") as backup:
            r.deploy(self.home,self.store,p)
            onboarding.assert_called_once_with(self.home,self.store,p,False)
            schema.assert_called_once_with(self.home,self.store,p,False)
            backup.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_club_update_rejects_wrong_baseline_and_extra_sql(self):
        p=self.club_update_payload()
        p["baseline_commit"]="a"*40
        with self.assertRaisesRegex(RuntimeError,"installed access baseline"):r.plan(self.home,p)
        p["baseline_commit"]=r.CLUB_UPDATE_BASE
        name=next(iter(r.CLUB_SCHEMA_FILES))
        p["target"][name]=h(b"new")
        p["blobs"][name]=base64.b64encode(b"new").decode()
        with self.assertRaisesRegex(RuntimeError,"exact reviewed files"):r.plan(self.home,p)
    def test_club_update_verified_apply_no_schema_changes(self):
        p=self.club_update_payload(True)
        with patch.object(r,"run_onboarding_migration") as onboarding,patch.object(r,"run_gym_club_access_schema",return_value="READY") as schema,patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
            self.assertEqual([x.args[-1] for x in onboarding.call_args_list],[False,False])
            self.assertEqual([x.args[-1] for x in schema.call_args_list],[False,False,False])
        self.assertEqual(self.path.read_bytes(),b"new")
    def test_club_release_preview_is_read_only(self):
        p=self.club_release_payload()
        with patch.object(r,"run_onboarding_migration") as onboarding,patch.object(r,"run_gym_club_access_schema",return_value="READY") as schema,patch.object(r,"backup") as backup:
            r.deploy(self.home,self.store,p)
            onboarding.assert_called_once_with(self.home,self.store,p,False)
            schema.assert_called_once_with(self.home,self.store,p,False)
            backup.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_club_release_pending_refuses_before_backup(self):
        p=self.club_release_payload(True)
        with patch.object(r,"run_onboarding_migration"),patch.object(r,"run_gym_club_access_schema",return_value="PENDING"),patch.object(r,"backup") as backup:
            with self.assertRaisesRegex(RuntimeError,"must already be READY"):r.deploy(self.home,self.store,p)
            backup.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_club_release_apply_rechecks_after_verified_backup_and_never_runs_ddl(self):
        p=self.club_release_payload(True)
        with patch.object(r,"run_onboarding_migration") as onboarding,patch.object(r,"run_gym_club_access_schema",return_value="READY") as schema,patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
            self.assertEqual([x.args[-1] for x in onboarding.call_args_list],[False,False])
            self.assertEqual([x.args[-1] for x in schema.call_args_list],[False,False,False])
        self.assertEqual(self.path.read_bytes(),b"new")
    def test_club_release_schema_drift_refuses_before_write(self):
        p=self.club_release_payload(True)
        with patch.object(r,"run_onboarding_migration"),patch.object(r,"run_gym_club_access_schema",side_effect=["READY","PENDING"]),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"changed since preflight"):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_club_release_rejects_unrelated_sql(self):
        p=self.club_release_payload()
        name=r.ROOTS[1]+"/unreviewed.sql"
        p["target"][name]=h(b"fixture")
        p["blobs"][name]=base64.b64encode(b"fixture").decode()
        with self.assertRaisesRegex(RuntimeError,"Manual review"):r.plan(self.home,p)
    def test_club_release_postcheck_failure_rolls_back_files(self):
        p=self.club_release_payload(True)
        with patch.object(r,"run_onboarding_migration"),patch.object(r,"run_gym_club_access_schema",side_effect=["READY","READY","PENDING"]),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
    def test_onboarding_preview_does_not_apply(self):
        p={**self.payload,"operation":"onboarding_release"}
        with patch.object(r,"run_onboarding_migration") as m,patch.object(r,"backup") as b:
            r.deploy(self.home,self.store,p)
            m.assert_called_once_with(self.home,self.store,p,False)
            b.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_onboarding_backup_before_migration_and_files(self):
        p={**self.payload,"operation":"onboarding_release","apply":True}
        events=[]
        def migration(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            self.assertEqual(self.path.read_bytes(),b"old")
        def backup(*args):events.append("backup");return self.fake_backup()
        with patch.object(r,"run_onboarding_migration",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","preview","apply"])
        self.assertEqual(self.path.read_bytes(),b"new")
    def test_onboarding_migration_failure_leaves_old_files(self):
        p={**self.payload,"operation":"onboarding_release","apply":True}
        def migration(home,store,payload,apply):
            if apply:raise RuntimeError("fixture failure")
        with patch.object(r,"run_onboarding_migration",side_effect=migration),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"Deployment failed"):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/self.added).exists())
    def test_regular_migration_adapter_checks_actual_pending_list(self):
        manifest=[{"id":"202612130001_onboarding_data","table":"accounts","column":"onboarding_data","type":"JSON"}]
        files={name:"fixture" for name in ("migration_engine.php","mysql_schema_metadata.php","migration_preview.php")}
        files["migrations.json"]=json.dumps(manifest)
        config=self.home/r.ROOTS[1]/"config.php"
        config.write_text("<?php /* fixture */")
        metadata={"columns":[],"indexes":[],"foreign_keys":[]}
        payload=dict(operation="deploy",preview_files=files,contract={},expected_metadata=metadata)
        with patch.object(r,"schema_audit") as audit,patch.object(r.subprocess,"run") as run:
            def php(command,**kwargs):
                self.assertEqual(Path(command[-2]).name,"migration_preview.php")
                self.assertEqual({p.name for p in Path(command[-2]).parent.iterdir()},set(files))
                return subprocess.CompletedProcess(command,0,json.dumps({"metadata":metadata,"pending":pending}).encode())
            run.side_effect=php
            pending=[]
            r.run_onboarding_migration(self.home,self.store,payload,False)
            pending=[manifest[0]["id"]]
            with self.assertRaisesRegex(RuntimeError,"must already be installed"):
                r.run_onboarding_migration(self.home,self.store,payload,False)
            self.assertEqual(audit.call_count,2)
            with self.assertRaisesRegex(RuntimeError,"apply code missing"):
                r.run_onboarding_migration(self.home,self.store,payload,True)
            self.assertEqual(run.call_count,2)

    def test_onboarding_migration_rejects_other_manifest(self):
        p={"preview_files":{name:"[]" for name in ["migration_engine.php","mysql_schema_metadata.php","migration_preview.php","migrations.json","onboarding_migration_apply.php"]}}
        with patch.object(r,"schema_audit") as audit,patch.object(r.subprocess,"run") as run:
            with self.assertRaisesRegex(RuntimeError,"Only exact onboarding migration"):r.run_onboarding_migration(self.home,self.store,p,True)
            audit.assert_not_called();run.assert_not_called()
    def test_gym_links_preview_does_not_backup_or_apply(self):
        p={"baseline":{self.name:h(b"old")},"apply":False}
        with patch.object(r,"run_gym_links",return_value=4) as m,patch.object(r,"backup") as b:
            r.gym_links(self.home,self.store,p)
            m.assert_called_once_with(self.home,self.store,p,False)
            b.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_gym_links_backup_before_apply_and_verify(self):
        p={"baseline":{self.name:h(b"old")},"apply":True}
        events=[]
        def run(home,store,payload,apply):
            events.append("apply" if apply else "preview")
            return 0 if len(events)>2 else 4
        def backup(*args):events.append("backup");return self.fake_backup()
        with patch.object(r,"run_gym_links",side_effect=run),patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_backup"),patch.object(r,"health"):
            r.gym_links(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","apply","preview"])
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_gym_links_drift_refuses_before_sql(self):
        p={"baseline":{self.name:h(b"other")},"apply":True}
        with patch.object(r,"run_gym_links") as m,patch.object(r,"backup") as b:
            with self.assertRaisesRegex(RuntimeError,"Baseline differs"):r.gym_links(self.home,self.store,p)
            m.assert_not_called();b.assert_not_called()

    def test_schema_inventory_queries_metadata_only_in_read_only_transaction(self):
        config=self.home/r.ROOTS[1]/"config.php"
        config.write_text("<?php return [];")
        result={"tables":[["accounts","BASE TABLE","InnoDB"]],"columns":[["accounts","login","varchar(80)","NO","PRI",""]],"indexes":[],"foreign_keys":[],"triggers":[]}
        fake=subprocess.CompletedProcess(args=[],returncode=0,stdout=(json.dumps(result)+"\n").encode())
        with patch.object(r.subprocess,"run",return_value=fake) as run:
            r.schema_inventory(self.home,{"operation":"schema_inventory","apply":False})
        command=run.call_args.args[0]
        code=command[command.index("-r")+1]
        self.assertIn("START TRANSACTION READ ONLY",code)
        self.assertIn("information_schema.TABLES",code)
        self.assertIn("information_schema.COLUMNS",code)
        self.assertIn("information_schema.STATISTICS",code)
        self.assertIn("information_schema.KEY_COLUMN_USAGE",code)
        self.assertIn("information_schema.TRIGGERS",code)
        self.assertIn("ROLLBACK",code)
        self.assertNotRegex(code,r"(?i)\b(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|TRUNCATE)\b")
        self.assertNotIn("FROM accounts",code)
        self.assertNotIn("SELECT *",code)
    def test_schema_inventory_rejects_apply(self):
        with self.assertRaisesRegex(RuntimeError,"read-only"):
            r.schema_inventory(self.home,{"operation":"schema_inventory","apply":True})
    def test_schema_inventory_driver_is_read_only(self):
        env={"GITHUB_REF":"refs/heads/main","OPERATION":"schema_inventory","APPLY":"false",
             "SSH_HOST":"example.invalid","SSH_PORT":"22","SSH_USER":"fixture",
             "SSH_PRIVATE_KEY":"fixture-key","SSH_KNOWN_HOSTS":"fixture-host-key"}
        with patch.dict(d.os.environ,env,clear=True),patch.object(d.subprocess,"run") as run:
            run.return_value.returncode=0
            d.main()
            args=run.call_args.args[0]
            self.assertIn("StrictHostKeyChecking=yes",args)
            payload=json.loads(run.call_args.kwargs["input"].splitlines()[1])
            self.assertEqual(payload,{"operation":"schema_inventory","apply":False})

    def test_backup_inventory_is_read_only_and_verifies_managed_and_oneoff_snapshots(self):
        baseline={"baseline_commit":"b"*40,"apply":False,"operation":"backup_inventory",
                  "baseline":{self.name:h(b"old")},
                  "gym_pass_baseline":{n:h(("old-"+n).encode()) for n in r.GYM_PASS_BACKUP_FILES}}
        folder=self.store/"20261214T173620Z-abcdef123456"
        folder.mkdir(mode=0o700)
        r.atomic_write(folder/"files.tar.gz",b"archive-fixture")
        r.atomic_write(folder/"database.sql",b"sql-fixture")
        (folder/"database.sql").chmod(0o644)
        r.write_json(folder/"checksums.json",{n:r.digest(folder/n) for n in ("files.tar.gz","database.sql")})
        r.write_json(folder/"journal.json",{"state":"deployed","target_commit":"b"*40})
        (folder/"previous").mkdir(mode=0o700)
        r.write_json(self.store/"active.json",{"id":folder.name})
        gym=self.home/".gym-pass-fixture"
        gym.mkdir(mode=0o700)
        for n in r.GYM_PASS_BACKUP_FILES:
            (gym/n.rsplit("/",1)[1]).write_bytes(("old-"+n).encode())
            (gym/n.rsplit("/",1)[1]).chmod(0o644)
        before={str(p.relative_to(self.home)):r.digest(p) for p in self.home.rglob("*") if p.is_file()}
        output=io.StringIO()
        with patch.object(r.sys,"stdout",output):
            r.backup_inventory(self.home,self.store,baseline)
        after={str(p.relative_to(self.home)):r.digest(p) for p in self.home.rglob("*") if p.is_file()}
        self.assertEqual(before,after)
        out=output.getvalue()
        self.assertIn("BACKUP_INVENTORY_CHECKSUM_OK=1",out)
        self.assertIn("BACKUP_ITEM_01_FLAGS=MODE_database.sql_0644",out)
        self.assertIn("BACKUP_INVENTORY_GYM_PASS_HASH_MATCH=1",out)
        self.assertIn("gym.js:MATCH:0644",out)
        self.assertIn("BACKUP_INVENTORY_ACTIVE_JOURNAL_TARGET_MATCHES_CURRENT=1",out)
        self.assertIn("BACKUP_INVENTORY_READ_ONLY",out)
        self.assertIn("GYM_PASS_ITEM_01=",out)
        self.assertIn("GYM_PASS_ITEM_01_FILES=",out)
        self.assertNotIn(folder.name,out)
        self.assertNotIn("sql-fixture",out)
        self.assertNotIn("archive-fixture",out)

    def test_backup_inventory_reports_checksum_mismatch_without_mutation(self):
        payload={"baseline_commit":"b"*40,"apply":False,"operation":"backup_inventory",
                 "baseline":{self.name:h(b"old")},
                 "gym_pass_baseline":{n:h(("old-"+n).encode()) for n in r.GYM_PASS_BACKUP_FILES}}
        folder=self.store/"20261214T173620Z-abcdef123456"
        folder.mkdir(mode=0o700)
        r.atomic_write(folder/"files.tar.gz",b"archive-fixture")
        r.atomic_write(folder/"database.sql",b"sql-fixture")
        r.write_json(folder/"checksums.json",{"files.tar.gz":"0"*64,"database.sql":r.digest(folder/"database.sql")})
        output=io.StringIO()
        with patch.object(r.sys,"stdout",output):
            r.backup_inventory(self.home,self.store,payload)
        self.assertIn("BACKUP_INVENTORY_CHECKSUM_FAILED=1",output.getvalue())
        self.assertTrue((folder/"files.tar.gz").exists())

    def test_backup_inventory_rejects_live_file_drift_and_apply(self):
        payload={"baseline_commit":"b"*40,"apply":False,"operation":"backup_inventory",
                 "baseline":{self.name:h(b"other")},
                 "gym_pass_baseline":{n:h(("old-"+n).encode()) for n in r.GYM_PASS_BACKUP_FILES}}
        with self.assertRaisesRegex(RuntimeError,"differs from reviewed baseline"):
            r.backup_inventory(self.home,self.store,payload)
        payload["baseline"]={self.name:h(b"old")}
        payload["apply"]=True
        with self.assertRaisesRegex(RuntimeError,"read-only"):
            r.backup_inventory(self.home,self.store,payload)

    def test_backup_inventory_driver_is_read_only(self):
        env={"GITHUB_REF":"refs/heads/main","OPERATION":"backup_inventory","APPLY":"false",
             "BASELINE":"a"*40,"GITHUB_SHA":"b"*40,"SSH_HOST":"example.invalid","SSH_PORT":"22",
             "SSH_USER":"fixture","SSH_PRIVATE_KEY":"fixture-key","SSH_KNOWN_HOSTS":"fixture-host-key"}
        app_tree={self.name:"oid"}
        gym_tree={n:"oid-"+str(i) for i,n in enumerate(d.GYM_PASS_BACKUP_FILES)}
        with patch.dict(d.os.environ,env,clear=True),patch.object(d,"git",return_value=b"b"*40),patch.object(d,"tree",side_effect=lambda commit: gym_tree if commit=="4c100b42fd1ac888777425fcd06fc6d6d1d3892c" else app_tree),patch.object(d,"manifest",side_effect=[{self.name:h(b"old")},{n:h(("old-"+n).encode()) for n in d.GYM_PASS_BACKUP_FILES}]),patch.object(d.subprocess,"run") as run:
            run.return_value.returncode=0
            d.main()
            args=run.call_args.args[0]
            self.assertIn("StrictHostKeyChecking=yes",args)
            payload=json.loads(run.call_args.kwargs["input"].splitlines()[1])
            self.assertEqual(payload["operation"],"backup_inventory")
            self.assertFalse(payload["apply"])
            self.assertEqual(set(payload["gym_pass_baseline"]),set(d.GYM_PASS_BACKUP_FILES))

    def test_retention_cron_preserves_unrelated_entries_and_is_idempotent(self):
        original=b"# user jobs\nMAILTO=example.invalid\n*/5 * * * * php /home/fixture/push-cron.php\n"
        line=r.retention_cron_line("/usr/bin/php","/home/fixture/lift-diary-private/maintenance-cron.php")
        planned=r.retention_cron_plan(original,line)
        self.assertEqual(planned,original+line+b"\n")
        self.assertEqual(r.retention_cron_plan(planned,line),planned)
        self.assertEqual(r.retention_cron_plan(b"MAILTO=example.invalid",line),b"MAILTO=example.invalid\n"+line+b"\n")
        with self.assertRaisesRegex(RuntimeError,"Conflicting"):
            r.retention_cron_plan(original+b"0 1 * * * php /other/maintenance-cron.php --apply\n",line)
        with self.assertRaisesRegex(RuntimeError,"Conflicting"):
            r.retention_cron_plan(planned+line+b"\n",line)
        with self.assertRaisesRegex(RuntimeError,"Unsupported"):
            r.retention_cron_line("/usr/bin/php","/home/fixture/a%file.php")
    def test_retention_cron_preview_and_apply_verify_existing_crontab(self):
        script=r.safe_path(self.home,r.RETENTION_CRON_SCRIPT)
        script.write_bytes(b"fixture")
        payload={"operation":"retention_cron","apply":False,"baseline_commit":"a"*40,"baseline":{r.RETENTION_CRON_SCRIPT:h(b"fixture"),self.name:h(b"old")}}
        journal=self.store/"20261214T000000Z-abcdef123456"
        journal.mkdir()
        r.write_json(journal/"journal.json",{"state":"deployed"})
        original=b"0 * * * * php /fixture/push-cron.php\n"
        planned=r.retention_cron_plan(original,r.retention_cron_line("/usr/bin/php",script))
        which=lambda name:"/usr/bin/"+name
        with patch.object(r,"active",return_value=journal),patch.object(r.shutil,"which",side_effect=which),patch.object(r,"read_user_crontab",return_value=original),patch.object(r,"run_retention_cli") as cli,patch.object(r.subprocess,"run") as run:
            r.retention_cron(self.home,self.store,payload)
            cli.assert_called_once_with("/usr/bin/php",script,False)
            run.assert_not_called()
        payload["apply"]=True
        with patch.object(r,"active",return_value=journal),patch.object(r.shutil,"which",side_effect=which),patch.object(r,"read_user_crontab",side_effect=[original,original,planned]),patch.object(r,"run_retention_cli") as cli,patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0)) as run,patch.object(r,"health"):
            r.retention_cron(self.home,self.store,payload)
            self.assertEqual([x.args[-1] for x in cli.call_args_list],[False,True])
            self.assertEqual(run.call_args.kwargs["input"],planned)
        with patch.object(r,"active",return_value=journal),patch.object(r.shutil,"which",side_effect=which),patch.object(r,"read_user_crontab",side_effect=[original,b"changed\n"]),patch.object(r,"run_retention_cli") as cli,patch.object(r.subprocess,"run") as run,patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"changed during review"):
                r.retention_cron(self.home,self.store,payload)
            run.assert_not_called()
            self.assertEqual(cli.call_count,1)
    def test_retention_cli_output_is_aggregate_and_bounded(self):
        output=b"RETENTION_MODE=preview\nRETENTION_EXPIRED_SESSIONS=3\nRETENTION_EXPIRED_LOGIN_ATTEMPTS=5\nRETENTION_PREVIEW_ONLY\n"
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,stdout=output)):
            r.run_retention_cli("/usr/bin/php",self.path,False)
        with patch.object(r.subprocess,"run",return_value=subprocess.CompletedProcess([],0,stdout=output+b"unexpected\n")):
            with self.assertRaisesRegex(RuntimeError,"Invalid retention CLI"):
                r.run_retention_cli("/usr/bin/php",self.path,False)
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
    def gym_payload(self):
        p=json.loads(json.dumps(self.payload))
        for name in r.GYM_INSTALL_FILES:
            path=r.ROOTS[1]+"/"+name
            p["target"][path]=h(b"fixture")
            p["blobs"][path]=base64.b64encode(b"fixture").decode()
        p["operation"]="gym_release"
        return p
    def test_gym_migration_restricted_to_explicit_mode(self):
        p=self.gym_payload()
        r.plan(self.home,p)
        p["operation"]="deploy"
        with self.assertRaisesRegex(RuntimeError,"Manual review|Migration/dependency"):r.plan(self.home,p)
    def test_gym_unrelated_sql_rejected(self):
        p=self.gym_payload()
        name=r.ROOTS[1]+"/other.sql"
        p["target"][name]=h(b"fixture")
        p["blobs"][name]=base64.b64encode(b"fixture").decode()
        with self.assertRaisesRegex(RuntimeError,"Manual review"):r.plan(self.home,p)
    def test_gym_preview_never_applies(self):
        p=self.gym_payload()
        with patch.object(r,"run_gym_migration") as m,patch.object(r,"backup") as b:
            r.deploy(self.home,self.store,p)
            self.assertEqual(m.call_count,1)
            self.assertFalse(m.call_args.args[-1])
            b.assert_not_called()
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_gym_backup_precedes_migration(self):
        p=self.gym_payload();p["apply"]=True
        events=[]
        def migration(home,store,blobs,apply):events.append("apply" if apply else "preview")
        def backup(*args):events.append("backup");return self.fake_backup()
        with patch.object(r,"run_gym_migration",side_effect=migration),patch.object(r,"backup",side_effect=backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,p)
        self.assertEqual(events,["preview","backup","apply"])
        self.assertEqual(self.path.read_bytes(),b"new")
    def test_gym_failed_migration_leaves_old_files(self):
        p=self.gym_payload();p["apply"]=True
        with patch.object(r,"run_gym_migration",side_effect=[None,RuntimeError("migration failed")]),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):r.deploy(self.home,self.store,p)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/r.ROOTS[1]/"gym.sql").exists())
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
    def test_verify_restore_checks_files_and_sql_markers_without_executing_sql(self):
        dump=b"-- MySQL dump\\n-- Dump completed on 2026-12-07\\n"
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
    def stream_fixture(self,corrupt=False):
        payload={k:v for k,v in self.payload.items() if k!="blobs"}
        names=sorted(self.payload["blobs"])
        payload["stream_names"]=names
        data="".join(self.payload["blobs"][name]+"\n\n" for name in names)
        if corrupt:
            data=base64.b64encode(b"wrong").decode()+"\n\n"+data.split("\n\n",1)[1]
        stage=self.store/"stage"
        stage.mkdir()
        r.receive_release_stream(io.StringIO(data),payload,stage)
        return payload
    def test_stream_preview_and_actual_deploy(self):
        payload=self.stream_fixture()
        r.deploy(self.home,self.store,payload)
        self.assertEqual(self.path.read_bytes(),b"old")
        payload["apply"]=True
        with patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            r.deploy(self.home,self.store,payload)
            self.assertEqual(self.path.read_bytes(),b"new")
            r.rollback(self.home,self.store,{"backup_id":r.active(self.store).name,"apply":True})
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_corrupt_stream_never_changes_live_files(self):
        with self.assertRaisesRegex(RuntimeError,"checksum mismatch"):
            self.stream_fixture(corrupt=True)
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertIsNone(r.active(self.store))
    def test_truncated_stream_never_changes_live_files(self):
        payload={k:v for k,v in self.payload.items() if k!="blobs"}
        payload["stream_names"]=sorted(self.payload["blobs"])
        stage=self.store/"stage"
        stage.mkdir()
        with self.assertRaisesRegex(RuntimeError,"Truncated"):
            r.receive_release_stream(io.StringIO(""),payload,stage)
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_bin_allowed_only_for_wardrobe_fit(self):
        for name,allowed in [(r.ROOTS[0]+"/avatar/wardrobe/fit/male-shirt.bin",True),(r.ROOTS[0]+"/unsafe.bin",False)]:
            payload=json.loads(json.dumps(self.payload))
            payload["target"][name]=h(b"fit")
            payload["blobs"][name]=base64.b64encode(b"fit").decode()
            if allowed:r.plan(self.home,payload)
            else:
                with self.assertRaisesRegex(RuntimeError,"Manual review"):r.plan(self.home,payload)
    def test_only_root_htaccess_is_eligible_for_reviewed_deploy(self):
        for name,accepted in [(r.ROOTS[0]+"/.htaccess",True),(r.ROOTS[0]+"/nested/.htaccess",False)]:
            payload=json.loads(json.dumps(self.payload))
            payload["target"][name]=h(b"fixture config")
            payload["blobs"][name]=base64.b64encode(b"fixture config").decode()
            if accepted:r.plan(self.home,payload)
            else:
                with self.assertRaisesRegex(RuntimeError,"Manual review"):r.plan(self.home,payload)
    def test_header_check_failure_rolls_back_root_config(self):
        name=r.ROOTS[0]+"/.htaccess"
        self.payload["target"][name]=h(b"fixture config")
        self.payload["blobs"][name]=base64.b64encode(b"fixture config").decode()
        self.payload["apply"]=True
        with patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"),patch.object(r,"verify_avatar_headers",side_effect=RuntimeError("policy mismatch")):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):r.deploy(self.home,self.store,self.payload)
        self.assertFalse((self.home/name).exists())
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_actual_file_archive(self):
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(b"fixture database dump")):
            dest=r.backup(self.home,self.store)
            r.verify_backup(dest)
            with r.tarfile.open(dest/"files.tar.gz") as t:
                self.assertEqual(t.extractfile(self.name).read(),b"old")
            (dest/"database.sql").write_bytes(b"tampered")
            with self.assertRaisesRegex(RuntimeError,"checksum mismatch"):
                r.verify_backup(dest)
    def staging_fixture(self):
        import hashlib
        files=[{"name":n,"size":len(base64.b64decode(self.payload["blobs"][n]))} for n in sorted(self.payload["blobs"])]
        raw=b"".join(base64.b64decode(self.payload["blobs"][f["name"]]) for f in files)
        spec={k:self.payload[k] for k in ("baseline_commit","baseline","target")}
        spec.update(files=files,parts=[{"size":len(raw),"sha256":h(raw)}])
        rid=h(json.dumps(spec,sort_keys=True,separators=(",",":")).encode())
        return {"release_id":rid,"spec":spec},raw
    def test_resume_then_preview_and_apply(self):
        common,raw=self.staging_fixture()
        r.stage_status(self.home,self.store,common,io.StringIO(""))
        r.stage_part(self.store,{**common,"part_index":0},io.StringIO(base64.b64encode(raw).decode()+"\n"))
        stage=r.stage_path(self.store,common["release_id"])
        self.assertTrue(r.valid_part(r.part_path(stage,0),common["spec"]["parts"][0]))
        with patch("builtins.print") as log:
            r.stage_status(self.home,self.store,common,io.StringIO(""))
            log.assert_called_with("STAGE_PRESENT=[0]",flush=True)
        payload={k:v for k,v in self.payload.items() if k!="blobs"}
        req={**payload,**common,"finish_operation":"deploy"}
        with patch.object(r,"run_onboarding_migration"),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"health"):
            r.stage_finish(self.home,self.store,req,io.StringIO(""))
            self.assertEqual(self.path.read_bytes(),b"old")
            self.assertTrue(stage.exists())
            req["apply"]=True
            r.stage_finish(self.home,self.store,req,io.StringIO(""))
            self.assertEqual(self.path.read_bytes(),b"new")
            self.assertFalse(stage.exists())
            r.rollback(self.home,self.store,{"backup_id":r.active(self.store).name,"apply":True})
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_corrupt_part_does_not_replace_valid_part(self):
        common,raw=self.staging_fixture()
        req={**common,"part_index":0}
        r.stage_part(self.store,req,io.StringIO(base64.b64encode(raw).decode()+"\n"))
        with self.assertRaisesRegex(RuntimeError,"Part checksum mismatch"):
            r.stage_part(self.store,req,io.StringIO(base64.b64encode(b"bad").decode()+"\n"))
        p=r.part_path(r.stage_path(self.store,common["release_id"]),0)
        self.assertEqual(p.read_bytes(),raw)
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_missing_part_blocks_finish(self):
        common,raw=self.staging_fixture()
        req={**{k:v for k,v in self.payload.items() if k!="blobs"},**common,"finish_operation":"deploy","apply":True}
        with self.assertRaisesRegex(RuntimeError,"Missing or corrupt staged part"):
            r.stage_finish(self.home,self.store,req,io.StringIO(""))
        self.assertEqual(self.path.read_bytes(),b"old")
    def test_manifest_id_mismatch(self):
        common,raw=self.staging_fixture()
        common["release_id"]="0"*64
        with self.assertRaisesRegex(RuntimeError,"manifest checksum mismatch"):
            r.stage_status(self.home,self.store,common,io.StringIO(""))
    def test_stage_status_rejects_live_drift(self):
        common,raw=self.staging_fixture()
        self.path.write_bytes(b"drift")
        with self.assertRaisesRegex(RuntimeError,"Baseline differs"):
            r.stage_status(self.home,self.store,common,io.StringIO(""))
    def test_prepare_parts_and_real_bootstrap_requests(self):
        # Exercise several independent subprocesses and a file split across a
        # part boundary. Use smaller part size to keep unit tests quick.
        payload={k:v for k,v in self.payload.items() if k!="blobs"}
        entries={self.name:"one",self.added:"two"}
        values={"one":b"new","two":b"added"}
        with tempfile.TemporaryDirectory() as tmp,patch.object(d,"PART_SIZE",4),patch.object(r,"PART_SIZE",4),patch.object(d,"content",side_effect=lambda oid:values[oid]):
            folder=Path(tmp)
            rid,spec,total=d.prepare_parts(folder,entries,payload)
            self.assertEqual(total,8)
            self.assertEqual(len(spec["parts"]),2)
            common={"release_id":rid,"spec":spec}
            r.stage_status(self.home,self.store,common,io.StringIO(""))
            for i in range(2):
                raw=(folder/("part-%04d"%i)).read_bytes()
                r.stage_part(self.store,{**common,"part_index":i},io.StringIO(base64.b64encode(raw).decode()+"\n"))
            with patch.object(r,"run_onboarding_migration"):
                r.stage_finish(self.home,self.store,{**payload,**common,"finish_operation":"deploy"},io.StringIO(""))
            self.assertEqual(self.path.read_bytes(),b"old")
        code="import sys,json; p=json.loads(sys.stdin.readline()); print('STAGE_PRESENT=[]',flush=True)"
        lines=d.send_request([sys.executable,"-c",d.BOOTSTRAP],code,{"operation":"stage_status"},timeout=10)
        self.assertIn("REMOTE_PYTHON_STARTED",lines)
        self.assertIn("STAGE_PRESENT=[]",lines)
    def test_retry_resumes_acknowledged_parts(self):
        payload={k:v for k,v in self.payload.items() if k!="blobs"}
        entries={self.name:"one",self.added:"two"}
        with tempfile.TemporaryDirectory() as tmp,patch.object(d,"PART_SIZE",4),patch.object(d,"content",side_effect=lambda oid:{"one":b"new","two":b"added"}[oid]):
            requests=[]
            def fake(args,code,request,**kwargs):
                requests.append(request)
                if request["operation"]=="stage_status":return ["STAGE_PRESENT=[0]"]
                if request["operation"]=="stage_part":
                    i=request["part_index"]
                    return ["PART_VERIFIED=%d:%s"%(i,request["spec"]["parts"][i]["sha256"])]
                raise AssertionError("Unexpected request")
            with patch.object(d,"request_retry",side_effect=fake),patch.object(d,"send_request",return_value=["STAGE_FINISH_OK"]) as finish:
                d.resumable_release([],"",dict(payload,operation="deploy"),entries,Path(tmp))
                self.assertEqual([x.get("part_index") for x in requests if x["operation"]=="stage_part"],[1])
                finish.assert_called_once()
    def test_real_multipart_preview_and_resume_through_bootstrap(self):
        big=b"fixture bytes\n"*(17*1024*1024//14+1)
        payload=dict(self.payload,operation="deploy")
        payload.pop("blobs")
        payload["target"]=dict(payload["target"])
        payload["target"][self.added]=h(big)
        entries={self.name:"one",self.added:"two"}
        values={"one":b"new","two":big}
        # This isolated subprocess uses synthetic files; provide deterministic free-space
        # headroom so the production staging guard is tested independently of runner disk size.
        remote_source=Path(r.__file__).read_text(encoding="utf-8")
        # This test covers the resumable transport and staged preview, not the
        # database migration adapter. Stub that adapter inside the child process
        # itself; a unittest.mock patch in this parent process cannot cross SSH.
        entry='if __name__ == "__main__":'
        self.assertIn(entry,remote_source)
        replacement=entry + chr(10) + '    run_onboarding_migration = lambda home, store, payload, apply: None if not apply else sys.exit(1)'
        remote_source=remote_source.replace(entry,replacement,1)
        code="import shutil; from collections import namedtuple; _DiskUsage=namedtuple('disk_usage_result','total used free'); shutil.disk_usage=lambda path:_DiskUsage(10**9,0,10**9)"+chr(10)+remote_source
        compile(code,"<fixture-remote>","exec")
        args=[sys.executable,"-c",d.BOOTSTRAP]
        with tempfile.TemporaryDirectory() as tmp,patch.dict(d.os.environ,{"HOME":str(self.home)}),patch.object(d,"content",side_effect=lambda oid:values[oid]):
            folder=Path(tmp)
            d.resumable_release(args,code,payload,entries,folder)
            rid,spec,total=d.prepare_parts(folder,entries,payload)
            self.assertEqual(len(spec["parts"]),2)
            stage=r.stage_path(self.store,rid)
            self.assertTrue(all(r.valid_part(r.part_path(stage,i),p) for i,p in enumerate(spec["parts"])))
            with patch.object(d,"send_request",wraps=d.send_request) as send:
                d.resumable_release(args,code,payload,entries,folder)
                self.assertEqual([x.args[2]["operation"] for x in send.call_args_list],["stage_status","stage_finish"])
            self.assertEqual(self.path.read_bytes(),b"old")
            self.assertFalse((self.home/self.added).exists())
class BackupLifecycle(unittest.TestCase):
    def setUp(self):
        import datetime as dt
        self.dt=dt
        self.now=dt.datetime.now(dt.timezone.utc)
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home=Path(self.temp.name)
        for root in r.ROOTS:(self.home/root).mkdir(parents=True)
        self.store=r.private_root(self.home)
        self.name=r.ROOTS[0]+"/app.js"
        self.path=self.home/self.name
        self.path.write_bytes(b"new")
        self.base={self.name:h(b"new")}
        self.commit="b"*40
        self.sql=b"-- MySQL dump\nCREATE TABLE fixture (id INT);\n-- Dump completed on 2026-12-01\n"
    def full(self,days,serial):
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(self.sql)):
            folder=r.backup(self.home,self.store)
        stamp=(self.now-self.dt.timedelta(days=days,seconds=10)).strftime("%Y%m%dT%H%M%SZ")+"-"+format(serial,"012x")
        target=self.store/stamp
        folder.rename(target)
        return target
    def journal(self,folder,state="deployed"):
        r.atomic_write(folder/"previous"/self.name,b"old")
        r.write_json(folder/"journal.json",{"state":state,"baseline_commit":"a"*40,"target_commit":self.commit,
                     "files":{self.name:{"before":h(b"old"),"after":h(b"new"),"mode":0o644}}})
    def active(self):
        folder=self.full(0,100)
        self.journal(folder)
        r.write_json(self.store/"active.json",{"id":folder.name})
        return folder
    def plan(self):
        return r.rotation_plan(self.home,self.store,self.commit,self.base)
    def test_42_legacy_copies_no_perpetual_journal_hold(self):
        active=self.active()
        for i in range(1,42):
            folder=self.full(i,i)
            self.journal(folder)
        plan=self.plan()
        self.assertEqual(len(plan["items"]),42)
        self.assertEqual(len(plan["retained_full_ids"]),3)
        self.assertEqual(plan["candidate_count"],39)
        self.assertEqual(plan["candidate_bytes"],sum(p.stat().st_size for row in plan["items"] if row["action"]=="candidate"
                         for p in (self.store/row["id"]).rglob("*") if p.is_file()))
        self.assertIn("active_rollback",next(row for row in plan["items"] if row["id"]==active.name)["reasons"])
        self.assertEqual(plan,self.plan())
    def test_holds_unfinished_corrupt_and_unknown_are_protected(self):
        self.active()
        self.full(1,1);self.full(2,2)
        held=self.full(10,10)
        r.write_json(self.store/"backup-holds.json",{"ids":[held.name]})
        unfinished=self.full(11,11);self.journal(unfinished,"applying")
        broken=self.full(12,12);(broken/"database.sql").write_bytes(b"tampered")
        unknown=self.full(13,13);(unknown/"unknown").write_bytes(b"keep")
        badlink=self.full(14,14);(badlink/"link").symlink_to(self.path)
        good=self.full(15,15);self.journal(good)
        plan=self.plan()
        self.assertEqual([x["id"] for x in plan["items"] if x["action"]=="candidate"],[good.name])
    def test_refuse_stale_plan_and_delete_only_exact_candidate(self):
        self.active();self.full(1,1);self.full(2,2)
        old=self.full(20,20)
        unknown=self.store/"unrecognized";unknown.write_bytes(b"keep")
        plan=self.plan()
        with self.assertRaisesRegex(RuntimeError,"changed"):
            r.rotate_backups(self.home,self.store,self.commit,self.base,"f"*64)
        self.assertTrue(old.exists())
        r.rotate_backups(self.home,self.store,self.commit,self.base,plan["plan_sha256"])
        self.assertFalse(old.exists())
        self.assertTrue(unknown.exists())
        self.assertEqual(len([p for p in self.store.iterdir() if r.ID.fullmatch(p.name)]),3)
        self.assertIn('"event": "deleted"',(self.store/"rotation-audit.jsonl").read_text())
    def test_active_mismatch_blocks_rotation(self):
        self.active()
        self.path.write_bytes(b"drift")
        with self.assertRaisesRegex(RuntimeError,"baseline differs"):self.plan()
    def test_minimum_three_verified_full(self):
        self.active()
        old=self.full(30,30)
        self.assertEqual(self.plan()["candidate_count"],0)
        self.assertTrue(old.exists())
    def test_compact_deploy_restore_real_files_and_no_db_dump(self):
        self.path.write_bytes(b"old")
        added=r.ROOTS[0]+"/new.css"
        payload={"operation":"deploy","apply":True,"baseline_commit":"a"*40,"target_commit":self.commit,
                 "baseline":{self.name:h(b"old")},"target":{self.name:h(b"new"),added:h(b"added")},
                 "blobs":{self.name:base64.b64encode(b"new").decode(),added:base64.b64encode(b"added").decode()}}
        with patch.object(r,"health"),patch.object(r,"run_onboarding_migration"),patch.object(r,"db_dump") as dump:
            r.deploy(self.home,self.store,payload)
            dest=r.active(self.store)
            dump.assert_not_called()
            self.assertEqual(r.backup_metadata(dest)["kind"],"files")
            self.assertFalse((dest/"database.sql").exists())
            self.assertFalse((dest/"files.tar.gz").exists())
            r.verify_restore(self.home,self.store,{"backup_id":dest.name,"baseline":payload["baseline"]})
            r.rollback(self.home,self.store,{"backup_id":dest.name,"apply":True})
        self.assertEqual(self.path.read_bytes(),b"old")
        self.assertFalse((self.home/added).exists())
    def test_scopes_and_database_media(self):
        self.assertEqual(r.release_backup_kind("deploy",[self.name]),"files")
        self.assertEqual(r.release_backup_kind("deploy",[r.ROOTS[1]+"/api.php"]),"full")
        self.assertEqual(r.release_backup_kind("recovery_release",[self.name]),"full")
        self.assertEqual(r.release_backup_kind("unknown",[self.name]),"full")
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(self.sql)):
            dest=r.backup(self.home,self.store,"database")
        self.assertFalse((dest/"files.tar.gz").exists())
        self.assertEqual(r.verify_backup(dest)["kind"],"database")
        r.verify_restore(self.home,self.store,{"backup_id":dest.name,"baseline":self.base})
    def test_capacity_blocks_before_copy(self):
        r.write_json(self.store/"backup-policy.json",{"max_store_bytes":1})
        with patch.object(r,"db_dump") as dump:
            with self.assertRaisesRegex(RuntimeError,"budget exceeded"):r.backup(self.home,self.store)
            dump.assert_not_called()
        self.assertFalse(any(r.ID.fullmatch(p.name) for p in self.store.iterdir()))
    def test_daily_preview_no_write_and_daily_idempotent(self):
        self.active()
        req={"operation":"backup_daily","apply":False,"baseline_commit":self.commit,"baseline":self.base}
        before=set(self.store.iterdir())
        with patch.object(r,"db_dump",side_effect=lambda home,out:out.write_bytes(self.sql)) as dump:
            r.backup_lifecycle(self.home,self.store,req)
            self.assertEqual(before,set(self.store.iterdir()))
            dump.assert_not_called()
            apply={**req,"apply":True,"confirmation":"CREATE DAILY BACKUP"}
            r.backup_lifecycle(self.home,self.store,apply)
            r.backup_lifecycle(self.home,self.store,apply)
            self.assertEqual(dump.call_count,1)
    def test_preview_and_apply_guards(self):
        req={"operation":"backup_rotation_preview","apply":True,"baseline_commit":self.commit,"baseline":self.base}
        with self.assertRaisesRegex(RuntimeError,"read-only"):r.backup_lifecycle(self.home,self.store,req)
        with self.assertRaisesRegex(RuntimeError,"approval"):r.backup_lifecycle(self.home,self.store,{**req,"operation":"backup_rotation_apply"})
        with self.assertRaisesRegex(RuntimeError,"approval"):r.backup_lifecycle(self.home,self.store,{**req,"operation":"backup_daily"})

class DeletionRequestSchema(unittest.TestCase):
    def test_targeted_schema_states(self):
        table="account_deletion_requests"
        expected={
            "columns":[[table,"owner","varchar(48)","NO","ascii","ascii_bin",""],
                       [table,"requested_at","timestamp","NO","","","DEFAULT_GENERATED"]],
            "indexes":[[table,"PRIMARY","0","1","owner","0","A","BTREE","YES"]],
            "foreign_keys":[[table,"owner_fk","1","owner","accounts","login","1","NO ACTION","CASCADE"]]}
        empty={key:[] for key in expected}
        self.assertEqual(r.deletion_request_schema_state(expected,empty),"PENDING")
        self.assertEqual(r.deletion_request_schema_state(expected,expected),"READY")
        for key in expected:
            changed=json.loads(json.dumps(expected))
            changed[key].pop()
            self.assertEqual(r.deletion_request_schema_state(expected,changed),"BLOCKED")
        changed=json.loads(json.dumps(expected))
        changed["foreign_keys"][0][-1]="NO ACTION"
        self.assertEqual(r.deletion_request_schema_state(expected,changed),"BLOCKED")
        with self.assertRaises(RuntimeError):
            r.deletion_request_schema_state(empty,empty)


class DeletionSchemaOperation(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home=Path(self.temp.name)
        self.store=self.home/"backups"
        self.store.mkdir()
        self.name=r.ROOTS[0]+"/index.html"
        file=self.home/self.name
        file.parent.mkdir(parents=True)
        file.write_bytes(b"baseline")
        self.payload={"operation":"deletion_schema","apply":False,"baseline_commit":"a"*40,"target_commit":"b"*40,"baseline":{self.name:h(b"baseline")}}
    def apply_payload(self):
        return {**self.payload,"apply":True,"confirmation":"CREATE ACCOUNT DELETION TABLE","preview_state":"PENDING","preview_id":"123"}
    def test_preview_no_backup(self):
        with patch.object(r,"active",return_value=None),patch.object(r,"deletion_schema_run",return_value="PENDING") as run,patch.object(r,"backup") as backup:
            r.deletion_schema_operation(self.home,self.store,self.payload)
            backup.assert_not_called()
            run.assert_called_once_with(self.home,self.store,self.payload)
    def test_apply_requires_approval(self):
        with patch.object(r,"active",return_value=None),patch.object(r,"deletion_schema_run",return_value="PENDING"),patch.object(r,"backup") as backup:
            with self.assertRaises(RuntimeError):
                r.deletion_schema_operation(self.home,self.store,{**self.payload,"apply":True})
            backup.assert_not_called()
    def test_backup_before_ddl(self):
        p=self.apply_payload()
        events=[]
        def run(home,store,payload,apply=False):
            events.append("ddl" if apply else "inspect")
            return "READY" if apply else "PENDING"
        with patch.object(r,"active",return_value=None),patch.object(r,"deletion_schema_run",side_effect=run),patch.object(r,"health"),patch.object(r,"backup",side_effect=lambda *a:events.append("backup") or self.store),patch.object(r,"verify_backup",side_effect=lambda *a:events.append("checksum")),patch.object(r,"verify_sql_media",side_effect=lambda *a:events.append("sql")):
            r.deletion_schema_operation(self.home,self.store,p)
        self.assertEqual(events,["inspect","backup","checksum","sql","inspect","ddl"])
    def test_failed_backup_and_changed_state_prevent_ddl(self):
        for fail in (True,False):
            with patch.object(r,"active",return_value=None),patch.object(r,"deletion_schema_run",side_effect=["PENDING","READY"]) as run,patch.object(r,"health"),patch.object(r,"backup",side_effect=RuntimeError("backup failed") if fail else None,return_value=self.store),patch.object(r,"verify_backup"),patch.object(r,"verify_sql_media"):
                with self.assertRaises(RuntimeError):
                    r.deletion_schema_operation(self.home,self.store,self.apply_payload())
                self.assertTrue(all(len(call.args)==3 for call in run.call_args_list))
    def test_ready_noop_and_blocked(self):
        for state in ("READY","BLOCKED"):
            with patch.object(r,"active",return_value=None),patch.object(r,"deletion_schema_run",return_value=state),patch.object(r,"backup") as backup:
                p={**self.apply_payload(),"preview_state":state}
                if state=="BLOCKED":
                    with self.assertRaises(RuntimeError):r.deletion_schema_operation(self.home,self.store,p)
                else:r.deletion_schema_operation(self.home,self.store,p)
                backup.assert_not_called()

class StagingInventory(unittest.TestCase):
    def test_empty_staging_reclaimed_without_removing_nonempty_or_unknown(self):
        with tempfile.TemporaryDirectory() as tmp:
            store=Path(tmp)
            root=store/"staged-release-v1"
            root.mkdir(mode=0o700)
            for rid in ("a"*64,"b"*64,"c"*64):
                (root/rid).mkdir(mode=0o700)
            (root/("c"*64)/"part-0000").write_bytes(b"keep")
            (root/"unknown").mkdir(mode=0o700)
            stage=r.stage_path(store,"d"*64)
            self.assertTrue(stage.is_dir())
            self.assertFalse((root/("a"*64)).exists())
            self.assertFalse((root/("b"*64)).exists())
            self.assertEqual((root/("c"*64)/"part-0000").read_bytes(),b"keep")
            self.assertTrue((root/"unknown").is_dir())

    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home=Path(self.temp.name)
        for root in r.ROOTS:
            (self.home/root).mkdir(parents=True)
        self.store=r.private_root(self.home)
        self.baseline_name=r.ROOTS[0]+"/index.html"
        (self.home/self.baseline_name).write_bytes(b"installed")
        self.payload={"apply":False,"baseline":{self.baseline_name:h(b"installed")}}

    def test_inventory_reports_parts_without_mutating_staging(self):
        root=self.store/"staged-release-v1"
        root.mkdir(mode=0o700)
        rid="a"*64
        stage=root/rid
        stage.mkdir(mode=0o700)
        (stage/"part-0000").write_bytes(b"verified sample")
        (stage/"incoming-interrupted").write_bytes(b"partial")
        before={p.name:(p.stat().st_size,p.stat().st_mtime_ns) for p in stage.iterdir()}
        output=io.StringIO()
        with patch("sys.stdout",output):
            r.staging_inventory(self.home,self.store,self.payload)
        report=json.loads(next(x.split("=",1)[1] for x in output.getvalue().splitlines() if x.startswith("STAGING_INVENTORY_JSON=")))
        self.assertEqual(len(report),1)
        self.assertEqual(report[0]["release_id"],rid)
        self.assertEqual(report[0]["directory_bytes"],len(b"verified sample")+len(b"partial"))
        self.assertEqual({p.name:(p.stat().st_size,p.stat().st_mtime_ns) for p in stage.iterdir()},before)
        self.assertEqual({x["name"]:x["kind"] for x in report[0]["files"]},
                         {"incoming-interrupted":"unexpected","part-0000":"part"})

    def test_inventory_requires_read_only_and_matching_production_baseline(self):
        with self.assertRaises(RuntimeError):
            r.staging_inventory(self.home,self.store,{**self.payload,"apply":True})
        with self.assertRaises(RuntimeError):
            r.staging_inventory(self.home,self.store,{"apply":False,"baseline":{self.baseline_name:h(b"wrong")}})


class MissingCompatibilityFilesPreview(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home=Path(self.tmp.name)
        self.existing="lift-diary-private/gym.php"
        self.contents={name:name.encode() for name in r.MISSING_COMPATIBILITY_HASHES}
        self.hashes={name:h(data) for name,data in self.contents.items()}
        self.addCleanup(patch.stopall)
        patch.object(r,"MISSING_COMPATIBILITY_HASHES",self.hashes).start()
        (self.home/self.existing).parent.mkdir(parents=True)
        (self.home/self.existing).write_bytes(b"existing")
        self.payload={"operation":"equipment_compatibility_files_preview","apply":False,
                      "reference_commit":r.MISSING_COMPATIBILITY_REFERENCE,
                      "expected":{self.existing:h(b"existing"),**self.hashes},
                      "blobs":{name:base64.b64encode(data).decode() for name,data in self.contents.items()}}

    def test_exact_missing_files_read_only(self):
        with patch.object(r,"deploy",side_effect=AssertionError), patch.object(r,"backup",side_effect=AssertionError), \
             patch.object(r,"atomic_write",side_effect=AssertionError), patch("subprocess.run",side_effect=AssertionError), \
             patch("sys.stdout",new_callable=io.StringIO) as out:
            r.dispatch(self.home,None,self.payload)
        self.assertIn("EQUIPMENT_COMPATIBILITY_FILES_PREVIEW_OK",out.getvalue())
        self.assertEqual(out.getvalue().count("WOULD_ADD="),3)
        self.assertEqual((self.home/self.existing).read_bytes(),b"existing")
        self.assertTrue(all(not (self.home/name).exists() for name in self.hashes))

    def test_rejects_apply_reference_extra_blob_and_changed_bytes(self):
        first=next(iter(self.hashes))
        for bad in ({**self.payload,"apply":True},{**self.payload,"reference_commit":"0"*40},
                    {**self.payload,"blobs":{**self.payload["blobs"],self.existing:"eA=="}},
                    {**self.payload,"blobs":{**self.payload["blobs"],first:"eA=="}},
                    {**self.payload,"expected":{self.existing:h(b"existing")}}):
            with self.subTest(bad=bad), self.assertRaises(RuntimeError):
                r.equipment_compatibility_files_preview(self.home,bad)

    def test_rejects_any_other_baseline_drift_and_existing_candidate(self):
        (self.home/self.existing).write_bytes(b"changed")
        with self.assertRaises(RuntimeError):
            r.equipment_compatibility_files_preview(self.home,self.payload)
        (self.home/self.existing).unlink()
        with self.assertRaises(RuntimeError):
            r.equipment_compatibility_files_preview(self.home,self.payload)
        (self.home/self.existing).write_bytes(b"existing")
        first=next(iter(self.hashes))
        (self.home/first).write_bytes(self.contents[first])
        with self.assertRaises(RuntimeError):
            r.equipment_compatibility_files_preview(self.home,self.payload)

    def test_driver_explicit_preview_and_reviewed_blobs(self):
        baseline=d.MISSING_COMPATIBILITY_REFERENCE
        target="1"*40
        entries={**d.MISSING_COMPATIBILITY_BLOBS,self.existing:"existing"}
        with patch.object(d,"tree",return_value=entries), patch.object(d,"content",side_effect=lambda oid:oid.encode()), \
             patch("subprocess.run") as run:
            payload=d.missing_compatibility_preview_payload(baseline,target,target,"false")
            self.assertEqual(set(payload["blobs"]),set(d.MISSING_COMPATIBILITY_BLOBS))
            self.assertEqual(set(payload["expected"]),set(entries))
            run.assert_called_once_with(["git","merge-base","--is-ancestor",baseline,target],check=True)
            with self.assertRaises(RuntimeError):
                d.missing_compatibility_preview_payload(baseline,target,target,"true")
            with self.assertRaises(RuntimeError):
                d.missing_compatibility_preview_payload(baseline,target,target,None)
            with self.assertRaises(RuntimeError):
                d.missing_compatibility_preview_payload("0"*40,target,target,"false")
        with patch.object(d,"tree",side_effect=[entries,{}]), patch("subprocess.run"):
            with self.assertRaises(RuntimeError):
                d.missing_compatibility_preview_payload(baseline,target,target,"false")


    def apply_fixture(self):
        # Keep the real 1138-entry manifest invariant, using harmless temporary files.
        for i in range(1134):
            name="lift-diary-private/test-%04d.php"%i
            (self.home/name).write_bytes(b"fixture")
            self.payload["expected"][name]=h(b"fixture")
        self.store=self.home/".backup-test"
        self.store.mkdir(mode=0o700)
        return {**self.payload,"operation":"equipment_compatibility_files_apply","apply":True,
                "confirmation":"RESTORE_THREE_COMPATIBILITY_FILES"}

    def test_apply_exact_files_and_verified_journal(self):
        payload=self.apply_fixture()
        with patch.object(r,"db_dump",side_effect=AssertionError), patch("subprocess.run",side_effect=AssertionError), \
             patch("sys.stdout",new_callable=io.StringIO) as out:
            r.dispatch(self.home,self.store,payload)
        self.assertIn("EQUIPMENT_COMPATIBILITY_FILES_APPLY_OK",out.getvalue())
        self.assertNotIn("PREVIEW_ONLY",out.getvalue())
        self.assertEqual((self.home/self.existing).read_bytes(),b"existing")
        for name,data in self.contents.items():
            self.assertEqual((self.home/name).read_bytes(),data)
        journal=r.verify_journal(r.active(self.store))
        self.assertEqual(journal["state"],"deployed")
        self.assertEqual(set(journal["files"]),set(self.hashes))
        self.assertTrue(all(row["before"] is None for row in journal["files"].values()))

    def test_apply_rejects_bad_confirmation_manifest_and_conflict(self):
        payload=self.apply_fixture()
        for bad in ({**payload,"confirmation":""},{**payload,"apply":False},
                    {**payload,"expected":self.hashes}):
            with self.assertRaises(RuntimeError):
                r.equipment_compatibility_files_apply(self.home,self.store,bad)
        first=next(iter(self.hashes))
        (self.home/first).write_bytes(b"external")
        with self.assertRaises(RuntimeError):
            r.equipment_compatibility_files_apply(self.home,self.store,payload)
        self.assertEqual((self.home/first).read_bytes(),b"external")
        self.assertIsNone(r.active(self.store))

    def test_apply_mid_write_rolls_back(self):
        payload=self.apply_fixture()
        link=r.os.link
        def fail_second(src,dst):
            if dst.name==sorted(self.hashes)[1].rsplit("/",1)[1]:
                raise OSError("injected write failure")
            return link(src,dst)
        with patch.object(r.os,"link",side_effect=fail_second), self.assertRaises(OSError):
            r.equipment_compatibility_files_apply(self.home,self.store,payload)
        self.assertTrue(all(not (self.home/name).exists() for name in self.hashes))
        self.assertEqual((self.home/self.existing).read_bytes(),b"existing")
        self.assertEqual(r.verify_journal(r.active(self.store))["state"],"rolled_back")

    def test_driver_apply_requires_confirmation_preview_and_reviewed_sha(self):
        baseline=d.MISSING_COMPATIBILITY_REFERENCE
        target="1"*40
        preview={**self.payload,"expected":{str(i):"a"*64 for i in range(1138)}}
        with patch.object(d,"missing_compatibility_preview_payload",return_value=preview) as build:
            for apply,token,run,sha in (("false","RESTORE_THREE_COMPATIBILITY_FILES","123",target),
                    ("true","","123",target),("true","RESTORE_THREE_COMPATIBILITY_FILES","",target),
                    ("true","RESTORE_THREE_COMPATIBILITY_FILES","123","2"*40)):
                with self.assertRaises(RuntimeError):
                    d.missing_compatibility_apply_payload(baseline,target,target,apply,token,run,sha)
            build.assert_not_called()
            result=d.missing_compatibility_apply_payload(baseline,target,target,"true",
                    "RESTORE_THREE_COMPATIBILITY_FILES","123",target)
            self.assertTrue(result["apply"])
            self.assertEqual(result["operation"],"equipment_compatibility_files_apply")
            build.assert_called_once_with(baseline,target,target,"false")



    def test_restored_schema_preview_only(self):
        self.apply_fixture()
        for name,data in self.contents.items():
            (self.home/name).write_bytes(data)
        files={}
        for name in r.EQUIPMENT_COMPATIBILITY_BUNDLE:
            path="lift-diary-private/"+name
            if path not in self.payload["expected"]:
                # Replace a filler so the full manifest remains 1138 entries.
                filler=next(k for k in self.payload["expected"] if "/test-" in k)
                del self.payload["expected"][filler]
                (self.home/filler).unlink()
                (self.home/path).write_bytes(name.encode())
                self.payload["expected"][path]=h(name.encode())
            files[name]=(self.home/path).read_text()
        (self.home/"lift-diary-private/config.php").write_text("fixture")
        expected=self.payload["expected"]
        payload=dict(operation="equipment_compatibility_schema_preview",apply=False,
                     baseline_commit=r.MISSING_COMPATIBILITY_REFERENCE,target_commit="1"*40,
                     baseline=expected,target=expected,equipment_compatibility_files=files)
        with patch("subprocess.run",return_value=type("Result",(),{"stdout":b"EQUIPMENT_COMPATIBILITY_SCHEMA_STATE=PENDING\nEQUIPMENT_COMPATIBILITY_PREVIEW_OK\n"})()) as run, patch.object(r,"backup",side_effect=AssertionError):
            self.assertEqual(r.equipment_compatibility_schema_preview(self.home,self.store,payload),"PENDING")
            self.assertIn("--preview",run.call_args[0][0])
            with self.assertRaises(RuntimeError):
                r.equipment_compatibility_schema_preview(self.home,self.store,payload,emit=False)
            with self.assertRaises(RuntimeError):
                r.equipment_compatibility_schema_preview(self.home,self.store,{**payload,"apply":True})
            (self.home/self.existing).write_bytes(b"drift")
            with self.assertRaises(RuntimeError):
                r.equipment_compatibility_schema_preview(self.home,self.store,payload)
            self.assertEqual(run.call_count,1)

    def test_restored_schema_driver_uses_reference_not_main(self):
        baseline=d.MISSING_COMPATIBILITY_REFERENCE
        target="1"*40
        entries=dict(d.MISSING_COMPATIBILITY_BLOBS)
        for name in ("storage.php","validation.php","gym.php"):
            entries["lift-diary-private/"+name]=name
        for i in range(1132):
            entries["lift-diary-private/test-%04d.php"%i]="fixture"
        with patch.object(d,"tree",return_value=entries) as tree, patch.object(d,"content",side_effect=lambda oid:oid.encode()), patch("subprocess.run"):
            payload=d.restored_compatibility_schema_payload(baseline,target,target,"false")
            self.assertEqual(payload["baseline"],payload["target"])
            self.assertEqual(len(payload["baseline"]),1138)
            tree.assert_called_once_with(baseline)
            for apply in ("true",None):
                with self.assertRaises(RuntimeError):
                    d.restored_compatibility_schema_payload(baseline,target,target,apply)


class RequirementsRuntimeRelease(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home=Path(self.tmp.name)
        self.store=self.home/".backup-test"
        self.store.mkdir()
        (self.home/r.ROOTS[1]).mkdir()
        (self.home/r.ROOTS[0]).mkdir(parents=True)
        # This historical deployment guard is deliberately pinned to the original
        # reviewed matcher, not the evolving product file. Keep every hash check.
        root=Path(__file__).resolve().parents[1]
        pinned_matcher="lift-diary-private/equipment-requirements-matcher.php"
        fixture=root/"scripts/fixtures/requirements-runtime-release/matcher-34b482f.php.txt"
        pinned={pinned_matcher:fixture,
                "lift-diary-private/equipment-characteristics.php":fixture.with_name("characteristics-f0a8071.php.txt"),
                "lift-diary-private/gym.php":fixture.with_name("gym-6260653.php.txt"),
                "lift-diary-private/account-purge-fk-contract.json":fixture.with_name("purge-contract-6260653.json.txt")}
        self.sources={name:pinned.get(name,root/name).read_bytes()
                      for name in r.EQUIPMENT_REQUIREMENTS_RELEASE_HASHES}
        self.assertEqual({name:h(data) for name,data in self.sources.items()},r.EQUIPMENT_REQUIREMENTS_RELEASE_HASHES)
        self.assertEqual(set(d.EQUIPMENT_REQUIREMENTS_RELEASE_BLOBS),set(self.sources))
        existing=set(self.sources)-r.EQUIPMENT_REQUIREMENTS_RELEASE_NEW
        existing|={r.ROOTS[1]+"/"+name for name in ("storage.php","validation.php","equipment-compatibility.php")}
        old={name:h(b"fixture") for name in existing}
        for i in range(1138-len(old)):
            old[r.ROOTS[1]+"/test-%04d.php"%i]=h(b"fixture")
        for name in old:(self.home/name).write_bytes(b"fixture")
        (self.home/r.ROOTS[1]/"config.php").write_bytes(b"fixture config")
        self.payload=dict(operation="equipment_requirements_release",apply=False,
                          baseline_commit=r.EQUIPMENT_REQUIREMENTS_RELEASE_BASE,target_commit="1"*40,
                          baseline=old,target={**old,**r.EQUIPMENT_REQUIREMENTS_RELEASE_HASHES},
                          blobs={name:base64.b64encode(data).decode() for name,data in self.sources.items()})
    def assert_baseline(self):
        self.assertTrue(all(r.current(self.home/name)==value for name,value in self.payload["baseline"].items()))
        self.assertTrue(all(not (self.home/name).exists() for name in r.EQUIPMENT_REQUIREMENTS_RELEASE_NEW))
    def applying(self):
        return {**self.payload,"apply":True,"confirmation":"PUBLISH REQUIREMENTS RUNTIME",
                "preview_id":"123","reviewed_sha":self.payload["target_commit"]}
    def fake_backup(self,*args):
        dest=self.store/"20261230T010203Z-012345abcdef"
        dest.mkdir()
        r.write_json(dest/"backup-meta.json",{"version":1,"kind":"full","purpose":"operation"})
        return dest
    def test_requirements_preview_never_installs_or_backs_up(self):
        with patch.object(r,"requirements_release_preflight") as preflight,patch.object(r,"backup",side_effect=AssertionError),patch.object(r,"health",side_effect=AssertionError),patch("sys.stdout",new_callable=io.StringIO) as out:
            r.dispatch(self.home,self.store,self.payload)
        preflight.assert_called_once()
        self.assertIn("REQUIREMENTS_RUNTIME_PREVIEW_OK",out.getvalue())
        self.assertIn("PRODUCTION_SCHEMA_NOT_MODIFIED",out.getvalue())
        self.assert_baseline()
    def test_requirements_exact_guard_and_regular_guard_unchanged(self):
        p=self.payload
        for bad in ({**p,"baseline_commit":"0"*40},{**p,"apply":True},
                    {**p,"operation":"deploy"},{**p,"confirmation":"PUBLISH REQUIREMENTS RUNTIME"},
                    {**p,"target":{**p["target"],r.ROOTS[1]+"/extra.php":h(b"extra")}},
                    {**p,"blobs":{**p["blobs"],next(iter(self.sources)):"eA=="}}):
            with self.subTest(bad=bad),self.assertRaises(RuntimeError):r.plan(self.home,bad)
        name=next(iter(r.EQUIPMENT_REQUIREMENTS_RELEASE_NEW))
        (self.home/name).write_bytes(b"untracked")
        with self.assertRaises(RuntimeError):r.plan(self.home,p)
    def test_requirements_driver_pins_exact_git_objects_and_apply_confirmation(self):
        old={name:"old" for name in self.payload["baseline"]}
        new={**old,**d.EQUIPMENT_REQUIREMENTS_RELEASE_BLOBS}
        base=self.payload["baseline_commit"];target=self.payload["target_commit"]
        with patch.object(d,"tree",side_effect=[old,new]),patch.object(d,"content",side_effect=lambda oid:oid.encode()),patch("subprocess.run"):
            self.assertEqual(set(d.equipment_requirements_release_payload(base,target,target,"false")["blobs"]),set(self.sources))
        for mode,confirmation,run,sha in (("true","","123",target),("true","PUBLISH REQUIREMENTS RUNTIME","",target),("true","PUBLISH REQUIREMENTS RUNTIME","123","2"*40),("false","PUBLISH REQUIREMENTS RUNTIME","123",target)):
            with self.assertRaises(RuntimeError):d.equipment_requirements_release_payload(base,target,target,mode,confirmation,run,sha)
        with patch.object(d,"tree",side_effect=[old,{**new,next(iter(self.sources)):"wrong"}]),patch("subprocess.run"):
            with self.assertRaises(RuntimeError):d.equipment_requirements_release_payload(base,target,target,"false")
    def test_requirements_preflight_uses_only_read_only_cli(self):
        _,_,blobs=r.plan(self.home,self.payload)
        outputs=[b"EQUIPMENT_REQUIREMENTS_SCHEMA_STATE=PENDING\nEQUIPMENT_REQUIREMENTS_PREVIEW_OK\n",b"REQUIREMENTS_RUNTIME_INACTIVE_MATCHER_OK\n"]
        def run(args,**kw):
            self.assertNotIn("--apply",args)
            self.assertIn(str(self.home/r.ROOTS[1]/"config.php"),args)
            return type("Result",(),{"stdout":outputs.pop(0)})()
        with patch("subprocess.run",side_effect=run):r.requirements_release_preflight(self.home,self.store,blobs)
        self.assertFalse(outputs)
        self.assertIn("START TRANSACTION READ ONLY",r.REQUIREMENTS_RUNTIME_CHECK)
        self.assert_baseline()
    def test_requirements_backup_then_file_apply_and_runtime_recheck(self):
        events=[]
        def preflight(*args):events.append("preview")
        def backup(*args):events.append("backup");self.assert_baseline();return self.fake_backup()
        def verify(*args):events.append("verified")
        def runtime(*args):
            events.append("installed check")
            self.assertEqual({name:r.current(self.home/name) for name in self.sources},r.EQUIPMENT_REQUIREMENTS_RELEASE_HASHES)
        with patch.object(r,"requirements_release_preflight",side_effect=preflight),patch.object(r,"backup",side_effect=backup),patch.object(r,"verify_backup",side_effect=verify),patch.object(r,"verify_sql_media"),patch.object(r,"requirements_runtime_check",side_effect=runtime),patch.object(r,"health"):
            r.dispatch(self.home,self.store,self.applying())
        self.assertEqual(events,["preview","backup","verified","preview","installed check"])
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"deployed")
    def test_requirements_failed_runtime_postcheck_rolls_back_all_files(self):
        with patch.object(r,"requirements_release_preflight"),patch.object(r,"backup",side_effect=self.fake_backup),patch.object(r,"verify_backup"),patch.object(r,"verify_sql_media"),patch.object(r,"requirements_runtime_check",side_effect=RuntimeError("post-check")),patch.object(r,"health"):
            with self.assertRaisesRegex(RuntimeError,"file rollback completed"):r.dispatch(self.home,self.store,self.applying())
        self.assert_baseline()
        self.assertEqual(r.read_json(r.active(self.store)/"journal.json")["state"],"rolled_back")


if __name__=="__main__":
    unittest.main()


