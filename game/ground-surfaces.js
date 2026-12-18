import {pixelHash} from '../pixel-art.js';
import {sampleBiomeGround,sampleMaterial} from './biome-terrain.js';
const cache=new WeakMap();
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
function noise(x,y,size,salt){
  const px=x/size,py=y/size,ix=Math.floor(px),iy=Math.floor(py),fx=smooth(0,1,px-ix),fy=smooth(0,1,py-iy);
  const n=(dx,dy)=>(pixelHash(ix+dx+salt,iy+dy-salt)%65536)/65535;
  return (n(0,0)*(1-fx)+n(1,0)*fx)*(1-fy)+(n(0,1)*(1-fx)+n(1,1)*fx)*fy;
}
// All inputs are world coordinates: no tile-local random seeds or region-shaped patches.
export function surfaceWeights(x,y){
  const warp=(noise(x,y,1100,73)-.5)*180;
  const cover=noise(x+warp,y-warp,390,137),rock=noise(x-80,y+170,620,929);
  const stone=smooth(.66,.86,rock)*.88;
  const moss=(1-smooth(.19,.43,cover))*.88*(1-stone);
  const sand=smooth(.63,.85,cover)*.9*(1-stone);
  const soil=smooth(.34,.46,cover)*(1-smooth(.50,.61,cover))*.72*(1-stone);
  return {grass:Math.max(0,1-moss-sand-soil-stone),moss,sand,soil,stone};
}
export function prepareGroundMaterials(materials){
  if(cache.has(materials))return cache.get(materials);
  // Keep the pack's pixel detail and use its tiles for local patches too.
  const out={...materials,moss:materials.swamp,sand:materials.shore,
    soil:materials.dirt,stone:materials.ruins};
  cache.set(materials,out);return out;
}
// Existing PNG palettes remain the source; only contrast and patch composition change.
export function sampleNaturalGround(prepared,x,y){
  const rgb=sampleBiomeGround(prepared,x,y),weights=surfaceWeights(x*2,y*2);
  const patchStrength=.22;
  const result=rgb.map(c=>c*(1-patchStrength*(1-weights.grass)));
  for(const id of ['moss','sand','soil','stone'])if(weights[id]>.001){
    const sample=sampleMaterial(prepared,id,x,y);for(let c=0;c<3;c++)result[c]+=sample[c]*weights[id]*patchStrength;
  }
  return result;
}
