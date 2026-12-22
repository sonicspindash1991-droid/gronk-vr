// The facility map. Every block is a box, in metres:
//   centre [x, y, z] / size [x, y, z] / material
// Materials: "concrete", "wall", "metal", "dark" (dark metal), "hazard",
// "light", "red", "screen", "pipe" (blue metal), "wood", "yellow" (yellow
// metal), "black". Or use color: "#rrggbb" for a plain tiled block.
// solid: false = decoration only (hands and body pass through it).
// quiet: true = touching it vibrates but plays no step sound.
// pitch: rotation around the X axis in radians (sloped ramps and rails).
// model: "crate" draws crate.obj (wood_texture.png) instead of a plain box.
var SPAWN = { x: 0, y: 0, z: 7 };
var MIRROR_Z = 11.97;            // mirror glass sits 3 cm proud of the back wall (z = 12)
var MIRROR_WIDTH = 3.4;
var MIRROR_HEIGHT = 2.4;
var MAIN_DROP = 1.5;             // the warehouse floor sits this far below the lobby
var HALL = -MAIN_DROP;
var blocks = [];

// Optional extra fields (pitch, yaw, model, id, quiet).
var put = (centre, size, material, solid, extra) => {
  blocks.push({ centre, size, material, ...(solid === false ? { solid: false } : {}), ...(extra ?? {}) });
};

// ================= Spawn hall / loading lobby (floor y = 0, 5 m tall) =================
// Interior: x -8..8, z -2..12. Door to the corridor: x 2..5 in the wall at z = -2.
put([0, -0.5, 5], [22, 1, 16], "concrete", true, { id: "lobby-floor" });
put([0, 2.5, 12.5], [18, 5, 1], "wall");                 // back wall (mirror wall)
put([-8.5, 2.5, 5], [1, 5, 16], "wall");                 // left wall
put([8.5, 2.5, 5], [1, 5, 16], "wall");                  // right wall
put([-3.5, 2.5, -2.5], [11, 5, 1], "wall");              // door wall, left of the opening
put([7, 2.5, -2.5], [4, 5, 1], "wall");                  // door wall, right of the opening
put([3.5, 3.8, -2.5], [3, 2.4, 1], "wall");              // above the door
put([0, 5.5, 5], [18, 1, 16], "wall", true, { id: "lobby-ceiling" });
// Wall skirting (split around the mirror on the back wall).
put([-4.9, 0.06, 11.98], [6.2, 0.12, 0.04], "dark", false);
put([4.9, 0.06, 11.98], [6.2, 0.12, 0.04], "dark", false);
put([-7.98, 0.06, 5], [0.04, 0.12, 16], "dark", false);
put([7.98, 0.06, 5], [0.04, 0.12, 16], "dark", false);
put([-3, 0.06, -1.98], [10, 0.12, 0.04], "dark", false);
put([6.5, 0.06, -1.98], [3, 0.12, 0.04], "dark", false);
// High pipework and strip light along the left wall, plus the pipe over the mirror.
put([-7.6, 3.8, 5], [0.5, 0.5, 16], "pipe");
put([-7.97, 4.6, 5], [0.06, 0.2, 16], "red", false);
put([0, 3.6, 11.6], [16, 0.4, 0.4], "pipe");
// Markings around the lobby door and the mirror.
put([3.5, 2.75, -1.97], [3, 0.3, 0.06], "hazard", false);
put([5.4, 1.3, -1.98], [0.15, 0.25, 0.04], "red", false);
put([3.5, 0.008, -2.7], [3, 0.016, 0.3], "hazard", false);
put([0, 0.006, 9.55], [3, 0.012, 0.08], "yellow", false);

// ================= Corridor (x 2..5, z -9..-3) + smooth entry ramp =================
put([1.5, 0.05, -6], [1, 5.1, 6], "wall");               // left wall, down to the warehouse
put([5.5, 0.05, -6], [1, 5.1, 6], "wall");               // right wall
put([3.5, 3.1, -6], [5, 1, 6], "wall");                  // corridor ceiling (bottom y = 2.6)
put([3.5, 2.56, -6], [0.8, 0.06, 0.3], "light", false);  // corridor light

