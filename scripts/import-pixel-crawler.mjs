// Run from repo root with the original Exterior 0.1 zip, unzip and ImageMagick 6.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const zip = process.argv[2];
const root = 'src/assets';
const read = path => execFileSync('unzip', ['-p', zip, 'Pixel Crawler - Free Pack/' + path]);
const convert = (input, ...args) => execFileSync('convert', args, { input, maxBuffer: 8 << 20 });
const blank = (w, h) => ({ w, h, data: Buffer.alloc(w * h * 4) });
function load(input) {
  const [w,h] = convert(input, 'png:-', '-format', '%w %h', 'info:').toString().split(' ').map(Number);
  return { w, h, data: convert(input, 'png:-', '-depth', '8', 'rgba:-') };
}
const pack = name => load(read('Environment/' + name + '.png'));
function save(path, {w,h,data}) {
  convert(data, '-size', w+'x'+h, '-depth', '8', 'rgba:-', '-strip', 'PNG32:'+path);
}

// Nearest-neighbour sampling with binary alpha, including when clearing atlas slots.
function paste(dst, src, x, y, w=src.w, h=src.h, replace=false) {
  if (x<0 || y<0 || x+w>dst.w || y+h>dst.h) throw Error('Outside frame');
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const s = 4*(Math.floor((j+.5)*src.h/h)*src.w + Math.floor((i+.5)*src.w/w));
    const d = 4*((j+y)*dst.w+i+x);
    if (src.data[s+3]>=128) dst.data.writeUInt32LE(src.data.readUIntLE(s,3)+0xff000000,d);
    else if (replace) dst.data.writeUInt32LE(0,d);
  }
}
function crop(src,x,y,w,h) {
  const out=blank(w,h);
  for(let j=0;j<h;j++) {
    const start=4*((j+y)*src.w+x);
    src.data.copy(out.data,j*w*4,start,start+w*4);
  }
  return out;
}
function atlas(name) {
  const base=root+'/'+name+'/';
  const file=base+name+'.png';
  const image=load(readFileSync(file));
  const {frames}=JSON.parse(readFileSync(base+'manifest.json'));
  return {
    put(id,src,w,h) {
      const f=frames[id], frame=blank(f.width,f.height);
      w ??= f.width-4;
      h ??= f.anchor[1]-2;
      paste(frame,src,Math.max(2,Math.min(f.width-w-2,f.anchor[0]-Math.floor(w/2))),f.anchor[1]-h,w,h);
      paste(image,frame,f.x,f.y,frame.w,frame.h,true);
      if(name==='plants') save(base+id+'.png',frame);
    },
    finish:()=>save(file,image)
  };
}

// Reflect the source pixels at the sampler boundary without tinting or stretching.
const surfaces={
  forest:['Floors_Tiles',16,176,32,16],
  field:['Floors_Tiles',16,160,32,16],
  swamp:['Dungeon_Tiles',176,16,32,32],
  shore:['Floors_Tiles',96,352,32,32],
  web:['Dungeon_Tiles',73,9,16,16],
  ruins:['Floors_Tiles',256,16,32,32],
  dirt:['Floors_Tiles',176,160,32,16],
  water:['Water_tiles',16,176,32,32]
};
const sheets={}, hashes={};
const reflect=(i,n)=>Math.min(i%(2*n),2*n-1-i%(2*n));
for(const [id,[name,x,y,w,h]] of Object.entries(surfaces)) {
  const sheet=sheets[name]??=pack('Tilesets/'+name);
  const tile=blank(64,64);
  for(let j=0;j<64;j++) for(let i=0;i<64;i++) {
    const p=4*((y+reflect(j,h))*sheet.w+x+reflect(i,w));
    if(sheet.data[p+3]!==255) throw Error('Transparent ground: '+id);
    sheet.data.copy(tile.data,4*(j*64+i),p,p+4);
  }
  hashes[id]=createHash('sha256').update(tile.data).digest('hex');
  save(root+'/biomes/'+id+'.png',tile);
}
writeFileSync(root+'/biomes/manifest.json',JSON.stringify({
  version:3,source:'Pixel Crawler - Free Pack (Exterior 0.1)/Environment/Tilesets',
  size:64,materials:Object.keys(surfaces),surfaces,rgbaSha256:hashes
},null,2)+'\n');

