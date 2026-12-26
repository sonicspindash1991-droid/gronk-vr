// The map. Everything is in metres: x = east, y = up, z = south.
//
//                       [ SHOP - closed ]
//                    +---------------------+
//                    |   game-mode hall    |        four WIP podiums
//   +----------------+--  opening -- window+
//   |  fan art room        lobby           |        spawn = computer, bottom right
//   |        door --+   windows     desk  *|
//   +-------|       +-----====----====-----+
//           | ramp  |  service bay (3 m lower, grating walkway under the windows)
//   hall ---+       +-------- gate --------+
//    |  \________ service passage __/
//   storage
//
// - ROOMS hollow air out of solid rock; fill() puts rock back. Keep numbers on a 0.25 m grid.
// - prop(...) places a model from models/, crate(...) a wooden crate, pipe(...) a pipe run.
// - panel(...) / glow(...) are the lights. They are baked into the walls when the map loads.
import { carve } from "./level.js";

const rad = (degrees) => (degrees * Math.PI) / 180;

// The player starts at the computer, facing it.
export const SPAWN = { x: 7.1, y: 0, z: 7.3, yaw: Math.PI };
export const MIRROR = { x: 3.3, z: 12.47, width: 1.9, height: 2.3 };

// ================= Rooms =================
const WARM = [0.29, 0.22, 0.148], DIM = [0.185, 0.17, 0.15], GREY = [0.195, 0.205, 0.215], COOL = [0.2, 0.232, 0.272];
const warm = { wall: "plaster", floor: "concrete", ceiling: "plaster" };
const cold = { wall: "plaster", floor: "slabs", ceiling: "plaster" };
const FLOOR = -3;     // floor of the bay, passage, hall and storage
const DOCK = -1.25;   // floor of the corridor behind the lobby
export const ROOMS = [];
const room = (zone, x, y, z, look, extra) => ROOMS.push({ zone, box: [x, y, z], ...look, ...extra });
const fill = (x, y, z, look = {}) => ROOMS.push({ fill: true, box: [x, y, z], ...look });
const boards = { skirting: "skirting" };

// Lobby. The desk stands against the wall that juts out at z = 9.5.
room("lobby", [-12, 10], [0, 4.25], [0, 9.5], warm, { ambient: WARM, ...boards });
room("lobby", [-12, 4.5], [0, 4.25], [9.5, 12.5], warm, { ambient: WARM, ...boards });
room("lobby", [-11.5, -6], [0, 3.5], [-1.25, 0], warm, { ambient: WARM, ...boards });          // alcove: counter, generator, statue
// Fan art room, open to the lobby.
room("fan", [-24, -12], [0, 3.5], [0, 8], warm, { ambient: [0.24, 0.195, 0.14], ...boards });
// Tall game-mode hall behind the lobby.
room("game", [-5.5, 10], [0, 7], [-12.5, -0.5], warm, { ambient: DIM, ...boards });
room("game", [-2.5, 2.5], [0, 3.5], [-0.5, 0], warm);                                          // opening
room("game", [3.75, 8.75], [0.5, 3.25], [-0.5, 0], warm);                                      // window
room("game", [-2, 2], [0, 3.25], [-13.25, -12.5], warm);                                       // shop doorway (blocked)
// Lobby windows over the service bay.
room("lobby", [-2.5, 2], [0.25, 3.25], [12.5, 13], warm);
room("lobby", [-8.5, -4], [0.25, 3.25], [12.5, 13], warm);
// Corridor: ramp down from the fan art room, then a right turn to a loading dock.
room("fan", [-18.5, -15.5], [0, 2.75], [8, 8.5], warm);
room("hall", [-18.5, -15.5], [DOCK, 2.75], [8.5, 15.5], warm, { ambient: [0.3, 0.27, 0.22] });
room("hall", [-25, -15], [DOCK, 2.75], [15.5, 19.5], { ...warm }, { ambient: COOL });
room("hall", [-25, -21], [DOCK, 2.75], [19.5, 20.25], { ...warm }, { ambient: COOL });         // the wall steps back for the pipe
// Main hall and the storage room behind it.
room("hall", [-41, -25], [FLOOR, 3.75], [9.5, 27.5], cold, { ambient: COOL, ...boards });
room("hall", [-41.5, -41], [FLOOR, -0.25], [21, 24], cold);
room("hall", [-41.5, -41], [FLOOR, -0.25], [11.5, 14.5], cold);
room("hall", [-50, -41.5], [FLOOR, 1.25], [10.5, 26], cold, { ambient: [0.2, 0.225, 0.26], ...boards });
// Service passage from the hall to the bay's south gate.
room("bay", [-25, 0], [FLOOR, -0.25], [24.25, 27.25], cold, { ambient: [0.2, 0.215, 0.235], ...boards });
// Service bay under the lobby windows.
room("bay", [-9.5, 10], [FLOOR, 4.25], [13, 23], cold, { ambient: GREY, ...boards });

