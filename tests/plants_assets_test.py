"""Only approved plant pack: native alpha, clean frame borders and stable base anchors."""
import json
import hashlib
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]/'src/assets/plants'
m=json.loads((root/'manifest.json').read_text())
assert 'Pixel Crawler' in m['source'] and len(m['frames'])==16
atlas=Image.open(root/'plants.png')
assert atlas.size==tuple(m['size']) and max(atlas.size)<=2048
assert hashlib.sha256(atlas.tobytes()).hexdigest()==m['sha256']
for key,f in m['frames'].items():
    im=Image.open(root/(key+'.png'))
    w,h=im.size
    assert im.mode=='RGBA' and f['anchor']==[(w+1)//2,h-2]
    alpha=im.getchannel('A')
    assert set(alpha.getdata())=={0,255} and alpha.getbbox()==(0,2,w,h-2)
    assert atlas.crop((f['x'],f['y'],f['x']+w,f['y']+h)).tobytes()==im.tobytes()
for v in range(3):
    # Relative colour distinguishes muted red berries from the cool foliage.
    def red(state):return sum(1 for r,g,b,a in Image.open(root/f'{state}.{v}.png').getdata() if a and r>100 and r>g*1.35 and r>b*1.35)
    assert red('ripe')>red('empty')+5
icon=Image.open(root/'berry-icon.png');assert icon.size==(32,32) and icon.getchannel('A').getextrema()==(0,255)
print('PASS 16 approved PNGs: binary transparency, atlas, anchors, berry states and icon')