const tree = n=>pack('Props/Static/Trees/Model_0'+n+'/Size_05');
const broad=tree(1), pine=tree(2), trees=atlas('trees');
const oak=crop(broad,0,0,112,160), stump=crop(broad,20,324,66,44);
const birch=crop(broad,112,0,112,160);
// Light bark on the lower trunk, keeping dark outlines and leaf clusters.
for(let i=0;i<birch.data.length;i+=4) {
  const [r,g,b,a]=birch.data.subarray(i,i+4);
  if(!a) continue;
  if(i>=4*112*103 && r>g && r>60) birch.data.set([Math.min(250,r+103),Math.min(243,g+129),Math.min(232,b+153)],i);
  else if(g>b*2 && g>60) birch.data.set([r*.68,g+12,b+18],i);
}
for(const [id,body,base,width] of [
  ['oak',oak,stump,126],['birch',birch,stump,91],
  ['spruce',crop(pine,0,0,96,160),crop(pine,228,304,21,16),104],
  ['dead',crop(broad,224,0,112,160),crop(broad,244,324,66,44),106]
]) {
  trees.put(id+'.mature',body,width);
  trees.put(id+'.young',body,Math.round(width*.51));
  trees.put(id+'.sprout',body,15);
  trees.put(id+'.stump',base,id==='spruce'?28:34);
}
trees.put('ancient',oak,235);
trees.finish();

const veg=pack('Props/Static/Vegetation');
const plant=(...args)=>crop(veg,...args);
const plants=atlas('plants'), decor=atlas('decor');
const leaves=plant(80,144,32,28), fern=plant(112,164,16,28);
plants.put('fern',leaves,45,36);
plants.put('shrub',plant(194,86,40,34),54,45);
plants.put('reeds',plant(128,164,32,28),46,42);
for(let i=0;i<3;i++) {
  const bush=plant(2,99,43,43);
  plants.put('empty.'+i,bush,54-i*3,45+i*2);
  const fruit=plant(3,352,11,15);
  for(const [x,y] of [[7,16],[22,9],[29,24],[14,28]]) paste(bush,fruit,x,y,6,8);
  plants.put('ripe.'+i,bush,54-i*3,45+i*2);
  plants.put('flower.'+i,plant(192+i*16,160,16,32),18,38-i*5);
  const mushroom=plant(16+i*16,336,16,16);
  plants.put('mushroom.'+i,mushroom,18+i*5,18+i*5);
  if(i<2) {
    decor.put('fern.'+i,i?fern:leaves,i?14:24,21);
    decor.put('flowers.'+i,plant(192+i*16,160,16,32),12,25);
    decor.put('mushroom.'+i,mushroom,17,17);
  }
}
plants.finish();
decor.finish();

// Assemble facades with the entrance centred on the original interaction point.
const building = name=>pack('Structures/Buildings/'+name);
const roofs=building('Roofs'), walls=building('Walls'), props=building('Props');
const bench=pack('Structures/Stations/Workbench/Workbench');
const windowPane=crop(props,132,99,24,25);
const panel=crop(props,80,132,32,24);
const chimney=crop(props,4,73,24,55);
function facade(kind,stage='ready') {
  const out=blank(128,115);
  const house=kind==='house', shop=kind==='shop', shopfront=shop || house;
  const damaged=stage==='damaged';
  const wall=crop(walls,house?0:shop?288:96,185,96,55);
  if(stage==='early') {
    for(const x of [10,55,100]) paste(out,crop(props,4,128,12,48),x,31,16,82);
    paste(out,wall,10,87,106,28);
    paste(out,crop(props,83,160,58,32),7,30,114,21);
    return out;
  }
  paste(out,wall,10,51,108,64);
  if(shopfront) {
    for(const x of [16,85]) {
      paste(out,damaged || stage==='late'?panel:windowPane,x,75,27,28);
      if(stage==='ready') paste(out,crop(veg,2,5,29,27),x-5,94,32,21);
    }
    paste(out,crop(props,32,20,32,56),46,61,36,54);
    if(stage!=='late') paste(out,crop(props,shop?134:102,29,20,35),52,73,24,37);
  } else if(kind==='workshop') {
    paste(out,crop(bench,48,70,62,39),18,62,92,53);
  } else {
    for(const x of [18,52,86]) paste(out,panel,x,76,28,39);
    paste(out,crop(props,112,132,32,24),23,87,35,28);
  }
  if(house || kind==='workshop') paste(out,chimney,88,5,20,51);
  const roof=millRoof(shop);
  if(stage==='late') paste(out,crop(roofs,32,81,80,93),0,0,128,77);
  else {
    if(damaged) {
      // Remove staggered groups of shingles above the damaged shutter.
      for(let y=31;y<89;y++) for(let x=0;x<Math.floor((y-30)/9)*5;x++)
        roof.data.writeUInt32LE(0,4*(y*128+x));
    }
    paste(out,roof,0,0,128,78);
  }
  return out;
}
const camp=atlas('camp');
for(const stage of ['early','late','ready','damaged'])
  camp.put('hut.'+stage,facade('house',stage),132,126);