// Pillar, piers and ceiling beams.
fill([2.5, 3.5], [0, 4.25], [4, 5]);
fill([2.5, 3.5], [3.5, 4.25], [0, 9.5]);
fill([-3.75, -2.75], [3.5, 4.25], [0, 12.5]);
fill([-3.75, -2.5], [0, 4.25], [0, 0.5]);
fill([2.5, 3.75], [0, 4.25], [0, 0.5]);
fill([-12.5, -12], [3, 3.5], [0, 8]);
fill([-9.5, -8.5], [FLOOR, 4.25], [14.5, 23]);                                                  // the west gate's wall
for (const z of [19, 21.25]) {
  fill([-8.5, 10], [3.5, 4.25], [z, z + 0.5]);
  fill([-8.5, -8], [FLOOR, 4.25], [z, z + 0.5]);
}
for (const x of [-31, -36]) fill([x, x + 0.5], [3, 3.75], [9.5, 27.5]);
fill([-27.5, -25], [FLOOR, DOCK], [15.5, 20.25], { floor: "concrete" });                       // loading dock
// Gate recesses and the store cupboard behind the west gate (cut last, through the walls above).
room("bay", [-3.5, -0.5], [FLOOR, -0.25], [23, 24.25], cold);
room("bay", [-9.75, -8.5], [FLOOR, -0.25], [15, 17.5], cold);
room("bay", [-12.75, -9.75], [FLOOR, -0.25], [14.5, 18], cold, { ambient: [0.2, 0.21, 0.225], ...boards });

export const LEVEL = carve(ROOMS);

// ================= Building blocks =================
export const BLOCKS = [];      // plain boxes: { centre, size, material, pitch }
export const PROPS = [];       // models: { model, pos, yaw (radians), scale, paint }
export const PIPES = [];
export const LIGHTS = [];
export const SIGNS = [];       // pictures drawn by signs.js: { picture, face, pos, w, h }
export const PODIUMS = [];
export const RAMPS = [];
export const GATES = [];
const solids = LEVEL.boxes.map((b) => ({ ...b }));   // collision: { centre, size, pitch, metal, quiet }
const solid = (centre, size, extra) => solids.push({ centre, size, ...extra });

const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const METALS = ["dark", "steel", "black"];
function block(centre, size, material, collide = true, extra = {}) {
  BLOCKS.push({ centre, size, material, ...extra });
  if (collide) solid(centre, size, { metal: METALS.includes(material), pitch: extra.pitch });
}

