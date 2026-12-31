// Splinter: the monster in the bunk room upstairs. He hunts like Rictus (the same brain, rictus_brain.js), but faster, and a shut door does not stop him: he breaks it down.
// His right arm is one long spike of bone. When he has you, his left hand holds you by the throat and the spike goes through your face. What he does after that is IMPALE below.
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { Monkey, prepareModel } from "./monkey.js";
import { createBrain } from "./rictus_brain.js";
import { volume } from "./settings.js";
import { playSound } from "./sound.js";
import { retry } from "./retry.js";
import assets from "./assets.js";

// The kill, in seconds from the moment he has you.
export const IMPALE = {
  GRAB: 0.2,     // his left hand is around your throat
  LIFT: 0.55,    // you hang in front of him
  AIM: 0.98,     // the spike points at your eyes
  STAB: 1.24,    // and goes in
  RIP: 1.98,     // he pulls the body off; the head stays on the spike
  LOOK: 2.4,     // he takes a look at it
  FLICK: 2.95,   // and shakes it off
  LAUGH: 3.25,   // splinter_laugh.wav
  BACK: 4.3,     // you are back at the start (it has been dark since STAB)
  END: 7.2       // he has finished laughing
};
// The numbers to tune. Metres and seconds. The ones Rictus has too are explained in rictus_brain.js.
export const SPLINTER = {
  FUR: "#1B2750",
  HOME: { x: -1, y: 1.5, z: 47 },                     // the dark half of the bunk room
  ROOM: { x: [-5.25, 3.25], y: [1, 5], z: [32, 51] }, // while nobody is in sight he stays in here
  WALK: 1.2, RUN: 5.3,                                // Rictus runs 4.4, a gronk on a PC 4.6
  SEE: 14, CONE: 62, EYES: 1.2, NOTICE: 0.7, REACH_UP: 1.6, HIGH: 4, LOST: 7, CATCH: 1.05, SAFE: 4,
  BREAKS: true,                                       // doors
  SMASH: { HITS: [0.36, 0.8], END: 1.0 },             // he hits a door at these moments; the last one breaks it
  END: IMPALE.END,
  STEP: { WALK: 0.4, RUN: 0.6 }                       // how loud his steps are
};

let loading = null;
// Returns his model, or null when it could not be loaded: the game can do without him.
export const loadSplinter = () => (loading ??= load());
async function load() {
  try {
    const manager = new THREE.LoadingManager(), textures = new Promise((done) => { manager.onLoad = manager.onError = done; });
    const model = prepareModel(await retry(() => new FBXLoader(manager).loadAsync(assets["Splinter.fbx"])));
    await textures; // they are inside the model file
    model.traverse((node) => { if (node.isMesh) for (const m of [node.material].flat()) { m.color.set("#ffffff"); m.specular?.set(m.name === "Eyes" ? "#5a5a5a" : "#101010"); m.shininess = m.name === "Eyes" ? 60 : 12; m.transparent = false; m.opacity = 1; m.depthWrite = true; } });
    return model;
  } catch (error) {
    console.warn("Splinter could not be loaded", error);
    return null;
  }
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), FRONT = V(0, 0, 1), AHEAD = V(0, 0, -1);
const { sin, cos, PI, abs } = Math;
const clamp01 = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const SIZE = 0.013;        // his file is in centimetres; like the players he is 1.3 times as big as he was modelled
const SPIKE = 0.637;       // from his right wrist to the point of the spike
const DEEP = 0.3;          // how far the point comes out behind your eyes

// ================= A pose =================
// 26 numbers, so that two poses can be mixed. Seen from his middle on the floor: x = his right, y = up, -z = ahead.
// eyes x y z | head pitch yaw roll | body pitch yaw roll | mouth | left hand: x y z, fingers x y z, roll, curl | spike: point x y z, wrist x y z, planted | does the left hand stand on the floor
// planted: 1 = the point stands on the floor and the arm follows from that, 0 = the wrist is where it says and the spike points at the point.
const pose = (eyes, head, body, mouth, hand, fingers, roll, curl, point, wrist = [0, 0, 0], planted = 1, stands = 1) => [...eyes, ...head, ...body, mouth, ...hand, ...fingers, roll, curl, ...point, ...wrist, planted, stands];
const mixed = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const PALM = 0.07, FLAT = [-0.25, 0, -1];

