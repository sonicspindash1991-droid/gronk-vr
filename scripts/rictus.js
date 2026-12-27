// Rictus: his model, his five animations and his sounds. What he does and when is in rictus_brain.js.
// He has no legs, so he walks on his long arms. The animations are written as formulas instead of being stored in the
// model: that way his hands really land on ramps and floors, and he holds the actual gronk he caught.
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { prepareModel } from "./monkey.js";
import { createNav } from "./nav.js";
import { createBlood } from "./blood.js";
import { createBrain, isSafe, KILL, RICTUS } from "./rictus_brain.js";
import { volume } from "./settings.js";
import { retry } from "./retry.js";
import assets from "./assets.js";

const SCALE = 1.3;            // the same as the players', so he keeps the size he was modelled at
export const FUR = "#4e4e4e";
// Players who are Rictus wear the same model on the player skeleton (monkey.js), a bit smaller so he still fits through the map.
export const BIG = 1.25;                       // how much bigger than a gronk player: the body, the arms, and the height of the eyes
export const RICTUS_SIZE = SCALE * 0.01 * 0.785; // his file is in centimetres; 0.785 puts his eyes at 1.25 times the height of a gronk's
const UPPER = 0.36 * SCALE, LOWER = 0.38 * SCALE; // arm bones: shoulder to elbow, elbow to wrist
const PALM = 0.075;           // height of the wrist when the hand is flat on the floor
const FINGERS = [[0.75, 0.9, 0.7], [0.75, 0.9, 0.7], [0.35, 0.5, 0.4]]; // full curl of each joint: index, pinkie, thumb (radians)

// ================= A pose =================
// 32 numbers, so that two poses can be mixed. In metres and radians, seen from his own middle on the floor; z = straight ahead.
// shoulders x y z | body pitch yaw roll | head pitch yaw roll | mouth | how much the hands follow the floor | -
// then per hand: wrist x y z | direction of the fingers x y z | direction of the palm x y z | curl
const SIZE = 32;
const HAND = (i) => 12 + i * 10;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const between = (t, a, b) => ease((t - a) / (b - a));
const { sin, cos, PI, abs } = Math;
function body(o, x, y, z, pitch, yaw, roll) { o[0] = x; o[1] = y; o[2] = z; o[3] = pitch; o[4] = yaw; o[5] = roll; }
function head(o, pitch, yaw, roll, mouth) { o[6] = pitch; o[7] = yaw; o[8] = roll; o[9] = mouth; }
// i: 0 = left, 1 = right. x and the sideways directions are given for the left hand and mirrored for the right one.
function hand(o, i, [x, y, z], [fx, fy, fz], [px, py, pz], curl) {
  const s = i ? -1 : 1;
  o.set([x * s, y, z, fx * s, fy, fz, px * s, py, pz, curl], HAND(i));
}
// A quick shiver that never repeats exactly.
const shiver = (t, speed = 1) => (sin(t * 31 * speed) + sin(t * 47.3 * speed + 1.3) + sin(t * 71.7 * speed + 2.1)) / 3;

