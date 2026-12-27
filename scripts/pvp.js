// The PVP zone of SANDBOX: a player who is Rictus grabs a gronk and throws it into a wall. No rendering here.
// Whoever is grabbed decides what happened to them: their own game moves them, and says when they are dead.
// Messages: "grab" { t: who, h: which hand }, "held" { by, h } (the answer: yes, you have me), "throw" { t, p: from where, v: how fast }, "loose" {} (got free), "splat" { p, n, k }.
import { inPvp } from "./map.js";
import { bodyOf, settle } from "./walk.js";

export const GRAB = {
  REACH: 0.5,        // how close a hand must be to a gronk's head or chest, in metres
  REACH_PC: 2.0,     // on a PC: how far away you can grab the gronk you look at
  ANSWER: 1.5,       // seconds to wait for the other player's game to agree
  LONGEST: 15,       // seconds you can hold somebody before they slip out
  THROW: 1.35,       // a throw is this much faster than your hand
  FASTEST: 12,       // metres per second
  THROW_PC: 10,      // how fast a PC player throws, where they look
  DEADLY: 3.6,       // hitting a wall this fast kills
  GRAVITY: 9,
  FLIGHT: 3          // seconds after which a throw is over, whatever happens
};
const CHEST = 0.3;   // the chest is this far below the eyes
const good = (list, most) => Array.isArray(list) && list.length === 3 && list.every((v) => Number.isFinite(v) && Math.abs(v) < most);
const round = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 100) / 100);

// Where the eyes of a gronk are that hangs in a hand.
export function eyesInHand(hand, out) {
  out.set(0, 0, -0.16).applyQuaternion(hand.quat).add(hand.pos);
  out.y += CHEST - 0.04;
  return out;
}

