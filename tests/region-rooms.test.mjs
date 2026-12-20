import test from "node:test";
import assert from "node:assert/strict";
import {createSimulation} from "../game/simulation.js";
import {createLocalCoop} from "../game/local-coop.js";
import {regionAt,exitDestination} from "../game/regions.js";
import {NIGHT_START} from "../game/cycle.js";

function open(c,r){
  c.regions.unlocked.add(r.id);
  c.world.generate(r);
}

test("all 40 room links admit a crossing in both directions only through the doorway",()=>{
  const c=createSimulation({regional:true});
  for(const r of c.regions.all) open(c,r);
  c.nav.rebuildObstacles();
  let links=0;
  for(const r of c.regions.all)for(const [dx,dy] of [[1,0],[0,1]]){
    const edge={x:r.cx+dx*r.width/2,y:r.cy+dy*r.height/2};
    const next=regionAt(edge.x,edge.y);
    if(!next)continue;
    links++;
    assert.equal(c.nav.isWalkable(edge.x+dy*320,edge.y+dx*320),false);
    for(const side of [-1,1]){
      const start={x:edge.x+dx*side*96,y:edge.y+dy*side*96};
      const dest=exitDestination(regionAt(start.x,start.y),start,c.regions);
      assert.equal(regionAt(dest.x,dest.y),side===1?r:next);
      assert.ok(c.nav.clearSegment(start,dest),r.id);
    }
  }
  assert.equal(links,40);
  assert.equal(c.world.plateaus.length,12);
  for(const {x,y} of c.world.plateaus){
    assert.ok(c.nav.clearSegment({x,y:y+30},{x,y:y-150}));
    assert.ok(!c.nav.isWalkable(x+96,y-40));
    assert.ok(!c.nav.isWalkable(x-176,y-170));
    assert.ok(!c.nav.isWalkable(x,y-288));
  }
});

for(const coop of [false,true])test("night pursuit waits at the entrance and retains the chased hero, coop="+coop,()=>{
  const g=(coop?createLocalCoop:createSimulation)({regional:true,survival:true});
  open(g,regionAt(3000,1600));
  g.refreshWorld();
  g.state.worldTime=NIGHT_START-.01;
  g.update(.02);
  g.update(12.1);
  const m=g.survival.monster,player=coop?g.actors[1].player:g.player;
  Object.assign(player,{x:2870,y:1600,path:[],autoTimer:1000});
  Object.assign(m,{x:2720,y:1600,phase:"chase",senseTimer:0,path:[]});
  g.update(.05);
  assert.equal(m.phase,"chase");
  player.x=2890;
  g.update(.05);
  player.x=3060;
  g.update(1.4);
  assert.ok(m.crossing);
  assert.ok(m.x<2880);
  g.update(.05);
  assert.ok(!m.crossing);
  assert.equal(m.phase,"chase");
  assert.ok(m.x>=2880&&m.x<2950);
  if(coop)assert.equal(m.targetPlayerId,1);
});
