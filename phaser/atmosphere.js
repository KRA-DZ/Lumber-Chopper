import {villagerFrame} from './people-assets.js';
import {playerLights} from "../game/light-shapes.js";
import {createLanternStamps} from "./lantern-stamps.js";
import { hasCampBuilding } from "../game/camp-projects.js";
import { LAYERS } from "./layers.js";
import { createWeather } from "../weather.js";
import { createEnvironment } from "../environment.js";
import { createMystery, MYSTERY_CLUES } from "../mystery.js";
import {
  nightOpacity,
  nightLights,
  inCampLight,
  nightFireflies,
} from "./night-lighting.js";
import { createWildlife } from "../game/wildlife.js";
import { DAY_SECONDS, CENTER } from "../game/config.js";
import { MORNING_END, EVENING_START, NIGHT_START } from "../game/cycle.js";
import { CAMP, pixelHash } from "../pixel-art.js";
import { fortressClueKey } from "./fortress-assets.js";
import { sawmillClueKey } from "./sawmill-assets.js";

const snap = (v) => Math.round(v / 2) * 2;
export class Atmosphere {
  constructor(scene) {
    this.scene = scene;
    this.core = scene.core;
    this.assets = scene.assets;
    this.quality = "full";
    this.merchantSite = this.core.world.merchant || CAMP.merchant;
    this.clueData = this.core.world.clues || MYSTERY_CLUES;
    this.environment = createEnvironment(this.assets.art);
    this.weather = createWeather({
      art: this.assets.art,
      sprites: this.assets.worldArt,
      ...this.core.world,
      springs: this.core.world.landmarks.filter((p) => p.type === "spring"),
      center: CENTER,
    });
    this.mystery = createMystery();
    this.wildlife = createWildlife(this.core);
    this.discovered = new Set();
    this.discovery = "";
    this.discoveryUntil = 0;
    this.ground = scene.add.graphics().setDepth(-3800);
    this.air = scene.add.graphics().setDepth(LAYERS.air);
    this.eyes = scene.add.graphics().setDepth(LAYERS.eyes);
    this.tint = scene.add.graphics().setScrollFactor(0).setDepth(LAYERS.tint);
    this.glow = scene.add.graphics().setDepth(LAYERS.glow);
    this.animals = this.wildlife.animals.map((a) => ({
      body: a,
      image: scene.addImage(`animals.${a.type}.0`, a.x, a.y),
      shadow: scene
        .addImage("shadow", a.x, a.y)
        .setScale(0.3, 0.35)
        .setAlpha(0.3),
    }));
    this.ripples = Array.from({ length: 8 }, (_, i) => {
      const pond = this.core.world.pond;
      const point =
        i === 7
          ? this.core.world.landmarks.find((p) => p.type === "spring") || pond
          : { x: pond.x - 110 + i * 34, y: pond.y - 48 + Math.sin(i * 2) * 55 };
      return {
        p: point,
        i,
        image: scene.addImage("ripples.0", point.x, point.y, -3900),
      };
    });
    this.siteLabels = (
      this.core.world.regional ? [] : this.core.world.landmarks
    ).map((p) => ({
      p,
      label: scene.text(p.name, p.x, p.y + 42, 11, "#e9e5be").setVisible(false),
    }));
    this.fog = [];
    for (const p of [
      this.core.world.pond,
      ...this.core.world.landmarks.filter((p) => p.type === "spring"),
    ])
      for (let i = 0; i < 3; i++)
        this.fog.push({
          p,
          i,
          image: scene
            .addImage("world.fog", p.x, p.y, LAYERS.particles)
            .setScale(6)
            .setVisible(false),
        });
    this.smoke = Array.from({ length: 5 }, () =>
      scene.addImage("world.smoke", 0, 0, LAYERS.smoke).setVisible(false),
    );
    this.clues = this.clueData.map((c) => ({
      c,
      image: scene
        .addImage(
          sawmillClueKey(this.assets, c) || fortressClueKey(this.assets, c),
          c.x,
          c.y,
        )
        .setInteractive()
        .setData("clue", c),
    }));
    this.prompts=(this.core.actors||[this.core]).map(()=>scene.text('',0,0,12,'#f1d994',LAYERS.hints).setVisible(false));
    this.prompt=this.prompts[0];
    // This is only a low-resolution light mask, not a Canvas rendering of the game.
    // Texture upload is capped at 10 Hz (6 Hz in light mode), with cached soft stamps.
    if (scene.textures.exists("night-mask"))
      scene.textures.remove("night-mask");
    this.mask = scene.textures.createCanvas("night-mask", 480, 352);
    this.mask.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.shade = scene.add
      .image(0, 0, "night-mask")
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(LAYERS.night)
      .setVisible(false);
    this.stamp = document.createElement("canvas");
    this.stamp.width = this.stamp.height = 128;
    const ctx = this.stamp.getContext("2d"),
      g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(0.7, "rgba(0,0,0,1)");
    g.addColorStop(0.84, "rgba(0,0,0,.6)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    this.playerStamp = document.createElement("canvas");
    this.playerStamp.width = this.playerStamp.height = 128;
    const playerCtx = this.playerStamp.getContext("2d"),
      playerGradient = playerCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
    playerGradient.addColorStop(0, "rgba(0,0,0,1)");
    playerGradient.addColorStop(0.18, "rgba(0,0,0,.98)");
    playerGradient.addColorStop(0.4, "rgba(0,0,0,.82)");
    playerGradient.addColorStop(0.62, "rgba(0,0,0,.48)");
    playerGradient.addColorStop(0.8, "rgba(0,0,0,.17)");
    playerGradient.addColorStop(0.92, "rgba(0,0,0,.035)");
    playerGradient.addColorStop(1, "rgba(0,0,0,0)");
    playerCtx.fillStyle = playerGradient;
    playerCtx.fillRect(0, 0, 128, 128);
    this.beamStamps=createLanternStamps();
    this.reveal = {
      from: this.core.forestRadius(),
      to: this.core.forestRadius(),
      age: 18,
    };
    this.rings = scene.add.graphics().setDepth(LAYERS.border);
  }
  setQuality(value) {
    this.quality = value;
    this.weather.setQuality(value);
    this.environment.setQuality(value);
    this.maskKey = "";
  }
  lights() {
    return nightLights(
      this.core.state,
      this.core.player,
      this.core.survival?.safeRadius() ?? 210,
      [...this.core.outposts.lights(),...this.core.preparation.lights(), ...(this.core.actors || []).filter((a, i) => i !== this.core.activeActor)
        .flatMap(a => playerLights(a.state,a.player))],
    );
  }
  lanterns() {
    return [{ x: CAMP.stall.x + 80, y: CAMP.stall.y - 80, r: 115 }];
  }
  accessible(p) {
    return this.core.accessible(p);
  }
  nearestClue(actor=this.core) {
    const player = actor.player,
      candidates = this.clueData.filter(
        (c) =>
          this.accessible(c) &&
          Math.hypot(c.x - player.x, c.y - player.y) < 130 &&
          actor.nav.hasLineOfSight(player, c),
      );
    for (const list of this.scene.regionView?.objects.values() || [])
      for (const image of list) {
        const clue = image.getData("clue");
        if (clue && Math.hypot(clue.x - player.x, clue.y - player.y) < 130)
          candidates.push(clue);
      }
    const site = actor.exploration?.nearest();
    if (site) candidates.push(site);
    return candidates.sort(
      (a, b) =>
        Math.hypot(a.x - player.x, a.y - player.y) -
        Math.hypot(b.x - player.x, b.y - player.y),
    )[0];
  }
  update(dt) {
    if (this.core.paused) return;
    const c = this.core,
      v = this.scene.camera.worldView;
    this.weather.update(
      dt,
      c.state,
      DAY_SECONDS,
      c.dayNumber,
      c.trees,
      c.player,
    );
    this.environment.update(dt, c.elapsed, c.trees, c.player);
    this.wildlife.update(dt);
    this.mystery.update(dt, {
      darkness: nightOpacity(c.state),
      player: c.player,
      view: v,
      lights: this.lights(),
      center: CENTER,
      radius: c.regions ? 10000 : c.forestRadius(),
      accessible: (p) => this.accessible(p),
    });
    this.reveal.age += dt;
    for (const p of c.world.landmarks)
      if (
        this.accessible(p) &&
        !this.discovered.has(p.id) &&
        Math.hypot(p.x - c.player.x, p.y - c.player.y) < 150
      ) {
        this.discovered.add(p.id);
        this.discovery = `Найдено: ${p.name}`;
        this.discoveryUntil = c.elapsed + 5;
      }
    this.scene.audio.update(dt, c, this.weather.profile);
  }
  expand(e) {
    this.reveal = { from: e.from, to: e.to, age: 0 };
  }
  get radius() {
    const r = this.reveal,
      t = Math.min(1, r.age / 2.4);
    return r.from + (r.to - r.from) * (1 - (1 - t) ** 3);
  }
  render() {
    const { scene, core: c } = this,
      p = c.player,
      t = c.elapsed,
      v = scene.camera.worldView,
      dark = nightOpacity(c.state),
      profile = this.weather.profile;
    const light = this.quality === "light",
      g = this.ground.clear(),
      a = this.air.clear(),
      eyes = this.eyes.clear(),
      glow = this.glow.clear();
    const views = scene.coopCamera?.views() || [v],
      near = (x, y, m = 40) => scene.nearView({ x, y }, views, m);
    const pond = c.world.pond;
    for (let i = 0; i < 55; i++) {
      const x = pond.x - 160 + ((i * 47) % 310),
        y = pond.y - 90 + ((i * 73) % 850);
      if (near(x, y) && c.world.inWater(x, y))
        g.fillStyle(i % 2 ? 0x91b8ad : 0x548f93, 0.7).fillRect(
          snap(x + (Math.floor(t * 3 + i) % 4) * 2),
          snap(y),
          8 + (i % 3) * 4,
          2,
        );
    }
    for (const { p: water, i, image } of this.ripples) {
      this.assets.setFrame(
        image,
        `ripples.${Math.floor(t * 1.6 + i * 0.7) % 4}`,
      );
      image.setVisible(
        (near(water.x, water.y) && c.world.inWater(water.x, water.y)) ||
          (i === 7 && near(water.x, water.y)),
      );
    }
    for (const { p: site, label } of this.siteLabels)
      scene.worldHints.offer(label, site, {
        eligible: this.discovered.has(site.id) && near(site.x, site.y, 160),
        range: 150,
      });
    for (const { image, p: plant } of scene.staticObjects)
      if (
        ["fern", "flowers", "mushroom"].includes(plant.type) &&
        image.visible
      ) {
        const phase = light
          ? 0
          : [0, 1, 0, -1][Math.floor(t * 1.1 + plant.x) % 4];
        this.assets.setFrame(
          image,
          phase
            ? `plant.${plant.type}.${plant.variant || 0}.${phase}`
            : `details.${plant.type}.${plant.variant || 0}`,
        );
      }
    for (const tr of this.weather.tracks)
      if (near(tr.x, tr.y)) {
        const progress = tr.age / tr.life;
        g.fillStyle(
          tr.kind === "water"
            ? 0x9ebcb0
            : tr.kind === "grass"
              ? 0x466842
              : 0xd9bd84,
          (1 - progress) * 0.65,
        );
        if (tr.kind === "water")
          g.lineStyle(2, 0x94b8ae, (1 - progress) * 0.6).strokeEllipse(
            snap(tr.x),
            snap(tr.y),
            8 + progress * 22,
            4 + progress * 10,
          );
        else
          g.fillRect(
            snap(tr.x - 4 - progress * 4),
            snap(tr.y - progress * 4),
            snap(8 + progress * 8),
            2,
          );
      }
    for (const l of this.environment.leaves)
      if (near(l.x, l.y))
        a.fillStyle(
          parseInt(l.color.slice(1), 16),
          Math.min(1, 1 + l.duration - l.age),
        )
          .fillRect(snap(l.x + Math.sin(t * 4 + l.phase) * 4), snap(l.y), 4, 2)
          .fillRect(snap(l.x) + 2, snap(l.y) + 2, 2, 2);
    if (profile.rain > 0.01)
      for (const v of views)
      for (let i = 0; i < (light ? 28 : 80) / views.length; i++) {
        const x = snap(v.x + (((pixelHash(i, 31) % 4096) + t * 34) % v.width)),
          y = snap(
            v.y +
              (((pixelHash(i, 29) % 4096) + t * (210 + (i % 5) * 24)) %
                v.height),
          );
        a.fillStyle(0xc2d5ce, profile.rain * 0.55)
          .fillRect(x, y, 2, 6)
          .fillRect(x - 2, y + 6, 2, 4);
      }
    for (const d of this.weather.drips)
      if (near(d.x, d.y, 160)) {
        const y = d.y + Math.min(1, d.age / 0.8) ** 2 * 120;
        if (d.age < 0.8)
          a.fillStyle(0xb8d3c8, 0.75).fillRect(snap(d.x), snap(y), 2, 6);
        else
          g.lineStyle(2, 0xb8d3c8, 1 - (d.age - 0.8) * 4).strokeEllipse(
            snap(d.x),
            snap(y),
            8 + (d.age - 0.8) * 60,
            4 + (d.age - 0.8) * 20,
          );
      }
    for (const { p: water, i, image } of this.fog)
      image
        .setPosition(
          snap(water.x + Math.sin(t * 0.07 + i) * 46),
          snap(water.y - 14 + i * 18),
        )
        .setAlpha(profile.mist * 0.1)
        .setVisible(
          profile.mist > 0.01 &&
            (!light || i === 0) &&
            near(water.x, water.y, 350),
        );
    for (const { body: b, image, shadow } of this.animals) {
      const visible = this.accessible(b) && near(b.x, b.y, 100),
        frame = b.moving
          ? Math.floor(t * 9 + b.id) % 2
          : Math.floor(t * 0.7 + b.id) % 2;
      this.assets.setFrame(image, `animals.${b.type}.${frame}`);
      image
        .setPosition(
          snap(b.x),
          snap(
            b.y -
              b.z +
              (b.moving && b.type === "rabbit"
                ? Math.sin(t * 15 + b.id) * 3
                : 0),
          ),
        )
        .setDepth(b.z > 5 ? LAYERS.particles : b.y)
        .setFlipX(Math.cos(b.angle) < 0)
        .setAlpha(b.state === "sleep" ? 0.7 : 1)
        .setVisible(visible);
      shadow
        .setPosition(snap(b.x), snap(b.y + 2))
        .setDepth(b.y - 0.1)
        .setVisible(visible);
    }
    const life = this.wildlife.merchantLife;
    this.assets.setFrame(
      scene.merchant, villagerFrame('Peasant_A',t),
    );
    scene.merchant
      .setPosition(
        snap(
          this.merchantSite.x +
            (life.action === "look" ? Math.sin(t * 3) * 2 : 0),
        ),
        snap(this.merchantSite.y + (life.offset ?? 36)),
      )
      .setDepth(this.merchantSite.y + (life.offset ?? 36));
    for (const { image, p: decor } of scene.campDecor)
      if (decor.type === "clothes")
        this.assets.setFrame(image, `world.clothes.${Math.floor(t * 1.4) % 2}`);
    for (const { c: clue, image } of this.clues)
      image.setVisible(this.accessible(clue) && near(clue.x, clue.y));
    (this.core.actors||[this.core]).forEach((actor,index)=>{
      const clue=this.nearestClue(actor),prompt=this.prompts[index];prompt.setVisible(false);
      if(clue){prompt.setPosition(clue.x,clue.y+28).setText(`${clue.name} · E/Enter`);
        scene.worldHints.offer(prompt,clue,{eligible:!actor.exploration?.fishing,range:130,priority:70,actor:index});}
    });
    for (let i = 0; i < this.smoke.length; i++) {
      const f = (t * 0.23 + i / 5) % 1;
      this.smoke[i]
        .setPosition(
          snap(CAMP.hut.x + 92 + Math.sin(t * 0.4 + i) * 12 + f * 16),
          snap(CAMP.hut.y - 300 - f * 90),
        )
        .setScale(1 + f * 1.2)
        .setAlpha((1 - f) * 0.22)
        .setVisible(
          hasCampBuilding(c.state,"house") &&
            !light &&
            near(CAMP.hut.x, CAMP.hut.y, 400),
        );
    }
    for (const l of this.lanterns()) {
      a.fillStyle(0x644b30)
        .fillRect(snap(l.x) - 2, snap(l.y) - 8, 4, 30)
        .fillStyle(0x4a4931)
        .fillRect(snap(l.x) - 8, snap(l.y) - 30, 16, 22)
        .fillStyle(0xe8be66)
        .fillRect(snap(l.x) - 5, snap(l.y) - 26, 10, 14)
        .fillStyle(0xffe3a0)
        .fillRect(snap(l.x) - 2, snap(l.y) - 25, 4, 10);
    }
    if (c.camp.lit() && !light)
      for (let i = 0; i < 7; i++) {
        const f = (t * 0.23 + i / 7) % 1;
        a.fillStyle(0xd9d6bf, (1 - f) * 0.2).fillRect(
          snap(1600 + Math.sin(f * 8 + i) * 12),
          snap(1558 - f * 65),
          snap(8 + f * 12),
          snap(6 + f * 8),
        );
      }
    if (hasCampBuilding(c.state,"house") && dark > 0.15)
      for (const x of [-68, 78])
        a.fillStyle(0xe5b869, dark * 0.4).fillRect(
          CAMP.hut.x + x - 8,
          CAMP.hut.y - 80,
          16,
          22,
        );
    if (dark > 0.15)
      for (const l of this.lights().filter(l=>!l.kind?.startsWith("player")))
        glow
          .fillStyle(0xf3bb62, dark * 0.1)
          .fillEllipse(snap(l.x), snap(l.y), 28, 12);
    this.drawNight(v, dark, t);
    if (dark > 0.45)
      for (const e of this.mystery.eyes) {
        if (
          inCampLight(e.x,e.y,this.lights()) ||
          Math.sin(t * 4 + e.phase) > 0.98
        )
          continue;
        const alpha =
            Math.min(1, e.age * 2, (e.life - e.age) * 2) *
            (0.5 + Math.sin(t * 1.7 + e.phase) * 0.18),
          x = snap(e.x),
          y = snap(e.y);
        eyes
          .fillStyle(0xbba66d, alpha * 0.25)
          .fillRect(x - 10, y - 2, 8, 6)
          .fillRect(x + 4, y - 2, 8, 6)
          .fillStyle(0xe9c981, alpha)
          .fillRect(x - 8, y, 4, 2)
          .fillRect(x + 6, y, 4, 2);
      }
    if (dark > 0.45) {
      const lights = this.lights();
      for (const f of nightFireflies(
        t,
        v,
        (p) => this.accessible(p),
        lights,
        light,
      ))
        eyes.fillStyle(0xb5d686, f.alpha).fillRect(snap(f.x), snap(f.y), 2, 2);
      const s = c.survival;
      for (const e of s ? [s.monster, ...s.residents, ...s.raiders] : []) {
        if (
          !e ||
          e.crossing || e.warning > 0 ||
          !near(e.x, e.y, 200) ||
          inCampLight(e.x, e.y, lights)
        )
          continue;
        if (!(
          e.seesPlayer ||
          e.attack ||
          e.phase === "chase" ||
          e.targetKey === "player"
        ))
          continue;
        const x = snap(e.x),
          y = snap(
            e.y -
              (e.invulnerable
                ? 150
                : e.tier === "minion"
                  ? 135
                  : e.tier === "boss"
                    ? 141
                    : 82),
          );
        const strike = e.phase === "windup" || e.windup > 0;
        eyes
          .fillStyle(strike ? 0xff7359 : 0xe5bd79, strike ? 0.95 : 0.65)
          .fillRect(x - 8, y, 3, 2)
          .fillRect(x + 5, y, 3, 2);
      }
    }
    this.tint.clear();
    const time = c.state.worldTime;
    const sunrise = time < MORNING_END ? Math.sin(time / MORNING_END * Math.PI) * .16 : 0,
      sunset = time >= EVENING_START && time < NIGHT_START ? Math.sin((time - EVENING_START) / (NIGHT_START - EVENING_START) * Math.PI) * .21 : sunrise;
    if (sunset > 0)
      this.tint
        .fillStyle(0xd89660, sunset)
        .fillRect(0, 0, scene.scale.width, scene.scale.height);
    if (profile.rain > 0.01)
      this.tint
        .fillStyle(0x29414f, profile.rain * 0.09)
        .fillRect(0, 0, scene.scale.width, scene.scale.height);
    this.rings.clear();
    if (!c.regions && this.reveal.age < 18)
      this.rings
        .lineStyle(6, 0xf8dc8d, Math.min(1, (18 - this.reveal.age) / 3) * 0.8)
        .strokeCircle(1600, 1600, this.radius)
        .lineStyle(2, 0xbae0a1, 0.5)
        .strokeCircle(1600, 1600, this.reveal.from);
  }
  attachCamera(camera) {
    const mask = this.scene.textures.createCanvas("night-mask-p2", 240, 352);
    mask.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const shade = this.scene.add.image(0, 0, "night-mask-p2").setOrigin(0).setScrollFactor(0).setDepth(LAYERS.night);
    this.scene.camera.ignore(shade); camera.ignore(this.shade);
    this.secondMask = { mask, shade, maskKey: "" };
  }
  drawNight(v, dark, t) {
    this.drawNightFor(this.scene.camera, this, dark, t);
    if (this.secondMask) {
      const camera = this.scene.coopCamera?.second;
      if (camera?.visible) this.drawNightFor(camera, this.secondMask, dark, t);
      else this.secondMask.shade.setVisible(false);
    }
  }
  drawNightFor(camera, buffer, dark, t) {
    const v = camera.worldView;
    buffer.shade
      .setPosition((camera.width-v.width)/2,(camera.height-v.height)/2)
      .setDisplaySize(v.width,v.height)
      .setVisible(dark > 0.01);
    if (dark <= 0.01) {
      buffer.maskKey = "";
      return;
    }
    const factor = this.quality === "light" ? 4 : 2,
      w = Math.ceil(v.width / factor),
      h = Math.ceil(v.height / factor);
    const key = [
      w,
      h,
      ...this.lights().flatMap(l=>[Math.round(l.x),Math.round(l.y),l.r,l.angle||0]),
      Math.floor(t * (this.quality === "light" ? 6 : 10)),
      Math.floor(dark * 50),
      this.core.state.lanternLevel,
      this.core.state.campLevel,
      this.core.outposts.revision,
      Number(this.core.state.campFuel > 0),
      this.core.state.campIndustry.upgrades.fire,
      Number(this.core.state.campIndustry.lampFuel["lamp-north"]>0),
      Number(this.core.state.campIndustry.lampFuel["lamp-south"]>0),
    ].join(":");
    const jumped =
      !buffer.maskView ||
      Math.hypot(v.x - buffer.maskView.x, v.y - buffer.maskView.y) > v.width / 4;
    if (key === buffer.maskKey && !jumped) return;
    buffer.maskKey = key;
    buffer.maskView = { x: v.x, y: v.y };
    if (buffer.mask.width !== w || buffer.mask.height !== h)
      buffer.mask.setSize(w, h);
    const ctx = buffer.mask.getContext();
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgba(0,0,0,${dark})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "destination-out";
    ctx.imageSmoothingEnabled=true;
    for (const l of this.lights()) {
      if(l.shape==="cone"){
        ctx.save();ctx.translate((l.x-v.x)/factor,(l.y-v.y)/factor);ctx.rotate(l.angle);
        ctx.drawImage(this.beamStamps[l.level],-l.r/factor,-l.r/factor,2*l.r/factor,2*l.r/factor);ctx.restore();
      }else ctx.drawImage(l.kind==="player-glow"?this.playerStamp:this.stamp,
        (l.x-v.x-l.r)/factor,(l.y-v.y-l.r)/factor,2*l.r/factor,2*l.r/factor);
    }
    ctx.globalCompositeOperation = "source-over";
    buffer.mask.refresh();
  }
  destroy() {
    if (this.secondMask) { this.secondMask.shade.destroy(); this.scene.textures.remove("night-mask-p2"); }
    this.scene.textures.remove("night-mask");
  }
}
