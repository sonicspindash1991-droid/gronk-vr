// Vigil, the stone angel in the pump room: its model, how it moves, and what it does.
// It is a statue as long as nobody has looked at it from close by. Whoever has is hunted: it sprints whenever nobody has it in sight, and stops dead,
// in the middle of whatever its arms were doing, the moment somebody does. When it has hold of somebody, looking no longer helps.
// Every pose is a formula of a few numbers (how far it has run, how close it is), so it freezes in exactly the same pose for every player.
//
// Online: one player's game moves it (the leader, see game.js) and sends "vigil". Everybody says for themselves whether they see it: "look".
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { Monkey, prepareModel } from "./monkey.js";
import { isSafe } from "./rictus_brain.js";
import { volume } from "./settings.js";
import { playSound } from "./sound.js";
import { retry } from "./retry.js";
import assets from "./assets.js";

// The numbers to tune. Metres and seconds.
export const VIGIL = {
  STONE: "#ffffff",     // the colour of the stone
  WHITER: 1.45,         // its texture is grey by itself: this much brighter
  HOME: { x: -17.5, y: -3, z: 46, yaw: 0 }, // where it stands: under a lamp, facing the hallway. yaw 0 = looks north
  SPEED: 9,             // how fast it sprints. A gronk on a PC runs 4.6
  START: 0.18,          // it is at full speed after this long
  CATCH: 1.0,           // this close, it has you
  REACH_UP: 1.9,        // a gronk whose head is higher than this above its floor is out of reach
  ARMS_OUT: 3.2,        // from this distance on it stretches its arms out
  ROOM: { x: [-29, -6], z: [36, 54] }, // it only starts to hunt somebody who looks at it from inside this room (map.js), so not somebody who peeks through the door
  WAKE: 12,             // or from this close, while it is somewhere else
  SEEN: 45,             // but once it is awake it also freezes for eyes that are this far away
  GIVE_UP: 6,           // nobody it can get to for this long: it is back in its place
  FORGET: 3,            // nobody left to hunt at all: the same, sooner
  SPARE: 4,             // after a kill it leaves that player alone this long
  STEP: { PITCH: 0.84, LOUD: 1.5 } // the sound of its hands: the players' own footstep, a little lower
};
// The kill, in seconds from the moment it has you.
export const NECK = {
  LIFT: 0.45,           // you hang in front of its face
  SPIN: [0.85, 1.08, 1.27, 1.5, 1.66, 1.9, 2.07, 2.3], // its head jerks on an eighth of a circle at each of these moments
  JERK: 0.07,           // how long one jerk takes
  SNAP: 2.75,           // your neck
  BLACK: 2.86,          // you see nothing any more
  DROP: 3.25,           // it lets the body fall
  END: 3.9              // you are back at the start
};
const STATES = ["still", "awake", "kill"];
const SIZE = 0.013;                                          // its file is in centimetres; like the players it is 1.3 times as big as it was modelled
const EYES = 1.2, AHEAD = 0.174, NECK_AHEAD = 0.016;         // where its eyes are when it stands, and its neck; measured from its middle on the floor
const RUN = { REACH: 0.36, DOWN: 0.4, LATE: 0.42 }, STRIDE = (2 * RUN.REACH) / RUN.DOWN; // metres in one full cycle, so the hands do not slide
const HOLD = { y: 1.14, z: -0.76 };                          // where the eyes of the gronk hang