// ================= 1. Idle =================
// Stands on both arms, breathing. Now and then his head snaps to one side, as if he heard something.
function idle(o, t) {
  const breath = sin(t * 1.7), sway = sin(t * 0.6);
  const beat = t / 2.6, n = Math.floor(beat), turn = (k) => (abs(sin(k * 12.9898) * 43758.5453) % 1 - 0.5) * 2, snap = ease((beat - n) * 9);
  const yaw = lerp(turn(n), turn(n + 1), snap) * 0.62, tilt = lerp(turn(n + 40), turn(n + 41), snap) * 0.34;
  body(o, sway * 0.03, 0.93 + breath * 0.014, 0.05, 0.38 + breath * 0.025, sway * 0.05, sway * 0.03);
  head(o, 0.08 + breath * 0.03, yaw, tilt, 0.1 + 0.05 * breath);
  o[10] = 1;
  for (const i of [0, 1]) {
    const tap = Math.max(0, sin(t * 1.1 + i * 2.4) - 0.93) * 6; // drums his claws
    hand(o, i, [0.4, PALM + 0.02, 0.2 - i * 0.07], [0.22, -0.08, 1], [0, -1, -0.08], 0.12 + tap);
  }
}
// ================= 2. Walk =================
const WALK = { REACH: 0.33, DOWN: 0.6 }, WALK_LATE = 0.5, RUN_LATE = 0.3; // LATE: how far his right hand is ahead of his left in the cycle
export const WALK_STRIDE = (2 * WALK.REACH) / WALK.DOWN; // metres in one full cycle, so the hands never slide
// One arm's part of a step. u: 0-1 through the cycle. Returns [z, lift, heel]: heel = how far the wrist has rolled up onto the claws.
function step(u, { REACH, DOWN }, lift) {
  if (u < DOWN) { const k = u / DOWN; return [REACH - 2 * REACH * k, 0, ease((k - 0.55) / 0.45)]; }
  const k = (u - DOWN) / (1 - DOWN);
  return [-REACH + 2 * REACH * ease(k), sin(PI * k) * lift, 1 - ease(k * 1.5)];
}
function walk(o, cycle, t) {
  const a = cycle * 2 * PI;
  body(o, 0.05 * sin(a + 0.5), 0.9 - 0.025 * cos(a * 2 + 0.4), 0.1, 0.5 + 0.05 * sin(a * 2), 0.14 * sin(a), 0.09 * sin(a + 0.5));
  head(o, 0.1 + 0.05 * sin(a * 2 + 1), -0.1 * sin(a) + 0.28 * sin(t * 0.7), 0.13 * sin(a + 1.2), 0.12 + 0.05 * sin(t * 2));
  o[10] = 1;
  for (const i of [0, 1]) {
    const u = (cycle + i * WALK_LATE) % 1, [z, lift, heel] = step(u, WALK, 0.17);
    hand(o, i, [0.38, PALM + lift + heel * 0.13, z + 0.12], [0.12, -0.08 - heel * 0.85, 1 - heel * 0.35], [0, -1, -0.1 - heel * 0.8], 0.1 + heel * 0.2);
  }
}
// ================= 3. Run =================
// A gallop: both arms reach far ahead one just after the other, then he is thrown forward between them.
const RUN = { REACH: 0.44, DOWN: 0.4 };
export const RUN_STRIDE = (2 * RUN.REACH) / RUN.DOWN;
function run(o, cycle, t) {
  const a = cycle * 2 * PI;
  body(o, 0.04 * sin(a), 0.84 + 0.07 * sin(a + 3.4), 0.16 + 0.05 * sin(a), 0.72 + 0.2 * sin(a + 0.6), 0.16 * sin(a + 0.4), 0.1 * sin(a));
  head(o, -0.1 - 0.12 * sin(a + 0.6), -0.1 * sin(a + 0.4), 0.16 * sin(a * 0.5 + t), 0.62 + 0.3 * sin(a + 2.4));
  o[10] = 1;
  for (const i of [0, 1]) {
    const u = (cycle + i * RUN_LATE) % 1, [z, lift, heel] = step(u, RUN, 0.3);
    hand(o, i, [0.36, PALM + lift + heel * 0.16, z + 0.16], [0.1, -0.05 - heel * 1.1, 1 - heel * 0.6], [0, -1, -0.05 - heel], 0.05 + (lift > 0.02 ? 0.45 * heel : heel * 0.25));
  }
}
// ================= 4. Notice =================
// Freezes, jerks up tall with his head cocked, then leans in and roars.
function notice(o, t) {
  const up = between(t, 0.02, 0.2), roar = between(t, 0.36, 0.52), set = between(t, 0.88, 1.05), shake = shiver(t) * roar * (1 - set);
  body(o, shake * 0.012, 0.93 + 0.11 * up - 0.1 * roar - 0.06 * set, 0.05 - 0.04 * up + 0.1 * roar, 0.38 - 0.3 * up + 0.42 * roar, shake * 0.05, 0);
  head(o, 0.08 - 0.14 * up - 0.16 * roar + 0.1 * set, shake * 0.09, 0.38 * up * (1 - roar) + shake * 0.12, 0.1 + 0.12 * up + 0.78 * roar - 0.3 * set);
  o[10] = 1;
  for (const i of [0, 1]) {
    const x = 0.4 - 0.05 * up + 0.13 * roar, z = 0.2 - i * 0.07 - 0.02 * up + 0.12 * roar;
    hand(o, i, [x, PALM + 0.02 + 0.13 * up * (1 - roar), z], [0.22 + 0.3 * roar, -0.08 - 0.7 * up * (1 - roar), 1], [0, -1, -0.08 - 0.7 * up * (1 - roar)], 0.12 - 0.2 * roar);
  }
}
// ================= 5. Jumpscare =================
// Sits down on the floor, grabs the gronk with both hands, lifts it to his face, looks it over from both sides, opens wide and eats it.
const LOOK_AT = new THREE.Vector3(0, 0.9, 0.7), INTO = new THREE.Vector3(0, 0.77, 0.33); // where he holds the gronk's eyes: in front of his face, and in his mouth
// Where the gronk's eyes are, t seconds after he grabbed it at `from` (all in his own space).
export function heldAt(t, from, out) {
  const lift = between(t, KILL.GRAB, KILL.LIFT), look = between(t, KILL.LIFT, KILL.LOOK), open = between(t, KILL.LOOK, KILL.OPEN), eat = clamp01((t - KILL.OPEN) / (KILL.BITE - KILL.OPEN)) ** 1.6;
  out.lerpVectors(from, LOOK_AT, lift);
  out.x += 0.05 * sin((t - KILL.LIFT) * 5.2) * look * (1 - open);
  out.z -= 0.13 * look;
  out.y += 0.03 * open;
  if (t > KILL.GRAB && t < KILL.LIFT) out.y += 0.05 * sin((PI * (t - KILL.GRAB)) / (KILL.LIFT - KILL.GRAB));
  return out.lerp(INTO, eat);
}
const held = new THREE.Vector3();
function kill(o, t, from) {
  const { GRAB, LIFT, LOOK, OPEN, BITE, END } = KILL;
  const grab = between(t, 0, GRAB), sit = between(t, GRAB * 0.5, LIFT), open = between(t, LOOK, OPEN), bite = between(t, OPEN, BITE), chew = between(t, BITE, BITE + 0.12) * (1 - between(t, END - 0.35, END)), up = between(t, END - 0.45, END);
  const middle = (LIFT + LOOK) / 2, left = between(t, LIFT + 0.02, LIFT + 0.2) * (1 - between(t, middle, middle + 0.16)), right = between(t, middle, middle + 0.16) * (1 - open); // cocks his head one way, then the other
  const munch = abs(sin((t - BITE) * 11)) * chew, shake = shiver(t) * open * (1 - bite);
  body(o, 0, 0.93 - 0.31 * sit * (1 - up) + 0.05 * open - 0.06 * bite - 0.03 * munch, 0.12 * grab * (1 - sit) + 0.02 - 0.08 * open + 0.16 * bite * (1 - up), 0.4 + 0.15 * grab * (1 - sit) - 0.38 * sit - 0.2 * open + 0.34 * bite * (1 - up * 0.5) + 0.05 * munch, 0.1 * left - 0.1 * right, 0);
  head(o, 0.05 + 0.08 * (left + right) - 0.42 * open + 0.5 * bite - 0.35 * chew * (0.4 + 0.3 * munch), shake * 0.05 + 0.1 * right - 0.1 * left, 0.5 * left - 0.46 * right + shake * 0.08 + 0.12 * chew * sin(t * 7), 0.12 + 0.18 * grab + 0.12 * right + 0.72 * open - 0.95 * bite + 0.62 * munch);
  o[10] = 1 - grab + up;
  heldAt(t, from, held);
  for (const i of [0, 1]) {
    const s = i ? -1 : 1, lead = 1 - between(t, BITE, BITE + 0.25);
    const at = [held.x * s + 0.2, held.y - 0.27, held.z - 0.1]; // on either side of its ribs
    const rest = [0.3 + 0.1 * up, lerp(0.4 + 0.05 * munch, PALM + 0.02, up), 0.34 - 0.12 * up];   // afterwards, back to the floor
    const from0 = [0.4, PALM + 0.02, 0.2 - i * 0.07];
    const p = at.map((v, k) => lerp(lerp(from0[k], v, grab), rest[k], 1 - lead)), g = grab * (1 - up);
    hand(o, i, p, [lerp(0.22, -0.12, g), lerp(-0.08, 0.12, g), 1], [-g, -(1 - g), 0], lerp(0.12, lerp(-0.1, 0.48, between(t, GRAB * 0.7, GRAB + 0.08)) + 0.3 * (1 - lead), g));
  }
}

