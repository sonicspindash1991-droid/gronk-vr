// Things you can spawn, pick up and throw in SANDBOX: a blue barrel, and a red one that explodes.
// Every player's game lets them fall and roll by itself. One player at a time is the "driver" of an object: whoever touched it last.
// The driver's game says where it really is, and when a red one goes off.
// Messages, all named "obj": { k: "new", id, c: kind, p, q } | "take" { id, h: hand, g: how it is held } | "let" { id, p, q, v, a: armed } | "at" { id, p, q, v, s: lies still } | "boom" { id, p } | "gone" { id } | "all" { l: [[id, kind, p, q]] } (for newcomers).
import * as THREE from "three";
import { MAP_BOXES } from "./map.js";
import { closestOnBox, depenetrate } from "./locomotion.js";
import { BODY, hangFrom, liftTurn, packGrip, palmOf, unpackGrip } from "./hold.js";

export const OBJECTS = {
  MOST: 4,           // how many one player can have at a time; one more, and their oldest one disappears
  REACH: 0.17,       // VR: how close a palm must be to a barrel to grab it
  REACH_PC: 1.9,     // PC: how far away you can grab what you look at
  AIM_PC: 0.36,      // PC: and how far beside it you may look
  THROW: 1.35,       // a throw is this much faster than your hand
  THROW_PC: 9,       // metres per second
  FASTEST: 12,
  ARMED: 2.5,        // let go faster than this and a red barrel explodes when it hits something. Slower = just put down
  IMPACT: 1.2,       // how hard that hit must be, in metres per second
  PUSH: 2,           // how fast you push one away by walking into it, in metres per second
  NUDGE: [1.5, 0.45, 2.6], // one that flies into you faster than this gives you this share of its speed, but never more than that. It never knocks you over
  CHAIN: 2.4,        // red barrels this close to an explosion go off too...
  FUSE: 0.13         // ...this many seconds later
};
// Where a new one appears: beside its stand (map.js), a little above the floor.
const SPOTS = { blue: [45.95, 0.5, 17.1], red: [50.45, 0.5, 17.1] };
const RADIUS = 0.31, HALF = 0.45;     // as big as the ones on the map
const STEP = 1 / 160, GRAVITY = 9.8, NEAR = 1.9;

// It falls as two rings of small balls, plus two big ones in the middle that bump into other things.
const RING = 8, POINTS = [];
for (const y of [-1, 1]) for (let i = 0; i < RING; i++) { const a = (i / RING) * Math.PI * 2; POINTS.push([Math.cos(a) * (RADIUS - 0.045), y * (HALF - 0.05), Math.sin(a) * (RADIUS - 0.045), 0.05]); }
for (const y of [-0.16, 0.16]) POINTS.push([0, y, 0, RADIUS - 0.015]);
const PAIRS = [];
POINTS.forEach((p, i) => POINTS.forEach((r, k) => { if (k > i) PAIRS.push([i, k, Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2])]); }));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c = V(), d = V(), n = V(), q = new THREE.Quaternion(), basis = new THREE.Matrix4();
const round = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
const good = (l, count, most) => Array.isArray(l) && l.length === count && l.every((v) => Number.isFinite(v) && Math.abs(v) < most);

