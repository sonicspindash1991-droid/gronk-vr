// How a gronk hangs in the hands of Rictus: where he took hold of it, how it hangs there, and how far he is pulling it apart.
// Every player's game works this out by itself from the same few numbers (the grips), so everybody sees the same.
// "Body axes" are measured from the gronk's eyes, in metres: x = its right, y = up, z = its back.
import * as THREE from "three";

export const HOLD = {
  REACH: 0.24,       // how close Rictus's palm must be to the skin of a gronk to grab it
  REACH_PC: 2,       // on a PC: how far away he can grab what he looks at
  AIM_PC: 0.14,      // and how far beside it he may look
  PALM: 0.1,         // from his wrist to the middle of his palm
  ARM: 0.4,          // length of a gronk's hanging arm
  RIP_HEAD: 0.38,    // the cheese pull: how far the head must be pulled up before it comes off
  RIP_BODY: 0.44,    // and how far the two sides of the body before it tears in half
  SLACK: 0.03,       // the first bit does nothing
  PULL_PC: 1.3       // on a PC: how long R or T must be held to rip something apart, in seconds
};
export const HEAD = 0, TORSO = 1, ARM_L = 2; // parts; ARM_L + 1 is the right arm
// The body as balls: [x, y, z, radius, part].
export const BODY = [[0, 0.02, 0.11, 0.165, HEAD], [0, -0.24, 0.12, 0.15, TORSO], [0, -0.41, 0.12, 0.15, TORSO], [-0.17, -0.21, 0.12, 0.085, TORSO], [0.17, -0.21, 0.12, 0.085, TORSO]];
export const SHOULDERS = [-1, 1].map((s) => new THREE.Vector3(s * 0.169, -0.198, 0.117));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), q = Q(), m = new THREE.Matrix4(), ORIGIN = V(), UP = V(0, 1, 0), SIDE = V(1, 0, 0);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const palmOf = (hand, out = V()) => out.set(0, 0, -HOLD.PALM).applyQuaternion(hand.quat).add(hand.pos);
// A hand whose fingers point along `dir`.
export const pointing = (dir, out = Q()) => out.setFromRotationMatrix(m.lookAt(ORIGIN, dir, Math.abs(dir.y) > 0.95 * dir.length() ? SIDE : UP));

// How the hand of a PC player is about to turn when it takes hold of what they look at (desktop.js does not tilt it all the way).
export function aimTurn(aim) {
  const y = clamp(aim.y, -0.48, 0.64), flat = Math.hypot(aim.x, aim.z) || 1, k = Math.sqrt(1 - y * y) / flat;
  return pointing(V(aim.x * k, y, aim.z * k));
}
// ---- Where to take hold ----
// The part of a gronk nearest to a palm: { b: part, p: spot on the skin (body axes), u: how far along the arm, far }, or null.
export function spotNear(other, palm) {
  let best = null;
  const { headPos, headQuat } = other.pose, back = q.copy(headQuat).invert();
  for (const ball of BODY) {
    if (other.keep && !other.keep(ball)) continue; // a piece of a corpse does not have everything
    const [x, y, z, r, part] = ball;
    a.copy(palm).sub(headPos).applyQuaternion(back).sub(b.set(x, y, z)); // from the middle of the ball to the palm
    const far = a.length() - r;
    if (far < (best?.far ?? HOLD.REACH)) best = { b: part, p: a.setLength(Math.max(0.01, Math.min(a.length(), r * 0.9))).add(b).toArray(), u: 1, far };
  }
  for (const i of [0, 1]) {
    const line = other.joints(i);
    if (!line) continue;
    const long = [line[0].distanceTo(line[1]), line[1].distanceTo(line[2])];
    for (const k of [0, 1]) {
      a.subVectors(line[k + 1], line[k]);
      const t = clamp(b.subVectors(palm, line[k]).dot(a) / (a.lengthSq() || 1), 0, 1), far = b.copy(line[k]).addScaledVector(a, t).distanceTo(palm) - 0.055, u = (k ? long[0] + t * long[1] : t * long[0]) / (long[0] + long[1] || 1);
      if (u > 0.3 && far < (best?.far ?? HOLD.REACH)) best = { b: ARM_L + i, p: [0, 0, 0], u, far };
    }
  }
  return best;
}
// The same for a PC player who looks along `aim`. far: how far away it is.
export function spotAhead(other, eye, aim) {
  let best = null, least = HOLD.AIM_PC;
  const { headPos, headQuat } = other.pose, back = q.copy(headQuat).invert();
  for (const ball of BODY) {
    if (other.keep && !other.keep(ball)) continue;
    const [x, y, z, r, part] = ball;
    b.set(x, y, z).applyQuaternion(headQuat).add(headPos).sub(eye);
    const ahead = b.dot(aim), beside = Math.sqrt(Math.max(0, b.lengthSq() - ahead * ahead)) - r;
    if (ahead < 0 || ahead - r > HOLD.REACH_PC || beside >= least) continue;
    least = beside;
    a.copy(aim).multiplyScalar(ahead).sub(b).addScaledVector(aim, -r * 0.7); // the side that faces the player
    best = { b: part, p: a.setLength(Math.min(a.length(), r * 0.9)).applyQuaternion(back).add(c.set(x, y, z)).toArray(), u: 1, far: ahead - r };
  }
  for (const i of [0, 1]) {
    const line = other.joints(i);
    if (!line) continue;
    for (let n = 4; n <= 10; n++) { // a few spots along the arm
      const u = n / 10, k = u < 0.5 ? 0 : 1;
      b.lerpVectors(line[k], line[k + 1], (u - k * 0.5) * 2).sub(eye);
      const ahead = b.dot(aim), beside = Math.sqrt(Math.max(0, b.lengthSq() - ahead * ahead)) - 0.055;
      if (ahead < 0 || ahead > HOLD.REACH_PC || beside >= Math.min(least, 0.05)) continue;
      least = beside; best = { b: ARM_L + i, p: [0, 0, 0], u, far: ahead };
    }
  }
  return best;
}

