import {channel} from '../game/world-works-layout.js';
import {scenery,woodlandEdges} from './art/woodland.js';
import { LAYERS } from "./layers.js";
import { REGION_SIZE } from "../game/regions.js";
import { LocationView } from "./location-view.js";
import { ClearingView } from "./clearing-view.js";

// Stream only nearby decoration and trees. Locked tiles remain geometry + names.
export class RegionView {
  constructor(scene) {
    this.scene = scene;
    this.objects = new Map();
    this.gates = new Map();
    this.lastRevision = -1;
    this.border = scene.add.graphics().setDepth(LAYERS.border);
    this.banner = null;
    this.locations = new LocationView(scene);
    this.clearing = new ClearingView(scene);
  }
  createDecor(region) {
    const w = this.scene.core.world,
      result = [];
    const image = (key, x, y, depth = y) => {
      const a = this.scene.addImage(key, x, y, depth);
      result.push(a);
      return a;
    };
    woodlandEdges(this.scene,region,result);
    const nearBush=p=>w.berryBushes.some(b=>Math.hypot(p.x-b.x,p.y-b.y)<60);
    for (const prop of (w.biomeDetails.get(region.id) || []).filter(p=>!nearBush(p)))
      image(prop.natural?(prop.kind==="fern"?"plants.fern":prop.kind==="mushroom"?`plants.mushroom.${Math.abs(Math.round(prop.x+prop.y))%3}`:`details.${prop.kind}.${prop.variant}`):`habitat.${prop.kind}`, prop.x, prop.y, prop.ground ? LAYERS.ground + 12 : prop.y)
        .setScale(2).setData("biomeDetail", prop.kind);
    for(const p of (w.riverPlants||[]).filter(p=>p.regionId===region.id))image("plants.reeds",p.x,p.y).setScale(2);
    if(region.id==="-1:0"){
      for(let i=4;i<channel.rows.length;i+=7){
        const {left,right,y}=channel.rows[i];
        if(y<842||Math.abs(y-1360)<70)continue;
        const x=i%2||y<1220?right+10:left-10;
        image("plants.reeds",x,y).setScale(2);
        result.push(scenery(this.scene,"gravel",x+18,y+12));
      }
    }
    for(const ford of (w.streamCrossings||[]).filter(f=>f.regionId===region.id)){
      if(ford.regionId==="-1:0"){
        result.push(scenery(this.scene,"pier",ford.x,ford.y,-3900).setOrigin(.5).setData("streamFord",ford.id));
        continue;
      }
      for(const dy of [-22,0,22])
        result.push(scenery(this.scene,'ford',ford.x,ford.y+dy,-3900).setData("streamFord",ford.id));
    }
    for (const [index, p] of (w.decorBins.get(region.id) || []).filter(p=>!nearBush(p)).entries())
      if (index % 3 === 0)
        result.push(scenery(this.scene,index%2?'shrub':'violet',Math.round(p.x/2)*2,Math.round(p.y/2)*2));
      else
        image(p.type==="fern"?"plants.fern":p.type==="mushroom"?`plants.mushroom.${index%3}`:`details.${p.type}.${p.variant}`, p.x, p.y).setScale(2).setData("plant", p);
    if (region.biome === "web")
      for (const tree of w.trees.filter(
        (t) => t.regionId === region.id && t.legacyIndex % 3 === 0,
      ))
        image(
          "biomeprop.web",
          tree.x + 16,
          tree.y - 32,
          tree.y + 0.01,
        ).setScale(2);
    for (const p of w.landmarks.filter((p) => p.regionId === region.id&&p.type!=="task-clearing")) {
      if (p.type === "chest") {
        const generated =
          this.scene.assets.fortress?.manifest.regionId === region.id;
        image(generated ? "fortress.chest.closed" : "camp.chest", p.x, p.y)
          .setInteractive()
          .setData("site", p.id)
          .setData("fortressChest", generated)
          .setData("chest", p.id);
        result.push(
          this.scene
            .text("Запечатан", p.x, p.y + 30, 11, "#d3cda8")
            .setData("chestLabel", p.id),
        );
      } else if (p.type === "ruins") {
        if (w.locations?.some((l) => l.regionId === region.id)) continue;
        const g = this.scene.add.graphics().setDepth(p.y);
        result.push(g);
        for (let col = 0; col < 7; col++)
          for (let row = 0; row < (col === 3 ? 0 : col % 2 ? 4 : 3); row++)
            g.fillStyle(0x4d5e50)
              .fillRect(
                p.x - 88 + col * 27 + (row % 2) * 3,
                p.y - row * 22 - 18,
                25,
                20,
              )
              .fillStyle(0x929d7d)
              .fillRect(
                p.x - 86 + col * 27 + (row % 2) * 3,
                p.y - row * 22 - 16,
                20,
                13,
              );
        for (let n = 0; n < 7; n++) {
          if(n===3)continue;
          const x = p.x - 86 + n * 27;
          g.fillStyle(0x607b4c).fillRect(x, p.y - 3, 15, 3);
          g.lineStyle(2, 0xb4b79a).lineBetween(
            x,
            p.y - 55 - (n % 2) * 22,
            x + 17,
            p.y - 55 - (n % 2) * 22,
          );
          g.lineStyle(2, 0x61715c)
            .lineBetween(x + 9, p.y - 40, x + 13, p.y - 35)
            .lineBetween(x + 13, p.y - 35, x + 10, p.y - 29);
        }
      } else
        image(
          p.type === "arch"
            ? "world.arch"
            : p.type === "wagon"
              ? "cart"
              : p.type === "camp"
                ? "oldTent"
                : "growth.oak.stump",
          p.x,
          p.y,
        );
    }
    if (region.activity === "pond") {
      const p=w.pond;
      result.push(scenery(this.scene,'pier',p.x+188,p.y+188,-3900),
        scenery(this.scene,'barrel',p.x+144,p.y+178),
        scenery(this.scene,'lantern',p.x+250,p.y+180));
      image("camp.gateSign", p.x + 265, p.y + 175)
        .setInteractive({ pixelPerfect: true })
        .setData("site", "fishing");
      result.push(
        this.scene.text("Тихие воды · рыбалка", p.x, p.y + 235, 12, "#dce2ba")
          .setData("hintPoint", { x: p.x, y: p.y + 235 }),
      );
    }
    return result;
  }
  sync(view) {
    const views = Array.isArray(view) ? view : [view];
    this.locations.sync(view);
    this.clearing.sync(view);
    const c = this.scene.core,
      regions = c.regions,
      margin = 360,
      wanted = new Set();
    for (const r of regions.all)
      if (
        regions.unlocked.has(r.id) &&
        views.some(v => r.x < v.right + margin &&
        r.x + r.width > v.x - margin &&
        r.y < v.bottom + margin &&
        r.y + r.height > v.y - margin)
      ) {
        wanted.add(r.id);
        if (!this.objects.has(r.id))
          this.objects.set(r.id, this.createDecor(r));
      }
    for (const [id, list] of this.objects)
      if (!wanted.has(id)) {
        list.forEach((o) => o.destroy());
        this.objects.delete(id);
      }
    if (this.lastRevision !== regions.revision) {
      this.lastRevision = regions.revision;
      for (const a of this.gates.values())
        a.objects.forEach((o) => o.destroy());
      this.gates.clear();
    }
    // Stream border signs too. Keep a wider release margin to avoid edge flicker.
    const wantedGates = new Set();
    for (const gate of regions.frontiers()) {
      if (!this.scene.nearView(gate, view, this.gates.has(gate.id) ? 520 : 360))
        continue;
      wantedGates.add(gate.id);
      if (!this.gates.has(gate.id)) {
        const pad = this.scene.addImage(
          "camp.gatePad",
          gate.x,
          gate.y,
          LAYERS.ground,
        );
        const sign = this.scene
          .addImage("camp.gateSign", gate.x, gate.y - 18)
          .setInteractive({ pixelPerfect: true })
          .setData("regionGate", gate);
        const title = this.scene.text(
          gate.region.name,
          gate.x,
          gate.y - 115,
          13,
          "#eed5a0",
          LAYERS.hints,
        );
        const label = this.scene.text(
          "",
          gate.x,
          gate.y + 42,
          12,
          "#f2dfb0",
          LAYERS.hints,
        );
        this.gates.set(gate.id, {
          gate,
          label,
          objects: [pad, sign, title, label],
        });
      }
    }
    for (const [id, entry] of this.gates)
      if (!wantedGates.has(id)) {
        entry.objects.forEach((o) => o.destroy());
        this.gates.delete(id);
      }
    for (const { gate, label, objects } of this.gates.values()) {
      const near = this.scene.nearView(gate, view, 240);
      objects.forEach((o) => o.setVisible(near));
      label.setText(
        gate.region.unlockMode==='camp'?'Костёр + забор\nОткроется автоматически':`${c.state.regionWood[gate.region.id] || 0}/${gate.region.cost} брёвен · ${c.state.regionStone[gate.region.id] || 0}/${gate.region.stoneCost} камня\nЛагерь ${gate.region.campRequired}${c.state.campLevel < gate.region.campRequired ? " · сначала улучшите базу" : ""}`,
      );
      this.scene.worldHints.offer(objects[2], gate, { eligible: near, range: 210, priority: 60 });
      this.scene.worldHints.offer(label, gate, { eligible: near, range: 210, priority: 65 });
    }
    for (const list of this.objects.values())
      for (const image of list) {
        const chest = image.getData("chest"),
          label = image.getData("chestLabel");
        if (chest) {
          const opened =
            this.scene.core.state.exploration.openedChests.includes(chest);
          const key = image.getData("fortressChest")
            ? `fortress.chest.${opened ? "open" : "closed"}`
            : opened
              ? "exploration.chestOpen"
              : "camp.chest";
          if (image.frame.name !== key) this.scene.assets.setFrame(image, key);
        }
        if (label)
          image.setText(
            this.scene.core.state.exploration.openedChests.includes(label)
              ? "Пусто"
              : "Нужен ключ",
          );
        if (label || image.getData("hintPoint"))
          this.scene.worldHints.offer(image, image.getData("hintPoint") || image, { priority: label ? 45 : 10 });
        const p = image.getData("plant");
        if (!p || p.type === "rock" || !this.scene.nearView(p, view, 90))
          continue;
        const phase = this.scene.effectsLight
          ? 0
          : [0, 1, 0, -1][Math.floor(c.elapsed * 1.1 + p.x) % 4];
        const key = phase
          ? `plant.${p.type}.${p.variant}.${phase}`
          : `details.${p.type}.${p.variant}`;
        if (image.frame.name !== key) this.scene.assets.setFrame(image, key);
      }
    const b = this.border.clear();
    // Only cells intersecting the camera emit triangles/lines, never the full world map.
    for (const r of regions.all) {
      if (
        !views.some(v => r.x <= v.right && r.x + r.width >= v.x && r.y <= v.bottom && r.y + r.height >= v.y)
      )
        continue;
      if (!regions.unlocked.has(r.id))
        b.fillStyle(0x142c2b, 0.97).fillRect(r.x, r.y, r.width, r.height);
    }
    for (const r of regions.all)
      if (
        regions.unlocked.has(r.id) &&
        views.some(v => r.x < v.right + 4 && r.x + r.width > v.x - 4 && r.y < v.bottom + 4 && r.y + r.height > v.y - 4)
      ) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          if (regions.unlocked.has(`${r.gx + dx}:${r.gy + dy}`)) {
            // A pair of small, high-contrast chevrons marks a tappable exit.
            for(const inset of [82,102]){
              const x=r.cx+dx*(REGION_SIZE/2-inset),y=r.cy+dy*(REGION_SIZE/2-inset);
              for(const shadow of [2,0]){
                b.fillStyle(shadow?0x58391e:0xffe6a3,.9);
                for(let i=-3;i<=3;i++)
                  b.fillRect(x-dx*Math.abs(i)*4+dy*i*4-3,y-dy*Math.abs(i)*4+dx*i*4-3+shadow,6,6);
              }
            }
          } else {
            const x = r.cx + (dx * REGION_SIZE) / 2,
              y = r.cy + (dy * REGION_SIZE) / 2;
            if (dx)
              b.lineStyle(4, 0xb2b586, 0.8).lineBetween(
                x,
                r.y,
                x,
                r.y + r.height,
              );
            else
              b.lineStyle(4, 0xb2b586, 0.8).lineBetween(
                r.x,
                y,
                r.x + r.width,
                y,
              );
          }
      }
    if (this.banner && c.elapsed - this.banner.time < 8) {
      const r = this.banner.region,
        alpha = Math.max(0, 1 - (c.elapsed - this.banner.time) / 8);
      b.lineStyle(6, 0xf8dc8d, alpha).strokeRect(
        r.x + 3,
        r.y + 3,
        r.width - 6,
        r.height - 6,
      );
    }
  }
  opened(region) {
    this.banner = { region, time: this.scene.core.elapsed };
    this.lastRevision = -1;
  }
}
