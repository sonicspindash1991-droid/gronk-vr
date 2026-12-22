// The facility map. Every block is a box, in metres:
//   centre [x, y, z] / size [x, y, z] / material
// Materials: "concrete", "wall", "metal", "dark" (dark metal), "hazard",
// "light", "red", "screen", "pipe" (blue), "wood", "yellow", "black". Or use color: "#rrggbb" for a plain tiled block.
// solid: false = decoration only (hands and body pass through it).
// quiet: true = touching it vibrates but plays no step sound.
var SPAWN = { x: 0, y: 0, z: 7 };
var MIRROR_X = -2.6;
var MAIN_DROP = 1.5;
var blocks = [
  // Separate floors: the lobby stays at y=0; the main room is 1.5 m lower.
  { centre: [0, -0.5, 5.5], size: [24, 1, 17], material: "concrete", id: "lobby-floor" },

  // ---- Spawn hall: x -8..8, z -2..12, 5 m tall ----
  { centre: [0, 2.5, 12.5], size: [18, 5, 1], material: "wall" },
  { centre: [-8.5, 2.5, 5], size: [1, 5, 14], material: "wall" },
  { centre: [8.5, 2.5, 5], size: [1, 5, 14], material: "wall" },
  { centre: [-3.5, 2.5, -2.5], size: [11, 5, 1], material: "wall", id: "future-glass-wall" }, // plain solid wall; replace later
  { centre: [7, 2.5, -2.5], size: [4, 5, 1], material: "wall" },
  { centre: [3.5, 3.8, -2.5], size: [3, 2.4, 1], material: "wall" }, // above the door
  { centre: [0, 5.5, 5], size: [18, 1, 16], material: "wall" }, // ceiling
  { centre: [3.5, 2.75, -1.97], size: [3, 0.3, 0.06], material: "hazard", solid: false },
  { centre: [5.4, 1.3, -1.98], size: [0.15, 0.25, 0.04], material: "red", solid: false },
  { centre: [-3, 4.97, 5], size: [1.2, 0.06, 1.2], material: "light", solid: false },
  { centre: [3, 4.97, 5], size: [1.2, 0.06, 1.2], material: "light", solid: false },
  // skirting
  { centre: [0, 0.06, 11.98], size: [16, 0.12, 0.04], material: "dark", solid: false },
  { centre: [-7.98, 0.06, 5], size: [0.04, 0.12, 14], material: "dark", solid: false },
  { centre: [7.98, 0.06, 5], size: [0.04, 0.12, 14], material: "dark", solid: false },
  { centre: [-3, 0.06, -1.98], size: [10, 0.12, 0.04], material: "dark", solid: false },
  { centre: [6.5, 0.06, -1.98], size: [3, 0.12, 0.04], material: "dark", solid: false },
  // pipe and red strip light on the left wall
  { centre: [-7.6, 3.8, 5], size: [0.5, 0.5, 14], material: "pipe" },
  { centre: [0, 3.6, 11.6], size: [16, 0.4, 0.4], material: "pipe" },
  { centre: [-7.97, 4.6, 5], size: [0.06, 0.2, 14], material: "red", solid: false },
  // terminal, crates and starter boxes
  { centre: [-1.5, 0.5, -1.6], size: [0.9, 1, 0.7], material: "dark" },
  { centre: [-1.65, 0.7, -1.24], size: [0.35, 0.3, 0.02], material: "screen", solid: false },
  { centre: [-3.2, 0.35, -1.5], size: [0.9, 0.7, 0.9], material: "metal" },
  { centre: [2.5, 0.2, 4], size: [1.4, 0.4, 1.4], material: "metal" },
  { centre: [4.2, 0.45, 3], size: [1.2, 0.9, 1.2], material: "metal" },
  // catwalk along the back wall, with a gap to jump above the door
  { centre: [6.5, 2.4, -0.1], size: [3, 0.2, 3.8], material: "metal" },
  { centre: [-3, 2.4, -1.25], size: [10, 0.2, 1.5], material: "metal" },

  // ---- Corridor: x 2..5, z -9..-3 ----
  { centre: [1.5, 1.3, -6], size: [1, 2.6, 6], material: "wall" },
  { centre: [5.5, 1.3, -6], size: [1, 2.6, 6], material: "wall" },
  { centre: [3.5, 3.1, -6], size: [5, 1, 6], material: "wall" },
  { centre: [3.5, 2.57, -6], size: [0.8, 0.06, 0.3], material: "light", solid: false },

  // ---- Storage hall: x -10..10, z -32..-10, 5 m tall ----
  { centre: [-4.5, 2.5, -9.5], size: [13, 5, 1], material: "wall" },
  { centre: [8, 2.5, -9.5], size: [6, 5, 1], material: "wall" },
  { centre: [3.5, 3.8, -9.5], size: [3, 2.4, 1], material: "wall" }, // above the door
  { centre: [0, 2.5, -32.5], size: [22, 5, 1], material: "wall" },
  { centre: [-10.5, 2.5, -21], size: [1, 5, 22], material: "wall" },
  { centre: [10.5, 2.5, -21], size: [1, 5, 22], material: "wall" },
  { centre: [0, 5.5, -21], size: [22, 1, 24], material: "wall" }, // ceiling
  { centre: [3.5, 2.75, -10.03], size: [3, 0.3, 0.06], material: "hazard", solid: false },
  { centre: [5.4, 1.3, -10.02], size: [0.15, 0.25, 0.04], material: "red", solid: false },
  // skirting
  { centre: [0, 0.06, -31.98], size: [20, 0.12, 0.04], material: "dark", solid: false },
  { centre: [-9.98, 0.06, -21], size: [0.04, 0.12, 22], material: "dark", solid: false },
  { centre: [9.98, 0.06, -21], size: [0.04, 0.12, 22], material: "dark", solid: false },
  // big blue pipes: one along the far wall, two under the ceiling to swing along
  { centre: [0, 3.6, -31.7], size: [20, 0.5, 0.5], material: "pipe" },
  { centre: [-5, 3.4, -21], size: [0.4, 0.4, 22], material: "pipe" },
  { centre: [0, 3.4, -17], size: [20, 0.4, 0.4], material: "pipe" },
  // two pillars
  { centre: [-4, 2.5, -24], size: [1, 5, 1], material: "wall" },
  { centre: [4, 2.5, -24], size: [1, 5, 1], material: "wall" },
  // low catwalk along the right wall
  { centre: [9, 2.2, -22], size: [2, 0.2, 14], material: "metal" }
];
// Steps up to the catwalk in the spawn hall
for (let i = 0; i < 5; i++) {
  const height = 0.5 * (i + 1);
  blocks.push({ centre: [6.5, height / 2, 9 - i * 1.6], size: [3, height, 1.6], material: "concrete" });
}
// ---- Warehouse props. Each helper places one thing; move or copy the calls below. ----
var put = (centre, size, material, solid) => blocks.push({ centre, size, material, ...(solid === false ? { solid: false } : {}) });
// Storage shelf against a wall, 3 m wide along x, with crates on it
function shelf(x, z) {
  for (const dx of [-1.45, 1.45]) for (const dz of [-0.35, 0.35]) put([x + dx, 1.1, z + dz], [0.08, 2.2, 0.08], "dark");
  for (const y of [0.5, 1.3, 2.1]) put([x, y, z], [3, 0.06, 0.8], "metal");
  put([x - 0.8, 0.83, z], [0.7, 0.6, 0.6], "wood");
  put([x + 0.6, 0.78, z], [0.9, 0.5, 0.6], "wood");
  put([x + 0.2, 1.58, z], [0.6, 0.5, 0.6], "wood");
  put([x - 0.9, 2.43, z], [0.8, 0.6, 0.6], "wood");
}
// A wooden crate standing on the floor or on another crate: x, z, size, height of its bottom
function crate(x, z, size = 0.8, bottom = 0) {
  put([x, bottom + size / 2, z], [size, size, size], "wood");
}
shelf(1.6, 11.5);
shelf(-3, 11.5);
// crates by the door, in the corners and next to the stairs
crate(0.6, -1.3); crate(0.7, -1.35, 0.6, 0.8);
crate(7.2, 11.2, 0.7);
crate(-6.5, 1.2, 1); crate(-5.4, 1.4, 0.8); crate(-6.3, 1.3, 0.7, 1);
crate(-6.8, 10.6, 0.9); crate(-6.7, 10.7, 0.6, 0.9);
// wall screens and dark frames around the ceiling lights
put([-5, 1.6, -1.97], [1.2, 0.7, 0.04], "black", false);
put([-7.97, 1.7, 9], [0.04, 0.7, 1.2], "black", false);
for (const x of [-3, 3]) put([x, 4.985, 5], [1.5, 0.05, 1.5], "dark", false);
// storage hall: shelves on the far and left walls, ceiling lights, and crate stacks to climb
for (const x of [-7.5, -3.5, 0.5, 4.5]) shelf(x, -31.4);
shelf(-7, -10.6);
for (const [x, z] of [[-5, -15], [5, -15], [-5, -27], [5, -27]]) {
  put([x, 4.97, z], [1.2, 0.06, 1.2], "light", false);
  put([x, 4.985, z], [1.5, 0.05, 1.5], "dark", false);
}
// crate stairs up to the catwalk
crate(7.2, -14, 1); crate(7.3, -15.1, 0.8); crate(7.2, -14.9, 0.8, 0.8); crate(8.4, -14.2, 1, 1); crate(8.4, -14.2, 0.6, 2) ;
// loose stacks around the room
crate(-8.8, -20, 1); crate(-8.8, -21.1, 1); crate(-8.8, -20.5, 0.9, 1); crate(-7.7, -20.4, 0.7);
crate(0, -22, 1.2); crate(1.2, -22.2, 0.8); crate(0.1, -22, 0.8, 1.2);
crate(-1.5, -27.5, 1); crate(-1.4, -27.5, 0.7, 1); crate(3, -13, 0.9);

