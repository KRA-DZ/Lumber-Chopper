import { biomeFor } from "./biomes.js";
import { CENTER } from "./config.js";
import {hasCampBuilding} from './camp-projects.js';

import { REGION_SIZE } from "./world-grid.js";
export { REGION_SIZE } from "./world-grid.js";
// Keep all 25 regions centred on camp; bounds follow the region size.
export const REGION_BOUNDS = Object.freeze({
  x: CENTER.x - REGION_SIZE * 2.5,
  y: CENTER.y - REGION_SIZE * 2.5,
  width: REGION_SIZE * 5,
  height: REGION_SIZE * 5,
});
const ORIGIN = CENTER.x - REGION_SIZE / 2;
const activities = {
  "0:0": ["Стартовый лагерь", "camp"],
  "1:0": ["Роща древнего дуба", "ancient"],
  "-1:0": ["Тихие воды", "pond"],
  "0:-1": ["Забытая крепость", "ruins"],
  "0:1": ["Сумеречная чаща", "mystery"],
  "1:-1": ["Каменные врата", "arch"],
  "-1:-1": ["Мшистые своды", "ruins"],
  "-1:1": ["Потерянный караван", "wagon"],
  "1:1": ["Заброшенная лесопилка", "sawmill"],
  "-2:-2": ["Северный дозор", "arch"],
  "-1:-2": ["Заросшая арка", "arch"],
  "0:-2": ["Погасшая башня", "ruins"],
  "1:-2": ["Старый тракт", "wagon"],
  "2:-2": ["Разлом корней", "forest"],
  "-2:-1": ["Каменоломня", "ruins"],
  "2:-1": ["Восточная застава", "arch"],
  "-2:0": ["Берёзовый привал", "camp-site"],
  "2:0": ["Корневая низина", "forest"],
  "-2:1": ["Потерянный обоз", "wagon"],
  "2:1": ["Долина следов", "arch"],
  "-2:2": ["Старая ограда", "ruins"],
  "-1:2": ["Поляна лесорубов", "camp-site"],
  "0:2": ["Чёрные руины", "ruins"],
  "1:2": ["Тропа каравана", "wagon"],
  "2:2": ["Последний дозор", "arch"],
};
const woodPrices = [0, 32, 112, 256, 448];
const stonePrices = [0, 0, 14, 30, 46];
export const REGIONS = Object.freeze(
  Array.from({ length: 25 }, (_, i) => {
    const gx = (i % 5) - 2,
      gy = Math.floor(i / 5) - 2,
      id = `${gx}:${gy}`;
    const distance = Math.abs(gx) + Math.abs(gy);
    const [name, activity] = activities[id] || [
      `Дальний лес ${i + 1}`,
      i % 3 === 0 ? "ruins" : "forest",
    ];
    return Object.freeze({
      id,
      gx,
      gy,
      name,
      activity,
      biome: biomeFor(id, activity),
      x: ORIGIN + gx * REGION_SIZE,
      y: ORIGIN + gy * REGION_SIZE,
      width: REGION_SIZE,
      height: REGION_SIZE,
      cx: CENTER.x + gx * REGION_SIZE,
      cy: CENTER.y + gy * REGION_SIZE,
      cost: id==='1:0'?0:woodPrices[distance],
      unlockMode:id==='1:0'?'camp':'resources',
      stoneCost: stonePrices[distance],
      campRequired: Math.min(3, Math.max(1, Math.abs(gx) + Math.abs(gy))),
    });
  }),
);
const byId = new Map(REGIONS.map((r) => [r.id, r]));
export const regionAt = (x, y) =>
  byId.get(
    `${Math.floor((x - ORIGIN) / REGION_SIZE)}:${Math.floor((y - ORIGIN) / REGION_SIZE)}`,
  );

// Shared door cutouts at the ends of the four regional trails.
export const DOOR_HALF = 128;

// Taps on a trail at the viewport edge should reach the far side of the door.
export function exitDestination(room,p,regions){
  if(!room)return p;
  const dx=p.x-room.cx,dy=p.y-room.cy;
  const horizontal=Math.abs(dx)>Math.abs(dy);
  if(Math.max(Math.abs(dx),Math.abs(dy))<REGION_SIZE/2-144 ||
     Math.max(Math.abs(dx),Math.abs(dy))>REGION_SIZE/2 ||
     Math.min(Math.abs(dx),Math.abs(dy))>=DOOR_HALF)return p;
  const step=REGION_SIZE/2+96;
  const dest={x:room.cx+(horizontal?Math.sign(dx)*step:0),
    y:room.cy+(horizontal?0:Math.sign(dy)*step)};
  return regions.isOpen(dest)?dest:p;
}

