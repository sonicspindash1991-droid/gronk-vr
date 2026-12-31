// What stays behind of a gronk that died in SANDBOX: a limp body that falls over and lies there, whole or in pieces.
// Rictus can pick the pieces up and pull them apart again: corpse_hands.js.
// It stays until that player dies again, or for LASTS seconds. Every player's game lets it fall by itself.
// An arm that came off is a piece of its own: it is listed as "player id:0" (left) or "player id:1" (right), also when that player is still alive.
import * as THREE from "three";
import { MAP_BOXES } from "./map.js";
import { waterAt } from "./splash_map.js";
import { depenetrate } from "./locomotion.js";
import { mergeGeometries } from "../vendor/buffer-geometry-utils.js";
import { ARM_L, HEAD, LIMB, SHOULDERS, TORSO as CHEST, follow, heldHand, limpHand, looseArm, pointing, shoulderGrip, shoulderOf, solve, spotAhead, spotNear } from "./hold.js";

export const LASTS = 120;       // seconds
export const KINDS = ["whole", "body", "head", "left", "right"];
const GRAVITY = 9.8, STEP = 1 / 80, ARM = 0.4, NEAR = 2.5;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c = V(), n = V(), q = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();

// The balls a piece falls with: [x, y, z, radius], measured from the eyes. The first three also say how it is turned.
const TORSO = [[-0.09, -0.26, 0.117, 0.1], [0.09, -0.26, 0.117, 0.1], [0, -0.45, 0.117, 0.108]];
const HALF = (s) => [[s * 0.075, -0.24, 0.075, 0.062], [s * 0.075, -0.24, 0.16, 0.062], [s * 0.075, -0.48, 0.117, 0.068]];
const SKULL = [[0, 0.09, 0.117, 0.09], [-0.075, -0.03, 0.06, 0.09], [0.075, -0.03, 0.06, 0.09], [0, -0.03, 0.19, 0.09]];
const STICK = (i) => { const { x, y, z } = SHOULDERS[i], s = i ? 1 : -1; return [[x, y, z, 0.05], [x + s * LIMB, y, z, 0.05], [x + (s * LIMB) / 2, y - 0.045, z, 0.045]]; };
const ARMS = ["arm-l", "arm-r"];
const SHAPES = { "arm-l": STICK(0), "arm-r": STICK(1), whole: [...TORSO, [0, 0.02, 0.115, 0.16]], body: TORSO, head: SKULL, left: HALF(-1), right: HALF(1) };
// Which pieces there are: mode 0 = whole, 1 = the head came off, 2 = torn in half. side: the side that was pulled away.
const piecesOf = (mode, side) => (mode === 1 ? ["body", "head"] : mode === 2 ? [side > 0 ? "left" : "right", side > 0 ? "right" : "left", "head"] : ["whole"]);

// What can still be pulled off: 1 = the head, 2 = one half from the other. Every piece with arms can also lose those (3).
const CAN = { whole: [1, 2], body: [2] };
// Which balls of a living gronk (BODY in hold.js) this piece still has, for grabbing it.
const KEEP = { "arm-l": () => false, "arm-r": () => false, whole: () => true, body: ([, , , , part]) => part === CHEST, head: ([, , , , part]) => part === HEAD, left: ([x, , , , part]) => part === CHEST && x <= 0, right: ([x, , , , part]) => part === CHEST && x >= 0 };

