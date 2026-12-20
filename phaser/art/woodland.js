import {pixelHash} from '../../pixel-art.js';

// Trace only the visual footpaths. The simulation owns every doorway and gate.
export function campPaths(g,{x,y}){
  g.save();
  g.translate(x,y);
  g.clearRect(-350,-350,700,700);
  g.beginPath();
  g.ellipse(0,-12,110,88,0,0,Math.PI*2);
  g.fill();
  g.strokeStyle='#ff0000';
  g.lineWidth=52;
  g.beginPath();
  g.moveTo(0,-366);
  g.bezierCurveTo(-4,-250,-70,-208,0,-52);
  g.moveTo(-362,0);
  g.bezierCurveTo(-238,70,-125,-38,-60,-14);
  g.moveTo(50,0);
  g.bezierCurveTo(172,46,224,-26,366,0);
  g.moveTo(0,40);
  g.bezierCurveTo(76,176,-42,242,0,366);
  g.stroke();
  g.lineWidth=38;
  g.beginPath();
  g.moveTo(-206,-198);
  g.bezierCurveTo(-90,-136,53,-124,176,-202);
  g.moveTo(28,114);
  g.bezierCurveTo(94,128,134,210,182,112);
  g.moveTo(114,164);
  g.quadraticCurveTo(128,260,246,280);
  g.moveTo(-6,258);
  g.bezierCurveTo(-116,230,-160,322,-260,286);
  g.moveTo(-175,270);
  g.quadraticCurveTo(-122,205,-154,114);
  g.stroke();
  g.restore();
}

// Scatter once per cached chunk, never as a pool of per-frame physics objects.
export function dressGround(ctx,texture,ox,oy,pixels,size){
  const kinds=['tuft','tuft','tuft','sprig','sprig','gold','daisy','caps','pebbles','gravel'];
  ctx.imageSmoothingEnabled=false;
  for(let y=0;y<size;y+=16)for(let x=0;x<size;x+=16){
    const seed=pixelHash(ox+x,oy+y);
    if(seed%10>=4)continue;
    const i=4*((y+8)*size+x+8);
    if(pixels[i+1]<=pixels[i] || pixels[i+1]<=pixels[i+2])continue;
    const f=texture.get(kinds[(seed>>>8)%kinds.length]);
    ctx.drawImage(texture.getSourceImage(),f.cutX,f.cutY,f.width,f.height,
      x+(seed>>>16)%(17-f.width),y+(seed>>>24)%(17-f.height),f.width,f.height);
  }
}

export function scenery(scene,key,x,y,depth=y){
  const image=scene.add.image(x,y,'scenery',key);
  const [ax,ay]=scene.cache.json.get('scenery.manifest').frames[key].anchor;
  return image.setOrigin(ax/image.width,ay/image.height).setScale(2).setDepth(depth);
}

// Decorative objects have no input zones. Keep service pads and paths open.
export function campScenery(scene){
  for(const [key,x,y] of [
    ['garden',1340,1450],['garden',1444,1450],['barrel',1520,1440],
    ['crate',1880,1694],['barrel',1908,1696],['wood',1446,1840],
    ['crate',1284,1894],['barrel',1312,1896],['wood',1900,1882],
    ['violet',1288,1576],['violet',1422,1588],['violet',1428,1598],
    ['shrub',1310,1512],['shrub',1896,1400],['violet',1860,1416],
    ['shrub',1514,1888],['violet',1544,1898],['violet',1532,1904],
    ['steps',1600,1300],['steps',1590,1926],['steps',1296,1630],
    ['steps',1900,1618],['steps',1720,1450],['steps',1498,1576],
  ])scenery(scene,key,x,y,key==='steps'?-3900:y);
}

export function woodlandEdges(scene,region,objects){
  const world=scene.core.world;
  const place=(...args)=>objects.push(scenery(scene,...args));
  for(const {x,y,regionId} of world.cliffs){
    if(regionId!==region.id)continue;
    place('ledge'+(region.biome==='ruins'?1:0),x,y,-4200);
    place('shrub',x-72,y+12);
    place('violet',x+56,y+14);
  }
  for(const p of world.decorBins.get(region.id)||[]){
    const seed=pixelHash(Math.round(p.x),Math.round(p.y));
    if(seed%4)continue;
    const x=Math.round(p.x/2)*2+34,y=Math.round(p.y/2)*2+12;
    if(Math.abs(x-1600)<420&&Math.abs(y-1600)<420 || world.waterCollision(x,y,68))continue;
    if((seed>>>8)%4===1)objects.push(scene.addImage('growth.oak.stump',x,y));
    else place((seed>>>8)%4===0?'shrub':'violet',x,y);
    place('gold',x+16,y+6);
    place('sprig',x-18,y+4);
  }
}

// Bake the border hedges and retaining walls into clipped terrain chunks.
// Units inside this function are native pixels (two world units each).
export function roomTerrain(ctx,texture,ox,oy,size,edges,plateaus){
  const source=texture.getSourceImage();
  function stamp(name,x,y,angle=0,sx=0,sy=0,w,h){
    const f=texture.get(name);
    ctx.save();
    ctx.translate(x-ox,y-oy);
    ctx.rotate(angle);
    ctx.drawImage(source,f.cutX+sx,f.cutY+sy,w||f.width,h||f.height,0,0,w||f.width,h||f.height);
    ctx.restore();
  }
  for(const e of edges){
    const x=(e.x-e.half)/2,y=(e.y-e.boxHeight)/2;
    if(x>ox+size+24||y>oy+size+24||x+e.half<ox-24||y+e.boxHeight<oy-24)continue;
    const horizontal=e.half>e.boxHeight;
    for(let i=12;i<Math.max(e.half,e.boxHeight);i+=24){
      const u=x+(horizontal?i:4),v=y+(horizontal?4:i);
      const seed=pixelHash(u,v);
      stamp('shrub',u-14,v-15+(seed%5));
      stamp(seed%3?'gravel':'gold',u-6,v);
    }
  }
  for(const p of plateaus){
    const x=p.x/2,y=p.y/2;
    if(x+96<ox||x-96>ox+size||y+12<oy||y-152>oy+size)continue;
    // The thin rear and side caps meet the taller south face at its corners.
    stamp('ledge1',x-96,y-152,0,0,34,192,16);
    stamp('ledge1',x-96,y-16,-Math.PI/2,24,34,136,16);
    stamp('ledge1',x+96,y-152,Math.PI/2,24,34,136,16);
    stamp('ledge1',x-96,y-72,0,0,0,72,74);
    stamp('ledge1',x+24,y-72,0,120,0,72,74);
    stamp('steps',x-15,y-91);
    stamp('pier',x-24,y-54,0,8,7,48,62);
    stamp('violet',x-66,y-111);
    stamp('shrub',x+39,y-128);
  }
}
