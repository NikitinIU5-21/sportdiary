import unittest
from release_risk import classify,version_only,WEB
class RiskTest(unittest.TestCase):
    def test_motion(self):
        self.assertEqual(classify([WEB+"motion-gym-pass.js", WEB+"app.js"],{"app.js":True}),"fast")
    def test_shell(self):
        self.assertEqual(classify([WEB+"app.js"],{}),"major")
        self.assertTrue(version_only("app.js","import './a.js?v=1';","import './a.js?v=2';"))
        self.assertFalse(version_only("app.js","import './a.js?v=1';","import './b.js?v=2';"))
        self.assertFalse(version_only("app.js","if (account) auth();","if (true) auth();"))
    def test_sw(self):
        a='const CACHE="a";\nconst assets=[...new Set(["/a.js"])];\nhandler();'
        b='const CACHE="b";\nconst assets=[...new Set(["/a.js","/b.js"])];\nhandler();'
        self.assertTrue(version_only("sw.js",a,b))
        self.assertFalse(version_only("sw.js",a,b.replace("handler();","other();")))
        self.assertFalse(version_only("sw.js",a,b.replace('"/a.js",',"")))
    def test_unknown_and_backend(self):
        for p in ("lift-diary-private/config.php",WEB+"api.php",WEB+"account.js","scripts/migrations.json",".github/workflows/ci.yml","new-file"):
            self.assertEqual(classify([p],{}),"major")
        self.assertEqual(classify([WEB+"workout-library.js"],{}),"standard")
        self.assertEqual(classify(["docs/readme.md"],{}),"none")
if __name__=="__main__":unittest.main()