camp.put('stall',facade('shop'),124,106);
camp.finish();
for(const [kind,w,h] of [['warehouse',124,86],['workshop',150,108]]) {
  const frame=blank(w,h);
  paste(frame,facade(kind),2,2,w-4,h-6);
  save(root+'/interiors/'+kind+'.png',frame);
}
writeFileSync('art/Pixel-Crawler-Terms.txt',read('Terms.txt').toString().replaceAll('\r','').trim()+'\n');

// Machine hall. All stages sit on the same baseline above the operator.
const mill = atlas('sawmill');
const tools = pack('Props/Static/Tools');
const saw = crop(tools, 96, 16, 16, 16);
const blade = crop(tools, 150, 54, 20, 20);
const roughBench = crop(bench, 0, 84, 32, 30);
const toolBoard = crop(bench, 48, 73, 48, 40);
const metalBench = crop(bench, 112, 115, 80, 47);
function millRoof(green) {
  const part = crop(roofs, green ? 128 : 0, 6, 128, 89);
  // Exclude the neighbouring gable on the source sheet.
  for (let y=74; y<89; y++) part.data.fill(0, 4*(128*y+48), 4*(128*y+80));
  return part;
};
mill.put('roof.store', millRoof(false), 196, 114);
mill.put('roof.hall', millRoof(true), 196, 114);
mill.put('bench', toolBoard, 96, 76);
mill.put('tools', crop(bench, 48, 73, 48, 20), 60, 26);
for (let i=0; i<4; i++) {
  mill.put('wall.h.'+i, crop(walls, 96+i*16, 187, 32, 51), 36, 38);
  mill.put('wall.v.'+i, crop(walls, 144+i*8, 185, 16, 54), 25, 46);
}
mill.finish();

const stages = blank(160*4,144);
for (let stage=0; stage<=3; stage++) {
  const frame = blank(160,144);
  if (!stage) {
    paste(frame, stump, 9, 107, 48, 33);
    paste(frame, roughBench, 63, 85, 65, 55);
    paste(frame, saw, 73, 71, 41, 32);
  } else {
    if (stage>=2) {
      paste(frame, crop(walls, 96,185,96,55), 14,59,132,79);
      paste(frame, windowPane, 26,74,26,26);
    }
    if (stage===3) {
      paste(frame, chimney, 108,2,24,61);
      for (const x of [6,43,80,117]) paste(frame, crop(bench, 0, 199, 32, 27), x,112,37,32);
    }
    for (const x of [12,135]) paste(frame, crop(props,4,128,12,48),x,58,13,80);
    if (stage===1) {
      paste(frame, crop(roofs,32,162,64,46), 4,38,152,45);
      paste(frame, stump, 21,115,37,25);
      paste(frame, toolBoard, 61,84,66,56);
    } else {
      paste(frame, millRoof(stage===3), 0,stage===3?4:12,160,79);
      paste(frame, stage===3 ? metalBench : toolBoard, 24,87,112,stage===3?42:53);
      if (stage===2) paste(frame, crop(tools,151,23,18,18), 91,86,38,38);
    }
  }
  paste(stages,frame,stage*160,0);
}
save(root+'/sawmill/stages.png',stages);
save(root+'/sawmill/blade.png',blade);
// The source smoke peaks at 14% opacity and disappears against the plank floor.
const steam=pack('Structures/Stations/Bonfire/Smoke-Sheet');
for(let i=3;i<steam.data.length;i+=4) steam.data[i]=Math.min(255,steam.data[i]*5);
save(root+'/sawmill/smoke.png',steam);