// ---- Grips ----
// A grip: { b: part, p: spot, u: along the arm, q: how the body is turned, seen from the hand, z: where the hand was when the pulling began, or null }.
export const gripOf = (spot, hand, headQuat) => ({ b: spot.b, p: spot.p, u: spot.u, q: q.copy(hand.quat).invert().multiply(headQuat).toArray(), z: null });
const round = (v) => Math.round(v * 1000) / 1000;
export const packGrip = (g) => (g ? [g.b, round(g.u), ...g.p.map(round), ...g.q.map(round), ...(g.z ?? []).map(round)] : 0);
export function unpackGrip(l) {
  if (!Array.isArray(l) || (l.length !== 9 && l.length !== 12) || !l.every((v) => Number.isFinite(v) && Math.abs(v) < 4) || ![0, 1, 2, 3].includes(l[0])) return null;
  const length = Math.hypot(...l.slice(5, 9));
  if (length < 0.5) return null;
  return { b: l[0], u: clamp(l[1], 0.25, 1), p: l.slice(2, 5).map((v) => clamp(v, -1, 1)), q: l.slice(5, 9).map((v) => v / length), z: l.length === 12 ? l.slice(9) : null };
}
// How a body hangs from one grip on its head or torso.
export function hangFrom(grip, hand, out = { pos: V(), quat: Q() }) {
  out.quat.copy(hand.quat).multiply(q.fromArray(grip.q));
  palmOf(hand, out.pos).sub(a.fromArray(grip.p).applyQuaternion(out.quat));
  return out;
}
// hold: { grips: [left, right], order: which hand came first }. hands: the hands of Rictus.
// Returns { pos, quat: the eyes and the body, or null when it only hangs by an arm; rope: the arm it hangs by, or -1; arms: [{ palm, u } or null];
// pull: null or { mode: 1 = head, 2 = in half, v: how far (body axes), side: which side is pulled away, k: 0 to 1 = rip, anchor, hand } }.
export function solve(hold, hands) {
  const { grips } = hold, held = hold.order.filter((h) => grips[h] && hands[h]), body = held.filter((h) => grips[h].b < ARM_L), arms = [null, null];
  for (const h of held) if (grips[h].b >= ARM_L) arms[grips[h].b - ARM_L] = { palm: palmOf(hands[h]), u: grips[h].u };
  if (!body.length) return { pos: null, quat: null, rope: held.length ? grips[held[0]].b - ARM_L : -1, arms, pull: null };
  let [anchor, hand] = body, mode = 0;
  if (body.length === 2) {
    const one = grips[anchor], two = grips[hand];
    if (one.b !== two.b) { mode = 1; if (one.b === HEAD) [anchor, hand] = [hand, anchor]; } // the torso stays, the head goes
    else if (one.b === TORSO && Math.abs(one.p[0] - two.p[0]) > 0.1) mode = 2; // one hand further to the side than the other
  }
  const { pos, quat } = hangFrom(grips[anchor], hands[anchor]);
  const at = { palm: palmOf(hands[anchor]), spot: grips[anchor].p };
  if (!mode) return { pos, quat, at, rope: -1, arms, pull: null };
  const g = grips[hand], zero = (body.map((h) => grips[h].z).find(Boolean)) ?? [0, 0, 0];
  const v = palmOf(hands[hand]).sub(pos).applyQuaternion(q.copy(quat).invert()).sub(b.fromArray(g.p)), raw = v.toArray();
  v.sub(b.fromArray(zero));
  const side = Math.sign(g.p[0] - grips[anchor].p[0]) || 1, rip = mode === 1 ? HOLD.RIP_HEAD : HOLD.RIP_BODY, along = Math.max(0, (mode === 1 ? v.y : v.x * side) - HOLD.SLACK), most = rip * 1.15, loose = along * 0.6;
  if (mode === 1) v.set(clamp(v.x, -loose, loose), Math.min(along, most), clamp(v.z, -loose, loose));
  else v.set(side * Math.min(along, most), clamp(v.y, -loose, loose), clamp(v.z, -loose, loose));
  return { pos, quat, at, rope: -1, arms, pull: { mode, v, side, k: along / rip, anchor, hand, raw } };
}
// ---- The cheese pull on a PC ----
// The right hand holds the body, the left one pulls: mode 1 = the head, 2 = the other side. Returns both grips and the start for pcReach().
export function pcGrips(mode, hand, quat) {
  const s = a.set(1, 0, 0).applyQuaternion(hand.quat).dot(b.set(1, 0, 0).applyQuaternion(quat)) > 0 ? 1 : -1; // which of its sides is at the right hand
  const one = gripOf({ b: TORSO, p: mode === 1 ? [0, -0.3, 0.01] : [s * 0.13, -0.32, 0.06], u: 1 }, hand, quat);
  const two = gripOf(mode === 1 ? { b: HEAD, p: [0, 0.16, 0.11], u: 1 } : { b: TORSO, p: [-s * 0.13, -0.32, 0.06], u: 1 }, hand, quat);
  return { one, two, start: { mode, time: 0, spot: two.p, axis: mode === 1 ? [0, 1, 0] : [-s, 0, 0] } };
}
// Moves the left hand further and further away. hands: the poses of both hands, one: the grip of the right one.
export function pcReach(pc, dt, one, hands) {
  pc.time += dt;
  const { pos, quat } = hangFrom(one, hands[1]), t = Math.min(1.1, pc.time / HOLD.PULL_PC), far = ((pc.mode === 1 ? HOLD.RIP_HEAD : HOLD.RIP_BODY) + HOLD.SLACK) * t * t * (1.6 - 0.55 * t);
  hands[0].quat.copy(hands[1].quat);
  hands[0].pos.fromArray(pc.spot).addScaledVector(a.fromArray(pc.axis), far).applyQuaternion(quat).add(pos).sub(a.set(0, 0, -HOLD.PALM).applyQuaternion(hands[0].quat));
  hands[0].curls = [0.8, 0.8, 0.8];
}
// Follows the hand smoothly. pos, quat: how the body hangs now; both change. time: seconds since it was grabbed.
// The turning starts a moment later: a hand that has only just closed is often still turning itself.
export function follow(now, pos, quat, dt, time, speed) {
  const k = 1 - Math.exp(-dt * speed);
  quat.slerp(now.quat, k * clamp((time - 0.2) / 0.2, 0, 1));
  pos.lerp(c.copy(now.at.palm).sub(d.fromArray(now.at.spot).applyQuaternion(quat)), k);
}
// Where a shoulder is, also while the body is being pulled apart.
export function shoulderOf(i, headPos, headQuat, pull, out = V()) {
  out.copy(SHOULDERS[i]);
  if (pull?.mode === 2 && (i ? 1 : -1) === pull.side) out.add(pull.v);
  return out.applyQuaternion(headQuat).add(headPos);
}
// An arm that is held: the hand ends up beyond the spot where it is held.
export const heldHand = (shoulder, { palm, u }, out = V()) => { out.subVectors(palm, shoulder); return out.setLength(Math.min(1.3, Math.max(0.12, out.length() / u))).add(shoulder); };