let loading = null;
// Returns its model, or null when it could not be loaded: the game can do without it.
export const loadVigil = () => (loading ??= load());
async function load() {
  try {
    const manager = new THREE.LoadingManager(), textures = new Promise((done) => { manager.onLoad = manager.onError = done; });
    const model = prepareModel(await retry(() => new FBXLoader(manager).loadAsync(assets["Vigil.fbx"])));
    await textures; // they are inside the model file
    model.traverse((node) => { if (node.isMesh) for (const m of [node.material].flat()) { m.color.set("#ffffff"); m.specular?.set("#0a0a0a"); m.shininess = 8; m.transparent = false; m.opacity = 1; m.depthWrite = true; } }); // dull stone
    return model;
  } catch (error) {
    console.warn("Vigil could not be loaded", error);
    return null;
  }
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), SIDE = V(1, 0, 0), FRONT = V(0, 0, 1);
const { sin, cos, PI } = Math;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), clamp01 = (v) => clamp(v, 0, 1), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); }, between = (t, a, b) => ease((t - a) / (b - a));
const wrap = (a) => Math.atan2(sin(a), cos(a));

// How far its head has turned, t seconds into the kill: one full circle in eight jerks, each a little too far and back.
function spin(t) {
  const { SPIN, JERK } = NECK;
  let turn = 0, tilt = 0;
  SPIN.forEach((at, i) => {
    const u = (t - at) / JERK;
    if (u <= 0) return;
    turn += (PI / 4) * (ease(u) + (u > 1 ? 0.16 * Math.exp(-(u - 1) * 1.4) * cos((u - 1) * 3) : 0.16 * u * u));
    if (i < SPIN.length - 1) tilt = lerp(tilt, (i % 2 ? -1 : 1) * (0.1 + 0.05 * ((i * 7) % 3)), ease(u)); else tilt = lerp(tilt, 0, ease(u)); // the neck gives way a little to one side, then to the other
  });
  return { turn, tilt };
}
// How far the head of the gronk is twisted around, in radians.
export const twistAt = (t) => 1.85 * ease((t - NECK.SNAP) / 0.06);
// Where the eyes of the gronk are, t seconds after it was caught at `from`, seen from Vigil.
function heldAt(t, from, out) {
  const k = between(t, 0.08, NECK.LIFT);
  out.set(lerp(from.x, 0, k), lerp(from.y, HOLD.y, k), lerp(from.z, HOLD.z, k));
  if (t > NECK.SNAP) out.y -= 0.03 * between(t, NECK.SNAP, NECK.SNAP + 0.1);
  return out;
}

