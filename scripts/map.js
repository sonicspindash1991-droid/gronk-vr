// The facility map. Every block is a box, in metres:
//   centre [x, y, z] / size [x, y, z] / material
// Materials: "concrete", "wall", "metal", "dark" (dark metal), "hazard",
// "light", "red", "screen", "pipe" (blue metal), "wood", "yellow" (yellow
// metal), "black", "desk" (brushed laminate), "glass" (lit observation pane).
// Or use color: "#rrggbb" for a plain tiled block.
// solid: false = decoration only (hands and body pass through it).
// quiet: true = touching it vibrates but plays no step sound.
// pitch: rotation around the X axis in radians (sloped ramps and rails).
// hidden: true = collision / step-sound surface only (not drawn as a box).
// model: "crate" draws crate.obj (wood_texture.png) instead of a plain box.
var SPAWN = { x: 0, y: 0, z: 7 };
var MIRROR_Z = 11.97;            // mirror glass sits 3 cm proud of the back wall (z = 12)
var MIRROR_WIDTH = 3.4;
var MIRROR_HEIGHT = 2.4;
var MAIN_DROP = 1.5;             // the warehouse floor sits this far below the lobby
var HALL = -MAIN_DROP;
var blocks = [];

// Optional extra fields (pitch, yaw, model, id, quiet, hidden).
var put = (centre, size, material, solid, extra) => {
  blocks.push({ centre, size, material, ...(solid === false ? { solid: false } : {}), ...(extra ?? {}) });
};

// ================= Spawn bay (floor y = 0, 5 m tall) =================
// Interior: x -8..8, z -2..12, plus a recessed control-bay alcove in the left
// wall (x -10.2..-8, z 0.8..4.4) so the room is not a plain box.
// Door to the corridor: x 2..5 in the wall at z = -2.
put([0, -0.5, 5], [22, 1, 16], "concrete", true, { id: "lobby-floor" });
put([0, 2.5, 12.5], [18, 5, 1], "wall");                 // back wall (mirror + logo wall)
put([-8.5, 2.5, -1.1], [1, 5, 1.8], "wall");             // left wall, south of the alcove
put([-8.5, 2.5, 8.7], [1, 5, 6.6], "wall");              // left wall, north of the alcove
put([8.5, 2.5, 5], [1, 5, 16], "wall");                  // right wall
put([-3.5, 2.5, -2.5], [11, 5, 1], "wall");              // door wall, left of the opening
put([7, 2.5, -2.5], [4, 5, 1], "wall");                  // door wall, right of the opening
put([3.5, 3.8, -2.5], [3, 2.4, 1], "wall");              // above the door
put([0, 5.5, 5], [18, 1, 16], "wall", true, { id: "lobby-ceiling" });
// Control-bay alcove: cheek walls, outer wall and its own ceiling strip.
put([-9.6, 2.5, 0.3], [3.2, 5, 1], "wall");
put([-9.6, 2.5, 4.9], [3.2, 5, 1], "wall");
put([-10.7, 2.5, 2.6], [1, 5, 5.6], "wall");
put([-10.1, 5.5, 2.6], [2.2, 1, 5.6], "wall");
// Skirting along the walls.
put([-4.4, 0.06, 11.98], [7.2, 0.12, 0.04], "dark", false);
put([4.4, 0.06, 11.98], [7.2, 0.12, 0.04], "dark", false);
put([-7.98, 0.06, -1.1], [0.04, 0.12, 1.8], "dark", false);
put([-7.98, 0.06, 8.7], [0.04, 0.12, 6.6], "dark", false);
put([7.98, 0.06, 5], [0.04, 0.12, 16], "dark", false);
put([-3, 0.06, -1.98], [10, 0.12, 0.04], "dark", false);
put([6.5, 0.06, -1.98], [3, 0.12, 0.04], "dark", false);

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

// ================= Spawn bay: workstation desk, staircase, platform, alcove =================
// The old lobby shelves, crates, bay ramp, catwalk and pipework are gone; the
// new spawn bay is built below. The warehouse racks, conveyor and machine
// further down are unchanged.

// ---- Empty workstation desk directly in front of the spawn point ----
var DESK_Z = 4.85, DESK_TOP = 0.76;
put([0, DESK_TOP - 0.03, DESK_Z], [2.0, 0.06, 0.9], "desk", true, { id: "workstation-desk" });
put([0, DESK_TOP - 0.062, DESK_Z + 0.43], [2.02, 0.025, 0.05], "dark", false);   // front edge strip
for (const sx of [-0.94, 0.94]) for (const sz of [-0.38, 0.38])                  // steel legs
  put([sx, (DESK_TOP - 0.06) / 2, DESK_Z + sz], [0.07, DESK_TOP - 0.06, 0.07], "dark", true);
