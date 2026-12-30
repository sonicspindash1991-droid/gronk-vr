// The map of DON'T SPLASH: where the lobby, the pool and the room on the other side are, and where the platforms of each level lie.
// It stands on its own, far east of SANDBOX: first the lobby, then the hall. Everything is in metres: x = east, y = up, z = south. The crossing goes from south to north.
// No drawing here: that is splash_view.js. The rules of a round are in splash_round.js.

export const HALL = { x: [180, 236], z: [0, 136], top: 16 };        // the big hall
export const MID = 208;                                              // its middle, from west to east
export const WATER = { z: [10, 122], y: -0.42, floor: -3.4 };        // north and south edge of the water, its surface, and the bottom
export const DECK = 0;                                               // height of the floor at both ends
export const PLATFORM = { TOP: -0.12, THICK: 0.5 };                  // the platforms lie a little lower than that
export const DOOR = { x: [MID - 2.5, MID + 2.5], top: 3.6, z: [-0.6, 0] };   // the way into the room on the other side
export const GOAL = { x: [MID - 7, MID + 7], z: [-11.6, -0.6], top: 4.6 };   // that room
export const LOBBY = { x: [145, 155], z: [20, 30], top: 5 };
export const PILLAR = 4.2;                                           // radius
export const PILLARS = [[191, 107], [225, 107], [202.5, 86], [191, 65], [225, 65], [213.5, 44], [191, 23], [225, 23]];

export const LOBBY_SPAWN = { x: 150, y: 0, z: 26, yaw: 0 };
// Where player number i of a round starts.
export const startSpot = (i) => ({ x: MID + ((i % 8) - 3.5) * 2.4, y: 0, z: HALL.z[1] - 4, yaw: 0 });
export const inSplash = (x) => x > 90;
// Which part of this map is that? "lobby", "goal" (the room on the other side) or "hall".
export const partOf = ({ x, z }) => (x < 165 ? "lobby" : z < DOOR.z[1] - 0.25 ? "goal" : "hall");

// ================= Water =================
let rise = 0; // how far the water has come up: when the time is over it floods the hall
export const setRise = (v) => { rise = v; };
export const waterLevel = () => WATER.y + rise;
// The surface of the water at a spot, or -Infinity where there is none.
export function waterAt(x, z) {
  if (x < HALL.x[0] || x > HALL.x[1] || z < HALL.z[0] || z > HALL.z[1]) return -Infinity;
  return z > WATER.z[0] && z < WATER.z[1] || rise > -WATER.y ? waterLevel() : -Infinity;
}

