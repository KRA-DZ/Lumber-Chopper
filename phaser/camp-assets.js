import { sprite } from "../pixel-art.js";
import { fencePlan } from "../construction.js";
import { CENTER } from "../game/config.js";
import { hasCampBuilding } from "../game/camp-projects.js";
import { industryLevel } from "../game/camp-industry-config.js";

const facades = {
  house: [136,148], warehouse: [124,86], workshop: [150,108], shop: [128,116],
};

export function preloadCamp(scene) {
  scene.load.image("camp.alchemy","./src/assets/camp/alchemy.png");
  for (const [kind,[frameWidth,frameHeight]] of Object.entries(facades))
    scene.load.spritesheet(`camp.${kind}`, `./src/assets/camp/${kind}-levels.png`, {frameWidth,frameHeight});
  scene.load.json("camp.manifest", "./src/assets/camp/manifest.json");
  scene.load.image("camp.source", "./src/assets/camp/camp.png");
  scene.load.json("camp.defenses", "./src/assets/camp/defenses.json");
  scene.load.image("camp.defenseSource", "./src/assets/camp/defenses.png");
}

// Upgrades use the same local coordinates as their level-zero atlas frames.
function showFacade(scene, image, kind, base, level, rowOffset=0) {
  const texture=level ? `camp.${kind}` : "forest";
  const frame=level ? level-1+rowOffset : base;
  if (image.texture.key===texture && image.frame.name===frame) return;
  const {originX,originY}=scene.assets.meta.get(base);
  image.setTexture(texture,frame).setOrigin(originX,originY);
}

// Facades and interiors share the same progression, even when co-op focus changes.
export function campRoomLevel({state,actors},kind) {
  if(kind==="house") return industryLevel(state,"house");
  return Math.max(state.axeLevel||0,actors?.[0]?.state.axeLevel||0,actors?.[1]?.state.axeLevel||0);
}

export function syncCampFacades(scene) {
  const {state}=scene.core;
  const damaged=state.campHealth<state.maxCampHealth;
  const home=campRoomLevel(scene.core,"house");
  const workshop=hasCampBuilding(state,"kiln") ? 2 : Number(hasCampBuilding(state,"workbench"));
  const shop=campRoomLevel(scene.core,"shop");
  showFacade(scene,scene.hut,"house",damaged?"campStates.hut.damaged":"house",home,damaged?2:0);
  showFacade(scene,scene.stall,"shop","stall",shop);
  showFacade(scene,scene.campServicesView.store,"warehouse","interior.warehouse",home);
  showFacade(scene,scene.campHubView.workshop,"workshop","interior.workshop",workshop);
}
export function retainCamp(scene) {
  const manifest = scene.cache.json.get("camp.manifest");
  const {width,height,count,fps}=manifest.alchemy;
  const table=scene.textures.get("camp.alchemy"), sheet=table.getSourceImage(), cols=sheet.width/width;
  // Three unused cells at the end of the last row are transparent.
  if(!Number.isInteger(cols)||sheet.height!==Math.ceil(count/cols)*height)throw Error("Invalid alchemy sheet");
  table.setFilter(Phaser.Textures.FilterMode.NEAREST);
  if(!scene.anims.exists("alchemy.pour")){
    for(let i=0;i<count;i++)table.add(i,0,i%cols*width,Math.floor(i/cols)*height,width,height);
    scene.anims.create({key:"alchemy.pour",frames:scene.anims.generateFrameNumbers("camp.alchemy",{start:0,end:count-1}),frameRate:fps,repeat:-1});
  }
  const defenses = scene.cache.json.get("camp.defenses");
  if (!defenses || !scene.textures.exists("camp.defenseSource"))
    throw Error("Camp defense assets failed to load");
  if (!manifest?.frames || !scene.textures.exists("camp.source"))
    throw Error("Generated camp PNGs failed to load");
  scene.registry.set("campPack", {
    manifest,
    defenses,
    defenseImage: scene.textures.get("camp.defenseSource").getSourceImage(),
    image: scene.textures.get("camp.source").getSourceImage(),
  });
  scene.textures.remove("camp.source");
  scene.textures.remove("camp.defenseSource");
}
export const campDamageState = (hp, maxHP) =>
  hp <= 0 ? "broken" : hp < maxHP ? "damaged" : "ready";

