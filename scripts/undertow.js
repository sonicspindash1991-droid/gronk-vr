// Undertow, the water monster of DON'T SPLASH: her model, and how she moves. When she attacks is in splash.js.
// Her model has the same bones and parts as a gronk, so she wears the same skeleton (monkey.js). Her textures are inside the model file.
// Everything is a formula of the time, so every player's game shows exactly the same attack without sending anything in between.
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { Monkey, prepareModel } from "./monkey.js";
import { retry } from "./retry.js";
import assets from "./assets.js";

export const UNDERTOW_FUR = "#3e5652"; // murky teal
const SIZE = 0.013;                    // her file is in centimetres; like the players she is 1.3 times as big as she was modelled

// An attack, in seconds from the moment she comes up. Before that she swims: see SWIM.
export const BITE = {
  GRAB: 0.24,    // her hands close around the gronk
  LIFT: 0.62,    // it is out of the water, in front of her face
  SNAP: 1.22,    // the face is gone
  WIND: 1.95,    // she has swung back as far as she goes
  THROW: 2.16,   // she lets go of it
  END: 2.75,     // the player who was caught is back in the lobby
  GONE: 3.3      // she is under water again
};
export const SWIM = { SPEED: 24, SHORTEST: 0.55, LONGEST: 1.8, DEEP: 1.0, LURK: 2.1 }; // metres per second; seconds an approach takes; how deep her eyes are; speed while nobody is in the water
const THROW_SPEED = [11.5, 25];         // how fast she throws: a wall far away needs more
const APART = 1.02;                    // from her middle to where the gronk fell in

// Returns her model, or null when it could not be loaded: the game can do without it.
let loading = null;
export const loadUndertow = () => (loading ??= load());
async function load() {
  try {
    const manager = new THREE.LoadingManager(), textures = new Promise((done) => { manager.onLoad = manager.onError = done; });
    const model = prepareModel(await retry(() => new FBXLoader(manager).loadAsync(assets["Undertow.fbx"])));
    await textures;
    return model;
  } catch (error) {
    console.warn("Undertow could not be loaded", error);
    return null;
  }
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), SIDE = V(1, 0, 0), FRONT = V(0, 0, 1);
const { sin, cos, PI } = Math;
const clamp01 = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); }, between = (t, a, b) => ease((t - a) / (b - a));
const shiver = (t) => (sin(t * 37) + sin(t * 53.3 + 1.3) + sin(t * 71.7 + 2.1)) / 3;
const wrap = (a) => Math.atan2(sin(a), cos(a)), yawOf = (d) => Math.atan2(-d.x, -d.z); // the yaw of somebody who looks along d

// ================= Where the gronk is during an attack =================
// attack: { x, z: where it fell in, y: the surface of the water, from: { x, z } where she was, dir: { x, z } the way she comes, out: { x, z } the way she throws, arrive: seconds until she is there }.
// How far she has turned away from the way she came, t seconds after she came up.
function swing({ dir, out }, t) {
  const whole = wrap(yawOf(out) - yawOf(dir)), side = whole < 0 ? 1 : -1; // winds up to the other side first
  return lerp(lerp(0, side * 0.85, between(t, BITE.SNAP + 0.42, BITE.WIND)), whole, clamp01((t - BITE.WIND) / (BITE.THROW - BITE.WIND)) ** 1.5);
}
// Her head shaking the face loose, in radians.
const tug = (t) => sin((t - BITE.SNAP) * 24) * 0.2 * between(t, BITE.SNAP + 0.06, BITE.SNAP + 0.14) * (1 - between(t, BITE.SNAP + 0.4, BITE.SNAP + 0.56));
// Where the eyes of the gronk are and how it hangs: { pos, quat }.
export function heldAt(attack, t, out = { pos: V(), quat: new THREE.Quaternion() }) {
  const yaw = yawOf(attack.dir) + swing(attack, t), lift = between(t, BITE.GRAB, BITE.LIFT), snap = between(t, BITE.SNAP - 0.1, BITE.SNAP), reach = between(t, BITE.WIND, BITE.THROW), look = lift * (1 - snap);
  const far = lerp(APART, 0.86, lift) - 0.16 * snap + 0.34 * reach, high = lerp(0.18, 1.0, lift) + 0.03 * sin(t * 9) * look + 0.3 * reach, shake = tug(t);
  out.pos.set(sin(shake) * 0.3, high, -far).applyAxisAngle(UP, yaw).add(V(attack.x - attack.dir.x * APART, attack.y, attack.z - attack.dir.z * APART));
  out.quat.setFromAxisAngle(UP, yaw + PI + shake * 1.3).multiply(new THREE.Quaternion().setFromAxisAngle(SIDE, 0.12 * snap - 0.5 * reach));
  return out;
}
// How fast it flies when she lets go. far: metres to the wall.
export function throwOf({ out }, far) { const speed = Math.min(THROW_SPEED[1], Math.max(THROW_SPEED[0], far / 1.05)); return { x: out.x * speed, y: Math.min(10, 5.9 * (far / speed) + 0.9 + 0.22 * Math.max(0, far - 12)), z: out.z * speed }; }