export function roomEdges(r) {
  const edges=[];
  for(const sign of [-1,1])for(const side of [-1,1]){
    const span=r.width/2-DOOR_HALF,offset=side*(DOOR_HALF+span/2);
    edges.push({x:r.cx+offset,y:r.cy+sign*r.height/2,half:span/2,boxHeight:8,r:0},
      {x:r.cx+sign*r.width/2,y:r.cy+offset,half:8,boxHeight:span/2,r:0});
  }
  return edges;
}

export function createRegions(state) {
  state.unlockedRegions ??= ["0:0"]; // A fresh run opens one tile; a resumed run keeps its borders.
  state.regionWood ??= {}; // Logs paid into each border project; never coins, no refunds/duplicate charges.
  const unlocked = new Set(state.unlockedRegions);
  let revision = 0,
    frontierCache = null;
  const isOpen = (p) => {
    const r = regionAt(p.x, p.y);
    return !!r && unlocked.has(r.id);
  };
  function contains(x, y, r = 0) {
    if (!isOpen({ x, y })) return false;
    for (const [dx, dy] of [
      [-r, -r],
      [-r, r],
      [r, -r],
      [r, r],
    ])
      if (!isOpen({ x: x + dx, y: y + dy })) return false;
    return true;
  }
  function constrain(x, y, r = 10) {
    if (contains(x, y, r)) return { x, y };
    let best = { x: CENTER.x, y: CENTER.y + 120 },
      distance = Infinity;
    for (const id of unlocked) {
      const a = byId.get(id),
        p = {
          x: Math.max(a.x + r, Math.min(a.x + a.width - r, x)),
          y: Math.max(a.y + r, Math.min(a.y + a.height - r, y)),
        },
        d = Math.hypot(x - p.x, y - p.y);
      if (d < distance) {
        distance = d;
        best = p;
      }
    }
    return best;
  }
  function frontiers() {
    if (frontierCache) return frontierCache;
    frontierCache = [];
    for (const id of unlocked) {
      const from = byId.get(id);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const region = byId.get(`${from.gx + dx}:${from.gy + dy}`);
        if (!region || unlocked.has(region.id)) continue;
        frontierCache.push({
          id: `${id}>${region.id}`,
          region,
          from,
          dx,
          dy,
          x: from.cx + dx * (REGION_SIZE / 2 - 72),
          y: from.cy + dy * (REGION_SIZE / 2 - 72),
        });
      }
    }
    return frontierCache;
  }
  // Older saves can already cover the reduced price. Report these openings
  // through the normal update so terrain and activities are created as usual.
  state.regionStone ??= {};
  const paidBorders = REGIONS.filter(region =>
    region.unlockMode === "resources" && !unlocked.has(region.id) &&
    (state.regionWood[region.id] || 0) >= region.cost &&
    (state.regionStone[region.id] || 0) >= region.stoneCost
  );
  function deposit(id, material = "wood") {
    const region = byId.get(id);
    if (
      !region || region.unlockMode==='camp' ||
      state.campLevel < region.campRequired ||
      unlocked.has(id) ||
      !frontiers().some((g) => g.region.id === id)
    )
      return null;
    const store = material === "stone" ? state.regionStone : material === "wood" ? state.regionWood : null,
      cost = material === "stone" ? region.stoneCost : region.cost;
    if (!store || (store[id] || 0) >= cost) return null;
    store[id] = Math.min(cost, (store[id] || 0) + 1);
    if ((state.regionWood[id] || 0) < region.cost || (state.regionStone[id] || 0) < region.stoneCost)
      return { region, opened: false, material };
    unlocked.add(id);
    state.unlockedRegions.push(id);
    revision++;
    frontierCache = null;
    return { region, opened: true, material };
  }
  return {
    unlockEligible(){
      const opened = [];
      for (const region of paidBorders.splice(0)) {
        unlocked.add(region.id);
        state.unlockedRegions.push(region.id);
        opened.push(region);
      }
      if (!unlocked.has('1:0') && hasCampBuilding(state,'fire') && hasCampBuilding(state,'fence')) {
        unlocked.add('1:0');
        state.unlockedRegions.push('1:0');
        opened.push(byId.get('1:0'));
      }
      if (opened.length) {
        revision++;
        frontierCache = null;
      }
      return opened;
    },
    all: REGIONS,
    bounds: REGION_BOUNDS,
    unlocked,
    isOpen,
    contains,
    constrain,
    frontiers,
    deposit,
    get revision() {
      return revision;
    },
  };
}
