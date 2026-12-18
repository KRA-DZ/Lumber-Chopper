import { INDUSTRY_PROJECTS, RECIPES, industryLevel, materialCostText } from "../game/camp-industry-config.js";
import { campDamageState } from "./camp-assets.js";
import { hasCampBuilding } from "../game/camp-projects.js";
import { LAYERS } from "./layers.js";
import { ORDER_ITEM_NAMES } from "../game/buyer-orders.js";
import { countdown } from "../game/first-days.js";

// Reuse the approved PNG atlas. Fixed projects and eight short arrow effects at most.
export class CampIndustryView {
  constructor(scene){
    this.scene=scene;this.objects=new Map();this.shots=new Set();
    this.progress=scene.add.graphics().setDepth(LAYERS.hints);
    this.orderLabel=scene.text("",1420,1590,11,"#f3d7a0",LAYERS.hints);
    for(const project of INDUSTRY_PROJECTS){
      const {x,y}=project.site,images=[];
      const add=(frame,dx=0,dy=0,scale=2)=>{const image=scene.addImage(frame,x+dx,y+dy,y+dy).setScale(scale).setInteractive({pixelPerfect:true}).setData("industrySite",project.id);images.push(image);return image;};
      if(project.kind==="workbench"){add("camp.crate",-18);add("world.supplies",20,-10,1.5);}
      else if(project.kind==="kiln"){add("camp.kiln",0,0,2.3);add("world.log",35,8,1.5);}
      else if(project.kind==="tower") add("camp.tower.0.ready",0,0,1.5);
      else add("survival.startLantern",0,0,2);
      this.objects.set(project.id,{project,images});
    }
  }
  render(){
    const s=this.scene,c=s.core,bank=c.state.campIndustry,job=bank.queue[0],bars=this.progress.clear();
    for(const e of this.objects.values()){
      const p=e.project,built=hasCampBuilding(c.state,p.id),preview=c.state.buildProject===p.id,
        visible=(built||preview)&&s.nearView(p.site,s.camera.worldView,250);
      if (visible && p.kind==="tower") {
        const tower=c.defenses?.get(p.id);
        const state=tower ? campDamageState(tower.hp,tower.maxHP) : "ready";
        const key=`camp.tower.${industryLevel(c.state,"towers")}.${state}`;
        if(e.images[0].frame.name!==key) s.assets.setFrame(e.images[0],key);
      }
      for(const image of e.images)image.setVisible(visible).setAlpha(built ? 1 : .35);
      if(job&&RECIPES.find(r=>r.id===job.recipe).station===p.id){
        bars.fillStyle(0x263c30,.9).fillRect(p.site.x-40,p.site.y+22,80,6).fillStyle(0xe0c07d).fillRect(p.site.x-39,p.site.y+23,78*(1-job.remaining/job.total),4);
      }
    }
    const order=c.orders.current;
    this.orderLabel.setText(order?`Заказ: ${order.name}\n${ORDER_ITEM_NAMES[order.resource]||order.resource==="logs"?c.orders.progress(order)+"/"+order.amount:materialCostText({[order.resource]:order.amount})} · до ночи ${countdown(c.orders.secondsLeft)}`:"Заказы обоза · E/Enter у продажи");
    s.worldHints.offer(this.orderLabel,c.sale,{range:190,priority:65});
  }
  shot(event){
    if(this.shots.size>=8)return;
    const s=this.scene,image=s.addImage("chip",event.from.x,event.from.y,LAYERS.particles).setScale(2);this.shots.add(image);
    s.tweens.add({targets:image,x:event.to.x,y:event.to.y,duration:220,onComplete:()=>{this.shots.delete(image);image.destroy();}});
  }
  destroy(){for(const e of this.objects.values())for(const image of e.images)image.destroy();for(const image of this.shots){this.scene.tweens.killTweensOf(image);image.destroy();}this.shots.clear();this.progress.destroy();this.orderLabel.destroy();}
}