// ---- Limp arms: they only hang and swing ----
export function createLimpArms() {
  const now = [V(), V()], old = [V(), V()];
  let going = false;
  return {
    now,
    stop() { going = false; },
    start(hands, headPos, headQuat) {
      if (going) return;
      going = true;
      now.forEach((p, i) => { hands[i] ? p.copy(hands[i].pos) : shoulderOf(i, headPos, headQuat, null, p).add(a.set(0, -HOLD.ARM, 0)); old[i].copy(p); });
    },
    // arms: the ones that are held, see solve().
    step(dt, headPos, headQuat, pull = null, arms = [null, null]) {
      const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
      now.forEach((p, i) => {
        const shoulder = shoulderOf(i, headPos, headQuat, pull, c);
        if (arms[i]) { heldHand(shoulder, arms[i], p); old[i].copy(p); return; }
        for (let k = 0; k < n; k++) {
          d.subVectors(p, old[i]).multiplyScalar(0.97).setLength(Math.min(d.length(), 9 * h));
          old[i].copy(p);
          p.add(d); p.y -= 9.8 * h * h;
          d.subVectors(p, shoulder);
          if (d.length() > HOLD.ARM) p.copy(shoulder).add(d.setLength(HOLD.ARM));
          b.copy(shoulder).sub(headPos).applyQuaternion(q.copy(headQuat).invert()); // keep it outside of the body
          a.copy(p).sub(headPos).applyQuaternion(q);
          const s = i ? 1 : -1, least = Math.abs(b.x) + 0.02;
          if (a.x * s < least && a.y < -0.15 && a.y > -0.6 && Math.abs(a.z - 0.117) < 0.17) p.copy(a.setX(s * least)).applyQuaternion(headQuat).add(headPos);
        }
      });
      return now;
    }
  };
}
// Puts a hand at the end of a limp arm.
export function limpHand(hand, spot, shoulder, k = 1) {
  hand.pos.lerp(spot, k);
  hand.quat.slerp(pointing(d.subVectors(spot, shoulder), new THREE.Quaternion()), k);
  hand.curls = hand.curls.map((x) => x + (0.3 - x) * k);
}
