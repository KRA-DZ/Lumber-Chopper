import {SAWMILL_REFUGE} from '../game/sawmill.js';
import { MILL, MILL_SITES, MILL_STAGES } from "../game/sawmill-production-config.js";
import { LAYERS } from "./layers.js";

// Existing PNGs only: fixed stage props and six symbolic vehicle bundles, no per-frame textures.
export class SawmillProductionView{
  constructor(scene){this.scene=scene;this.parts=[];
    this.refuge=scene.addImage('survival.startLantern',SAWMILL_REFUGE.x,SAWMILL_REFUGE.y).setScale(3);
    this.refugeLabel=scene.text('Привал лесопилки · постоянный свет',SAWMILL_REFUGE.x,SAWMILL_REFUGE.y+36,12,'#ffe2a4',LAYERS.hints);
    for(const site of MILL_SITES){const image=scene.addImage("camp.gateSign",site.x,site.y,site.y-10).setScale(1).setInteractive().setData("site",site.id),
      label=scene.text("",site.x,site.y+30,11,"#ead4a2",LAYERS.hints);this.parts.push({site,image,label});}
    // Keep the doorway and operator clear of the machine's front edge.
    const x=MILL.operator.x+92, y=MILL.operator.y-38;
    this.machine=scene.add.image(x,y,"mill.stages",0).setOrigin(.5,1).setScale(1.75).setDepth(y);
    this.blade=scene.add.image(x+34,y-76,"mill.blade").setScale(3).setDepth(y+1);
    this.smoke=scene.add.image(x+70,y-247,"mill.smoke",0).setOrigin(.5,1).setScale(2).setDepth(y+1);
    this.cart=scene.addImage("cart",0,0).setInteractive().setData("site","freight-cart");
    this.cartLabel=scene.text("",0,0,11,"#ead4a2",LAYERS.hints);
    this.bundles=Array.from({length:6},()=>scene.addImage("log",0,0));this.bar=scene.add.graphics().setDepth(LAYERS.hints);
  }
  render(){const s=this.scene,c=s.core,d=c.state.sawmill;
    const refugeVisible=this.scene.core.regions.isOpen(SAWMILL_REFUGE)&&this.scene.nearView(SAWMILL_REFUGE,this.scene.camera.worldView,360);
    this.refuge.setVisible(refugeVisible);
    this.scene.worldHints.offer(this.refugeLabel,SAWMILL_REFUGE,{eligible:refugeVisible,range:340,priority:80});
    for(const p of this.parts){const visible=c.regions.isOpen(p.site)&&s.nearView(p.site,s.camera.worldView,240);
      p.image.setVisible(visible);p.label.setText(p.site.id==="camp-freight"?`Грузовая площадка\nДоски в руках: ${c.state.boardCargo}`:
        p.site.id==="sawmill-restoration"?`Восстановление ${d.stage}/3\n${MILL_STAGES[d.stage]?.name||"Готово"}`:
        `${p.site.name}\nБрёвна ${d.input.length}/48 · доски ${d.output}/24${d.job?` · ${Math.ceil(d.job.remaining)} с`:""}`);
      s.worldHints.offer(p.label,p.site,{eligible:visible,range:230,priority:65});}
    const atMachine=c.regions.unlocked.has(SAWMILL_REFUGE.regionId)&&s.nearView(this.machine,s.camera.worldView,360);
    const working=atMachine && !!d.job && !c.sawmill.status();
    this.machine.setVisible(atMachine);
    if(this.machine.frame.name!==d.stage) this.machine.setFrame(d.stage);
    this.blade.setVisible(atMachine && d.stage===MILL_STAGES.length);
    this.smoke.setVisible(working);
    // Use production time so pauses and saved half-finished jobs keep their pose.
    if(d.job){
      const progress=MILL.seconds-d.job.remaining;
      this.blade.setAngle(progress*450);
      if(working)this.smoke.setFrame(Math.floor(progress*6)%4);
    }
    const covered=[c.player,c.actors?.[1]?.player].some(p=>p&&Math.abs(p.x-this.machine.x)<145&&p.y<this.machine.y&&p.y>this.machine.y-250);
    this.machine.setAlpha(covered ? .3 : 1);
    this.blade.setAlpha(this.machine.alpha);
    this.bar.clear();if(atMachine&&d.job)this.bar.fillStyle(0x293d31).fillRect(MILL.operator.x-40,MILL.operator.y+34,80,7).fillStyle(d.nightWork?0xd0a069:0xb8cf8d).fillRect(MILL.operator.x-39,MILL.operator.y+35,78*(1-d.job.remaining/MILL.seconds),5);
    const cart=d.cart,visible=cart.built&&s.nearView(cart,s.camera.worldView,200),y=cart.y+(cart.owner===null?0:36);
    this.cart.setVisible(visible).setPosition(cart.x,y).setDepth(cart.y-5);
    this.cartLabel.setPosition(cart.x,y+36).setText(`Тележка · ${cart.logs.length} бр. · ${cart.boards} досок\n${cart.owner===null?"Свободна":`Игрок ${cart.owner+1}`}`);
    s.worldHints.offer(this.cartLabel,cart,{eligible:visible,range:200,priority:60});
    this.bundles.forEach((image,i)=>{const board=i>=Math.ceil(cart.logs.length/4);s.assets.setFrame(image,board?"sawmill.woodRack":"log");
      image.setVisible(visible&&i<Math.ceil((cart.logs.length+cart.boards)/4)).setDisplaySize(32,13).setPosition(cart.x-18+(i%2)*28,y-18-Math.floor(i/2)*12).setDepth(cart.y-.1+i*.001);});
  }
  destroy(){this.refuge.destroy();this.refugeLabel.destroy();for(const p of this.parts){p.image.destroy();p.label.destroy();}for(const image of [this.machine,this.blade,this.smoke,...this.bundles,this.cart])image.destroy();this.cartLabel.destroy();this.bar.destroy();}
}
