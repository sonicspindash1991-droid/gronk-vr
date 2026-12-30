// The map. Everything is in metres: x = east, y = up, z = south.
//
//                       [ SHOP - closed ]
//                    +---------------------+
//                    |   game-mode hall    |        SANDBOX, three WIP podiums
//   +----------------+--- opening - window-+
//   |  fan art  wing |     lobby    |  den |        spawn = computer, in the den on the east side
//   |  room     stair|    (tall)    | desk*|        lofts over the wing and the den, catwalk between them
//   +-------|    | | +== window ====+------+
//           |    | |     lower room        |        3 m lower: a container, walkways, a ramp up to them
//   hall ---+    +--------- door ----------+
//    |  \________ service passage __/
//   storage       |
//    |         (upstairs, over all this: stairway from the main hall - corridor with rooms - attic over the canteen, with a hole)
//    |         (and from the loft over the den: a door, two slopes down and a hallway to a second door of the canteen)
//             pump room ---- hallway ---- canteen          a hallway south from the passage leads to the pump room
//
// - ROOMS hollow air out of solid rock; fill() puts rock back. Keep numbers on a 0.25 m grid.
// - prop(...) places a model from models/, crate(...) a wooden crate, pipe(...) a pipe run.
// - panel(...) / glow(...) are the lights. They are baked into the walls when the map loads.
import { carve } from "./level.js";
import { GOAL, LOBBY, LOBBY_SPAWN, SPLASH_BOXES, inSplash } from "./splash_map.js";

const rad = (degrees) => (degrees * Math.PI) / 180;

// The player starts at the computer, facing it.
export const SPAWN = { x: 8.05, y: 0, z: 7.4, yaw: -Math.PI / 2 };
// The mirrors: one in the fan art room, one in the room at the end of DON'T SPLASH. facing: 1 = looks south (+z), -1 = looks north.
export const MIRRORS = [{ x: -19.7, z: 0.05, width: 2.6, height: 2.3, facing: 1 }, { x: (GOAL.x[0] + GOAL.x[1]) / 2, z: GOAL.z[0] + 0.05, width: 4.6, height: 2.6, facing: 1 }];
// Where the keys of the computer are. The desk itself is under "Den" further down.
export const KEYBOARD = { pos: [8.93, 0.405, 7.45], yaw: -Math.PI / 2, tilt: 0.17 };
// The middle of its screen, which faces west. PC players look at it from close by (desktop.js).
export const SCREEN = { pos: [9.475, 0.673, 7.25], yaw: -Math.PI / 2 };

// The maps. SANDBOX lies 20 m east of the main map, DON'T SPLASH (splash_map.js) 40 m east of that; nobody can walk from one to the other, the PLAY buttons take you there.
// seat: where you sit at the computer, when that is not where you start.
const CORNER = LOBBY.x[0] + 2.7; // the middle of the desk in the lobby of DON'T SPLASH; its south wall is as far south as the one of SANDBOX
export const PLACES = {
  main: { spawn: SPAWN, keyboard: KEYBOARD, screen: SCREEN },
  sandbox: {
    spawn: { x: 42, y: 0, z: 27.95, yaw: Math.PI }, keyboard: { pos: [41.95, 0.405, 28.83], yaw: Math.PI, tilt: 0.17 }, screen: { pos: [42.15, 0.673, 29.375], yaw: Math.PI }
  },
  splash: {
    spawn: LOBBY_SPAWN, seat: { x: CORNER, y: 0, z: LOBBY.z[1] - 2.05, yaw: Math.PI }, keyboard: { pos: [CORNER - 0.05, 0.405, LOBBY.z[1] - 1.17], yaw: Math.PI, tilt: 0.17 }, screen: { pos: [CORNER + 0.15, 0.673, LOBBY.z[1] - 0.625], yaw: Math.PI }
  }
};
export const placeOf = (x) => (inSplash(x) ? "splash" : x > 20 ? "sandbox" : "main");
// SANDBOX: past the red line, players who are Rictus can attack you.
export const PVP = { x: [30, 56], z: [-6, 16] };
export const inPvp = (p) => p.x > PVP.x[0] && p.x < PVP.x[1] && p.z > PVP.z[0] && p.z < PVP.z[1];

// ================= Rooms =================
const WARM = [0.29, 0.22, 0.148], DIM = [0.185, 0.17, 0.15], GREY = [0.195, 0.205, 0.215], COOL = [0.2, 0.232, 0.272];
const warm = { wall: "plaster", floor: "concrete", ceiling: "plaster" };
const cold = { wall: "plaster", floor: "slabs", ceiling: "plaster" };
const FLOOR = -3;     // floor of the bay, passage, hall and storage
const UPPER = 1.5;    // floor of the rooms upstairs
const DOCK = -1.25;   // floor of the corridor behind the lobby
export const ROOMS = [];
const room = (zone, x, y, z, look, extra) => ROOMS.push({ zone, box: [x, y, z], ...look, ...extra });
const fill = (x, y, z, look = {}) => ROOMS.push({ fill: true, box: [x, y, z], ...look });
const boards = { skirting: "skirting" };

