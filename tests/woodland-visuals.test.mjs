import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../game/simulation.js';
import {placeHintBox} from '../phaser/interaction-hints.js';
import {stackOffset} from '../game/stack-layout.js';

test('cliff faces stop players and hostile bodies and leave an A* detour',()=>{
  const {world,regions,nav}=createSimulation({regional:true,survival:true});
  const north=regions.all.find(r=>r.id==='0:-1');
  regions.unlocked.add(north.id);
  world.generate(north);
  nav.rebuildObstacles();
  assert.ok(world.cliffs.length);
  for(const {x,y,width,height} of world.cliffs){
    for(const dx of [-width/2+2,0,width/2-2])
      for(const dy of [2,height/2,height-2])
        assert.equal(nav.isWalkable(x+dx,y-dy,1),false);
  }
  const {x,y,height,width}=world.cliffs[0];
  const start={x,y:y+30},goal={x,y:y-height-36};
  for(const kind of ['player','raider','resident','watcher']){
    const actor={...start,kind};
    assert.equal(nav.canTraverse(actor,goal),false);
    nav.moveBody(actor,0,-200);
    assert.ok(actor.y>=y+9);
  }
  const path=nav.findPath(start,goal);
  assert.ok(path.some(p=>Math.abs(p.x-x)>width/2));
  assert.deepEqual(path.at(-1),goal);
  const fortress=world.locations.find(l=>l.regionId===north.id);
  for(const wall of fortress.walls.filter(w=>!w.passage))
    assert.equal(nav.isWalkable((wall.a.x+wall.b.x)/2,(wall.a.y+wall.b.y)/2),false);
});

test('a second hint cannot overlap the first even when no free space remains',()=>{
  const view={x:0,y:0,width:300,height:95},point={x:150,y:50};
  const first=placeHintBox(point,268,75,view);
  assert.equal(placeHintBox(point,268,75,view,[first],[first]),undefined);
});

test('cargo stays below the health bar even with every slot occupied',()=>{
  for(let i=0;i<120;i++)assert.ok(stackOffset(i,120).y-16>-94);
});
