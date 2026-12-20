import { BIOMES } from "../game/biomes.js";
import { RAIDER_ROLES } from "../game/raiders.js";
import { CENTER } from "../game/config.js";
import { WATCHER_LABELS } from "../game/watcher.js";
import { LAYERS } from "./layers.js";
import { MINIONS, MINION_ROLES } from "../game/minions.js";
export class EnemyView {
  constructor(scene) {
    this.scene = scene;
    this.objects = new Map();
    this.impacts = [];
    this.fade = null;
    this.starterLight = scene.addImage(
      "survival.startLantern",
      CENTER.x,
      CENTER.y,
    ).setVisible(false);
    this.signals = scene.add.graphics().setDepth(LAYERS.hints);
  }
  strike(area) {
    if (this.impacts.length >= 2) this.impacts.shift();
    this.impacts.push({ ...area, time: this.scene.core.elapsed });
  }
  render() {
    const s = this.scene,
      c = s.core,
      d = c.survival,
      g = this.signals.clear();
    if (!d) return;
    this.starterLight.setVisible(false);
    const actors = [
        ...d.raiders,
        ...(d.residents || []),
        ...(d.monster && !d.monster.crossing ? [d.monster] : []),
      ],
      ids = new Set(actors.map((e) => e.id));
    for (const [id, o] of this.objects)
      if (!ids.has(id)) {
        o.label.destroy();
        if (id === "watcher") {
          if (this.fade) {
            s.tweens.killTweensOf(this.fade);
            this.fade.destroy();
          }
          this.fade = o.image;
          const ghost = o.image;
          s.tweens.add({
            targets: ghost,
            alpha: 0,
            duration: 600,
            onComplete: () => {
              ghost.destroy();
              if (this.fade === ghost) this.fade = null;
            },
          });
        } else if(o.actor?.hp<=0 && o.image.visible && o.mob){
          const prefix=o.mob+'.Death.';
          const frames=s.textures.get('crawler').getFrameNames().filter(key=>key.startsWith(prefix));
          const body=o.image.disableInteractive().setFrame(prefix+'0');
          body.setOrigin(.5,body.height===48?1:.75);
          s.tweens.addCounter({from:0,to:frames.length,duration:frames.length*85,
            onUpdate:t=>body.setFrame(prefix+Math.min(frames.length-1,Math.floor(t.getValue()))),
            onComplete:()=>body.destroy()});
        } else o.image.destroy();
        this.objects.delete(id);
      }
    if (c.cycle.isNight) {
      const bright = d.monster?.phase === "repelled" && d.monster.phaseTime < 2;
      g.lineStyle(
        bright ? 3 : 2,
        bright ? 0xb5d6a3 : 0xe6bb70,
        bright ? 0.7 : 0.35,
      ).strokeCircle(CENTER.x, CENTER.y, d.safeRadius());
    }
    for (const e of actors) {
      let o = this.objects.get(e.id);
      if (!o) {
        o = {
          image: s
            .addImage(
              e.kind === "resident"
                ? `enemy.${e.family}.idle`
                : `survival.${e.kind}0`,
              e.x,
              e.y,
            )
            .setInteractive({ pixelPerfect: true })
            .setData("enemy", e.id),
          label: s.text("", e.x, e.y - 210, 11, "#e9c598", LAYERS.hints),
        };
        this.objects.set(e.id, o);
      }
      const frame = e.moving ? Math.floor(c.elapsed * 5) % 2 : 0;
      const role = RAIDER_ROLES[e.role] || RAIDER_ROLES.attacker;
      const small = e.tier === "minion";
      const spriteRole=role.spriteRole||e.role;
      const key=["notice","windup","strike","repelled"].includes(e.phase)
        ? "survival.watcher."+e.phase
        : e.phase==="search"&&Math.floor(c.elapsed)%2 ? "survival.watcher.search"
        : "survival.watcher"+frame;
      if(e.invulnerable){
        s.assets.setFrame(o.image,key).setScale(4);
      }else{
        const type=e.kind==="raider"
          ? ({breaker:"Orc - Warrior",thief:"Orc - Rogue",thrower:"Orc - Shaman"}[spriteRole]||"Orc")
          : ({doll:"Skeleton - Base",cosmic:"Skeleton - Mage",wood:"Orc",drowned:"Skeleton - Warrior",
              spider:"Skeleton - Rogue",masked:"Orc - Rogue"}[e.family]||"Skeleton - Base");
        o.actor=e; o.mob=type;
        const running=e.moving||e.windup>0;
        const pose=running?"Run":"Idle",index=Math.floor(c.elapsed*(running?10:6))%(running?6:4);
        o.image.setTexture("crawler",type+"."+pose+"."+index)
          .setOrigin(.5,running?.75:1).setScale(e.tier==="boss"?4:small?2:3)
          .setFlipX(e.x>c.player.x);
      }
      const visible = s.nearView(
        e,
        s.camera.worldView,
        Math.max(250, o.image.displayHeight + 24),
      );
      if (e.flash > 0) o.image.setTintFill(0xffedc0);
      else if(e.kind==="raider"&&e.role==="thrower")o.image.setTint(0xc5c595);
      else o.image.clearTint();
      const selected = (c.actors || [c]).some(a => a.selectedEnemyId === e.id);
      if (selected && visible) {
        g.lineStyle(3, 0xffe5a2, 0.95).strokeEllipse(e.x, e.y, 48, 24);
      }
      o.image
        .setPosition(Math.round(e.x / 2) * 2, Math.round(e.y / 2) * 2)
        .setDepth(e.y)
        .setAlpha(
          e.warning > 0
            ? 0.3 + (1 - e.warning / (e.kind === "resident" ? 3 : 12)) * 0.4
            : 1,
        )
        .setVisible(visible);
      o.label
        .setPosition(
          e.x,
          e.y -
            (e.invulnerable
              ? Math.max(208,o.image.displayHeight*o.image.originY+20)
              : o.image.displayHeight*o.image.originY+45),
        )
        .setText(
          e.invulnerable
            ? `СМОТРИТЕЛЬ · НЕУЯЗВИМ\n${WATCHER_LABELS[e.phase] || "РЯДОМ"}${e.phase === "windup" ? ` · ${Math.max(0, (e.attack?.duration || 1.2) - e.windup).toFixed(1)} с` : ""}`
            : `${selected ? "▾ " : ""}${e.kind === "resident" ? `${small ? (e.campGuard?(e.role==="ranged"?"Страж-метатель":"Страж лагеря"):MINION_ROLES[e.role]?.name || "Малый") : "Босс"} · ${BIOMES[e.biome].creature}` : e.fast ? "Бегун" : role.name}${e.warning > 0 && e.kind === "resident" ? " · появляется" : ""}${
                e.fleeing
                  ? `
Убегает · ${e.stolen} монет`
                  : ""
              }`,
        )
        .setVisible(visible);
      s.worldHints.offer(o.label, e, {
        eligible: visible,
        range: selected || e.invulnerable ? Infinity : 220,
        priority: e.invulnerable ? 110 : selected ? 100 : e.windup > 0 ? 80 : 40,
      });
      const color = e.invulnerable
        ? "#e9c598"
        : selected
          ? "#ffe5a2"
          : `#${role.color.toString(16).padStart(6, "0")}`;
      // Text.setColor redraws its canvas/GPU texture even when the color is unchanged.
      if (o.label.style.color !== color) o.label.setColor(color);
      /* ground telegraphs below */
      if (e.invulnerable && e.phase === "windup" && e.attack) {
        const a = e.attack,
          t = Math.min(1, e.windup / (e.attack.duration || 1.2));
        g.fillStyle(0xb44834, 0.2)
          .fillCircle(a.x, a.y, a.radius)
          .lineStyle(3, 0xf0a087, 0.95)
          .strokeCircle(a.x, a.y, a.radius);
        g.lineStyle(4, 0xffd8a8)
          .beginPath()
          .arc(
            a.x,
            a.y,
            a.radius - 7,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * t,
          )
          .strokePath();
      } else if (e.attack) {
        const radius = e.role==="thrower"?e.attack.radius:small
          ? e.attack.kind === "throw"
            ? MINIONS.blastRadius
            : MINIONS.range
          : 54;
        g.fillStyle(0xb44834, 0.15).fillCircle(e.attack.x, e.attack.y, radius);
        g.lineStyle(2, 0xf0a087, 0.9).strokeCircle(
          e.attack.x,
          e.attack.y,
          radius,
        );
      } else if (!e.invulnerable && e.windup > 0)
        g.lineStyle(3, 0xd56f62, 0.9).strokeCircle(
          e.x,
          e.y,
          20 + e.windup * 18,
        );
    }
    for (const shot of d.projectiles || []) {
      const t = Math.min(1, shot.age / shot.duration);
      if (!s.nearView(shot, s.camera.worldView, 160)) continue;
      g.lineStyle(2, 0xe8ab79, 0.75).strokeCircle(shot.x, shot.y, shot.radius);
      const x = shot.fromX + (shot.x - shot.fromX) * t;
      const y =
        shot.fromY + (shot.y - shot.fromY) * t - Math.sin(t * Math.PI) * 60;
      g.fillStyle(0xf0bd75, 1)
        .fillCircle(x, y, 5)
        .lineStyle(1, 0x563f36, 1)
        .strokeCircle(x, y, 5);
    }
    this.impacts = this.impacts.filter((e) => c.elapsed - e.time < 0.4);
    for (const e of this.impacts)
      g.lineStyle(3, 0xf3b697, 1 - (c.elapsed - e.time) / 0.4).strokeCircle(
        e.x,
        e.y,
        e.radius + (c.elapsed - e.time) * 24,
      );
    if (!c.coop) s.player.setAlpha(
      d.hitCooldown > 0 && Math.floor(c.elapsed * 12) % 2 === 0 ? 0.45 : 1,
    );
  }
}