// ================= Her body =================
export class Undertow {
  constructor(model, scene) {
    this.body = new Monkey(model, UNDERTOW_FUR, SIZE);
    for (const mesh of this.body.meshes) for (const m of [mesh.material].flat()) {
      m.shininess = m.name === "Skin" ? 60 : 34; m.specular?.set("#2c3a3c");
      if (m.name === "Eyes") { m.emissiveMap = m.map; m.emissive?.set("#ffffff"); m.emissiveIntensity = 0.9; } // eyes and lure shine
      m.needsUpdate = true;
    }
    this.body.group.name = "undertow"; this.body.group.visible = false;
    scene.add(this.body.group);
    this.pose = { headPos: V(), headQuat: new THREE.Quaternion(), bodyQuat: new THREE.Quaternion(), hands: [0, 1].map(() => ({ pos: V(), quat: new THREE.Quaternion(), curls: [0.1, 0.1, 0.1] })) };
    this.attack = null; this.time = 0; this.clock = Math.random() * 9;
    this.at = V(); this.yaw = 0;   // where she is when she is not attacking
  }
  get visible() { return this.body.group.visible; }
  set visible(v) { this.body.group.visible = v; }
  // yaw, lean: the body; neck, tilt, turn: the head on top of that (radians, + = up, to her right shoulder, to her left).
  turnTo(yaw, lean, neck, tilt = 0, turn = 0) {
    const q = this.pose.bodyQuat.setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(SIDE, lean));
    this.pose.headQuat.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(neck, turn, tilt, "YXZ")));
    return q;
  }
  // A hand, seen from `from`, with the axes of a body turned by yaw. dir: where the fingers point, roll: turns the palm (0 = towards the other hand).
  hand(i, from, yaw, [x, y, z], [fx, fy, fz], roll = 0, curl = 0.15) {
    const h = this.pose.hands[i], s = i ? 1 : -1, d = V(fx * s, fy, fz).normalize();
    h.pos.set(x * s, y, z).applyAxisAngle(UP, yaw).add(from);
    h.quat.setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), d)).multiply(new THREE.Quaternion().setFromAxisAngle(FRONT, roll * s));
    h.curls[0] = h.curls[1] = h.curls[2] = curl;
  }
  // Swimming: flat in the water, arms pulling. fast: 0 = drifting, 1 = racing. y: the surface.
  swim(yaw, y, deep, fast) {
    const t = this.clock * lerp(2.2, 11, fast), wave = sin(t), { pose } = this;
    pose.headPos.copy(this.at).setY(y - deep + 0.05 * sin(t + 0.8));
    this.turnTo(yaw + wave * 0.1, -1.38 + 0.1 * sin(t * 1.0), 1.25 - 0.1 * wave, 0.1 * wave);
    this.body.setMouth(0.15 + 0.45 * fast);
    for (const i of [0, 1]) { // both arms at once: forward along the body, then a wide pull back
      const u = (t / (PI * 2) + i * lerp(0.5, 0.06, fast)) % 1, pull = ease(u / 0.6), back = u > 0.6 ? ease((u - 0.6) / 0.4) : 0, k = pull * (1 - back), wide = sin(PI * clamp01(u / 0.6));
      this.hand(i, pose.headPos, yaw, [0.3 + 0.75 * wide, -0.28 - 0.1 * wide, lerp(-0.85, 0.95, k)], [0.15 + 0.6 * wide, -0.1, lerp(-1, 0.7, k)], -0.9, 0.05);
    }
    this.body.setPose(pose);
  }
  // The attack, t seconds after she came up.
  bite(attack, t) {
    const { pose } = this, B = BITE, yaw = yawOf(attack.dir) + swing(attack, t), root = V(attack.x - attack.dir.x * APART, attack.y, attack.z - attack.dir.z * APART);
    const up = between(t, -0.08, B.GRAB + 0.04), lift = between(t, B.GRAB, B.LIFT), look = between(t, B.LIFT, B.LIFT + 0.16) * (1 - between(t, B.SNAP - 0.2, B.SNAP - 0.1)), open = between(t, B.LIFT + 0.12, B.SNAP - 0.12), snap = between(t, B.SNAP - 0.09, B.SNAP), off = between(t, B.SNAP + 0.1, B.SNAP + 0.5);
    const wind = between(t, B.SNAP + 0.42, B.WIND), heave = clamp01((t - B.WIND) / (B.THROW - B.WIND)), after = between(t, B.THROW, B.THROW + 0.3), dive = clamp01((t - B.THROW - 0.42) / (B.GONE - B.THROW - 0.42)), down = dive * dive, shake = shiver(t) * open * (1 - snap), loose = tug(t);
    const high = lerp(-1.25, 1.16, up) + 0.1 * sin(PI * clamp01(t / (B.GRAB + 0.1))) - 0.05 * wind + 0.1 * heave * (1 - after) + 0.03 * sin(t * 4) - 3.0 * down + 0.5 * sin(PI * dive) * (1 - dive), ahead = 0.1 + 0.42 * snap * (1 - off) - 0.12 * open * (1 - snap) - 0.12 * wind + 0.32 * heave - 0.2 * after + 1.5 * dive;
    pose.headPos.set(0, high, -ahead).applyAxisAngle(UP, yaw).add(root);
    this.turnTo(yaw, -0.12 + 0.16 * open * (1 - snap) - 0.34 * snap * (1 - off) + 0.1 * wind - 0.3 * heave * (1 - after) - 1.7 * ease(dive * 1.3), 0.1 + 0.34 * open * (1 - snap) - 0.12 * snap + 0.3 * wind * (1 - heave) - 0.5 * ease(dive * 1.6) + 0.35 * sin(PI * dive), 0.34 * look * cos((t - B.LIFT) * 5.5) + shake * 0.1, loose * 1.5 + shake * 0.06);
    const chew = t > B.SNAP + 0.5 && t < B.THROW + 0.4 ? Math.abs(sin((t - B.SNAP) * 13)) * 0.3 : 0;
    this.body.setMouth(lerp(lerp(0.35, 1, open), 0.02, snap) + chew + 0.6 * between(t, B.THROW, B.THROW + 0.12) * (1 - dive));
    const held = heldAt(attack, Math.min(t, B.THROW)), clasp = between(t, 0.02, B.GRAB), go = between(t, B.THROW, B.THROW + 0.12);
    for (const i of [0, 1]) {
      const from = V().copy(pose.headPos);
      this.hand(i, from, yaw, [lerp(0.95, 1.05, go), lerp(-0.1, -0.35 + 0.5 * dive, go), lerp(-0.35, -0.7 + 1.2 * dive, go)], [lerp(0.5, 0.7, go), lerp(0.7, 0.1 - dive, go), -0.8 + 1.2 * dive], 0.2, 0.02); // thrown wide open
      const wide = pose.hands[i].pos.clone(), turn = pose.hands[i].quat.clone();
      this.hand(i, held.pos, yaw + loose, [0.235, -0.3, 0.1], [-0.1, 0.06, -1], 0, 0.55 * clasp); // on both sides of its ribs
      const k = clasp * (1 - go);
      pose.hands[i].pos.lerpVectors(wide, pose.hands[i].pos, k); pose.hands[i].quat.slerpQuaternions(turn, pose.hands[i].quat, k);
    }
    this.body.setPose(pose);
  }
  start(attack) { this.attack = attack; this.time = 0; this.prey = null; }
  // Goes after somebody who swims. prey: { at: { x, z } where she is, near: 0 to 1, how close to catching them }, moved by splash.js; null = lets go.
  follow(prey) { this.prey = prey; if (prey) this.at.set(prey.at.x, 0, prey.at.z); }
  // One frame. lurk: { x, z, yaw }, where she swims while there is nobody to catch, or null for a second one that is only here for an attack. level: the surface.
  // Returns what just happened: "up", "snap", "throw", "dive" or null.
  update(dt, lurk, level) {
    this.clock += dt;
    const { attack, prey } = this;
    if (!attack && prey) {
      const dx = prey.at.x - this.at.x, dz = prey.at.z - this.at.z;
      if (Math.hypot(dx, dz) > 0.004) this.yaw += wrap(yawOf({ x: dx, z: dz }) - this.yaw) * (1 - Math.exp(-dt * 9));
      this.at.set(prey.at.x, 0, prey.at.z); this.visible = true;
      this.deep = lerp(this.deep ?? 2, 0.74, 1 - Math.exp(-dt * 5));
      this.swim(this.yaw, level, this.deep, 0.85);
      return null;
    }
    if (!attack) {
      if (!lurk) { this.visible = false; return null; }
      const k = 1 - Math.exp(-dt * 1.6); // after an attack she drifts back to her round
      this.at.lerp(V(lurk.x, 0, lurk.z), k); this.yaw += wrap(lurk.yaw - this.yaw) * (1 - Math.exp(-dt * 4));
      this.visible = true;
      this.deep = lerp(this.deep ?? 2, SWIM.DEEP, 1 - Math.exp(-dt * 0.8));
      this.swim(this.yaw, level, this.deep, 0);
      return null;
    }
    const before = this.time - attack.arrive, t = (this.time += dt) - attack.arrive, passed = (mark) => before < mark && t >= mark;
    this.visible = true;
    if (t < -0.08) { // racing there, just below the surface: her lure sticks out of the water
      const k = clamp01(this.time / (attack.arrive - 0.08)), go = k * k * (1.6 - 0.6 * k), end = { x: attack.x - attack.dir.x * APART, z: attack.z - attack.dir.z * APART };
      this.at.set(lerp(attack.from.x, end.x, go), 0, lerp(attack.from.z, end.z, go)); this.yaw = yawOf(attack.dir);
      this.swim(this.yaw, attack.y, lerp(0.72, 1.5, between(k, 0.72, 1)), 1);
      return null;
    }
    this.bite(attack, t);
    if (t >= BITE.GONE) {
      this.at.copy(this.pose.headPos); this.yaw = yawOf(attack.dir) + swing(attack, BITE.THROW); this.deep = 2.4;
      this.attack = null;
      return null;
    }
    return passed(-0.02) ? "up" : passed(BITE.SNAP) ? "snap" : passed(BITE.THROW) ? "throw" : passed(BITE.THROW + 0.75) ? "dive" : null;
  }
}