// Leaning on his hand and on the spike, breathing. Now and then his head twitches, and the point scratches over the floor.
function idle(t) {
  const breath = sin(t * 1.9), beat = t / 2.1, n = Math.floor(beat), turn = (k) => (abs(sin(k * 12.9898) * 43758.5453) % 1 - 0.5) * 2, snap = ease((beat - n) * 11);
  const yaw = lerp(turn(n), turn(n + 1), snap) * 0.55, roll = lerp(turn(n + 40), turn(n + 41), snap) * 0.42, scratch = Math.max(0, sin(t * 0.8)) * 0.07;
  return pose([0.02, 1.08 + breath * 0.012, -0.34], [-0.1 + breath * 0.03, yaw, roll], [-0.34 + breath * 0.02, -0.06, 0.05], 0.12 + breath * 0.08,
    [-0.42, PALM, -0.3], FLAT, 1.45, 0.1, [0.62 + scratch * sin(t * 9), 0.01, -0.95 + scratch * cos(t * 7)]);
}
// Walking and running are the same: the left hand and the spike take turns. LATE: how far the spike is behind the hand in the cycle.
const WALK = { REACH: 0.3, DOWN: 0.6, LATE: 0.5, LIFT: 0.16 }, RUN = { REACH: 0.5, DOWN: 0.4, LATE: 0.38, LIFT: 0.34 };
const strideOf = ({ REACH, DOWN }) => (2 * REACH) / DOWN; // metres in one full cycle, so nothing slides over the floor
function step(u, { REACH, DOWN, LIFT }) {
  u -= Math.floor(u);
  if (u < DOWN) { const k = u / DOWN; return [REACH - 2 * REACH * k, 0, ease((k - 0.55) / 0.45)]; }
  const k = (u - DOWN) / (1 - DOWN);
  return [-REACH + 2 * REACH * ease(k), sin(PI * k) * LIFT, 1 - ease(k * 1.5)];
}
function walk(cycle, t) {
  const a = cycle * 2 * PI, [z, lift, heel] = step(cycle, WALK), [tz, high] = step(cycle + WALK.LATE, WALK);
  return pose([0.05 * sin(a), 1.05 - 0.05 * abs(sin(a)), -0.38], [-0.02, 0.25 * sin(t * 0.8), 0.2 * sin(a + 0.8)], [-0.42, 0.14 * sin(a), 0.12 * sin(a)], 0.15,
    [-0.38, PALM + lift + heel * 0.13, -z - 0.26], [-0.12, -0.08 - heel * 0.85, -1 + heel * 0.35], 1.45, 0.1 + 0.2 * heel, [0.5, 0.01 + high, -tz - 0.72]);
}
function run(cycle, t) {
  const a = cycle * 2 * PI, [z, lift, heel] = step(cycle, RUN), [tz, high] = step(cycle + RUN.LATE, RUN);
  return pose([0.05 * sin(a), 0.98 + 0.07 * sin(a + 3.4), -0.52], [0.06 + 0.1 * sin(a), -0.08 * sin(a), 0.24 * sin(a * 0.5 + t * 0.7)], [-0.82 - 0.17 * sin(a + 0.6), 0.2 * sin(a + 0.4), 0.12 * sin(a)], 0.6 + 0.35 * sin(a * 0.5),
    [-0.36, PALM + lift + heel * 0.16, -z - 0.36], [-0.1, -0.05 - heel, -1 + heel * 0.6], 1.45, 0.1 + 0.4 * heel, [0.42, 0.01 + high, -tz - 0.86]);
}
// He goes tall, his neck cracks to one side, his grin opens, and the spike comes up and points at you.
function notice(t) {
  const up = ease(t / 0.14), aim = ease((t - 0.2) / 0.22), shake = (sin(t * 43) + sin(t * 67)) * 0.012 * aim;
  return mixed(idle(0), pose([0.02 + shake, 1.22, -0.2 - 0.12 * aim], [-0.12, shake * 3, 0.62 - 0.3 * aim], [-0.12 - 0.16 * aim, 0.22 * aim, 0.04], 0.2 + 0.8 * aim,
    [-0.44, PALM, -0.26], FLAT, 1.45, 0.1, [lerp(0.6, 0.12, aim), lerp(0.05, 1.02, aim), lerp(-0.95, -1.35, aim)], [0.52, lerp(0.5, 0.98, aim), lerp(-0.4, -0.72, aim)], 1 - aim), up);
}
// One picture after another. list: [[time, pose, sharp], ...]. sharp: gets there faster and faster, like a blow.
function through(list, t) {
  let i = 1;
  while (i < list.length - 1 && t > list[i][0]) i++;
  const [t0, a] = list[i - 1], [t1, b, sharp] = list[i], k = clamp01((t - t0) / (t1 - t0));
  return mixed(a, b, sharp ? k * k : ease(k));
}
// Two blows with the spike at the door in front of him.
const DRAWN = pose([0.06, 1.14, -0.2], [-0.1, 0.1, 0.2], [-0.1, -0.5, 0.1], 0.5, [-0.45, PALM, -0.34], FLAT, 1.45, 0.1, [0.62, 1.38, -0.35], [0.66, 1.2, 0.26], 0);
const STRUCK = pose([-0.04, 1.02, -0.5], [0.05, 0, -0.15], [-0.52, 0.5, 0], 1, [-0.45, PALM, -0.34], FLAT, 1.45, 0.1, [0.02, 0.95, -1.45], [0.14, 0.96, -0.82], 0);
function smash(t) {
  const [one, two] = SPLINTER.SMASH.HITS, stand = idle(0);
  return through([[0, stand], [one - 0.1, DRAWN], [one, STRUCK, true], [one + 0.07, STRUCK], [two - 0.1, DRAWN], [two, STRUCK, true], [two + 0.06, STRUCK], [SPLINTER.SMASH.END + 0.25, stand]], t);
}