// Collision boxes of the models, in the model's own space: [cx, cy, cz, sx, sy, sz].
const shelf = (w, d, decks) => [
  ...decks.map((y) => [0, y - 0.045, 0, w, 0.11, d]),
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx * (w / 2 - 0.065), decks.at(-1) / 2, sz * (d / 2 - 0.065), 0.13, decks.at(-1), 0.13]))
];
const drum = [[0, 0.45, 0, 0.6, 0.9, 0.36], [0, 0.45, 0, 0.36, 0.9, 0.6]];
const SHAPES = {
  computer: [[0, 0.43, 0.13, 0.86, 0.66, 0.2], [0, 0.42, -0.17, 0.66, 0.5, 0.46]], keyboard: [[0, 0.045, 0, 1.0, 0.09, 0.4]],
  desk_lantern: [[0, 0.2, 0, 0.26, 0.4, 0.26]], wall_lantern: [[0, -0.1, 0.22, 0.3, 0.42, 0.3]],
  podium: [[0, 0.25, 0, 2.2, 0.5, 1.0], [0, 0.25, 0, 1.0, 0.5, 2.2], [0, 0.25, 0, 1.72, 0.5, 1.72], [0, 0.33, 0, 1.6, 0.66, 0.8], [0, 0.33, 0, 0.8, 0.66, 1.6], [0, 0.33, 0, 1.26, 0.66, 1.26]],
  podium_lamp: [[0, 0.12, 0, 1.5, 0.24, 1.5]],
  rack: shelf(2.75, 1.0, [0.18, 1.18, 2.18]), pallet: [[0, 0.075, 0, 1.1, 0.15, 1.1]], barrel: drum,
  chest: [[0, 0.36, 0, 1.42, 0.72, 0.8]], cabinet: [[0, 1.05, 0, 1.5, 2.1, 0.78]], generator: [[0, 0.98, 0, 1.56, 1.96, 1.0]],
  statue: [[0, 0.37, 0, 0.96, 0.74, 0.96], [0, 0.98, 0, 0.72, 0.5, 0.42], [0, 1.4, 0, 0.6, 0.36, 0.6]],
  planter: [[0, 0.32, 0, 0.74, 0.64, 0.74]], counter: [[0, 0.335, 0, 2.62, 0.67, 0.74]],
  door: [[0, 1.08, 0.04, 1.16, 2.18, 0.1]], shop_front: [[0, 1.62, 0, 4.0, 3.25, 0.46]], barrier: [[0, 0.42, 0.03, 1.75, 0.84, 0.3]],
  shop_letters: [[0, 0, 0.07, 2.9, 0.6, 0.14]],
  forklift: [[0, 0.5, -0.3, 1.2, 0.96, 1.75], [0, 2.0, -0.3, 1.02, 0.1, 1.0], [0, 1.1, 0.62, 0.8, 2.2, 0.16], [0, 0.07, 1.22, 0.62, 0.06, 1.1],
    [0.48, 1.4, 0.2, 0.08, 1.2, 0.08], [-0.48, 1.4, 0.2, 0.08, 1.2, 0.08], [0.48, 1.4, -0.78, 0.08, 1.2, 0.08], [-0.48, 1.4, -0.78, 0.08, 1.2, 0.08]],
  container: [[0, 1.225, 0, 2.4, 2.45, 5.0]], gate_button: [], wall_light: [], ceiling_light: [], spotlight: [], door_signal: [], display_card: [], fanart_letters: []
};
const SOFT_PROPS = ["statue", "planter", "keyboard", "computer"]; // these play the normal step sound; other models sound like metal
// Place a model. yaw is in degrees: 0 faces south (+z), 90 east, 180 north, -90 west.
export function prop(model, x, y, z, yaw = 0, options = {}) {
  const scale = options.scale ?? 1;
  PROPS.push({ model, pos: [x, y, z], yaw: rad(yaw), scale, paint: options.paint, tilt: options.tilt });
  const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw));
  for (const [cx, cy, cz, sx, sy, sz] of options.shape ?? SHAPES[model]) {
    solid([x + (cx * c + cz * s) * scale, y + cy * scale, z + (cz * c - cx * s) * scale],
      [(Math.abs(c) * sx + Math.abs(s) * sz) * scale, sy * scale, (Math.abs(s) * sx + Math.abs(c) * sz) * scale], { metal: !SOFT_PROPS.includes(model), shade: true });
  }
}
// A wooden crate. y = the height it stands on.
export function crate(x, y, z, size = 0.8, yaw = 0) {
  PROPS.push({ model: "crate", pos: [x, y + size / 2, z], yaw: rad(yaw), scale: size });
  solid([x, y + size / 2, z], [size, size, size], { shade: true });
}
const barrel = (x, y, z, paint = "redpaint", yaw = 0) => prop("barrel", x, y, z, yaw, { paint });
function fallenBarrel(x, y, z, paint, yaw) {
  prop("barrel", x, y + 0.32, z, yaw, { paint, tilt: Math.PI / 2, shape: [[0, 0, 0.45, 0.6, 0.6, 0.9]] });
}
// A storage rack loaded with crates. low = nothing on the top deck.
function stockedRack(x, y, z, yaw, seed = 0, low = false) {
  prop("rack", x, y, z, yaw);
  const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw));
  const put = (u, deck, size, turn) => crate(x + u * c, y + deck + 0.012, z - u * s, size, yaw + turn);
  put(-0.72, 0.18, 0.8, 4 - seed); put(0.55, 0.18, 0.74, -5 + seed);
  put(-0.62 + seed * 0.05, 1.18, 0.78, -3); put(0.66, 1.18, 0.7, 6 - seed);
  if (!low) put(seed % 2 ? -0.5 : 0.4, 2.18, 0.76, 7);
}
// A pipe along a list of points, with rounded elbows. wall = direction to the wall it is strapped to.
function pipe(path, radius, material, options = {}) {
  PIPES.push({ path, radius, material, ...options });
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], axis = [0, 1, 2].find((k) => a[k] !== b[k]);
    const centre = a.map((v, k) => (v + b[k]) / 2), size = [0, 0, 0], other = [0, 1, 2].filter((k) => k !== axis);
    for (const [wide, thin] of [other, [...other].reverse()]) { // two crossed boxes: close enough to round
      size[axis] = Math.abs(a[axis] - b[axis]) + (i > 1 || path.length > 2 ? radius : 0); size[wide] = radius * 1.94; size[thin] = radius * 1.1;
      solid(centre, [...size], { metal: true, shade: true });
    }
  }
}
// ---- Lights ----
const WARM_LIGHT = "#ffdcab", COOL_LIGHT = "#d9e7ff", LANTERN = "#ffac50";
export function glow(x, y, z, color, power, range = 6, size = null) {
  LIGHTS.push({ x, y, z, color: linear(color), power, range, size });
}
// A rectangular ceiling panel. y = ceiling height.
function panel(x, y, z, power, cool = false, yaw = 0) {
  prop("ceiling_light", x, y, z, yaw, { paint: cool ? "light" : "light_warm" });
  glow(x, y - 0.3, z, cool ? COOL_LIGHT : WARM_LIGHT, power, 11, yaw ? [0.8, 1.2] : [1.2, 0.8]);
}
const OUT = { "+z": [0, 1, 0], "-z": [0, -1, 180], "+x": [1, 0, 90], "-x": [-1, 0, -90] }; // which way a wall faces
function wallLantern(face, x, y, z, power = 2.6) {
  const [dx, dz, yaw] = OUT[face];
  prop("wall_lantern", x, y, z, yaw);
  glow(x + dx * 0.34, y - 0.1, z + dz * 0.34, LANTERN, power, 6);
}
function wallLight(face, x, y, z, power = 1.6) {
  const [dx, dz, yaw] = OUT[face];
  prop("wall_light", x, y, z, yaw);
  glow(x + dx * 0.4, y, z + dz * 0.4, COOL_LIGHT, power, 7);
}
// A picture on a wall in a dark frame. (x, y, z) = the centre, on the wall.
function sign(picture, face, x, y, z, w, h, options = {}) {
  const [dx, dz] = OUT[face], along = dx !== 0, frame = options.frame ?? 0.07, depth = options.depth ?? 0.07;
  const at = (d) => [x + dx * d, y, z + dz * d];
  if (depth) block(at(depth / 2), along ? [depth, h + frame * 2, w + frame * 2] : [w + frame * 2, h + frame * 2, depth], options.material ?? "black", options.solid ?? true);
  SIGNS.push({ picture, face, pos: at(depth + 0.012), w, h, lit: options.lit ?? true });
}
// A sloped floor running along z between a high edge and a low edge.
function ramp(x, zHigh, yHigh, zLow, yLow) {
  const dz = zLow - zHigh, dy = yLow - yHigh, length = Math.hypot(dz, dy), thick = 0.4;
  let pitch = Math.atan2(dy, -dz);
  if (Math.cos(pitch) < 0) pitch += Math.PI;
  const ny = Math.cos(pitch), nz = Math.sin(pitch), xc = (x[0] + x[1]) / 2, w = x[1] - x[0];
  solid([xc, (yHigh + yLow) / 2 - ny * thick / 2, (zHigh + zLow) / 2 - nz * thick / 2], [w, thick, length], { pitch });
  for (let i = 0; i < 8; i++) { // solid fill underneath, so nobody can crawl inside
    const top = yHigh + dy * (i + 1) / 8 - 0.03, z = zHigh + dz * (i + 0.5) / 8;
    if (top - yLow > 0.05) solid([xc, (top + yLow) / 2, z], [w, top - yLow, Math.abs(dz) / 8]);
  }
  RAMPS.push({ x, zHigh, yHigh, zLow, yLow, pitch });
}
// Black and yellow stripes painted on the floor or a wall.
const stripes = (centre, size) => block(centre, size, "hazard", false);

