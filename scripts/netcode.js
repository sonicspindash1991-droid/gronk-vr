// Pure online-play rules: shared by the game and its tests. No rendering or browser imports.
export const validCode = (code) => typeof code === "string" && /^[A-Z0-9]{1,10}$/.test(code);
export const roomTopic = (code) => `gronk-v1:${code}`;
export const publicRoom = (n) => `PUBLIC${n}`;
export const isPublic = (code) => /^PUBLIC\d+$/.test(code);

// Who is in the room, oldest first. A player beyond `max` arrived too late and must leave.
// members: [{ id, at }] (at = when they joined).
export function seats(members, max) {
  const order = [...members].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  return { inside: order.slice(0, max).map((m) => m.id), outside: order.slice(max).map((m) => m.id) };
}
// The longest-standing player tells newcomers which gates are open and which windows are broken.
export const isHost = (id, members) => seats(members, Infinity).inside[0] === id;

// ---- A pose as a short list of numbers ----
// [head x y z, head quaternion x y z w, mouth, hands (1 = left, 2 = right, 3 = both), then for each hand: x y z, quaternion, 3 curls]
const r3 = (n) => Math.round(n * 1000) / 1000;
export function packPose(pose, mouth) {
  const h = pose.headPos, q = pose.headQuat;
  const data = [h.x, h.y, h.z, q.x, q.y, q.z, q.w, mouth, (pose.hands[0] ? 1 : 0) + (pose.hands[1] ? 2 : 0)];
  for (const hand of pose.hands) if (hand) data.push(hand.pos.x, hand.pos.y, hand.pos.z, hand.quat.x, hand.quat.y, hand.quat.z, hand.quat.w, ...hand.curls);
  return data.map(r3);
}
const LIMIT = 500; // metres: nothing in the map is further away than this
const clamp01 = (n) => Math.min(1, Math.max(0, n));
function quat(d, i) {
  const length = Math.hypot(d[i], d[i + 1], d[i + 2], d[i + 3]);
  return length > 0.5 && length < 1.5 ? [d[i] / length, d[i + 1] / length, d[i + 2] / length, d[i + 3] / length] : null;
}
// Returns null for anything that is not a sensible pose (never trust what arrives).
export function unpackPose(d) {
  if (!Array.isArray(d) || d.length < 9 || d.length > 29 || !d.every(Number.isFinite)) return null;
  const flags = d[8];
  if (![0, 1, 2, 3].includes(flags) || d.length !== 9 + 10 * ((flags & 1) + (flags >> 1))) return null;
  const position = (i) => (Math.abs(d[i]) < LIMIT && Math.abs(d[i + 1]) < LIMIT && Math.abs(d[i + 2]) < LIMIT ? [d[i], d[i + 1], d[i + 2]] : null);
  const head = position(0), headQ = quat(d, 3);
  if (!head || !headQ) return null;
  const hands = [null, null];
  let at = 9;
  for (let i = 0; i < 2; i++) {
    if (!(flags & (i + 1))) continue;
    const pos = position(at), q = quat(d, at + 3);
    if (!pos || !q) return null;
    hands[i] = { pos, quat: q, curls: [clamp01(d[at + 7]), clamp01(d[at + 8]), clamp01(d[at + 9])] };
    at += 10;
  }
  return { head, headQ, mouth: clamp01(d[7]), hands };
}
// Has the pose changed enough to be worth sending?
export function moved(a, b, by = 0.004) {
  if (!a || !b || a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > by) return true;
  return false;
}

// ---- Smooth movement between the poses that arrive ----
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function mixQuat(a, b, t) {
  const sign = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; // the short way round
  const q = a.map((v, i) => v + (b[i] * sign - v) * t), length = Math.hypot(...q) || 1;
  return q.map((v) => v / length);
}
function blend(from, to, t) {
  return {
    head: mix(from.head, to.head, t), headQ: mixQuat(from.headQ, to.headQ, t), mouth: from.mouth + (to.mouth - from.mouth) * t,
    hands: to.hands.map((hand, i) => (hand && from.hands[i]
      ? { pos: mix(from.hands[i].pos, hand.pos, t), quat: mixQuat(from.hands[i].quat, hand.quat, t), curls: mix(from.hands[i].curls, hand.curls, t) } : hand))
  };
}
export const SNAP = 3; // a jump of more than this many metres (a respawn) is not smoothed
export function createSmoother() {
  let from = null, to = null, now = null, t = 1, span = 0.1, since = 0;
  return {
    // A new pose arrived.
    push(pose) {
      const jump = now ? Math.hypot(pose.head[0] - now.head[0], pose.head[1] - now.head[1], pose.head[2] - now.head[2]) : Infinity;
      if (jump > SNAP) { from = to = now = pose; t = 1; }
      else { from = now; to = pose; t = 0; span = Math.min(0.3, Math.max(0.06, since)); }
      since = 0;
    },
    // Move on by dt seconds; returns the pose to draw (null until the first one arrives).
    step(dt) {
      since += dt;
      if (!to) return null;
      if (t < 1) { t = Math.min(1, t + dt / span); now = blend(from, to, t); }
      return now;
    },
    // Seconds since anything arrived.
    get quiet() { return since; }
  };
}