// Lobby: a tall bare hall with a low wing on each side and a loft above each wing.
const HALL = [0.158, 0.14, 0.114], LOFT = 3.75;
for (const [x, top] of [[[-7, 5], 6.5], [[5, 10], 3.25], [[-11.5, -7], 3.25]]) room("lobby", x, [0, top], [0, 12.5], warm, { ambient: HALL, ...boards });
room("lobby", [5, 10], [LOFT, 6.5], [3, 12.5], warm, { ambient: HALL, ...boards });
room("lobby", [-11.5, -7], [LOFT, 6.5], [0, 12.5], warm, { ambient: HALL, ...boards });
room("lobby", [-12, -11.5], [0, 3], [0.5, 7.5], warm);                                         // way through to the fan art room
// Fan art room, open to the lobby.
room("fan", [-24, -12], [0, 3.5], [0, 8], warm, { ambient: [0.24, 0.195, 0.14], ...boards });
// Tall game-mode hall behind the lobby.
room("game", [-5.5, 10], [0, 7], [-12.5, -0.5], warm, { ambient: DIM, ...boards });
room("game", [-2.5, 2.5], [0, 3.5], [-0.5, 0], warm);                                          // opening
room("game", [3.75, 8.75], [0.5, 3.25], [-0.5, 0], warm);                                      // window
room("game", [-2, 2], [0, 3.25], [-13.25, -12.5], warm);                                       // shop doorway (blocked)
// The big window over the lower room, and the ramp down to it.
room("lobby", [-5, 4], [0.5, 3.5], [12.5, 13], warm);
room("lobby", [-11, -9], [FLOOR, 0], [8.5, 12.5], warm);
room("lobby", [-11, -9], [FLOOR, 1.5], [12.5, 13], warm);
// Corridor: ramp down from the fan art room, then a right turn to a loading dock.
room("fan", [-18.5, -15.5], [0, 2.75], [8, 8.5], warm);
room("corridor", [-18.5, -15.5], [DOCK, 2.75], [8.5, 15.5], warm, { ambient: [0.3, 0.27, 0.22] });
room("corridor", [-25, -15], [DOCK, 2.75], [15.5, 19.5], { ...warm }, { ambient: COOL });
room("corridor", [-25, -21], [DOCK, 2.75], [19.5, 20.25], { ...warm }, { ambient: COOL });         // the wall steps back for the pipe
// Main hall and the storage room behind it.
room("hall", [-41, -25], [FLOOR, 3.75], [9.5, 27.5], cold, { ambient: COOL, ...boards });
room("hall", [-41.5, -41], [FLOOR, -0.25], [21, 24], cold);
room("hall", [-41.5, -41], [FLOOR, -0.25], [11.5, 14.5], cold);
room("hall", [-50, -41.5], [FLOOR, 1.25], [10.5, 26], cold, { ambient: [0.2, 0.225, 0.26], ...boards });
// Service passage from the hall to the lower room's gate.
room("passage", [-25, 0], [FLOOR, -0.25], [24.25, 27.25], cold, { ambient: [0.2, 0.215, 0.235], ...boards });
// Hallway off the service passage, in the wall across from the gate, and the pump room at its end.
room("annex", [-18.75, -15.75], [FLOOR, -1], [27.25, 27.75], cold);
room("annex", [-18.75, -15.75], [FLOOR, -0.5], [27.75, 36], cold, { ambient: [0.2, 0.215, 0.235], ...boards });
room("pump", [-29, -6], [FLOOR, 3.5], [36, 54], cold, { ambient: [0.18, 0.19, 0.2], ...boards });
// Hallway east of the pump room, and the canteen at its end. No monster starts there, but they can follow you in.
room("mess", [-6, -5.5], [FLOOR, -1], [37.75, 40.75], cold);
room("mess", [-5.5, 2.5], [FLOOR, -0.5], [37.75, 40.75], cold, { ambient: [0.2, 0.215, 0.235], ...boards });
room("canteen", [2.5, 17.5], [FLOOR, 1], [33, 46], { ...cold }, { ambient: [0.24, 0.225, 0.2], ...boards });
// Stairway in the south wall of the main hall: two slopes with a landing in between, in one tall shaft.
const LANDING = -0.5;
room("stairs", [-35.5, -32.5], [FLOOR, -0.5], [27.5, 28.5], cold);
room("stairs", [-35.5, -29.5], [FLOOR, 4.25], [28.5, 39], cold, { ambient: [0.2, 0.215, 0.235], ...boards });
fill([-35.5, -29.5], [FLOOR, LANDING], [36, 39], { floor: "concrete" });
fill([-32.5, -29.5], [FLOOR, LANDING], [31.5, 36], { floor: "concrete" });
fill([-32.5, -29.5], [FLOOR, UPPER], [28.5, 31.5], { floor: "concrete" });
fill([-32.5, -32.25], [UPPER, UPPER + 0.5], [28.5, 31.5]);                                      // low wall, so nobody walks off the edge
// Upstairs: a corridor with an office, a locker room, a machine room and a big bunk room, and the attic over the canteen.
const upstairs = { ambient: [0.215, 0.21, 0.2], ...boards };
room("upper", [-29.5, 9.5], [UPPER, 4.25], [28.5, 31.5], cold, upstairs);
room("upper", [-25, -15], [UPPER, 4.25], [24, 28], warm, upstairs); room("upper", [-21.5, -19], [UPPER, 3.5], [28, 28.5], cold);
room("upper", [-11.5, -2], [UPPER, 4.25], [24, 28], cold, upstairs); room("upper", [-8.5, -6], [UPPER, 3.5], [28, 28.5], cold);
room("upper", [-28, -16], [UPPER, 4.25], [32, 35.5], cold, upstairs); room("upper", [-24, -21.5], [UPPER, 3.5], [31.5, 32], cold);
room("bunks", [-2.5, 0.5], [UPPER, 3.5], [31.5, 32], cold);
room("bunks", [-5.25, 3.25], [UPPER, 5], [32, 51], { ...cold, floor: "concrete" }, { ambient: [0.15, 0.15, 0.155], ...boards });
room("loft", [4, 19.25], [UPPER, 5.5], [33, 52], { ...cold, floor: "concrete" }, { ambient: [0.19, 0.185, 0.175], ...boards });
room("loft", [6.25, 9.25], [UPPER, 3.75], [31.5, 33], cold);
room("loft", [4.5, 6.5], [1, UPPER], [43.25, 45.25], cold);                                     // a hole in the floor of a corner: drop through it, and you are in the canteen
// The other way to the canteen, without Vigil: a door in the loft of the lobby, two slopes down, and a hallway.
room("shaft", [10, 11], [LOFT, LOFT + 2], [4.5, 7.5], warm);
room("shaft", [11, 14], [LOFT, 6.5], [3.25, 7.75], warm, { ambient: [0.27, 0.25, 0.21], ...boards });
room("shaft", [11, 14], [0.25, 6.5], [7.75, 15.75], warm, { ambient: [0.27, 0.25, 0.21] });
room("shaft", [11, 14], [0.25, 3.5], [15.75, 18.25], cold, { ambient: [0.2, 0.215, 0.235], ...boards });
room("shaft", [11, 14], [FLOOR, 3.5], [18.25, 25.5], cold, { ambient: [0.2, 0.215, 0.235] });
room("shaft", [11, 14], [FLOOR, -0.5], [25.5, 32.5], cold, { ambient: [0.2, 0.215, 0.235], ...boards });
room("shaft", [11, 14], [FLOOR, -1], [32.5, 33], cold);
// Lower room, behind the lobby window.
room("bay", [-11.5, 10], [FLOOR, 5], [13, 23], cold, { ambient: [0.172, 0.18, 0.19], ...boards });

// Solid landing where the ramp meets the walkway.
fill([8, 10], [FLOOR, 0], [21, 23], { floor: "concrete" });
fill([-29, -26.75], [FLOOR, 0], [44.5, 46.75], { floor: "concrete" }); // the same in the pump room
// Piers, the central pillar, beams, and the low wall beside the ramp.
for (const x of [5, -7.5]) for (const z of [3.75, 8.75]) fill([x, x + 0.5], [0, LOFT], [z, z + 0.75]);
fill([-1.75, -0.75], [0, 6.5], [5.75, 6.75]);
for (const z of [2.25, 9]) fill([-11.5, 10], [5.9, 6.5], [z, z + 0.5]);
fill([-9, -8.75], [0, 0.5], [8.5, 12.5]);
fill([-12.5, -12], [3, 3.5], [0, 8]);
for (const x of [-6, 3]) fill([x, x + 0.5], [4.5, 5], [13, 23]);
for (const x of [-31, -36]) fill([x, x + 0.5], [3, 3.75], [9.5, 27.5]);
for (const x of [-22.5, -13]) for (const z of [41, 48]) fill([x, x + 0.75], [FLOOR, 3.5], [z, z + 0.75]); // pump room
for (const x of [9, 14.25]) for (const z of [38, 46.5]) fill([x, x + 0.75], [UPPER, 5.5], [z, z + 0.75]); // attic
for (const x of [7, 12.5]) fill([x, x + 0.5], [0.5, 1], [33, 46]); // canteen
for (const z of [41, 48]) fill([-29, -6], [3, 3.5], [z, z + 0.75]);
fill([-27.5, -25], [FLOOR, DOCK], [15.5, 20.25], { floor: "concrete" });                       // loading dock
room("doorway", [-3.5, -0.5], [FLOOR, -0.5], [23, 24.25], cold);                                    // gate of the lower room

// SANDBOX: one big hall. The computer is on the south wall, the PVP zone is everything north of the red line (z = 16).
const SB = { x: [30, 56], z: [-6, 30], top: 7 };
room("sandbox", SB.x, [0, SB.top], SB.z, warm, { ambient: [0.17, 0.158, 0.138] });
room("sandbox", [56, 56.75], [0, 3.25], [19, 23], warm);                                        // doorway to the next room (closed)

export const LEVEL = carve(ROOMS);
// Which areas can be seen from each area; the rest is not drawn. The gate counts as open: you can see through its lattice.
// Moved a wall or added an opening? Check this list, or part of the map may be missing from view.
export const VIEWS = {
  lobby: ["lobby", "shaft", "fan", "game", "bay", "corridor", "doorway", "passage"], game: ["game", "lobby", "fan", "bay", "corridor", "doorway", "passage"],
  fan: ["fan", "lobby", "game", "bay", "corridor", "doorway"], bay: ["bay", "lobby", "fan", "game", "doorway", "passage", "annex"],
  corridor: ["corridor", "fan", "lobby", "game", "hall", "passage"], hall: ["hall", "corridor", "passage", "doorway", "annex", "stairs"],
  passage: ["passage", "hall", "doorway", "bay", "lobby", "game", "annex", "pump"], doorway: ["doorway", "passage", "hall", "bay", "lobby", "game", "annex"],
  annex: ["annex", "pump", "passage", "hall", "doorway", "bay", "mess", "canteen"], pump: ["pump", "annex", "passage", "mess", "canteen"],
  mess: ["mess", "canteen", "pump", "annex"], canteen: ["canteen", "mess", "pump", "loft", "shaft"], shaft: ["shaft", "lobby", "canteen", "fan", "corridor", "hall", "bay", "game", "doorway", "passage", "loft", "mess", "pump"], bunks: ["bunks", "upper"],
  stairs: ["stairs", "hall", "upper", "corridor", "passage", "bunks", "loft"], upper: ["upper", "stairs", "loft", "hall", "bunks"], loft: ["loft", "upper", "canteen", "mess", "pump", "shaft"],
  sandbox: ["sandbox"], splash: ["splash"]
};

