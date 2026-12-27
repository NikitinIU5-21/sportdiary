import subprocess
import tempfile
import unittest
from pathlib import Path
from floor_map_release_plan import build_plan, EXPECTED, NEW

class FloorMapReleasePlanTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.repo = Path(self.temp.name)
        self.git("init", "-q")
        self.git("config", "user.email", "fixture@example.invalid")
        self.git("config", "user.name", "Fixture")
        for p in set(EXPECTED)-NEW:
            self.write(p, "RewriteRule (js|css|webmanifest|\nAddType application/manifest+json .webmanifest\n" if p.endswith("/.htaccess") else "before")
        self.base = self.commit()
        for p in EXPECTED:
            self.write(p,"RewriteRule (js|mjs|css|webmanifest|\nAddType application/manifest+json .webmanifest\nAddType text/javascript .mjs\n" if p.endswith("/.htaccess") else "after")
        self.target = self.commit()
    def git(self,*args):
        return subprocess.check_output(["git","-C",str(self.repo),*args],stderr=subprocess.DEVNULL).decode().strip()
    def write(self,path,content):
        p=self.repo/path
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(content,encoding="utf-8")
    def commit(self):
        self.git("add","-A")
        self.git("commit","-qm","fixture")
        return self.git("rev-parse","HEAD")
    def test_exact_package(self):
        result=build_plan(self.repo,self.base,self.target)
        self.assertFalse(result["apply"])
        self.assertFalse(result["production_contacted"])
        self.assertEqual(len(result["files"]),len(EXPECTED))
        self.assertTrue(all(len(f["sha256"])==64 for f in result["files"]))
    def test_unrelated_file_is_excluded(self):
        self.write("lift-diary-private/equipment-compatibility.php","unrelated")
        result=build_plan(self.repo,self.base,self.commit())
        self.assertEqual(len(result["files"]),len(EXPECTED))
    def test_unreviewed_floor_map_file(self):
        self.write("lift-diary-private/gym-floor-map-geometry.php","unreviewed")
        with self.assertRaisesRegex(ValueError,"unexpected"):
            build_plan(self.repo,self.base,self.commit())
    def test_deleted_asset(self):
        (self.repo/next(iter(NEW))).unlink()
        with self.assertRaises(ValueError):
            build_plan(self.repo,self.base,self.commit())
    def test_wrong_checkout(self):
        with self.assertRaisesRegex(ValueError,"checkout"):
            build_plan(self.repo,self.base,self.base)
    def test_unexpected_service_worker_asset(self):
        self.write("www/mysportdairy.ru/sw.js","unreviewed cache change")
        with self.assertRaisesRegex(ValueError,"change type"):
            build_plan(self.repo,self.base,self.commit())

if __name__=="__main__":
    unittest.main()