class Barrel {
  constructor(id, kind, mesh, pos, quat) {
    Object.assign(this, { id, kind, mesh, owner: id.split("-")[0], driver: id.split("-")[0], hold: null, armed: false, fresh: 0, awake: true, still: 0, rest: 0, sent: 0, age: 0, fuse: null, boxes: null, boxesAt: null, ghost: false, struck: 0 }); // ghost: I just let go of it, so it goes through me until it is clear of me. struck: seconds until it can hit me again
    this.box = { kind: "metal", clear: false, centre: { x: 0, y: 0, z: 0 }, half: { x: 0, y: 0, z: 0 }, min: {}, max: {}, drum: { u: { x: 0, y: 1, z: 0 }, r: RADIUS, h: HALF } }; // what players bump into
    this.now = POINTS.map(() => V()); this.old = POINTS.map(() => V());
    this.pos = V(); this.quat = new THREE.Quaternion(); this.shown = V(); this.hit = 0;
    this.place(pos, quat);
    this.shown.copy(pos);
  }
  place(pos, quat, v = null, spin = null) {
    this.pos.copy(pos); this.quat.copy(quat);
    POINTS.forEach((p, i) => {
      a.set(p[0], p[1], p[2]).applyQuaternion(quat);
      this.now[i].copy(a).add(pos); this.old[i].copy(this.now[i]);
      if (v) this.old[i].addScaledVector(v, -STEP);
      if (spin) this.old[i].addScaledVector(b.crossVectors(spin, a), -STEP);
    });
    this.wake();
  }
  wake() { this.awake = true; this.still = 0; }
  push(v) { for (const p of this.old) p.addScaledVector(v, -STEP); this.wake(); }
  speed(out = V()) { out.set(0, 0, 0); this.now.forEach((p, i) => out.add(p).sub(this.old[i])); return out.divideScalar(this.now.length * STEP); }
  frame() {
    a.set(0, 0, 0); b.set(0, 0, 0);
    for (let i = 0; i < RING; i++) { a.add(this.now[i]); b.add(this.now[i + RING]); }
    this.pos.copy(a).add(b).divideScalar(RING * 2);
    const up = c.subVectors(b, a).normalize(), out = d.addVectors(this.now[0], this.now[RING]).multiplyScalar(0.5).sub(this.pos); // towards the first ball of the rings
    out.addScaledVector(up, -out.dot(up)).normalize();
    this.quat.setFromRotationMatrix(basis.makeBasis(out, up, n.crossVectors(out, up)));
  }
  step() {
    this.hit = 0;
    if (!this.boxesAt || this.boxesAt.distanceTo(this.pos) > 0.6) {
      const at = this.boxesAt = this.pos.clone();
      this.boxes = MAP_BOXES.filter((x) => at.x > x.min.x - NEAR && at.x < x.max.x + NEAR && at.y > x.min.y - NEAR && at.y < x.max.y + NEAR && at.z > x.min.z - NEAR && at.z < x.max.z + NEAR);
    }
    this.now.forEach((p, i) => { a.subVectors(p, this.old[i]).multiplyScalar(0.9985); if (a.length() > 14 * STEP) a.setLength(14 * STEP); this.old[i].copy(p); p.add(a); p.y -= GRAVITY * STEP * STEP; });
    for (let k = 0; k < 4; k++) for (const [i, j, far] of PAIRS) {
      const p = this.now[i], r = this.now[j]; a.subVectors(r, p);
      const long = a.length() || 1; a.multiplyScalar((long - far) / long / 2); p.add(a); r.sub(a);
    }
    this.now.forEach((p, i) => {
      const out = depenetrate(p, POINTS[i][3], this.boxes);
      if (!out.normals.length) return;
      a.subVectors(p, this.old[i]);
      p.set(out.pos.x, out.pos.y, out.pos.z);
      for (const w of out.normals) {
        const into = -(a.x * w.x + a.y * w.y + a.z * w.z);
        if (into <= 0) continue;
        this.hit = Math.max(this.hit, into / STEP);
        const back = into / STEP > 1 ? into * 1.3 : into; // it bounces a little
        a.x += w.x * back; a.y += w.y * back; a.z += w.z * back;
      }
      this.old[i].copy(p).addScaledVector(a, -0.965);
    });
    this.frame();
  }
  // The same place as a box for walk.js and locomotion.js.
  solid() {
    const { x, y, z } = this.pos, u = a.set(0, 1, 0).applyQuaternion(this.quat), { box } = this;
    Object.assign(box.centre, { x, y, z }); Object.assign(box.drum.u, { x: u.x, y: u.y, z: u.z });
    for (const k of ["x", "y", "z"]) { box.half[k] = Math.abs(u[k]) * HALF + Math.sqrt(Math.max(0, 1 - u[k] * u[k])) * RADIUS; box.min[k] = box.centre[k] - box.half[k]; box.max[k] = box.centre[k] + box.half[k]; }
    return box;
  }
  balls() { return [this.now[RING * 2], this.now[RING * 2 + 1]]; }
}

