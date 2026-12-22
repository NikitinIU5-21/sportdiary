import unittest
from release_risk import classify,version_only,test_profile,PR_PROFILES,WEB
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
    def test_promotion_profile(self):
        paths=[WEB+"gym.js", WEB+"gym-qr.js", WEB+"gym-workout-fit-ui.js", "scripts/test-gym-promo-browser.cjs", WEB+"app.js"]
        self.assertEqual(test_profile(paths,{"app.js":True}),"promotion")
        self.assertEqual(classify(paths,{"app.js":True}),"major")
        self.assertEqual(test_profile(paths,{}),"default")
        for extra in (WEB+"account.js","lift-diary-private/gym.php","scripts/migrations.json",".github/workflows/ci.yml","unknown"):
            self.assertEqual(test_profile(paths+[extra],{"app.js":True}),"default")
        self.assertEqual(test_profile(["README.md"],{}),"default")
    def test_all_profiles_fail_closed(self):
        self.assertEqual(len(PR_PROFILES),8)
        for name, paths in PR_PROFILES.items():
            self.assertEqual(test_profile(list(paths),{}),"default" if name in {"catalog","planner"} else name)
            self.assertEqual(test_profile(list(paths)+[WEB+"app.js"],{}),"default")
            self.assertEqual(test_profile(list(paths)+[WEB+"account.js"],{}),"default")
            for other, other_paths in PR_PROFILES.items():
                if name != other:
                    self.assertEqual(test_profile(list(paths | other_paths),{}),"default")
if __name__=="__main__":unittest.main()