// ================= Building blocks =================
export const BLOCKS = [];      // plain boxes: { centre, size, material, pitch }
export const PROPS = [];       // models: { model, pos, yaw (radians), scale, paint }
export const PIPES = [];
export const LIGHTS = [];
export const SIGNS = [];       // pictures drawn by signs.js: { picture, face, pos, w, h }
export const PODIUMS = [];
export const STATUES = [];     // { who: "gronk" or "rictus", x, y, z, yaw, size, color, lean }
export const BUTTONS = [];     // red buttons: { id, x, y, z, yaw (which way it faces), words, prompt }: see buttons.js
export const RAMPS = [];
export const SHAFTS = [];      // light you can see in the air under a hanging lamp: { x, y, z, color, top: radius at the lamp, wide: radius at the other end, high }
export const SHADOWS = [];     // soft dark edges where something stands on a floor: { x, y, z, w, d, yaw }
export const GATES = [];
export const GLASS = [];       // breakable window panes: see glass.js
const solids = LEVEL.boxes.map((b) => ({ ...b }));   // collision: { centre, size, pitch, kind }. kind = which footstep it makes: metal, wood, quiet or nothing (concrete)
const solid = (centre, size, extra) => solids.push({ centre, size, ...extra });

const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const METALS = ["dark", "steel", "black"];
function block(centre, size, material, collide = true, extra = {}) {
  BLOCKS.push({ centre, size, material, ...extra });
  if (collide) solid(centre, size, { kind: METALS.includes(material) ? "metal" : undefined, pitch: extra.pitch });
}

// Collision boxes of the models, in the model's own space: [cx, cy, cz, sx, sy, sz].
const shelf = (w, d, decks) => [
  ...decks.map((y) => [0, y - 0.045, 0, w, 0.11, d]),
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx * (w / 2 - 0.065), decks.at(-1) / 2, sz * (d / 2 - 0.065), 0.13, decks.at(-1), 0.13]))
];
const drum = [[0, 0.45, 0, 0.6, 0.9, 0.36], [0, 0.45, 0, 0.36, 0.9, 0.6]];
const SHAPES = {
  computer: [[0, 0.43, 0.13, 0.86, 0.66, 0.2], [0, 0.42, -0.17, 0.66, 0.5, 0.46]], keyboard: [[0, 0.01, 0, 1.5, 0.03, 0.42]],
  desk_lamp: [[0, 0.26, 0, 0.12, 0.52, 0.14]],
  wall_lantern: [[0, -0.1, 0.22, 0.3, 0.42, 0.3]],
  podium: [[0, 0.25, 0, 2.2, 0.5, 1.0], [0, 0.25, 0, 1.0, 0.5, 2.2], [0, 0.25, 0, 1.72, 0.5, 1.72], [0, 0.33, 0, 1.6, 0.66, 0.8], [0, 0.33, 0, 0.8, 0.66, 1.6], [0, 0.33, 0, 1.26, 0.66, 1.26]],
  podium_lamp: [[0, 0.12, 0, 1.5, 0.24, 1.5]],
  rack: shelf(2.75, 1.0, [0.18, 1.18, 2.18]), pallet: [[0, 0.075, 0, 1.1, 0.15, 1.1]], barrel: drum,
  chest: [[0, 0.36, 0, 1.42, 0.72, 0.8]], cabinet: [[0, 1.05, 0, 1.5, 2.1, 0.78]],
  door: [[0, 1.08, 0.04, 1.16, 2.18, 0.1]], shop_front: [[0, 1.62, 0, 4.0, 3.25, 0.46]], barrier: [[0, 0.42, 0.03, 1.75, 0.84, 0.3]],
  shop_letters: [[0, 0, 0.07, 2.9, 0.6, 0.14]],
  forklift: [[0, 0.5, -0.3, 1.2, 0.96, 1.75], [0, 2.0, -0.3, 1.02, 0.1, 1.0], [0, 1.1, 0.62, 0.8, 2.2, 0.16], [0, 0.07, 1.22, 0.62, 0.06, 1.1],
    [0.48, 1.4, 0.2, 0.08, 1.2, 0.08], [-0.48, 1.4, 0.2, 0.08, 1.2, 0.08], [0.48, 1.4, -0.78, 0.08, 1.2, 0.08], [-0.48, 1.4, -0.78, 0.08, 1.2, 0.08]],
  container: [[0, 1.225, 0, 2.4, 2.45, 5.0]],
  crusher: [[0, 0.185, 0, 2.7, 0.37, 2.1], [1.42, 2.5, 0, 0.46, 5.0, 0.62], [-1.42, 2.5, 0, 0.46, 5.0, 0.62], [0, 5.0, 0, 3.5, 0.75, 0.8], [0, 3.12, 0, 2.28, 0.3, 1.8], [0, 4.0, 0, 0.7, 1.3, 0.7]],
  tank: [[0, 1.2, 0, 1.74, 2.4, 0.9], [0, 1.2, 0, 0.9, 2.4, 1.74], [0, 1.2, 0, 1.36, 2.4, 1.36], [0, 2.55, 0, 0.44, 0.34, 0.44]],
  stand: [[0, 0.5, 0, 0.36, 1.0, 0.34]], pedestal: [[0, 0.38, 0, 1.9, 0.76, 0.8], [0, 0.38, 0, 0.8, 0.76, 1.9], [0, 0.38, 0, 1.45, 0.76, 1.45]], sandbox_letters: [],
  canteen_table: [[0, 0.44, 0, 1.9, 0.08, 0.66], [0, 0.235, 0.6, 1.9, 0.07, 0.26], [0, 0.235, -0.6, 1.9, 0.07, 0.26], [0.68, 0.2, 0, 0.08, 0.4, 0.12], [-0.68, 0.2, 0, 0.08, 0.4, 0.12]],
  counter: [[0, 0.31, -0.03, 4.7, 0.62, 0.8], [0, 0.49, 0.52, 4.6, 0.05, 0.16], [-0.2, 0.85, 0.19, 3.24, 0.46, 0.05], [1.9, 0.7, -0.03, 0.44, 0.17, 0.56]],
  vending: [[0, 0.92, 0, 0.92, 1.8, 0.74]], bin: [[0, 0.45, 0, 0.6, 0.9, 0.36], [0, 0.45, 0, 0.36, 0.9, 0.6]],
  bunk: [[0, 0.25, 0, 1.5, 0.16, 0.76], [0, 0.9, 0, 1.5, 0.2, 0.76], [0.74, 0.66, 0, 0.06, 1.32, 0.76], [-0.74, 0.66, 0, 0.06, 1.32, 0.76]],
  gate_button: [], wall_light: [], door_signal: [],
  // Lamps: only the part that shines and its hood, not what it hangs from.
  hall_lamp: [[0, 0.1, 0, 1.2, 0.2, 0.52], [0, 0.1, 0, 0.52, 0.2, 1.2], [0, 0.1, 0, 0.88, 0.2, 0.88]], ceiling_light: [[0, -0.045, 0, 1.32, 0.09, 0.92]], spotlight: [[0, 0.01, 0.4, 0.2, 0.3, 0.26]]
};
const NO_SHADE = ["hall_lamp", "ceiling_light", "spotlight"]; // these would only stand in their own light
const KINDS = { keyboard: undefined, computer: undefined, pallet: "wood" }; // other models sound like metal
// Place a model. yaw is in degrees: 0 faces south (+z), 90 east, 180 north, -90 west.
export function prop(model, x, y, z, yaw = 0, options = {}) {
  const scale = options.scale ?? 1, low = (options.shape ?? SHAPES[model]).filter(([, cy, , , sy]) => (cy - sy / 2) * scale < 0.35);
  if (low.length) { const [w, d] = [0, 2].map((k) => 2 * scale * Math.max(...low.map((s) => Math.abs(s[k]) + s[k + 3] / 2))); shadow(x, y - (options.tilt ? 0.32 * scale : 0), z, w, d, rad(yaw)); }
  PROPS.push({ model, pos: [x, y, z], yaw: rad(yaw), scale, paint: options.paint, tilt: options.tilt });
  const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw));
  for (const [cx, cy, cz, sx, sy, sz] of options.shape ?? SHAPES[model]) {
    solid([x + (cx * c + cz * s) * scale, y + cy * scale, z + (cz * c - cx * s) * scale],
      [(Math.abs(c) * sx + Math.abs(s) * sz) * scale, sy * scale, (Math.abs(s) * sx + Math.abs(c) * sz) * scale], { kind: model in KINDS ? KINDS[model] : "metal", shade: !NO_SHADE.includes(model) });
  }
}
function shadow(x, y, z, w, d, yaw) { if ([0, LOFT, FLOOR, DOCK, UPPER, LANDING].some((v) => Math.abs(v - y) < 0.01)) SHADOWS.push({ x, y, z, w, d, yaw }); }
// A wooden crate. y = the height it stands on.
export function crate(x, y, z, size = 0.8, yaw = 0) {
  shadow(x, y, z, size, size, rad(yaw));
  PROPS.push({ model: "crate", pos: [x, y + size / 2, z], yaw: rad(yaw), scale: size });
  solid([x, y + size / 2, z], [size, size, size], { kind: "wood", shade: true });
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
      solid(centre, [...size], { kind: "metal", shade: true });
    }
  }
}
// ---- Lights ----
const WARM_LIGHT = "#fff0dc", COOL_LIGHT = "#dbe9ff", LANTERN = "#ffac50";
// down: 0 = shines to all sides, 1 = only straight down, like a lamp with a hood.
export function glow(x, y, z, color, power, range = 6, size = null, down = 0) {
  LIGHTS.push({ x, y, z, color: linear(color), power, range, size, down });
}
// A rectangular ceiling panel. y = ceiling height.
function panel(x, y, z, power, cool = false, yaw = 0) {
  prop("ceiling_light", x, y, z, yaw, { paint: cool ? "light" : "light_warm" });
  glow(x, y - 0.3, z, cool ? COOL_LIGHT : WARM_LIGHT, power * 2.3, 13, yaw ? [0.8, 1.2] : [1.2, 0.8], 0.82);
}
const OUT = { "+z": [0, 1, 0], "-z": [0, -1, 180], "+x": [1, 0, 90], "-x": [-1, 0, -90] }; // which way a wall faces
function wallLantern(face, x, y, z, power = 2.6) {
  const [dx, dz, yaw] = OUT[face];
  prop("wall_lantern", x, y, z, yaw);
  glow(x + dx * 0.34, y - 0.1, z + dz * 0.34, LANTERN, power, 6);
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
const stripes = (centre, size, shift = 0) => block(centre, size, "hazard", false, { shift }); // shift slides the pattern along, in metres

// ================= Lobby =================
for (const [x, z, power] of [[-4.4, 5.9, 9], [2.2, 5.9, 9], [-1.2, 11, 6], [-1.2, 1.1, 4.5]]) panel(x, 6.5, z, power);
for (const [x, z] of [[7.5, 2], [7.5, 11], [-9.2, 3.4], [-8, 10.2]]) panel(x, 3.25, z, 2.1);
panel(7.7, 6.5, 6.5, 5); panel(-9.3, 6.5, 6.5, 5);
sign("logo", "+z", 0, 4.75, 0, 4.0, 1.51, { material: "dark" });
sign("poll", "+z", -9.25, 1.8, 0, 2.8, 1.45);
// Den: the computer (spawn).
block([9.3, 0.325, 7.4], [1.4, 0.07, 4.0], "desk");
block([9.4, 0.145, 7.4], [1.2, 0.29, 3.8], "skirting");
prop("computer", 9.6, 0.36, 7.25, -90, { scale: 0.7 });
prop("keyboard", ...KEYBOARD.pos, -90, { tilt: KEYBOARD.tilt });
prop("desk_lamp", 9.6, 0.36, 8.75, -125, { paint: "greypaint" });
glow(9.4, 0.9, 8.5, LANTERN, 4.6, 7);
sign("leaderboard", "-x", 10, 1.75, 2.5, 2.5, 1.55);
prop("cabinet", 9.6, 0, 10.8, -90, { paint: "greypaint" });
// Ways up: stacked crates to the west loft, then the catwalk across to the east loft.
crate(-5.15, 0, 3.0, 0.9, 8); crate(-5.95, 0, 2.0, 0.95, -5); crate(-5.95, 0.95, 2.0, 0.92, 6);
for (const [i, turn] of [4, -7, 3].entries()) crate(-6.3, i * 0.94, 0.65, 0.94, turn);
crate(9.3, LOFT, 11.7, 0.95, 7); crate(8.25, LOFT, 11.85, 0.7, -12); prop("chest", -10.9, LOFT, 9.0, 90);
barrel(-7.7, 0, 11.9, "bluepaint");
// Ramp down to the lower room.
ramp([-11, -9], 8.5, 0, 15.5, FLOOR);
sign("lower", "-z", -10, 2.35, 12.5, 1.7, 0.42);
// Windows: clear glass in frames. Every pane between two bars breaks by itself.
// floors: how high the ground is on the north and south side (for the falling pieces). ledge: the window sill, from z to z.
export const PANES = [
  { x: [-5, 4], y: [0.5, 3.5], z: 12.86, frame: "dark", bars: [-0.5], floors: [0, FLOOR], ledge: [12.5, 13] }, { x: [3.75, 8.75], y: [0.5, 3.25], z: -0.3, frame: "dark", bars: [], floors: [0, 0], ledge: [-0.5, 0] }
];
for (const { x, y, z, frame, bars, floors, ledge } of PANES) {
  const xc = (x[0] + x[1]) / 2, yc = (y[0] + y[1]) / 2, w = x[1] - x[0], h = y[1] - y[0];
  const cuts = [x[0], ...bars, x[1]];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1] + (i > 1 ? 0.05 : 0), b = cuts[i] - (i < cuts.length - 1 ? 0.05 : 0);
    GLASS.push({ x: [a, b], y, z, floors, ledge, box: toBox({ centre: [(a + b) / 2, yc, z], size: [b - a, h, 0.06], kind: "quiet" }) });
  }
  for (const s of [-1, 1]) {
    block([xc, yc + s * (h / 2 - 0.035), z], [w, 0.07, 0.12], frame, false);
    block([xc + s * (w / 2 - 0.035), yc, z], [0.07, h, 0.12], frame, false);
  }
  for (const at of bars) block([at, yc, z], [0.12, h, 0.14], frame);
}

