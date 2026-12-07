import json
from pathlib import Path
import struct
import unittest

R=Path("www/mysportdairy.ru/avatar/wardrobe")
class AssetTests(unittest.TestCase):
    def test_asset_contract(self):
        cat=json.loads((R/"catalog.json").read_text())
        contract=json.loads(Path("lift-diary-private/wardrobe-contract.json").read_text())
        self.assertEqual(len(cat),117)
        self.assertEqual(len(set(x["id"] for x in cat)),117)
        self.assertEqual(len(contract["morphs"]),75)
        self.assertEqual(set(contract["items"]),{x["id"] for x in cat})
        maps=0
        for item in cat:
            id=item["id"]
            self.assertIn(item["license"],{"CC0","CC-BY"})
            self.assertTrue(item["author"] and item["source"])
            self.assertTrue((R/"thumbs"/(id+".webp")).is_file())
            self.assertTrue((R/"assets"/(id+".glb")).is_file())
            for g in item["fit"]:
                self.assertEqual((R/"fit"/(g+"-"+id+".bin")).stat().st_size,item["vertices"]*56)
                maps+=1
        self.assertEqual(maps,185)
        for g in ("male","female"):
            for quality in ("lite","mobile","full"):
                self.assertTrue((R/("avatar-"+g+"-"+quality+".glb")).is_file())
        for p in R.rglob("*.glb"):
            with p.open("rb") as f:header=f.read(12)
            self.assertEqual(header[:4],b"glTF")
            self.assertEqual(struct.unpack_from("<II",header,4),(2,p.stat().st_size))
    def test_browser_only(self):
        source=(R/"viewer/viewer.js").read_text()
        self.assertNotIn("/api/calibrate",source)
        self.assertNotIn("localStorage",source)
        self.assertTrue((R/"calibration-linear.json").is_file())
if __name__=="__main__":unittest.main()