// ================= Lobby =================
for (const [x, z] of [[6.4, 2.6], [6.4, 6.8], [-0.1, 2.6], [-0.1, 7.2], [-7.6, 3.2], [-7.6, 8.6]]) panel(x, 4.25, z, 7.2);
block([3, 0.17, 4.5], [1.16, 0.34, 1.16], "skirting");                                          // pillar plinth
// The computer desk (spawn).
block([7.1, 0.46, 9.04], [4.6, 0.08, 0.92], "desk");
block([7.1, 0.21, 9.14], [4.44, 0.42, 0.68], "skirting");
prop("computer", 7.1, 0.5, 9.0, 180);
prop("keyboard", 7.05, 0.5, 8.76, 180, { scale: 0.62 });
prop("desk_lantern", 5.75, 0.5, 9.1, 12);
glow(5.75, 0.95, 8.95, LANTERN, 2.2, 6);
sign("logo", "-z", 7.1, 2.75, 9.5, 3.6, 1.36, { material: "dark" });
glow(7.1, 3.7, 8.7, "#fff0d8", 0.9, 4);
// Walls and corners.
sign("leaderboard", "-x", 10, 1.65, 4.6, 2.5, 1.55);
for (let i = 0; i < 6; i++) block([9.95, 0.72, 3.6 + i * 0.4], [0.1, 0.12, 0.3], "steel", false);
barrel(9.4, 0, 0.75, "redpaint");
prop("chest", 9.45, 0, 7.6, -90);
sign("poll", "+x", -12, 1.95, 10.25, 2.8, 1.45);
for (const z of [9.5, 11]) block([-11.95, 2.76, z], [0.06, 0.12, 0.12], "black", false);
prop("planter", -11.35, 0, 11.85);
prop("planter", -9.5, 0, 12.0, 70);
block([6.2, 0.008, 3.9], [3.4, 0.016, 3.0], "mat_edge", false);
block([6.2, 0.014, 3.9], [3.1, 0.016, 2.7], "mat", false);
// Alcove on the north side.
pipe([[-11.5, 2.85, -0.86], [-6, 2.85, -0.86]], 0.26, "rust", { wall: [0, 0, -1], reach: 0.39, spacing: 2.0 });
prop("counter", -10.15, 0, -0.72);
for (const [x, card] of [[-11.05, "card_green"], [-10.45, "card_grey"], [-9.85, "card_pink"], [-9.25, "card_dark"]]) prop("display_card", x, 0.67, -0.68, 0, { paint: card });
prop("generator", -8.0, 0, -0.7, 0, { paint: "greenpaint" });
prop("statue", -6.62, 0, -0.62, -8);
glow(-9.2, 2.2, 0.2, WARM_LIGHT, 1.4, 5);
// Frosted-window frames: clear glass, slim dark frames.
export const PANES = [
  { x: [-2.5, 2], y: [0.25, 3.25], z: 12.86 }, { x: [-8.5, -4], y: [0.25, 3.25], z: 12.86 }, { x: [3.75, 8.75], y: [0.5, 3.25], z: -0.3 }
];
for (const { x, y, z } of PANES) {
  const xc = (x[0] + x[1]) / 2, yc = (y[0] + y[1]) / 2, w = x[1] - x[0], h = y[1] - y[0];
  solid([xc, yc, z], [w, h, 0.06], { quiet: true });
  for (const s of [-1, 1]) {
    block([xc, yc + s * (h / 2 - 0.035), z], [w, 0.07, 0.12], "dark", false);
    block([xc + s * (w / 2 - 0.035), yc, z], [0.07, h, 0.12], "dark", false);
  }
}