// Upgraded exteriors use the base frames' dimensions and ground anchors.
// The base atlas remains available to construction previews and level zero.
const roofPalette = {
  house: [[188,96,46], [54,139,145]],
  warehouse: [[148,102,57], [83,112,144]],
  workshop: [[155,85,47], [181,69,39]],
  shop: [[48,148,121], [76,129,179], [137,87,177], [213,143,41], [188,53,61]]
};
function glazedRoof(rgb) {
  const part=millRoof(true);
  for(let i=0;i<part.data.length;i+=4) {
    if(!part.data[i+3]) continue;
    const light=part.data[i+1]/143;
    for(let k=0;k<3;k++) part.data[i+k]=Math.min(255,Math.round(rgb[k]*light));
  }
  return part;
}
function upgradedFacade(kind,level,damaged=false) {
  const house=kind==='house', shop=kind==='shop';
  const final=level===roofPalette[kind].length;
  const out=blank(128,115);
  const stone=crop(bench,0,199,32,27);
  const door=crop(props,32,20,32,56);
  const shutter=crop(props,128,64,32,32);
  const roof=glazedRoof(roofPalette[kind][level-1]);
  if(damaged) {
    for(let y=30;y<89;y++) {
      const gap=Math.floor((y-30)/8)*5;
      roof.data.fill(0,4*y*128,4*(y*128+gap));
    }
  }
  // Timber frame, then rendered walls on a stone footing.
  paste(out,crop(walls,final?384:house?288:96,185,96,55),7,47,114,68);
  if(final) {
    for(const x of [4,34,64,94]) paste(out,stone,x,97,30,18);
  }
  if(house || kind==='workshop' || (shop&&level>=3))
    paste(out,chimney,91,1,20,53);
  if((kind==='workshop' || shop) && final) paste(out,chimney,17,7,18,53);
  if(house || shop) {
    for(const x of [13,83]) {
      paste(out,damaged?panel:final||level>=2?shutter:windowPane,x,72,32,30);
      if(!damaged) {
        paste(out,plant(2,5,29,27),x-2,94,35,20);
        if(house||level>=2) paste(out,plant(192,160,32,32),x+6,86,20,20);
      }
    }
    paste(out,door,45,57,38,58);
    paste(out,crop(props,shop?134:102,29,20,35),52,72,24,38);
  } else if(kind==='warehouse') {
    for(const x of [13,48,83]) paste(out,panel,x,66,32,43);
    for(const x of [2,89]) paste(out,crop(props,112,132,32,24),x,89,37,26);
    if(final) {
      paste(out,panel,6,69,28,21);
      paste(out,crop(bench,112,314,48,30),43,89,42,26);
    }
  } else {
    paste(out,final?metalBench:toolBoard,12,65,104,final?42:50);
    paste(out,final?blade:saw,78,79,30,30);
  }
  paste(out,roof,0,final?0:9,128,final?75:65);
  if(house || kind==='warehouse') {
    // Central dormer, with a boarded window when the house is damaged.
    paste(out,crop(walls,192,185,32,54),47,34,34,31);
    const gable=crop(roofs,32,80,80,94);
    for(let y=0;y<16;y++) {
      gable.data.fill(0,320*y,320*y+80);
      gable.data.fill(0,320*y+240,320*(y+1));
    }
    paste(out,gable,40,12,48,42);
    paste(out,damaged?panel:windowPane,55,41,18,18);
  }
  if(shop) {
    const awning=crop(roofs,level>=3?160:32,162,64,46);
    paste(out,awning,37,58,54,18);
    if(level>=3) {
      for(const x of [7,98]) paste(out,panel,x,47,23,22);
      paste(out,saw,8,50,21,17);
      paste(out,level>=4?blade:crop(tools,0,32,16,16),101,49,17,17);
    }
  }
  return out;
}
for(const [kind,w,h,foot] of [
  ['house',136,148,140], ['warehouse',124,86,82],
  ['workshop',150,108,104], ['shop',128,116,108]
]) {
  const count=roofPalette[kind].length;
  const sheet=blank(w*count,h*(kind==='house'?2:1));
  for(let i=0;i<count;i++) {
    for(let row=0;row<sheet.h/h;row++) {
      const height=foot-2-(count-i-1)*3;
      paste(sheet,upgradedFacade(kind,i+1,row===1),i*w+2,row*h+foot-height,w-4,height);
    }
  }
  save(root+'/camp/'+kind+'-levels.png',sheet);
}

