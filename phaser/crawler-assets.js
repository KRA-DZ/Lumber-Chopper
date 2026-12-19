import {sprite} from '../pixel-art.js';

const packs=['stations','crawler','ambient','scenery'];
export function preloadCrawler(scene){
  scene.load.json('crawler.heads','./src/assets/crawler/heads.json');
  for(const name of packs){
    const base='./src/assets/'+name+'/';
    scene.load.json(name+'.manifest',base+'manifest.json');
    scene.load.image(name,base+name+'.png');
  }
}
export function registerCrawler(scene){
  for(const name of packs){
    const texture=scene.textures.get(name);
    const {frames,size}=scene.cache.json.get(name+'.manifest');
    const source=texture.getSourceImage();
    if(source.width!==size[0]||source.height!==size[1]||Math.max(...size)>2048)
      throw Error('Invalid atlas '+name);
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    for(const [key,f] of Object.entries(frames)){
      if(f.x+f.width>source.width||f.y+f.height>source.height)throw Error(key);
      if(!texture.has(key))texture.add(key,0,f.x,f.y,f.width,f.height);
    }
  }
}

export function applyStationFrames(scene,sources){
  const ambient=scene.textures.get('ambient');
  for(const [key,f] of Object.entries(scene.cache.json.get("ambient.manifest").frames)){
    sources.set(key,sprite(f.width,f.height,...f.anchor,p=>p.g.drawImage(
        ambient.getSourceImage(),f.x,f.y,f.width,f.height,0,0,f.width,f.height)));
  }
  for(const [key,id] of Object.entries({
    'world.moss':'plants.fern','world.roots':'growth.dead.stump','world.berry':'plants.ripe.0',
    'world.saplings.0':'growth.oak.sprout','world.saplings.1':'growth.spruce.sprout',
    'stump':'growth.oak.stump',
  }))sources.set(key,sources.get(id));
  const stations={'camp.kiln':'kiln','interior.bench':'bench','camp.workbench':'bench',
    'details.rock.0':'stone','log':'log','world.log':'log'};
  const props={'world.bench':'seat','world.firewood':'wood','unlitFire':'hearth.0.cold'};
  for(const key of scene.textures.get('scenery').getFrameNames())
    if(key.startsWith('hearth.'))props['camp.'+key]=key;
  for(const [name,frames] of [['scenery',props],['stations',stations]]){
    const texture=scene.textures.get(name);
    for(const [key,id] of Object.entries(frames)){
      const f=texture.get(id);
      sources.set(key,sprite(f.width,f.height,Math.round(f.width/2),f.height-2,p=>
        p.g.drawImage(texture.getSourceImage(),f.cutX,f.cutY,f.width,f.height,0,0,f.width,f.height)));
    }
  }
}

// Keep the clothed figure at native resolution. Body_A supplies pose timing,
// not extra anatomy. 80px cells leave room for the full 64px axe swing.
export function dressHero(scene,prefix){
  const name=prefix+'crawler.hero';
  if(scene.textures.exists(name))scene.textures.remove(name);
  const base=scene.textures.get('crawler'), wardrobe=scene.textures.get('forest');
  const texture=scene.textures.createCanvas(name,1024,1024), ctx=texture.getContext();
  ctx.imageSmoothingEnabled=false;
  const poses=scene.cache.json.get('crawler.heads'), axe=base.get('axe');
  let index=0;
  for(const [key,[,headY]] of Object.entries(poses)){
    const [action,dir,phase]=key.split('.');
    const x=index%12*82+1,y=Math.floor(index/12)*82+1;
    const idle=action.endsWith('Idle'), fishing=action==='Fishing';
    const step=idle||fishing?0:Math.floor(Number(phase)*4/6);
    const frame=action==='Slice'?'hero.strike.0.'+dir+'.'+Math.floor(phase*6/8):
      (action.startsWith('Carry_')?'hero.carry.':'characters.player.')+dir+'.'+step;
    const outfit=wardrobe.get(prefix+frame), meta=scene.assets.meta.get(prefix+frame);
    const {cutWidth:w,cutHeight:h}=outfit;
    const bob=idle||fishing?Math.sign(headY-poses[action+'.'+dir+'.0'][1]):0;
    ctx.drawImage(wardrobe.getSourceImage(),outfit.cutX,outfit.cutY,w,h,
      x+40-Math.round(w*meta.originX),y+60-Math.round(h*meta.originY)+bob,w,h);
    if(['Idle','Walk','Run'].includes(action)){
      ctx.drawImage(base.getSourceImage(),axe.cutX,axe.cutY,axe.width,axe.height,
        x+(dir==='side'?46:43),y+27+bob,axe.width,axe.height);
    }
    texture.add(key,0,x,y,80,80);
    index++;
  }
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return name;
}