// ================= The kill =================
const HOLD = V(-0.04, 1.14, -0.92), CHEST = V(-0.13, -0.4, 0.1), THROAT = V(-0.1, -0.15, 0.1); // where your eyes hang; where his hand is, from there
// Where the eyes of the gronk are, t seconds after he grabbed it at `from`.
function impaledAt(t, from, out) {
  const k = ease((t - IMPALE.GRAB * 0.6) / (IMPALE.LIFT - IMPALE.GRAB * 0.6));
  out.lerpVectors(from, HOLD, k);
  if (t > IMPALE.STAB) out.z -= 0.06 * ease((t - IMPALE.STAB) / 0.05); // the blow
  return out;
}
const at = V();
function kill(t, from) {
  const { GRAB, LIFT, AIM, STAB, RIP, LOOK, FLICK, LAUGH, END } = IMPALE;
  if (t >= LAUGH) return laugh(t - LAUGH, END - LAUGH);
  impaledAt(t, from, at);
  const e = [at.x, at.y, at.z], grip = (off) => e.map((v, i) => v + off.getComponent(i));
  const hold = (off, curl, point, wrist, planted, head, mouth, body = [-0.16, 0, 0], eyes = [0, 1.18, -0.26]) => pose(eyes, head, body, mouth, grip(off), [0.12, 0.05, -1], 0.1, curl, point, wrist, planted, 0);
  // The spike goes from his shoulder through your eyes.
  const line = V(e[0] - 0.3, e[1] - 0.92, e[2] + 0.02).normalize(), along = (far) => e.map((v, i) => v + line.getComponent(i) * far), rest = [0.6, 0.01, -0.85], IN = [along(DEEP), along(DEEP - SPIKE), 0];
  const grabs = hold(THROAT, 0.5, rest, rest, 1, [0, 0, 0.1], 0.5, [-0.4, 0, 0], [0, 1.05, -0.42]), lifts = hold(THROAT, 0.5, rest, rest, 1, [-0.05, 0, 0.3], 0.4);
  const aims = hold(THROAT, 0.5, e, [0.64, 1.34, 0.02], 0, [-0.05, 0, 0.42], 0.55, [-0.08, -0.34, 0.06]), draws = hold(THROAT, 0.55, e, [0.68, 1.36, 0.14], 0, [-0.02, 0, 0.5], 0.8, [-0.02, -0.5, 0.08]);
  const stabs = hold(THROAT, 0.55, ...IN, [0.06, 0, 0.1], 1, [-0.34, 0.26, 0], [0, 1.12, -0.36]), cocks = hold(THROAT, 0.55, ...IN, [0.02, 0.05, -0.45], 0.7, [-0.28, 0.2, 0], [0, 1.15, -0.32]);
  const lowers = hold(CHEST, 0.75, ...IN, [0.1, 0.05, -0.3], 0.6, [-0.3, 0.2, 0], [0, 1.13, -0.34]);
  const rips = pose([-0.05, 1.1, -0.3], [0, 0.1, 0.25], [-0.3, 0.5, 0.12], 1, [-0.72, 0.4, -0.5], [-0.4, -0.7, -0.6], 0.8, 0.6, ...IN, 0);
  const shows = pose([0, 1.16, -0.2], [0.02, -0.14, 0.4], [-0.12, 0.1, 0.05], 0.35, [-0.44, PALM + 0.02, -0.3], FLAT, 1.45, 0.15, [0.02, 1.5, -0.86], [0.42, 1.04, -0.6], 0, 0.7), other = shows.map((v, i) => (i === 5 ? -0.42 : i === 9 ? 0.75 : v));
  const raises = pose([-0.03, 1.14, -0.2], [0, 0, 0.1], [-0.1, 0.45, 0], 0.7, [-0.44, PALM, -0.3], FLAT, 1.45, 0.1, [-0.2, 1.62, -0.55], [0.26, 1.2, -0.48], 0);
  const shakes = pose([0.05, 1.06, -0.3], [0.05, -0.4, 0.1], [-0.3, -0.5, 0], 1, [-0.44, PALM, -0.3], FLAT, 1.45, 0.1, [1.2, 0.62, -0.62], [0.72, 0.9, -0.4], 0);
  return through([[0, idle(0)], [GRAB, grabs], [LIFT, lifts], [AIM, aims], [STAB - 0.07, draws], [STAB, stabs, true], [STAB + 0.14, stabs], [STAB + 0.4, cocks], [RIP - 0.13, lowers], [RIP, rips, true],
    [LOOK, shows], [(LOOK + FLICK) / 2, other], [FLICK - 0.12, raises], [FLICK, shakes, true], [LAUGH, idle(0)]], t);
}
// He throws his head back and shakes with it. Follows the loudness of splinter_laugh.wav: a burst, then smaller and smaller ones.
function laugh(t, long) {
  const on = ease(t / 0.35) * (1 - ease((t - long + 0.5) / 0.5)), big = on * (0.35 + 0.65 * Math.exp(-Math.max(0, t - 0.7) * 0.75)), ha = abs(sin(t * 9.4));
  return mixed(idle(t + 5), pose([0.02 * sin(t * 5), 1.19 + 0.035 * ha * big, -0.17], [0.62 + 0.14 * ha * big, 0.1 * sin(t * 3.1), 0.2 * sin(t * 2.3)], [0.06 - 0.12 * ha * big, 0.06 * sin(t * 4), 0], 0.4 + 0.6 * ha * (0.4 + 0.6 * big),
    [-0.44, PALM, -0.2], FLAT, 1.45, 0.1, [0.6, 0.01, -0.85]), on);
}