put([0, DESK_TOP - 0.13, DESK_Z - 0.38], [1.88, 0.05, 0.05], "dark", false);     // aprons
put([0, DESK_TOP - 0.13, DESK_Z + 0.38], [1.88, 0.05, 0.05], "dark", false);
put([0, 0.47, DESK_Z - 0.4], [1.82, 0.4, 0.025], "metal", true, { id: "desk-modesty" });
put([0.64, 0.32, DESK_Z], [0.44, 0.58, 0.66], "dark", true, { id: "desk-drawers" }); // drawer pedestal
for (const y of [0.43, 0.27, 0.11]) {
  put([0.64, y, DESK_Z + 0.335], [0.38, 0.13, 0.02], "desk", false);             // drawer fronts
  put([0.64, y + 0.025, DESK_Z + 0.352], [0.2, 0.022, 0.02], "metal", false);    // handles
}
put([-0.25, 0.56, DESK_Z - 0.33], [1.05, 0.06, 0.08], "dark", false);            // cable tray under the top
// Hidden body-height collider flush with the desk footprint: stops the head
// from sliding under the top so the desk blocks walking like solid furniture.
put([0, 0.62, DESK_Z], [2.0, 0.24, 0.9], "desk", true, { hidden: true, id: "desk-collider" });

// ---- Industrial steel staircase (x 6.6..7.8) climbing toward +z to a deck ----
var ST_X0 = 6.6, ST_X1 = 7.8, ST_XC = 7.2, ST_W = ST_X1 - ST_X0;
var ST_Z0 = 3.44, ST_N = 14, ST_RISE = 0.2, ST_RUN = 0.34;
var ST_Y1 = ST_N * ST_RISE;                         // deck height, 2.8 m
var ST_Z1 = ST_Z0 + ST_N * ST_RUN;                  // 8.2
var ST_ZR0 = ST_Z0 - ST_RUN / 2;                    // the walk ramp meets the floor here
var ST_RUN_TOTAL = ST_Z1 - ST_ZR0;
var ST_PITCH = -Math.atan2(ST_Y1, ST_RUN_TOTAL);    // rises toward +z
var ST_LEN = Math.hypot(ST_RUN_TOTAL, ST_Y1);
var ST_NY = Math.cos(ST_PITCH), ST_NZ = Math.sin(ST_PITCH);
var ST_MZ = (ST_ZR0 + ST_Z1) / 2;
// Point on the stair slope at z, shifted "up" (perpendicular to the slope) in metres.
var stPoint = (x, z, up) => [x, (z - ST_ZR0) / ST_RUN_TOTAL * ST_Y1 + ST_NY * up, z + ST_NZ * up];
// Hidden metal ramp = smooth collision and metal footsteps along the nosing line.
put(stPoint(ST_XC, ST_MZ, -0.11), [ST_W, 0.22, ST_LEN], "metal", true, { pitch: ST_PITCH, hidden: true, id: "stairs-ramp" });
// Individual steel treads, yellow nosing strips and dark lips.
for (let i = 0; i < ST_N; i++) {
  const top = (i + 1) * ST_RISE, z = ST_Z0 + (i + 0.5) * ST_RUN;
  put([ST_XC, top - 0.028, z], [ST_W, 0.056, ST_RUN - 0.012], "metal", false);
  put([ST_XC, top + 0.006, z - ST_RUN / 2 + 0.04], [ST_W, 0.012, 0.07], "yellow", false);
  put([ST_XC, top - 0.05, z - ST_RUN / 2 + 0.018], [ST_W, 0.045, 0.03], "dark", false);
}
// Sloped stringers, outer handrail (posts, top + mid rail) and a hidden guard.
for (const x of [ST_X0 - 0.045, ST_X1 + 0.045])
  put(stPoint(x, ST_MZ, -0.16), [0.09, 0.28, ST_LEN], "dark", false, { pitch: ST_PITCH });
for (const z of [3.52, 4.58, 5.64, 6.7, 7.76, 8.14]) {
  const base = (z - ST_ZR0) / ST_RUN_TOTAL * ST_Y1;
  put([ST_X0 - 0.02, base + 0.53, z], [0.06, 1.06, 0.06], "dark", false);
}
put(stPoint(ST_X0 - 0.02, ST_MZ, 1.03), [0.06, 0.06, ST_LEN], "dark", false, { pitch: ST_PITCH });
put(stPoint(ST_X0 - 0.02, ST_MZ, 0.56), [0.045, 0.045, ST_LEN], "dark", false, { pitch: ST_PITCH });
put(stPoint(ST_X0 - 0.02, ST_MZ, 0.55), [0.07, 1.1, ST_LEN], "dark", true, { pitch: ST_PITCH, hidden: true, id: "stair-guard" });
// Steel posts under the flight.
for (const z of [5.2, 6.8]) {
  const h = (z - ST_ZR0) / ST_RUN_TOTAL * ST_Y1 - ST_NY * 0.24;
  for (const x of [6.86, 7.54]) put([x, h / 2, z], [0.1, h, 0.1], "dark", true);
}