// ================= Collision boxes =================
function makeBox(x, y, z) {
  const b = { kind: undefined, clear: false, far: true, centre: {}, half: {}, min: {}, max: {} }; // far: not part of the map Rictus walks on
  return setBox(b, x, y, z);
}
export function setBox(b, x, y, z) {
  for (const [k, [lo, hi]] of Object.entries({ x, y, z })) { b.centre[k] = (lo + hi) / 2; b.half[k] = (hi - lo) / 2; b.min[k] = lo; b.max[k] = hi; }
  return b;
}
// The four walls, the floor and the ceiling around a room. gap: an opening in the north or south wall, { x, top }.
function shell({ x, z, top }, { north = null, south = null, floor = 0 } = {}) {
  const T = 1, list = [makeBox([x[0] - T, x[0]], [floor - T, top + T], [z[0] - T, z[1] + T]), makeBox([x[1], x[1] + T], [floor - T, top + T], [z[0] - T, z[1] + T]), makeBox([x[0], x[1]], [top, top + T], [z[0] - T, z[1] + T])];
  for (const [gap, from, to] of [[north, z[0] - T, z[0]], [south, z[1], z[1] + T]]) {
    if (!gap) { list.push(makeBox(x, [floor - T, top], [from, to])); continue; }
    list.push(makeBox([x[0], gap.x[0]], [floor - T, top], [from, to]), makeBox([gap.x[1], x[1]], [floor - T, top], [from, to]), makeBox(gap.x, [gap.top, top], [from, to]));
  }
  return list;
}
const F = WATER.floor;
export const DOOR_BOX = makeBox(DOOR.x, [DOOR.top, DOOR.top * 2], [DOOR.z[0] + 0.1, DOOR.z[1] - 0.1]); // slides down when the hall floods
const wall = DOOR.z[1] - DOOR.z[0];
export const STILL_BOXES = [
  // The hall. Its north wall is as thick as the doorway is deep.
  ...shell(HALL, { north: { x: DOOR.x, top: DOOR.top }, floor: F }).map((b) => (b.max.z === HALL.z[0] ? setBox(b, [b.min.x, b.max.x], [b.min.y, b.max.y], [-wall, 0]) : b)),
  makeBox(HALL.x, [F - 1, DECK], [WATER.z[1], HALL.z[1]]), makeBox(HALL.x, [F - 1, DECK], [DOOR.z[0], WATER.z[0]]), makeBox(HALL.x, [F - 1, F], WATER.z),
  // The room on the other side.
  makeBox([GOAL.x[0] - 1, GOAL.x[1] + 1], [-1, 0], [GOAL.z[0] - 1, GOAL.z[1]]), makeBox([GOAL.x[0], GOAL.x[1]], [GOAL.top, GOAL.top + 1], GOAL.z), makeBox(GOAL.x, [0, GOAL.top], [GOAL.z[0] - 1, GOAL.z[0]]),
  makeBox([GOAL.x[0] - 1, GOAL.x[0]], [0, GOAL.top], GOAL.z), makeBox([GOAL.x[1], GOAL.x[1] + 1], [0, GOAL.top], GOAL.z),
  // The lobby.
  ...shell(LOBBY), makeBox(LOBBY.x, [-1, 0], LOBBY.z),
  // Pillars: a few crossed boxes each, close enough to round.
  ...PILLARS.flatMap(([x, z]) => [7, 20, 33, 45, 57, 70, 83].map((a) => { const w = PILLAR * Math.cos((a * Math.PI) / 180), d = PILLAR * Math.sin((a * Math.PI) / 180); return makeBox([x - w, x + w], [F, HALL.top], [z - d, z + d]); }))
];
// The platforms use these, a new level puts them somewhere else. Unused ones wait far below.
const MOST = 90, AWAY = [-60, -59];
export const PLATFORM_BOXES = Array.from({ length: MOST }, () => makeBox(HALL.x, AWAY, WATER.z));
export const SPLASH_BOXES = [...STILL_BOXES, ...PLATFORM_BOXES, DOOR_BOX];