// ================= The skeleton =================
const Y = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), euler = new THREE.Euler(), basis = new THREE.Matrix4();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
const worldQuat = (bone) => bone.getWorldQuaternion(new THREE.Quaternion()), worldPos = (bone) => bone.getWorldPosition(new THREE.Vector3());
class Rig {
  constructor(model) {
    this.group = new THREE.Group();
    this.group.name = "rictus";
    this.model = model;
    this.group.add(model);
    this.group.updateMatrixWorld(true);
    // His file is in centimetres. Measure an arm bone instead of trusting that, so a new export in metres also works.
    const arm = ["upperarm_L", "lowerarm_L"].map((name) => worldPos(model.getObjectByName(name)));
    model.scale.multiplyScalar(UPPER / arm[0].distanceTo(arm[1]));
    this.group.updateMatrixWorld(true);
    this.bones = new Map(); this.meshes = []; this.mouths = [];
    model.traverse((node) => {
      if (node.isBone && node.parent?.name !== node.name) this.bones.set(node.name, { bone: node, pos: node.position.clone(), quat: node.quaternion.clone(), world: worldQuat(node), at: worldPos(node) });
      if (!node.isMesh) return;
      this.meshes.push(node);
      const index = node.morphTargetDictionary?.MouthOpen;
      if (index !== undefined) this.mouths.push([node, index]);
    });
    const get = (name) => { const b = this.bones.get(name); if (!b) throw new Error(`Rictus has no bone called ${name}`); return b; };
    this.spine = get("spine"); this.head = get("head");
    this.toSpine = this.spine.at.clone().sub(get("upperarm_L").at.clone().add(get("upperarm_R").at).multiplyScalar(0.5)); // from between the shoulders
    this.arms = ["L", "R"].map((side, i) => {
      const wrist = get(`hand_${side}`), palm = new THREE.Vector3(i ? -1 : 1, 0, 0).applyQuaternion(wrist.world), tips = Y.clone().applyQuaternion(wrist.world);
      const fingers = ["index", "pinkie", "thumb"].flatMap((name, f) => [1, 2, 3].map((n) => {
        const joint = get(`${name}${n}_${side}`), along = Y.clone().applyQuaternion(joint.world), axis = (f === 2 ? along : tips).clone().cross(palm).normalize();
        return { ...joint, axis: axis.applyQuaternion(joint.world.clone().invert()), angle: FINGERS[f][n - 1] };
      }));
      return { upper: get(`upperarm_${side}`), lower: get(`lowerarm_${side}`), wrist, fingers };
    });
  }
  turn(bone, quat) { bone.quaternion.copy(bone.parent.getWorldQuaternion(q2).invert().multiply(quat)); bone.updateWorldMatrix(false, true); }
  move(bone, pos) { bone.position.copy(bone.parent.worldToLocal(pos)); bone.updateWorldMatrix(false, true); }
  // Swing an arm bone from where its parent leaves it to point at a spot, without twisting it.
  aim({ bone, quat }, target) {
    const now = bone.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(quat), along = v1.copy(Y).applyQuaternion(now), want = v2.copy(target).sub(bone.getWorldPosition(v3)).normalize();
    this.turn(bone, q1.setFromUnitVectors(along, want).multiply(now));
  }
  // o: the pose. place: { x, y, z, yaw }. floor(x, y, z): floor height, or null.
  set(o, place, floor) {
    for (const { bone, pos, quat } of this.bones.values()) { bone.position.copy(pos); bone.quaternion.copy(quat); }
    this.group.position.set(0, 0, 0); this.group.quaternion.identity(); // posed around his own middle first, then put in place
    this.group.updateMatrixWorld(true);
    const lean = new THREE.Quaternion().setFromEuler(euler.set(o[3], o[4], o[5], "YXZ"));
    this.move(this.spine.bone, v1.copy(this.toSpine).applyQuaternion(lean).add(v2.set(o[0], o[1], o[2])));
    this.turn(this.spine.bone, lean.multiply(this.spine.world));
    this.turn(this.head.bone, new THREE.Quaternion().setFromEuler(euler.set(o[6], o[7], o[8], "YXZ")).multiply(this.head.world));
    const s = sin(place.yaw), c = cos(place.yaw);
    this.arms.forEach((arm, i) => {
      const k = HAND(i), wrist = new THREE.Vector3(o[k], o[k + 1], o[k + 2]);
      if (o[10] > 0.01) { // the floor under this hand
        const h = floor(place.x + wrist.x * c + wrist.z * s, place.y, place.z + wrist.z * c - wrist.x * s);
        if (h !== null) wrist.y += (h - place.y) * Math.min(1, o[10]);
      }
      const shoulder = arm.upper.bone.getWorldPosition(new THREE.Vector3()), dir = wrist.clone().sub(shoulder);
      const d = Math.min(Math.max(dir.length(), 0.2), (UPPER + LOWER) * 0.995);
      dir.normalize(); wrist.copy(shoulder).addScaledVector(dir, d);
      const along = (UPPER * UPPER - LOWER * LOWER + d * d) / (2 * d), bend = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
      const pole = v4.set(i ? -0.75 : 0.75, 0.1, -1); // elbows stick out and back
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const elbow = v5.copy(shoulder).addScaledVector(dir, along).addScaledVector(pole, bend);
      this.aim(arm.upper, elbow);
      this.aim(arm.lower, wrist);
      // The hand: fingers along f, palm towards p.
      const f = v1.set(o[k + 3], o[k + 4], o[k + 5]).normalize(), p = v2.set(o[k + 6], o[k + 7], o[k + 8]);
      p.addScaledVector(f, -p.dot(f)).normalize().multiplyScalar(i ? -1 : 1);
      const quat = new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(p, f, v3.crossVectors(p, f)));
      // The forearm takes up half of the wrist's twist, so the wrist does not pinch.
      const twist = arm.lower.bone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(quat);
      const angle = 2 * Math.atan2(twist.y * Math.sign(twist.w || 1), abs(twist.w));
      arm.lower.bone.quaternion.multiply(q1.setFromAxisAngle(Y, angle * 0.5));
      arm.lower.bone.updateWorldMatrix(false, true);
      this.move(arm.wrist.bone, wrist);
      this.turn(arm.wrist.bone, quat);
      for (const joint of arm.fingers) joint.bone.quaternion.copy(joint.quat).multiply(q1.setFromAxisAngle(joint.axis, joint.angle * o[k + 9]));
    });
    for (const [mesh, index] of this.mouths) mesh.morphTargetInfluences[index] = clamp01(o[9]);
    this.group.position.set(place.x, place.y, place.z);
    this.group.rotation.set(0, place.yaw, 0);
    this.group.updateMatrixWorld(true);
    for (const mesh of this.meshes) if (mesh.isSkinnedMesh) mesh.skeleton.update();
  }
}

