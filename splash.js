// DON'T SPLASH: ties everything together. The map is in splash_map.js, the rules in splash_round.js, the pictures in splash_view.js, Undertow in undertow.js.
// The player who has been in the room longest, of those who are on this map, decides about the round. Whoever falls into the water says so themselves.
// Falling in is not the end yet: Undertow comes, and whoever is back on something dry before she is there gets away.
// Messages: "round" (see pack() in splash_round.js), "round?" {} (somebody new asks how things are), "sink" { k: which level, i: platform }, "swim" { f: where she comes from, t: seconds until she is there } or {} (got away), "under" { x, z, y, f: where she was, o: which way she throws, a: seconds until she is there, d: metres to the wall }.
import * as THREE from "three";
import { MAP_BOXES } from "./map.js";
import { BITE, SWIM, Undertow, heldAt, throwOf } from "./undertow.js";
import { DECK, HALL, MID, PILLAR, PILLARS, PLATFORM, PLATFORM_BOXES, WATER, isOn, layout, partOf, placePlatform, setRise, startSpot, waterAt, waterLevel } from "./splash_map.js";
import { clockWords, createRound } from "./splash_round.js";
import { createPool } from "./splash_view.js";
import { createBlood } from "./blood.js";

export const SINK = { WAIT: 1, FALL: 2, BACK: 8, DEEP: 2.6 };  // seconds until a touched platform goes, how long it takes, seconds until it is back, metres
export const HUNT = { SPEED: 11, LEAST: 2.8, MOST: 4.6, AGAIN: 1.6, ANGRY: 6, REST: 0.2, CATCH: 1.6 }; // you are in the water: metres per second she comes at, the least and most seconds that takes, the least when you got away less than ANGRY seconds ago, how long you have to stand on something dry until she gives up, and how close she has to be
export const FLOOD = { RISE: 1.25, TIME: 2.6, LATE: 3.6 };       // time is over: how far the water comes up, in how many seconds, and when she takes whoever is still dry
const TOUCH = 0.06;        // a body this deep in the water is swimming
const BODY = 0.56;         // from the eyes to the bottom of a gronk
const MOST = 5;            // attacks at once
const FARTHEST = 42;       // metres she swims to get to you, at most
const LANES = [[208, 115], [213, 100], [214, 88], [222, 78], [232, 65], [223, 54], [223, 42], [218, 32], [213, 22], [207, 15], [202, 26], [203, 38], [201, 52], [201, 66], [194, 76], [190, 87], [196, 97], [202, 105]]; // where Undertow swims while nobody is in the water, clear of the pillars