// me: { state, pose, form(), alive(), send(name, data), id }. others: Map id -> { form, pose, seen() }. onHeld(), onDeath(p, n, kind).
export function createPvp({ me, others, vector, onDeath, onChange = () => {} }) {
  let mine = null;               // the gronk I hold: { id, hand, time, sure }
  let holder = null;             // who holds me: { id, hand, time }
  let flight = null;             // I was thrown: { time }
  const pulled = [false, false], trail = [[], []], carried = new Map(); // carried: gronk id -> { by, hand, time }, everybody who is being held right now
  const tmp = vector(), at = vector();

  const canGrab = (id, other) => other.form !== "rictus" && other.seen() && inPvp(other.pose.headPos) && !carried.has(id);
  // The gronk nearest to a hand, or the one a PC player looks at. aim: null in VR.
  function reach(hand, aim) {
    let best = null, near = Infinity;
    for (const [id, other] of others) {
      if (!canGrab(id, other)) continue;
      const head = other.pose.headPos;
      if (aim) {
        tmp.set(head.x, head.y - CHEST * 0.5, head.z).sub(me.pose.headPos);
        const far = tmp.length(), straight = tmp.dot(aim) / (far || 1);
        if (far < GRAB.REACH_PC && straight > 0.8 && far < near) { near = far; best = id; }
      } else {
        const p = me.pose.hands[hand]?.pos;
        if (!p) continue;
        const far = Math.min(Math.hypot(p.x - head.x, p.y - head.y, p.z - head.z), Math.hypot(p.x - head.x, p.y - head.y + CHEST, p.z - head.z));
        if (far < GRAB.REACH && far < near) { near = far; best = id; }
      }
    }
    return best;
  }
  function letGo(v) {
    if (!mine) return;
    const hand = me.pose.hands[mine.hand], from = hand ? eyesInHand(hand, at) : me.pose.headPos;
    me.send("throw", { t: mine.id, p: round(from), v: round(v) });
    const thrown = others.get(mine.id);
    if (thrown) thrown.fling = { time: 0, p: { x: from.x, y: from.y, z: from.z }, v: { ...v } }; // draw it at once; their own answer takes a moment
    carried.delete(mine.id);
    mine = null;
    onChange();
  }
  const still = { x: 0, y: 0, z: 0 };

  return {
    carried,
    get holding() { return mine; },
    get held() { return holder; },
    get flying() { return flight; },
    // Nothing of this goes on after a death, a change of body or a trip to the other map.
    reset() {
      if (mine) letGo(still);
      if (holder) me.send("loose", {});
      mine = holder = flight = null;
      trail[0].length = trail[1].length = 0;
      pulled[0] = pulled[1] = false;
      carried.delete(me.id);
    },
    // What a click would do on a PC: "grab", "throw" or null.
    offer(aim) { return me.form() !== "rictus" || !me.alive() ? null : mine ? "throw" : reach(1, aim) ? "grab" : null; },
    // Once a frame, for whoever is Rictus. pulls: are the triggers down? [left, right]. aim: where a PC player looks, null in VR.
    update(dt, pulls, aim = null) {
      for (const [id, c] of carried) if ((c.time += dt) > GRAB.LONGEST + 2 || (id !== me.id && !others.has(id)) || (c.by !== me.id && !others.has(c.by))) carried.delete(id);
      if (me.form() !== "rictus" || !me.alive()) { if (mine) letGo(still); pulled[0] = pulls[0]; pulled[1] = pulls[1]; return; }
      for (const i of [0, 1]) {
        const hand = me.pose.hands[i], list = trail[i];
        if (hand) { list.push([dt, hand.pos.x, hand.pos.y, hand.pos.z]); if (list.length > 7) list.shift(); } else list.length = 0;
        const down = pulls[i] && !pulled[i], up = !pulls[i] && pulled[i];
        pulled[i] = pulls[i];
        if (down && !mine) {
          const id = reach(i, aim);
          if (id) { mine = { id, hand: i, time: 0, sure: false }; carried.set(id, { by: me.id, hand: i, time: 0 }); me.send("grab", { t: id, h: i }); onChange(); }
        } else if (up && mine?.hand === i) {
          const v = { x: 0, y: 0, z: 0 };
          if (aim) { v.x = aim.x * GRAB.THROW_PC; v.y = aim.y * GRAB.THROW_PC + 0.8; v.z = aim.z * GRAB.THROW_PC; }
          else if (list.length > 2) { // how fast the hand moved just now
            const a = list[0], b = list.at(-1), time = list.slice(1).reduce((sum, [t]) => sum + t, 0) || 1;
            v.x = ((b[1] - a[1]) / time) * GRAB.THROW; v.y = ((b[2] - a[2]) / time) * GRAB.THROW; v.z = ((b[3] - a[3]) / time) * GRAB.THROW;
          }
          const speed = Math.hypot(v.x, v.y, v.z), k = speed > GRAB.FASTEST ? GRAB.FASTEST / speed : 1;
          v.x *= k; v.y *= k; v.z *= k;
          letGo(v);
        }
      }
      if (!mine) return;
      mine.time += dt;
      const victim = others.get(mine.id);
      if (!victim || !victim.seen()) { carried.delete(mine.id); mine = null; onChange(); }
      else if (!mine.sure && mine.time > GRAB.ANSWER) { carried.delete(mine.id); mine = null; onChange(); } // their game did not agree
      else if (mine.time > GRAB.LONGEST) letGo(still);
    },
    // A message from another player.
    receive(name, data, from) {
      const other = others.get(from);
      if (!other || !data) return;
      if (name === "grab" && data.t === me.id) {
        const hand = data.h === 0 ? 0 : 1;
        if (holder || !me.alive() || me.form() === "rictus" || other.form !== "rictus" || !inPvp(me.pose.headPos)) return;
        const o = other.pose.headPos;
        if (Math.hypot(o.x - me.pose.headPos.x, o.y - me.pose.headPos.y, o.z - me.pose.headPos.z) > 4) return;
        holder = { id: from, hand, time: 0 }; flight = null;
        carried.set(me.id, { by: from, hand, time: 0 });
        me.send("held", { by: from, h: hand });
        onChange();
      } else if (name === "held") {
        const hand = data.h === 0 ? 0 : 1;
        if (data.by === me.id) { if (mine?.id === from) mine.sure = true; else me.send("throw", { t: from, p: null, v: [0, 0, 0] }); } // let go before they answered
        else if (others.has(data.by)) { carried.set(from, { by: data.by, hand, time: 0 }); if (mine?.id === from) { mine = null; onChange(); } } // somebody else was first
      } else if (name === "throw") {
        carried.delete(data.t);
        if (data.t !== me.id || holder?.id !== from || !good(data.v, 40)) return;
        holder = null;
        if (good(data.p, 500) && Math.hypot(data.p[0] - me.pose.headPos.x, data.p[1] - me.pose.headPos.y, data.p[2] - me.pose.headPos.z) < 2.5) flight = { time: 0, from: data.p }; else flight = { time: 0 };
        const speed = Math.hypot(...data.v), k = speed > GRAB.FASTEST ? GRAB.FASTEST / speed : 1;
        me.state.vel = { x: data.v[0] * k, y: data.v[1] * k, z: data.v[2] * k };
        onChange();
      } else if (name === "loose" || name === "splat") {
        carried.delete(from);
        if (mine?.id === from) { mine = null; onChange(); }
      }
    },
    // Moves me while I am held or thrown. head: my eyes, measured from state.pos. Returns false when I can move by myself.
    moveMe(dt, head, boxes) {
      if (holder) {
        holder.time += dt;
        const other = others.get(holder.id), hand = other?.pose.hands[holder.hand];
        if (!other || other.form !== "rictus" || holder.time > GRAB.LONGEST + 1 || !other.seen()) { holder = null; carried.delete(me.id); me.send("loose", {}); onChange(); return false; }
        if (hand) {
          eyesInHand(hand, at);
          const k = 1 - Math.exp(-dt * 16), s = me.state.pos;
          me.state.pos = { x: s.x + (at.x - head.x - s.x) * k, y: s.y + (at.y - head.y - s.y) * k, z: s.z + (at.z - head.z - s.z) * k };
        }
        me.state.vel = { x: 0, y: 0, z: 0 }; me.state.grounded = false;
        return true;
      }
      if (!flight) return false;
      const { state } = me, vel = state.vel, step = Math.min(dt, 0.05);
      if (flight.from) { state.pos = { x: flight.from[0] - head.x, y: flight.from[1] - head.y, z: flight.from[2] - head.z }; flight.from = null; }
      flight.time += dt;
      vel.y -= GRAB.GRAVITY * step;
      const n = Math.max(1, Math.ceil((Math.hypot(vel.x, vel.y, vel.z) * step) / 0.08)), h = step / n, balls = bodyOf(1);
      // In VR the head is not straight above state.pos, so the balls are measured from the head.
      let foot = { x: state.pos.x + head.x, y: state.pos.y + head.y - balls[0][0], z: state.pos.z + head.z };
      state.grounded = false;
      for (let i = 0; i < n && flight; i++) {
        const out = settle({ x: foot.x + vel.x * h, y: foot.y + vel.y * h, z: foot.z + vel.z * h }, boxes, balls);
        foot = out.pos;
        for (const normal of out.normals) {
          const into = -(vel.x * normal.x + vel.y * normal.y + vel.z * normal.z);
          if (into <= 0) continue;
          if (Math.abs(normal.y) < 0.6 && into > GRAB.DEADLY) {
            flight = null; carried.delete(me.id);
            const p = { x: foot.x, y: foot.y + 0.36, z: foot.z }, kind = Math.floor(Math.random() * 3);
            me.send("splat", { p: round(p), n: round(normal), k: kind });
            onDeath(p, normal, kind);
            break;
          }
          vel.x += normal.x * into; vel.y += normal.y * into; vel.z += normal.z * into;
          if (normal.y > 0.6) { flight = null; state.grounded = true; onChange(); break; } // back on the ground: survived
        }
      }
      if (flight && flight.time > GRAB.FLIGHT) { flight = null; onChange(); }
      state.pos = { x: foot.x - head.x, y: foot.y + balls[0][0] - head.y, z: foot.z - head.z };
      return true;
    },
    good
  };
}