// makeBarrel(kind): a new picture of one. me: { id, pose, able(): may I hold anything now?, busy(hand): is that hand full of gronk?, send(data), clear(a, b), here(), main(): the hand a PC player uses, -1 = none, nudge(v): gives me a push }.
// players(): [{ id, pose, size }] everybody else on this map. handsOf(id): the hands of a player. onBoom(p, by): it exploded, by = whose game said so. onGrab(hand).
export function createObjects({ scene, makeBarrel, me, players, handsOf, onBoom, onGrab = () => {} }) {
  const all = new Map(), mine = [null, null], pulled = [false, false], trail = [[], []];
  let count = 0;
  const say = (k, x, more = {}) => me.send({ k, id: x.id, ...more });
  const where = (x) => ({ p: round(x.pos), q: round(x.quat) });
  function add(id, kind, pos, quat) {
    remove(id);
    const x = new Barrel(id, kind, makeBarrel(kind), pos, quat);
    scene.add(x.mesh); all.set(id, x);
    return x;
  }
  function remove(id) {
    const x = all.get(id);
    if (!x) return;
    scene.remove(x.mesh); all.delete(id);
    for (const h of [0, 1]) if (mine[h] === x) mine[h] = null;
  }
  // The spot on a barrel nearest to a point, from its middle.
  function skin(x, point, out) {
    out.copy(point).sub(x.pos).applyQuaternion(q.copy(x.quat).invert());
    const flat = Math.hypot(out.x, out.z), k = flat > RADIUS ? RADIUS / flat : 1;
    return out.set(out.x * k, Math.min(HALF, Math.max(-HALF, out.y)), out.z * k);
  }
  const free = (x) => !x.hold && x.fuse === null;
  function near(palm) {
    let best = null, least = OBJECTS.REACH;
    for (const x of all.values()) {
      if (!free(x)) continue;
      const spot = skin(x, palm, V()), far = b.copy(spot).applyQuaternion(x.quat).add(x.pos).distanceTo(palm);
      if (far < least) { least = far; best = { x, spot }; }
    }
    return best;
  }
  function ahead(aim) {
    let best = null, least = OBJECTS.AIM_PC;
    const eye = me.pose.headPos;
    for (const x of all.values()) {
      if (!free(x)) continue;
      for (const y of [-0.26, 0, 0.26]) {
        b.set(0, y, 0).applyQuaternion(x.quat).add(x.pos).sub(eye);
        const along = b.dot(aim), beside = Math.sqrt(Math.max(0, b.lengthSq() - along * along)) - RADIUS;
        if (along < 0 || along > OBJECTS.REACH_PC || beside >= least || !me.clear(eye, x.pos)) continue;
        least = beside; best = { x, spot: skin(x, c.copy(x.pos).addScaledVector(aim, -RADIUS), V()) };
      }
    }
    return best;
  }
  function take(hand, { x, spot }, aim = null) {
    // On a PC it goes up above the head, lying on the palm: anywhere else you would see nothing but barrel.
    const turn = aim ? liftTurn(aim, hand) : me.pose.hands[hand].quat, lies = aim ? new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(-aim.x, -aim.z)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -Math.PI / 2)) : x.quat;
    const grip = { b: 1, u: 1, p: aim ? [RADIUS, 0, 0] : spot.toArray(), q: q.copy(turn).invert().multiply(lies).toArray(), z: null };
    x.hold = { by: me.id, hand, grip, time: 0 }; x.driver = me.id; x.armed = false;
    mine[hand] = x;
    say("take", x, { h: hand, g: packGrip(grip) });
    onGrab(hand);
  }
  // v: how fast it is let go.
  function letGo(hand, v) {
    const x = mine[hand];
    if (!x) return;
    mine[hand] = null; x.hold = null;
    const speed = v.length();
    if (speed > OBJECTS.FASTEST) v.setLength(OBJECTS.FASTEST);
    x.armed = x.kind === "red" && speed > OBJECTS.ARMED; x.fresh = 0; x.ghost = true;
    x.place(x.pos.clone(), x.quat.clone(), v, speed > 1 ? V(v.z, 0, -v.x).multiplyScalar(0.9) : null);
    say("let", x, { ...where(x), v: round(v), a: x.armed ? 1 : 0 });
  }
  const dropAll = () => { for (const h of [0, 1]) letGo(h, V()); };
  function throwOf(list) {
    if (list.length < 3) return V();
    const from = list[0], to = list.at(-1), time = list.slice(1).reduce((sum, [t]) => sum + t, 0) || 1;
    return V(to[1] - from[1], to[2] - from[2], to[3] - from[3]).multiplyScalar(OBJECTS.THROW / time);
  }
  // by: whose game decided it.
  function explode(x, by) {
    const at = x.pos.clone();
    remove(x.id);
    if (by === me.id) say("boom", x, { p: round(at) });
    for (const y of all.values()) {
      if (y.hold && !(y.kind === "red" && y.pos.distanceTo(at) < OBJECTS.CHAIN)) continue;
      const far = y.pos.distanceTo(at);
      if (y.kind === "red" && far < OBJECTS.CHAIN && y.fuse === null) { if (by === me.id) { y.driver = me.id; y.fuse = OBJECTS.FUSE * (0.7 + far * 0.35); } }
      if (far < 4 && !y.hold) { y.driver = by; y.push(a.subVectors(y.pos, at).setLength(7 * (1 - far / 4) + 1).add(b.set(0, 3 * (1 - far / 4), 0))); }
    }
    onBoom(at, by);
  }
  // Barrels bump into each other.
  function bumpAll(x) {
    for (const y of all.values()) {
      if (y === x || y.hold || (y.awake && y.id < x.id && !x.hold)) continue;
      if (x.pos.distanceTo(y.pos) > 1.1) continue;
      for (const p of x.balls()) for (const r of y.balls()) {
        a.subVectors(r, p); const far = a.length(), deep = RADIUS * 2 - far;
        if (deep <= 0.002 || far < 0.001) continue;
        a.divideScalar(far);
        const fast = Math.max(0, x.speed(b).dot(a) - y.speed(c).dot(a));
        if (fast > 0.3 || deep > 0.01) {
          const v = b.copy(a).multiplyScalar(fast * 0.6), half = a.multiplyScalar(deep * 0.5);
          x.now.forEach((s, i) => { s.sub(half); x.old[i].sub(half); s.addScaledVector(v, -STEP); });
          y.now.forEach((s, i) => { s.add(half); y.old[i].add(half); });
          y.driver = x.driver; y.push(v);
          x.hit = Math.max(x.hit, fast); y.hit = Math.max(y.hit, fast);
          if (y.armed && y.driver === me.id && fast > OBJECTS.IMPACT) x.hit = Math.max(x.hit, fast);
        }
      }
    }
  }
  // Has a thrown red barrel hit somebody? Only its driver asks.
  function hitsPlayer(x) {
    for (const { pose, size } of players()) for (const [px, py, pz, r] of BODY) {
      a.set(px, py, pz).multiplyScalar(size).applyQuaternion(pose.headQuat).add(pose.headPos);
      for (const p of x.balls()) if (p.distanceTo(a) < r * size + RADIUS) return true;
    }
    return false;
  }
  // Me and a barrel: walking into one pushes it away, and one that flies into me gives me a nudge. Nobody falls over.
  // It is as solid as a wall for me (see solids()), so touching is all it ever comes to.
  function meet(x, dt) {
    const { pose, size } = me.body(), box = x.solid(), parts = BODY.map(([px, py, pz, r]) => [a.set(px, py, pz).multiplyScalar(size).applyQuaternion(pose.headQuat).add(pose.headPos).clone(), r * size]);
    for (const hand of pose.hands) if (hand) parts.push([hand.pos, 0.07]);
    x.struck = Math.max(0, x.struck - dt);
    let gap = Infinity, away = null;
    for (const [spot, r] of parts) {
      const p = closestOnBox(spot, box), dx = p.x - spot.x, dy = p.y - spot.y, dz = p.z - spot.z, far = Math.hypot(dx, dy, dz);
      if (far - r >= gap) continue;
      gap = far - r; away = far > 0.001 ? { x: dx / far, y: dy / far, z: dz / far } : { x: 0, y: -1, z: 0 }; // from me to it
    }
    if (x.ghost) { if (gap > 0.06) x.ghost = false; return; }
    if (gap > 0.07) return;
    const its = x.speed(c), towards = -(its.x * away.x + its.y * away.y + its.z * away.z), [least, share, most] = OBJECTS.NUDGE;
    if (towards > least && !x.struck && !x.armed) {
      const v = Math.min(most, towards * share);
      x.struck = 0.3; x.driver = me.id; x.sent = 1;
      x.push(V(away.x, away.y, away.z).multiplyScalar(towards * 1.3)); // and it bounces off
      me.nudge({ x: -away.x * v, y: 0, z: -away.z * v });
      return;
    }
    const flat = Math.hypot(away.x, away.z);
    if (Math.abs(away.y) > 0.6 || flat < 0.01) return; // on top of it, or under it
    const want = Math.min(OBJECTS.PUSH, (0.07 - gap) * 30), now = (its.x * away.x + its.z * away.z) / flat;
    if (want > now + 0.05) { x.push(V(away.x, 0, away.z).multiplyScalar((want - now) / flat)); x.driver = me.id; }
  }

  return {
    all,
    // Every barrel near p that I can bump into.
    solids(p) { const list = []; for (const x of all.values()) if (!x.hold && !x.ghost && Math.hypot(x.pos.x - p.x, x.pos.y - p.y, x.pos.z - p.z) < 3) list.push(x.solid()); return list; },
    holding: (hand) => mine[hand] !== null,
    get full() { return Boolean(mine[0] || mine[1]); },
    dropAll,
    spawn(kind) {
      const own = [...all.values()].filter((x) => x.owner === me.id).sort((x, y) => y.age - x.age);
      while (own.length >= OBJECTS.MOST) { const old = own.find((x) => !x.hold) ?? own[0]; own.splice(own.indexOf(old), 1); say("gone", old); remove(old.id); }
      const pos = V(...SPOTS[kind]);
      while ([...all.values()].some((x) => Math.hypot(x.pos.x - pos.x, x.pos.z - pos.z) < 0.6 && Math.abs(x.pos.y - pos.y) < 0.88) && pos.y < 4.5) pos.y += 0.3; // on top of the last one
      const x = add(`${me.id}-${++count}`, kind, pos, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.random() * 6));
      say("new", x, { c: kind, ...where(x) });
      return x;
    },
    // Somebody new came in: show them what is mine.
    introduce() { const own = [...all.values()].filter((x) => x.owner === me.id); if (own.length) me.send({ k: "all", l: own.map((x) => [x.id, x.kind, round(x.pos), round(x.quat)]) }); },
    // A player left the room: their barrels go with them.
    left(id) { for (const x of [...all.values()]) if (x.owner === id) remove(x.id); else if (x.hold?.by === id) { x.hold = null; x.wake(); } else if (x.driver === id) x.driver = x.owner; },
    clear() { for (const id of [...all.keys()]) remove(id); },
    // What a click would do on a PC: "pick", "toss" or null.
    offer: (aim) => (!me.able() || me.main() < 0 ? null : mine[me.main()] ? "toss" : ahead(aim) ? "pick" : null),
    click(aim) {
      const main = me.main();
      if (main < 0) return;
      if (mine[main]) letGo(main, V(aim.x, aim.y, aim.z).multiplyScalar(OBJECTS.THROW_PC).add(V(0, 0.9, 0)));
      else if (me.able()) { const found = ahead(aim); if (found) take(main, found, aim); }
    },
    receive(data, from) {
      const x = all.get(data?.id), known = (l) => good(l, 3, 500), turn = (l) => good(l, 4, 1.1) && Math.hypot(...l) > 0.5;
      const create = (id, kind, p, r) => { if (typeof id === "string" && id.split("-")[0] === from && id.length < 40 && SPOTS[kind] && known(p) && turn(r) && [...all.values()].filter((y) => y.owner === from).length < OBJECTS.MOST + 1 && !all.has(id)) add(id, kind, V(...p), new THREE.Quaternion(...r).normalize()); };
      if (data?.k === "new") create(data.id, data.c, data.p, data.q);
      else if (data?.k === "all" && Array.isArray(data.l)) for (const l of data.l.slice(0, OBJECTS.MOST)) Array.isArray(l) && create(...l);
      if (!x) return;
      if (data.k === "take") {
        const grip = unpackGrip(data.g);
        if (!grip || (x.hold && x.hold.by < from && x.hold.by !== from)) return; // two at once: the same one wins everywhere
        for (const h of [0, 1]) if (mine[h] === x) mine[h] = null;
        x.hold = { by: from, hand: data.h === 0 ? 0 : 1, grip, time: 0 }; x.driver = from; x.armed = false;
      } else if ((data.k === "let" || data.k === "at") && known(data.p) && turn(data.q) && good(data.v, 3, 40)) {
        if (x.hold && x.hold.by !== from) return;
        if (data.k === "at" && (x.driver !== from && x.driver !== x.owner)) return;
        if (data.k === "let") { x.hold = null; x.armed = false; }
        x.driver = from;
        const v = V(...data.v);
        x.place(V(...data.p), new THREE.Quaternion(...data.q).normalize(), v, data.k === "let" && v.length() > 1 ? V(v.z, 0, -v.x).multiplyScalar(0.9) : null);
        if (data.s === 1) x.awake = false;
      } else if (data.k === "boom" && known(data.p)) { x.pos.set(...data.p); explode(x, from); }
      else if (data.k === "gone" && x.owner === from) remove(x.id);
    },
    // Once a frame. pulls: are the triggers down? null on a PC, where click() does it.
    update(dt, pulls, here) {
      if (!me.able()) dropAll();
      if (pulls) for (const i of [0, 1]) {
        const hand = me.pose.hands[i], list = trail[i];
        if (hand) { list.push([dt, hand.pos.x, hand.pos.y, hand.pos.z]); if (list.length > 7) list.shift(); } else list.length = 0;
        const pull = pulls[i] && !pulled[i], up = !pulls[i] && pulled[i];
        pulled[i] = pulls[i];
        if (pull && hand && !mine[i] && !me.busy(i) && me.able()) { const found = near(palmOf(hand, V())); if (found) take(i, found); }
        else if (up) letGo(i, throwOf(list));
      }
      for (const x of [...all.values()]) {
        if (!all.has(x.id)) continue;
        x.age += dt;
        if (x.fuse !== null && (x.fuse -= dt) <= 0) { explode(x, me.id); continue; }
        if (x.hold) {
          const hand = handsOf(x.hold.by)?.[x.hold.hand];
          x.hold.time += dt;
          if (hand) { const { pos, quat } = hangFrom(x.hold.grip, hand), k = 1 - Math.exp(-dt * (x.hold.time < 0.25 ? 14 : 40)); x.place(pos.lerpVectors(x.pos, pos, k), x.quat.clone().slerp(quat, k)); }
          else if (x.hold.by !== me.id && x.hold.time > 2) { x.hold = null; x.wake(); }
        } else if (x.awake || me.here()) {
          if (me.here() && x.pos.distanceTo(me.pose.headPos) < 2.2) meet(x, dt); else x.ghost = false;
          x.rest = Math.min(0.1, x.rest + dt);
          while (x.awake && x.rest > STEP) {
            x.rest -= STEP; x.fresh += STEP;
            x.step();
            bumpAll(x);
            if (x.armed && x.driver === me.id && ((x.hit > OBJECTS.IMPACT && x.fresh > 0.03) || hitsPlayer(x))) { explode(x, me.id); break; }
            const fast = Math.max(...x.now.map((p, i) => p.distanceTo(x.old[i]))) / STEP;
            x.still = fast < 0.1 ? x.still + STEP : 0;
            if (x.still > 0.5) { x.awake = false; x.armed = false; }
          }
          if (!all.has(x.id)) continue;
          if (x.pos.y < -12) { remove(x.id); continue; }
          if (x.driver === me.id && (x.sent += dt) > 0.2 && (x.awake || !x.told)) { x.sent = 0; x.told = !x.awake; say("at", x, { ...where(x), v: round(x.speed()), s: x.awake ? 0 : 1 }); }
          if (x.awake) x.told = false;
        }
        if (x.shown.distanceTo(x.pos) > 1 || x.hold) x.shown.copy(x.pos); else x.shown.lerp(x.pos, 1 - Math.exp(-dt * 30)); // small corrections from the driver are not seen as jumps
        x.mesh.position.copy(x.shown); x.mesh.quaternion.copy(x.quat); x.mesh.visible = here;
      }
    }
  };
}
