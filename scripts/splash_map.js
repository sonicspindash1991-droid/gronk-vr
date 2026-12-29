// The map of DON'T SPLASH: where the lobby, the pool and the room on the other side are, and where the platforms of each level lie.
// It stands on its own, 70 m east of SANDBOX. Everything is in metres: x = east, y = up, z = south. The crossing goes from south to north.
// No drawing here: that is splash_view.js. The rules of a round are in splash_round.js.

export const HALL = { x: [94, 134], z: [0, 80], top: 14 };          // the big hall
export const WATER = { z: [5, 70], y: -0.42, floor: -3.4 };          // north and south edge of the water, its surface, and the bottom
export const DECK = 0;                                               // height of the floor at both ends
export const PLATFORM = { TOP: -0.12, THICK: 0.5 };                  // the platforms lie a little lower than that
export const DOOR = { x: [111.5, 116.5], top: 3.6, z: [-0.6, 0] };   // the way into the room on the other side
export const GOAL = { x: [107, 121], z: [-11.6, -0.6], top: 4.6 };   // that room
export const LOBBY = { x: [145, 155], z: [20, 30], top: 5 };
export const PILLAR = 2.2;                                           // radius
export const PILLARS = [[103.5, 58], [124.5, 58], [108.5, 47], [102, 35.5], [126, 35.5], [119.5, 24.5], [103.5, 14], [124.5, 14]];

export const LOBBY_SPAWN = { x: 150, y: 0, z: 26, yaw: 0 };
// Where player number i of a round starts.
export const startSpot = (i) => ({ x: 114 + ((i % 8) - 3.5) * 2.4, y: 0, z: HALL.z[1] - 4, yaw: 0 });
export const inSplash = (x) => x > 90;
// Which part of this map is that? "lobby", "goal" (the room on the other side) or "hall".
export const partOf = ({ x, z }) => (x > 136 ? "lobby" : z < DOOR.z[1] - 0.25 ? "goal" : "hall");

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
  ...PILLARS.flatMap(([x, z]) => [10, 28, 45, 62, 80].map((a) => { const w = PILLAR * Math.cos((a * Math.PI) / 180), d = PILLAR * Math.sin((a * Math.PI) / 180); return makeBox([x - w, x + w], [F, HALL.top], [z - d, z + d]); }))
];
// The platforms use these, a new level puts them somewhere else. Unused ones wait far below.
const MOST = 56, AWAY = [-60, -59];
export const PLATFORM_BOXES = Array.from({ length: MOST }, () => makeBox(HALL.x, AWAY, WATER.z));
export const SPLASH_BOXES = [...STILL_BOXES, ...PLATFORM_BOXES, DOOR_BOX];

// ================= Levels =================
export const LEVELS = {
  GAP: [1.7, 2.6],      // the water between two rows of platforms, in metres, on level 1
  WIDER: 0.05,          // and how much wider the widest gaps get with each level
  REACH: 3.1,           // no jump on the way across is ever longer than this
  ASIDE: 1.4,           // the least water between two platforms next to each other
  DEPTH: [3.4, 6.6], WIDTH: [3.6, 8],
  QUICK: 4.7,           // from level 2 on none is deeper than this: they sink after a second, and that is how far you run in one
  SMALLER: 0.045,       // platforms shrink by this share each level...
  LEAST: 0.6,           // ...down to this
  STAYS: [0.62, 0.06, 0.25] // from level 2 on: the share of platforms with a dark border, how much less each level, and the least
};
// Random numbers that are the same for everybody who starts with the same seed.
function dice(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const apart = (a, b) => Math.hypot(Math.max(0, a.x[0] - b.x[1], b.x[0] - a.x[1]), Math.max(0, a.z[0] - b.z[1], b.z[0] - a.z[1]));
const atPillar = ({ x, z }) => PILLARS.some(([px, pz]) => Math.hypot(Math.max(0, x[0] - px, px - x[1]), Math.max(0, z[0] - pz, pz - z[1])) < PILLAR + 0.35);

function attempt(level, seed) {
  const rand = dice(seed), between = (lo, hi) => lo + (hi - lo) * rand(), small = Math.max(LEVELS.LEAST, 1 - LEVELS.SMALLER * (level - 1));
  const start = { x: HALL.x, z: [WATER.z[1], HALL.z[1]] }, end = { x: HALL.x, z: [HALL.z[0], WATER.z[0]] }, all = [];
  const [least, , floor] = LEVELS.STAYS, share = Math.max(floor, least - LEVELS.STAYS[1] * (level - 2));
  let reached = [start], edge = WATER.z[1];
  while (edge - WATER.z[0] > LEVELS.REACH - 0.15) {
    const gap = between(LEVELS.GAP[0], Math.min(LEVELS.REACH - 0.15, LEVELS.GAP[1] + LEVELS.WIDER * (level - 1))), south = edge - gap;
    let deep = between(LEVELS.DEPTH[0] * small, Math.min(LEVELS.DEPTH[1] * small, level > 1 ? LEVELS.QUICK : Infinity));
    if (south - deep < WATER.z[0] + 1) deep = Math.max(1.6, south - WATER.z[0] - 1.3); // the last row stops in front of the deck
    const row = [], fits = (p) => p.x[0] > HALL.x[0] + 0.6 && p.x[1] < HALL.x[1] - 0.6 && p.z[0] > WATER.z[0] + 0.7 && !atPillar(p) && row.every((o) => apart(o, p) > LEVELS.ASIDE);
    const make = (x, w, shift = 0) => ({ x: [x - w / 2, x + w / 2], z: [south - deep + shift, south + shift] });
    const wanted = 2 + Math.floor(rand() * (level < 5 ? 2.3 : 1.7));
    for (let i = 0, tries = 0; i < wanted && tries < 60; tries++) {
      const w = between(...LEVELS.WIDTH) * small, from = reached[Math.floor(rand() * reached.length)];
      const x = i ? between(HALL.x[0] + 1 + w / 2, HALL.x[1] - 1 - w / 2) : between(Math.max(HALL.x[0] + 1, from.x[0] - 1) + w / 2, Math.min(HALL.x[1] - 1, from.x[1] + 1) - w / 2); // the first one of a row can always be reached
      const p = make(x, w, i ? -0.3 * rand() : 0);
      if (!fits(p) || (!i && apart(p, from) > LEVELS.REACH)) continue;
      row.push(p); i++;
    }
    const good = row.filter((p) => reached.some((o) => apart(o, p) <= LEVELS.REACH));
    if (!good.length) return null;
    all.push(...row);
    reached = good; edge = south - deep;
  }
  if (!reached.some((p) => apart(p, end) <= LEVELS.REACH) || all.length > MOST) return null;
  return all.map((p) => ({ ...p, stays: level < 2 || rand() < share }));
}
// The platforms of a level: [{ x, z, stays: does it have a dark border? }]. The same for everybody.
export function layout(level, seed) {
  for (let i = 0; i < 200; i++) { const list = attempt(level, seed + i * 7919); if (list) return list; }
  throw new Error("No way across the water");
}
// Puts a platform's box where the platform is. down: how far it has sunk.
export function placePlatform(i, p, down = 0) {
  if (!p) return setBox(PLATFORM_BOXES[i], HALL.x, AWAY, WATER.z);
  return setBox(PLATFORM_BOXES[i], p.x, [PLATFORM.TOP - PLATFORM.THICK - down, PLATFORM.TOP - down], p.z);
}