// ================= Main warehouse / plant hall (floor y = -1.5, 5 m tall) =================
// Interior: x -10..10, z -32..-10. Door from the corridor: x 2..5 in the wall at z = -10.
put([0, -2, -21], [24, 1, 24], "concrete", true, { id: "main-floor" });
put([-4.5, 1, -9.5], [13, 5, 1], "wall");                // front wall, left of the door
put([8, 1, -9.5], [6, 5, 1], "wall");                    // front wall, right of the door
put([3.5, 2.3, -9.5], [3, 2.4, 1], "wall");              // above the door
put([0, 1, -32.5], [22, 5, 1], "wall");                  // back wall
put([-10.5, 1, -21], [1, 5, 24], "wall");                // left wall
put([10.5, 1, -21], [1, 5, 24], "wall");                 // right wall
put([0, 4, -21], [22, 1, 24], "wall", true, { id: "hall-ceiling" });
// Skirting.
put([0, -1.44, -31.98], [20, 0.12, 0.04], "dark", false);
put([-9.98, -1.44, -21], [0.04, 0.12, 22], "dark", false);
put([9.98, -1.44, -21], [0.04, 0.12, 22], "dark", false);
put([-4, -1.44, -10.02], [12, 0.12, 0.04], "dark", false);
put([7.5, -1.44, -10.02], [5, 0.12, 0.04], "dark", false);
// Door header and markings on the warehouse side.
put([3.5, 1.25, -10.03], [3, 0.3, 0.06], "hazard", false);
put([5.4, 0.2, -10.02], [0.15, 0.25, 0.04], "red", false);
put([3.5, HALL + 0.008, -9.42], [3, 0.016, 0.3], "hazard", false);
// Overhead pipework.
put([0, 3.05, -31.7], [20, 0.4, 0.4], "pipe");
put([0, 3.12, -17.2], [20, 0.3, 0.3], "pipe");
put([0, 3.12, -24.3], [20, 0.3, 0.3], "pipe");
put([-9.72, 3.0, -21], [0.36, 0.36, 22], "pipe");

// ================= Ramps (sloped slabs; no stairs) =================
// Adds a smooth ramp between a high edge and a low edge, both running along z.
// The top surface is a straight line from (zHigh, yHigh) to (zLow, yLow).
var addRamp = (opts) => {
  const dz = opts.zLow - opts.zHigh, dy = opts.yLow - opts.yHigh;
  const length = Math.hypot(dz, dy);
  let pitch = Math.atan2(dy, -dz);
  if (Math.cos(pitch) < 0) pitch += Math.PI;
  const ny = Math.cos(pitch), nz = Math.sin(pitch);   // upward normal of the deck
  const top = { x: opts.x, y: (opts.yHigh + opts.yLow) / 2, z: (opts.zHigh + opts.zLow) / 2 };
  put([opts.x, top.y - ny * opts.thickness / 2, top.z - nz * opts.thickness / 2],
    [opts.width, opts.thickness, length], opts.material, true, { pitch, id: opts.id });
  // Hazard stripes laid on the deck at both ends.
  if (opts.bands !== false) {
    const bandLength = 0.34;
    for (const fromHigh of [true, false]) {
      const along = fromHigh ? bandLength / 2 : length - bandLength / 2;
      put([opts.x, opts.yHigh + dy * along / length + ny * 0.009, opts.zHigh + dz * along / length + nz * 0.009],
        [opts.width, 0.014, bandLength], "hazard", false, { pitch });
    }
  }
  return { pitch, length, top, ny, nz };
};
// Lobby (y = 0) down to the warehouse (y = -1.5) through the corridor.
addRamp({ x: 3.5, width: 3, zHigh: -3, yHigh: 0, zLow: -9, yLow: HALL, thickness: 0.32, material: "concrete", id: "entry-ramp" });
// Loading-bay ramp along the right wall: lobby floor (y = 0) up to the steel mezzanine (y = 2.5).
var bayRamp = addRamp({ x: 7, width: 1.6, zHigh: 2.2, yHigh: 2.5, zLow: 9, yLow: 0, thickness: 0.18, material: "metal", id: "bay-ramp" });