// ================= His body =================
class Body {
  constructor(model, scene) {
    this.monkey = new Monkey(model, SPLINTER.FUR, SIZE);
    this.monkey.group.name = "splinter"; this.monkey.group.visible = false;
    scene.add(this.monkey.group);
    this.pose = { headPos: V(), headQuat: Q(), bodyQuat: Q(), hands: [0, 1].map(() => ({ pos: V(), quat: Q(), curls: [0, 0, 0] })) };
    this.spike = { wrist: V(), dir: V(0, 0, -1) }; // in the world
  }
  // o: the pose, place: { x, y, z, yaw }, floor(x, y, z): floor height or null.
  set(o, place, floor) {
    const { pose: p, spike } = this, [left, right] = p.hands, turn = Q().setFromAxisAngle(UP, place.yaw + PI), world = (v) => v.applyQuaternion(turn).add(V(place.x, place.y, place.z));
    p.headPos.set(o[0], o[1], o[2]);
    p.headQuat.setFromEuler(new THREE.Euler(o[3], o[4], o[5], "YXZ")); p.bodyQuat.setFromEuler(new THREE.Euler(o[6], o[7], o[8], "YXZ"));
    const shoulder = V(0, -0.159, 0.165).applyQuaternion(p.headQuat).add(p.headPos).add(V(0.247, -0.163, 0.016).applyQuaternion(p.bodyQuat));
    const under = (v, much) => { if (much < 0.01) return 0; const w = world(v.clone()), h = floor(w.x, place.y, w.z); return h === null ? 0 : (h - place.y) * much; }; // on slopes
    left.pos.set(o[10], o[11], o[12]); left.pos.y += under(left.pos, o[25]);
    left.quat.setFromUnitVectors(AHEAD, V(o[13], o[14], o[15]).normalize()).multiply(Q().setFromAxisAngle(FRONT, -o[16]));
    left.curls = [o[17] * 0.8, o[17], o[17]];
    const point = V(o[18], o[19], o[20]), wrist = V(o[21], o[22], o[23]), planted = o[24];
    point.y += under(point, planted);
    if (planted > 0) wrist.lerp(shoulder.clone().sub(point).setLength(SPIKE).add(point), planted);
    const dir = point.sub(wrist).normalize(), back = dir.clone().negate(), side = V().crossVectors(UP, back);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0);
    side.normalize();
    right.pos.copy(wrist); right.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, V().crossVectors(back, side), back));
    spike.wrist.copy(world(wrist)); spike.dir.copy(dir).applyQuaternion(turn);
    world(p.headPos); p.headQuat.premultiply(turn); p.bodyQuat.premultiply(turn);
    for (const h of p.hands) { world(h.pos); h.quat.premultiply(turn); }
    this.monkey.setMouth(o[9]);
    this.monkey.setPose(p);
  }
}

