import {regionAt} from "../game/regions.js";

// Two inks per stamp, drawn directly on the existing HUD graphics layer.
const stamps={
  forest:[0x214633,0x679447,"...a...","..aba..",".abbba.","..aba..",".abbba.","aaaaaaa","...a..."],
  camp:[0x953713,0xffcb45,"...a...","..aa.a.",".aaba.a","aabbbaa","aabbbaa",".aaaaa.","aa...aa"],
  shore:[0x175878,0x50c4ce,".......",".aa..aa","abbaaab","...aa..",".bb..bb","baabbaa","......."],
  ruins:[0x423930,0x928879,".......","..aaa..",".abbba.",".abbaaa","abbaaba","aaaaaaa","......."],
  sawmill:[0x533926,0xe5ae56,"...a...",".aaaaa.",".abbba.","aababaa",".abbba.",".aaaaa.","...a..."],
  lock:[0x342921,0xbfa478,"..aaa..",".a...a.",".a...a.",".aaaaa.",".aabaa.",".aabaa.",".aaaaa."],
  swamp:[0x214a40,0x507d60,".......","a..a..a","ab.a.ba",".ababa.","..aaa..",".......",".aaaaa."],
  field:[0x80521e,0xffce52,"...a...",".a.b.a.","..aba..","aaabaaa","..aba..","...a...","...a..."],
  web:[0x4d3852,0xa17998,"a..a..a",".abba..","abaaaba","abbbbba","abaaaba","..abba.","a..a..a"],
};
const badges=[
  ["1110010","1010110","1110010","1000010","1000111"].join(""),
  ["1110111","1010001","1110111","1000100","1000111"].join(""),
];
export function drawCompass(g,c,left,top,size){
  const cell=size/5, unit=Math.floor(cell/9), monster=c.survival?.monster;
  const danger=monster&&!monster.crossing&&regionAt(monster.x,monster.y);
  const actors=c.coop?c.actors:[c];
  const players=actors.map(a=>regionAt(a.player.x,a.player.y));
  const rect=(color,x,y,w,h,alpha=1)=>g.fillStyle(color,alpha).fillRect(Math.round(x),Math.round(y),w,h);
  for(const [margin,color] of [[7,0x291e17],[5,0x875635],[3,0xe6bc73],[1,0x55391f]])
    rect(color,left-margin,top-margin,size+margin*2,size+margin*2);
  for(const x of [left-5,left+size+2])for(const y of [top-5,top+size+2])rect(0xffdf8f,x,y,3,3);
  const n=left+size/2;
  g.fillStyle(0x482917).fillTriangle(n-7,top+2,n,top-12,n+7,top+2);
  g.fillStyle(0xffdb84).fillTriangle(n-4,top,n,top-9,n+4,top);
  const next=new Set(c.regions.frontiers().map(f=>f.region.id));
  for(const r of c.regions.all){
    const x=Math.round(left+(r.gx+2)*cell),y=Math.round(top+(r.gy+2)*cell),w=Math.round(cell)-1;
    const open=c.regions.unlocked.has(r.id), occupied=players.includes(r);
    rect(open?(occupied?0xffe6a2:0xd9ba82):next.has(r.id)?0x897456:0x594a3e,x,y,w,w);
    const symbol=r.activity==="arch"?"ruins":stamps[r.activity]?r.activity:r.biome;
    const [ink,light,...rows]=stamps[open?symbol:"lock"];
    const dx=x+(w-unit*7)/2,dy=y+(w-unit*7)/2-(occupied?2:0);
    rows.forEach((row,j)=>{for(let i=0;i<row.length;i++)
      if(row[i]!==".")rect(row[i]==="a"?ink:light,dx+i*unit,dy+j*unit,unit,unit);});
    players.forEach((p,i)=>{
      if(p!==r)return;
      const player=actors[i].player;
      const px=x+Math.round((player.x-r.x)/r.width*(w-4)),py=y+Math.round((player.y-r.y)/r.height*(w-4));
      rect(0x25190f,px,py,5,5);
      rect(i?0x76eeff:0xffd26b,px+1,py+1,3,3);
      const bx=x+(i?w-9:0),by=y+w-7;
      rect(0x241d19,bx,by,9,7);
      for(let k=0;k<35;k++)if(badges[i][k]==="1")
        rect(i?0x76eeff:0xffd26b,bx+1+k%7,by+1+Math.floor(k/7),1,1);
    });
    if(r===danger){
      g.lineStyle(2,0xf5371c,.65+.35*Math.sin(c.elapsed*6)).strokeRect(x,y,w,w);
      rect(0xb32214,x+w-6,y,6,10);
      rect(0xfff0cf,x+w-4,y+1,2,5);
      rect(0xfff0cf,x+w-4,y+7,2,2);
    }
  }
}
