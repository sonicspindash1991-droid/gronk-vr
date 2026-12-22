// The facility map. Every block is a box, in metres:
//   centre [x, y, z] / size [x, y, z] / material
// Materials: "concrete", "wall", "metal", "dark" (dark metal), "hazard",
// "light", "red", "screen". Or use color: "#rrggbb" for a plain tiled block.
// solid: false = decoration only (hands and body pass through it).
var SPAWN = { x: 0, y: 0, z: 7 };
var MIRROR_X = -2.6;
var blocks = [
  // One floor slab under every room
  { centre: [0, -0.5, -10], size: [24, 1, 48], material: "concrete" },

  // ---- Spawn hall: x -8..8, z -2..12, 5 m tall ----
  { centre: [0, 2.5, 12.5], size: [18, 5, 1], material: "wall" },
  { centre: [-8.5, 2.5, 5], size: [1, 5, 14], material: "wall" },
  { centre: [8.5, 2.5, 5], size: [1, 5, 14], material: "wall" },
  { centre: [-3.5, 2.5, -2.5], size: [11, 5, 1], material: "wall" },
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
  { centre: [-7.6, 3.8, 5], size: [0.5, 0.5, 14], material: "dark" },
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

  // ---- Climbing hall: x -10..10, z -32..-10, 12 m tall ----
  { centre: [-4.5, 6, -9.5], size: [13, 12, 1], material: "wall" },
  { centre: [8, 6, -9.5], size: [6, 12, 1], material: "wall" },
  { centre: [3.5, 7.3, -9.5], size: [3, 9.4, 1], material: "wall" },
  { centre: [0, 6, -32.5], size: [22, 12, 1], material: "wall" },
  { centre: [-10.5, 6, -21], size: [1, 12, 22], material: "wall" },
  { centre: [10.5, 6, -21], size: [1, 12, 22], material: "wall" },
  { centre: [0, 12.5, -21], size: [22, 1, 24], material: "wall" },
  { centre: [3.5, 2.75, -10.03], size: [3, 0.3, 0.06], material: "hazard", solid: false },
  { centre: [-4, 11.97, -21], size: [1.6, 0.06, 1.6], material: "light", solid: false },
  { centre: [4, 11.97, -21], size: [1.6, 0.06, 1.6], material: "light", solid: false },
  // pipes on the far wall
  { centre: [0, 3, -31.7], size: [20, 0.5, 0.5], material: "dark" },
  { centre: [0, 6.5, -31.7], size: [20, 0.5, 0.5], material: "dark" },
  // pillar with ledges
  { centre: [-5, 4, -16], size: [2.4, 8, 2.4], material: "wall" },
  { centre: [-5, 1.4, -14.5], size: [1.6, 0.25, 0.7], material: "metal" },
  { centre: [-3.5, 2.8, -16], size: [0.7, 0.25, 1.6], material: "metal" },
  { centre: [-5, 4.2, -17.5], size: [1.6, 0.25, 0.7], material: "metal" },
  { centre: [-6.5, 5.6, -16], size: [0.7, 0.25, 1.6], material: "metal" },
  // chimney: two slabs to climb between, with a platform at the top
  { centre: [5, 4, -20], size: [0.6, 8, 3], material: "wall" },
  { centre: [6.7, 4, -20], size: [0.6, 8, 3], material: "wall" },
  { centre: [8.5, 7.8, -20], size: [3, 0.4, 4], material: "metal" },
  // monkey bars
  { centre: [8, 1.5, -12.5], size: [0.3, 3, 0.3], material: "dark" },
  { centre: [8, 1.5, -17.5], size: [0.3, 3, 0.3], material: "dark" },
  { centre: [8, 3.1, -15], size: [0.3, 0.25, 5.3], material: "metal" },
  // high catwalk on the left wall
  { centre: [-9, 9, -21], size: [2, 0.2, 16], material: "metal" }
];
// Steps up to the catwalk in the spawn hall
for (let i = 0; i < 5; i++) {
  const height = 0.5 * (i + 1);
  blocks.push({ centre: [6.5, height / 2, 9 - i * 1.6], size: [3, height, 1.6], material: "concrete" });
}
// Hanging platforms in the climbing hall, each on a rod from the ceiling
for (const [x, y, z, w] of [[0, 2.6, -18, 2.2], [2.5, 3.2, -22, 1.8], [0, 3.9, -25.5, 1.8], [-3, 4.6, -28, 1.8], [-7, 5.2, -28, 2.4], [-6, 6.6, -23, 3]]) {
  blocks.push({ centre: [x, y, z], size: [w, 0.4, w], material: "metal" });
  blocks.push({ centre: [x, (y + 0.2 + 12) / 2, z], size: [0.08, 12 - y - 0.2, 0.08], material: "dark" });
}
var MAP_BLOCKS = blocks;
var MAP_BOXES = blocks.filter((b) => b.solid !== false).map((b) => ({
  min: { x: b.centre[0] - b.size[0] / 2, y: b.centre[1] - b.size[1] / 2, z: b.centre[2] - b.size[2] / 2 },
  max: { x: b.centre[0] + b.size[0] / 2, y: b.centre[1] + b.size[1] / 2, z: b.centre[2] + b.size[2] / 2 }
}));

export { SPAWN, MIRROR_X, MAP_BLOCKS, MAP_BOXES };
