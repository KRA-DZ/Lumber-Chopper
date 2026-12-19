import {sprite} from '../pixel-art.js';

const packs=['stations','crawler','ambient'];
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
  const texture=scene.textures.get('stations');
  for(const [key,id] of Object.entries({'camp.kiln':'kiln','interior.bench':'bench',
    'world.bench':'bench','camp.workbench':'bench','details.rock.0':'stone','log':'log','world.log':'log'})){
    const f=texture.get(id);
    sources.set(key,sprite(f.width,f.height,Math.round(f.width/2),f.height-2,p=>
      p.g.drawImage(texture.getSourceImage(),f.cutX,f.cutY,f.width,f.height,0,0,f.width,f.height)));
  }
}

// The 64px body sheets include a 16px pad below the feet. Preserve action offsets.
// Reuse each player's chosen portrait and clothing rather than exposing the bare rig.
export function dressHero(scene,prefix){
  const name=prefix+'crawler.hero';
  if(scene.textures.exists(name))scene.textures.remove(name);
  const base=scene.textures.get('crawler'), wardrobe=scene.textures.get('forest');
  const texture=scene.textures.createCanvas(name,1024,1024), ctx=texture.getContext();
  ctx.imageSmoothingEnabled=false;
  let index=0;
  for(const key of base.getFrameNames()){
    const [action,dir,phase]=key.split('.');
    if(!['side','up','down'].includes(dir))continue;
    const source=base.get(key),x=index%15*66+1,y=Math.floor(index/15)*66+1;
    const outfit=wardrobe.get(prefix+'characters.player.'+dir+'.'+(action==='Idle'?0:Number(phase)%4));
    ctx.drawImage(base.getSourceImage(),source.cutX,source.cutY,64,64,x,y,64,64);
    const [hx,hy]=scene.cache.json.get('crawler.heads')[key];
    // Preserve the actual legs, hands, axe arc and fishing line from Body_A.
    const pixels=ctx.getImageData(x,y,64,64);
    for(let py=hy+11;py<48;py++)for(let px=10;px<54;px++){
      const i=4*(py*64+px),red=pixels.data[i];
      if(red===217||red===162||red===118){
        const shade=red===217?1:.64;
        const cloth=py>=38?[91,59,39]:[67,88,84];
        for(let c=0;c<3;c++)pixels.data[i+c]=cloth[c]*shade;
      }
    }
    ctx.putImageData(pixels,x,y);
    ctx.clearRect(x+hx-7,y+hy-2,14,14);
    ctx.drawImage(wardrobe.getSourceImage(),outfit.cutX,outfit.cutY,40,30,
      x+hx-14,y+hy-3,28,21);
    if(action==='Idle'||action==='Walk'||action==='Run'){
      const axe=base.get('axe');
      ctx.drawImage(base.getSourceImage(),axe.cutX,axe.cutY,axe.width,axe.height,
        x+hx+5,y+hy+7,8,24);
    }
    texture.add(key,0,x,y,64,64);
    index++;
  }
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return name;
}