class Body {
  constructor(model, scene) {
    this.monkey = new Monkey(model, VIGIL.STONE, SIZE);
    for (const mesh of this.monkey.meshes) for (const m of [mesh.material].flat()) if (m.name === "Fur_ChangeColor") m.color.multiplyScalar(VIGIL.WHITER);
    this.monkey.group.name = "vigil"; this.monkey.group.visible = false;
    scene.add(this.monkey.group);
    this.pose = { headPos: V(), headQuat: Q(), bodyQuat: Q(), hands: [0, 1].map(() => ({ pos: V(), quat: Q(), curls: [0, 0, 0] })) };
    this.other = [0, 1].map(() => ({ pos: V(), quat: Q(), curls: [0, 0, 0] }));
  }
  // A hand. Everything is seen from Vigil: x = its right, y = up, -z = ahead. dir: where the fingers point; roll: 0 = palms towards each other, 1.5 = palm down. x and dir are given for the right hand.
  hand(out, i, [x, y, z], [fx, fy, fz], roll, curl) {
    const s = i ? 1 : -1;
    out.pos.set(x * s, y, z);
    out.quat.setFromUnitVectors(V(0, 0, -1), V(fx * s, fy, fz).normalize()).multiply(Q().setFromAxisAngle(FRONT, roll * s));
    out.curls = [curl * 0.7, curl, curl];
  }
  mixHand(i, k) { const h = this.pose.hands[i], o = this.other[i]; h.pos.lerp(o.pos, k); h.quat.slerp(o.quat, k); h.curls = h.curls.map((c, n) => lerp(c, o.curls[n], k)); }
  // self: see createVigil(). from: where the gronk was caught. floor(x, y, z): floor height or null.
  set(self, from, floor) {
    const { pose } = this, { run, reach, cycle } = self, a = cycle * 2 * PI, t = self.state === "kill" ? self.time : -1;
    const stand = t < 0 ? 1 - run : between(t, 0, 0.25), out = t < 0 ? reach * run : 0; // stand: 1 = upright
    // Body: upright, or thrown forward in a gallop.
    const lean = lerp(-0.74 - 0.16 * sin(a + 0.6) + 0.3 * out, -0.05, stand), sway = (0.12 * sin(a + 0.4)) * (1 - stand);
    pose.headPos.set(0.03 * sin(a) * (1 - stand), lerp(1.0 + 0.06 * sin(a + 3.4) + 0.1 * out, EYES, stand), lerp(-0.46, -AHEAD, stand));
    pose.bodyQuat.setFromEuler(new THREE.Euler(lean, sway, 0, "YXZ"));
    pose.headQuat.setFromEuler(new THREE.Euler(lerp(0.02 + 0.07 * sin(a), -0.06, stand), 0, lerp(0.1 * sin(a * 0.5), 0, stand), "YXZ"));
    for (const i of [0, 1]) {
      // Standing: on both arms, hands flat on the floor.
      this.hand(this.other[i], i, [0.37, 0.07, -0.1], [0.28, 0, -1], 1.45, 0.05);
      const u = (cycle + i * RUN.LATE) % 1, down = u < RUN.DOWN, k = down ? u / RUN.DOWN : (u - RUN.DOWN) / (1 - RUN.DOWN), heel = down ? ease((k - 0.55) / 0.45) : 1 - ease(k * 1.5);
      const z = down ? RUN.REACH - 2 * RUN.REACH * k : -RUN.REACH + 2 * RUN.REACH * ease(k), lift = down ? 0 : sin(PI * k) * 0.3;
      this.hand(pose.hands[i], i, [0.36, 0.07 + lift + heel * 0.15, -z - 0.2], [0.1, -0.05 - heel, -1 + heel * 0.6], 1.45, 0.1 + 0.4 * heel);
      if (stand > 0) this.mixHand(i, stand);
      if (out > 0) { this.hand(this.other[i], i, [0.2 + 0.05 * i, 1.02 - 0.16 * i, -1.12 - 0.12 * (1 - i)], [-0.12, 0.12, -1], 0.7, 0.35); this.mixHand(i, i ? out : out * 0.92); } // arms out: nearly there
    }
    const s = sin(self.yaw), c = cos(self.yaw), low = floor && t < 0 ? pose.hands.map((h) => { const x = self.x + h.pos.x * c + h.pos.z * s, f = h.pos.y < 0.5 ? floor(x, self.y, self.z + h.pos.z * c - h.pos.x * s) : null; return f === null ? 0 : f - self.y; }) : [0, 0];
    pose.hands.forEach((h, i) => { h.pos.y += low[i]; }); // on ramps the hands follow the floor
    if (t >= 0) this.kill(t, from);
    // Into the world.
    const turn = Q().setFromAxisAngle(UP, self.yaw), place = (v) => v.applyQuaternion(turn).add(V(self.x, self.y, self.z));
    place(pose.headPos); pose.headQuat.premultiply(turn); pose.bodyQuat.premultiply(turn);
    for (const h of pose.hands) { place(h.pos); h.quat.premultiply(turn); }
    this.monkey.setPose(pose);
  }
  kill(t, from) {
    const { pose } = this, { turn, tilt } = spin(t), held = heldAt(Math.min(t, NECK.DROP), from, V()), twist = twistAt(t) * 0.75, go = between(t, NECK.DROP, NECK.DROP + 0.4);
    // The head goes around its own neck.
    const q = Q().setFromAxisAngle(UP, turn).multiply(Q().setFromAxisAngle(FRONT, tilt)), low = -0.06 * between(t, NECK.LIFT, NECK.LIFT + 0.2);
    pose.headPos.set(0, 0, -(AHEAD - NECK_AHEAD)).applyQuaternion(q).add(V(0.12 * -tilt, EYES, -NECK_AHEAD));
    pose.headQuat.copy(q).multiply(Q().setFromAxisAngle(SIDE, low));
    for (const i of [0, 1]) { // on both sides of the gronk's jaw; at the end they wrench it around
      const angle = twist, x = (i ? 1 : -1) * 0.16, grip = V(x * cos(angle) + 0.12 * sin(angle), -0.12, -x * sin(angle) + 0.12 * cos(angle)).add(held);
      this.hand(this.other[i], i, [grip.x * (i ? 1 : -1), grip.y, grip.z], [-0.18, 0.12, -1], 0.1, 0.5);
      if (angle) this.other[i].quat.premultiply(Q().setFromAxisAngle(UP, angle * 0.8));
      this.mixHand(i, between(t, 0, 0.16) * (1 - go));
    }
  }
}