// ================= Fan art room =================
for (const x of [-20.4, -14.6]) for (const z of [2.3, 5.7]) panel(x, 3.5, z, 3.9);
prop("door", -22.7, 0, 0, 0, { paint: "doorpaint" });
pipe([[-24, 2.95, 0.42], [-12.9, 2.95, 0.42], [-12.9, 3.5, 0.42]], 0.22, "greenpaint", { wall: [0, 0, -1], reach: 0.42, spacing: 2.7 });
stockedRack(-15.9, 0, 0.72, 0, 1, true);
stockedRack(-21.6, 0, 7.38, 180, 2);
crate(-23.45, 0, 7.4, 0.85, 3); crate(-23.45, 0.85, 7.42, 0.7, -9);
crate(-23.4, 0, 6.35, 0.75, 8);
barrel(-23.5, 0, 1.0, "redpaint"); barrel(-23.45, 0, 1.75, "greypaint", 40);
barrel(-12.45, 0, 7.55, "bluepaint");
sign("rate", "-z", -13.62, 1.5, 8, 1.9, 1.45);
wallLantern("-z", -19.15, 1.75, 8); wallLantern("-z", -15.08, 1.75, 8);

// ================= Game-mode hall =================
// A podium for each game mode. Without a mode it says WIP and holds a crate.
// mode: { name, who: "undertow" for her statue instead of a gronk, statue: the colour of the gronk on top, size: how many times bigger than a player, float: how high its hands hang above the podium,
//   id: what its PLAY button does (game.js); without it there is no button yet }.
function podium(x, z, yaw, color, light, mode = null) {
  prop("podium", x, 0, z, yaw, { paint: `glow_${color}` });
  prop("podium_lamp", x, 3.4, z, yaw, { paint: `glow_${color}` });
  if (!mode) crate(x, 0.66, z, 0.92, yaw + 24);
  else if (mode.who === "undertow") { // her body, her head, and one arm on each side
    const { size: s, float } = mode, low = 0.66 + float, along = Math.abs(Math.cos(rad(yaw))) > 0.5;
    solid([x, low + 0.62 * s, z], [0.42 * s, 0.6 * s, 0.42 * s]);
    solid([x, low + 1.05 * s, z], [0.44 * s, 0.4 * s, 0.44 * s]);
    for (const side of [-1, 1]) solid([x + (along ? side * 0.42 * s : 0), low + 0.45 * s, z + (along ? 0 : side * 0.42 * s)], [0.2 * s, 0.9 * s, 0.2 * s]);
  } else { // the body and the head of the statue
    const low = 0.66 + mode.float, s = mode.size;
    solid([x, low + 0.36 * s, z], [0.36 * s, 0.44 * s, 0.36 * s]);
    solid([x, low + 0.74 * s, z], [0.32 * s, 0.31 * s, 0.32 * s]);
  }
  if (mode?.id) {
    BUTTONS.push({ id: mode.id, x: x + Math.sin(rad(yaw)) * 1.137, y: 0.31, z: z + Math.cos(rad(yaw)) * 1.137, yaw: rad(yaw), words: "PLAY", prompt: "to Play" }); // on the panel in podium.obj
  }
  PODIUMS.push({ x, y: 0.66, z, yaw: rad(yaw), color, text: mode?.name ?? "WIP", mode });
  glow(x, 3.1, z, light, 2.4, 6);
  glow(x + Math.sin(rad(yaw)) * 0.9, 0.95, z + Math.cos(rad(yaw)) * 0.9, light, 0.35, 3);
}
podium(8.25, -7.0, -90, "blue", "#5da2ff", { name: "DON'T SPLASH", who: "undertow", size: 1.78, float: 0, id: "splash" });
podium(8.25, -2.75, -90, "green", "#9dff3c", { name: "SANDBOX", statue: "#a4ff3a", size: 2.3, float: 0.2, id: "sandbox" });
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
glow(1.5, 6.2, -5.5, "#e6eaf2", 9, 14, [3, 3]);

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
crate(-40.2, FLOOR, 26.75, 1.1, 3); crate(-40.2, FLOOR + 1.1, 26.8, 0.85, -7); crate(-40.3, FLOOR, 25.55, 0.9, 9);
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
for (const x of [-21.5, -14.5, -7.5]) panel(x, -0.25, 25.75, 2.6, true);
pipe([[-24.5, -0.25, 26.95], [-24.5, -0.6, 26.95], [0, -0.6, 26.95]], 0.17, "rust", { wall: [0, 0, 1], reach: 0.3, spacing: 4.1 });
prop("pallet", -18.6, FLOOR, 24.95, 0); crate(-18.6, FLOOR + 0.15, 24.95, 0.8, -6);
crate(-11.2, FLOOR, 26.6, 0.9, 7); barrel(-10.2, FLOOR, 26.7, "bluepaint");
crate(-0.6, FLOOR, 26.6, 1.0, -4); barrel(-0.45, FLOOR, 25.4, "redpaint"); barrel(-0.5, FLOOR, 24.7, "rust");

