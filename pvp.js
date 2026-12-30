// The PVP zone of SANDBOX: a player who is Rictus grabs a gronk anywhere, throws it, pulls it apart, or punches it with a closed fist. No drawing here.
// Whoever is grabbed decides what happened to them: their own game moves them, and says when they are dead.
// Messages from Rictus: "grab" { t: who, h: which hand, g: grip (hold.js) }, "free" { t, h: that hand let go, the other one still holds }, "throw" { t, p: from where, v: how fast },
//   "rip" { t, m: 1 = head, 2 = in half, 3 = an arm }, "punch" { t, b, p, n: the spot on the body (damage.js), d: direction, s: strong? },
// From the gronk: "held" { by, g: both grips, o: which came first }, "loose" {} (got free), "splat" { p, n, k: which kill sound, c }, "torn" { by, m, s: side, k, g, a, l: hands, c },
//   "arm" { by, i: 0 = left, 1 = right, h: the hand that has it now, g: how, c: where it is } (an arm came off, still alive),
//   "arm" and "torn" also come from somebody under a closing door, on every map: by is "door" then and nobody holds the pieces,
//   "hurt" { by, w: all wounds, i: the newest, s, k: kill sound or -1 = alive, c }, "wounds" { w, a: which arms are gone } (for newcomers, and when healed). c: where the corpse starts, { p, q, v }.
import { Quaternion } from "three";
import { inPvp } from "./map.js";
import { bodyOf, settle } from "./walk.js";
import { depenetrate } from "./locomotion.js";
import { addWound, packWounds, unpackSpot, unpackWounds } from "./damage.js";
import { ARM_L, BODY, HOLD, SHOULDERS, aimTurn, createLimpArms, cutArm, follow, gripOf, looseArm, packGrip, palmOf, pcArm, pcGrips, pcReach, shoulderGrip, shoulderOf, solve, spotAhead, spotNear, unpackGrip } from "./hold.js";

export const GRAB = {
  ANSWER: 1.5,       // seconds to wait for the other player's game to agree
  LONGEST: 15,       // seconds you can hold somebody before they slip out
  THROW: 1.35,       // a throw is this much faster than your hand
  FASTEST: 12,       // metres per second
  THROW_PC: 10,      // how fast a PC player throws, where they look
  HARD: 3,           // let go slower than this and it is only dropped: that never kills
  DEADLY: 3.2,       // a thrown gronk that hits anything this fast dies: walls, floor, ceiling, crates
  GRAVITY: 9,
  FLIGHT: 3          // seconds after which a throw is over, whatever happens
};
export const BLAST = {
  KILL: 1.7,         // an explosion this close kills a gronk in the PVP zone, in metres
  TEAR: 0.85,        // and this close it tears it in half
  FAR: 4.4,          // up to here it knocks everybody back
  PUSH: [3, 7.5],    // how fast: at the edge, in the middle
  LIFT: [2, 4.2]     // and up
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
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const good = (list, most) => Array.isArray(list) && list.length === 3 && list.every((v) => Number.isFinite(v) && Math.abs(v) < most);
const round = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 100) / 100);