// ================= Fan art room =================
for (const x of [-20.4, -14.6]) for (const z of [2.3, 5.7]) panel(x, 3.5, z, 3.9);
sign("fanart", "+x", -24, 1.52, 4, 6.0, 2.2, { frame: 0.16, depth: 0.1, material: "dark" });
block([-23.95, 2.96, 4], [0.1, 0.42, 2.5], "dark", false);
prop("fanart_letters", -23.9, 2.97, 4, 90);
sign("yourart", "+x", -23.88, 0.36, 4, 1.5, 0.22, { frame: 0.03, depth: 0.05, solid: false });
prop("door", -22.7, 0, 0, 0, { paint: "doorpaint" });
sign("matrix", "+z", -19.7, 1.5, 0, 2.9, 1.9);
pipe([[-24, 2.95, 0.42], [-12.5, 2.95, 0.42]], 0.22, "greenpaint", { wall: [0, 0, -1], reach: 0.42, spacing: 2.7 });
stockedRack(-15.9, 0, 0.72, 0, 1, true);
stockedRack(-21.6, 0, 7.38, 180, 2);
crate(-23.45, 0, 7.4, 0.85, 3); crate(-23.45, 0.85, 7.42, 0.7, -9);
crate(-23.4, 0, 6.35, 0.75, 8);
barrel(-23.5, 0, 1.0, "redpaint"); barrel(-23.45, 0, 1.75, "greypaint", 40);
barrel(-12.45, 0, 7.55, "bluepaint");
sign("rate", "-z", -13.62, 1.5, 8, 1.9, 1.45);
wallLantern("-z", -19.15, 1.75, 8); wallLantern("-z", -15.08, 1.75, 8);