// ================= Pump room, and the hallway to it =================
for (const s of [-1, 1]) block([-17.25 + s * 1.46, -2.02, 27.24], [0.08, 1.96, 0.1], "dark", false); // steel around the opening
block([-17.25, -1.04, 27.24], [3.0, 0.08, 0.1], "dark", false);
stripes([-17.25, FLOOR + 0.006, 27.5], [3.0, 0.012, 0.34]);
for (const z of [30, 34]) panel(-17.25, -0.5, z, 2.4, true, 90);
// Big and mostly empty in the middle: something will live here one day.
for (const x of [-25, -17.5, -9.5]) for (const z of [39, 46]) { // the lamps hang low; the corners and the back stay dim
  prop("hall_lamp", x, 1.1, z, 0);
  glow(x, 0.9, z, WARM_LIGHT, 24, 12, [0.8, 0.8], 0.88);
  SHAFTS.push({ x, y: 1.02, z, color: WARM_LIGHT, top: 0.62, wide: 1.7, high: 3.3 });
}
panel(-12, 3.5, 51.5, 3.2, true); prop("door_signal", -29, -1.4, 37.2, 90); glow(-28.65, -1.4, 37.2, "#ff3020", 0.4, 4);
for (const x of [-14.4, -11.4, -8.4]) { // the tanks, each with a pipe up to the ceiling
  prop("tank", x, FLOOR, 52.7, 180);
  pipe([[x, FLOOR + 2.68, 52.7], [x, 3.5, 52.7]], 0.17, "greenpaint", { spacing: 2 });
}
pipe([[-28.55, 1.9, 36], [-28.55, 1.9, 54]], 0.32, "rust", { wall: [-1, 0, 0], reach: 0.45, spacing: 3.4 });
pipe([[-6.45, 1.4, 36], [-6.45, 1.4, 54]], 0.34, "rust", { wall: [1, 0, 0], reach: 0.45, spacing: 3.6 });
ramp([-29, -26.75], 44.5, 0, 38, FLOOR); // up to the walkway
crate(-28.2, 0, 53.2, 0.95, 6); crate(-27.3, 0, 53.35, 0.7, -10); barrel(-18, 0, 53.4, "bluepaint");
prop("container", -7.75, FLOOR, 45.2, 0, { paint: "greenpaint" });
crate(-8.1, FLOOR, 41.9, 1.0, 5); crate(-7.2, FLOOR, 41.6, 0.8, -8); crate(-9.6, FLOOR, 48.4, 0.9, 12);
stockedRack(-12.2, FLOOR, 36.68, 0, 2); stockedRack(-9.0, FLOOR, 36.68, 0, 1, true);
prop("cabinet", -21.4, FLOOR, 36.45, 0, { paint: "bluepaint" }); prop("cabinet", -23.0, FLOOR, 36.45, 0, { paint: "bluepaint" });
prop("pallet", -20.6, FLOOR, 50.4, 4); crate(-20.6, FLOOR + 0.15, 50.4, 0.95, 7);
prop("pallet", -24.3, FLOOR, 43.4, -8); prop("chest", -24.9, FLOOR, 47.6, 80);
barrel(-23.9, FLOOR, 50.9, "yellowpaint"); barrel(-24.6, FLOOR, 50.4, "redpaint", 40); barrel(-24.4, FLOOR, 51.2, "rust"); fallenBarrel(-15.9, FLOOR, 38.6, "rust", 62);

// ================= Canteen, and the hallway to it =================
for (const s of [-1, 1]) block([-6.01, -2.02, 39.25 + s * 1.46], [0.1, 1.96, 0.08], "dark", false); // steel around the opening
block([-6.01, -1.04, 39.25], [0.1, 0.08, 3.0], "dark", false);
stripes([-5.75, FLOOR + 0.006, 39.25], [0.34, 0.012, 3.0]);
sign("canteen", "-x", -6, -0.62, 39.25, 1.9, 0.47);
for (const x of [-3.6, 0.6]) panel(x, -0.5, 39.25, 2.4, true);
for (const [x, z] of [[5, 36.2], [10, 36.2], [15, 36.2], [5, 41.6], [10, 42.8], [15, 42.8]]) panel(x, 1, z, 4.4);
for (const [x, z, paint, turn] of [[5.6, 35.9, "doorpaint", 90], [9.0, 35.9, "doorpaint", 90], [5.4, 41.75, "doorpaint", 88], [9.1, 43.1, "doorpaint", 94], [12.3, 43.0, "doorpaint", 90]]) prop("canteen_table", x, FLOOR, z, turn, { paint });
// Where the food comes from: the counter, and behind it the closed shutter of the kitchen with the menu above it.
prop("counter", 15.95, FLOOR, 39.6, -90, { paint: "redpaint" });
block([17.46, -1.7, 39.6], [0.08, 1.3, 4.6], "shutter", false);
for (const z of [37.25, 41.95]) block([17.45, -1.7, z], [0.12, 1.42, 0.12], "dark", false);
for (const y of [-2.38, -1.02]) block([17.44, y, 39.6], [0.14, 0.1, 4.82], "dark", false);
sign("menu", "-x", 17.5, -0.2, 39.6, 2.5, 1.2);
prop("vending", 15.2, FLOOR, 33.42, 0, { paint: "bluepaint" }); prop("vending", 16.3, FLOOR, 33.42, 0, { paint: "redpaint" });
glow(15.65, FLOOR + 1.1, 34.2, "#e6f0ff", 0.7, 4);
prop("bin", 3.0, FLOOR, 37.1, 90); prop("bin", 16.6, FLOOR, 36.3, -90);
crate(16.7, FLOOR, 45.3, 0.9, 5); crate(15.75, FLOOR, 45.4, 0.75, -9); barrel(3.0, FLOOR, 45.4, "bluepaint");
pipe([[2.5, 0.15, 45.55], [17.5, 0.15, 45.55]], 0.26, "rust", { wall: [0, 0, 1], reach: 0.42, spacing: 3.4 });