// ================= Lobby mezzanine / loading catwalk along the door wall =================
put([-3, 2.4, -1.25], [10, 0.2, 1.5], "metal");          // left catwalk: x -8..2, z -2..-0.5
put([6.5, 2.4, 0.1], [3, 0.2, 4.2], "metal");            // right platform: x 5..8, z -2..2.2
// Railings (decorative steel tube rails on the open edges).
const rail = (centre, size, extra) => put(centre, size, "dark", false, extra);
// Left catwalk, room-facing edge.
rail([-3, 3.45, -0.53], [10, 0.06, 0.06]);
rail([-3, 2.95, -0.53], [10, 0.06, 0.06]);
for (const x of [-7.95, -5, -2, 1.95]) rail([x, 3.0, -0.53], [0.06, 1.0, 0.06]);
// Right platform, open side facing the lobby and the gap above the door.
rail([4.97, 3.45, 0.1], [0.06, 0.06, 4.2]);
rail([4.97, 2.95, 0.1], [0.06, 0.06, 4.2]);
for (const z of [-1.95, -0.1, 1.9]) rail([4.97, 3.0, z], [0.06, 1.0, 0.06]);
rail([5.6, 3.45, 2.23], [1.2, 0.06, 0.06]);
rail([5.6, 2.95, 2.23], [1.2, 0.06, 0.06]);
for (const x of [5.05, 6.16]) rail([x, 3.0, 2.23], [0.06, 1.0, 0.06]);
rail([7.9, 3.45, 2.23], [0.2, 0.06, 0.06]);
rail([7.9, 2.95, 2.23], [0.2, 0.06, 0.06]);
rail([7.95, 3.0, 2.23], [0.06, 1.0, 0.06]);
// Ramp handrail on its outer (left) edge: vertical posts and two rails that follow the slope.
for (const t of [0.04, 0.28, 0.52, 0.76, 0.985]) {
  rail([6.2, 2.5 * t + 0.5, 9 - 6.8 * t], [0.055, 1.0, 0.055]);
}
rail([6.2, bayRamp.top.y + bayRamp.ny * 1.02, bayRamp.top.z + bayRamp.nz * 1.02], [0.06, 0.06, bayRamp.length], { pitch: bayRamp.pitch });
rail([6.2, bayRamp.top.y + bayRamp.ny * 0.55, bayRamp.top.z + bayRamp.nz * 0.55], [0.06, 0.06, bayRamp.length], { pitch: bayRamp.pitch });

// ================= Ceiling light panels =================
var ceilingPanel = (x, z, bottom) => {
  put([x, bottom - 0.015, z], [1.5, 0.05, 1.5], "dark", false);
  put([x, bottom - 0.03, z], [1.2, 0.06, 1.2], "light", false);
};
for (const [x, z] of [[-3, 5], [3, 5], [0, 10]]) ceilingPanel(x, z, 5);
for (const z of [-14, -21, -28]) for (const x of [-4.5, 4.5]) ceilingPanel(x, z, 3.5);

// ================= Lobby props =================
// Workstation terminal beside the door (under the left catwalk).
put([-1.5, 0.5, -1.6], [0.9, 1, 0.7], "dark");
put([-1.65, 0.7, -1.24], [0.35, 0.3, 0.02], "screen", false);

// ================= Warehouse props: racks, crates, conveyor, machine =================
// A wooden crate standing on the floor or on another crate.
// x, z, size, level = height of its bottom above the floor, yaw (radians), floor height.
function crate(x, z, size = 0.8, level = 0, yaw = 0, base = 0) {
  blocks.push({ centre: [x, base + level + size / 2, z], size: [size, size, size], material: "wood", model: "crate", yaw });
}
function hallCrate(x, z, size = 0.8, level = 0, yaw = 0) {
  crate(x, z, size, level, yaw, HALL);
}
// Storage shelf, 3 m wide along x, with crates on its three decks.
function shelf(x, z, base = 0) {
  for (const dx of [-1.45, 1.45]) for (const dz of [-0.35, 0.35]) put([x + dx, base + 1.1, z + dz], [0.08, 2.2, 0.08], "dark");
  for (const y of [0.5, 1.3, 2.1]) put([x, base + y, z], [3, 0.06, 0.8], "metal");
  crate(x - 0.82, z, 0.68, 0.53, 5, base);
  crate(x + 0.58, z, 0.84, 0.53, -4, base);
  crate(x + 0.15, z, 0.6, 1.33, 7, base);
  crate(x - 0.88, z, 0.72, 2.13, -6, base);
}
// Lobby: two racks on the back wall beside the mirror.
shelf(-5.4, 11.5);
shelf(5.4, 11.5);
// Lobby: pallet staging on the left wall, clear of the mirror and spawn.
crate(-6.6, 5.4, 1.0);
crate(-6.6, 5.4, 0.72, 1.0, 12);
crate(-5.4, 5.2, 0.8, 0, 90);
crate(-6.7, 4.05, 0.9);
crate(-5.5, 4.0, 0.7);
// Storage under the left catwalk and the right platform.
crate(-7.1, -1.4, 0.85);
crate(-6.1, -1.4, 0.8);
crate(-7.1, -1.4, 0.6, 0.85, 8);
crate(7.0, 1.55, 0.85);
crate(7.05, 0.55, 0.8);
crate(6.95, -0.55, 0.85);
crate(5.65, -1.45, 0.7);
crate(7.45, 10.5, 0.7);

