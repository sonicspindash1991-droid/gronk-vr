// The facility map. Every block is a box, in metres:
//   centre [x, y, z] / size [x, y, z] / material
// Materials: "concrete", "wall", "plaster" (lobby walls/ceiling), "floor"
// (lobby floor), "metal", "dark" (dark metal), "hazard", "light", "red",
// "screen", "pipe" (blue metal), "rust", "redpaint", "wood", "yellow" (yellow
// metal), "black", "desk" (laminate), "glass" (clear window), "sign" (lit sign).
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
// GILLA-style lobby: warm plaster walls, pale concrete floor, dark skirting,
// square pillars on dark plinths, dropped plaster beams and a big clear-glass
// window in the left wall looking down into a lower service bay (floor -0.85).
// Interior: x -8..8, z -2..12. Door to the corridor: x 2..5 in the wall at z = -2.
put([0.5, -0.5, 5], [17, 1, 16], "floor", true, { id: "lobby-floor" });
put([0, 2.5, 12.5], [18, 5, 1], "plaster");                // back wall (mirror + sign wall)
put([-8.5, 2.075, -0.6], [1, 5.85, 2.8], "plaster");       // left wall, south of the window (z -2..0.8)
put([-8.5, 2.075, 8.2], [1, 5.85, 7.6], "plaster");        // left wall, north of the window (z 4.4..12)
put([-8.5, 4.0, 2.6], [1, 2.0, 3.6], "plaster");           // left wall above the window (y 3..5)
put([-8.13, -0.365, 2.6], [0.26, 0.97, 3.6], "plaster");   // low sill wall under the window (top y = 0.12)
put([8.5, 2.5, 5], [1, 5, 16], "plaster");                 // right wall
put([-3.5, 2.5, -2.5], [11, 5, 1], "plaster");             // door wall, left of the opening
put([7, 2.5, -2.5], [4, 5, 1], "plaster");                 // door wall, right of the opening
put([3.5, 3.8, -2.5], [3, 2.4, 1], "plaster");             // above the door
put([0, 5.5, 5], [18, 1, 16], "plaster", true, { id: "lobby-ceiling" });

// Lower service bay behind the window (x -11.6..-8.26, z 0.8..4.4, floor -0.85,
// ceiling 3.0). Its cool plain walls contrast with the warm lobby.
put([-10.3, 1.75, 0.3], [2.6, 6.5, 1], "wall");            // bay cheek walls (x -11.6..-9)
put([-10.3, 1.75, 4.9], [2.6, 6.5, 1], "wall");
put([-12.1, 1.75, 2.6], [1, 6.5, 6.0], "wall");            // far wall (x -12.6..-11.6)
put([-10.1, -1.35, 2.6], [4.2, 1.0, 3.6], "concrete", true, { id: "bay-floor" }); // top -0.85, x -12.2..-8
put([-10.3, 3.2, 2.6], [2.6, 0.4, 3.6], "wall", true, { id: "bay-soffit" });      // dropped ceiling (bottom 3.0)

// Square plaster pillars on dark plinths, tied into dropped plaster beams.
var pillar = (px, pz) => {
  put([px, 2.25, pz], [0.9, 4.5, 0.9], "plaster", true, { id: "pillar" });
  put([px, 0.225, pz], [1.04, 0.45, 1.04], "dark", true);
};
pillar(-3.4, 2.6);
pillar(2.9, 9.1);
pillar(-4.9, 9.1);
put([0, 4.74, 2.6], [16, 0.52, 0.6], "plaster", false);    // full-width beam over the pillar (bottom 4.48)
put([5.22, 4.74, 9.1], [5.56, 0.52, 0.6], "plaster", false);  // beam from the right wall to its pillar
put([-6.22, 4.74, 9.1], [3.56, 0.52, 0.6], "plaster", false); // beam from the left wall to its pillar

// Clear-glass window overlooking the lower bay: slim steel frame and pane.
put([-8.1, 1.56, 2.6], [0.03, 2.88, 3.56], "glass", true, { quiet: true, id: "overlook-glass" });
put([-8.03, 0.16, 2.6], [0.16, 0.08, 3.68], "metal", false);            // sill rail
put([-8.03, 2.96, 2.6], [0.16, 0.08, 3.68], "metal", false);            // head rail
for (const z of [0.84, 4.36]) put([-8.03, 1.56, z], [0.16, 2.8, 0.08], "metal", false); // jambs
put([-8.03, 1.56, 2.6], [0.16, 2.8, 0.07], "metal", false);             // centre mullion

