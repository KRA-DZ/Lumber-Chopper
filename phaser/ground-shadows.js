import {LAYERS} from './layers.js';

// One world-space layer shared by both cameras. Use the foot position,
// independent of canopy fade and the transparent padding on animation sheets.
export function drawGroundShadows(scene){
  const g=scene.groundShadows.clear().fillStyle(0x10170d,.29);
  for(const image of scene.children.list){
    if(!image.visible||!image.frame||!image.alpha)continue;
    const frame=image.frame.name,texture=image.texture.key;
    if(typeof frame!=='string'&&!texture.startsWith('camp.'))continue;
    let width=0;
    if(texture.endsWith('crawler.hero')||/^((coop2\.)?hero\.strike\.|person\.|merchant\.|characters\.player)/.test(frame))width=36;
    else if(texture==='crawler'||/^watcherpng\./.test(frame))width=42;
    else if(/^(trees\.|growth\.|wind\.|ancient$|stump$)/.test(frame))width=Math.min(88,image.displayWidth*.58);
    else if(texture==='stations'||texture.startsWith('camp.')||
      /^(camp\.(hearth|workbench|kiln|tower|flowers|dishes)|house$|tent$|stall$|merchantTent$|unlitFire$|campStates\.|interior\.(warehouse|workshop|bench)|world\.(firewood|supplies|bench|tools)|cart$)/.test(frame)||
      texture==='scenery'&&/^(garden|barrel|crate|wood|lantern|shrub)$/.test(frame))width=image.displayWidth*.84;
    if(width&&scene.nearView(image,scene.camera.worldView,220))
      g.fillEllipse(image.x,image.y-2,width,Math.min(26,Math.max(9,width*.29)));
  }
}

export function createGroundShadows(scene){
  return scene.add.graphics().setDepth(LAYERS.ground+30);
}
