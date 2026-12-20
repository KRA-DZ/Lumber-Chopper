import {regionAt} from "./regions.js";
import { CENTER } from "./config.js";
export const WATCHER = Object.freeze({
  crossingSeconds: 1.5,
  sight: 330,
  hearing: 190,
  chopHearing: 420,
  notice: 0.25,
  memory: 4,
  searchSeconds: 6,
  patrolSpeed: 90,
  senseInterval: 0.12,
  repathInterval: 0.55,
  attackRadius: 54,
  attackReach: 96, // Contact tolerance while tracking; never hit across the map.
  strikeSeconds: 0.09,
  recovery: 0.18,
  retreatMargin: 500,
  retreatSpeed: 225,
});
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// The state machine chooses goals only; Survival owns the shared path-search budget.
export function createWatcher({
  player,
  regional = false,
  nav,
  accessible,
  isSafe,
  safeRadius,
  emit,
  hurt,
  damage,
  windupSeconds,
  sanctuary = () => null,
}) {
  let clock = 0,
    noise = null;
  const sight = (a, b) =>
    nav.hasLineOfSight ? nav.hasLineOfSight(a, b) : nav.clearSegment(a, b);
  function phase(m, value) {
    if (m.phase === value) return;
    const from = m.phase;
    m.phase = value;
    m.phaseTime = 0;
    m.goal = null;
    m.path = [];
    m.repath = 0;
    m.windup = 0;
    if (value !== "windup") m.attack = null;
    emit("watcher-state", {
      phase: value,
      from,
      x: m.x,
      y: m.y,
      duration: value === "windup" ? windupSeconds : undefined,
    });
  }
  function waypoint(m, around, radius) {
    for (let i = 0; i < 8; i++) {
      const angle = (m.patrolIndex || 0) * 2.399 + i * 0.8;
      const p = nav.nearestGround(
        around.x + Math.cos(angle) * radius,
        around.y + Math.sin(angle) * radius,
      );
      if (accessible(p) && !isSafe(p) && dist(p, m) > 18) {
        m.patrolIndex = (m.patrolIndex || 0) + 1;
        return p;
      }
    }
    return null;
  }
  function setGoal(m, p, speed) {
    m.goal = p ? { x: p.x, y: p.y } : null;
    m.speed = speed;
  }
  function trackVisible(m, speed) {
    if (dist(m, player) > WATCHER.sight || !sight(m, player)) return;
    m.seesPlayer = true;
    m.lastKnown = { x: player.x, y: player.y };
    m.lastSense = clock;
    setGoal(m, m.lastKnown, speed);
  }
  function crossing(dt,m) {
    const room=regionAt(player.x,player.y), prev=m.trackedRoom;
    m.trackedRoom=room?.id;
    const same=m.trackedPlayer===player.id;
    m.trackedPlayer=player.id;
    if(!same || player.room || !room || m.phase!=="chase"){
      m.crossing=null;
      return false;
    }
    const from=regionAt(m.x,m.y);
    if(prev && prev!==room.id && from){
      const dx=room.gx-from.gx,dy=room.gy-from.gy;
      // A quick return through the door cancels the delayed arrival.
      m.crossing=Math.abs(dx)+Math.abs(dy)===1 ? {
        seconds:WATCHER.crossingSeconds,
        x:dx ? room.cx-dx*(room.width/2-32) : player.x,
        y:dy ? room.cy-dy*(room.height/2-32) : player.y,
      } : null;
      m.path=[];
      m.repath=0;
    }
    if(!m.crossing)return false;
    m.crossing.seconds-=dt;
    if(m.crossing.seconds>1e-8)return true;
    const entry=nav.nearestGround(m.crossing.x,m.crossing.y);
    m.crossing=null;
    if(accessible(entry)&&regionAt(entry.x,entry.y)===room){
      m.x=entry.x;
      m.y=entry.y;
      m.lastKnown={x:player.x,y:player.y};
      m.lastSense=clock;
      m.senseTimer=0;
    }
    return false;
  }
  function tick(dt, m, speed) {
    clock += dt;
    m.phaseTime = (m.phaseTime || 0) + dt;
    m.goal = null;
    m.moving = false;
    m.senseTimer = (m.senseTimer || 0) - dt;
    if(regional && crossing(dt,m))return;
    if (m.warning > 0) {
      phase(m, "waking");
      return;
    }
    // Sanctuary protection cancels even a fully prepared strike.
    const protectedNow=isSafe(player)||isSafe(m),
      fleeing=m.phase==='repelled'&&m.retreatGoal&&dist(m,m.retreatGoal)>30&&m.phaseTime<12;
    if (protectedNow || fleeing) {
      const entering=m.phase!=='repelled';
      phase(m, "repelled");
      if(entering){m.retreatGoal=null;m.lastKnown=null;m.seesPlayer=false;}
      const center = sanctuary(player) || sanctuary(m) || m.retreatCenter || { ...CENTER, r: safeRadius() };
      m.retreatCenter=center;
      if(!m.retreatGoal||dist(m,m.retreatGoal)<30){
        const radius=center.r+WATCHER.retreatMargin,angle=Math.atan2(m.y-center.y,m.x-center.x);
        for(const turn of [0,.5,-.5,1,-1,1.7,-1.7,Math.PI]){
          const p=nav.nearestGround(center.x+Math.cos(angle+turn)*radius,center.y+Math.sin(angle+turn)*radius);
          if(accessible(p)&&!isSafe(p)&&dist(p,center)>radius-60&&dist(p,m)>45){m.retreatGoal=p;break;}
        }
      }
      if(m.retreatGoal)setGoal(m,m.retreatGoal,WATCHER.retreatSpeed);
      return;
    }
    if (!m.phase || m.phase === "waking" || m.phase === "repelled") {
      phase(m, "search");
      m.senseTimer = 0;
    }
    if (m.phase === "strike") {
      if (m.phaseTime >= WATCHER.strikeSeconds) phase(m, "recover");
      trackVisible(m, speed);
      return;
    }
    if (m.phase === "recover") {
      if (m.phaseTime >= WATCHER.recovery)
        phase(m, m.seesPlayer ? "chase" : "search");
      else {
        trackVisible(m, speed);
        return;
      }
    }
    if (m.phase === "windup") {
      m.windup = m.phaseTime;
      m.attack.x = player.x;
      m.attack.y = player.y;
      trackVisible(m, speed);
      if (m.windup >= windupSeconds) {
        const area = { ...m.attack };
        const hit =
          dist(m, player) <= WATCHER.attackReach &&
          sight(m, player) &&
          !isSafe(player);
        phase(m, "strike");
        m.cooldown = WATCHER.recovery;
        if (hit) hurt(damage, "watcher",m);
        emit("watcher-strike", { area, hit, x: m.x, y: m.y });
      }
      return;
    }
    if (m.senseTimer <= 0) {
      m.senseTimer = WATCHER.senseInterval;
      const range = dist(m, player),
        seen = range <= WATCHER.sight && sight(m, player);
      const heard =
        noise &&
        !isSafe(noise) &&
        clock - noise.time < 2 &&
        dist(m, noise) <= noise.radius;
      const steps = player.moving && range <= WATCHER.hearing;
      if (seen) {
        m.lastKnown = { x: player.x, y: player.y };
        m.lastSense = clock;
        if (m.phase === "search") phase(m, "notice");
      } else if (heard || steps) {
        const p = heard ? noise : player;
        m.lastKnown = { x: p.x, y: p.y };
        m.lastSense = clock;
      }
      m.seesPlayer = seen;
    }
    if (m.phase === "notice") {
      if (m.phaseTime >= WATCHER.notice)
        phase(m, m.seesPlayer ? "chase" : "search");
      return;
    }
    if (m.phase === "chase" && clock - (m.lastSense ?? -100) > WATCHER.memory) {
      phase(m, "search");
      m.searchAt = clock;
    }
    if (m.phase === "chase") {
      if (dist(m, player) < 64 && m.seesPlayer && sight(m, player)) {
        phase(m, "windup");
        m.attack = {
          x: player.x,
          y: player.y,
          radius: WATCHER.attackRadius,
          duration: windupSeconds,
        };
        return;
      }
      setGoal(m, m.lastKnown, speed);
      return;
    }
    if (
      m.lastKnown &&
      clock - (m.lastSense ?? -100) < WATCHER.searchSeconds &&
      dist(m, m.lastKnown) > 15
    ) {
      setGoal(m, m.lastKnown, WATCHER.patrolSpeed);
    } else {
      if (
        !m.patrolGoal ||
        dist(m, m.patrolGoal) < 15 ||
        clock > (m.patrolUntil || 0)
      ) {
        m.patrolGoal =
          waypoint(m, m.lastKnown || m, 120) || waypoint(m, m, 120);
        m.patrolUntil = clock + 6;
        m.repath = 0;
      }
      setGoal(m, m.patrolGoal, WATCHER.patrolSpeed);
    }
  }
  return {
    snapshot(){return {clock,noise};},
    restore(data){clock=data.clock;noise=data.noise;},
    tick,
    hear(p, radius = WATCHER.chopHearing) {
      noise = { x: p.x, y: p.y, time: clock, radius };
    },
    reset() {
      clock = 0;
      noise = null;
    },
  };
}
export const WATCHER_LABELS = Object.freeze({
  waking: "ПРОБУЖДАЕТСЯ",
  search: "ИЩЕТ СЛЕД",
  notice: "ЗАМЕТИЛ ВАС",
  chase: "ПОГОНЯ",
  windup: "УДАР ГОТОВИТСЯ",
  strike: "УДАР",
  recover: "ПАУЗА ПОСЛЕ УДАРА",
  repelled: "СВЕТ ОТПУГИВАЕТ",
});
export function watcherThreat(core) {
  const m = core.survival?.monster;
  if (!m || m.crossing || core.state.gameOver) return null;
  if (m.phase === "waking" && m.warning > 0)
    return {
      phase: "waking",
      text: `Смотритель пробуждается · ${Math.ceil(m.warning)} с до движения`,
      color: "#e4cf9b",
      direction: null,
    };
  const safe = core.survival.isSafe(core.player),
    d = dist(m, core.player);
  if (safe)
    return m.phase === "repelled" && m.phaseTime < 3
      ? {
          phase: "repelled",
          text: `${core.outposts?.safeZone(core.player) ? "Свет привала" : "Свет лагеря"} защищает · Смотритель отступает`,
          color: "#c1dfb7",
          direction: null,
        }
      : null;
  const active = ["notice", "chase", "windup", "strike", "recover"].includes(
    m.phase,
  );
  if (!active && d > 220) return null;
  const dx = m.x - core.player.x,
    dy = m.y - core.player.y;
  const direction =
    Math.abs(dx) > Math.abs(dy) * 1.5
      ? dx < 0
        ? "слева"
        : "справа"
      : Math.abs(dy) > Math.abs(dx) * 1.5
        ? dy < 0
          ? "сверху"
          : "снизу"
        : (dy < 0 ? "сверху " : "снизу ") + (dx < 0 ? "слева" : "справа");
  return {
    phase: m.phase,
    text:
      m.phase === "windup"
        ? "Смотритель рядом · к укрытию или свету!"
        : `Смотритель · ${WATCHER_LABELS[m.phase] || "рядом"} · ${direction}`,
    color: m.phase === "windup" || m.phase === "strike" ? "#ffc0a8" : "#ead19f",
    direction,
    active,
  };
}