// Dark steel trim around the corridor doorway.
put([1.96, 1.3, -1.97], [0.12, 2.6, 0.06], "dark", false);
put([5.04, 1.3, -1.97], [0.12, 2.6, 0.06], "dark", false);
put([3.5, 2.64, -1.97], [3.2, 0.12, 0.06], "dark", false);

// Dark skirting along the lobby walls (split around the mirror, door and window).
put([-4.925, 0.1, 11.975], [6.15, 0.2, 0.05], "dark", false);
put([4.925, 0.1, 11.975], [6.15, 0.2, 0.05], "dark", false);
put([7.975, 0.1, 5], [0.05, 0.2, 14], "dark", false);
put([-3, 0.1, -1.975], [10, 0.2, 0.05], "dark", false);
put([6.5, 0.1, -1.975], [3, 0.2, 0.05], "dark", false);
put([-7.975, 0.1, -0.6], [0.05, 0.2, 2.8], "dark", false);
put([-7.975, 0.1, 8.2], [0.05, 0.2, 7.6], "dark", false);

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

// ================= Spawn bay: plain desk, wall board, service-bay contents =================
// The old industrial bay (stairs, platform, alcove, pipework) is gone: GILLA's
// lobby is a calm plaster hall with one low, plain desk.

// ---- Low, empty workstation desk directly in front of the spawn point ----
// Plain slab top on two dark end panels and a recessed back panel. Top y = 0.52.
var DESK_Z = 4.85, DESK_TOP = 0.52, DESK_W = 1.8, DESK_D = 0.8;
put([0, DESK_TOP - 0.03, DESK_Z], [DESK_W, 0.06, DESK_D], "desk", true, { id: "workstation-desk" });
for (const sx of [-0.84, 0.84])
  put([sx, (DESK_TOP - 0.06) / 2, DESK_Z], [0.06, DESK_TOP - 0.06, DESK_D - 0.12], "dark", false);
put([0, 0.31, DESK_Z - 0.33], [1.62, 0.3, 0.04], "dark", false); // recessed back panel
// Hidden perimeter trim around the desk top (not drawn): blocks the player's
// head/torso at 0.44..1.26 m from every side so you cannot walk through the
// desk in VR or on the desktop, while hands can still reach the top from above.
for (const [cx, cz, sx, sz] of [
  [0, DESK_Z + DESK_D / 2 - 0.03, DESK_W, 0.06],
  [0, DESK_Z - DESK_D / 2 + 0.03, DESK_W, 0.06],
  [-DESK_W / 2 + 0.03, DESK_Z, 0.06, DESK_D - 0.12],
  [DESK_W / 2 - 0.03, DESK_Z, 0.06, DESK_D - 0.12]
]) put([cx, 0.85, cz], [sx, 0.82, sz], "desk", true, { hidden: true });

// ---- Framed status board on the right wall (GILLA lobby wall display) ----
put([7.96, 2.08, 3.2], [0.08, 1.72, 3.44], "dark", false);      // frame
put([7.91, 2.08, 3.2], [0.04, 1.5, 3.22], "black", false);      // dark screen bed
put([7.875, 2.66, 2.62], [0.03, 0.12, 1.16], "screen", false);  // headings
put([7.875, 2.66, 3.76], [0.03, 0.12, 0.56], "screen", false);
for (const [y, z, len] of [
  [1.42, 2.3, 0.3], [1.42, 4.1, 0.3], [1.7, 2.52, 0.86], [1.9, 2.7, 1.22], [2.1, 2.52, 0.9],
  [2.3, 2.66, 1.1], [1.86, 3.76, 0.5], [2.1, 3.76, 0.5], [2.3, 3.74, 0.62]
]) put([7.875, y, z], [0.03, y === 1.42 ? 0.06 : 0.045, len], y === 1.42 ? "red" : "screen", false);

// ---- Lower service bay seen through the left-wall window ----
// Hazard-striped service doorway on the far wall.
put([-11.57, -0.04, 1.55], [0.06, 1.62, 0.95], "black", false);
put([-11.57, 0.84, 1.55], [0.06, 0.14, 1.15], "hazard", false);
for (const z of [1.03, 2.07]) put([-11.57, -0.04, z], [0.06, 1.62, 0.1], "hazard", false);
put([-11.55, -0.80, 1.55], [0.16, 0.1, 1.1], "dark", false);
// Crates stacked against the far wall, seen behind the grating landing.
crate(-10.78, 3.3, 0.62, 0, 8, -0.85);
crate(-10.8, 3.3, 0.46, 0.62, -6, -0.85);
crate(-10.7, 2.6, 0.56, 0, 0, -0.85);
crate(-10.72, 2.6, 0.42, 0.56, 12, -0.85);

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