// ================= Game-mode hall =================
// All four podiums say WIP and hold a crate instead of a character.
function podium(x, z, yaw, color, light) {
  prop("podium", x, 0, z, yaw, { paint: `glow_${color}` });
  prop("podium_lamp", x, 3.4, z, yaw, { paint: `glow_${color}` });
  crate(x, 0.66, z, 0.92, yaw + 24);
  PODIUMS.push({ x, y: 0.66, z, yaw: rad(yaw), color, text: "WIP" });
  glow(x, 3.1, z, light, 2.4, 6);
  glow(x + Math.sin(rad(yaw)) * 0.9, 0.95, z + Math.cos(rad(yaw)) * 0.9, light, 0.35, 3);
}
podium(8.25, -7.0, -90, "blue", "#5da2ff");
podium(8.25, -2.75, -90, "green", "#9dff3c");
podium(-3.9, -3.3, 90, "red", "#ff5a4a");
podium(-3.9, -7.3, 90, "orange", "#ffa63c");
// The shop: rolled down, boarded up, fenced off.
prop("shop_front", 0, 0, -12.98);
sign("closed", "+z", 0, 1.6, -12.74, 1.7, 0.72, { frame: 0.04, depth: 0.03, solid: false });
prop("barrier", -1.05, 0, -11.55, 6, { shape: [[0, 0.42, 0, 1.75, 0.84, 0.3]] });
prop("barrier", 1.05, 0, -11.5, -5, { shape: [[0, 0.42, 0, 1.75, 0.84, 0.3]] });
prop("shop_letters", 0, 4.25, -12.5);
for (const x of [-0.65, 0.65]) { prop("spotlight", x, 5.35, -12.5); glow(x, 5.05, -11.95, "#eaf1ff", 1.1, 4); }
wallLantern("+z", -2.75, 2.0, -12.5); wallLantern("+z", 2.75, 2.0, -12.5);
stockedRack(9.42, 0, -10.75, -90, 3);
prop("chest", 4.35, 0, -12.0, 3); crate(6.2, 0, -11.95, 0.9, -6); crate(7.15, 0, -11.95, 0.8, 5); crate(6.3, 0.9, -11.95, 0.7, 12);
prop("chest", -4.95, 0, -9.6, 90); prop("chest", -4.6, 0, -11.7, 0); prop("chest", -4.6, 0.72, -11.75, 4, { scale: 0.85 });
crate(-4.9, 0, -1.15, 1.0, 4); crate(-3.95, 0, -1.02, 0.8, -8);
pipe([[-5.08, 5.1, -12.5], [-5.08, 5.1, -0.5]], 0.34, "rust", { wall: [-1, 0, 0], reach: 0.42, spacing: 3.6 });
glow(1.5, 6.2, -5.5, "#dfe4ee", 3.2, 12, [3, 3]);

// ================= Corridor: ramp, right turn, loading dock =================
ramp([-18.5, -15.5], 8.5, 0, 15.5, DOCK);
panel(-17, 2.75, 10.4, 2.6, false, 90);
panel(-17, 2.75, 14.2, 2.2, false, 90);
panel(-18.2, 2.75, 17.5, 5.6, true); panel(-22.6, 2.75, 17.5, 5.6, true);
pipe([[-21, 1.15, 19.84], [-24.3, 1.15, 19.84], [-24.3, 2.75, 19.84]], 0.31, "rust", { wall: [0, 0, 1], reach: 0.41, spacing: 1.6 });
stripes([-27.33, DOCK + 0.006, 17.9], [0.34, 0.012, 4.7]);
stripes([-26.25, DOCK + 0.006, 15.68], [1.8, 0.012, 0.3]);

// ================= Main hall =================
ramp([-27.5, -25], 15.5, DOCK, 10, FLOOR);
for (const z of [12.5, 18.5, 24.5]) for (const x of [-28.2, -33.3, -38.5]) panel(x, 3.75, z, 7.0, true, 90);
pipe([[-40.55, 1.75, 9.5], [-40.55, 1.75, 27.5]], 0.32, "rust", { wall: [-1, 0, 0], reach: 0.45, spacing: 3.4 });
for (const z of [22.5, 13]) {                                                                     // the two storage doorways
  stripes([-40.985, -0.14, z], [0.03, 0.2, 3.1]);
  for (const s of [-1, 1]) block([-40.98, -1.63, z + s * 1.55], [0.05, 2.76, 0.1], "dark", false);
  block([-40.94, 0.42, z], [0.1, 0.5, 1.3], "black", false);
}
prop("door_signal", -41, -1.7, 24.75, 90); prop("door_signal", -41, -1.7, 10.75, 90);
glow(-40.7, -1.7, 24.75, "#ff3020", 0.12, 2);
prop("forklift", -38.2, FLOOR, 17.2, 145, { shape: [[0, 0.5, 0, 1.3, 0.96, 1.7], [0, 2.0, -0.2, 1.0, 0.1, 1.0], [0, 1.1, 0.62, 0.7, 2.2, 0.25]] });
prop("pallet", -39.6, FLOOR, 19.2, 0); crate(-39.6, FLOOR + 0.15, 19.2, 0.95, 5);
for (const [x, z] of [[-33.2, 10.6], [-36.6, 10.35]]) stockedRack(x, FLOOR, z, 0, x === -33.2 ? 2 : 1);
prop("pallet", -30.2, FLOOR, 25.9, 5);
for (const [x, z, h] of [[-30.45, 25.65, 0], [-29.93, 26.15, 0], [-30.2, 25.9, 1]]) crate(x, FLOOR + 0.15 + h * 0.55, z, 0.55, x * 40);
crate(-33.6, FLOOR, 26.7, 1.1, 3); crate(-33.6, FLOOR + 1.1, 26.75, 0.85, -7); crate(-34.8, FLOOR, 26.8, 0.9, 9);
barrel(-37.4, FLOOR, 26.9, "bluepaint"); barrel(-38.1, FLOOR, 26.75, "redpaint"); barrel(-37.8, FLOOR, 26.15, "yellowpaint");