// ================= Everything together =================
// nav: see nav.js. gateOpen(i): can he walk through gate i? blood: see blood.js.
// Callbacks: onCatch(id) he has somebody, onStab(id) they are dead, onRip(id) the body comes off, onFlick(id) and the head comes off the spike,
// onHit(i, dir) he hits gate i, onBreak(i, dir) it breaks (only on the page that leads), onState() something the others should hear about at once.
export function createSplinter(scene, { model, nav, gateOpen, blood, onCatch = () => {}, onStab = () => {}, onRip = () => {}, onFlick = () => {}, onHit = () => {}, onBreak = () => {}, onState = () => {} }) {
  if (!model) return null;
  const body = new Body(model, scene), from = V();
  let now = idle(0), before = now, mix = 1, mixTime = 0.25, clock = 0, cycle = 0, gone = 0, moving = false, waiting = false, heard = true, did = 0, look = 0, tip = 0;
  const say = (name, where, loud = 1, pitch = 1) => { if (heard) playSound(name, { at: { x: where.x, y: where.y, z: where.z }, pitch, volume: volume("monster") * loud }); };
  const brain = createBrain(nav, { cfg: SPLINTER, gateOpen, onState(self) {
    before = now; mix = 0; mixTime = { notice: 0.07, kill: 0.1, smash: 0.12, run: 0.16 }[self.state] ?? 0.3;
    moving = false; did = 0; waiting = self.state === "kill";
    if (self.state === "notice") say("bone_crack.wav", face(), 1, 0.9);
    onState(self);
  } });
  const { self } = brain;
  const toWorld = (v) => v.applyAxisAngle(UP, self.yaw + PI).add(V(self.x, self.y, self.z)), face = () => toWorld(V(0, 1.2, -0.3)), ahead = () => V(sin(self.yaw), 0, cos(self.yaw));

  function animate(dt) {
    const t = self.time, went = Math.max(0, self.gone - gone); gone = self.gone;
    if (self.state === "kill") return kill(t, from);
    if (self.state === "notice") return notice(t);
    if (self.state === "smash") return smash(t);
    const fast = self.state === "run", goes = fast ? self.speed > 0.35 : self.state === "walk" && self.speed > 0.12, way = fast ? RUN : WALK;
    if (goes !== moving) { moving = goes; before = now; mix = 0; mixTime = 0.2; }
    if (!goes) { const o = idle(fast ? clock * 1.8 : clock); if (fast) { o[9] = 0.6 + 0.3 * sin(clock * 9); o[4] *= 0.3; } return o; } // run, but standing: you are out of reach
    const was = cycle; cycle += went / strideOf(way);
    const lands = (late) => Math.floor(cycle + late) > Math.floor(was + late), loud = fast ? SPLINTER.STEP.RUN : SPLINTER.STEP.WALK;
    if (lands(0)) say("rictus_step.wav", self, loud, 1.12);
    if (lands(way.LATE)) say(`concretestep${1 + (Math.floor(cycle) % 2)}.wav`, self, loud * 1.5, 1.6); // the point of the spike
    return fast ? run(cycle, clock) : walk(cycle, clock);
  }
  function draw(dt, prey, visible) {
    const target = animate(dt), hunts = prey && (self.state === "run" || self.state === "notice"), flat = hunts ? Math.hypot(prey.x - self.x, prey.z - self.z) : 1, b = 1 - Math.exp(-dt * 12);
    // His face follows whoever he is after.
    const turn = hunts && flat > 0.3 ? Math.atan2(prey.x - self.x, prey.z - self.z) - self.yaw : 0, up = hunts ? Math.atan2(prey.y - self.y - 1.1, Math.max(0.3, flat)) : 0;
    look += (Math.min(1.1, Math.max(-1.1, Math.atan2(sin(turn), cos(turn)))) - look) * b; tip += (Math.min(0.9, Math.max(-0.7, up)) - tip) * b;
    target[4] += look; target[3] += tip;
    mix = Math.min(1, mix + dt / mixTime);
    now = mix < 1 ? mixed(before, target, ease(mix)) : target;
    body.monkey.group.visible = visible;
    if (visible || self.state === "kill") body.set(now, self, nav.floor);
  }

  return {
    brain, self, body,
    // The gronk he has: { id, time, eaten: dead already }, or null. Once it is back at the start it is no longer his.
    get victim() { return self.state === "kill" && self.time < IMPALE.BACK ? { id: self.target, time: self.time, eaten: self.time >= IMPALE.STAB } : null; },
    // Where the eyes of that gronk are, t seconds after it was caught.
    held: (t, out = V()) => toWorld(impaledAt(Math.min(t, IMPALE.RIP), from, out)),
    // Which way it faces: towards him.
    facing: () => Q().setFromAxisAngle(UP, self.yaw),
    // Where the eyes of whatever is stuck on the spike are, and how it is turned.
    stuck(pos, quat) {
      const { wrist, dir } = body.spike, side = V().crossVectors(UP, dir).normalize();
      pos.copy(wrist).addScaledVector(dir, SPIKE - DEEP);
      quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, V().crossVectors(dir, side), dir));
    },
    // gronks: [{ id, x, y, z }], every head he can hunt. lead: does this page do the thinking? visible: draw him? audible: is the listener on his map?
    update(dt, gronks, lead = true, visible = true, audible = true) {
      heard = audible; clock += dt;
      const state = self.state, was = self.time;
      if (lead) brain.update(dt, gronks); else brain.follow(dt);
      const prey = gronks.find((g) => g.id === self.target) ?? null, passed = (when) => self.state === state && was < when && self.time >= when;
      if (waiting) { // just grabbed somebody: remember where they were, seen from him
        waiting = false;
        if (prey) from.set(prey.x - self.x, prey.y - self.y, prey.z - self.z).applyAxisAngle(UP, -self.yaw - PI); else from.set(0, 0.6, -0.8);
        onCatch(self.target);
      }
      if (self.state === "smash") SPLINTER.SMASH.HITS.forEach((when, i, all) => {
        if (did !== i || self.time < when) return;
        did = i + 1;
        if (i < all.length - 1) { say("door_hit.wav", toWorld(V(0, 1, -0.9)), 1.1, 0.95 + Math.random() * 0.1); onHit(self.variant, ahead()); } else if (lead) onBreak(self.variant, ahead());
      });
      draw(dt, prey, visible);
      if (self.state !== "kill") return; // below: after he has been drawn, so everything is where it looks like it is
      const { STAB, RIP, FLICK, LAUGH } = IMPALE, id = self.target, eyes = toWorld(impaledAt(self.time, from, V())), ground = (v) => nav.floor(v.x, self.y, v.z, 1.5) ?? self.y;
      if (passed(STAB)) { say(`basic_kill_${self.variant + 1}.wav`, eyes, 1.1); blood.splash(eyes.clone().addScaledVector(ahead(), 0.12), ground(eyes)); onStab(id); }
      if (passed(RIP)) { const neck = eyes.clone().add(V(0, -0.14, 0)); say("neck_snap.wav", neck, 1, 0.92); say("basic_kill_2.wav", neck, 0.8, 0.86); blood.splash(neck, ground(neck), 0.7); onRip(id); }
      if (passed(FLICK)) { const { wrist, dir } = body.spike, p = wrist.clone().addScaledVector(dir, 0.4); say("basic_kill_3.wav", p, 0.45, 1.3); blood.splash(p, ground(p), 0.3); onFlick(id); }
      if (passed(LAUGH)) say("splinter_laugh.wav", face(), 1.6);
    },
    reset() { brain.reset(); }
  };
}