// nav: see nav.js. gateOpen(i): is gate i open? Callbacks: onCatch(id) it has somebody, onSnap(id) their neck breaks, onDrop(id) it lets go, onChange() something the others should hear about at once.
export function createVigil(scene, { model, nav, gateOpen, onCatch = () => {}, onSnap = () => {}, onDrop = () => {}, onChange = () => {} }) {
  if (!model) return null;
  const { HOME } = VIGIL, body = new Body(model, scene);
  // cycle: how far along its gallop, run: 0 = stands, 1 = runs, reach: how far its arms are out. Together they are its whole pose.
  const self = { state: "still", time: 0, x: HOME.x, y: HOME.y, z: HOME.z, yaw: HOME.yaw, cycle: 0, run: 0, reach: 0, moving: false, speed: 0, target: null };
  const marked = new Set(), spared = new Map(), eyes = new Map(); // who has looked at it from close by; who is left alone for now; id -> seconds since they last said that they see it
  const from = V(), out = V(), ball = new THREE.Sphere(V(), 0.2);
  const box = { kind: undefined, clear: false, far: true, centre: {}, half: {}, min: {}, max: {} }; // it is made of stone: nobody walks through it
  let went = false, way = null, think = 0, lost = 0, news = null, drawn = "", heard = true, foot = 0;

  function placeBox() {
    const solid = self.state !== "kill", [hx, hy, hz] = [0.27, 0.62, 0.27], y = solid ? self.y + hy : -90;
    Object.assign(box.centre, { x: self.x, y, z: self.z }); Object.assign(box.half, { x: hx, y: hy, z: hz });
    Object.assign(box.min, { x: self.x - hx, y: y - hy, z: self.z - hz }); Object.assign(box.max, { x: self.x + hx, y: y + hy, z: self.z + hz });
  }
  function enter(state, target = null) { Object.assign(self, { state, target, time: 0, moving: false, speed: 0 }); way = null; think = 0; lost = 0; if (state === "kill") catching = true; onChange(self); }
  let catching = false;
  function home() { Object.assign(self, { x: HOME.x, y: HOME.y, z: HOME.z, yaw: HOME.yaw, cycle: 0, run: 0, reach: 0 }); marked.clear(); enter("still"); }
  const free = ([x, y, z]) => { const a = { x: self.x, y: self.y + 0.9, z: self.z }, b = { x, y: y + 0.9, z }; return nav.sees(a, b) && !nav.gated(a, b); }; // no wall and no shut gate in between
  const inRoom = ({ x, z }) => x > VIGIL.ROOM.x[0] && x < VIGIL.ROOM.x[1] && z > VIGIL.ROOM.z[0] && z < VIGIL.ROOM.z[1];
  const flat = (p) => Math.hypot(p.x - self.x, p.z - self.z);

  // Where to go to get at somebody, and is that close enough?
  function footing(p, me) {
    const can = (n) => nav.linked(me, n, gateOpen), near = nav.nearest(p.x, p.y - 0.56, p.z, 0.95, VIGIL.REACH_UP, false, can);
    if (near >= 0 && !nav.gated({ x: nav.X(near), y: p.y, z: nav.Z(near) }, p) && p.y - nav.H(near) <= VIGIL.REACH_UP && p.y - nav.H(near) > -0.2) return { place: near, reach: true };
    return { place: nav.nearest(p.x, p.y - 0.56, p.z, 6, 9, false, can), reach: false };
  }
  // Moves along the way. Returns metres really moved.
  function go(dt) {
    let left = (self.speed = Math.min(VIGIL.SPEED, self.speed + (VIGIL.SPEED / VIGIL.START) * dt)) * dt, gone = 0;
    while (left > 0.0001 && way?.length) {
      const dx = nav.X(way[0]) - self.x, dz = nav.Z(way[0]) - self.z, d = Math.hypot(dx, dz), step = Math.min(left, d);
      if (d > 0.01) { self.x += (dx / d) * step; self.z += (dz / d) * step; self.yaw = wrap(self.yaw + clamp(wrap(Math.atan2(-dx, -dz) - self.yaw), -20 * dt, 20 * dt)); }
      left -= step; gone += step;
      if (d - step < 0.02) way.shift();
      self.y = nav.floor(self.x, self.y, self.z) ?? self.y;
    }
    return gone;
  }
  function hunt(dt, players) {
    const me = nav.standing(self.x, self.y, self.z, 1, 0.6, gateOpen), prey = players.filter((p) => marked.has(p.id) && !spared.has(p.id) && !isSafe(p.x, p.z)).sort((a, b) => flat(a) - flat(b));
    let goal = null;
    for (const p of prey) { const f = footing(p, me); if (f.reach) { goal = { p, ...f }; break; } goal ??= f.place >= 0 ? { p, ...f } : null; }
    if (!goal?.reach && (lost += dt) > (prey.length ? VIGIL.GIVE_UP : VIGIL.FORGET)) { home(); return; }
    if (!goal) { self.moving = false; return; }
    if (goal.reach) lost = 0;
    const { p, place, reach } = goal, caught = () => reach && flat(p) < VIGIL.CATCH && p.y - self.y < VIGIL.REACH_UP + 0.1 && p.y > self.y - 0.2 && nav.sees({ x: self.x, y: self.y + 1.1, z: self.z }, p) && !nav.gated({ x: self.x, y: self.y + 0.9, z: self.z }, p);
    if (caught()) { self.yaw = Math.atan2(self.x - p.x, self.z - p.z); marked.delete(p.id); enter("kill", p.id); return; }
    if ((think -= dt) <= 0 || !way?.length) {
      think = 0.12;
      way = nav.straight(self.x, self.y, self.z, place, gateOpen) ? [place] : nav.path(me, place, gateOpen);
      if (way) { let i = 0; while (i + 1 < way.length && i < 80 && nav.straight(self.x, self.y, self.z, way[i + 1], gateOpen)) i++; way.splice(0, i); } // straight to the furthest part it can get to
    }
    const gone = go(dt);
    self.moving = gone > 0.001;
    if (self.moving) stride(gone, dt, reach ? flat(p) : 99); else self.speed = 0;
    if (caught()) { self.yaw = Math.atan2(self.x - p.x, self.z - p.z); marked.delete(p.id); enter("kill", p.id); }
  }
  // The pose goes along with the distance it covers. far: metres to whoever it is after.
  function stride(gone, dt, far) {
    const was = self.cycle;
    self.cycle += gone / STRIDE;
    self.run = Math.min(1, self.run + dt / 0.16);
    self.reach = clamp(self.reach + clamp(ease((VIGIL.ARMS_OUT - far) / 1.6) - self.reach, -5 * dt, 6 * dt), 0, 1);
    for (const late of [0, RUN.LATE]) if (Math.floor(self.cycle + late) > Math.floor(was + late)) step();
  }
  function step() { foot = 1 - foot; if (heard) playSound(`concretestep${foot + 1}.wav`, { at: { x: self.x, y: self.y + 0.1, z: self.z }, pitch: VIGIL.STEP.PITCH + (Math.random() - 0.5) * 0.04, volume: volume("steps") * VIGIL.STEP.LOUD }); }
  const crack = (name, loud, pitch) => { if (heard) playSound(name, { at: toWorld(out.set(0, 1.15, -0.4)), pitch, volume: volume("monster") * loud }); };
  const toWorld = (v) => { const { x, z } = v, s = sin(self.yaw), c = cos(self.yaw); return v.set(self.x + x * c + z * s, self.y + v.y, self.z + z * c - x * s); };

  const packed = () => [self.x, self.y, self.z, self.yaw, self.cycle, self.run, self.reach, self.time].map((v) => Math.round(v * 1000) / 1000);
  const good = (p) => Array.isArray(p) && p.length === 8 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 1e5) && Math.abs(p[0]) < 500 && Math.abs(p[1]) < 100 && Math.abs(p[2]) < 500;
  const take = ([x, y, z, yaw, cycle, run, reach]) => Object.assign(self, { x, y, z, yaw, cycle: Math.max(0, cycle), run: clamp01(run), reach: clamp01(reach) });
  placeBox();

  return {
    self, box, body, marked,
    get seen() { return eyes.size > 0; },
    // The gronk it is holding: { id, time, eaten: dead already }, or null.
    get victim() { return self.state === "kill" ? { id: self.target, time: self.time, eaten: self.time >= NECK.SNAP } : null; },
    // Where the eyes of that gronk are, t seconds after it was caught.
    held: (t, target = V()) => toWorld(heldAt(t, from, target)),
    // Which way that gronk faces: towards Vigil.
    facing: () => Q().setFromAxisAngle(UP, self.yaw + PI),
    // Is any part of it in this picture (a THREE.Frustum), with nothing in front of it as seen from eye? What counts: eyes, chest, wings, halo and hands, each with a little room around it.
    inView(picture, eye) {
      const s = sin(self.yaw), c = cos(self.yaw), low = self.run > 0.5 ? 0.3 : 0;
      return [[0, 1.25, -low], [0, 0.75, 0], [0.42, 1.15, 0.35], [-0.42, 1.15, 0.35], [0.4, 1.6, 0.35], [-0.4, 1.6, 0.35], [0, 1.65, -low], [0.36, 0.12, -0.15], [-0.36, 0.12, -0.15], [0, 0.9, -0.6 * self.run]].some(([x, y, z]) => {
        ball.center.set(self.x + x * c + z * s, self.y + y, self.z + z * c - x * s);
        return picture.intersectsSphere(ball) && nav.sees(eye, ball.center);
      });
    },
    // Is somebody close enough to be hunted when they look at it?
    near: (p) => inRoom(p) || (!inRoom(self) && flat(p) < VIGIL.WAKE),
    // Somebody sees it, or no longer does. id "" is not needed: your own id works the same. where: how it looked to them at that moment (see pack().p), so it stops exactly where they saw it.
    // near: is this somebody it hunts from now on, because they are close enough?
    look(id, sees, where = null, near = false) {
      if (near) marked.add(id);
      if (!sees) { eyes.delete(id); return; }
      if (!eyes.size && self.state === "awake" && good(where) && Math.hypot(where[0] - self.x, where[2] - self.z) < 5 && free(where)) take(where);
      eyes.set(id, 0);
    },
    // players: [{ id, x, y, z }], every head on this map it may hunt. lead: does this page move it? visible: draw it? audible: is the listener on its map?
    update(dt, players, lead, visible, audible) {
      heard = audible;
      for (const [id, age] of eyes) if (age + dt > 4) eyes.delete(id); else eyes.set(id, age + dt); // not heard of for a while
      for (const [id, left] of spared) if (left <= dt) spared.delete(id); else spared.set(id, left - dt);
      for (const id of [...marked]) if (!players.some((p) => p.id === id)) marked.delete(id);
      const before = self.time;
      if (self.state === "kill") {
        self.time += dt;
        if (catching) { // remember where they were, seen from here
          catching = false;
          const p = players.find((q) => q.id === self.target), dx = (p?.x ?? self.x - sin(self.yaw)) - self.x, dz = (p?.z ?? self.z - cos(self.yaw)) - self.z, s = sin(self.yaw), c = cos(self.yaw);
          from.set(dx * c - dz * s, (p?.y ?? self.y + 0.6) - self.y, dx * s + dz * c);
          Object.assign(self, { run: 0, reach: 0 });
          onCatch(self.target);
        }
        const passed = (at) => before < at && self.time >= at;
        NECK.SPIN.forEach((at, i) => { if (passed(at)) crack("bone_crack.wav", 0.8 + 0.2 * (i % 2), [1, 0.9, 1.08, 0.86, 1.02, 0.94, 1.12, 0.82][i]); });
        if (passed(NECK.SNAP)) { crack("neck_snap.wav", 1.1, 1); onSnap(self.target); }
        if (passed(NECK.DROP)) onDrop(self.target);
        if (self.time >= NECK.END) { spared.set(self.target, VIGIL.SPARE); marked.delete(self.target); enter("awake"); }
      } else if (lead) {
        news = null;
        if (self.state === "still") { if (marked.size) enter("awake"); }
        else if (eyes.size) { self.moving = false; self.speed = 0; } // not a finger moves
        else hunt(dt, players);
        if (went !== self.moving) { went = self.moving; onChange(self); } // the others stop it at once too
      } else if (eyes.size) self.moving = false;
      else if (news) { // somebody else's game moves it
        news.age += dt;
        const ahead = news.moving && news.age < 0.1 ? VIGIL.SPEED * dt : 0, [x, y, z, yaw, , , reach] = news.p, k = 1 - Math.exp(-dt * 14);
        news.p[0] = x - sin(yaw) * ahead; news.p[2] = z - cos(yaw) * ahead;
        const dx = (news.p[0] - self.x) * k, dz = (news.p[2] - self.z) * k, gone = Math.hypot(dx, dz);
        self.x += dx; self.z += dz; self.yaw = wrap(self.yaw + wrap(yaw - self.yaw) * k);
        self.y = nav.floor(self.x, self.y + (y - self.y) * k, self.z) ?? y;
        self.moving = news.moving;
        if (gone > 0.002 && news.moving) { stride(gone, dt, 99); self.reach = reach; }
      }
      placeBox();
      body.monkey.group.visible = visible;
      const pose = self.state === "kill" ? "" : [self.x, self.y, self.z, self.yaw, self.cycle, self.run, self.reach].join();
      if (visible && (!pose || pose !== drawn)) { drawn = pose; body.set(self, from, nav.floor); } // a statue does not have to be worked out again
    },
    // ---- Online ----
    pack: () => ({ s: STATES.indexOf(self.state), p: packed(), m: self.moving ? 1 : 0, t: self.target }),
    copy(data) { // never trust what arrives
      if (!data || !STATES[data.s] || !good(data.p)) return;
      const state = STATES[data.s], target = typeof data.t === "string" ? data.t.slice(0, 40) : null, p = data.p, jump = Math.hypot(p[0] - self.x, p[2] - self.z) > 4;
      news = { p: [...p], moving: data.m === 1, age: 0 };
      if (state === "kill" || jump || state === "still") take(p);
      if (state === "still") for (const id of [...marked]) if (!eyes.has(id)) marked.delete(id);
      if (state !== self.state || (state === "kill" && target !== self.target)) { enter(state, target); self.time = state === "kill" ? clamp(p[7], 0, NECK.END) : 0; }
    },
    where: packed,
    reset() { eyes.clear(); spared.clear(); news = null; home(); }
  };
}