// Bits of bone that stick out where it was torn.
function bones(kind) {
  const parts = [], knob = (x, y, z, sx, sy, sz) => parts.push(new THREE.SphereGeometry(1, 9, 7).scale(sx, sy, sz).translate(x, y, z));
  if (kind === "face") { // what is left of the skull behind a face that was bitten off
    for (const s of [-1, 1]) { knob(s * 0.052, -0.052, 0.048, 0.02, 0.011, 0.014); knob(s * 0.066, 0.012, 0.052, 0.01, 0.024, 0.012); parts.push(new THREE.TorusGeometry(0.027, 0.0065, 6, 14).rotateX(0.1).translate(s * 0.034, 0.004, 0.045)); }
    for (let i = -3; i <= 3; i++) knob(i * 0.0135, -0.088 + Math.abs(i) * 0.002, 0.034 + Math.abs(i) * 0.004, 0.0055, 0.0095, 0.0055);
    return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  }
  if (kind === "head") for (let i = 0; i < 3; i++) knob(0.004 * i, -0.135 - i * 0.03, 0.117 + 0.006 * i, 0.024 - i * 0.002, 0.013, 0.022 - i * 0.002);
  else if (ARMS.includes(kind)) { const s = kind === "arm-r" ? 1 : -1; parts.push(new THREE.CapsuleGeometry(0.014, 0.05, 4, 9).rotateZ(Math.PI / 2).translate(s * 0.135, -0.2, 0.117)); knob(s * 0.108, -0.192, 0.117, 0.021, 0.02, 0.02); knob(s * 0.112, -0.212, 0.119, 0.017, 0.015, 0.017); }
  else if (kind === "body") for (let i = 0; i < 2; i++) knob(0, -0.118 + i * 0.027, 0.117, 0.025, 0.013, 0.023);
  else {
    const s = kind === "left" ? 1 : -1; // the torn side faces the other half
    for (let i = 0; i < 4; i++) for (const z of [0.045, 0.185]) { const y = -0.2 - i * 0.05; parts.push(new THREE.CapsuleGeometry(0.009, 0.05, 3, 7).rotateZ(Math.PI / 2 + (i % 2 ? 0.25 : -0.2)).translate(s * (0.02 + (i % 3) * 0.006), y, z)); }
    if (kind === "left") for (let i = 0; i < 9; i++) knob(s * 0.012, -0.17 - i * 0.035, 0.16, 0.022, 0.014, 0.02);
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
const boneShapes = new Map();
let boneSkin = null;
function boneMesh(kind) {
  if (!boneShapes.has(kind)) boneShapes.set(kind, bones(kind));
  boneSkin ??= new THREE.MeshPhongMaterial({ color: "#a3806a", specular: "#2a1a1a", shininess: 30 });
  return new THREE.Mesh(boneShapes.get(kind), boneSkin);
}

class Piece {
  // lost: which arms are gone, [left, right].
  constructor(kind, monkey, scene, lost = [false, false]) {
    Object.assign(this, { kind, monkey, scene, shape: SHAPES[kind], hold: null, awake: true, still: 0, rest: 0, boxes: null, boxesAt: null, limb: ARMS.indexOf(kind), twist: 0, pin: null, spiked: false, thrown: false, knock: null, lost: [Boolean(lost[0]), Boolean(lost[1])] });
    this.points = this.shape.map(() => ({ now: V(), old: V() }));
    this.arms = [0, 1].map((i) => (kind === "head" || this.limb >= 0 || lost[i] || (kind === "left" && i === 1) || (kind === "right" && i === 0) ? null : { now: V(), old: V() }));
    this.pairs = [];
    this.shape.forEach((p, i) => this.shape.forEach((r, k) => { if (k > i) this.pairs.push([i, k, Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2])]); }));
    this.pose = { headPos: V(), headQuat: new THREE.Quaternion(), hands: this.arms.map((arm, i) => (arm || i === this.limb ? { pos: V(), quat: new THREE.Quaternion(), curls: [0.2, 0.25, 0.3] } : null)) };
    this.middle = this.shape.reduce((sum, p) => sum.add(a.set(p[0], p[1], p[2])), V()).divideScalar(this.shape.length);
    this.bones = kind === "whole" ? null : boneMesh(kind);
    scene.add(monkey.group);
    if (this.bones) scene.add(this.bones);
    monkey.show({ head: kind === "whole" || kind === "head", torso: kind !== "head" && this.limb < 0 });
    monkey.damage?.tear(kind);
    this.scar();
  }
  // The front of the head was bitten off.
  loseFace() {
    this.faceless = true;
    this.monkey.damage?.bite();
    for (const name of ["Nose", "Eye_L", "Eye_R"]) this.monkey.missing.add(name);
    this.monkey.setHeadVisible(this.monkey.headVisible);
    this.bones = boneMesh("face"); this.scene.add(this.bones);
  }
  // Shows where its arms were.
  scar() { this.monkey.damage?.lose([this.lost[0] && this.kind !== "right" && this.kind !== "head", this.lost[1] && this.kind !== "left" && this.kind !== "head"]); }
  get can() { return [...(CAN[this.kind] ?? []), ...(this.arms.some(Boolean) ? [3] : [])]; }
  // Puts it somewhere at once. v: how fast it moves, spin: around which axis it turns (radians per second).
  place(pos, quat, v = V(), spin = null, hands = null) {
    this.points.forEach((p, i) => {
      a.fromArray(this.shape[i]).applyQuaternion(quat);
      p.now.copy(a).add(pos);
      b.copy(v); if (spin) b.add(c.crossVectors(spin, a));
      p.old.copy(p.now).addScaledVector(b, -STEP);
    });
    this.arms.forEach((arm, i) => {
      if (!arm) return;
      if (hands?.[i]) arm.now.copy(hands[i]); else if (hands !== undefined && !arm.set) arm.now.copy(SHOULDERS[i]).add(a.set(i ? 0.1 : -0.1, -0.34, -0.05)).applyQuaternion(quat).add(pos);
      arm.set = true;
      arm.old.copy(arm.now).addScaledVector(v, -STEP);
    });
    this.pose.headPos.copy(pos); this.pose.headQuat.copy(quat);
    this.awake = true; this.still = this.rest = 0;
  }
  // The turn and place that fit the balls.
  frame() {
    const basis = (p0, p1, p2, out) => { a.subVectors(p1, p0).normalize(); b.subVectors(p2, p0); n.crossVectors(a, b).normalize(); return out.makeBasis(a, c.crossVectors(n, a), n); };
    const [p, r, s] = this.points, rest = this.shape.map((x) => V(x[0], x[1], x[2]));
    basis(rest[0], rest[1], rest[2], m1); basis(p.now, r.now, s.now, m2);
    this.pose.headQuat.setFromRotationMatrix(m2.multiply(m1.transpose()));
    a.set(0, 0, 0); for (const x of this.points) a.add(x.now); a.divideScalar(this.points.length);
    this.pose.headPos.copy(a).sub(b.copy(this.middle).applyQuaternion(this.pose.headQuat));
  }
  // ropes: the arms it hangs by, arms: where those are held, see solve(): [{ palm, u } or null, ...].
  step(ropes = null, arms = ropes) {
    const g = GRAVITY * STEP * STEP, fall = (p, heavy = 1) => { a.subVectors(p.now, p.old).multiplyScalar(0.996); const most = (this.thrown ? 28 : 12) * STEP; if (a.length() > most) a.setLength(most); p.old.copy(p.now); p.now.add(a); p.now.y -= g * heavy;
      const deep = waterAt(p.now.x, p.now.z) - p.now.y; // it floats
      if (deep > 0) { p.now.y += g * heavy * Math.min(1.9, 0.4 + deep * 9); p.old.lerp(p.now, 0.045); } };
    this.points.forEach((p, i) => fall(p, ropes ? [0.8, 0.8, 1.9, 0.3][i] : 1)); // hanging by an arm, the hips are the heavy end
    for (let k = 0; k < 6; k++) {
      ropes?.forEach((rope, i) => { // the shoulder cannot get further from the hand than the arm is long
        if (!rope || !this.arms[i]) return;
        const near = this.kind === "left" || this.kind === "right" ? [0, 1] : [i];
        a.set(0, 0, 0); c.copy(SHOULDERS[i]);
        for (const x of near) { a.addScaledVector(this.points[x].now, 1 / near.length); c.addScaledVector(b.fromArray(this.shape[x]), -1 / near.length); }
        a.add(c.applyQuaternion(this.pose.headQuat)).sub(rope.palm);
        const long = rope.u * ARM, now = a.length();
        if (now > long) { a.multiplyScalar((now - long) / now); for (const x of near) this.points[x].now.sub(a); }
      });
      for (const [i, j, far] of this.pairs) {
        const p = this.points[i].now, r = this.points[j].now;
        a.subVectors(r, p); const now = a.length() || 1; a.multiplyScalar((now - far) / now / 2);
        p.add(a); r.sub(a);
      }
    }
    const bump = (p, radius) => {
      const out = depenetrate(p.now, radius, this.boxes);
      if (!out.normals.length) return;
      p.now.set(out.pos.x, out.pos.y, out.pos.z);
      a.subVectors(p.now, p.old);
      for (const w of out.normals) { const into = a.x * w.x + a.y * w.y + a.z * w.z; if (this.thrown && into < -4 * STEP) { this.knock = { at: p.now.clone(), n: { x: w.x, y: w.y, z: w.z } }; this.thrown = false; } a.x -= w.x * into; a.y -= w.y * into; a.z -= w.z * into; }
      p.old.copy(p.now).addScaledVector(a, -0.72); // slides on, but not far
    };
    this.points.forEach((p, i) => bump(p, this.shape[i][3]));
    this.frame();
    this.arms.forEach((arm, i) => {
      if (!arm) return;
      if (arms?.[i]) { arm.old.copy(arm.now); heldHand(shoulderOf(i, this.pose.headPos, this.pose.headQuat, null, b), arms[i], arm.now); return; }
      fall(arm);
      b.copy(SHOULDERS[i]).applyQuaternion(this.pose.headQuat).add(this.pose.headPos);
      a.subVectors(arm.now, b);
      if (a.length() > ARM) arm.now.copy(b).add(a.setLength(ARM)); else if (a.length() < 0.2) arm.now.copy(b).add(a.setLength(0.2));
      bump(arm, 0.05);
    });
  }
  // The head hangs on the rest of the body, turned by `twist` radians around the neck: the neck was broken (vigil.js).
  crooked() {
    const { headPos, headQuat } = this.pose, turn = q.setFromAxisAngle(a.set(0, 1, 0), this.twist).multiply(new THREE.Quaternion().setFromAxisAngle(b.set(0, 0, 1), this.twist * 0.16)), pose = { ...this.pose, bodyQuat: headQuat.clone(), headQuat: headQuat.clone().multiply(turn) };
    pose.headPos = c.set(0, 0, 0.117).sub(b.set(0, 0, 0.117).applyQuaternion(turn)).applyQuaternion(headQuat).add(headPos).clone();
    return pose;
  }
  // pull: how far it is being pulled apart, see solve(), or null.
  draw(pull = null) {
    this.pose.pull = pull;
    this.pose.hands.forEach((hand, i) => {
      if (!hand || i !== this.limb) return;
      a.set(i ? 1 : -1, 0, 0); // an arm by itself does not bend
      hand.quat.copy(this.pose.headQuat).multiply(pointing(a, q)); hand.pos.copy(SHOULDERS[i]).addScaledVector(a.set(i ? 1 : -1, 0, 0), LIMB).applyQuaternion(this.pose.headQuat).add(this.pose.headPos);
    });
    this.pose.hands.forEach((hand, i) => { if (hand && this.arms[i]) limpHand(hand, this.arms[i].now, shoulderOf(i, this.pose.headPos, this.pose.headQuat, pull, b)); });
    this.monkey.setPose(this.twist ? this.crooked() : this.pose);
    if (this.bones) { this.bones.position.copy(this.pose.headPos); this.bones.quaternion.copy(this.pose.headQuat); }
  }
  // The boxes it can bump into.
  nearby() {
    const at = this.pose.headPos;
    if (this.boxesAt && this.boxesAt.distanceTo(at) < 0.8) return;
    this.boxesAt = at.clone();
    this.boxes = MAP_BOXES.filter((x) => at.x > x.min.x - NEAR && at.x < x.max.x + NEAR && at.y > x.min.y - NEAR && at.y < x.max.y + NEAR && at.z > x.min.z - NEAR && at.z < x.max.z + NEAR);
  }
  // In the hands of Rictus. hold: { by, grips: [left, right], order, time }, the same as for a living gronk. Returns false when it was dropped.
  carried(dt, handsOf) {
    const { hold } = this, hands = handsOf(hold.by), now = hands ? solve(hold, hands) : null;
    hold.time += dt;
    if (!now || (!now.pos && now.rope < 0)) { // nobody there any more?
      if ((hold.lost = (hold.lost ?? 0) + dt) < 2) return true;
      this.hold = null; this.awake = true; this.still = this.rest = 0;
      return false;
    }
    hold.lost = 0;
    if (!now.pos) { // by an arm: it dangles
      this.nearby();
      this.rest += Math.min(dt, 0.1);
      while (this.rest > STEP) { this.rest -= STEP; this.step(now.ropes, now.arms); }
      this.draw(now.pull && this.can.includes(3) ? now.pull : null);
      return true;
    }
    const pull = now.pull && this.can.includes(now.pull.mode) ? now.pull : null, pos = this.pose.headPos.clone(), quat = this.pose.headQuat.clone();
    follow(now, pos, quat, dt, hold.time, 18);
    this.hang(pos, quat, dt, now.arms, pull);
    return true;
  }
  // Somebody has hold of it: only the arms swing. held: where the arms are held, see solve().
  hang(pos, quat, dt, held = [null, null], pull = null) {
    const arms = this.arms.map((arm) => arm?.now.clone() ?? null), old = this.arms.map((arm) => arm?.old.clone() ?? null);
    this.place(pos, quat, undefined, null, arms);
    this.arms.forEach((arm, i) => {
      if (!arm) return;
      arm.old.copy(old[i]);
      const shoulder = shoulderOf(i, pos, quat, pull);
      if (held[i]) { heldHand(shoulder, held[i], arm.now); arm.old.copy(arm.now); return; }
      for (let t = 0; t < dt; t += STEP) { // only the arms swing
        a.subVectors(arm.now, arm.old).multiplyScalar(0.97); if (a.length() > 9 * STEP) a.setLength(9 * STEP);
        arm.old.copy(arm.now); arm.now.add(a); arm.now.y -= GRAVITY * STEP * STEP;
        a.subVectors(arm.now, shoulder);
        if (a.length() > ARM) arm.now.copy(shoulder).add(a.setLength(ARM));
      }
    });
    this.draw(pull);
  }
  update(dt, handsOf) {
    if (this.pin) { this.hang(this.pin.pos, this.pin.quat, dt); return; }
    if (this.hold && this.carried(dt, handsOf)) return;
    if (!this.awake) return;
    this.nearby();
    this.rest += Math.min(dt, 0.1);
    while (this.rest > STEP) {
      this.rest -= STEP;
      this.step();
      const fast = Math.max(...[...this.points, ...this.arms.filter(Boolean)].map((p) => p.now.distanceTo(p.old))) / STEP;
      this.still = fast < 0.12 ? this.still + STEP : 0;
      if (this.still > 0.6) { this.awake = false; break; } // it lies still: nothing to work out any more
    }
    this.draw();
  }
  remove() {
    this.scene.remove(this.monkey.group);
    if (this.bones) this.scene.remove(this.bones);
    for (const mesh of this.monkey.meshes) for (const material of [mesh.material].flat()) material.dispose();
  }
}