// Warehouse: three straight racking rows on the left side, three bays each.
for (const z of [-20.5, -26, -31.3]) for (const x of [-7.6, -4.4, -1.2]) shelf(x, z, HALL);
// Staging stack along the warehouse front wall, left of the door.
hallCrate(-8.3, -12.2, 1.0);
hallCrate(-8.3, -12.2, 0.72, 1.0, 11);
hallCrate(-7.1, -12.2, 0.9, 0, 90);
hallCrate(-5.9, -12.2, 1.0);
hallCrate(-5.9, -12.2, 0.7, 1.0, -9);

// Conveyor line along the right wall (x 7.5..8.9, z -13.4..-26.6, belt top y = HALL + 0.9).
var beltTop = HALL + 0.9;
put([8.2, beltTop - 0.06, -20], [1.4, 0.12, 13.2], "dark", true, { id: "conveyor-belt" });
put([7.46, beltTop + 0.02, -20], [0.08, 0.16, 13.2], "yellow");
put([8.94, beltTop + 0.02, -20], [0.08, 0.16, 13.2], "yellow");
for (const z of [-14.2, -16.5, -18.8, -21.1, -23.4, -25.8]) for (const dx of [-0.62, 0.62]) {
  put([8.2 + dx, HALL + 0.39, z], [0.1, 0.78, 0.1], "dark");
}
for (const [z, yaw] of [[-15.0, 4], [-18.3, -3], [-21.6, 5], [-24.8, -4]]) hallCrate(8.2, z, 0.64, 0.9, yaw);
// Packing machine at the end of the conveyor, back-right corner.
put([8.0, HALL + 1.4, -28.6], [2.4, 2.8, 2.6], "metal", true, { id: "plant-machine" });
put([8.2, -0.25, -27.28], [1.5, 0.9, 0.06], "black", false);            // belt opening
put([7.08, 0.45, -27.285], [0.5, 0.45, 0.03], "black", false);          // control panel frame
put([7.08, 0.45, -27.26], [0.35, 0.3, 0.02], "screen", false);          // control screen
put([8.0, HALL + 0.12, -27.285], [2.4, 0.2, 0.03], "hazard", false);    // hazard strip at the base
put([7.3, 1.55, -28.8], [0.5, 0.5, 0.8], "dark");                       // control box on top
put([7.95, 1.9, -28.9], [0.16, 0.2, 0.16], "red", false);               // beacon
put([8.9, 2.35, -29.2], [0.4, 2.3, 0.4], "pipe");                       // exhaust stack

// Steel support columns, clear of the central aisle.
for (const [x, z] of [[0.8, -16.5], [0.8, -23.5], [6.2, -16.5], [6.2, -23.5]]) {
  put([x, HALL + 2.5, z], [0.5, 5, 0.5], "yellow", true, { id: "column" });
  put([x, HALL + 0.18, z], [0.56, 0.36, 0.56], "hazard", false);
}
// Yellow lane lines either side of the central aisle.
for (const x of [1.15, 5.85]) put([x, HALL + 0.006, -21.0], [0.07, 0.012, 20.5], "yellow", false);

// ================= Collision boxes and step-sound surfaces =================
// pitch (radians around X) makes a box a sloped slab; yaw only turns crate visuals.
function toBox(b) {
  const [cx, cy, cz] = b.centre, [sx, sy, sz] = b.size;
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const p = b.pitch ?? 0, c = Math.cos(p), s = Math.sin(p);
  const ey = Math.abs(hy * c) + Math.abs(hz * s);
  const ez = Math.abs(hy * s) + Math.abs(hz * c);
  return {
    centre: { x: cx, y: cy, z: cz },
    half: { x: hx, y: hy, z: hz },
    min: { x: cx - hx, y: cy - ey, z: cz - ez },
    max: { x: cx + hx, y: cy + ey, z: cz + ez },
    ...(p ? { cos: c, sin: s } : {})
  };
}
var MAP_BLOCKS = blocks;
var MAP_BOXES = blocks.filter((b) => b.solid !== false).map(toBox);
var QUIET_BOXES = blocks.filter((b) => b.quiet === true && b.solid !== false).map(toBox);
// Anything made of metal (including dark steel, painted steel and pipes) plays the metal step sound.
var METAL_MATERIALS = ["metal", "dark", "pipe", "yellow"];
var METAL_BOXES = blocks.filter((b) => b.solid !== false && b.quiet !== true && METAL_MATERIALS.includes(b.material)).map(toBox);

export { SPAWN, MIRROR_Z, MIRROR_WIDTH, MIRROR_HEIGHT, MAIN_DROP, MAP_BLOCKS, MAP_BOXES, QUIET_BOXES, METAL_BOXES };
