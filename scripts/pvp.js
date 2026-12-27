// The PVP zone of SANDBOX: a player who is Rictus grabs a gronk and throws it into a wall, or punches it with a closed fist. No rendering here.
// Whoever is grabbed decides what happened to them: their own game moves them, and says when they are dead.
// Messages: "grab" { t: who, h: which hand }, "held" { by, h } (the answer: yes, you have me), "throw" { t, p: from where, v: how fast }, "loose" {} (got free), "splat" { p, n, k },
// "punch" { t, b, p, n: the spot on the body (damage.js), d: direction, s: strong? }, "hurt" { by, w: all wounds, i: the newest, s, k: which kill sound, -1 = alive }, "wounds" { w } (for newcomers, and when healed).
import { inPvp } from "./map.js";
import { bodyOf, settle } from "./walk.js";
import { depenetrate } from "./locomotion.js";
import { addWound, packWounds, unpackSpot, unpackWounds } from "./damage.js";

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
export const PUNCH = {
  SURVIVES: 3,       // a gronk survives this many punches; the next one kills
  SPEED: 2.4,        // VR: how fast the fist must move to count, in metres per second
  STRONG: 5,         // and from here on it is a strong punch: a deeper wound, and the gronk flies further
  FIST: 0.6,         // how far the index finger and the other fingers must be curled (the thumb does not matter)
  SIZE: 0.12,        // radius of Rictus's fist
  AGAIN: 0.4,        // seconds before the same gronk can be punched again
  REACH_PC: 1.9,     // on a PC: how far away you can punch
  STRONG_PC: 4.6,    // on a PC: running at the gronk this fast makes it a strong punch
  DOWN: 2,           // seconds until a gronk on its back starts to get up
  RISE: 0.35,        // seconds that takes
  FALL: 0.28,        // seconds until it is on its back
  PUSH: [2.3, 3.6],  // how fast it is knocked away: normal, strong
  LIFT: [1.3, 2.0],  // and up
  LYING: 0.27        // height of its eyes while it lies there
};
const EYES = 0.56;
// What a fist can hit: balls around the body, seen from the eyes. x: right, y: up, z: back. [x, y, z, radius]
const BODY = [[0, 0.02, 0.11, 0.165], [0, -0.24, 0.12, 0.15], [0, -0.41, 0.12, 0.15], [-0.17, -0.21, 0.12, 0.085], [0.17, -0.21, 0.12, 0.085]];
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const CHEST = 0.3;   // the chest is this far below the eyes
const good = (list, most) => Array.isArray(list) && list.length === 3 && list.every((v) => Number.isFinite(v) && Math.abs(v) < most);
const round = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 100) / 100);

// Where the eyes of a gronk are that hangs in a hand.
export function eyesInHand(hand, out) {
  out.set(0, 0, -0.16).applyQuaternion(hand.quat).add(hand.pos);
  out.y += CHEST - 0.04;
  return out;
}