// me: { state, pose, form(), alive(), send(name, data), clear(a, b): nothing in between?, id }. others: Map id -> { form, pose, seen(), surface(point, dir), joints(i): shoulder, elbow and wrist }. me.surface(point, dir): the same for my own gronk. me.busy(hand): does it hold a barrel (objects.js)?
// onDeath(how): I die. how: { kind: which kill sound, p, n: the wall, c: the corpse, torn: null or { mode, side, by, grips, hands: [holds the body, holds the rest] } }.
// onPunch({ id, hand, at, strong }): I hit somebody. onHurt(id, wounds, news): somebody's wounds changed, "" = mine. news: null, or { newest, strong, kind, by, c, mode }; kind -1 = still alive; by "boom" = an explosion.
// onArm(id, { arm, by, h, g, c }): somebody lost an arm, "" = me. others also get lost: [left, right], which arms they no longer have.
// onGrab(hand), onPull(k, hands, dt): how near the rip is, 0 to 1.
// What is left of a gronk that was ripped apart stays in those hands: see corpse_hands.js.
export function createPvp({ me, others, vector, onDeath, onPunch = () => {}, onHurt = () => {}, onArm = () => {}, onStand = () => {}, onGrab = () => {}, onPull = () => {}, onChange = () => {} }) {
  let mine = null;               // the gronk I hold: { id, grips: [left, right], order: hands, the first one first, time, sure, asked: seconds since I asked for a rip }
  let holder = null;             // who holds me: { id, grips, order, time }
  let flight = null;             // I was thrown: { time, hard }
  let hang = null;               // how my body hangs meanwhile: { quat, k: 1 = completely, spin }
  let pc = null;                 // the cheese pull of a PC player: { mode, time, axis, spot }
  const limp = createLimpArms();
  const pulled = [false, false], trail = [[], []], carried = new Map(); // carried: gronk id -> { by, grips, order, time }, everybody who is being held right now
  const tmp = vector(), at = vector(), way = vector(), turn = new Quaternion();
  let down = null;               // I am on my back: { time, yaw, foot, vel, landed, up: seconds since I started to get up, or null }
  const lost = [false, false];   // arms I no longer have
  let used = false;              // PC: the key for pulling must be let go before the next pull
  let hits = 0, wounds = [], sore = 0; // punches I have taken, what they look like, and seconds until the next one counts
  const wait = [0, 0], rest = new Map(); // wait: a trigger pulled while the hand is fast may be the start of a fist. rest: gronk id -> seconds until I can punch it again

  const canGrab = (id, other) => other.form !== "rictus" && other.seen() && inPvp(other.pose.headPos) && inPvp(me.pose.headPos) && !carried.has(id);
  // Whom would this hand grab, and where? aim: where a PC player looks, null in VR. only: nobody but this one.
  function reach(hand, aim, only = null) {
    let best = null;
    const mineHand = me.pose.hands[hand];
    if (!mineHand && !aim) return null;
    for (const [id, other] of others) {
      if (only ? id !== only : !canGrab(id, other)) continue;
      const spot = aim ? spotAhead(other, me.pose.headPos, aim) : spotNear(other, palmOf(mineHand, at));
      if (spot && spot.far < (best?.spot.far ?? Infinity) && (!aim || me.clear(me.pose.headPos, other.pose.headPos))) best = { id, spot };
    }
    return best;
  }
  function take(hand, { id, spot }, aim = null) {
    const other = others.get(id);
    const held = aim ? { quat: aimTurn(aim) } : me.pose.hands[hand], grip = gripOf(spot, held, other.pose.headQuat);
    if (!mine) { mine = { id, grips: [null, null], order: [], time: 0, sure: false, asked: 1 }; carried.set(id, { by: me.id, grips: mine.grips, order: mine.order, time: 0 }); }
    mine.grips[hand] = grip;
    if (!mine.order.includes(hand)) mine.order.push(hand);
    const { pull } = solve(mine, me.pose.hands);
    if (pull) grip.z = pull.raw; // pulling starts from here
    me.send("grab", { t: id, h: hand, g: packGrip(grip) });
    onGrab(hand);
    onChange();
  }
  // One hand lets go. v: how fast that hand moves.
  function release(hand, v) {
    if (!mine?.grips[hand]) return;
    if (!mine.grips[1 - hand]) { letGo(v); return; }
    mine.grips[hand] = null; mine.order.splice(mine.order.indexOf(hand), 1);
    if (mine.grips[1 - hand].z) mine.grips[1 - hand].z = null;
    me.send("free", { t: mine.id, h: hand });
  }
  function letGo(v) {
    if (!mine) return;
    const other = others.get(mine.id), from = other?.pose.headPos ?? me.pose.headPos;
    me.send("throw", { t: mine.id, p: round(from), v: round(v) });
    if (other) other.fling = { time: 0, p: { x: from.x, y: from.y, z: from.z }, v: { ...v } }; // draw it at once; their own answer takes a moment
    carried.delete(mine.id);
    mine = pc = null;
    onChange();
  }
  const still = { x: 0, y: 0, z: 0 };
  // How fast a hand moved just now, as a throw.
  function throwOf(list) {
    const v = { x: 0, y: 0, z: 0 };
    if (list.length < 3) return v;
    const a = list[0], b = list.at(-1), time = list.slice(1).reduce((sum, [t]) => sum + t, 0) || 1, speed = (Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) / time) * GRAB.THROW, k = (GRAB.THROW / time) * (speed > GRAB.FASTEST ? GRAB.FASTEST / speed : 1);
    return { x: (b[1] - a[1]) * k, y: (b[2] - a[2]) * k, z: (b[3] - a[3]) * k };
  }
  const dropAll = () => { if (mine) letGo(still); };
  // Is somebody in my hands who was just pulled far enough?
  function pulling(dt) {
    mine.asked += dt;
    const { pull } = solve(mine, me.pose.hands);
    if (!pull || !mine.sure) return;
    if (pull.k > 0) onPull(Math.min(1, pull.k), [pull.anchor, pull.hand], dt);
    if (pull.k >= 1 && mine.asked > 0.4) { mine.asked = 0; me.send("rip", { t: mine.id, m: pull.mode }); }
  }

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
    if (!pose || me.busy(hand) || mine?.grips[hand] || list.length < 4 || pose.curls[1] < PUNCH.FIST || pose.curls[2] < PUNCH.FIST) return;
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
  function knock(dir, strong, far = PUNCH.PUSH[strong ? 1 : 0], lift = PUNCH.LIFT[strong ? 1 : 0]) {
    const flat = Math.hypot(dir[0], dir[2]) || 1, push = far / flat;
    if (down && down.up === null) { down.vel.x += dir[0] * push * 0.4; down.vel.z += dir[2] * push * 0.4; down.vel.y = 0.9; return; } // already lying there: it does not take longer
    const eyes = me.pose.headPos, front = tmp.set(0, 0, -1).applyQuaternion(me.pose.headQuat);
    down = { time: 0, yaw: down ? down.yaw : Math.atan2(-front.x, -front.z), from: down ? down.tip : 0, tip: down ? down.tip : 0, foot: down ? down.foot : { x: eyes.x, y: eyes.y - EYES, z: eyes.z }, vel: { x: dir[0] * push, y: lift, z: dir[2] * push }, landed: false, up: null };
    flight = null;
    onChange();
  }
  const show = () => me.send("wounds", { w: packWounds(wounds), a: lost.map(Number) });
  const heal = () => { if (wounds.length || lost[0] || lost[1]) { hits = 0; wounds = []; lost[0] = lost[1] = false; show(); onHurt("", wounds, null); } };
  // One of my arms comes off. pull: see solve(), hands: those of Rictus. He still has the rest of me in his other hand.
  function loseArm({ arm, anchor, hand }, hands, by) {
    const { start, grip } = looseArm(arm, holder.grips[hand], hands[hand], shoulderOf(arm, me.pose.headPos, hang.quat, null), hang.quat), rest = holder.grips[anchor], g = packGrip(grip);
    lost[arm] = true;
    holder.grips[hand] = null; holder.order = [anchor]; rest.z = null; holder.time = 1;
    if (rest.b === ARM_L + arm) holder.grips[anchor] = shoulderGrip(arm, hands[anchor], hang.quat);
    me.send("arm", { by, i: arm, h: hand, g, c: start });
    tell();
    onArm("", { arm, by, h: hand, g, c: start });
    onChange();
  }

  // Tells the room who has me, and how.
  const tell = () => { carried.set(me.id, { by: holder.id, grips: holder.grips, order: holder.order, time: 0 }); me.send("held", { by: holder.id, g: holder.grips.map(packGrip), o: holder.order }); };
  // Where my corpse starts.
  const corpse = (v) => ({ p: round(me.pose.headPos), q: (hang ? hang.quat : me.pose.headQuat).toArray().map((x) => Math.round(x * 1000) / 1000), v: round(v) });
  const over = () => { holder = flight = down = hang = null; limp.stop(); carried.delete(me.id); onChange(); };
  // Hanging by one arm: like a weight on a rope, but the floor and walls are in the way.
  function dangle(dt, eyes, { ropes }, boxes) {
    const { vel } = me.state, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, balls = bodyOf(1);
    const facing = way.set(0, 0, -1).applyQuaternion(hang.quat); // it straightens up under the arm
    let yaw = Math.hypot(facing.x, facing.z) > 0.2 ? Math.atan2(-facing.x, -facing.z) : 0;
    if (ropes[0] && ropes[1]) { const across = tmp.subVectors(ropes[1].palm, ropes[0].palm); if (Math.hypot(across.x, across.z) > 0.15) yaw = Math.atan2(-across.z, across.x); } // by both arms: spread out between the hands
    hang.quat.slerp(turn.setFromAxisAngle(tmp.set(0, 1, 0), yaw), 1 - Math.exp(-dt * 6));
    const list = ropes.map((r, i) => r && { palm: r.palm, long: r.u * HOLD.ARM, shoulder: vector().copy(SHOULDERS[i]).applyQuaternion(hang.quat) }).filter(Boolean), offs = list.map(() => vector());
    for (let i = 0; i < n; i++) {
      vel.y -= GRAB.GRAVITY * h;
      const old = way.copy(eyes);
      eyes.x += vel.x * h; eyes.y += vel.y * h; eyes.z += vel.z * h;
      for (let k = 0; k < (list.length > 1 ? 4 : 1); k++) {
        list.forEach(({ palm, long, shoulder }, j) => { const off = offs[j].copy(eyes).add(shoulder).sub(palm), far = off.length(); off.multiplyScalar(far > long ? (far - long) / far : 0); });
        const share = offs.filter((off) => off.lengthSq() > 0).length || 1;
        for (const off of offs) eyes.addScaledVector(off, -1 / share);
      }
      const out = settle({ x: eyes.x, y: eyes.y - EYES, z: eyes.z }, boxes, balls).pos;
      if (list.every(({ palm, long, shoulder }) => tmp.set(out.x, out.y + EYES, out.z).add(shoulder).distanceTo(palm) < long + 0.5)) eyes.set(out.x, out.y + EYES, out.z); // far behind a wall: go through it rather than get stuck
      const drag = 1 - 1.2 * h;
      vel.x = ((eyes.x - old.x) / h) * drag; vel.y = ((eyes.y - old.y) / h) * drag; vel.z = ((eyes.z - old.z) / h) * drag;
      const speed = Math.hypot(vel.x, vel.y, vel.z); if (speed > 9) { vel.x *= 9 / speed; vel.y *= 9 / speed; vel.z *= 9 / speed; }
    }
  }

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
    get full() { return Boolean(mine); }, // are my hands full?
    get pulling() { return Boolean(pc); },
    get held() { return holder; },
    get flying() { return flight; },
    // How my body hangs while I am held or thrown: { quat, k: 0 to 1, hands: where my limp hands are, pull: see solve() }, or null.
    get hang() { return hang && { quat: hang.quat, k: hang.k, hands: limp.now, pull: hang.pull }; },
    get hits() { return hits; },
    lost,
    // How far I am on my back: { k: 0 to 1, yaw: which way I faced, landed }, or null.
    get tip() { return down && { k: down.tip, yaw: down.yaw, landed: down.landed }; },
    // A punch on a PC reaches as far as the arm. speed: how fast I am moving that way.
    strike(aim, speed, hand) { const found = me.form() === "rictus" && me.alive() ? inFront(aim) : null; return Boolean(found && hit(found.id, me.pose.headPos, found.dir, speed > PUNCH.STRONG_PC, hand)); },
    canStrike: (aim) => me.form() === "rictus" && me.alive() && Boolean(inFront(aim)),
    // Something exploded at p. Everybody works out for themselves what it does to them.
    blast(p) {
      if (!me.alive()) return;
      const rictus = me.form() === "rictus", size = me.state.size, chest = vector().set(0, -0.24, 0.11).multiplyScalar(size).applyQuaternion(me.pose.headQuat).add(me.pose.headPos), dir = chest.clone().sub(p);
      const far = dir.length() * (me.clear({ x: p.x, y: p.y + 0.15, z: p.z }, chest) ? 1 : 1.8); // something in between takes most of it
      if (far > BLAST.FAR) return;
      const near = 1 - far / BLAST.FAR, mix = ([lo, hi]) => lo + (hi - lo) * near;
      if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
      dir.normalize();
      const flat = Math.hypot(dir.x, dir.z) || 1, v = { x: (dir.x / flat) * mix(BLAST.PUSH), y: mix(BLAST.LIFT), z: (dir.z / flat) * mix(BLAST.PUSH) };
      if (rictus) { // only thrown back
        dropAll();
        flight = { time: 0, hard: false, from: null };
        me.state.vel = v; me.state.history = []; me.state.wasTouching = false;
        onChange();
        return;
      }
      const spot = me.surface(p, dir), strong = near > 0.45, dead = far < BLAST.KILL && inPvp(me.pose.headPos), kind = dead ? Math.floor(Math.random() * 3) : -1, mode = far < BLAST.TEAR ? 2 : 0;
      if (spot) wounds = addWound(wounds, spot, strong); // looks bad, but does not count as a punch
      const newest = Math.max(0, wounds.findIndex((w) => spot && Math.hypot(...w.p.map((x, i) => x - spot.p[i])) < 0.09)), c = dead ? corpse(v) : undefined;
      me.send("hurt", { by: "boom", w: packWounds(wounds), i: newest, s: strong ? 1 : 0, k: kind, c, m: mode });
      if (dead) over();
      else {
        if (holder) { holder = hang = null; limp.stop(); carried.delete(me.id); me.send("loose", {}); }
        knock([dir.x / flat, 0, dir.z / flat], strong, mix(BLAST.PUSH), mix(BLAST.LIFT));
      }
      onHurt("", wounds, { newest, strong, kind, by: "boom", c, mode });
    },
    // A door came down on me. On an arm: that is off. turn: which way my body faces.
    cut(i, turn) {
      const hand = me.pose.hands[i];
      if (lost[i] || !hand) return;
      const c = cutArm(i, hand.pos, shoulderOf(i, me.pose.headPos, turn, null), turn);
      lost[i] = true;
      me.send("arm", { by: "door", i, h: 0, g: null, c });
      onArm("", { arm: i, by: "door", h: 0, g: null, c });
      onChange();
    },
    // On the rest of me: cut in half.
    crush() {
      const kind = 2, c = corpse(still), grips = [null, null];
      me.send("torn", { by: "door", m: 2, s: 1, k: kind, g: grips, a: 0, l: 1, c });
      over();
      onDeath({ kind, p: me.pose.headPos, n: null, c, torn: { mode: 2, side: 1, by: "door", grips, hands: [0, 1] } });
    },
    // Somebody new came in: show them my wounds.
    introduce() { if (wounds.length || lost[0] || lost[1]) show(); },
    // Nothing of this goes on after a death, a change of body or a trip to the other map.
    reset() {
      dropAll();
      if (holder) me.send("loose", {});
      mine = pc = holder = flight = down = hang = null; limp.stop(); sore = 0; wait[0] = wait[1] = 0; rest.clear();
      heal();
      trail[0].length = trail[1].length = 0;
      pulled[0] = pulled[1] = false;
      carried.delete(me.id);
    },
    // ---- The cheese pull on a PC ----
    // The right hand holds the body, the left one pulls: mode 1 = the head, 2 = the other side, 3 = an arm. null = let go of it.
    pcPull(mode) {
      if (!mode) used = false; else if (used) return;
      if (!mode || (pc && pc.mode !== mode)) { if (pc && mine) release(0, still); pc = null; return; }
      if (pc || !mine?.sure || mine.grips[0] || !mine.grips[1]) return;
      const other = others.get(mine.id), quat = other.pose.headQuat, arm = mode === 3 ? pcArm(mine.grips[1], me.pose.hands[1], quat, (i) => !other.lost?.[i]) : 0;
      if (arm < 0) return;
      const { one, two, start } = pcGrips(mode, me.pose.hands[1], quat, arm);
      mine.grips[1] = one; mine.grips[0] = two; mine.order.splice(0, 2, 1, 0);
      me.send("grab", { t: mine.id, h: 1, g: packGrip(one) });
      me.send("grab", { t: mine.id, h: 0, g: packGrip(two) });
      pc = start;
      onGrab(0);
    },
    // Moves the left hand along with it. hands: the poses of both hands.
    pcHands(dt, hands) {
      if (!pc || !mine?.grips[1]) { pc = null; return; }
      pcReach(pc, dt, mine.grips[1], hands);
    },
    // What a click would do on a PC: "grab", or "throw" with the keys that pull something off, like "throw RTG"; or null.
    offer(aim) { return me.form() !== "rictus" || !me.alive() ? null : mine ? `throw RT${others.get(mine.id)?.lost?.every(Boolean) ? "" : "G"}` : reach(1, aim) ? "grab" : null; },
    // Once a frame, for whoever is Rictus. pulls: are the triggers down? [left, right]. aim: where a PC player looks, null in VR.
    update(dt, pulls, aim = null) {
      for (const [id, c] of carried) if ((c.time += dt) > GRAB.LONGEST + 2 || (id !== me.id && !others.has(id)) || (c.by !== me.id && !others.has(c.by))) carried.delete(id);
      for (const [id, left] of rest) if (left <= dt) rest.delete(id); else rest.set(id, left - dt);
      if (me.form() !== "rictus" || !me.alive()) { dropAll(); pulled[0] = pulls[0]; pulled[1] = pulls[1]; return; }
      if (mine && (!inPvp(me.pose.headPos) || (others.has(mine.id) && !inPvp(others.get(mine.id).pose.headPos)))) dropAll(); // nobody is carried into the safe zone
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
        if (me.busy(i)) grab = false;
        if (grab && !mine) { const found = reach(i, aim); if (found) take(i, found, aim); }
        else if (grab && !aim && !mine.grips[i]) { const found = reach(i, null, mine.id); if (found) take(i, found); } // the other hand as well
        else if (up && mine?.grips[i]) {
          if (aim) { mine.grips[0] = null; letGo({ x: aim.x * GRAB.THROW_PC, y: aim.y * GRAB.THROW_PC + 0.8, z: aim.z * GRAB.THROW_PC }); }
          else release(i, throwOf(list));
        }
      }
      if (!mine) return;
      mine.time += dt;
      const victim = others.get(mine.id);
      if (!victim || !victim.seen()) { carried.delete(mine.id); mine = null; onChange(); }
      else if (!mine.sure && mine.time > GRAB.ANSWER) { carried.delete(mine.id); mine = null; onChange(); } // their game did not agree
      else if (mine.time > GRAB.LONGEST) letGo(still);
      else pulling(dt);
    },
    // A message from another player.
    receive(name, data, from) {
      const other = others.get(from);
      if (!other || !data) return;
      if (name === "grab" && data.t === me.id) {
        const hand = data.h === 0 ? 0 : 1, grip = unpackGrip(data.g), o = other.pose.headPos, p = me.pose.headPos;
        if (!grip || (grip.b >= ARM_L && lost[grip.b - ARM_L]) || !me.alive() || me.form() === "rictus" || other.form !== "rictus" || !inPvp(p) || (holder && holder.id !== from) || Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) > 4) return;
        if (!holder) {
          holder = { id: from, grips: [null, null], order: [], time: 0 };
          hang = { quat: me.pose.headQuat.clone(), k: 1, spin: null, pull: null };
          limp.stop(); limp.start(me.pose.hands, p, me.pose.headQuat);
          flight = down = null;
          me.state.vel = { x: 0, y: 0, z: 0 };
        }
        holder.grips[hand] = grip;
        if (!holder.order.includes(hand)) holder.order.push(hand);
        tell();
        onChange();
      } else if (name === "free" && data.t === me.id && holder?.id === from) {
        const hand = data.h === 0 ? 0 : 1;
        if (!holder.grips[hand] || !holder.grips[1 - hand]) return;
        holder.grips[hand] = null; holder.order = [1 - hand]; holder.grips[1 - hand].z = null;
        tell();
      } else if (name === "held") {
        const grips = Array.isArray(data.g) ? [0, 1].map((i) => unpackGrip(data.g[i])) : [null, null];
        if (data.by === me.id) { if (mine?.id === from) mine.sure = true; else me.send("throw", { t: from, p: null, v: [0, 0, 0] }); } // let go before they answered
        else if (others.has(data.by) && (grips[0] || grips[1])) { // somebody else has them
          carried.set(from, { by: data.by, grips, order: (Array.isArray(data.o) ? data.o : []).filter((h) => grips[h]), time: 0 });
          if (mine?.id === from) { mine = pc = null; onChange(); }
        }
      } else if (name === "throw") {
        carried.delete(data.t);
        if (data.t !== me.id || holder?.id !== from || !good(data.v, 40)) return;
        holder = null;
        const speed = Math.hypot(...data.v), k = speed > GRAB.FASTEST ? GRAB.FASTEST / speed : 1, p = me.pose.headPos;
        flight = { time: 0, hard: speed > GRAB.HARD, from: good(data.p, 500) && Math.hypot(data.p[0] - p.x, data.p[1] - p.y, data.p[2] - p.z) < 2.5 ? data.p : null };
        me.state.vel = { x: data.v[0] * k, y: data.v[1] * k, z: data.v[2] * k };
        if (hang) { hang.pull = null; hang.spin = speed > 1 ? { axis: vector().set(data.v[2], 0, -data.v[0]).normalize(), speed: Math.min(6, speed * 0.7) } : null; }
        onChange();
      } else if (name === "rip" && data.t === me.id && holder?.id === from && me.alive()) {
        const { pull } = solve(holder, other.pose.hands);
        if (!pull || pull.mode !== data.m || pull.k < 0.4) return; // their picture runs a little behind, so not exactly 1
        if (pull.mode === 3) { loseArm(pull, other.pose.hands, from); return; }
        const kind = pull.mode === 1 ? 1 : 2, c = corpse(still), grips = holder.grips, hands = [pull.anchor, pull.hand];
        me.send("torn", { by: from, m: pull.mode, s: pull.side, k: kind, g: grips.map(packGrip), a: hands[0], l: hands[1], c });
        over();
        onDeath({ kind, p: me.pose.headPos, n: null, c, torn: { mode: pull.mode, side: pull.side, by: from, grips, hands } });
      } else if (name === "punch" && data.t === me.id) {
        const spot = unpackSpot(data), o = other.pose.headPos, p = me.pose.headPos;
        if (!spot || !good(data.d, 1.5) || sore > 0 || flight || !me.alive() || me.form() === "rictus" || other.form !== "rictus" || !(inPvp(p) || down) || Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) > 4) return;
        const strong = data.s === 1;
        sore = PUNCH.AGAIN * 0.7; hits++;
        wounds = addWound(wounds, spot, strong);
        const newest = wounds.reduce((best, w, i) => (Math.hypot(...w.p.map((v, k) => v - spot.p[k])) < Math.hypot(...wounds[best].p.map((v, k) => v - spot.p[k])) ? i : best), 0), kind = hits > PUNCH.SURVIVES ? Math.floor(Math.random() * 3) : -1;
        const c = kind >= 0 ? corpse({ x: data.d[0] * 2.6, y: 1.4, z: data.d[2] * 2.6 }) : undefined;
        me.send("hurt", { by: from, w: packWounds(wounds), i: newest, s: data.s === 1 ? 1 : 0, k: kind, c });
        if (kind >= 0) over();
        else if (!holder) knock(data.d, strong);
        onHurt("", wounds, { newest, strong, kind, by: from, c });
      } else if (name === "arm") {
        const arm = data.i === 0 ? 0 : 1, h = data.h === 0 ? 0 : 1;
        other.lost ??= [false, false]; other.lost[arm] = true;
        if (data.by === me.id && mine?.id === from) { // I have the arm now, and the rest of them in my other hand
          const rest = 1 - h, was = mine.grips[rest];
          if (mine.grips[h]?.b === ARM_L + arm) { mine.grips[h] = null; mine.order.splice(0, 2, ...mine.order.filter((k) => k !== h)); }
          if (was) was.z = null;
          if (was?.b === ARM_L + arm && me.pose.hands[rest]) { mine.grips[rest] = shoulderGrip(arm, me.pose.hands[rest], other.pose.headQuat); me.send("grab", { t: from, h: rest, g: packGrip(mine.grips[rest]) }); }
          if (pc) used = true;
          pc = null; mine.time = 1;
          if (!mine.grips[0] && !mine.grips[1]) letGo(still); // that hand had already opened
        }
        onArm(from, { arm, by: data.by, h, g: data.g, c: data.c });
      } else if (name === "hurt" || name === "wounds") {
        const list = unpackWounds(data.w);
        if (!list) return;
        if (name === "wounds") other.lost = [0, 1].map((i) => data.a?.[i] === 1);
        const kind = [0, 1, 2].includes(data.k) ? data.k : -1;
        if (kind >= 0) { carried.delete(from); if (mine?.id === from) { mine = pc = null; onChange(); } }
        onHurt(from, list, name === "hurt" ? { newest: list[data.i] ? data.i : 0, strong: data.s === 1, kind, by: data.by, c: data.c, mode: data.m === 2 ? 2 : 0 } : null);
      } else if (name === "loose" || name === "splat" || name === "torn") {
        carried.delete(from);
        if (mine?.id === from) { mine = pc = null; onChange(); }
      }
    },
    // Moves me while I am held or thrown. head: my eyes, measured from state.pos. Returns false when I can move by myself.
    moveMe(dt, head, boxes) {
      sore = Math.max(0, sore - dt);
      if (down) return lie(dt, head, boxes);
      if (holder) {
        holder.time += dt;
        const other = others.get(holder.id);
        if (!other || other.form !== "rictus" || holder.time > GRAB.LONGEST + 1 || !other.seen() || !inPvp(other.pose.headPos)) { holder = null; flight = { time: 0, hard: false, from: null }; carried.delete(me.id); me.send("loose", {}); onChange(); return true; }
        const s = me.state.pos, eyes = at.set(s.x + head.x, s.y + head.y, s.z + head.z), now = solve(holder, other.pose.hands);
        if (now.pos) { follow(now, eyes, hang.quat, dt, holder.time, 16); me.state.vel = { x: 0, y: 0, z: 0 }; }
        else if (now.rope >= 0) dangle(dt, eyes, now, boxes);
        hang.pull = now.pull; hang.k = 1;
        limp.step(dt, eyes, hang.quat, now.pull, now.arms);
        me.state.pos = { x: eyes.x - head.x, y: eyes.y - head.y, z: eyes.z - head.z };
        me.state.grounded = false;
        return true;
      }
      if (hang) {
        if (flight) { if (hang.spin) hang.quat.premultiply(turn.setFromAxisAngle(hang.spin.axis, hang.spin.speed * dt)); }
        else if ((hang.k -= dt / 0.3) <= 0) { hang = null; limp.stop(); } // on its own feet again
        if (hang) limp.step(dt, at.set(me.state.pos.x + head.x, me.state.pos.y + head.y, me.state.pos.z + head.z), hang.quat);
      }
      if (!flight) return false;
      const { state } = me, vel = state.vel, step = Math.min(dt, 0.05);
      if (flight.from) { state.pos = { x: flight.from[0] - head.x, y: flight.from[1] - head.y, z: flight.from[2] - head.z }; flight.from = null; }
      flight.time += dt;
      vel.y -= GRAB.GRAVITY * step;
      const n = Math.max(1, Math.ceil((Math.hypot(vel.x, vel.y, vel.z) * step) / 0.08)), h = step / n, balls = bodyOf(state.size);
      // In VR the head is not straight above state.pos, so the balls are measured from the head.
      let foot = { x: state.pos.x + head.x, y: state.pos.y + head.y - balls[0][0], z: state.pos.z + head.z };
      state.grounded = false;
      for (let i = 0; i < n && flight; i++) {
        const out = settle({ x: foot.x + vel.x * h, y: foot.y + vel.y * h, z: foot.z + vel.z * h }, boxes, balls);
        foot = out.pos;
        for (const normal of out.normals) {
          const into = -(vel.x * normal.x + vel.y * normal.y + vel.z * normal.z);
          if (into <= 0) continue;
          const speed = Math.hypot(vel.x, vel.y, vel.z);
          if (flight.hard && (into > GRAB.DEADLY || (speed > 5 && flight.time > 0.12))) { // any surface will do, also one it only skims. Not in the very first moment: it may still touch the floor where it was let go
            const p = { x: foot.x, y: foot.y + 0.36, z: foot.z }, kind = Math.floor(Math.random() * 3), back = into * 1.25;
            state.pos = { x: foot.x - head.x, y: foot.y + balls[0][0] - head.y, z: foot.z - head.z };
            me.pose.headPos.set(foot.x, foot.y + balls[0][0], foot.z);
            const c = corpse({ x: (vel.x + normal.x * back) * 0.5, y: (vel.y + normal.y * back) * 0.5, z: (vel.z + normal.z * back) * 0.5 });
            me.send("splat", { p: round(p), n: round(normal), k: kind, c });
            over();
            onDeath({ kind, p, n: normal, c, torn: null });
            return true;
          }
          vel.x += normal.x * into; vel.y += normal.y * into; vel.z += normal.z * into;
          if (normal.y > 0.6 && !(flight.hard && Math.hypot(vel.x, vel.z) > 3)) { flight = null; state.grounded = true; onChange(); break; } // back on the ground: survived
        }
      }
      if (flight && flight.time > GRAB.FLIGHT) { flight = null; onChange(); }
      state.pos = { x: foot.x - head.x, y: foot.y + balls[0][0] - head.y, z: foot.z - head.z };
      return true;
    },
    good
  };
}