// Camp defenses. Fixed anchors keep the ground contact identical at every tier.
const defenses=blank(512,576);
const defenseFrames={};
let nextX=1,nextY=1,rowHeight=0;
function registerDefense(key,image,foot) {
  const {w,h}=image;
  if(nextX+w>=defenses.w) {
    nextX=1;
    nextY+=rowHeight+2;
    rowHeight=0;
  }
  paste(defenses,image,nextX,nextY);
  defenseFrames[key]={x:nextX,y:nextY,width:w,height:h,anchor:[w/2,foot]};
  nextX+=w+2;
  rowHeight=Math.max(rowHeight,h);
}
const hearth=name=>pack('Structures/Stations/Bonfire/'+name);
const cold=hearth('Bonfire'), flames=hearth('Fire_01-Sheet');
const masonry=crop(bench,0,199,32,27);
const pickets=crop(props,22,176,36,16);
const timber=crop(props,4,128,12,48);
const beam=crop(props,83,160,58,32);
const iron=crop(bench,0,314,32,26);
function fireFrame(level,frame) {
  const out=blank(64,80);
  if(level===2) {
    paste(out,masonry,2,47,60,27);
    paste(out,iron,9,55,46,16);
    paste(out,crop(cold,4,24,24,19),2,29,60,32);
  } else {
    if(level===1) paste(out,masonry,3,44,58,30);
    const size=52+level*8;
    paste(out,crop(cold,2,72,28,21),32-size/2,36-level*12,size,38);
  }
  if(frame>=0) {
    const flame=crop(flames,frame*32,8,32,26);
    paste(out,flame,2,12-level*6,60,50);
  }
  return out;
}
// Props.png contains a complete fence. Its end posts overlap the next span.
const sideRail=crop(props,6,208,4,16);
const fenceCap=crop(props,5,250,6,6);
function fenceSide(level,state) {
  const out=blank(8,44);
  for(let y=0;y<44;y+=16)
    paste(out,crop(sideRail,0,0,4,Math.min(16,44-y)),2,y);
  if(level>0) paste(out,fenceCap,1,19);
  if(level===2) paste(out,fenceCap,1,7);
  if(state!=='ready') {
    const gap=state==='broken'?16:3;
    out.data.fill(0,4*out.w*(22-gap),4*out.w*(22+gap));
  }
  return out;
}
function fenceFrame(level,state) {
  const out=blank(44,20);
  // A shared post covers two pixels at either end of each 44px span.
  for(const x of [2,18]) paste(out,crop(pickets,4,0,16,16),x,2);
  paste(out,crop(pickets,9,0,8,16),34,2);
  if(level>0) paste(out,fenceCap,19,0);
  if(level===2) for(const x of [3,35]) paste(out,fenceCap,x,0);
  if(state!=='ready') {
    for(let y=0;y<20;y++) {
      const gap=state==='broken'?16:Math.max(0,9-y);
      out.data.fill(0,4*(44*y+22-gap),4*(44*y+22+gap));
    }
  }
  return out;
}
function fencePost(level,broken) {
  const out=blank(12,22);
  if(!broken) paste(out,crop(props,6,192,4,16),4,3);
  if(level>0 || broken) paste(out,fenceCap,3,broken?13:1);
  if(level===2) paste(out,crop(masonry,10,14,12,8),0,13);
  return out;
}
function watchtower(level,state) {
  const out=blank(76,112);
  const broken=state==='broken';
  const baseY=109, deck=broken?91:65-level*8;
  for(const x of [15,49]) {
    paste(out,crop(walls,144,185,16,54),x,deck,12,baseY-deck);
    if(level>0) paste(out,masonry,x-4,baseY-14,21,15);
  }
  if(!broken) {
    paste(out,beam,14,79,48,9);
    if(level===1) paste(out,panel,24,66,28,30);
  }
  if(level===2 && !broken) {
    paste(out,crop(walls,384,185,48,54),18,deck,40,baseY-deck);
    paste(out,crop(props,32,20,32,56),24,65,28,44);
    paste(out,crop(props,134,29,20,35),29,76,18,29);
  }
  if(broken) {
    paste(out,beam,9,87,58,14);
    if(level>0) paste(out,level===1?panel:iron,26,78,25,18);
    return out;
  }
  paste(out,crop(props,0,22,32,42),11,deck-36,54,38);
  paste(out,level===2?iron:beam,4,deck-10,68,17);
  paste(out,pickets,6,deck-19,64,16);
  if(level===0) paste(out,crop(roofs,32,162,64,46),4,deck-47,68,19);
  else {
    const roof=millRoof(level===2);
    if(state==='damaged') {
      for(let y=34;y<89;y++) roof.data.fill(0,512*y,512*y+4*Math.floor((y-34)*.75));
    }
    paste(out,roof,1,deck-48,74,30);
    paste(out,level===1?saw:blade,28,deck-29,20,20);
  }
  if(state==='damaged') {
    paste(out,panel,9,deck-30,20,22);
    paste(out,crop(bench,0,15,32,29),4,93,26,16);
  }
  return out;
}
for(let level=0;level<3;level++) {
  for(const state of ['ready','damaged','broken'])
    registerDefense('tower.'+level+'.'+state,watchtower(level,state),108);
}
for(let level=0;level<3;level++) {
  for(let i=-1;i<4;i++) registerDefense('hearth.'+level+'.'+(i<0?'cold':i),fireFrame(level,i),74);
  for(const state of ['ready','damaged','broken'])
    registerDefense('rail.'+level+'.'+state,fenceFrame(level,state),18);
  for(const state of ['ready','broken'])
    registerDefense('post.'+level+'.'+state,fencePost(level,state==='broken'),19);
}
for(let level=0;level<3;level++)
  for(const state of ['ready','damaged','broken'])
    registerDefense('side.'+level+'.'+state,fenceSide(level,state),44);
