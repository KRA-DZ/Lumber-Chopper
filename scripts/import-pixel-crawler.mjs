// Run from the repository root with Exterior 0.1, unzip, ImageMagick 6 and Python with Pillow. Set PYTHON to select a virtualenv.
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

const veg=pack('Props/Static/Vegetation');
const plant=(...args)=>crop(veg,...args);
const decor=atlas('decor');
for(let i=0;i<2;i++) {
  decor.put('fern.'+i,i?plant(112,164,16,28):plant(80,144,32,28),i?14:24,21);
  decor.put('flowers.'+i,plant(192+i*16,160,16,32),12,25);
  decor.put('mushroom.'+i,plant(16+i*16,336,16,16),17,17);
}
decor.finish();

// Assemble facades with the entrance centred on the original interaction point.
const building = name=>pack('Structures/Buildings/'+name);
const roofs=building('Roofs'), walls=building('Walls'), props=building('Props');
const bench=pack('Structures/Stations/Workbench/Workbench');

const panel=crop(props,80,132,32,24);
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

// Interior fabric accents only. Exterior roofs retain their native colours.
const interiorPalette = {
  house: [[188,96,46], [54,139,145]],
  warehouse: [[148,102,57], [83,112,144]],
  workshop: [[155,85,47], [181,69,39]],
  shop: [[48,148,121], [76,129,179], [137,87,177], [213,143,41], [188,53,61]]
};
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
  const accent=level ? interiorPalette[kind][level-1] : home?[100,86,61]:[64,131,102];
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
  paste(counter,dye(prop(231,1,34,32),interiorPalette.shop[level-1]),33,14,34,32);
  paste(counter,level>=2?blade:saw,7,10,19,19);
  if(level>=3) paste(counter,prop(98,262,29,10),66,15,28,11);
  if(level>=4) paste(counter,prop(130,130,13,14),76,4,13,14);
  paste(counters,counter,(level-1)*100,0);
}
save(roomPath+'counter-levels.png',counters);

// Rebuild the native-size character, station, foliage and building atlases last.
execFileSync(process.env.PYTHON || 'python3', ['scripts/pixel_crawler.py',zip],{stdio:'inherit'});