// ================= Storage room =================
for (const z of [14, 22]) panel(-45.8, 1.25, z, 2.7, true);
prop("container", -48.6, FLOOR, 18.2, 180, { paint: "bluepaint" });
prop("cabinet", -45.2, FLOOR, 25.55, 180, { paint: "bluepaint" }); prop("cabinet", -47.0, FLOOR, 25.55, 180, { paint: "bluepaint" });
prop("cabinet", -42.0, FLOOR, 16.2, -90, { paint: "bluepaint" }); prop("cabinet", -42.0, FLOOR, 18.0, -90, { paint: "bluepaint" });
prop("cabinet", -46.4, FLOOR, 10.95, 0, { paint: "bluepaint" });
crate(-48.9, FLOOR, 24.9, 1.0, 6); crate(-48.8, FLOOR, 23.7, 0.8, -8); crate(-48.9, FLOOR + 1, 24.9, 0.7, 20);
crate(-49.2, FLOOR, 12.0, 1.0, 5); barrel(-48.1, FLOOR, 11.2, "rust"); barrel(-49.3, FLOOR, 13.2, "yellowpaint");

// ================= Service passage =================
for (const x of [-21.5, -14.5, -7.5]) panel(x, -0.25, 25.75, 1.9, true);
pipe([[-25, -0.75, 26.95], [0, -0.75, 26.95]], 0.17, "rust", { wall: [0, 0, 1], reach: 0.3, spacing: 4.1 });
prop("pallet", -18.6, FLOOR, 24.95, 0); crate(-18.6, FLOOR + 0.15, 24.95, 0.8, -6);
crate(-11.2, FLOOR, 26.6, 0.9, 7); barrel(-10.2, FLOOR, 26.7, "bluepaint");
crate(-0.6, FLOOR, 26.6, 1.0, -4); barrel(-0.45, FLOOR, 25.4, "redpaint"); barrel(-0.5, FLOOR, 24.7, "rust");

// ================= Service bay =================
for (const x of [-5.4, 0.6, 6.6]) { panel(x, 4.25, 16.6, 5.4, true); panel(x, 4.25, 20.4, 3.6, true); }
// Grating walkway level with the windows. Climb the crates at the east end to reach it.
export const WALKWAY = { x: [-9.5, 5.5], z: [13, 15.25], top: 0 };
{
  const { x, z, top } = WALKWAY, xc = (x[0] + x[1]) / 2, zc = (z[0] + z[1]) / 2, w = x[1] - x[0], d = z[1] - z[0];
  solid([xc, top - 0.06, zc], [w, 0.12, d], { metal: true, grating: true });
  for (const at of [z[0] + 0.05, z[1] - 0.05]) block([xc, top - 0.1, at], [w, 0.2, 0.1], "black", false);
  for (const at of [x[0] + 0.05, x[1] - 0.05]) block([at, top - 0.1, zc], [0.1, 0.2, d - 0.2], "black", false);
  for (let at = x[0] + 1.5; at < x[1] - 0.5; at += 1.5) block([at, top - 0.12, zc], [0.06, 0.1, d - 0.2], "black", false);
  for (const at of [-5.3, -1.7, 1.9, 5.4]) {
    block([at, (FLOOR + top - 0.2) / 2, z[1] - 0.09], [0.13, top - 0.2 - FLOOR, 0.13], "black");
    block([at, FLOOR + 0.015, z[1] - 0.09], [0.34, 0.03, 0.34], "black", false);
  }
}
crate(6.05, FLOOR, 13.9, 0.9, 0); crate(6.05, FLOOR + 0.9, 13.9, 0.9, 2); crate(6.05, FLOOR + 1.8, 13.9, 0.8, -4);
crate(7.05, FLOOR, 13.95, 0.95, -3); crate(7.05, FLOOR + 0.95, 13.95, 0.85, 5);
crate(8.05, FLOOR, 13.9, 0.9, 4); crate(8.9, FLOOR, 14.0, 0.5, 12);
crate(-1.9, FLOOR, 14.0, 0.9, 3); crate(-3.4, FLOOR, 13.9, 0.95, -5); crate(-3.4, FLOOR + 0.95, 13.9, 0.85, 4);
prop("pallet", -7.6, FLOOR, 13.95, 4); prop("pallet", -7.6, FLOOR + 0.15, 13.95, -3); prop("pallet", -7.6, FLOOR + 0.3, 13.95, 2);
// Pipes on the south wall, red standpipe by the west gate.
pipe([[10, 2.65, 22.62], [-5.8, 2.65, 22.62]], 0.2, "bluepaint", { wall: [0, 0, 1], reach: 0.38, spacing: 3.3, capEnd: true });
pipe([[10, 1.75, 22.5], [-8, 1.75, 22.5]], 0.3, "rust", { wall: [0, 0, 1], reach: 0.5, spacing: 2.9 });
pipe([[-7.7, FLOOR, 18.4], [-7.7, 0.55, 18.4], [-8.5, 0.55, 18.4]], 0.3, "redpaint", { spacing: 1.7 });
wallLight("+x", -8.5, 0.35, 16.25); wallLight("+x", -8.5, 0.35, 20.4);
stockedRack(1.6, FLOOR, 22.35, 180, 1); stockedRack(-6.05, FLOOR, 22.35, 180, 2, true); stockedRack(6.4, FLOOR, 22.35, 180, 3);
crate(-7.3, FLOOR, 21.0, 0.8, 5); crate(-7.3, FLOOR + 0.8, 21.0, 0.65, -8);
crate(4.0, FLOOR, 22.3, 1.0, 5); crate(4.0, FLOOR + 1.0, 22.3, 0.75, -9);
crate(9.3, FLOOR, 21.9, 1.0, -4); crate(9.35, FLOOR, 20.7, 0.8, 8);
barrel(-7.4, FLOOR, 19.6, "bluepaint"); barrel(-6.7, FLOOR, 19.35, "redpaint"); barrel(-6.75, FLOOR, 18.6, "greypaint");
fallenBarrel(-5.6, FLOOR, 17.6, "yellowpaint", 60);
barrel(9.4, FLOOR, 16.6, "redpaint"); barrel(9.35, FLOOR, 17.35, "rust");
// Cupboard behind the west gate.
panel(-11.4, -0.25, 16.25, 1.5, true);
crate(-12.2, FLOOR, 15.1, 0.8, 4); crate(-12.2, FLOOR, 17.4, 0.9, -7); crate(-12.25, FLOOR + 0.9, 17.4, 0.65, 10); barrel(-12.35, FLOOR, 16.2, "yellowpaint");

