// What a player who is Rictus can do with corpses: pick them up anywhere, throw them, and pull them apart again (the "double cheese pull").
// A whole corpse can lose its head or be torn in half. A body without a head can still be torn in half. Arms come off everything that has them.
// The corpses themselves are in corpse.js; this decides what my own hands do. Whoever holds a piece says what happens to it.
// Messages: "cgrab" { t: whose corpse, i: piece, h: hand, g: grip }, "cfree" { t, i, h: one hand let go, the other still holds }, "drop" { t, i, p, q, v }, "crip" { t, i, m: 1 = head, 2 = in half, 3 = an arm, s: side (which arm: 0 or 1), a, l: hands, k: which kill sound }.
import * as THREE from "three";
import { aimTurn, gripOf, packGrip, palmOf, pcArm, pcGrips, pcReach, solve, unpackGrip } from "./hold.js";

const THROW = 1.35, FASTEST = 12;    // a throw is this much faster than the hand; metres per second
const THROW_PC = 9, PC_KEEPS = 0.8;  // PC: throwing speed, and how long the left hand keeps what it just tore off, in seconds
const FIST = 2.4;                    // a hand faster than this is punching, not grabbing

// corpses: see corpse.js. me: { id, pose, able(): am I Rictus and free to act?, busy(hand): does it hold something else?, send(name, data), clear(a, b) }.
// onGrab(hand), onPull(k, hands, dt), onRip(piece, mode, kind, mine, arm): somebody tore a corpse apart, mine: was it me?
export function createCorpseHands({ corpses, me, onGrab, onPull, onRip }) {
  const pulled = [false, false], trail = [[], []];
  let used = false; // the key for pulling must be let go before the next pull
  let pc = null; // the cheese pull of a PC player, see pcReach() in hold.js
  const still = () => new THREE.Vector3();
  // What a hand of mine holds: { id, i, piece }, or null.
  function held(hand) {
    for (const [id, { pieces }] of corpses.all) for (let i = 0; i < pieces.length; i++) if (pieces[i].hold?.by === me.id && pieces[i].hold.grips[hand]) return { id, i, piece: pieces[i] };
    return null;
  }
  function setGrip({ id, i, piece }, hand, grip) {
    piece.hold ??= { by: me.id, grips: [null, null], order: [], time: 0 };
    piece.hold.grips[hand] = grip;
    if (!piece.hold.order.includes(hand)) piece.hold.order.push(hand);
    return () => me.send("cgrab", { t: id, i, h: hand, g: packGrip(grip) });
  }
  function take(hand, found, aim = null) {
    const turn = aim ? { quat: aimTurn(aim) } : me.pose.hands[hand], grip = gripOf(found.spot, turn, found.piece.pose.headQuat), tell = setGrip(found, hand, grip);
    const { pull } = solve(found.piece.hold, me.pose.hands);
    if (pull) grip.z = pull.raw; // pulling starts from here
    tell();
    onGrab(hand);
  }
  function drop(hand, v) {
    const mine = held(hand);
    if (!mine) return;
    const { id, i, piece } = mine, other = piece.hold.grips[1 - hand];
    if (other) {
      piece.hold.grips[hand] = null; piece.hold.order = [1 - hand]; other.z = null;
      me.send("cfree", { t: id, i, h: hand });
      return;
    }
    if (v.length() > FASTEST) v.setLength(FASTEST);
    const start = corpses.release(id, i, v);
    if (start) me.send("drop", { t: id, i, ...start });
  }
  function throwOf(list) {
    if (list.length < 3) return still();
    const from = list[0], to = list.at(-1), time = list.slice(1).reduce((sum, [t]) => sum + t, 0) || 1;
    return still().set(to[1] - from[1], to[2] - from[2], to[3] - from[3]).multiplyScalar(THROW / time);
  }
  // How fast a hand moves right now.
  const speed = (list) => { const a = list.at(-4), b = list.at(-1); return a ? Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) / (list.slice(-3).reduce((sum, [t]) => sum + t, 0) || 1) : 0; };
  function rip({ id, i, piece }, { mode, side: way, arm, anchor, hand }) {
    const kind = mode === 2 ? 2 : 1, side = mode === 3 ? arm : way;
    me.send("crip", { t: id, i, m: mode, s: side, a: anchor, l: hand, k: kind });
    onRip(piece, mode, kind, true, arm);
    corpses.rip(id, i, mode, side, [anchor, hand]);
    if (pc && mode === 3) used = true;
    pc = null;
  }
  return {
    holding: (hand) => held(hand) !== null,
    get full() { return Boolean(held(0) || held(1)); },
    get pulling() { return Boolean(pc); },
    // What a click would do on a PC: "lift", or "heave" (throw) with the keys that pull something off, like "heave RTG"; or null.
    offer(aim) {
      const mine = held(1);
      if (mine) return `heave ${mine.piece.can.map((mode) => " RTG"[mode]).join("")}`;
      return me.able() && !held(0) && corpses.pick({ eye: me.pose.headPos, aim, by: me.id, clear: me.clear }) ? "lift" : null;
    },
    click(aim) {
      if (held(1)) { this.pcPull(null); drop(0, still()); drop(1, aim.clone().multiplyScalar(THROW_PC).add(still().set(0, 0.8, 0))); return; }
      const found = me.able() && corpses.pick({ eye: me.pose.headPos, aim, by: me.id, clear: me.clear });
      if (found) take(1, found, aim);
    },
    // PC: the left hand lets go of what it just tore off.
    free() { if (!pc) drop(0, still()); },
    // PC: mode 1 = pull the head off (R), 2 = tear in half (T), 3 = pull an arm off (G), null = stop.
    pcPull(mode) {
      if (!mode) used = false; else if (used) return;
      if (!mode || (pc && pc.mode !== mode)) { if (pc) drop(0, still()); pc = null; return; }
      const mine = held(1);
      if (pc || !mine || held(0) || !mine.piece.can.includes(mode)) return;
      const quat = mine.piece.pose.headQuat, arm = mode === 3 ? pcArm(mine.piece.hold.grips[1], me.pose.hands[1], quat, (k) => Boolean(mine.piece.arms[k])) : 0;
      if (arm < 0) return;
      const { one, two, start } = pcGrips(mode, me.pose.hands[1], quat, arm);
      const tell = [setGrip(mine, 1, one), setGrip(mine, 0, two)];
      mine.piece.hold.order = [1, 0];
      for (const say of tell) say();
      pc = start;
      onGrab(0);
    },
    pcHands(dt, hands) {
      const mine = held(1);
      if (!pc || !mine?.piece.hold.grips[0]) { pc = null; return; }
      pcReach(pc, dt, mine.piece.hold.grips[1], hands);
    },
    // Once a frame. pulls: are the triggers down? null on a PC.
    update(dt, pulls) {
      const able = me.able();
      for (const h of [0, 1]) {
        const hand = me.pose.hands[h], list = trail[h];
        if (hand) { list.push([dt, hand.pos.x, hand.pos.y, hand.pos.z]); if (list.length > 7) list.shift(); } else list.length = 0;
        const mine = held(h);
        if (!able) { if (mine) drop(h, still()); if (pulls) pulled[h] = pulls[h]; continue; }
        if (!pulls) { // a PC player's left hand only helps with pulling
          if (h === 0 && mine && !pc && mine.piece.hold.time > PC_KEEPS) drop(0, still());
          continue;
        }
        const pull = pulls[h] && !pulled[h];
        pulled[h] = pulls[h];
        if (mine && !pulls[h]) drop(h, throwOf(list));
        else if (!mine && pull && hand && !me.busy(h) && speed(list) < FIST) { const found = corpses.pick({ palm: palmOf(hand), by: me.id }); if (found) take(h, found); }
      }
      if (!able) { pc = null; return; }
      const mine = held(0);
      if (!mine?.piece.hold.grips[1]) return;
      const { pull } = solve(mine.piece.hold, me.pose.hands);
      if (!pull || !mine.piece.can.includes(pull.mode)) return;
      if (pull.k > 0) onPull(Math.min(1, pull.k), [pull.anchor, pull.hand], dt);
      if (pull.k >= 1) rip(mine, pull);
    },
    // From another player.
    receive(name, data, from) {
      const piece = corpses.all.get(data?.t)?.pieces[data.i], hold = piece?.hold, hand = data?.h === 0 ? 0 : 1;
      if (!piece) return;
      if (name === "cgrab") {
        const grip = unpackGrip(data.g);
        if (!grip || (hold && hold.by !== from && hold.by < from)) return; // two at once: the same one wins everywhere
        if (hold?.by !== from) piece.hold = { by: from, grips: [null, null], order: [], time: 0 };
        piece.hold.grips[hand] = grip;
        if (!piece.hold.order.includes(hand)) piece.hold.order.push(hand);
        if (piece.hold.order.length === 2 && !grip.z) piece.hold.order.sort((x) => (x === hand ? 1 : -1));
      } else if (name === "cfree" && hold?.by === from && hold.grips[1 - hand]) { hold.grips[hand] = null; hold.order = [1 - hand]; hold.grips[1 - hand].z = null; }
      else if (name === "drop" && (!hold || hold.by === from)) corpses.dropped(data.t, data.i, data);
      else if (name === "crip" && hold?.by === from && piece.can.includes(data.m)) {
        const arm = data.s === 0 ? 0 : 1;
        if (data.m === 3 && !piece.arms[arm]) return;
        onRip(piece, data.m, [0, 1, 2].includes(data.k) ? data.k : 1, false, arm);
        corpses.rip(data.t, data.i, data.m, data.m === 3 ? arm : data.s < 0 ? -1 : 1, data.a === 0 ? [0, 1] : [1, 0]);
      }
    }
  };
}
