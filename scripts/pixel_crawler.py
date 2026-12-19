"""Build from Exterior 0.1. Run with the original archive as the only argument."""
import hashlib
import json
import sys
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

root = Path("src/assets")
archive = ZipFile(sys.argv[1])
prefix = "Pixel Crawler - Free Pack/"
def load(path):
    return Image.open(archive.open(prefix + path + ".png")).convert("RGBA")

def env(path):
    return load("Environment/" + path)

def empty(w, h):
    return Image.new("RGBA", (w, h))

def cut(im, x, y, w, h):
    assert x+w <= im.width and y+h <= im.height
    return im.crop((x, y, x+w, y+h))

def pack(name, sprites):
    frames, x, y, row = {}, 1, 1, 0
    sheet = empty(2048, 2048)
    for key, im in sorted(sprites.items(), key=lambda s: -s[1].height):
        w,h = im.size
        if x+w >= 2048:
            x,y,row = 1,y+row+2,0
        assert y+h < 2048 and im.getbbox(), key
        frames[key] = dict(x=x,y=y,width=w,height=h,anchor=[(w+1)//2,h-2])
        sheet.paste(im,(x,y))
        x += w+2
        row = max(row,h)
    folder = root/name
    folder.mkdir(exist_ok=True)
    sheet = sheet.crop((0,0,max(f["x"]+f["width"] for f in frames.values())+1,y+row+1))
    sheet.save(folder/(name+".png"))
    (folder/"manifest.json").write_text(json.dumps(dict(source="Pixel Crawler Exterior 0.1",
        size=sheet.size,sha256=hashlib.sha256(sheet.tobytes()).hexdigest(),frames=frames),indent=2)+"\n")
    print(name,len(frames),sheet.size)

def trim(im):
    im=im.copy()
    im.putalpha(im.getchannel("A").point(lambda a: 255 if a>=128 else 0))
    body = im.crop(im.getbbox())
    out = empty(body.width,body.height+4)
    out.paste(body,(0,2),body.getchannel("A"))
    return out

static = lambda name: env("Props/Static/"+name)
def tree(model,size):
    return static(f"Trees/Model_0{model}/Size_0{size}")

trees = {}
for kind,col in [('oak',0),('birch',1),('dead',2)]:
    for stage,size,w,h in [('young',3,48,96),('mature',4,80,128),('large',5,112,160)]:
        trees[kind+'.'+stage] = trim(cut(tree(1,size),w*col,0,w,h))
    trees[kind+'.sprout'] = trim(cut(tree(3,2),32,48,16,32))
    trees[kind+'.stump'] = trim(cut(tree(1,4),320,0,48,32))
for stage,size,w,h in [('sprout',2,32,48),('young',3,48,80),('mature',4,64,112),('large',5,96,160)]:
    trees['spruce.'+stage]=trim(cut(tree(2,size),0,0,w,h))
trees['spruce.stump']=trim(cut(tree(2,5),224,304,32,16))
trees['ancient']=trees['oak.large'].resize((200,296),Image.Resampling.NEAREST)
pack('trees',trees)

veg=static('Vegetation')
plants={}
for i in range(3):
    bush=cut(veg,48*i,96,48,48)
    plants[f'empty.{i}']=trim(bush)
    berry=cut(veg,0,352,16,16)
    for xy in [(4,14),(17,6),(26,19),(11,27)]:
        bush.alpha_composite(berry,xy)
    plants[f'ripe.{i}']=trim(bush)
    plants[f'flower.{i}']=trim(cut(veg,192+i*16,160,16,32))
    plants[f'mushroom.{i}']=trim(cut(veg,16+i*16,336,16,16))
for key,rect in dict(fern=(80,144,32,32),shrub=(192,80,48,48),reeds=(128,160,32,32),berry=(0,352,16,16)).items():
    plants[key]=trim(cut(veg,*rect))
pack('plants',plants)
for k,im in plants.items():
    im.save(root/'plants'/(k+'.png'))

actors={}
def sequence(key,sheet,w,h):
    assert sheet.width%w==0 and sheet.height%h==0,key
    for i in range(sheet.width//w * (sheet.height//h)):
        actors[f'{key}.{i}']=cut(sheet,i*w%sheet.width,i*w//sheet.width*h,w,h)

for action in ['Idle','Walk','Run','Slice','Carry_Idle','Carry_Walk','Carry_Run','Fishing']:
    folder=action if action.startswith('Carry') else action+'_Base'
    for direction in ['Down','Up','Side']:
        sheet=load(f'Entities/Characters/Body_A/Animations/{folder}/{action}_{direction}-Sheet')
        sequence(f'{action}.{direction.lower()}',sheet,64,64)
for filename in archive.namelist():
    if '/Entities/Mobs/' in filename and filename.endswith('-Sheet.png'):
        mob,action=filename.split('/')[-3:-1]
        sheet=load(filename[len(prefix):-4])
        sequence(mob+"."+action,sheet,32 if action=="Idle" else 128 if sheet.width==768 else 96 if sheet.height==80 else 64,sheet.height)
# Locate the head separately for each pose, including leaning and casting frames.
heads={}
for key,frame in actors.items():
    if key.split('.')[1] not in ('down','side','up'): continue
    for y in range(12,40):
        skin=[x for x in range(14,51) if frame.getpixel((x,y))[:3] in
              ((217,160,102),(162,101,67),(118,61,43))]
        if len(skin)>=6:
            heads[key]=[round(sum(skin)/len(skin)),y]
            break
    assert key in heads,key
actors['axe']=trim(cut(load('Weapons/Wood/Wood'),48,16,16,32))
pack('crawler',actors)
(root/'crawler/heads.json').write_text(json.dumps(heads,indent=2)+'\n')

station=lambda path:env('Structures/Stations/'+path)
bench=station('Workbench/Workbench')
props={'stone':trim(cut(static('Rocks'),32,16,32,32)),
       'log':trim(cut(static('Resources'),32,64,32,16)),
       'kiln':trim(cut(station('Furnace/Furnace'),48,64,48,64)),
       'bench':trim(cut(bench,48,64,48,48)),
       'mill.0':trim(cut(station('Sawmill/Base'),0,112,32,32)),
       'mill.1':trim(station('Sawmill/Level_1'))}
for stage,w,h in [(2,80,64),(3,112,80)]:
    sheet=station(f'Sawmill/Level_{stage}-Sheet')
    for i in range(60):
        props[f'mill.{stage}.{i}']=cut(sheet,i%8*w,i//8*h,w,h)
for i in range(6):
    props[f'alchemy.{i}']=cut(station('Alchemy/Alchemy_Table_01-Sheet'),i*32,0,32,64)
pack('stations',props)

walls,roofs,parts=[env('Structures/Buildings/'+name) for name in ('Walls','Roofs','Props')]
def facade(kind,level,stage='ready'):
    home,shop,store,work= [kind==k for k in ('house','shop','warehouse','workshop')]
    damaged=stage=='damaged'
    out=empty(128,140)
    def put(src,x,y):
        out.alpha_composite(src,(x,y))
    def part(rect,x,y):
        put(cut(parts,*rect),x,y)
    # Continuous plank gable under the sloped eaves, then the wall and corner joints.
    plaster=(shop and level>=3) or (home and level==2)
    wall=384 if plaster else 96 if store or work else 0
    for x in (10,42,74,86):
        put(cut(walls,192,190,32,49),x,49)
        put(cut(walls,wall,190,32,50),x,90)
    for x in (9,114):
        part((5,128,6,48),x,92)
    if stage=='early':
        out.paste((0,0,0,0),(0,0,128,96))
        for x in (9,61,114): part((5,128,6,48),x,53)
        return out
    if home or work or (shop and level>=2) or (store and level==2):
        part((4,73,24,55),17,4)
    if (shop and level>=4) or (work and level==2):
        part((4,73,24,55),88,4)
    green=(shop and level>=4) or (home and level==2) or (work and level==2)
    roof=cut(roofs,128 if green else 0,6,128,89)
    roof.paste((0,0,0,0),(48,74,80,89))
    if damaged:
        for i in range(4): roof.paste((0,0,0,0),(0,30+i*14,22-i*4,44+i*14))
    if stage!='late': put(roof,0,0)
    if store:
        for x in (32,64):
            part((0,23,32,41),x,99)
            part((102,29,20,35),x+6,105)
        for x in (16,96): part((32,80,16,16),x,104)
        if level: part((112,132,32,24),9,116)
        if level==2: part((144,128,32,32),87,108)
    else:
        windows=[(132,99,24,25),(68,64,24,32),(128,64,32,32)]
        win=windows[min(2,level)] if not damaged and stage!='late' else (80,132,32,24)
        for x in (30,98):
            part(win,x-win[2]//2,96)
            if (shop or home) and level and not damaged:
                part((18,176-16,28,16),x-14,126)
        part((64,20,32,44) if level>=2 else (0,23,32,41),48,96 if level>=2 else 99)
        if stage!='late':
            door=[(102,29,20,35),(134,27,20,37),(166,25,20,39)][min(level,2)]
            part(door,54,140-door[3])
        if work:
            put(cut(bench,0,80,32,32),12,108)
            if level: put(cut(bench,0,112,32,48),83,92)
        if shop:
            put(cut(roofs,160 if level>=3 else 32,164,64,44).resize((48,16),Image.Resampling.NEAREST),40,82)
            if level>=3: part((112,132,32,24),85,116)
            if level==5: part((144,128,32,32),10,108)
    return out

camp=root/'camp'
base=Image.open(camp/'camp.png').convert('RGBA')
frames=json.loads((camp/'manifest.json').read_text())['frames']
for kind,w,h,foot,count in [('house',136,148,140,2),('shop',128,116,108,5),
                              ('workshop',150,108,104,2),('warehouse',124,86,82,2)]:
    def frame(level,stage='ready'):
        image=facade(kind,level,stage)
        image.thumbnail((w-4,foot-2),Image.Resampling.NEAREST)
        result=empty(w,h)
        result.paste(image,((w-image.width)//2,foot-image.height))
        return result
    if kind in ('house','shop'):
        for stage in (['early','late','ready','damaged'] if kind=='house' else ['ready']):
            f=frames['hut.'+stage if kind=='house' else 'stall']
            base.paste(frame(0,stage),(f['x'],f['y']))
    else: frame(0).save(root/'interiors'/(kind+'.png'))
    sheet=empty(w*count,h*(2 if kind=='house' else 1))
    for i in range(count):
        sheet.paste(frame(i+1),(i*w,0))
        if kind=='house': sheet.paste(frame(i+1,'damaged'),(i*w,h))
    sheet.save(camp/(kind+'-levels.png'))
base.save(camp/'camp.png')

# Edge rows point north. Rotate them when baking the 4-neighbour tile mask.
edges=empty(16,128)
edges.paste(cut(env('Tilesets/Floors_Tiles'),192,3,16,16).transpose(Image.Transpose.FLIP_TOP_BOTTOM))
edges.paste(cut(env('Tilesets/Water_tiles'),32,1,16,16),(0,16))
# Three native dirt variants, loose gravel, stepping stones and a grass tuft.
for i in range(3):
    edges.paste(cut(env('Tilesets/Floors_Tiles'),176+16*i,160,16,16),(0,32+16*i))
for i,(x,y) in enumerate([(224,400),(240,416),(16,144)]):
    edges.paste(cut(veg,x,y,16,16),(0,80+16*i))
edges.save(root/'stations/edges.png')