// ================= Sounds =================
const SOUNDS = ["rictus_sound.wav", "basic_kill_1.wav", "basic_kill_2.wav", "basic_kill_3.wav", "rictus_step.wav", "punch.wav"];
// His footstep is one sound, played higher for his left hand and lower for his right.
const STEP = { PITCH: [1.07, 0.9], WALK: 0.36, RUN: 0.52 }; // WALK, RUN: how loud (while running two steps overlap: much more would crackle)
// context(): the page's AudioContext, or null while the browser does not allow sound yet.
function createSounds(context) {
  const files = new Map(SOUNDS.map((name) => [name, retry(async () => {
    const answer = await fetch(assets[name]);
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return answer.arrayBuffer();
  }).catch((error) => { console.warn("Rictus sound:", error); return null; })]));
  const ready = new Map();
  async function decode(name, ctx) {
    if (!ready.has(name)) { const file = await files.get(name); ready.set(name, file && await ctx.decodeAudioData(file.slice(0))); }
    return ready.get(name);
  }
  let warm = null;
  return {
    warm() { const ctx = context(); if (ctx && warm !== ctx) { warm = ctx; for (const name of SOUNDS) void decode(name, ctx).catch(() => {}); } },
    async play(name, at, { loud: LOUD = 1, pitch = 1 } = {}) {
      const ctx = context(), loud = volume("monster");
      if (!ctx || !loud) return;
      const buffer = await decode(name, ctx).catch(() => null);
      if (!buffer) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain(), panner = new PannerNode(ctx, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 3, rolloffFactor: 1, maxDistance: 80, positionX: at.x, positionY: at.y, positionZ: at.z });
      source.buffer = buffer; source.playbackRate.value = pitch; gain.gain.value = loud * LOUD;
      source.connect(gain).connect(panner).connect(ctx.destination);
      source.onended = () => panner.disconnect();
      source.start();
    }
  };
}