// me: { state, pose, form(), alive(), send(name, data), clear(a, b): nothing in between?, id }. others: Map id -> { form, pose, seen(), surface(point, dir) }. onDeath(p, n, kind): thrown into a wall.
// onPunch({ id, hand, at, strong }): I hit somebody. onHurt(id, wounds, news): somebody's wounds changed, "" = mine. news: null, or { newest, strong, kind, by }; kind -1 = still alive.
export function createPvp({ me, others, vector, onDeath, onPunch = () => {}, onHurt = () => {}, onStand = () => {}, onChange = () => {} }) {
  let mine = null;               // the gronk I hold: { id, hand, time, sure }
  let holder = null;             // who holds me: { id, hand, time }
  let flight = null;             // I was thrown: { time }
  const pulled = [false, false], trail = [[], []], carried = new Map(); // carried: gronk id -> { by, hand, time }, everybody who is being held right now
  const tmp = vector(), at = vector(), way = vector();
  let down = null;               // I am on my back: { time, yaw, foot, vel, landed, up: seconds since I started to get up, or null }
  let hits = 0, wounds = [], sore = 0; // punches I have taken, what they look like, and seconds until the next one counts
  const wait = [0, 0], rest = new Map(); // wait: a trigger pulled while the hand is fast may be the start of a fist. rest: gronk id -> seconds until I can punch it again

  const canGrab = (id, other) => other.form !== "rictus" && other.seen() && inPvp(other.pose.headPos) && !carried.has(id);
  // The gronk nearest to a hand, or the one a PC player looks at. aim: null in VR.
  function reach(hand, aim) {
    let best = null, near = Infinity;
    for (const [id, other] of others) {
      if (!canGrab(id, other)) continue;
      const head = other.pose.headPos, chest = at.set(0, -CHEST, 0).applyQuaternion(other.pose.headQuat).add(head); // also right when it lies on its back
      if (aim) {
        tmp.addVectors(head, chest).multiplyScalar(0.5).sub(me.pose.headPos);
        const far = tmp.length(), straight = tmp.dot(aim) / (far || 1);
        if (far < GRAB.REACH_PC && straight > 0.8 && far < near && me.clear(me.pose.headPos, head)) { near = far; best = id; }
      } else {
        const p = me.pose.hands[hand]?.pos;
        if (!p) continue;
        const far = Math.min(Math.hypot(p.x - head.x, p.y - head.y, p.z - head.z), Math.hypot(p.x - chest.x, p.y - chest.y, p.z - chest.z));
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

  // ---- Punching ----
  const canPunch = (id, other) => other.form !== "rictus" && other.seen() && !other.fling && inPvp(other.pose.headPos) && !rest.has(id);
  const partOf = (other, [x, y, z], out) => out.set(x, y, z).applyQuaternion(other.pose.headQuat).add(other.pose.headPos);
  function hit(id, point, dir, strong, hand) {
    const spot = others.get(id).surface(point, dir);
    if (!spot) return false;
    rest.set(id, PUNCH.AGAIN);
    me.send("punch", { t: id, b: spot.part, p: spot.p, n: spot.n, d: round(dir), s: strong ? 1 : 0 });
    onPunch({ id, hand, at: spot.at, strong });
    return true;
  }
  // VR: does this fist go into somebody right now?
  function swing(hand) {
    const list = trail[hand], pose = me.pose.hands[hand];
    if (!pose || mine?.hand === hand || list.length < 4 || pose.curls[1] < PUNCH.FIST || pose.curls[2] < PUNCH.FIST) return;
    const a = list.at(-4), b = list.at(-1), time = list.slice(-3).reduce((sum, [t]) => sum + t, 0) || 1, v = way.set(b[1] - a[1], b[2] - a[2], b[3] - a[3]).divideScalar(time), speed = v.length();
    if (speed < PUNCH.SPEED) return;
    v.divideScalar(speed);
    const old = list.at(-2), step = Math.hypot(b[1] - old[1], b[2] - old[2], b[3] - old[3]);
    for (const [id, other] of others) {
      if (!canPunch(id, other)) continue;
      for (const ball of BODY) {
        const to = partOf(other, ball, tmp).sub(pose.pos), ahead = to.dot(v), near = Math.min(0, Math.max(-step, ahead)); // near: the closest moment since the last frame
        if (ahead < -step || to.lengthSq() - 2 * near * ahead + near * near > (ball[3] + PUNCH.SIZE) ** 2) continue;
        const dir = to.normalize().add(v).normalize();
        if (hit(id, pose.pos, dir, speed > PUNCH.STRONG, hand)) return;
        break;
      }
    }
  }
  // PC: whom does a punch in the direction `aim` reach?
  function inFront(aim) {
    let best = null, least = 0.2;
    for (const [id, other] of others) {
      if (!canPunch(id, other)) continue;
      for (const ball of BODY) {
        const to = partOf(other, ball, tmp).sub(me.pose.headPos), ahead = to.dot(aim), beside = Math.sqrt(Math.max(0, to.lengthSq() - ahead * ahead)) - ball[3];
        if (ahead < 0 || ahead - ball[3] > PUNCH.REACH_PC || beside >= least || !me.clear(me.pose.headPos, partOf(other, ball, at))) continue;
        least = beside; best = { id, dir: beside > 0 ? to.clone().normalize() : aim.clone() };
      }
    }
    return best;
  }
  // I was punched: over I go. dir: which way.
  function knock(dir, strong) {
    const flat = Math.hypot(dir[0], dir[2]) || 1, push = PUNCH.PUSH[strong ? 1 : 0] / flat, lift = PUNCH.LIFT[strong ? 1 : 0];
    if (down && down.up === null) { down.vel.x += dir[0] * push * 0.4; down.vel.z += dir[2] * push * 0.4; down.vel.y = 0.9; return; } // already lying there: it does not take longer
    const eyes = me.pose.headPos, front = tmp.set(0, 0, -1).applyQuaternion(me.pose.headQuat);
    down = { time: 0, yaw: down ? down.yaw : Math.atan2(-front.x, -front.z), from: down ? down.tip : 0, tip: down ? down.tip : 0, foot: down ? down.foot : { x: eyes.x, y: eyes.y - EYES, z: eyes.z }, vel: { x: dir[0] * push, y: lift, z: dir[2] * push }, landed: false, up: null };
    flight = null;
    onChange();
  }
  const heal = () => { if (hits) { hits = 0; wounds = []; me.send("wounds", { w: [] }); onHurt("", wounds, null); } };

  // On my back: fly, land, slide, lie still, get up again.
  function lie(dt, head, boxes) {
    const { state } = me, step = Math.min(dt, 0.05), { vel, foot } = down, R = 0.17;
    down.time += dt;
    if (down.up === null && down.time >= PUNCH.DOWN && (down.landed || down.time > PUNCH.DOWN + 3)) down.up = 0; else if (down.up !== null) down.up += dt;
    down.tip = down.up === null ? down.from + (1 - down.from) * ease(down.time / PUNCH.FALL) : 1 - ease(down.up / PUNCH.RISE);
    vel.y -= GRAB.GRAVITY * step;
    if (down.landed) { const speed = Math.hypot(vel.x, vel.z), k = speed ? Math.max(0, speed - 7 * step) / speed : 0; vel.x *= k; vel.z *= k; }
    const n = Math.max(1, Math.ceil((Math.hypot(vel.x, vel.y, vel.z) * step) / 0.08)), h = step / n, fx = -Math.sin(down.yaw), fz = -Math.cos(down.yaw);
    down.landed = false;
    for (let i = 0; i < n; i++) {
      foot.x += vel.x * h; foot.y += vel.y * h; foot.z += vel.z * h;
      for (const far of [0, 0.4 * down.tip]) { // two balls: the head, and the hips in front of it
        const before = { x: foot.x + fx * far, y: foot.y + R, z: foot.z + fz * far }, out = depenetrate(before, R, boxes);
        foot.x += out.pos.x - before.x; foot.y += out.pos.y - before.y; foot.z += out.pos.z - before.z;
        for (const normal of out.normals) {
          const into = vel.x * normal.x + vel.y * normal.y + vel.z * normal.z;
          if (into < 0) { vel.x -= normal.x * into; vel.y -= normal.y * into; vel.z -= normal.z * into; }
          if (normal.y > 0.6) down.landed = true;
        }
      }
    }
    const done = down.up !== null && down.up >= PUNCH.RISE;
    if (done) { const out = settle(foot, boxes, bodyOf(1)).pos; Object.assign(foot, out); down.tip = 0; }
    state.pos = { x: foot.x - head.x, y: foot.y + EYES + (PUNCH.LYING - EYES) * down.tip - head.y, z: foot.z - head.z };
    state.vel = done ? { x: 0, y: 0, z: 0 } : { ...vel };
    state.grounded = down.landed;
    if (done) { down = null; onStand(); onChange(); }
    return true;
  }

  return {
    carried,
    get holding() { return mine; },
    get held() { return holder; },
    get flying() { return flight; },
    get hits() { return hits; },
    // How far I am on my back: { k: 0 to 1, yaw: which way I faced, landed }, or null.
    get tip() { return down && { k: down.tip, yaw: down.yaw, landed: down.landed }; },
    // A punch on a PC reaches as far as the arm. speed: how fast I am moving that way.
    strike(aim, speed, hand) { const found = me.form() === "rictus" && me.alive() ? inFront(aim) : null; return Boolean(found && hit(found.id, me.pose.headPos, found.dir, speed > PUNCH.STRONG_PC, hand)); },
    canStrike: (aim) => me.form() === "rictus" && me.alive() && Boolean(inFront(aim)),
    // Somebody new came in: show them my wounds.
    introduce() { if (hits) me.send("wounds", { w: packWounds(wounds) }); },
    // Nothing of this goes on after a death, a change of body or a trip to the other map.
    reset() {
      if (mine) letGo(still);
      if (holder) me.send("loose", {});
      mine = holder = flight = down = null; sore = 0; wait[0] = wait[1] = 0; rest.clear();
      heal();
      trail[0].length = trail[1].length = 0;
      pulled[0] = pulled[1] = false;
      carried.delete(me.id);
    },
    // What a click would do on a PC: "grab", "throw" or null.
    offer(aim) { return me.form() !== "rictus" || !me.alive() ? null : mine ? "throw" : reach(1, aim) ? "grab" : null; },
    // Once a frame, for whoever is Rictus. pulls: are the triggers down? [left, right]. aim: where a PC player looks, null in VR.
    update(dt, pulls, aim = null) {
      for (const [id, c] of carried) if ((c.time += dt) > GRAB.LONGEST + 2 || (id !== me.id && !others.has(id)) || (c.by !== me.id && !others.has(c.by))) carried.delete(id);
      for (const [id, left] of rest) if (left <= dt) rest.delete(id); else rest.set(id, left - dt);
      if (me.form() !== "rictus" || !me.alive()) { if (mine) letGo(still); pulled[0] = pulls[0]; pulled[1] = pulls[1]; return; }
      for (const i of [0, 1]) {
        const hand = me.pose.hands[i], list = trail[i];
        if (hand) { list.push([dt, hand.pos.x, hand.pos.y, hand.pos.z]); if (list.length > 7) list.shift(); } else list.length = 0;
        const pull = pulls[i] && !pulled[i], up = !pulls[i] && pulled[i];
        pulled[i] = pulls[i];
        let grab = pull;
        if (!aim) {
          const a = list.at(-4), b = list.at(-1), fast = a && b && Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) > PUNCH.SPEED * list.slice(-3).reduce((sum, [t]) => sum + t, 0);
          if (pull && fast) { wait[i] = 0.09; grab = false; } // closing the hand in the middle of a punch must not grab
          else if (wait[i] > 0) {
            wait[i] -= dt;
            if (!pulls[i] || (hand?.curls[1] > PUNCH.FIST && hand.curls[2] > PUNCH.FIST)) wait[i] = 0;
            else grab = wait[i] <= 0;
          }
          swing(i);
        }
        if (grab && !mine) {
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
        holder = { id: from, hand, time: 0 }; flight = down = null;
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
      } else if (name === "punch" && data.t === me.id) {
        const spot = unpackSpot(data), o = other.pose.headPos, p = me.pose.headPos;
        if (!spot || !good(data.d, 1.5) || sore > 0 || flight || !me.alive() || me.form() === "rictus" || other.form !== "rictus" || !(inPvp(p) || down) || Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) > 4) return;
        const strong = data.s === 1;
        sore = PUNCH.AGAIN * 0.7; hits++;
        wounds = addWound(wounds, spot, strong);
        const newest = wounds.reduce((best, w, i) => (Math.hypot(...w.p.map((v, k) => v - spot.p[k])) < Math.hypot(...wounds[best].p.map((v, k) => v - spot.p[k])) ? i : best), 0), kind = hits > PUNCH.SURVIVES ? Math.floor(Math.random() * 3) : -1;
        me.send("hurt", { by: from, w: packWounds(wounds), i: newest, s: data.s === 1 ? 1 : 0, k: kind });
        if (kind >= 0) { holder = flight = down = null; carried.delete(me.id); onChange(); }
        else if (!holder) knock(data.d, strong);
        onHurt("", wounds, { newest, strong, kind, by: from });
      } else if (name === "hurt" || name === "wounds") {
        const list = unpackWounds(data.w);
        if (!list) return;
        const kind = [0, 1, 2].includes(data.k) ? data.k : -1;
        if (kind >= 0) { carried.delete(from); if (mine?.id === from) { mine = null; onChange(); } }
        onHurt(from, list, name === "hurt" ? { newest: list[data.i] ? data.i : 0, strong: data.s === 1, kind, by: data.by } : null);
      } else if (name === "loose" || name === "splat") {
        carried.delete(from);
        if (mine?.id === from) { mine = null; onChange(); }
      }
    },
    // Moves me while I am held or thrown. head: my eyes, measured from state.pos. Returns false when I can move by myself.
    moveMe(dt, head, boxes) {
      sore = Math.max(0, sore - dt);
      if (down) return lie(dt, head, boxes);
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