// ---- Elevated steel platform in the back-right corner (x 4.6..8, z 8.2..12) ----
put([6.3, ST_Y1 - 0.08, 10.1], [3.4, 0.16, 3.8], "metal", true, { id: "platform-deck" });
put([5.6, ST_Y1 + 0.005, 8.26], [2.0, 0.014, 0.1], "hazard", false);             // deck edge markings
put([4.66, ST_Y1 + 0.005, 10.1], [0.1, 0.014, 3.7], "hazard", false);
for (const [x, z] of [[4.78, 8.4], [7.82, 8.4], [4.78, 11.82], [7.82, 11.82]]) { // support columns
  put([x, 1.32, z], [0.16, 2.64, 0.16], "dark", true);
  put([x, 0.03, z], [0.34, 0.06, 0.34], "metal", false);
}
for (const z of [8.46, 10.1, 11.74]) put([6.3, 2.56, z], [3.36, 0.16, 0.12], "dark", false);  // under-deck beams
for (const x of [4.72, 6.3, 7.88]) put([x, 2.56, 10.1], [0.12, 0.16, 3.76], "dark", false);  // cross beams
// Front railing (x 4.6..6.6 at z = 8.2) — the stair opening is x 6.6..7.8.
put([5.6, ST_Y1 + 1.06, 8.24], [2.0, 0.055, 0.055], "dark", false);
put([5.6, ST_Y1 + 0.56, 8.24], [2.0, 0.045, 0.045], "dark", false);
for (const x of [4.64, 5.6, 6.56]) put([x, ST_Y1 + 0.53, 8.24], [0.06, 1.06, 0.06], "dark", false);
put([5.6, ST_Y1 + 0.06, 8.25], [2.0, 0.1, 0.02], "yellow", false);
put([5.6, ST_Y1 + 0.55, 8.235], [2.0, 1.1, 0.06], "dark", true, { hidden: true, id: "platform-guard-front" });
// Left railing (z 8.2..12 at x = 4.6).
put([4.64, ST_Y1 + 1.06, 10.1], [0.055, 0.055, 3.8], "dark", false);
put([4.64, ST_Y1 + 0.56, 10.1], [0.045, 0.045, 3.8], "dark", false);
for (const z of [8.24, 9.5, 10.75, 11.94]) put([4.64, ST_Y1 + 0.53, z], [0.06, 1.06, 0.06], "dark", false);
put([4.65, ST_Y1 + 0.06, 10.1], [0.02, 0.1, 3.8], "yellow", false);
put([4.64, ST_Y1 + 0.55, 10.1], [0.06, 1.1, 3.8], "dark", true, { hidden: true, id: "platform-guard-side" });

// ---- Recessed control-bay alcove (x -10.2..-8, z 0.8..4.4) behind the desk ----
// Steel portal frame around the opening, dropped ceiling, lit window and console bench.
put([-8.12, 4.5, 2.6], [0.45, 1.0, 3.6], "dark", true, { id: "alcove-bulkhead" });
put([-7.885, 4.15, 2.6], [0.02, 0.12, 3.6], "yellow", false);
for (const z of [0.9, 4.3]) {
  put([-8.05, 2.0, z], [0.3, 4.0, 0.2], "dark", true, { id: "alcove-rib" });
  put([-7.895, 0.9, z], [0.025, 0.5, 0.2], "hazard", false);
}
put([-9.15, 3.5, 2.6], [2.2, 0.3, 3.6], "dark", true, { id: "alcove-ceiling" });
for (const x of [-9.55, -8.75]) put([x, 3.34, 2.6], [0.26, 0.02, 2.6], "light", false);
// Lit observation window with a dark frame and mullion.
put([-10.17, 2.15, 2.6], [0.04, 1.5, 2.5], "glass", false);
put([-10.14, 2.96, 2.6], [0.1, 0.1, 2.7], "dark", false);
put([-10.14, 1.34, 2.6], [0.1, 0.1, 2.7], "dark", false);
for (const z of [1.3, 3.9]) put([-10.14, 2.15, z], [0.1, 1.72, 0.1], "dark", false);
put([-10.14, 2.15, 2.6], [0.08, 1.5, 0.08], "dark", false);
// Console bench under the window with two small terminals.
put([-9.93, 1.05, 2.6], [0.55, 0.06, 2.9], "metal", true, { id: "alcove-console" });
for (const z of [1.3, 3.9]) put([-9.93, 0.66, z], [0.5, 0.72, 0.08], "dark", true);
put([-9.95, 1.2, 1.85], [0.42, 0.24, 0.6], "dark", false);
put([-9.73, 1.22, 1.85], [0.02, 0.16, 0.42], "screen", false);
put([-9.95, 1.2, 3.3], [0.42, 0.24, 0.6], "dark", false);
put([-9.73, 1.22, 3.3], [0.02, 0.16, 0.42], "screen", false);
for (const z of [3.08, 3.14, 3.2]) put([-9.735, 1.11, z], [0.02, 0.03, 0.035], "red", false);

// ================= Warehouse ceiling light panels =================
var ceilingPanel = (x, z, bottom) => {
  put([x, bottom - 0.015, z], [1.5, 0.05, 1.5], "dark", false);
  put([x, bottom - 0.03, z], [1.2, 0.06, 1.2], "light", false);
};
for (const z of [-14, -21, -28]) for (const x of [-4.5, 4.5]) ceilingPanel(x, z, 3.5);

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