// Where the listener is. The game does this in voice.js; this one is for test.html.
export function setEars(context, position, quaternion) {
  const ears = context.listener, forward = v1.set(0, 0, -1).applyQuaternion(quaternion), up = v2.copy(Y).applyQuaternion(quaternion);
  if (!ears.positionX) { ears.setPosition(position.x, position.y, position.z); ears.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z); return; }
  ears.positionX.value = position.x; ears.positionY.value = position.y; ears.positionZ.value = position.z;
  ears.forwardX.value = forward.x; ears.forwardY.value = forward.y; ears.forwardZ.value = forward.z;
  ears.upX.value = up.x; ears.upY.value = up.y; ears.upZ.value = up.z;
}

export async function loadRictus() {
  const manager = new THREE.LoadingManager(), textures = new Promise((done) => { manager.onLoad = manager.onError = done; });
  const model = prepareModel(await retry(() => new FBXLoader(manager).loadAsync(assets["Rictus.fbx"])));
  await textures; // they are inside the model file
  model.traverse((node) => { if (node.isMesh) for (const m of [node.material].flat()) { m.side = THREE.DoubleSide; m.color.set(m.name === "Fur_ChangeColor" ? FUR : "#ffffff"); m.specular?.set("#0c0c0c"); } }); // fur and skin, not plastic
  return model;
}