save(root+'/camp/defenses.png',defenses);
writeFileSync(root+'/camp/defenses.json',JSON.stringify(defenseFrames,null,2)+'\n');

// Indoor layouts are drawn at half the model coordinates in game/camp-services.js.
// Bake static furnishings here. Counters stay in front of their animated NPCs.
const interior=building('Interior/Interior_Props_01');
const insideWalls=building('Interior/Interior_Walls_01');
const furniture=pack('Props/Static/Furniture');
const prop=(...args)=>crop(interior,...args);
const roomPath=root+'/interiors/';
const flowers=prop(16,352,16,32);
const pot=prop(63,353,17,31);
const openWindow=prop(176,176,48,38);
const cabinet=prop(48,98,48,47);
const bottles=prop(514,290,90,30);
const jars=crop(furniture,735,73,64,23);
const rug=prop(336,336,48,48);
const chest=prop(179,75,26,21);
const bed=prop(0,293,32,55);
const shelves=crop(furniture,0,98,32,46);
const table=prop(0,0,64,26);
const glass=crop(furniture,32,54,48,32);
function dye(src,rgb) {
  const dst=crop(src,0,0,src.w,src.h);
  for(let i=0;i<dst.data.length;i+=4) {
    if(!dst.data[i+3]) continue;
    const value=Math.max(...src.data.subarray(i,i+3));
    for(let k=0;k<3;k++) dst.data[i+k]=Math.min(255,Math.round(rgb[k]*value/99));
  }
  return dst;
}
function furnitureFrame(id,item,w,h) {
  const frame=blank(w,h);
  paste(frame,item,2,2,w-4,h-6);
  save(roomPath+id+'.png',frame);
}
furnitureFrame('bed',bed,48,70);
furnitureFrame('chest',chest,48,36);
furnitureFrame('cupboard',cabinet,52,60);
const basicCounter=blank(100,50);
paste(basicCounter,table,2,18,96,28);
save(roomPath+'counter.png',basicCounter);
const desk=blank(90,50);
paste(desk,table,2,15,86,31);
paste(desk,prop(102,274,20,12),14,11,26,15);
paste(desk,prop(130,130,13,14),64,9,14,16);
save(roomPath+'manager.png',desk);