// ================= Levels =================
// Long slabs that lie in the water at any angle. The sizes were measured in a recording of the pool this map is based on.
export const TILE = 0.6;  // size of a tile on the floor and on the platforms, in metres
// After level 3 everything gets harder with every level, quickly at first, then slower, and it never quite stops: 0 up to level 3, 0.18 on 4, 0.45 on 6, 0.63 on 8, 0.83 on 12.
export const hard = (level) => (level <= 3 ? 0 : 1 - Math.exp((3 - level) / 5));
const mix = ([easy, worst], level) => easy + (worst - easy) * hard(level);
// A platform that sinks. [up to level 3, where it goes from there]: seconds until a touched one goes, how long that takes, and seconds until it is back.
const SINKS = { WAIT: [1, 0.45], FALL: [2, 1.2], BACK: [8, 13] };
export const sinkOf = (level) => ({ WAIT: mix(SINKS.WAIT, level), FALL: mix(SINKS.FALL, level), BACK: mix(SINKS.BACK, level), DEEP: 2.6 }); // DEEP: metres
// Undertow and somebody in the water: metres per second she comes at, the least and most seconds that takes, and the least when they only just got away from her.
const HUNTS = { SPEED: [11, 21], LEAST: [2.8, 1.5], MOST: [4.6, 2.3], AGAIN: [1.6, 0.9] };
export const huntOf = (level) => ({ SPEED: mix(HUNTS.SPEED, level), LEAST: mix(HUNTS.LEAST, level), MOST: mix(HUNTS.MOST, level), AGAIN: mix(HUNTS.AGAIN, level) });
export const LEVELS = {
  WIDE: [8, 10], LONG: [18, 31],  // how big a platform is on level 1, in tiles
  SHORT: 10,                      // where nothing longer fits it may be this short
  TRIES: 5000,                    // how many spots are tried; more = fuller
  SMALLER: 0.035,                 // they shrink by this share each level up to level 3
  SIZE: [0.93, 0.58],             // and from there on they go from this share to this one
  GAP: 2.5, WIDER: 0.12,          // there is never less water between two platforms than this, in metres, and how much more each level
  WIDEST: 2.65,                   // but never more than this: with more, finding a way across takes so long that the game stutters
  REACH: 3.8,                     // no jump on the way across has to be longer than this: a jump on a PC is about 4 m long
  EASY: 5,                        // the way across avoids running further than this over one platform
  RUN: [8, 5.4], // [up to level 3, where it goes from there]
                                      // and where it still has to run further than this, that platform never sinks (level 2) or is cut in two (from level 3 on)
  CUT: 2.5,                       // metres of water between those two
  FIRST: 0.55,                    // the share of platforms with a dark border on level 2
  STAYS: [0.2, 0.02]              // the same on level 3, and where it goes from there
};
// Random numbers that are the same for everybody who starts with the same seed.
function dice(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// A platform: { x, z: its middle, w, d: how wide and long it is, a: how far it is turned, in radians, turn: the cosine and sine of that, stays: does it have a dark border?, corners: four { x, z } }.
function slab(x, z, w, d, a) {
  const turn = { c: Math.cos(a), s: Math.sin(a) }, p = { x, z, w, d, a, turn };
  p.corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => toWorld(p, (i * w) / 2, (k * d) / 2));
  p.far = Math.hypot(w, d) / 2;
  return p;
}
// From a spot on a platform (metres from its middle, along its own sides) to the world, and back.
export const toWorld = ({ x, z, turn: { c, s } }, px, pz) => ({ x: x + px * c + pz * s, z: z - px * s + pz * c });
export const toSlab = ({ x, z, turn: { c, s } }, px, pz) => ({ x: (px - x) * c - (pz - z) * s, z: (px - x) * s + (pz - z) * c });
// Is this spot on the platform? by: how far next to it still counts.
export function isOn(p, px, pz, by = 0) { const o = toSlab(p, px, pz); return Math.abs(o.x) < p.w / 2 + by && Math.abs(o.z) < p.d / 2 + by; }
const besides = (p, { x, z }) => { const o = toSlab(p, x, z); return Math.hypot(Math.max(0, Math.abs(o.x) - p.w / 2), Math.max(0, Math.abs(o.z) - p.d / 2)); }; // from a spot to the platform
// The water between two platforms, in metres; 0 when they touch.
export function apart(a, b) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.far + b.far + 6) return 9;
  const split = [a, b].some(({ turn: { c, s } }) => [[c, -s], [s, c]].some(([nx, nz]) => { const [p, q] = [a, b].map((r) => r.corners.map((o) => o.x * nx + o.z * nz)); return Math.max(...p) < Math.min(...q) || Math.max(...q) < Math.min(...p); }));
  return split ? Math.min(...a.corners.map((o) => besides(b, o)), ...b.corners.map((o) => besides(a, o))) : 0;
}
// Is there at least this much water between two platforms? Quicker than apart(), and a little strict where two corners meet.
function clear(a, b, gap) {
  const dx = b.x - a.x, dz = b.z - a.z, k = Math.abs(a.turn.c * b.turn.c + a.turn.s * b.turn.s), l = Math.abs(a.turn.c * b.turn.s - a.turn.s * b.turn.c);
  for (const [p, q] of [[a, b], [b, a]]) {
    const { c, s } = p.turn;
    if (Math.abs(dx * c - dz * s) >= gap + (p.w + q.w * k + q.d * l) / 2 || Math.abs(dx * s + dz * c) >= gap + (p.d + q.d * k + q.w * l) / 2) return true;
  }
  return false;
}
// The floors at both ends count as platforms too.
const deck = (from, to) => ({ ...slab((HALL.x[0] + HALL.x[1]) / 2, (from + to) / 2, HALL.x[1] - HALL.x[0], to - from, 0), far: 99 });
export const START = deck(WATER.z[1], HALL.z[1]), END = deck(HALL.z[0], WATER.z[0]);

