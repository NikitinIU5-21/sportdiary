import json
import hashlib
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
    def test_base_model_buffers_and_iris(self):
        expected="f8980be011d61a7e01bbcaf66c3f5bac5ecfc0be8254e846ed2eea8c1ef523bf"
        for gender in ("male","female"):
            for quality in ("lite","mobile","full"):
                p=R/f"avatar-{gender}-{quality}.glb"
                with p.open("rb") as f:
                    header=f.read(20)
                    n,kind=struct.unpack_from("<II",header,12)
                    self.assertEqual(kind,0x4e4f534a)
                    model=json.loads(f.read(n))
                    size,kind=struct.unpack("<II",f.read(8))
                    self.assertEqual(kind,0x004e4942)
                    data=f.read(size)
                    self.assertEqual(len(data),size)
                    self.assertEqual(f.read(1),b"")
                refs=set()
                def visit(o):
                    if isinstance(o,dict):
                        for k,v in o.items():
                            if k=="bufferView":
                                self.assertIsInstance(v,int)
                                refs.add(v)
                            else:visit(v)
                    elif isinstance(o,list):
                        for v in o:visit(v)
                visit({k:v for k,v in model.items() if k!="bufferViews"})
                views=model["bufferViews"]
                self.assertEqual(refs,set(range(len(views))))
                spans=sorted((v.get("byteOffset",0),v.get("byteOffset",0)+v["byteLength"]) for v in views)
                last=0
                for start,end in spans:
                    self.assertGreaterEqual(start,last)
                    self.assertLessEqual(end,len(data))
                    self.assertFalse(any(data[last:start]),"Unreferenced nonzero payload")
                    last=end
                self.assertFalse(any(data[last:]))
                eyes=next(m for m in model["meshes"] if m.get("name")=="eyes-high")
                material=model["materials"][eyes["primitives"][0]["material"]]
                texture=model["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
                image=model["images"][texture["source"]]
                v=views[image["bufferView"]]
                start=v.get("byteOffset",0)
                self.assertEqual(hashlib.sha256(data[start:start+v["byteLength"]]).hexdigest(),expected)
    def test_browser_only(self):
        source=(R/"viewer/viewer.js").read_text()
        self.assertNotIn("/api/calibrate",source)
        self.assertNotIn("localStorage",source)
        self.assertTrue((R/"calibration-linear.json").is_file())
if __name__=="__main__":unittest.main()