// ================= Stairway and upstairs =================
ramp([-35.5, -32.5], 36, LANDING, 30.5, FLOOR);
ramp([-32.5, -29.5], 31.5, UPPER, 36, LANDING);
for (const s of [-1, 1]) block([-34 + s * 1.46, -1.77, 27.49], [0.08, 2.46, 0.1], "dark", false); // steel around the opening
block([-34, -0.54, 27.49], [3.0, 0.08, 0.1], "dark", false);
sign("upper", "-z", -34, -0.12, 27.5, 1.9, 0.47);
stripes([-34, FLOOR + 0.006, 30.3], [3.0, 0.012, 0.3]); stripes([-31, LANDING + 0.006, 36.2], [3.0, 0.012, 0.3]);
panel(-34, 4.25, 32.5, 7.5, true); panel(-32.5, 4.25, 37.5, 6, true, 90);
pipe([[-35.05, FLOOR, 38.55], [-35.05, 4.25, 38.55]], 0.2, "rust", { spacing: 2.4 });
for (const x of [-26, -20.2, -13.5, -7.2, -1, 7.7]) panel(x, 4.25, 30, 2.6, true);
pipe([[-29.5, 3.75, 31.12], [9.5, 3.75, 31.12]], 0.17, "rust", { wall: [0, 0, 1], reach: 0.3, spacing: 4 });
sign("incident", "-z", -12.5, 2.75, 31.5, 1.9, 1.0);
// Office.
for (const x of [-22.6, -17.4]) panel(x, 4.25, 26, 2.6);
for (const x of [-22.9, -17.3]) { block([x, UPPER + 0.34, 24.75], [2.4, 0.06, 0.95], "desk"); for (const s of [-1, 1]) block([x + s * 1.05, UPPER + 0.155, 24.75], [0.12, 0.31, 0.8], "skirting"); }
prop("desk_lamp", -22.0, UPPER + 0.37, 24.55, 25, { paint: "greypaint" }); glow(-22.1, UPPER + 0.95, 24.8, LANTERN, 1.8, 4);
prop("desk_lamp", -16.45, UPPER + 0.37, 24.5, -20, { paint: "redpaint" });
for (const z of [25.3, 26.9]) prop("cabinet", -24.55, UPPER, z, 90, { paint: "greypaint" });
prop("chest", -20.1, UPPER, 24.5, 0); prop("bin", -18.6, UPPER, 24.4, 0); stockedRack(-15.65, UPPER, 26.6, -90, 1, true);
// Locker room.
for (const x of [-9.2, -4.3]) panel(x, 4.25, 26, 2.6, true);
for (const x of [-10.6, -9.05, -7.5, -5.95, -4.4, -2.85]) prop("cabinet", x, UPPER, 24.45, 0, { paint: "bluepaint" });
for (const x of [-9.4, -4.3]) { block([x, UPPER + 0.24, 26.3], [2.6, 0.06, 0.34], "plank"); for (const s of [-1, 1]) block([x + s * 1.0, UPPER + 0.105, 26.3], [0.08, 0.21, 0.28], "steel"); }
prop("bin", -11.05, UPPER, 27.5, 90); crate(-2.55, UPPER, 27.4, 0.7, 8);
// Machine room.
for (const x of [-25, -19]) panel(x, 4.25, 33.8, 3.0, true);
for (const x of [-26.6, -24.6]) { prop("tank", x, UPPER, 34.35, 180, { scale: 0.85 }); pipe([[x, UPPER + 2.28, 34.35], [x, 4.25, 34.35]], 0.15, "greenpaint", { spacing: 1.2 }); }
pipe([[-23.5, 3.0, 35.1], [-16, 3.0, 35.1]], 0.26, "rust", { wall: [0, 0, 1], reach: 0.4, spacing: 2.8 });
barrel(-16.5, UPPER, 32.6, "yellowpaint"); barrel(-16.55, UPPER, 33.35, "rust", 40); prop("cabinet", -19.6, UPPER, 35.05, 180, { paint: "greypaint" }); prop("chest", -17.8, UPPER, 34.9, 180);
// Bunk room: two rows of beds near the door. The far half is dark and stays empty: something will live here one day, like in the pump room.
for (const z of [35, 40]) panel(-1, 5, z, 3.4, true);
panel(-1, 5, 48.5, 1.1, true); glow(-1, 2.0, 50.3, "#ff3020", 0.35, 5); prop("door_signal", -1, UPPER + 1.5, 51, 180);
for (const [k, z] of [34.0, 36.1, 38.2, 40.3, 42.4].entries()) {
  prop("bunk", -4.8, UPPER, z, 90, { paint: k % 2 ? "bluepaint" : "greenpaint" });
  if (k !== 3) prop("bunk", 2.8, UPPER, z, -90, { paint: k % 2 ? "greenpaint" : "greypaint" });
}
prop("chest", -4.7, UPPER, 44.2, 90); prop("chest", 2.7, UPPER, 40.4, -80); crate(2.6, UPPER, 44.4, 0.8, 11); prop("cabinet", 2.8, UPPER, 32.95, -90, { paint: "bluepaint" });
// Attic over the canteen: the store for everything nobody needs. The hole is in the corner behind the crates.
for (const [x, z] of [[7, 36], [12, 36.5], [16.8, 36], [12, 43], [17, 44], [7.5, 49.5], [14, 50]]) panel(x, 5.5, z, 4.4);
for (const z of [37.2, 40.1, 43.0]) { stockedRack(11.45, UPPER, z, 90, Math.round(z) % 4); stockedRack(12.5, UPPER, z, -90, Math.round(z + 1) % 4, z > 42); }
for (const z of [35.0, 38.0]) stockedRack(18.7, UPPER, z, -90, z > 36 ? 2 : 0, z > 36);
prop("container", 17.4, UPPER, 44.2, 0, { paint: "redpaint" }); crate(15.55, UPPER, 43.2, 1.0, 6); crate(15.6, UPPER, 44.35, 0.8, -9);
prop("forklift", 9.0, UPPER, 49.4, 125, { shape: [[0, 0.5, 0, 1.4, 0.96, 1.6], [0, 2.0, -0.2, 1.0, 0.1, 1.0], [0, 1.1, 0.5, 0.8, 2.2, 0.4]] });
prop("pallet", 13.6, UPPER, 49.3, 5); for (const [x, z, h] of [[13.35, 49.05, 0], [13.87, 49.55, 0], [13.6, 49.3, 1]]) crate(x, UPPER + 0.15 + h * 0.55, z, 0.55, x * 40);
crate(18.3, UPPER, 51.1, 1.1, 4); crate(17.1, UPPER, 51.2, 0.9, -8); crate(18.3, UPPER + 1.1, 51.1, 0.8, 15);
crate(7.35, UPPER, 43.7, 1.1, 5); crate(7.3, UPPER, 44.95, 0.9, -7); crate(7.35, UPPER + 1.1, 43.75, 0.8, -12); crate(5.0, UPPER, 42.3, 0.8, 9);
barrel(4.45, UPPER, 46.3, "redpaint"); barrel(5.1, UPPER, 46.5, "yellowpaint", 30); barrel(4.5, UPPER, 34.0, "bluepaint");
for (const s of [-1, 1]) { block([5.5 + s * 1.04, UPPER + 0.012, 44.25], [0.08, 0.024, 2.16], "dark", false); block([5.5, UPPER + 0.012, 44.25 + s * 1.04], [2.0, 0.024, 0.08], "dark", false); } // a steel edge around the hole
pipe([[4, 4.85, 33.45], [19.25, 4.85, 33.45]], 0.3, "rust", { wall: [0, 0, -1], reach: 0.45, spacing: 3.6 });

// ================= From the loft of the lobby down to the canteen =================
sign("canteen", "-x", 10, 6.12, 6, 1.7, 0.42);
ramp([11, 14], 7.75, LOFT, 15.75, 0.25);
ramp([11, 14], 18.25, 0.25, 25.5, FLOOR);
panel(12.5, 6.5, 5.5, 3.6, false, 90); panel(12.5, 6.5, 11.5, 5.5, false, 90); panel(12.5, 3.5, 17, 4, true, 90); panel(12.5, 3.5, 22, 5, true, 90);
for (const z of [27.2, 30.8]) panel(12.5, -0.5, z, 2.4, true, 90);
stripes([12.5, 0.256, 18.05], [3.0, 0.012, 0.3]); stripes([12.5, FLOOR + 0.006, 32.75], [3.0, 0.012, 0.34]);
for (const s of [-1, 1]) block([12.5 + s * 1.46, -2.02, 33.01], [0.08, 1.96, 0.1], "dark", false);
block([12.5, -1.04, 33.01], [3.0, 0.08, 0.1], "dark", false);
for (const s of [-1, 1]) block([9.99, LOFT + 0.98, 6 + s * 1.46], [0.1, 1.96, 0.08], "dark", false);
block([9.99, LOFT + 1.96, 6], [0.1, 0.08, 3.0], "dark", false);
barrel(13.6, FLOOR, 26.0, "bluepaint"); crate(11.5, FLOOR, 26.1, 0.8, 7);
pipe([[13.7, -0.95, 25.6], [13.7, -0.95, 32.4]], 0.15, "rust", { wall: [1, 0, 0], reach: 0.3, spacing: 3 });