function attempt(level, seed) {
  const rand = dice(seed), small = level < 3 ? 1 - LEVELS.SMALLER * (level - 1) : mix(LEVELS.SIZE, level), gap = Math.min(LEVELS.WIDEST, LEVELS.GAP + LEVELS.WIDER * (level - 1)), all = [];
  const tiles = ([lo, hi]) => Math.max(5, Math.round((lo + (hi - lo) * rand()) * small)), [x0, x1] = [HALL.x[0] + 0.8, HALL.x[1] - 0.8], [z0, z1] = [WATER.z[0] + 2, WATER.z[1] - 2];
  // Pick a free spot and put the longest platform there that fits. Of a few of those, the one that lies closest to the others is kept, so little water is wasted.
  // Platforms that lie close together point roughly the same way, and that way drifts from one end of the hall to the other.
  const lean = [rand(), rand()].map((v) => v * 6.283);
  let options = [];
  for (let i = 0; i < LEVELS.TRIES && all.length < MOST; i++) {
    const late = i > LEVELS.TRIES * 0.6; // by now only the holes are left
    if (options.length >= (late ? 2 : 25) || (options.length && i % 150 === 149)) { all.push(options.reduce((a, b) => (b.score > a.score ? b : a))); options = []; }
    const x = x0 + (x1 - x0) * rand(), z = z0 + (z1 - z0) * rand(), w = tiles(LEVELS.WIDE) * TILE, long = tiles(LEVELS.LONG), least = Math.max(LEVELS.SHORT, late ? 0 : 15) * small;
    const a = 0.7 * Math.sin(z / 15 + lean[0]) + 0.5 * Math.sin(x / 11 + lean[1]) + (rand() - 0.5) * 0.6, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    if (all.some((o) => besides(o, { x, z }) < gap + w / 2) || PILLARS.some(([px, pz]) => Math.hypot(px - x, pz - z) < PILLAR + 1 + w / 2)) continue;
    for (let d = long; d >= least; d -= 1) {
      let p = null;
      for (const shift of [0, 1.5, -1.5, 3, -3]) { // slide it along itself a little if that helps
        const qx = x + Math.sin(a) * shift, qz = z + Math.cos(a) * shift, ex = (w * c + d * TILE * s) / 2, ez = (w * s + d * TILE * c) / 2;
        if (qx - ex < x0 || qx + ex > x1 || qz - ez < z0 || qz + ez > z1) continue;
        const q = slab(qx, qz, w, d * TILE, a);
        if (!PILLARS.some(([px, pz]) => besides(q, { x: px, z: pz }) < PILLAR + 1) && all.every((o) => clear(o, q, gap))) { p = q; break; }
      }
      if (!p) continue;
      const near = [p.x - x0 - 3, x1 - p.x - 3, ...PILLARS.map(([px, pz]) => besides(p, { x: px, z: pz }) - PILLAR + 1.5), ...all.map((o) => apart(o, p))].sort((m, n) => m - n);
      p.score = p.d - 2 * (Math.min(near[0], 9) + Math.min(near[1], 9));
      options.push(p);
      break;
    }
  }
  const share = level < 3 ? LEVELS.FIRST : mix(LEVELS.STAYS, level), most = mix(LEVELS.RUN, level);
  if (!wayAcross(all)) return null;
  for (const p of all) p.stays = level < 2 || rand() < share;
  // On the way across nobody has to run far over something that sinks.
  for (let i = 0; i < 12; i++) {
    const long = wayAcross(all).filter(({ p, run }) => run > most && !p.stays);
    if (!long.length) break;
    for (const { p } of long) {
      const d = (p.d - LEVELS.CUT) / 2;
      if (level < 3 || d < 2.2 || all.length >= MOST) { p.stays = true; continue; }
      const halves = [-1, 1].map((k) => { const at = toWorld(p, 0, (k * (d + LEVELS.CUT)) / 2); return Object.assign(slab(at.x, at.z, p.w, d, p.a), { stays: false }); });
      const at = all.indexOf(p);
      all.splice(at, 1, ...halves);
      if (!wayAcross(all)) { all.splice(at, 2, p); p.stays = true; } // the gap was in the wrong spot
    }
  }
  return all;
}
// The spot on a platform closest to another spot, at least `inset` metres from its edges.
export function nearest(p, { x, z }, inset = 0) { const o = toSlab(p, x, z), k = (v, h) => Math.max(Math.min(inset, h) - h, Math.min(h - Math.min(inset, h), v)); return toWorld(p, k(o.x, p.w / 2), k(o.z, p.d / 2)); }
// The best way from the south end to the north end (short, without long runs over one platform), or null: [{ p: platform, run: metres from where you land on it to where you jump off }], without the two ends.
export function wayAcross(all) {
  const list = [START, ...all, END], cost = list.map(() => Infinity), from = [], land = [{ x: MID, z: WATER.z[1] + 4 }], run = [], open = new Set(list.keys());
  cost[0] = 0;
  while (open.size) {
    let u = -1;
    for (const k of open) if (u < 0 || cost[k] < cost[u]) u = k;
    open.delete(u);
    if (cost[u] === Infinity) return null;
    if (u === list.length - 1) break;
    for (const v of open) {
      if (apart(list[u], list[v]) > LEVELS.REACH) continue;
      let a = land[u], b = a;
      for (let k = 0; k < 8; k++) { b = nearest(list[v], a); a = nearest(list[u], b); } // where the two come closest
      const far = Math.hypot(a.x - land[u].x, a.z - land[u].z), whole = cost[u] + far + Math.hypot(a.x - b.x, a.z - b.z) + 4 * Math.max(0, far - LEVELS.EASY);
      if (whole < cost[v]) { cost[v] = whole; from[v] = u; run[v] = far; land[v] = b; }
    }
  }
  const way = [];
  for (let v = list.length - 1; from[v] > 0; v = from[v]) way.unshift({ p: list[from[v]], run: run[v] });
  return way;
}
// The platforms of a level, see slab(). The same for everybody.
export function layout(level, seed) {
  for (let i = 0; i < 200; i++) { const list = attempt(level, seed + i * 7919); if (list) return list; }
  throw new Error("No way across the water");
}
// Puts a platform's box where the platform is. down: how far it has sunk.
export function placePlatform(i, p, down = 0) {
  if (!p) { PLATFORM_BOXES[i].turn = undefined; return setBox(PLATFORM_BOXES[i], HALL.x, AWAY, WATER.z); }
  const b = setBox(PLATFORM_BOXES[i], [p.x - p.w / 2, p.x + p.w / 2], [PLATFORM.TOP - PLATFORM.THICK - down, PLATFORM.TOP - down], [p.z - p.d / 2, p.z + p.d / 2]);
  b.turn = p.turn;
  for (const k of ["x", "z"]) { const all = p.corners.map((o) => o[k]); b.min[k] = Math.min(...all); b.max[k] = Math.max(...all); }
  return b;
}
