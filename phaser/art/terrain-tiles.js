import {pixelHash} from '../../pixel-art.js';
import {biomeWeights,sampleMaterial} from '../../game/biome-terrain.js';

// Follow the padded path and water masks at native resolution. Rotating the
// transition strip along the nearest bank keeps curves continuous across chunks.
export function tileLayer(mask,stride,pad,size,ox,oy,edges,materials){
  const LAND=0,DIRT=1,SHORE=2,WATER=3,FORD=4;
  const cells=new Uint8Array(stride*stride);
  for(let i=0;i<cells.length;i++){
    const j=i*4;
    if(mask[j+3]<128)continue;
    cells[i]=mask[j+2]>mask[j+1]?(mask[j+1]>80?FORD:WATER):
      mask[j+1]>mask[j]?SHORE:DIRT;
  }
  const tiles=[];
  for(let y=0;y<size;y+=16)for(let x=0;x<size;x+=16){
    const weights=biomeWeights((ox+x+8)*2,(oy+y+8)*2);
    const land=Object.keys(weights).reduce((a,b)=>weights[a]>=weights[b]?a:b);
    tiles.push({land,seed:pixelHash((ox+x)>>4,(oy+y)>>4)});
  }
  return (x,y)=>{
    const {land,seed}=tiles[(y>>4)*(size>>4)+(x>>4)];
    const u=x&15,v=y&15,i=(y+pad)*stride+x+pad,kind=cells[i];
    if(kind===WATER||kind===FORD)return sampleMaterial(materials,kind===WATER?'water':'shore',x+ox,y+oy);
    const coast=kind!==DIRT,target=coast?WATER:LAND;
    let depth=16,along=0;
    const reach=kind===LAND?1:kind===DIRT?7:12;
    for(let d=1;d<=reach;d++){
      if(cells[i-stride*d]===target)along=u;
      else if(cells[i+d]===target)along=v;
      else if(cells[i+stride*d]===target)along=15-u;
      else if(cells[i-d]===target)along=15-v;
      else continue;
      depth=d-1;
      break;
    }
    if(depth<16){
      const offset=4*((depth+(coast?16:0))*16+along);
      if(edges[offset+3]<128)return sampleMaterial(materials,land,x+ox,y+oy);
      if(coast&&edges[offset+1]>edges[offset]&&edges[offset+2]<20)
        return sampleMaterial(materials,kind===SHORE?'shore':land,x+ox,y+oy);
      if(!coast||depth<12)return [edges[offset],edges[offset+1],edges[offset+2]];
    }
    // Choose whole tiles in world space so the pattern survives chunk eviction.
    if(kind===DIRT && edges.length>=8*16*16*4){
      const tx=seed&1?15-u:u,ty=seed&2?15-v:v;
      const pixel=4*(ty*16+tx), row=16*16*4;
      const detail=(seed>>>8)%24;
      if(detail<4){
        const i=pixel+row*(detail<2?5:detail===2?6:7);
        if(edges[i+3]>=128)return [edges[i],edges[i+1],edges[i+2]];
      }
      const i=pixel+row*(2+(seed>>>2)%3);
      if(edges[i+3]===255)return [edges[i],edges[i+1],edges[i+2]];
    }
    const surface=kind===LAND?land:kind===SHORE?'shore':'dirt';
    return sampleMaterial(materials,surface,x+ox,y+oy);
  };
}
