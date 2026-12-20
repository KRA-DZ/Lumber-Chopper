import {HERO_SCALE} from './people-assets.js';
import { heroDirection } from "./art/hero-motion.js";
import {dressHero} from './crawler-assets.js';
import {carriedAmount} from '../game/material-cargo.js';

const snap = (v) => Math.round(v / 2) * 2;
// Only presentation. No animation callback awards wood, damage, or coins.
export class HeroView {
  constructor(scene, second = false) {
    this.scene = scene;
    this.prefix = second ? "coop2." : "";
    this.skin=dressHero(scene,this.prefix);
    this.player = scene.add
      .sprite(1600, 1720, "forest", this.prefix + "characters.player.down.0")
      .setOrigin(0.5, 44 / 46)
      .setScale(HERO_SCALE);
    this.axe = scene.add
      .sprite(1620, 1704, "forest", "axes.0.0")
      .setOrigin(0.5, 19 / 24)
      .setScale(HERO_SCALE);
    this.bob = 0;
    this.pose = "idle";
  }
  hit() {
    const p = this.scene.core.player,
      dir = heroDirection(p.direction);
    this.strikeDir = dir;
    this.strikeFlip = p.direction === "left";
  }
  render() {
    const {player:p,state:s,elapsed:t,exploration}=this.scene.core;
    const strike=p.swing>0, carry=carriedAmount(s)>0, running=p.speed>210;
    const action=exploration?.fishing?'Fishing':strike?'Slice':
      (carry?'Carry_':'')+(p.moving?(running?'Run':'Walk'):'Idle');
    const dir=strike?(this.strikeDir||heroDirection(p.direction)):heroDirection(p.direction);
    const phase=strike&&action==='Slice'?Math.max(0,Math.min(7,Math.floor((.32-p.swing)*25))):
      Math.floor(t*(p.moving?10:6))%(action==='Fishing'?8:p.moving?6:4);
    this.pose=strike?'strike':carry?'carry':p.moving?'walk':'idle';
    this.bakedTool=true;
    const tier=Math.min(5,s.axeLevel||0);
    if(action==='Slice'&&tier){
      this.player.setTexture('forest',this.prefix+'hero.strike.'+tier+'.'+dir+'.'+Math.floor(phase*6/8)).setOrigin(.5,60/64);
    }else this.player.setTexture(this.skin,action+'.'+dir+'.'+phase).setOrigin(.5,.75);
    this.player.setScale(HERO_SCALE).setPosition(snap(p.x),snap(p.y))
      .setFlipX(strike?!!this.strikeFlip:p.direction==='left').setDepth(p.y);
    this.axe.setVisible(false);
  }
}