// One hand of a hold with two, for a piece that has just come off.
const only = ({ by, grips }, hand) => (grips[hand] ? { by, grips: [0, 1].map((h) => (h === hand ? { ...grips[h], z: null } : null)), order: [hand], time: 0.4 } : null);

// makeBody(color): a new gronk that can show wounds. handsOf(id): the hands of a player, to hang the pieces from. jointsOf({ monkey, pose }, i): shoulder, elbow and wrist.
export function createCorpses({ scene, makeBody, handsOf, jointsOf }) {
  const all = new Map(); // player id -> { pieces, color, wounds, age }
  function remove(id) { all.get(id)?.pieces.forEach((p) => p.remove()); all.delete(id); }
  // An arm that came off. arm: 0 = left, 1 = right. start: where it is, hold: whose hand it is in, or null.
  function addArm(id, arm, { color, wounds = [], start, hold = null, age = 0 }) {
    const from = read(start), key = `${id}:${arm}`;
    if (!from) return;
    remove(key);
    const piece = new Piece(ARMS[arm], makeBody(color), scene);
    piece.monkey.damage?.set(wounds);
    piece.place(from.pos, from.quat, from.v, V(Math.random() - 0.5, 0, Math.random() - 0.5));
    piece.hold = hold; piece.draw();
    all.set(key, { pieces: [piece], color, wounds, age, old: false });
  }
  const good = (list, count, most) => Array.isArray(list) && list.length === count && list.every((v) => Number.isFinite(v) && Math.abs(v) < most);
  // From a message: { p: eyes, q: turn, v: speed }, or null when it makes no sense.
  function read(start) {
    if (!start || !good(start.p, 3, 500) || !good(start.q, 4, 1.1) || !good(start.v ?? [0, 0, 0], 3, 40) || Math.hypot(...start.q) < 0.5) return null;
    return { pos: V(...start.p), quat: new THREE.Quaternion(...start.q).normalize(), v: V(...(start.v ?? [0, 0, 0])) };
  }
  return {
    all, remove, read, addArm,
    clear() { for (const id of [...all.keys()]) remove(id); },
    // starts: where every piece begins; one is enough for all. hands: where the hands were, or null.
    // hold: null, or { by, hands: [which hand has piece 0, piece 1], grips }: the pieces stay in the hands that tore them off.
    // kinds: which pieces there are, instead of mode and side. faceless: its face was bitten off.
    // twist: how far its head is turned around, in radians: a broken neck.
    // lost: which arms were already gone, for every piece or a list with one for each.
    add(id, { color, wounds = [], lost = [false, false], losts = null, mode = 0, side = 1, kinds = piecesOf(mode, side), starts, hold = null, hands = null, age = 0, faceless = false, twist = 0 }) {
      const first = read(starts[0]);
      remove(id); // only one for each player
      for (const key of [`${id}:0`, `${id}:1`]) { const limb = all.get(key); if (limb?.old) remove(key); else if (limb) limb.old = true; } // and no arms from the life before
      if (!first) return;
      const pieces = kinds.map((kind, i) => new Piece(kind, makeBody(color), scene, losts?.[i] ?? lost));
      pieces.forEach((piece, i) => {
        piece.monkey.damage?.set(wounds);
        if (faceless && piece.kind === "whole") piece.loseFace();
        if (piece.kind === "whole") piece.twist = twist;
        const start = read(starts[i]) ?? first, apart = V();
        if (!starts[i] && mode) { // they come apart a little
          if (piece.kind === "head") apart.set(0, mode === 1 ? 0.3 : 0.06, 0); else if (mode === 2) apart.set(piece.kind === "left" ? -0.12 : 0.12, 0, 0);
        }
        const v = start.v.clone().add(a.copy(apart).multiplyScalar(4).applyQuaternion(start.quat)), speed = start.v.length();
        piece.place(apart.applyQuaternion(start.quat).add(start.pos), start.quat, v, speed > 0.5 ? V(start.v.z, 0, -start.v.x).multiplyScalar(1.2 + Math.random()) : V(Math.random() - 0.5, 0, Math.random() - 0.5), hands);
        if (hold && i < 2) piece.hold = only(hold, hold.hands[i]);
        piece.draw();
      });
      all.set(id, { pieces, color, wounds, age });
    },
    // A piece is pulled apart. hands: [the one that holds the body, the one that pulls]. The first new piece takes the old one's place in the list.
    // mode 3: only an arm comes off; side is which one then, 0 = left, 1 = right.
    rip(id, i, mode, side, hands) {
      const corpse = all.get(id), old = corpse?.pieces[i];
      if (!old?.can.includes(mode)) return;
      if (mode === 3) {
        const [keeps, pulls] = hands, grips = old.hold?.grips, reach = handsOf(old.hold?.by), { headPos: eyes, headQuat: turn } = old.pose;
        if (!old.arms[side] || !grips?.[pulls] || !reach?.[pulls]) return;
        const { start, grip } = looseArm(side, grips[pulls], reach[pulls], shoulderOf(side, eyes, turn, null), turn);
        old.lost[side] = true; old.arms[side] = old.pose.hands[side] = null; old.scar();
        const by = old.hold.by, rest = grips[keeps];
        old.hold = rest ? { by, grips: [0, 1].map((h) => (h !== keeps ? null : rest.b === ARM_L + side && reach[h] ? shoulderGrip(side, reach[h], turn) : { ...rest, z: null })), order: [keeps], time: 0.4 } : null;
        if (!old.hold) old.awake = true;
        old.draw();
        addArm(id.split(":")[0], side, { color: corpse.color, wounds: corpse.wounds, start, hold: { by, grips: [0, 1].map((h) => (h === pulls ? grip : null)), order: [pulls], time: 0.4 } });
        return;
      }
      const kinds = piecesOf(mode, side).filter((kind) => kind !== "head" || old.kind === "whole"), { headPos, headQuat, pull } = old.pose, arms = old.arms.map((arm) => arm?.now.clone() ?? null);
      const pieces = kinds.map((kind, n) => {
        const piece = new Piece(kind, makeBody(corpse.color), scene, old.lost), far = n === 0 ? 0 : n === 1 ? 1 : 0.5; // the head was halfway when the body was torn
        piece.monkey.damage?.set(corpse.wounds);
        const away = pull ? pull.v.clone().multiplyScalar(far).applyQuaternion(headQuat) : V();
        piece.place(away.clone().add(headPos), headQuat.clone(), away.multiplyScalar(2), V(Math.random() - 0.5, 0, Math.random() - 0.5), arms);
        if (n < 2 && old.hold) piece.hold = only(old.hold, hands[n]);
        piece.draw();
        return piece;
      });
      corpse.pieces[i] = pieces[0]; corpse.pieces.push(...pieces.slice(1));
      old.remove();
    },
    // The piece nearest to a palm, or the one a PC player looks at: { id, i, piece, spot }, or null. by: who wants it; the other hand of the same player may take hold too.
    pick({ palm = null, eye, aim, by, clear }) {
      let best = null;
      for (const [id, { pieces }] of all) pieces.forEach((piece, i) => {
        if (piece.hold && piece.hold.by !== by) return;
        const body = { pose: piece.pose, limb: piece.limb >= 0, keep: KEEP[piece.kind], joints: (k) => jointsOf(piece, k) }, spot = palm ? spotNear(body, palm) : spotAhead(body, eye, aim);
        if (spot && piece.limb >= 0) { spot.b = CHEST; spot.p = SHOULDERS[piece.limb].toArray(); spot.p[0] += (piece.limb ? 1 : -1) * LIMB * spot.u; spot.u = 1; } // it is held like a stick
        if (!spot || spot.far >= (best?.spot.far ?? Infinity) || (clear && !clear(eye, V(...spot.p).applyQuaternion(piece.pose.headQuat).add(piece.pose.headPos)))) return;
        if (spot.b === CHEST && (piece.kind === "left" || piece.kind === "right")) { const s = piece.kind === "left" ? -1 : 1; spot.p[0] = s * Math.max(0.03, s * spot.p[0]); } // there is nothing on the other side
        best = { id, i, piece, spot };
      });
      return best;
    },
    // A hand lets a piece go. Returns where it is, to tell the others.
    release(id, i, v) {
      const piece = all.get(id)?.pieces[i];
      if (!piece?.hold) return null;
      piece.hold = null;
      const { headPos: p, headQuat: r } = piece.pose, speed = V(v.x, v.y, v.z);
      piece.place(p.clone(), r.clone(), speed, V(speed.z, 0, -speed.x), piece.arms.map((arm) => arm?.now.clone() ?? null));
      const round = (l) => l.map((x) => Math.round(x * 1000) / 1000);
      return { p: round(p.toArray()), q: round(r.toArray()), v: round(speed.toArray()) };
    },
    // Somebody else let a piece go.
    dropped(id, i, start) {
      const piece = all.get(id)?.pieces[i], from = read(start);
      if (!piece || !from) return;
      piece.hold = null;
      piece.place(from.pos, from.quat, from.v, V(from.v.z, 0, -from.v.x), piece.arms.map((arm) => arm?.now.clone() ?? null));
    },
    // Something moves into them: they have to get out of its way.
    nudge({ min, max }) {
      for (const { pieces } of all.values()) for (const piece of pieces) {
        const { x, y, z } = piece.pose.headPos;
        if (x > min.x - 0.7 && x < max.x + 0.7 && z > min.z - 0.7 && z < max.z + 0.7 && y > min.y - 1.2 && y < max.y) { piece.awake = true; piece.still = 0; }
      }
    },
    // An explosion at p throws them about.
    blast(p, reach = 4) {
      for (const { pieces } of all.values()) for (const piece of pieces) {
        const away = V().subVectors(piece.pose.headPos, p), far = away.length();
        if (far > reach || piece.hold) continue;
        away.setLength(7 * (1 - far / reach)).add(V(0, 3 * (1 - far / reach), 0));
        for (const x of [...piece.points, ...piece.arms.filter(Boolean)]) x.old.addScaledVector(away, -STEP * (0.8 + Math.random() * 0.4));
        piece.awake = true; piece.still = 0;
      }
    },
    // For somebody who comes in later.
    pack(id) {
      const corpse = all.get(id), round = (l) => l.map((x) => Math.round(x * 1000) / 1000), at = ({ pose }) => ({ p: round(pose.headPos.toArray()), q: round(pose.headQuat.toArray()) });
      const x = [0, 1].filter((i) => all.has(`${id}:${i}`)).map((i) => { const limb = all.get(`${id}:${i}`); return { i, a: Math.round(limb.age), ...at(limb.pieces[0]) }; }); // loose arms
      if (!corpse && !x.length) return null;
      return { ...(corpse && { k: corpse.pieces.map((p) => p.kind), a: Math.round(corpse.age), r: corpse.pieces.map(at), o: corpse.pieces.map((p) => p.lost.map(Number)), ...(corpse.pieces[0].faceless && { f: 1 }), ...(corpse.pieces[0].twist && { n: 1 }) }), ...(x.length && { x }) };
    },
    // eyes, front: where the player looks from, so nothing behind their back is drawn. here(x): is that on the map the player is on?
    // onKnock(piece, { at, n }): a thrown body hit something hard.
    update(dt, eyes, front, here, onKnock = () => {}) {
      for (const [id, corpse] of [...all]) {
        if ((corpse.age += dt) > LASTS && !corpse.pieces.some((p) => p.hold)) { remove(id); continue; } // not out of somebody's hands
        for (const piece of corpse.pieces) {
          piece.update(dt, handsOf);
          if (piece.knock) { onKnock(piece, piece.knock); piece.knock = null; }
          a.subVectors(piece.pose.headPos, eyes);
          const far = a.length(), seen = here(piece.pose.headPos.x) && (far < 1.6 || a.dot(front) > -0.15 * far);
          piece.monkey.group.visible = seen; if (piece.bones) piece.bones.visible = seen;
        }
      }
    }
  };
}
