"""Append the supplied Pixel Crawler NPC sheets to the people atlas."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

root = Path("src/assets/people")
manifest = json.loads((root / "manifest.json").read_text())
frames = manifest["frames"]
atlas = Image.open(root / "people.png").convert("RGBA")
top = max(f["y"] + f["height"] for k, f in frames.items() if not k.startswith("villager.")) + 2
index = 0
with ZipFile(sys.argv[1]) as archive:
    for model in ("Peasant_A", "Tavern_A", "Tavern_B"):
        for action in ("Idle", "Walk", "Idle_Hold", "Walk_Hold"):
            if model == "Peasant_A" and action.endswith("_Hold"):
                continue
            name = action.split("_")[0] + ("_Side" if model.startswith("Tavern") else "")
            path = f"Pixel Crawler - Free Pack/Entities/Npc's/Citizen_F/{model}/{action}/{name}-Sheet.png"
            sheet = Image.open(archive.open(path)).convert("RGBA")
            assert sheet.size == (256 if action.startswith("Idle") else 384, 64)
            for i in range(sheet.width // 64):
                frame = sheet.crop((i*64, 0, (i+1)*64, 64))
                a,b,c,d = frame.getbbox()
                assert a>=16 and b>=16 and c<=48 and d<=48
                frame = frame.crop((16,16,48,50))
                # Both tavern sheets in Exterior 0.1 are identical. Use a blue apron for B.
                if model == "Tavern_B":
                    colors = {(91,49,58,255):(44,81,101,255),(69,33,44,255):(27,53,75,255),
                              (89,87,41,255):(58,100,111,255)}
                    frame.putdata([colors.get(p,p) for p in frame.getdata()])
                x,y = 1+index%30*34, top+index//30*36
                assert y+34 <= atlas.height
                atlas.paste(frame,(x,y))
                frames[f"villager.{model}.{action}.{i}"]=dict(x=x,y=y,width=32,height=34,anchor=[16,32])
                index+=1
atlas.save(root/"people.png")
(root/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