// Move the whole main room, including shelves, lights and crates, down together.
for (const block of blocks) {
  if (block.centre[2] <= -9) block.centre[1] -= MAIN_DROP;
}
blocks.push({ centre: [0, -MAIN_DROP - 0.5, -21], size: [24, 1, 24], material: "concrete", id: "main-floor" });
// Six simple broad steps through the existing doorway. No glass/drop entrance.
for (let i = 0; i < 6; i++) {
  const top = -(i + 1) * MAIN_DROP / 6;
  const bottom = -MAIN_DROP - 1;
  blocks.push({ centre: [3.5, (top + bottom) / 2, -3.5 - i], size: [3, top - bottom, 1], material: "concrete", id: `entry-step-${i}` });
}
// Extend corridor side walls down to the new floor, keeping their tops unchanged.
for (const block of blocks) {
  if (block.centre[2] === -6 && block.size[0] === 1) {
    block.centre[1] -= MAIN_DROP / 2;
    block.size[1] += MAIN_DROP;
  }
}
// Solid backing stops players walking through the mirror panel.
blocks.push({ centre: [MIRROR_X - 0.06, 1.2, SPAWN.z], size: [0.12, 2.4, 3.4], material: "dark", id: "mirror-backing" });

var MAP_BLOCKS = blocks;
var QUIET_BOXES = blocks.filter((b) => b.quiet === true && b.solid !== false).map(toBox);
function toBox(b) {
  return {
    min: { x: b.centre[0] - b.size[0] / 2, y: b.centre[1] - b.size[1] / 2, z: b.centre[2] - b.size[2] / 2 },
    max: { x: b.centre[0] + b.size[0] / 2, y: b.centre[1] + b.size[1] / 2, z: b.centre[2] + b.size[2] / 2 }
  };
}
var MAP_BOXES = blocks.filter((b) => b.solid !== false).map(toBox);

export { SPAWN, MIRROR_X, MAIN_DROP, MAP_BLOCKS, MAP_BOXES, QUIET_BOXES };