// ================= Lower room =================
for (const [x, z, power] of [[-7.6, 15.6, 6], [-1, 15.6, 7], [6.4, 15.6, 6], [-4.4, 20.2, 6], [6.4, 20.2, 6]]) panel(x, 5, z, power, true);
// A shipping container under the window, with crates to climb onto it.
prop("container", -3.6, FLOOR, 14.75, -90, { paint: "redpaint" });
crate(-0.55, FLOOR, 14.3, 1.0, 6); crate(-0.5, FLOOR, 15.45, 0.8, -8); crate(-0.6, FLOOR + 1, 14.25, 0.75, -12);
pipe([[-11.1, 3.4, 13], [-11.1, 3.4, 23]], 0.26, "rust", { wall: [-1, 0, 0], reach: 0.4, spacing: 3.2 });
// Grating walkways: the catwalk in the lobby, one along the south wall, one across to the window. The ramp leads up to them.
ramp([8, 10], 21, 0, 14.5, FLOOR);
export const WALKWAYS = [{ x: [-7, 5], z: [10.3, 11.5], top: LOFT }, { x: [-9, 8], z: [21, 23], top: 0 }, { x: [1.75, 3.25], z: [13, 21], top: 0 },
  { x: [-29, -26.75], z: [46.75, 54], top: 0 }, { x: [-26.75, -17], z: [51.75, 54], top: 0 }]; // the last two: pump room
for (const { x, z, top } of WALKWAYS) {
  const xc = (x[0] + x[1]) / 2, zc = (z[0] + z[1]) / 2, w = x[1] - x[0], d = z[1] - z[0], wide = w > d;
  solid([xc, top - 0.06, zc], [w, 0.12, d], { kind: "metal", grating: true });
  for (const at of [z[0] + 0.05, z[1] - 0.05]) block([xc, top - 0.1, at], [w, 0.2, 0.1], "black", false);
  for (const at of [x[0] + 0.05, x[1] - 0.05]) block([at, top - 0.1, zc], [0.1, 0.2, d - 0.2], "black", false);
  const n = Math.floor((wide ? w : d) / 1.5);
  for (let i = 1; i < n; i++) wide ? block([x[0] + (w * i) / n, top - 0.12, zc], [0.06, 0.1, d - 0.2], "black", false) : block([xc, top - 0.12, z[0] + (d * i) / n], [w - 0.2, 0.1, 0.06], "black", false);
}
for (const [x, z] of [[-8.9, 21.1], [-4.6, 21.1], [0, 21.1], [6.9, 21.1], [1.85, 17.2], [3.15, 17.2], [-26.85, 49], [-26.85, 51.85], [-22, 51.85], [-17.1, 51.85]]) {
  block([x, (FLOOR - 0.2) / 2, z], [0.13, -0.2 - FLOOR, 0.13], "black");
  block([x, FLOOR + 0.015, z], [0.34, 0.03, 0.34], "black", false);
}
stockedRack(4.4, FLOOR, 22.35, 180, 1, true);
crate(-10.8, FLOOR, 22.2, 1.0, 5); crate(-10.75, FLOOR + 1, 22.2, 0.75, -9); crate(-9.6, FLOOR, 22.3, 0.8, 12);
barrel(6.9, FLOOR, 13.6, "bluepaint"); barrel(6.2, FLOOR, 13.55, "rust", 40);

// ================= Sliding gates =================
// Touch the green button on either side to open or close one. width runs along the wall.
function gate(id, x, z, yaw, width, buttons, height = 2.5, floor = FLOOR) {
  const along = yaw === 0;
  const box = { centre: { x, y: floor + height / 2, z }, half: { x: along ? width / 2 : 0.06, y: height / 2, z: along ? 0.06 : width / 2 } };
  GATES.push({ id, x, y: floor, z, yaw: rad(yaw), width, height, box, buttons: buttons.map(([face, bx, by, bz]) => ({ face, x: bx, y: by, z: bz })) });
  for (const [face, bx, by, bz] of buttons) prop("gate_button", bx, by, bz, OUT[face][2], { paint: "green_light", shape: [[0, 0, 0.035, 0.2, 0.26, 0.07]] });
}
gate("south", -2, 24.05, 0, 3, [["+x", -3.5, FLOOR + 1.15, 23.45], ["+z", -4.0, FLOOR + 1.15, 24.25]]);
gate("pump", -17.25, 27.5, 0, 3, [["-z", -19.2, FLOOR + 1.15, 27.25], ["+x", -18.75, FLOOR + 1.15, 28.3]], 2); // slides up into the wall above it
gate("canteen", -5.75, 39.25, 90, 3, [["-x", -6, FLOOR + 1.15, 37.35], ["+z", -4.95, FLOOR + 1.15, 37.75]], 2);
gate("bunks", -1, 31.75, 0, 3, [["-z", -3.1, UPPER + 1.15, 31.5], ["+z", 1.1, UPPER + 1.15, 32]], 2, UPPER);
gate("loft", 10.5, 6, 90, 3, [["-x", 10, LOFT + 1.15, 4.05], ["+x", 11, LOFT + 1.15, 3.85]], 2, LOFT);
gate("stairs", 12.5, 32.75, 0, 3, [["-x", 14, FLOOR + 1.15, 31.8], ["+z", 10.4, FLOOR + 1.15, 33]], 2);
glow(-2, -0.8, 23.4, COOL_LIGHT, 1.6, 5);
block([-2, -0.54, 23.4], [1.3, 0.08, 0.3], "black", false); block([-2, -0.585, 23.4], [1.2, 0.02, 0.2], "light", false);
for (const [y, shift] of [[-0.425, 0], [-0.285, 0.21]]) stripes([-2, y, 22.985], [3.1, 0.14, 0.03], shift);