// ================= Everything together =================
// gateOpen(i): is gate i open? context(): see createSounds. onCatch(id): he has just grabbed somebody.
// model: what loadRictus() returned, or the promise of it.
export async function createRictus(scene, { model, gateOpen, context, onCatch = () => {}, onState = () => {} }) {
  const rig = new Rig(clone(await model)), sounds = createSounds(context), nav = createNav(RICTUS.HOME, isSafe), blood = createBlood(scene, nav);
  scene.add(rig.group);

  const pose = new Float32Array(SIZE), target = new Float32Array(SIZE), before = new Float32Array(SIZE);
  const from = new THREE.Vector3(), caught = new THREE.Vector3(), mouth = new THREE.Vector3();
  let heard = true;
  const say = (name, at, how) => { if (heard) void sounds.play(name, at, how); };
  let clock = 0, mix = 1, mixTime = 0.25, cycle = 0, look = 0, tip = 0, moving = false, prey = null, bitten = false, waiting = false;
  const brain = createBrain(nav, { gateOpen, onState(self) {
    before.set(pose); mix = 0;
    mixTime = { notice: 0.08, kill: 0.1, run: 0.18 }[self.state] ?? 0.3;
    moving = false; bitten = false; waiting = self.state === "kill";
    if (self.state === "notice") say("rictus_sound.wav", mouthAt());
    onState(self);
  } });
  const { self } = brain;
  const mouthAt = () => mouth.set(self.x + sin(self.yaw) * 0.3, self.y + 1.05, self.z + cos(self.yaw) * 0.3).clone();
  const toWorld = (v) => { const { x, z } = v; return v.set(self.x + x * cos(self.yaw) + z * sin(self.yaw), self.y + v.y, self.z + z * cos(self.yaw) - x * sin(self.yaw)); };

  // The animation that goes with what he is doing right now.
  function animate(o, dt) {
    const t = self.time, stride = Math.max(0, self.gone - gone); gone = self.gone;
    if (self.state === "kill") return kill(o, t, from);
    if (self.state === "notice") return notice(o, t);
    const running = self.state === "run", goes = running ? self.speed > 0.35 : self.state === "walk" && self.speed > 0.12;
    if (goes !== moving) { moving = goes; before.set(pose); mix = 0; mixTime = 0.22; }
    const was = cycle;
    cycle += stride / (running ? RUN_STRIDE : WALK_STRIDE);
    if (goes) for (const i of [0, 1]) { // a hand comes down each time its own part of the cycle starts again
      const late = i * (running ? RUN_LATE : WALK_LATE);
      if (Math.floor(cycle + late) > Math.floor(was + late)) say("rictus_step.wav", { x: self.x, y: self.y + 0.1, z: self.z }, { loud: running ? STEP.RUN : STEP.WALK, pitch: STEP.PITCH[i] });
    }
    if (goes) running ? run(o, cycle, clock) : walk(o, cycle, clock);
    else { idle(o, running ? clock * 1.6 : clock); if (running) { o[9] = 0.45 + 0.25 * sin(clock * 9); o[7] *= 0.3; } } // run, but standing: you are out of reach
  }
  let gone = self.gone;

  return {
    brain, nav, rig, self, sounds, blood,
    animations: { idle, walk, run, notice, kill },
    // The gronk he is holding: { id, time, eaten }, or null.
    get victim() { return self.state === "kill" ? { id: self.target, time: self.time, eaten: self.time >= KILL.BITE } : null; },
    // Where the eyes of the gronk he caught are, t seconds after he grabbed it.
    held: (t, out = caught) => toWorld(heldAt(t, from, out)),
    // gronks: [{ id, x, y, z }], every head he can hunt. lead: does this page do the thinking (see rictus_brain.js)? visible: draw him? audible: is the listener on his map?
    update(dt, gronks, lead = true, visible = true, audible = true) {
      heard = audible;
      clock += dt;
      sounds.warm();
      if (lead) brain.update(dt, gronks); else brain.follow(dt);
      prey = gronks.find((g) => g.id === self.target) ?? null;
      if (waiting) { // just grabbed somebody: remember where they were, seen from him
        waiting = false;
        const dx = (prey?.x ?? self.x + sin(self.yaw)) - self.x, dz = (prey?.z ?? self.z + cos(self.yaw)) - self.z;
        from.set(dx * cos(self.yaw) - dz * sin(self.yaw), (prey?.y ?? self.y + 0.6) - self.y, dx * sin(self.yaw) + dz * cos(self.yaw));
        onCatch(self.target);
      }
      if (self.state === "kill" && !bitten && self.time >= KILL.BITE) {
        bitten = true;
        say(`basic_kill_${self.variant + 1}.wav`, mouthAt());
        blood.splash(toWorld(new THREE.Vector3(0, 0.75, 0.5)), nav.floor(self.x + sin(self.yaw) * 0.5, self.y, self.z + cos(self.yaw) * 0.5) ?? self.y);
      }
      blood.update(dt);
      // His face follows whoever he is after.
      const hunts = prey && (self.state === "run" || self.state === "notice"), flat = hunts ? Math.hypot(prey.x - self.x, prey.z - self.z) : 1;
      const wantLook = hunts && flat > 0.3 ? Math.atan2(prey.x - self.x, prey.z - self.z) - self.yaw : 0, wantTip = hunts ? -Math.atan2(prey.y - self.y - 1.15, Math.max(0.3, flat)) : 0, b = 1 - Math.exp(-dt * 12);
      look += (Math.min(1.1, Math.max(-1.1, Math.atan2(sin(wantLook), cos(wantLook)))) - look) * b;
      tip += (Math.min(0.6, Math.max(-0.95, wantTip)) - tip) * b;
      rig.group.visible = visible;
      animate(target, dt);
      target[7] += look; target[6] += tip;
      mix = Math.min(1, mix + dt / mixTime);
      const m = ease(mix);
      for (let i = 0; i < SIZE; i++) pose[i] = m < 1 ? lerp(before[i], target[i], m) : target[i];
      if (visible) rig.set(pose, self, nav.floor);
    }
  };
}
