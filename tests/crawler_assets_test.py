"""Frame completeness, registration and bounds for the native Pixel Crawler sheets."""
from pathlib import Path
import hashlib
import json
import unittest
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "src/assets"

def frames(name):
    return json.loads((ROOT / name / "manifest.json").read_text())["frames"]


class Crawler(unittest.TestCase):
    def test_packed_rectangles(self):
        for name in ("crawler", "stations", "trees", "plants", "ambient"):
            folder = ROOT / name
            manifest = json.loads((folder / "manifest.json").read_text())
            with Image.open(folder / (name + ".png")) as sheet:
                self.assertEqual(list(sheet.size), manifest["size"])
                self.assertLessEqual(max(sheet.size), 2048)
                if name != "ambient":
                    self.assertEqual(hashlib.sha256(sheet.tobytes()).hexdigest(), manifest["sha256"])
                for key, f in manifest["frames"].items():
                    x,y,w,h = (f[n] for n in ("x","y","width","height"))
                    self.assertTrue(0 <= x < x+w <= sheet.width and 0 <= y < y+h <= sheet.height, key)
                    self.assertTrue(sheet.crop((x,y,x+w,y+h)).getbbox(), key)
                    if name != "ambient":
                        self.assertEqual(f["anchor"], [(w+1)//2,h-2])

    def test_hero_mobs_and_stations(self):
        atlas = frames("crawler")
        heads = json.loads((ROOT / "crawler/heads.json").read_text())
        for action,count in dict(Idle=4,Walk=6,Run=6,Carry_Walk=6,Carry_Idle=4,Carry_Run=6,Slice=8,Fishing=8).items():
            for direction in ("side","up","down"):
                for i in range(count):
                    key=f"{action}.{direction}.{i}"
                    self.assertIn(key, heads)
                    self.assertEqual((atlas[key]["width"],atlas[key]["height"]),(64,64))
        self.assertIn("axe", atlas)
        for mob in ("Orc","Orc - Rogue","Orc - Warrior","Orc - Shaman","Skeleton - Base",
                    "Skeleton - Rogue","Skeleton - Warrior","Skeleton - Mage"):
            for action,count in dict(Idle=4,Run=6,Death=6).items():
                for i in range(count):
                    self.assertIn(f"{mob}.{action}.{i}",atlas)
        stations=frames("stations")
        for stage in (2,3):
            for i in range(60):
                self.assertIn(f"mill.{stage}.{i}",stations)
        for i in range(6):
            self.assertIn(f"alchemy.{i}",stations)


if __name__ == "__main__":
    unittest.main()
