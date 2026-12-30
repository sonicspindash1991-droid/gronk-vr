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
  RIP_ARM: 0.34,     // and how far an arm beyond its own length before it comes off
  LOWER: 0.5,        // to pull an arm off you must hold it at least this far down: 0 = shoulder, 0.5 = elbow, 1 = hand
  SLACK: 0.03,       // the first bit does nothing
  PULL_PC: 1.3       // on a PC: how long R, T or G must be held to rip something apart, in seconds
};
export const HEAD = 0, TORSO = 1, ARM_L = 2; // parts; ARM_L + 1 is the right arm
// The body as balls: [x, y, z, radius, part].
export const BODY = [[0, 0.02, 0.11, 0.165, HEAD], [0, -0.24, 0.12, 0.15, TORSO], [0, -0.41, 0.12, 0.15, TORSO], [-0.17, -0.21, 0.12, 0.085, TORSO], [0.17, -0.21, 0.12, 0.085, TORSO]];
export const LIMB = 0.42; // length of an arm that has come off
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
// How the hand of a PC player holds something big above their head: palm up. i: 0 = left, 1 = right.
export const liftTurn = (aim, i) => Q().setFromAxisAngle(UP, Math.atan2(-aim.x, -aim.z)).multiply(Q().setFromAxisAngle(V(0, 0, 1), i ? -1.6 : 1.6));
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
      if ((u > 0.3 || other.limb) && far < (best?.far ?? HOLD.REACH)) best = { b: ARM_L + i, p: [0, 0, 0], u, far };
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
    for (let n = other.limb ? 0 : 4; n <= 10; n++) { // a few spots along the arm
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
// Returns { pos, quat: the eyes and the body, or null when it only hangs by its arms; rope: the arm it hangs by, or -1; arms: [{ palm, u } or null], where each arm is held;
// ropes: the same, but where the body hangs from it (only different with two hands on one arm);
// pull: null or { mode: 1 = head, 2 = in half, 3 = an arm, v: how far (body axes), side: which side is pulled away, arm: 0 = left, 1 = right, k: 0 to 1 = rip, anchor, hand } }.
export function solve(hold, hands) {
  const { grips } = hold, held = hold.order.filter((h) => grips[h] && hands[h]), body = held.filter((h) => grips[h].b < ARM_L), arms = [null, null], ropes = [null, null];
  for (const h of held) if (grips[h].b >= ARM_L) {
    const i = grips[h].b - ARM_L, at = { palm: palmOf(hands[h]), u: grips[h].u };
    if (!arms[i] || at.u >= arms[i].u) arms[i] = at;
    if (!ropes[i] || at.u < ropes[i].u) ropes[i] = at;
  }
  if (!body.length) return { pos: null, quat: null, rope: held.length ? grips[held[0]].b - ARM_L : -1, arms, ropes, pull: armPull(grips, held, hands) };
  let [anchor, hand] = body, mode = 0;
  if (body.length === 2) {
    const one = grips[anchor], two = grips[hand];
    if (one.b !== two.b) { mode = 1; if (one.b === HEAD) [anchor, hand] = [hand, anchor]; } // the torso stays, the head goes
    else if (one.b === TORSO && Math.abs(one.p[0] - two.p[0]) > 0.1) mode = 2; // one hand further to the side than the other
  }
  const { pos, quat } = hangFrom(grips[anchor], hands[anchor]);
  const at = { palm: palmOf(hands[anchor]), spot: grips[anchor].p };
  if (!mode) return { pos, quat, at, rope: -1, arms, ropes, pull: armPull(grips, held, hands, pos, quat) };
  const g = grips[hand], zero = (body.map((h) => grips[h].z).find(Boolean)) ?? [0, 0, 0];
  const v = palmOf(hands[hand]).sub(pos).applyQuaternion(q.copy(quat).invert()).sub(b.fromArray(g.p)), raw = v.toArray();
  v.sub(b.fromArray(zero));
  const side = Math.sign(g.p[0] - grips[anchor].p[0]) || 1, rip = mode === 1 ? HOLD.RIP_HEAD : HOLD.RIP_BODY, along = Math.max(0, (mode === 1 ? v.y : v.x * side) - HOLD.SLACK), most = rip * 1.15, loose = along * 0.6;
  if (mode === 1) v.set(clamp(v.x, -loose, loose), Math.min(along, most), clamp(v.z, -loose, loose));
  else v.set(side * Math.min(along, most), clamp(v.y, -loose, loose), clamp(v.z, -loose, loose));
  return { pos, quat, at, rope: -1, arms, ropes, pull: { mode, v, side, k: along / rip, anchor, hand, raw } };
}
// Is an arm being pulled off? One hand must hold the lower arm; the other one can hold the gronk anywhere. pos, quat: the body, when that other hand holds it.
function armPull(grips, held, hands, pos = null, quat = null) {
  if (held.length < 2) return null;
  const low = (h) => grips[h].b >= ARM_L && grips[h].u >= HOLD.LOWER, [one, two] = held, same = grips[one].b === grips[two].b;
  const hand = same && grips[one].u > grips[two].u ? one : low(two) ? two : one; // with a lower arm in each hand, the hand that came last pulls
  if (!low(hand)) return null;
  const anchor = hand === one ? two : one, arm = grips[hand].b - ARM_L, { u } = grips[hand], palm = palmOf(hands[hand]);
  const far = palm.distanceTo(pos ? shoulderOf(arm, pos, quat, null, a) : palmOf(hands[anchor], a));
  const own = pos ? HOLD.ARM * u : same ? HOLD.ARM * (u - grips[anchor].u) : HOLD.ARM * (u + grips[anchor].u) + SHOULDERS[1].x * 2; // how far apart they are without any pulling
  const zero = (grips[one].z ?? grips[two].z)?.[0] ?? 0, along = Math.max(0, far - Math.max(own, zero) - HOLD.SLACK);
  return { mode: 3, v: V(), side: arm ? 1 : -1, arm, k: along / HOLD.RIP_ARM, anchor, hand, raw: [far, 0, 0] };
}
// An arm that has just come off stays in the hand that pulled it. It is a stick from then on, with the axes of the body it came from.
// grip: how the arm was held, hand: the pose of that hand. Returns where the arm is, as corpse.js wants it, and the new grip.
export function looseArm(i, grip, hand, shoulder, bodyQuat) {
  const out = V(i ? 1 : -1, 0, 0), palm = palmOf(hand), spot = SHOULDERS[i].clone().addScaledVector(out, LIMB * grip.u);
  const quat = Q().setFromUnitVectors(out.clone().applyQuaternion(bodyQuat), palm.clone().sub(shoulder).normalize()).multiply(bodyQuat);
  const pos = palm.sub(spot.clone().applyQuaternion(quat)), list = (v) => v.toArray().map(round);
  return { start: { p: list(pos), q: list(quat), v: [0, 0, 0] }, grip: gripOf({ b: TORSO, p: spot.toArray(), u: 1 }, hand, quat) };
}
// An arm that was cut off: it starts where it was, stretched from the shoulder to the hand.
export function cutArm(i, hand, shoulder, bodyQuat) {
  const quat = Q().setFromUnitVectors(V(i ? 1 : -1, 0, 0).applyQuaternion(bodyQuat), V().subVectors(hand, shoulder).normalize()).multiply(bodyQuat), list = (v) => v.toArray().map(round);
  return { p: list(SHOULDERS[i].clone().applyQuaternion(quat).negate().add(shoulder)), q: list(quat), v: [0, 0, 0] };
}
// A hand that held an arm that is gone now holds the shoulder.
export const shoulderGrip = (i, hand, quat) => gripOf({ b: TORSO, p: [(i ? 1 : -1) * 0.14, -0.22, 0.117], u: 1 }, hand, quat);

// ---- The cheese pull on a PC ----
// Which of its sides is at the right hand? 1 = its right side, -1 = its left side.
const sideAt = (hand, quat) => (a.set(1, 0, 0).applyQuaternion(hand.quat).dot(b.set(1, 0, 0).applyQuaternion(quat)) > 0 ? 1 : -1);
// Which arm would a PC player pull off? The one he holds, or else the one at his left hand. has(i): is it still there? -1 = none left.
export function pcArm(grip, hand, quat, has) {
  if (grip.b >= ARM_L && has(grip.b - ARM_L)) return grip.b - ARM_L;
  const i = sideAt(hand, quat) > 0 ? 0 : 1;
  return has(i) ? i : has(1 - i) ? 1 - i : -1;
}
// The right hand holds the body, the left one pulls: mode 1 = the head, 2 = the other side, 3 = an arm. Returns both grips and the start for pcReach().
export function pcGrips(mode, hand, quat, arm = 0) {
  if (mode === 3) {
    const s = arm ? 1 : -1, u = 0.8, { x, y, z } = SHOULDERS[arm];
    return { one: gripOf({ b: TORSO, p: [0, -0.3, 0.01], u: 1 }, hand, quat), two: gripOf({ b: ARM_L + arm, p: [0, 0, 0], u }, hand, quat), start: { mode, time: 0, spot: [x + s * HOLD.ARM * u, y, z], axis: [s, 0, 0] } };
  }
  const s = sideAt(hand, quat);
  const one = gripOf({ b: TORSO, p: mode === 1 ? [0, -0.3, 0.01] : [s * 0.13, -0.32, 0.06], u: 1 }, hand, quat);
  const two = gripOf(mode === 1 ? { b: HEAD, p: [0, 0.16, 0.11], u: 1 } : { b: TORSO, p: [-s * 0.13, -0.32, 0.06], u: 1 }, hand, quat);
  return { one, two, start: { mode, time: 0, spot: two.p, axis: mode === 1 ? [0, 1, 0] : [-s, 0, 0] } };
}
// Moves the left hand further and further away. hands: the poses of both hands, one: the grip of the right one.
export function pcReach(pc, dt, one, hands) {
  pc.time += dt;
  const { pos, quat } = hangFrom(one, hands[1]), t = Math.min(1.1, pc.time / HOLD.PULL_PC), far = ([0, HOLD.RIP_HEAD, HOLD.RIP_BODY, HOLD.RIP_ARM][pc.mode] + HOLD.SLACK) * t * t * (1.6 - 0.55 * t);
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