export function applyCampArt(scene, art) {
  const pack = scene.registry.get("campPack");
  if (!pack) return art;
  const cache = new Map();
  const get = (key) => {
    if (!cache.has(key)) {
      const f = pack.defenses[key] ?? pack.manifest.frames[key];
      if (!f) throw Error(`Missing camp frame: ${key}`);
      cache.set(
        key,
        sprite(f.width, f.height, ...f.anchor, (p) =>
          p.g.drawImage(
            pack.defenses[key] ? pack.defenseImage : pack.image,
            f.x,
            f.y,
            f.width,
            f.height,
            0,
            0,
            f.width,
            f.height,
          ),
        ),
      );
    }
    return cache.get(key);
  };
  const s = art.sprites;
  s.tent = get("tent.ready");
  s.house = get("hut.ready");
  s.tentFrame = get("tent.early");
  s.houseFrame = get("hut.early");
  s.campStates = Object.fromEntries(
    ["tent", "hut"].map((kind) => [
      kind,
      Object.fromEntries(
        ["early", "late", "damaged"].map((state) => [
          state,
          get(`${kind}.${state}`),
        ]),
      ),
    ]),
  );
  s.unlitFire = get("hearth.0.cold");
  s.fire = [0, 1, 2].map((i) => get(`fire.${i}`));
  s.stall = get("stall");
  s.cart = get("cart");
  s.fence = get("post.ready");
  art.generatedCamp = { get, manifest: pack.manifest, defenses:pack.defenses };
  return art;
}

function railImage(rail, dx, dy) {
  const length = Math.round(Math.abs(dx || dy) / 2);
  // Gates span two sections. Tile both at native scale and clip the last pixel if needed.
  if (dx) return sprite(length, rail.height, dx < 0 ? length : 0, rail.ay, p => {
    for(let x=0;x<length;x+=rail.width) p.g.drawImage(rail.bitmap,x,0);
  });
  const elevation=8;
  return sprite(rail.width,length+elevation,rail.width/2,elevation+(dy<0?length:0),p=>{
    for(let y=0;y<length;y+=rail.height) p.g.drawImage(rail.bitmap,0,y);
  });
}

export function railKey(id, state, level) {
  return `camp.rail.${id}.${state}${level ? '.'+level : ''}`;
}

export function applyCampFrames(art, sources) {
  const pack = art.generatedCamp;
  if (!pack) return null;
  for (const key of ["salePad", "buildPad"])
    sources.set(`camp.${key}`, pack.get(key));
  for (const key of ["saleSign", "buildSign"])
    sources.set(`camp.${key}`, pack.get("sign"));
  sources.set("workers.depot", pack.get("depot"));
  sources.set("camp.kiln",pack.get("fire.cold"));
  for (const key of Object.keys(pack.defenses))
    sources.set((key.startsWith("rail.") ? "camp.preview." : "camp.")+key, pack.get(key));
  for (const kind of ["barricade", "trap"])
    for (const state of ["ready", "broken"])
      sources.set(
        `camp.defense.${kind}.${state}`,
        pack.get(`${kind}.${state}`),
      );
  const plan = fencePlan(CENTER);
  const spans = new Map();
  for (const [a,b] of [...plan.segments, ...plan.gates.map(g => [g.a,g.b])]) {
    const dx = b.x-a.x, dy = b.y-a.y;
    for (let level=0; level<=2; level++) {
      for (const state of ["ready", "damaged", "broken"]) {
        const key = (dx ? "rail." : "side.")+level+"."+state;
        const span = key+":"+dx+":"+dy;
        if (!spans.has(span)) spans.set(span, railImage(pack.get(key), dx, dy));
        sources.set(railKey(a.id,state,level), spans.get(span));
      }
    }
  }
  return { variant: 4, manifest: pack.manifest };
}
