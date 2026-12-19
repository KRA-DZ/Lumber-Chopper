import {biomeWeights,sampleMaterial} from '../../game/biome-terrain.js';

// Sample the padded world mask on a fixed grid, including neighbours in the next chunk.
export function tileLayer(mask,stride,pad,size,ox,oy,edges,materials){
  function cell(x,y){
    const i=4*((pad+y+8)*stride+pad+x+8);
    if(mask[i+3]<128){
      // A narrow footpath may pass between two tile centres.
      for(const delta of [-5,5,-5*stride,5*stride]){
        const j=i+4*delta;
        if(mask[j+3]>=128 && mask[j]>mask[j+1] && mask[j]>mask[j+2])return 'dirt';
      }
      return 'land';
    }
    if(mask[i+2]>mask[i+1])return mask[i+1]>80?'ford':'water';
    return mask[i+1]>mask[i]?'shore':'dirt';
  }
  const tiles=[];
  for(let y=0;y<size;y+=16)for(let x=0;x<size;x+=16){
    const kind=cell(x,y),weights=biomeWeights((ox+x+8)*2,(oy+y+8)*2);
    const land=Object.keys(weights).reduce((a,b)=>weights[a]>=weights[b]?a:b);
    const neighbors=[cell(x,y-16),cell(x+16,y),cell(x,y+16),cell(x-16,y)];
    const coast=kind!=='water'&&kind!=='ford'&&neighbors.includes('water');
    const sides=neighbors.map(v=>coast?v==='water':kind==='dirt'&&v==='land');
    tiles.push({land,kind,coast,sides});
  }
  return (x,y)=>{
    const {land,kind,coast,sides}=tiles[(y>>4)*(size>>4)+(x>>4)];
    const u=x&15,v=y&15;
    let depth=16,along=0;
    if(sides[0]){depth=v;along=u;}
    if(sides[1]&&15-u<depth){depth=15-u;along=v;}
    if(sides[2]&&15-v<depth){depth=15-v;along=15-u;}
    if(sides[3]&&u<depth){depth=u;along=15-v;}
    if(depth<16){
      const offset=4*((depth+(coast?16:0))*16+along);
      if(edges[offset+3]<128)return sampleMaterial(materials,land,x+ox,y+oy);
      if(coast&&edges[offset+1]>edges[offset]&&edges[offset+2]<20)
        return sampleMaterial(materials,kind==='shore'?'shore':land,x+ox,y+oy);
      if(!coast||depth<12)return [edges[offset],edges[offset+1],edges[offset+2]];
    }
    const surface=kind==='land'?land:kind==='ford'?'shore':kind;
    return sampleMaterial(materials,surface,x+ox,y+oy);
  };
}