function roomShell(kind,level) {
  const home=kind==='house', last=home?2:5;
  const accent=level ? roofPalette[kind][level-1] : home?[100,86,61]:[64,131,102];
  const room=blank(320,224);
  const surface=home?[0,240,160][level]:[0,240,80,160,240,160][level];
  const floor=crop(insideWalls,surface+16,592,48,48);
  for(let y=44;y<212;y+=24) for(let x=8;x<312;x+=24)
    paste(room,crop(floor,0,0,Math.min(24,312-x),24),x,y);
  // Wall panels and beams frame the walkable area, with the door at bottom centre.
  const panelling=crop(insideWalls,home?(level===0?16:496):(level<2?400:496),96,64,48);
  for(let x=0;x<320;x+=64) paste(room,panelling,x,3,64,52);
  for(const x of [3,65,123,189,247,307]) paste(room,timber,x,1,10,55);
  const border=crop(insideWalls,108,32,8,32);
  for(const x of [3,307]) for(let y=52;y<212;y+=32)
    paste(room,level===last?border:timber,x,y,10,32);
  for(let x=3;x<315;x+=26) {
    paste(room,beam,x,1,26,7);
    if(x<133||x>=185) paste(room,beam,x,211,26,10);
  }
  paste(room,crop(insideWalls,16,144,48,45),133,201,52,23);
  paste(room,dye(rug,accent),138,187,44,21);
  for(const x of [30,259]) paste(room,level===last?openWindow:prop(68,176,24,32),x,12,32,31);
  if(level>0) {
    paste(room,dye(rug,accent),home?114:91,home?94:109,home?90:138,home?82:75);
    for(const x of [80,207]) paste(room,dye(prop(231,1,34,32),accent),x,9,29,30);
  }
  if(home) {
    paste(room,level===2?prop(147,75,26,21):chest,30,57,40,30);
    paste(room,level===2?prop(32,293,48,55):bed,68,67,44,65);
    paste(room,cabinet,24,119,48,47);
    paste(room,jars,28,107,40,15);
    if(level>0) {
      if(level===1) paste(room,prop(116,0,24,48),121,37,22,32);
      paste(room,flowers,19,57,13,29);
      paste(room,pot,288,30,16,34);
      paste(room,prop(231,33,34,30),119,63,29,23);
    }
    if(level===2) {
      paste(room,prop(272,44,48,100),157,21,40,57);
      paste(room,prop(7,131,34,29),255,44,30,22);
      paste(room,flowers,73,130,18,36);
    }
  } else {
    // Stock the two side displays while leaving the route to the seller open.
    for(const x of [32,241]) {
      paste(room,level>=2?cabinet:shelves,x,49,42,41);
      paste(room,jars,x+2,39,39,15);
      if(level>=1) paste(room,bottles,x+3,level===1?52:58,36,11);
      if(level>=2) paste(room,jars,x+4,71,34,11);
    }
    paste(room,level>0?toolBoard:roughBench,25,118,54,39);
    paste(room,panel,244,125,44,32);
    if(level>=1) paste(room,blade,255,124,23,23);
    if(level>=2) {
      paste(room,glass,237,135,56,30);
      paste(room,prop(98,262,29,10),246,145,38,12);
    }
    if(level>=3) {
      paste(room,metalBench,23,127,62,36);
      for(const x of [85,208]) {
        paste(room,panel,x,30,26,23);
        paste(room,crop(tools,0,level===3?32:160,16,16),x+4,32,18,18);
      }
    }
    if(level>=4) {
      for(const x of [15,287]) paste(room,flowers,x,60,17,34);
      paste(room,prop(210,67,28,27),85,58,24,24);
    }
    if(level===5) {
      for(const x of [18,277]) paste(room,chest,x,159,27,22);
      paste(room,prop(98,262,29,10),35,146,40,12);
    }
  }
  return room;
}
for(const [kind,count] of [['house',3],['shop',6]]) {
  const levels=blank(320*(count-1),224);
  for(let i=0;i<count;i++) {
    const room=roomShell(kind,i);
    if(!i) save(roomPath+kind+'.png',room);
    else paste(levels,room,(i-1)*320,0);
  }
  save(roomPath+kind+'-levels.png',levels);
}
const counters=blank(500,50);
for(let level=1;level<=5;level++) {
  const counter=blank(100,50);
  paste(counter,level>=3?glass:table,2,16,96,30);
  paste(counter,dye(prop(231,1,34,32),roofPalette.shop[level-1]),33,14,34,32);
  paste(counter,level>=2?blade:saw,7,10,19,19);
  if(level>=3) paste(counter,prop(98,262,29,10),66,15,28,11);
  if(level>=4) paste(counter,prop(130,130,13,14),76,4,13,14);
  paste(counters,counter,(level-1)*100,0);
}
save(roomPath+'counter-levels.png',counters);
