"""Rebuild visual-only props with Pillow from the original Exterior 0.1 zip."""
from pathlib import Path
from zipfile import ZipFile
import sys, json, hashlib
from PIL import Image

archive = ZipFile(sys.argv[1])
root = Path('src/assets')
def sheet(path):
    return Image.open(archive.open('Pixel Crawler - Free Pack/Environment/'+path+'.png')).convert('RGBA')

def crop(im,x,y,w,h):
    return im.crop((x,y,x+w,y+h))

def blank(w,h):
    return Image.new('RGBA',(w,h))

props = {}
def add(key,im,trim=True):
    if trim:
        im=im.crop(im.getbbox())
    out=blank(im.width,im.height+2)
    out.paste(im)
    props[key]=out

static='Props/Static/'
station='Structures/Stations/'
f=sheet(static+'Furniture')
veg=sheet(static+'Vegetation')
rocks=sheet(static+'Rocks')
farm=sheet(static+'Farm')

add('crate',crop(f,736,72,16,24))
add('barrel',crop(f,752,72,16,24))
add('seat',crop(f,16,416,32,16))
lamp=crop(f,144,448,44,48)
lamp.paste((0,0,0,0),(24,24,44,48))
add('lantern',lamp)
add('bench',crop(sheet(station+'Workbench/Workbench'),0,80,32,32))
add('kiln',crop(sheet(station+'Furnace/Furnace'),0,80,32,48))
add('tuft',crop(veg,32,144,16,16))
add('sprig',crop(veg,16,144,16,16))
add('gold',crop(veg,48,416,16,16))
add('daisy',crop(veg,48,384,16,16))
add('violet',crop(veg,192,160,16,32))
add('caps',crop(veg,48,336,16,16))
add('pebbles',crop(rocks,32,64,16,16))
add('gravel',crop(rocks,144,48,16,16))
add('ford',crop(rocks,128,48,32,16))
add('steps',crop(veg,224,400,32,32))
add('shrub',crop(veg,0,0,48,32))
# Assemble a raised bed from the farm crops and wooden planter.
garden=blank(48,46)
for row in range(2):
    for i in range(3):
        garden.alpha_composite(crop(farm,160,32+row*32,16,32),(i*16,row*14))
add('garden',garden)
pier=blank(64,80)
for y in (4,46):
    pier.alpha_composite(crop(f,11,561,57,32),(3,y))
pier.alpha_composite(crop(f,11,561,57,32),(3,24))
for x in (0,54):
    for y in (0,48):
        pier.alpha_composite(crop(f,164,420,10,26),(x,y))
add('pier',pier)
# Fallen timber uses a full cut stump and the trunk below the crown.
tree=sheet(static+'Trees/Model_01/Size_04')
log=crop(tree,20,89,40,39).transpose(Image.Transpose.ROTATE_90)
add('fallen',log)
pile=blank(40,28)
for dx,dy in [(0,13),(6,7),(2,1)]:
    pile.alpha_composite(crop(sheet(static+'Resources'),32,64,32,16),(dx,dy))
add('wood',pile)
wall=sheet('Tilesets/Wall_Tiles')
for i,col in enumerate((0,96)):
    ledge=blank(192,72)
    # Repeat only the middle tiles, leaving two rounded end caps.
    for x,dx,w in [(0,0,32),(160,64,32)]+[(j,32,32) for j in range(32,160,32)]:
        ledge.paste(crop(wall,col+dx,0,w,32),(x,0))
        ledge.paste(crop(wall,col+dx,78,w,40),(x,32))
    grass=sheet('Tilesets/Floors_Tiles')
    for y in range(32):
        for x in range(192):
            if ledge.getpixel((x,y))[3] and y<24+(x//6)%3:
                ledge.putpixel((x,y),grass.getpixel((16+x%32,176+y%16)))
    add('ledge'+str(i),ledge)
# Bake constant bounds for every frame so the saw does not jump during a cycle.
for level,w,h in [(2,80,64),(3,112,80)]:
    mill=sheet(station+f'Sawmill/Level_{level}-Sheet')
    for i in range(60):
        frame=crop(mill,i%8*w,i//8*h,w,h)
        add(f'mill.{level}.{i}',frame.resize((w//2,h//2),Image.Resampling.NEAREST),False)
cold=sheet(station+'Bonfire/Bonfire')
flames=sheet(station+'Bonfire/Fire_01-Sheet')
for level in range(3):
    for phase in range(-1,4):
        hearth=blank(64,76)
        for x,y in [(14,56),(21,53),(29,52),(37,53),(45,56),(10,61),(49,61),(12,66),(47,66),(18,70),(41,70),(25,72),(33,72)]:
            hearth.alpha_composite(crop(rocks,160,48,16,16),(x-6,y-8))
        hearth.alpha_composite(crop(cold,0,64,32,32),(16,44))
        if level:
            for x in (3,47):
                hearth.alpha_composite(props['wood'].crop((0,0,15,16)),(x,49))
        if level==2:
            for x in (0,48):
                hearth.alpha_composite(crop(rocks,144,48,16,16),(x,58))
        if phase>=0:
            hearth.alpha_composite(crop(flames,phase*32,0,32,48),(16,26))
        add(f'hearth.{level}.'+('cold' if phase<0 else str(phase)),hearth,False)

def repack(name,images,width):
    atlas=blank(width,1536)
    frames={}
    x=y=1
    row=0
    for key,im in sorted(images.items(),key=lambda kv:-kv[1].height):
        w,h=im.size
        if x+w>=width:
            x,y,row=1,y+row+2,0
        assert im.getbbox() and y+h<atlas.height,key
        atlas.paste(im,(x,y))
        frames[key]=dict(x=x,y=y,width=w,height=h,anchor=[(w+1)//2,h-2])
        x+=w+2
        row=max(row,h)
    atlas=atlas.crop((0,0,width,y+row+1))
    folder=root/name
    folder.mkdir(exist_ok=True)
    atlas.save(folder/(name+'.png'))
    (folder/'manifest.json').write_text(json.dumps(dict(source='Pixel Crawler Exterior 0.1',
        size=atlas.size,sha256=hashlib.sha256(atlas.tobytes()).hexdigest(),frames=frames),indent=2)+'\n')
    print(name,len(frames),atlas.size)

# Run after the main importer. Preserve animation names, timing and native
# character frames, but fit both original wide sheets into smaller rectangles.
for name,width in [('crawler',1280),('stations',768)]:
    folder=root/name
    old=Image.open(folder/(name+'.png')).convert('RGBA')
    images={}
    for key,r in json.loads((folder/'manifest.json').read_text())['frames'].items():
        images[key]=props.pop(key) if name=='stations' and (key in ('bench','kiln') or key.startswith(('mill.2.','mill.3.'))) else crop(
            old,r['x'],r['y'],r['width'],r['height'])
    repack(name,images,width)
repack('scenery',props,512)