// me: { id, head: where my eyes are, state, part(): am I on this map and free?, warp(spot or null): take me there, true when it works, caught(attack), send(name, data), order(): ids, longest in the room first, lost(): arms I lost }.
// others: id -> { pose, quiet, here: on this map? }. bitten(id, attack, pose): somebody lost their face; returns their corpse or null. say(words, color). sound(name, at, how).
export function createSplash({ scene, model, nav, corpses, others, me, bitten, say, sound }) {
  const view = createPool(scene), round = createRound(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const ground = (x, y, z) => { // for blood: the platform or the floor under a spot, else the water
    for (const [i, p] of level.entries()) if (PLATFORM_BOXES[i].max.y > waterLevel() && isOn(p, x, z)) return PLATFORM_BOXES[i].max.y;
    return Math.max(DECK, waterAt(x, z)) > DECK || !Number.isFinite(waterAt(x, z)) ? Math.max(DECK, waterAt(x, z)) : waterLevel();
  };
  const blood = createBlood(scene, { hit: nav.hit, floor: ground }, 3);
  const actors = [];                       // Undertow herself, and more of her when several players are in the water
  let here = false, synced = false, left = null, since = 0, told = 0, built = "", level = [], mine = "", stray = 0, clock = 0, wake = 0, rise = 0, shut = 0, lastPhase = "idle", handAge = [1, 1], handWas = [1, 1], seen = null;
  const sinking = new Map();               // platform -> seconds since it was touched
  const attacks = new Map();               // player id -> attack
  const hunts = new Map();                 // player id -> { at: where she is, time, whole: seconds until she has them, actor }
  let rest = 0, escaped = -99;             // how long I have been on something dry, and when I last got away
  const course = new THREE.CatmullRomCurve3(LANES.map(([x, z]) => V(x, 0, z)), true), length = course.getLength(), spot = V(), way = V();

  function lurk() { const u = ((clock * SWIM.LURK) / length) % 1; course.getPointAt(u, spot); course.getTangentAt(u, way); return { x: spot.x, z: spot.z, yaw: Math.atan2(-way.x, -way.z) }; }
  function actor() {
    if (!model) return null;
    let free = actors.find((a) => !a.attack && !a.prey);
    if (!free && actors.length < MOST) actors.push(free = new Undertow(model, scene));
    return free ?? null;
  }

  // ---- Who is here, and who decides ----
  const quiet = (id) => others.get(id)?.quiet ?? 99;
  function people() {
    const list = [{ id: me.id, part: partOf(me.head) }];
    for (const [id, o] of others) if (o.here && o.quiet < 5) list.push({ id, part: partOf(o.pose.headPos) });
    return list;
  }
  const leader = () => me.order().find((id) => (id === me.id ? synced : others.get(id)?.here && quiet(id) < 4));

  // ---- Levels and platforms ----
  function build() {
    built = round.key;
    level = layout(round.now.level, round.now.seed);
    sinking.clear();
    PLATFORM_BOXES.forEach((_, i) => placePlatform(i, level[i]));
    view.setLevel(level, round.now.level);
  }
  // How far a platform is down, t seconds after it was touched.
  const depth = (t) => { const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }; return SINK.DEEP * (ease((t - SINK.WAIT) / SINK.FALL) - ease((t - SINK.WAIT - SINK.BACK) / SINK.FALL)); };
  function touch(i) {
    if (sinking.has(i) || !level[i] || level[i].stays) return false;
    sinking.set(i, 0);
    return true;
  }
  function stepPlatforms(dt) {
    for (const [i, t0] of sinking) {
      const t = t0 + dt, down = depth(t);
      if (t > SINK.WAIT + SINK.BACK + SINK.FALL) { sinking.delete(i); placePlatform(i, level[i]); view.sink(i, 0, 0); continue; }
      sinking.set(i, t);
      placePlatform(i, level[i], down);
      view.sink(i, down, t < SINK.WAIT ? 0.35 + 0.65 * t : 0);
      if (t0 < SINK.WAIT && t >= SINK.WAIT) { const { x, z, corners } = level[i]; sound("splash.wav", V(x, WATER.y, z), { loud: 0.3, pitch: 0.62 }); for (const o of corners) view.ripple(o.x, o.z, 1.8, 1.3); }
    }
  }
  // Am I standing on, or holding, something that sinks?
  function feel() {
    if (round.now.level < 2) return;
    const { head } = me, foot = head.y - BODY;
    level.forEach((p, i) => {
      if (p.stays || sinking.has(i)) return;
      const stands = Math.abs(foot - PLATFORM.TOP) < 0.09 && isOn(p, head.x, head.z, 0.12), holds = me.state.hands.some((h) => h.init && h.touching && h.pos.y < PLATFORM.TOP + 0.14 && h.pos.y > PLATFORM.TOP - PLATFORM.THICK && isOn(p, h.pos.x, h.pos.z, 0.09));
      if ((stands || holds) && touch(i)) me.send("sink", { k: built, i });
    });
  }

  // ---- In the water ----
  const whereAbouts = (id) => (id === me.id ? me.head : others.get(id)?.here && quiet(id) < 3 ? others.get(id).pose.headPos : null);
  // I touched the water: she is on her way.
  function plunge() {
    const { x, z } = me.head, main = actors[0], free = main && !main.attack && !main.prey && main.visible;
    let from = free ? { x: main.at.x, z: main.at.z } : { x: x + (x > MID ? -12 : 12), z: z - 12 }, far = Math.hypot(x - from.x, z - from.z);
    if (far > FARTHEST) { const k = FARTHEST / far; from = { x: x + (from.x - x) * k, z: z + (from.z - z) * k }; far = FARTHEST; } // from the other end of the hall she takes a short cut nobody sees
    const t = Math.min(HUNT.MOST, Math.max(clock - escaped < HUNT.ANGRY ? HUNT.AGAIN : HUNT.LEAST, far / HUNT.SPEED)), short = (v) => Math.round(v * 100) / 100, data = { f: [short(from.x), short(from.z)], t: short(t) };
    me.send("swim", data);
    chase(me.id, data);
    say("JUMP OUT!", "#ff5a48");
  }
  function chase(id, { f, t }) {
    letGo(id);
    if (attacks.has(id)) return;
    const hunt = { at: { x: f[0], z: f[1] }, time: 0, whole: t, actor: actor() }, spot = whereAbouts(id);
    hunts.set(id, hunt); hunt.actor?.follow(hunt);
    if (spot) { view.splash(spot.x, spot.z, 0.7); sound("splash.wav", V(spot.x, waterLevel(), spot.z), { loud: 0.7, pitch: 1.05 + Math.random() * 0.1 }); }
  }
  function letGo(id) { const hunt = hunts.get(id); if (!hunt) return; hunt.actor?.follow(null); hunts.delete(id); }
  function stepHunts(dt) {
    for (const [id, hunt] of hunts) {
      const spot = whereAbouts(id), left = hunt.whole - (hunt.time += dt);
      if (!spot || left < -4) { letGo(id); continue; }
      const dx = spot.x - hunt.at.x, dz = spot.z - hunt.at.z, far = Math.hypot(dx, dz), go = Math.min(Math.max(0, far - HUNT.CATCH), (far * dt) / Math.max(dt, left)); // always there just in time, wherever they swim
      if (far > 0.01) { hunt.at.x += (dx / far) * go; hunt.at.z += (dz / far) * go; }
      if ((wake -= dt) <= 0) { wake = 0.05; view.ripple(hunt.at.x, hunt.at.z, 0.9, 0.7); }
    }
  }
  // Every frame while I am in the hall. deep: how deep I am in the water.
  function swim(dt, deep) {
    const hunt = hunts.get(me.id), wet = deep > TOUCH;
    if (!hunt) { if (wet) { rest = 0; plunge(); } return; }
    rest = wet || !(me.state.grounded || me.state.hands.some((h) => h.init && h.touching)) ? 0 : rest + dt; // only something dry to stand on counts, not a jump
    if (rest > HUNT.REST) { letGo(me.id); escaped = clock; me.send("swim", {}); }
    else if (wet && hunt.time >= hunt.whole) fall();
  }
  // She has me. Everything about the attack is decided here, once.
  function fall() {
    const { head } = me, hunt = hunts.get(me.id), main = hunt ? { at: hunt.at, visible: true } : actors[0], y = round.now.phase === "flood" ? WATER.y + FLOOD.RISE : waterLevel(), at = { x: head.x, z: head.z };
    let from = main && !main.attack && main.visible ? { x: main.at.x, z: main.at.z } : { x: at.x + (at.x > MID ? -9 : 9), z: at.z - 9 }, far = Math.hypot(at.x - from.x, at.z - from.z);
    if (far < 2.5) { const k = 2.5 / (far || 1); from = far ? { x: at.x + (from.x - at.x) * k, z: at.z + (from.z - at.z) * k } : { x: at.x, z: at.z - 2.5 }; far = 2.5; }
    if (far > FARTHEST) { const k = FARTHEST / far; from = { x: at.x + (from.x - at.x) * k, z: at.z + (from.z - at.z) * k }; far = FARTHEST; } // from the other end of the hall she takes a short cut nobody sees
    // Which wall does she throw it at? The nearest one with nothing in the way.
    let out = { x: at.x > MID ? 1 : -1, z: 0 }, wall = Infinity;
    const open = (end) => [-0.75, 0, 0.75].every((aside) => !nav.hit({ x: at.x, y: y + 1.5, z: at.z + aside }, { ...end, z: end.z + aside }, MAP_BOXES)); // wide enough for a whole body
    for (const s of [-1, 1]) for (const turn of [0, 0.4, -0.4, 0.8, -0.8]) {
      const dir = { x: s * Math.cos(turn), z: Math.sin(turn) }, whole = (s > 0 ? HALL.x[1] - at.x : at.x - HALL.x[0]) / Math.cos(turn), end = { x: at.x + dir.x * whole * 0.97, y: y + 1.7, z: at.z + dir.z * whole * 0.97 };
      if (whole >= wall || whole < 1.8 || end.z < 1 || end.z > HALL.z[1] - 1 || !open(end)) continue;
      out = dir; wall = whole;
    }
    if (wall > 27) for (const [x, z] of PILLARS) { // in the middle of the hall no wall is close enough: then it is a pillar
      const whole = Math.hypot(x - at.x, z - at.z) - PILLAR, dir = { x: (x - at.x) / (whole + PILLAR), z: (z - at.z) / (whole + PILLAR) };
      if (whole < 3 || whole >= wall || !open({ x: at.x + dir.x * (whole - 1), y: y + 1.7, z: at.z + dir.z * (whole - 1) })) continue;
      out = dir; wall = whole;
    }
    const data = { x: at.x, z: at.z, y, f: [from.x, from.z], o: [out.x, out.z], a: Math.min(SWIM.LONGEST, Math.max(SWIM.SHORTEST, far / SWIM.SPEED)), d: Number.isFinite(wall) ? wall : 10 };
    for (const k of ["x", "z", "y", "a", "d"]) data[k] = Math.round(data[k] * 1000) / 1000;
    me.send("under", data);
    begin(me.id, data);
  }
  function begin(id, { x, z, y, f, o, a, d }) {
    if (attacks.has(id)) return;
    const chaser = hunts.get(id)?.actor;
    letGo(id);
    round.out(id);
    const far = Math.hypot(x - f[0], z - f[1]) || 1, big = Math.hypot(...o) || 1;
    const attack = { id, x, z, y, from: { x: f[0], z: f[1] }, dir: { x: (x - f[0]) / far, z: (z - f[1]) / far }, out: { x: o[0] / big, z: o[1] / big }, arrive: a, far: d, time: 0, corpse: null };
    attacks.set(id, attack);
    attack.actor = chaser ?? actor(); attack.actor?.start(attack);
    view.splash(x, z, 1);
    sound("splash.wav", V(x, y, z), { loud: 0.9, pitch: 0.95 + Math.random() * 0.1 });
  }
  const place = { pos: V(), quat: new THREE.Quaternion() };
  function stepAttacks(dt) {
    for (const [id, attack] of [...attacks]) {
      const before = attack.time - attack.arrive, t = (attack.time += dt) - attack.arrive, passed = (mark) => before < mark && t >= mark, sx = attack.x - attack.dir.x, sz = attack.z - attack.dir.z;
      if (t < 0 && attack.actor && (wake -= dt) <= 0) { wake = 0.045; const { x, z } = attack.actor.at; view.ripple(x, z, 0.9, 0.7); }
      if (passed(-0.02)) { view.splash(sx, sz, 1.25); sound("undertow.wav", V(sx, attack.y + 0.8, sz), { loud: 0.9 }); if (id === me.id) me.caught(attack); }
      if (passed(BITE.SNAP)) {
        const { pos, quat } = heldAt(attack, BITE.SNAP);
        sound("basic_kill_2.wav", pos, { loud: 1, pitch: 0.92 });
        blood.splash(pos, ground(pos.x, pos.y, pos.z), 0.8);
        attack.corpse = bitten(id, attack, { pos, quat });
      }
      const piece = attack.corpse?.pieces[0];
      if (piece && t >= BITE.SNAP && t < BITE.THROW) piece.pin = heldAt(attack, t, place);
      if (passed(BITE.THROW) && piece) {
        const { pos, quat } = heldAt(attack, BITE.THROW), v = throwOf(attack, attack.far);
        piece.pin = null; piece.thrown = true;
        piece.place(pos.clone(), quat.clone(), V(v.x, v.y, v.z), V(v.z, 2, -v.x).multiplyScalar(0.55), piece.arms.map((arm) => arm?.now.clone() ?? null));
      }
      if (passed(BITE.THROW + 0.8)) { view.splash(sx + attack.out.x, sz + attack.out.z, 0.9); sound("splash.wav", V(sx, attack.y, sz), { loud: 0.4, pitch: 0.8 }); }
      if (t > BITE.GONE + 0.2) attacks.delete(id);
    }
  }
  // Hands that dip into the water only make a small splash.
  function dip(dt) {
    me.state.hands.forEach((h, i) => {
      handAge[i] += dt;
      const over = h.init ? h.pos.y - waterAt(h.pos.x, h.pos.z) : 1, speed = (handWas[i] - over) / Math.max(dt, 0.001);
      if (over < 0 && handWas[i] >= 0 && speed > 0.6 && handAge[i] > 0.3) { handAge[i] = 0; view.splash(h.pos.x, h.pos.z, 0.22); sound("splash.wav", h.pos, { loud: 0.12, pitch: 1.5 + Math.random() * 0.3 }); }
      handWas[i] = Number.isFinite(over) ? over : 1;
    });
  }

  // ---- What the camera shows: whoever is furthest ----
  function furthest() {
    let best = null;
    for (const id of round.now.alive) {
      const at = id === me.id ? me.head : others.get(id)?.here ? others.get(id).pose.headPos : null;
      if (at && partOf(at) !== "lobby" && (!best || at.z < best.at.z - (best.id === seen?.id ? 0.5 : 0))) best = { id, at };
    }
    if (!best) for (const { id, x, y, z, time, arrive } of attacks.values()) if (time < arrive + BITE.GONE) best = { id, at: V(x, y + 0.6, z) };
    return (seen = best);
  }

  const good = (d) => d && [d.x, d.z, d.y, d.a, d.d].every(Number.isFinite) && [d.f, d.o].every((l) => Array.isArray(l) && l.length === 2 && l.every((v) => Number.isFinite(v) && Math.abs(v) < 500)) && d.x > HALL.x[0] - 1 && d.x < HALL.x[1] + 1 && d.z > HALL.z[0] - 1 && d.z < HALL.z[1] + 1 && d.y > -1 && d.y < 2 && d.a > 0.1 && d.a < 4 && d.d > 0 && d.d < 90;
  return {
    view, round, attacks, hunts, actors, sinking, blood,
    get level() { return level; },
    // I came to this map, or left it.
    enter() { here = true; since = 0; synced = false; round.reset(); mine = ""; stray = 0; setRise(rise = 0); view.door(shut = 0); if (me.order().some((id) => others.get(id)?.here)) me.send("round?", {}); else synced = true; if (model && !actors.length) actors.push(new Undertow(model, scene)); },
    leave() { here = false; synced = false; round.reset(); attacks.clear(); hunts.clear(); sinking.clear(); me.state.sea = undefined; for (const a of actors) { a.attack = a.prey = null; a.visible = false; } view.show(null); },
    // Somebody who hangs in her hands: where, and how; or null.
    victim(id) { const a = attacks.get(id), t = a ? a.time - a.arrive : -1; return t >= 0 && t < BITE.SNAP ? heldAt(a, t) : null; },
    // Before I move: is there water around me, and does she have me already? Then this moves me.
    float(dt, state, head) {
      const a = here ? attacks.get(me.id) : null, spot = { x: state.pos.x + head.x, z: state.pos.z + head.z }, sea = here && !a && partOf(spot) === "hall" ? waterAt(spot.x, spot.z) : -Infinity;
      state.sea = Number.isFinite(sea) ? sea : undefined;
      if (!a || a.time >= a.arrive) return false;
      const k = 1 - Math.exp(-dt * 7);
      state.pos = { x: state.pos.x + (a.x - head.x - state.pos.x) * k, y: state.pos.y + (a.y + 0.18 + 0.05 * Math.sin(a.time * 6) - head.y - state.pos.y) * k, z: state.pos.z + (a.z - head.z - state.pos.z) * k };
      state.vel = { x: 0, y: 0, z: 0 }; state.grounded = false; state.history = [];
      return true;
    },
    // For the line at the bottom of my view: { words, hurry }, or null while I am not crossing.
    get left() { return here && !attacks.has(me.id) ? left : null; },
    get swimming() { return here && attacks.has(me.id); },
    receive(name, data, from) {
      if (!here) return;
      if (name === "round?") { if (synced) me.send("round", round.pack()); }
      else if (name === "round") { if (round.copy(data, from === leader())) synced = true; }
      else if (name === "sink") { if (data?.k === built && Number.isInteger(data.i)) touch(data.i); }
      else if (name === "swim") { if (data && Array.isArray(data.f) && data.f.length === 2 && data.f.every((v) => Number.isFinite(v) && Math.abs(v) < 500) && data.t > 0.5 && data.t < 6) chase(from, data); else letGo(from); }
      else if (name === "under" && good(data)) begin(from, data);
    },
    // Once a frame. free: may I be moved around right now? look: which way I look.
    update(dt, renderer, free, look) {
      if (!here) return;
      clock += dt; since += dt;
      if (!synced && since > 2.5) synced = true;
      const lead = leader() === me.id, list = people(), changed = round.step(dt, list, lead, attacks.size > 0), { now } = round, part = partOf(me.head);
      if (lead && (changed || (told += dt) > 1)) { told = 0; me.send("round", round.pack()); }
      if (round.running() && round.key !== built) build();
      if (now.phase !== lastPhase) {
        if (now.phase === "flood" && part !== "lobby") say("TIME'S UP", "#ff5a48");
        if (now.phase === "clear" && part === "goal") say("MADE IT", "#7dff8a");
        lastPhase = now.phase;
      }
      // Everybody who is in the round starts each level at the south end; everybody else belongs in the lobby.
      const plays = round.running() && now.alive.includes(me.id);
      if (free && plays && mine !== round.key && now.phase !== "clear") { if (me.warp(startSpot(Math.max(0, now.alive.indexOf(me.id))))) { mine = round.key; say(`LEVEL ${now.level}`, "#7ff0ff"); } }
      else if (free && !plays && part !== "lobby" && !attacks.has(me.id)) { if ((stray += dt) > 1.2 && me.warp(null)) stray = 0; }
      else stray = 0;
      // Time is over: the water comes up and the way out shuts.
      const flood = now.phase === "flood";
      rise = flood ? Math.min(FLOOD.RISE, rise + (dt * FLOOD.RISE) / FLOOD.TIME) : Math.max(0, rise - dt * 1.5);
      if (now.phase === "play" && now.age < 0.5) rise = 0;
      setRise(rise);
      shut = Math.min(1, Math.max(0, shut + (flood ? dt / 0.6 : -dt / 0.6))); view.door(shut);
      stepPlatforms(dt);
      if (part === "hall" && free && !attacks.has(me.id)) {
        feel(); dip(dt);
        const deep = waterAt(me.head.x, me.head.z) - (me.head.y - BODY);
        if (flood) { if (deep > 0.3 || now.age > FLOOD.LATE) fall(); }
        else swim(dt, deep);
      } else if (hunts.has(me.id)) { letGo(me.id); me.send("swim", {}); }
      stepHunts(dt);
      stepAttacks(dt);
      actors.forEach((a, i) => a.update(dt, i ? null : lurk(), waterLevel()));
      view.update(dt); blood.update(dt);
      view.show(part);
      if (now.phase === "count" || now.phase === "idle") view.clock(clockWords(now.left), "NEXT ROUND", now.phase === "count" && now.left <= 5);
      else if (now.phase === "clear") view.clock(clockWords(now.left), "NEXT LEVEL");
      else view.clock(clockWords(flood ? 0 : now.left), flood ? "TIME'S UP" : `LEVEL ${now.level}`, flood || now.left <= 15);
      const show = flood || now.age < 4.5 || now.left % 30 > 26 || now.left <= 10; // when a level starts, every half minute, and at the end
      left = plays && show && part !== "lobby" && now.phase !== "clear" ? { words: `${clockWords(flood ? 0 : now.left)} LEFT`, hurry: flood || now.left <= 15 } : null;
      const focus = furthest();
      if (part === "lobby" && look.z < 0.35) view.film(renderer, dt, round.running() || attacks.size ? focus : null);
    },
    // A thrown body hits the wall.
    knock({ at, n }) {
      if (Math.abs(n.y) > 0.6) return;
      sound("basic_kill_1.wav", at, { loud: 0.7, pitch: 0.85 });
      blood.wall({ x: at.x + n.x * 0.15, y: at.y, z: at.z + n.z * 0.15 }, n);
      blood.splash({ x: at.x + n.x * 0.2, y: at.y, z: at.z + n.z * 0.2 }, ground(at.x + n.x * 0.3, at.y, at.z + n.z * 0.3), 0.5);
    }
  };
}
