import test from "node:test";
import assert from "node:assert/strict";
import {tileLayer} from "../phaser/art/terrain-tiles.js";

function solid(r,g,b){
  const pixels=new Uint8ClampedArray(64*64*4);
  for(let i=0;i<pixels.length;i+=4)pixels.set([r,g,b,255],i);
  return pixels;
}
const materials={forest:solid(22,98,33),dirt:solid(145,90,35),water:solid(40,140,200)};
const edges=solid(111,77,40).subarray(0,16*32*4);
for(let i=16*16*4;i<32*16*4;i+=4)edges.set([42,123,195,255],i);

function chunk(start,size,water=false,sheet=edges){
  const stride=size+32,mask=new Uint8ClampedArray(stride*stride*4);
  for(let y=0;y<stride;y++)for(let x=0;x<stride;x++){
    if(x+start-16>=128)mask.set(water?[0,0,255,255]:[255,0,0,255],(y*stride+x)*4);
  }
  return tileLayer(mask,stride,16,size,start,0,sheet,materials);
}

test("road and river edges use the corresponding tile rows without noise",()=>{
  const road=chunk(96,64),river=chunk(96,64,true);
  assert.deepEqual(road(31,8),[22,98,33]);
  assert.deepEqual(road(32,8),[111,77,40]);
  assert.deepEqual(road(48,8),[145,90,35]);
  assert.deepEqual(river(31,8),[42,123,195]);
  assert.deepEqual(river(32,8),[40,140,200]);
});
test("the same tile edge is identical when baked across separate chunks",()=>{
  for(const water of [true,false]){
    const both=chunk(96,64,water),left=chunk(96,32,water),right=chunk(128,32,water);
    for(let y=0;y<32;y++)for(let x=0;x<64;x++)
      assert.deepEqual(both(x,y),x<32?left(x,y):right(x-32,y));
  }
});

test("dirt variants and ground details are anchored to world tiles",()=>{
  const row=16*16*4,sheet=new Uint8ClampedArray(row*8);
  sheet.set(edges);
  for(let i=2*row;i<sheet.length;i+=4)sheet.set([Math.floor(i/row),i/4%16,0,255],i);
  const large=chunk(160,128,false,sheet),small=chunk(224,64,false,sheet);
  const variants=new Set();
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    assert.deepEqual(large(64+x,y),small(x,y));
    variants.add(small(x,y)[0]);
  }
  assert.ok(variants.size>1);
});