// ================= Sliding gates =================
// Touch the green button on either side to open or close one. width runs along the wall.
function gate(id, x, z, yaw, width, buttons) {
  const height = 2.75, along = yaw === 0;
  const box = { centre: { x, y: FLOOR + height / 2, z }, half: { x: along ? width / 2 : 0.06, y: height / 2, z: along ? 0.06 : width / 2 } };
  GATES.push({ id, x, y: FLOOR, z, yaw: rad(yaw), width, height, box, buttons: buttons.map(([face, bx, by, bz]) => ({ face, x: bx, y: by, z: bz })) });
  for (const [face, bx, by, bz] of buttons) prop("gate_button", bx, by, bz, OUT[face][2], { paint: "green_light", shape: [[0, 0, 0.035, 0.2, 0.26, 0.07]] });
}
gate("south", -2, 24.05, 0, 3, [["+x", -3.5, FLOOR + 1.15, 23.45], ["+z", -4.0, FLOOR + 1.15, 24.25]]);
gate("west", -9.45, 16.25, 90, 2.5, [["+z", -8.9, FLOOR + 1.15, 15], ["-x", -9.75, FLOOR + 1.15, 14.75]]);
glow(-2, -0.55, 23.4, COOL_LIGHT, 1.3, 5);
block([-2, -0.29, 23.4], [1.3, 0.08, 0.3], "black", false); block([-2, -0.335, 23.4], [1.2, 0.02, 0.2], "light", false);
stripes([-2, -0.1, 22.985], [3.1, 0.3, 0.03]);
stripes([-8.485, -0.1, 16.25], [0.03, 0.3, 2.6]);

// ================= Collision boxes =================
function toBox({ centre: [x, y, z], size: [sx, sy, sz], pitch = 0 }) {
  const c = Math.cos(pitch), s = Math.sin(pitch), hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const ey = Math.abs(hy * c) + Math.abs(hz * s), ez = Math.abs(hy * s) + Math.abs(hz * c);
  return {
    centre: { x, y, z }, half: { x: hx, y: hy, z: hz },
    min: { x: x - hx, y: y - ey, z: z - ez }, max: { x: x + hx, y: y + ey, z: z + ez },
    ...(pitch ? { cos: c, sin: s } : {})
  };
}
// Gate boxes move, so the same object is shared by the gate and the lists below.
for (const g of GATES) { g.box.min = {}; g.box.max = {}; placeGate(g, 0); }
export function placeGate(g, open) {
  const b = g.box;
  b.centre.y = g.y + g.height / 2 + open * g.height;
  for (const k of ["x", "y", "z"]) { b.min[k] = b.centre[k] - b.half[k]; b.max[k] = b.centre[k] + b.half[k]; }
}
const gateBoxes = GATES.map((g) => g.box);
export const SHADERS = solids.filter((b) => b.shade || b.grating);  // props that cast baked shadows
export const MAP_BOXES = [...solids.map(toBox), ...gateBoxes];
export const QUIET_BOXES = solids.filter((b) => b.quiet).map(toBox);
export const METAL_BOXES = [...solids.filter((b) => b.metal && !b.quiet).map(toBox), ...gateBoxes];