// ================= SANDBOX =================
// Lights: hall lamps that hang low, and small panels in the ceiling.
for (const x of [35, 43, 51]) for (const z of [-1, 7.5, 15.5, 24]) {
  prop("hall_lamp", x, 4.7, z, 0);
  glow(x, 4.5, z, WARM_LIGHT, 33, 13, [0.8, 0.8], 0.93);
  SHAFTS.push({ x, y: 4.62, z, color: WARM_LIGHT, top: 0.62, wide: 1.75, high: 3.4 });
}
for (const x of [39, 47]) for (const z of [3, 11.5, 20]) prop("ceiling_light", x, SB.top, z, 90, { paint: "light_warm" });
for (const x of [39, 47]) glow(x, SB.top - 0.3, 11.5, WARM_LIGHT, 5, 12, [1.2, 1.2]);
// Steel under the ceiling.
for (const z of [-3.5, 1.2, 5.3, 9.6, 13.6, 17.8, 22, 26.6]) block([43, SB.top - 0.16, z], [26, 0.32, 0.16], "black", false);
for (const x of [37, 49]) block([x, SB.top - 0.42, 12], [0.2, 0.24, 36], "black", false);
// Dark steel along the lower part of the walls, with a thin orange light on its edge.
const band = (x, z, w, d) => { block([x, 0.95, z], [w, 1.9, d], "dark", false); block([x, 1.915, z], [w > d ? w : w + 0.02, 0.03, w > d ? d + 0.02 : d], "glow_orange", false); };
band(43, SB.z[0] + 0.03, 26, 0.06); band(43, SB.z[1] - 0.03, 26, 0.06); band(SB.x[0] + 0.03, 12, 0.06, 36);
band(SB.x[1] - 0.03, 6.5, 0.06, 25); band(SB.x[1] - 0.03, 26.5, 0.06, 7);
// Spawn: the computer, the way back to the main map on its left, the leaderboard on its right.
// The same desk and podium stand in the lobby of DON'T SPLASH. x: the middle of the desk, wall: the z of the south wall behind it.
function station(x, wall, { keyboard }) {
  block([x, 0.325, wall - 0.75], [4.0, 0.07, 1.4], "desk");
  block([x, 0.145, wall - 0.65], [3.8, 0.29, 1.2], "skirting");
  prop("computer", x + 0.15, 0.36, wall - 0.5, 180, { scale: 0.7 });
  prop("keyboard", ...keyboard.pos, 180, { tilt: keyboard.tilt });
  prop("desk_lamp", x - 1.35, 0.36, wall - 0.55, 155, { paint: "greypaint" });
  glow(x - 1.1, 0.9, wall - 0.8, LANTERN, 3.2, 6);
  podium(x + 4.6, wall - 1.9, 180, "violet", "#7d6bff", { name: "REGULAR", statue: "#391cff", size: 2.3, float: 0.2, id: "main" }); // R2 G1 B9
}
station(42, SB.z[1], PLACES.sandbox);
sign("leaderboard", "-z", 37.6, 1.75, 30, 2.5, 1.55);
// A dark mat with yellow edges on the floor.
function mat(x, z, w, d) {
  block([x, 0.006, z], [w, 0.012, d], "counter", false);
  for (const s of [-1, 1]) { block([x + s * (w / 2 - 0.05), 0.008, z], [0.1, 0.016, d], "yellow", false); block([x, 0.008, z + s * (d / 2 - 0.05)], [w, 0.016, 0.1], "yellow", false); }
}
mat(43, 21, 4.2, 7); mat(54.4, 21, 3.1, 4.6); mat(32.4, 23.2, 4.2, 8.6);
// Who do you want to be? Two statues, each with a button.
function statue(who, z, size, color, lean) {
  prop("pedestal", 31.8, 0, z, 90);
  STATUES.push({ who, x: 31.8, y: 0.775, z, yaw: Math.PI / 2, size, color, lean });
  solid([31.8, 0.76 + 0.45 * size, z], [0.36 * size, 0.7 * size, 0.4 * size]);
  prop("stand", 33.3, 0, z - 1.3, 90);
  BUTTONS.push({ id: `be-${who}`, x: 33.3 + 0.176, y: 0.74, z: z - 1.3, yaw: Math.PI / 2, words: who.toUpperCase(), prompt: `to become ${who === "rictus" ? "Rictus" : "a Gronk"}` });
  glow(33.4, 2.6, z, WARM_LIGHT, 3.4, 6);
}
statue("gronk", 25.3, 1.7, "#a4ff3a", 0.12);
statue("rictus", 21.4, 1.7, null, 0.3);
// The doorway to the next room: shut, like the shop.
prop("shop_front", 56.48, 0, 21, -90);
sign("wip", "-x", 56.24, 1.6, 21, 1.7, 0.72, { frame: 0.04, depth: 0.03, solid: false });
prop("barrier", 54.9, 0, 19.95, -84, { shape: [[0, 0.42, 0, 1.75, 0.84, 0.3]] }); prop("barrier", 54.95, 0, 22.05, -95, { shape: [[0, 0.42, 0, 1.75, 0.84, 0.3]] });
for (const z of [18.88, 23.12]) block([55.95, 1.7, z], [0.16, 3.4, 0.24], "black", false);
block([55.95, 3.37, 21], [0.16, 0.24, 4.48], "black", false);
// The red line. North of it is the PVP zone.
block([43, 0.007, PVP.z[1]], [26, 0.014, 0.11], "red_light", false);
[36.4, 40.9, 45.2, 49.7].forEach((x, i) => { // the crates are only the look so far; the barrels can be spawned (objects.js)
  prop("stand", x, 0, 16.75, 0);
  if (i < 2) crate(x, 1.0, 16.75, i ? 0.46 : 0.42, i * 9 - 4);
  else {
    prop("barrel", x, 1.0, 16.75, 0, { paint: i === 2 ? "bluepaint" : "redpaint", scale: 0.5 });
    BUTTONS.push({ id: i === 2 ? "spawn-blue" : "spawn-red", x, y: 0.74, z: 16.75 + 0.176, yaw: 0, words: "SPAWN", prompt: "to Spawn a Barrel" });
  }
});
prop("sandbox_letters", 43, 4.1, SB.z[0], 0);
glow(43, 4.1, SB.z[0] + 0.9, "#9dff3c", 2.2, 7);
prop("crusher", 36.4, 0, 5.2, 0);
prop("stand", 38.9, 0, 6.5, 20);
stripes([36.4, 0.006, 6.75], [4.2, 0.012, 0.26]);
prop("forklift", 33.6, 0, 9.4, 160, { shape: [[0, 0.5, 0, 1.3, 0.96, 1.7], [0, 2.0, -0.2, 1.0, 0.1, 1.0], [0, 1.1, 0.62, 0.7, 2.2, 0.25]] });
prop("forklift", 51.6, 0, -2.4, -35, { shape: [[0, 0.5, 0, 1.6, 0.96, 1.6], [0, 2.0, -0.2, 1.0, 0.1, 1.0], [-0.35, 1.1, 0.5, 0.75, 2.2, 0.5]] });
[12.9, 7.2, 4.3, 1.4, -1.5].forEach((z, i) => stockedRack(30.68, 0, z, 90, i % 4, i % 2 === 0));
[13.4, 10.5, 7.6, 4.7, 1.8, -1.1].forEach((z, i) => { stockedRack(55.32, 0, z, -90, (i + 2) % 4, i % 3 !== 1); if (i % 3 === 0) { barrel(55.32, 2.19, z - 0.5, "rust"); barrel(55.32, 2.19, z + 0.25, "bluepaint"); } });
prop("tank", 31.5, 0, -4.4, 20); prop("tank", 47.4, 0, -4.7, -10); prop("tank", 54.5, 0, -4.6, 0);
for (const [x, z, size, turn, top] of [[42.6, 11.8, 1.15, 8, 0.8], [47.8, 8.6, 1.2, -12, 0.85], [44.2, 3.4, 1.15, 20, 0.75], [39.4, -1.2, 1.2, -6, 0.8], [50.9, 12.9, 1.1, 5, 0.8], [36.2, 13.0, 1.15, -9, 0.78], [50.2, 3.3, 1.15, 14, 0]]) {
  crate(x, 0, z, size, turn);
  if (top) crate(x + 0.06, size, z - 0.05, top, turn + 17);
}
crate(48.95, 0, 7.75, 0.8, 31); crate(43.1, 0, 2.55, 0.7, -14);
for (const [x, z, paint] of [[43.6, 11.35, "bluepaint"], [46.7, 9.3, "redpaint"], [46.55, 8.6, "bluepaint"], [45.2, 3.9, "bluepaint"], [40.5, -1.0, "redpaint"], [51.9, 12.5, "bluepaint"], [37.2, 12.6, "bluepaint"], [49.3, 3.9, "rust"], [41.2, 7.0, "yellowpaint"], [41.85, 7.25, "bluepaint"]]) barrel(x, 0, z, paint, x * 50);

// ================= DON'T SPLASH =================
// Only the computer and the way back are here; the rest is in splash_map.js.
station(CORNER, LOBBY.z[1], PLACES.splash);

// ================= Collision boxes =================
function toBox({ centre: [x, y, z], size: [sx, sy, sz], pitch = 0, kind, grating }) {
  const c = Math.cos(pitch), s = Math.sin(pitch), hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const ey = Math.abs(hy * c) + Math.abs(hz * s), ez = Math.abs(hy * s) + Math.abs(hz * c);
  return {
    kind, clear: Boolean(grating) || kind === "quiet", // clear = can be looked through
    far: inSplash(x), // not part of the map Rictus walks on
    centre: { x, y, z }, half: { x: hx, y: hy, z: hz },
    min: { x: x - hx, y: y - ey, z: z - ez }, max: { x: x + hx, y: y + ey, z: z + ez },
    ...(pitch ? { cos: c, sin: s } : {})
  };
}
// Gate and window boxes move, so the same object is shared by the gate or window and the list below.
for (const g of GATES) { g.box.min = {}; g.box.max = {}; g.box.kind = "metal"; placeGate(g, 0); }
export function placeGate(g, open) {
  const b = g.box;
  b.centre.y = g.y + g.height / 2 + open * g.height;
  for (const k of ["x", "y", "z"]) { b.min[k] = b.centre[k] - b.half[k]; b.max[k] = b.centre[k] + b.half[k]; }
}
export const SHADERS = solids.filter((b) => b.shade || b.grating);  // props that cast baked shadows
export const MAP_BOXES = [...solids.map(toBox), ...GATES.map((g) => g.box), ...GLASS.map((g) => g.box), ...SPLASH_BOXES];
