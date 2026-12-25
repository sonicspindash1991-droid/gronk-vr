// The facility map. Every block is a box, in metres:
//   centre [x, y, z] / size [x, y, z] / material
// Materials: "concrete" (floors), "wall", "plaster" (lobby walls/ceiling),
// "metal", "dark" (dark metal), "hazard", "light", "red", "screen",
// "pipe" (blue metal), "rust", "redpaint", "wood", "yellow" (yellow metal),
// "black", "desk" (laminate), "glass" (clear window), "sign" (lit sign).
// Custom-geometry material in world.js: "grating" (see-through bar grating).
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
// GILLA-style lobby: warm plaster walls, dark concrete floor, dark skirting,
// square pillars on plinths that run up into dropped plaster beams, and a big
// clear-glass window in the left wall looking into a tall walk-in service bay
// behind it (floor -2.6, ceiling 4.6). Interior: x -8..8, z -2..12. Door to
// the corridor: x 2..5 in the wall at z = -2.
put([0.5, -0.5, 5], [17, 1, 16], "concrete", true, { id: "lobby-floor" });
put([0, 2.5, 12.5], [18, 5, 1], "plaster");                // back wall (mirror + sign wall)
put([-8.5, 2.075, -0.6], [1, 5.85, 2.8], "plaster");       // left wall, south of the window (z -2..0.8)
put([-8.5, 2.075, 6.8], [1, 5.85, 4.8], "plaster");        // left wall, north of the window (z 4.4..9.2)
put([-8.5, 2.075, 11.5], [1, 5.85, 1.0], "plaster");       // left wall, north of the loop doorway (z 11..12)
put([-8.5, 3.8, 10.1], [1, 2.4, 1.8], "plaster");          // lintel over the loop doorway (y 2.6..5)
put([-8.5, -0.375, 10.1], [1, 0.95, 1.8], "concrete", true, { id: "loop-door-sill" }); // doorway floor, top y 0.1 (lobby 0 -> 0.1 -> landing 0.2)
put([-8.5, 4.0, 2.6], [1, 2.0, 3.6], "plaster");           // left wall above the window (y 3..5)
put([-8.13, -0.365, 2.6], [0.26, 0.97, 3.6], "plaster");   // low sill wall under the window (top y = 0.12)
put([8.5, 2.5, 5], [1, 5, 16], "plaster");                 // right wall
put([-3.5, 2.5, -2.5], [11, 5, 1], "plaster");             // door wall, left of the opening
put([7, 2.5, -2.5], [4, 5, 1], "plaster");                 // door wall, right of the opening
put([3.5, 3.8, -2.5], [3, 2.4, 1], "plaster");             // above the door
put([0, 5.5, 5], [18, 1, 16], "plaster", true, { id: "lobby-ceiling" });

// Lower service bay behind the window: a tall walk-in industrial room with a
// high see-through grating gallery, parkour crates, storage racks and a stair
// loop, reached from the warehouse by the service hallway further down.
// Floor -2.6, ceiling 4.6. Interior: x -16..-8.26, z 0.8..11.6 (narrowing to
// x -9 along the lobby wall for z 4.4..11.6). Grey walls, no decoration.
var BAY_FLOOR = -2.6, BAY_CEIL = 4.6, DECK_Y = 0.2; // DECK_Y = top of the grating gallery
put([-12.13, -3.1, 6.2], [7.74, 1.0, 10.8], "concrete", true, { id: "bay-floor" });   // top -2.6
put([-12.7, 4.85, 6.2], [7.4, 0.5, 10.8], "wall", true, { id: "bay-ceiling" });       // bottom 4.6, stops at the lobby wall face
put([-16.2, 1.0, 6.2], [0.4, 8.2, 10.8], "wall");                                     // west wall
put([-12.7, 1.0, 11.8], [7.4, 8.2, 0.4], "wall");                                     // north wall
put([-14.9, 1.0, 0.61], [3.0, 8.2, 0.42], "wall");                                    // south wall, west of the door (face 2 cm proud at z = 0.82)
put([-13.2, 3.65, 0.61], [0.4, 2.9, 0.42], "wall");                                   // door-jamb corner above the hallway wall (y 2.2..5.1)
put([-13.2, -0.45, 0.81], [0.4, 5.3, 0.02], "wall");                                  // 2 cm proud face of that corner beside the hallway wall
put([-10.0, 1.0, 0.3], [2.0, 8.2, 1.0], "wall");                                      // south wall, east of the door (stops at the lobby wall)
put([-8.63, -1.975, 0.3], [0.74, 2.25, 1.0], "wall");                                 // fills under the lobby wall corner (y -3.1..-0.85)
put([-8.13, -1.725, 2.6], [0.26, 1.75, 3.6], "wall");                                 // foundation under the window sill
put([-8.5, -1.725, 8.0], [1.0, 1.75, 7.2], "wall");                                   // foundation under the lobby wall
// Grey bay-side cladding over the lobby's plaster faces so the whole bay reads
// as bare grey concrete: east wall north of the window, the window alcove
// cheeks and sill, the wall strip above the glass and the return at z = 0.8.
// Each panel sits slightly proud of (or buried in) the plaster so no two faces
// are coplanar.
put([-9.02, 1.875, 6.8], [0.05, 5.45, 4.8], "wall", false);                           // east wall z 4.4..9.2
put([-9.02, 1.875, 11.3], [0.05, 5.45, 0.6], "wall", false);                          // east wall beside the loop doorway (z 11..11.6)
put([-9.02, 3.6, 10.1], [0.05, 2.0, 1.8], "wall", false);                             // east wall over the loop doorway (y 2.6..4.6)
put([-8.56, 1.875, 4.415], [0.88, 5.45, 0.05], "wall", false);                         // alcove north cheek (z = 4.4), up to the glass
put([-8.56, 1.875, 0.795], [0.88, 5.45, 0.05], "wall", false);                        // south cheek, 2 cm proud of the plaster face at z = 0.8
put([-8.28, -0.375, 2.6], [0.05, 0.95, 3.6], "wall", false);                          // sill face below the glass
put([-9.02, 3.8, 2.6], [0.05, 1.6, 3.6], "wall", false);                              // wall face above the glass
put([-8.565, 2.99, 2.6], [0.87, 0.04, 3.6], "wall", false);                           // soffit over the window alcove, up to the glass

// Square plaster pillars on dark plinths, running full height into the dropped
// plaster beams above them.
var pillar = (px, pz) => {
  put([px, 2.5, pz], [0.9, 5.0, 0.9], "plaster", true, { id: "pillar" });
  put([px, 0.225, pz], [1.06, 0.45, 1.06], "dark", true);
};
pillar(-3.4, 2.6);
pillar(2.9, 9.1);
pillar(-4.9, 9.1);
put([0, 4.72, 2.6], [16, 0.56, 1.0], "plaster", false);       // full-width beam (bottom 4.44)
put([5.22, 4.72, 9.1], [5.56, 0.56, 1.0], "plaster", false);  // beam from the right wall into its pillar
put([-6.22, 4.72, 9.1], [3.56, 0.56, 1.0], "plaster", false); // beam from the left wall into its pillar

// Clear-glass window overlooking the lower bay: slim steel frame and pane.
put([-8.03, 1.56, 2.6], [0.03, 2.88, 3.56], "glass", true, { quiet: true, id: "overlook-glass" }); // pane sits inside the frame depth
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
put([-7.975, 0.1, 6.8], [0.05, 0.2, 4.8], "dark", false);
put([-7.975, 0.1, 11.5], [0.05, 0.2, 1.0], "dark", false);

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
put([-10.5, 1, -23], [1, 5, 20], "wall");                // left wall, south of the service doorway (z -33..-13)
put([-10.5, 1, -9.7], [1, 5, 1.4], "wall");              // left wall, north of the service doorway (z -10.4..-9)
put([-10.5, 2.65, -11.7], [1, 1.7, 2.6], "wall");        // lintel over the service doorway (y 1.8..3.5)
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
var entryRamp = addRamp({ x: 3.5, width: 3, zHigh: -3, yHigh: 0, zLow: -9, yLow: HALL, thickness: 0.32, material: "concrete", id: "entry-ramp" });

// ================= Service hallway: warehouse hall to the lower bay =================
// A doorway in the hall's left wall (z -13..-10.4) opens into a 2 m-wide
// hallway (x -13..-11) that climbs from the hall floor (-1.5) to a landing
// (-0.85) and enters the bay at its south-west corner (z 0.8).
put([-12.5, -2.0, -11.0], [1.0, 1.0, 4.0], "concrete", true, { id: "service-hallway-floor" }); // x -13..-12, z -13..-9, top -1.5
put([-12.0, -1.35, -3.1], [2.0, 1.0, 7.8], "concrete", true, { id: "service-hallway-floor" });  // x -13..-11, z -7..0.8, top -0.85
addRamp({ x: -12.0, width: 2.0, zHigh: -7.0, yHigh: -0.85, zLow: -10.5, yLow: HALL, thickness: 0.3, material: "concrete", id: "service-hallway-ramp" });
// Bay entry: the hallway (floor -0.85) opens onto an open landing (nothing
// overhead) with a concrete ramp down beside the gallery to the bay floor
// (-2.6).
put([-12.0, -1.35, 1.2], [2.0, 1.0, 0.8], "concrete", true, { id: "bay-entry-landing" }); // top -0.85
// Foundation: solid fill under the hallway and landing, down to the bay slab, so
// nobody can crawl under them and out below the wall footings.
put([-12.0, -2.725, -3.1], [2.0, 1.75, 7.8], "concrete", true, { id: "hallway-foundation" });  // y -3.6..-1.85, z -7..0.8
put([-12.0, -2.225, 1.2], [2.0, 0.75, 0.8], "concrete", true, { id: "landing-foundation" });   // y -2.6..-1.85
addRamp({ x: -12.0, width: 1.8, zHigh: 1.6, yHigh: -0.85, zLow: 4.4, yLow: BAY_FLOOR, thickness: 0.3, material: "concrete", id: "bay-entry-ramp" });
// High grating gallery (top y = 0.2): hidden metal collision boxes; the
// see-through bar grating and steel frame are custom geometry in world.js.
// An L hugging the lobby wall: a deck along the window (east of the entry,
// x -11..-8.26) plus a catwalk north along the lobby wall (x -11..-9).
put([-9.63, 0.15, 2.6], [2.74, 0.1, 3.6], "metal", true, { hidden: true, id: "bay-grating-window" });
put([-10.0, 0.15, 6.7], [2.0, 0.1, 4.6], "metal", true, { hidden: true, id: "bay-grating-north" });
// Upper landing along the north wall (top y = 0.2) and the stair ramp down
// the west wall: the stairway loop from the upper gallery back to the floor.
put([-12.5, 0.05, 10.3], [7.0, 0.3, 2.6], "concrete", true, { id: "bay-upper-landing" });
const bayStair = addRamp({ x: -15.1, width: 1.8, zHigh: 9.0, yHigh: DECK_Y, zLow: 3.6, yLow: BAY_FLOOR, thickness: 0.28, material: "concrete", id: "bay-stair-ramp" });
for (let k = 1; k < 12; k++) { // anti-slip tread strips on the stair ramp (visual only)
  const a = (k / 12) * bayStair.length, sy = BAY_FLOOR - DECK_Y, sz = 3.6 - 9.0;
  put([-15.1, DECK_Y + sy * a / bayStair.length + bayStair.ny * 0.008, 9.0 + sz * a / bayStair.length + bayStair.nz * 0.008],
    [1.5, 0.012, 0.06], "dark", false, { pitch: bayStair.pitch });
}
put([-13.2, 0.15, -6.3], [0.4, 4.1, 14.2], "wall");        // hallway west wall (x -13.4..-13, z -13.4..0.8)
put([-10.8, 0.15, -4.6], [0.4, 4.1, 8.8], "wall");         // hallway east wall, north of the hall (z -9..-0.2)
put([-11.7, 0.15, -13.2], [3.4, 4.1, 0.4], "wall");        // hallway south end wall (z -13.4..-13)
put([-12.2, 2.0, -6.1], [2.4, 0.4, 13.8], "wall", true, { id: "service-hallway-ceiling" }); // bottom y 1.8
put([-12.0, 3.65, 0.6], [2.0, 2.9, 0.4], "wall", true);     // above the bay doorway (y 2.2..5.1)
put([-12.5, DECK_Y + 0.011, 9.025], [7.0, 0.018, 0.05], "dark", false);  // upper landing edge trim
// Hazard trim on the hall side and bay side of the two doorways.
put([-9.98, 0.15, -13.02], [0.06, 3.3, 0.12], "dark", false);
put([-9.98, 0.15, -10.38], [0.06, 3.3, 0.12], "dark", false);
put([-9.97, 1.86, -11.7], [0.06, 0.12, 2.76], "hazard", false);
put([-12.0, 1.93, 0.82], [2.02, 0.14, 0.04], "hazard", false);

// ================= Spawn bay: plain desk, wall board, service-bay contents =================
// The old industrial bay (stairs, platform, alcove, pipework) is gone: GILLA's
// lobby is a calm plaster hall with one low, plain desk.

// ---- Low, empty workstation desk against the right wall ----
// Plain slab top on two dark end panels and a recessed back panel facing the
// wall. Top y = 0.60, level with the player's head sphere so it blocks cleanly;
// the solid slab is the only collision (no hidden blocks).
// Runs along z at x 7.18..7.98, z 5.7..7.5.
var DESK_X = 7.58, DESK_Z = 6.6, DESK_TOP = 0.6, DESK_LEN = 1.8, DESK_DEPTH = 0.8;
put([DESK_X, DESK_TOP - 0.03, DESK_Z], [DESK_DEPTH, 0.06, DESK_LEN], "desk", true, { id: "workstation-desk" });
for (const sz of [-0.84, 0.84])
  put([DESK_X, (DESK_TOP - 0.06) / 2, DESK_Z + sz], [DESK_DEPTH - 0.12, DESK_TOP - 0.06, 0.06], "dark", false);
put([DESK_X + 0.33, 0.35, DESK_Z], [0.04, 0.38, 1.62], "dark", false); // recessed back panel

// ---- Framed status board on the right wall (GILLA lobby wall display) ----
put([7.96, 2.08, 3.2], [0.08, 1.72, 3.44], "dark", false);      // frame
put([7.91, 2.08, 3.2], [0.04, 1.5, 3.22], "black", false);      // dark screen bed
put([7.875, 2.66, 2.62], [0.03, 0.12, 1.16], "screen", false);  // headings
put([7.875, 2.66, 3.76], [0.03, 0.12, 0.56], "screen", false);
for (const [y, z, len] of [
  [1.42, 2.3, 0.3], [1.42, 4.1, 0.3], [1.7, 2.52, 0.86], [1.9, 2.7, 1.22], [2.1, 2.52, 0.9],
  [2.3, 2.66, 1.1], [1.86, 3.76, 0.5], [2.1, 3.76, 0.5], [2.3, 3.74, 0.62]
]) put([7.875, y, z], [0.03, y === 1.42 ? 0.06 : 0.045, len], y === 1.42 ? "red" : "screen", false);

// ---- Lower bay: parkour climb, racks under the grating, stair loop ----
// Parkour route beside the west edge of the north catwalk (top 0.2):
// floor -2.6 -> crate -2.0 -> stacked crate -1.45 -> steel shelf -0.8 ->
// crate on shelf -0.2 -> hop onto the grating. No ramp needed.
crate(-13.16, 5.55, 0.6, 0, 6, BAY_FLOOR);                  // top -2.0
crate(-12.51, 5.58, 0.6, 0, -9, BAY_FLOOR);                 // bottom of the stack
crate(-12.51, 5.58, 0.55, 0.6, 12, BAY_FLOOR);              // top -1.45
put([-11.635, -0.83, 5.7], [1.15, 0.06, 0.9], "metal", true, { id: "bay-parkour-shelf" }); // top -0.80
put([-11.635, -1.9, 5.7], [1.15, 0.05, 0.9], "metal");                                     // lower shelf
for (const lx of [-12.13, -11.10]) for (const lz of [5.3, 6.1])
  put([lx, -1.73, lz], [0.06, 1.74, 0.06], "dark");         // legs stop at the shelf underside
crate(-11.36, 5.85, 0.6, 1.8, -7, BAY_FLOOR);               // crate on the shelf, top -0.20, beside catwalk edge
// Storage racks and crates under the grating gallery and the upper landing.
bayRack(-9.85, 1.3);
bayRack(-13.3, 10.7);
crate(-9.15, 3.75, 0.7, 0, 14, BAY_FLOOR);
crate(-9.15, 3.75, 0.5, 0.7, -8, BAY_FLOOR);
crate(-10.25, 7.55, 0.62, 0, -11, BAY_FLOOR);
crate(-10.25, 7.55, 0.48, 0.62, 7, BAY_FLOOR);

// ================= Warehouse ceiling light panels =================
var ceilingPanel = (x, z, bottom) => {
  put([x, bottom - 0.015, z], [1.5, 0.05, 1.5], "dark", false);
  put([x, bottom - 0.03, z], [1.2, 0.06, 1.2], "light", false);
};
for (const z of [-14, -21, -28]) for (const x of [-4.5, 4.5]) ceilingPanel(x, z, 3.5);

// ================= Warehouse props: racks, crates, conveyor, machine =================
// A wooden crate standing on the floor or on another crate.
// x, z, size, level = height of its bottom above the floor, yaw (DEGREES), floor height.
function crate(x, z, size = 0.8, level = 0, yaw = 0, base = 0) {
  blocks.push({ centre: [x, base + level + size / 2, z], size: [size, size, size], material: "wood", model: "crate", yaw: (yaw * Math.PI) / 180 });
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
// Low storage rack for the service bay: 2.2 m wide, three decks with crates,
// short enough to stand under the grating gallery and the upper landing.
function bayRack(x, z, base = BAY_FLOOR) {
  for (const dx of [-1.035, 1.035]) for (const dz of [-0.33, 0.33])
    put([x + dx, base + 0.86, z + dz], [0.06, 1.72, 0.06], "dark");
  for (const y of [0.45, 1.05, 1.65]) put([x, base + y, z], [2.2, 0.05, 0.74], "metal");
  crate(x - 0.62, z, 0.46, 0.475, 4, base);
  crate(x + 0.5, z, 0.5, 0.475, -6, base);
  crate(x + 0.1, z, 0.42, 1.075, 7, base);
  crate(x - 0.55, z, 0.46, 1.675, -5, base);
}
// Warehouse: three straight racking rows on the left side, three bays each.
for (const z of [-20.5, -26, -31.3]) for (const x of [-7.6, -4.4, -1.2]) shelf(x, z, HALL);
// Staging stack against the warehouse front wall, left of the door (clear of the service doorway).
hallCrate(-6.9, -10.62, 1.0);
hallCrate(-6.9, -10.62, 0.72, 1.0, 11);
hallCrate(-5.7, -10.55, 0.9, 0, 90);
hallCrate(-4.5, -10.6, 1.0);
hallCrate(-4.5, -10.6, 0.7, 1.0, -9);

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

// ================= Map dressing and extra play spaces =================
// Small helpers first, then the lobby, corridor, warehouse and bay additions.
var hash01 = (a, b, c) => {
  let h = (a * 374761393 + b * 668265263 + c * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// A block stuck on a wall. face = the way it faces ("+z", "-z", "+x", "-x"); (cx, cy, cz) = a point on the wall;
// u = sideways along the wall, v = up, d = distance out from the wall; du/dv/dd = width/height/depth.
var onWall = (face, cx, cy, cz, u, v, d, du, dv, dd, material, solid = false, extra) => {
  const out = face[0] === "+" ? 1 : -1;
  const wallAlongX = face[1] === "z";
  put(wallAlongX ? [cx + u, cy + v, cz + out * d] : [cx + out * d, cy + v, cz + u],
    wallAlongX ? [du, dv, dd] : [dd, dv, du], material, solid, extra);
};
// A framed notice board with rows of "text".
function board(face, cx, cy, cz, w, h, seed = 1) {
  onWall(face, cx, cy, cz, 0, 0, 0.03, w + 0.12, h + 0.12, 0.06, "dark");
  onWall(face, cx, cy, cz, 0, 0, 0.06, w, h, 0.02, "black");
  const rows = Math.floor((h - 0.3) / 0.15);
  for (let r = 0; r < rows; r++) {
    const v = h / 2 - 0.16 - r * 0.15;
    let u = -w / 2 + 0.12;
    for (let k = 0; u < w / 2 - 0.3 && k < 4; k++) {
      const len = Math.min(w / 2 - 0.12 - u, 0.25 + hash01(seed, r, k) * 0.6);
      onWall(face, cx, cy, cz, u + len / 2, v, 0.08, len, r === 0 ? 0.07 : 0.035, 0.02, r === 0 ? "red" : "screen");
      u += len + 0.1 + hash01(seed, r, k + 9) * 0.15;
    }
  }
}
// Little floor plan of the whole facility (north up), with a red "you are here" dot at the spawn.
function miniMap(face, cx, cy, cz, w, h) {
  onWall(face, cx, cy, cz, 0, 0, 0.03, w + 0.12, h + 0.12, 0.06, "dark");
  onWall(face, cx, cy, cz, 0, 0, 0.06, w, h, 0.02, "black");
  const S = 0.037, OX = -3, OZ = -10;
  const line = (u0, v0, u1, v1) => onWall(face, cx, cy, cz, (u0 + u1) / 2, (v0 + v1) / 2, 0.08, Math.max(0.014, u1 - u0), Math.max(0.014, v1 - v0), 0.02, "screen");
  for (const [x0, x1, z0, z1] of [[-8, 8, -2, 12], [2, 5, -9, -2], [-10, 10, -32, -10], [-13, -11, -13, 0.8], [-16, -9, 0.8, 11.6]]) {
    const u0 = (x0 - OX) * S, u1 = (x1 - OX) * S, vBot = -(z1 - OZ) * S, vTop = -(z0 - OZ) * S;
    line(u0, vTop, u1, vTop + 0.014); line(u0, vBot - 0.014, u1, vBot);
    line(u0, vBot, u0 + 0.014, vTop); line(u1 - 0.014, vBot, u1, vTop);
  }
  onWall(face, cx, cy, cz, (0 - OX) * S, -(7 - OZ) * S, 0.08, 0.055, 0.055, 0.02, "red");
}
function bench(x, z, len = 2.2) {
  put([x, 0.44, z], [len, 0.06, 0.5], "wood");
  for (const dx of [-len / 2 + 0.2, len / 2 - 0.2]) put([x + dx, 0.205, z], [0.06, 0.41, 0.44], "dark");
}
function planter(x, z) {
  put([x, 0.22, z], [0.6, 0.44, 0.6], "dark");
  put([x, 0.8, z], [0.72, 0.72, 0.72], undefined, true, { color: "#3f7a3a" });
  put([x + 0.1, 1.25, z - 0.05], [0.4, 0.4, 0.4], undefined, false, { color: "#4c8c44" });
}
function vendingMachine(z) { // against the left wall of the lobby, facing +x
  put([-7.55, 0.95, z], [0.9, 1.9, 1.0], "redpaint");
  onWall("+x", -7.1, 0.95, z, 0, 0.12, 0.012, 0.8, 1.2, 0.024, "black");
  for (const [v, mat] of [[0.45, "yellow"], [0.12, "screen"], [-0.2, "yellow"]])
    for (const du of [-0.27, 0, 0.27]) onWall("+x", -7.1, 0.95, z, du, v + 0.12, 0.04, 0.2, 0.12, 0.02, mat);
  onWall("+x", -7.1, 0.95, z, 0, 0.82, 0.012, 0.8, 0.16, 0.024, "light");
  onWall("+x", -7.1, 0.95, z, 0, -0.68, 0.012, 0.55, 0.2, 0.024, "black");
}
// Rail along a ramp: r is what addRamp returned.
function rampRail(r, x, zHigh, yHigh, zLow, yLow, h = 1.0) {
  put([x, r.top.y + r.ny * h, r.top.z + r.nz * h], [0.06, 0.06, r.length], "yellow", true, { pitch: r.pitch });
  const n = Math.round(r.length / 1.5);
  for (let i = 0; i <= n; i++) {
    const t = i / n, dy = yHigh + (yLow - yHigh) * t, dz = zHigh + (zLow - zHigh) * t;
    put([x, dy + h / (2 * r.ny), dz], [0.06, h / r.ny, 0.06], "yellow");
  }
}
// A chevron painted on a side wall, pointing toward -z.
function chevron(x, y, zTip) {
  for (const sign of [1, -1])
    put([x, y + sign * 0.125, zTip + 0.125], [0.02, 0.08, 0.354], "yellow", false, { pitch: -sign * Math.PI / 4 });
}
function hallPallet(x, z, nx, nz, layers, s = 0.55) {
  put([x, HALL + 0.07, z], [nx * s + 0.1, 0.14, nz * s + 0.1], "wood");
  for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) for (let l = 0; l < layers; l++)
    hallCrate(x + (ix - (nx - 1) / 2) * s, z + (iz - (nz - 1) / 2) * s, s, 0.14 + l * s, ((ix * 7 + iz * 3 + l * 5) % 9) - 4);
}
// Shipping container, long side along z: red/blue steel body with ribs, corner castings and doors on its +z end.
function container(cx, cz, len, body, rib) {
  const w = 2.4, h = 2.6, y = HALL + h / 2;
  put([cx, y, cz], [w, h, len], undefined, true, { color: body, metal: true, id: "container" });
  const n = Math.floor((len - 0.4) / 0.45);
  for (let i = 0; i < n; i++) {
    const z = cz - len / 2 + 0.3 + (i * (len - 0.6)) / (n - 1);
    for (const sx of [-1, 1]) put([cx + sx * (w / 2 + 0.02), y, z], [0.04, h - 0.34, 0.1], undefined, false, { color: rib });
  }
  for (const sx of [-1, 1]) for (const dy of [h / 2 - 0.06, -h / 2 + 0.06])
    put([cx + sx * (w / 2 + 0.025), y + dy, cz], [0.05, 0.12, len], "dark", false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const dy of [h / 2 - 0.09, -h / 2 + 0.09])
    put([cx + sx * (w / 2 - 0.05), y + dy, cz + sz * (len / 2 - 0.1)], [0.22, 0.2, 0.22], "dark", false);
  for (const u of [-0.45, 0.45]) onWall("+z", cx, y, cz + len / 2, u, 0, 0.02, 0.07, h - 0.4, 0.04, "dark");
  for (const u of [-0.09, 0.09]) onWall("+z", cx, y, cz + len / 2, u, 0, 0.05, 0.03, 0.5, 0.03, "metal");
}
function forklift(x, z) { // forks point toward -z
  put([x, HALL + 0.45, z], [1.1, 0.5, 1.8], "yellow", true, { id: "forklift" });
  put([x, HALL + 0.7, z + 1.0], [1.04, 0.7, 0.45], "dark");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put([x + sx * 0.6, HALL + 0.28, z + sz * 0.55], [0.2, 0.56, 0.5], "black");
  for (const sx of [-1, 1]) {
    put([x + sx * 0.35, HALL + 1.1, z - 1.0], [0.08, 2.2, 0.1], "dark");
    put([x + sx * 0.3, HALL + 0.08, z - 1.65], [0.12, 0.06, 1.2], "dark");
    for (const dz of [0.45, -0.25]) put([x + sx * 0.5, HALL + 1.45, z + dz], [0.06, 1.0, 0.06], "dark");
  }
  put([x, HALL + 2.15, z - 1.0], [0.8, 0.08, 0.1], "dark");
  put([x, HALL + 1.98, z + 0.1], [1.1, 0.06, 0.9], "dark");
  put([x, HALL + 0.85, z + 0.35], [0.5, 0.1, 0.5], "black", false);
}

// ---------------- Lobby ----------------
// Spawn pad: a dark mat with a yellow border so the start point reads clearly.
put([SPAWN.x, 0.004, SPAWN.z], [2.44, 0.008, 2.44], "black", false);
for (const s of [-1, 1]) {
  put([SPAWN.x + s * 1.27, 0.006, SPAWN.z], [0.06, 0.012, 2.6], "yellow", false);
  put([SPAWN.x, 0.006, SPAWN.z + s * 1.27], [2.48, 0.012, 0.06], "yellow", false);
}
// Walk lane into the corridor door.
for (const x of [2.0, 5.0]) put([x, 0.006, 0.2], [0.07, 0.012, 3.4], "yellow", false);
put([3.5, 0.008, -1.7], [3, 0.016, 0.3], "hazard", false);
// Waiting area under the floor-plan board, left of the door.
bench(-6.5, -1.5); bench(-3.7, -1.5);
miniMap("+z", -5.1, 1.85, -2.0, 1.3, 1.95);
board("+z", -2.5, 1.75, -2.0, 1.7, 1.2, 3);
vendingMachine(-1.0);
// Notice boards flanking the mirror, and one on the right wall.
board("-z", -5.4, 1.7, 12.0, 1.9, 1.2, 11);
board("-z", 5.4, 1.7, 12.0, 1.9, 1.2, 12);
board("-x", 8.0, 1.75, 9.8, 2.0, 1.2, 5);
planter(-7.35, 11.55); planter(7.4, 11.4); planter(7.4, -1.4);
for (const [x, z, face] of [[-3.4, 3.05, "+z"], [2.9, 8.65, "-z"]]) {
  onWall(face, x, 1.3, z, 0, 0, 0.07, 0.2, 0.5, 0.14, "redpaint");
  onWall(face, x, 1.3, z, 0, 0.3, 0.07, 0.1, 0.08, 0.1, "black");
}
// The loop door: dark steel trim and a hazard strip, so it reads as a way through.
put([-7.97, 1.3, 9.2], [0.06, 2.6, 0.12], "dark", false);
put([-7.97, 1.3, 11.0], [0.06, 2.6, 0.12], "dark", false);
put([-7.955, 2.56, 10.1], [0.05, 0.12, 1.92], "hazard", false);

// ---------------- Corridor ----------------
rampRail(entryRamp, 2.3, -3, 0, -9, HALL);
rampRail(entryRamp, 4.7, -3, 0, -9, HALL);
for (const x of [2.45, 4.55]) put([x, 2.5, -6], [0.2, 0.2, 6], "pipe");
for (const x of [2.025, 4.975]) {
  put([x, entryRamp.top.y + entryRamp.ny * 0.12, entryRamp.top.z + entryRamp.nz * 0.12], [0.05, 0.2, entryRamp.length], "hazard", false, { pitch: entryRamp.pitch });
}
for (const z of [-4.1, -5.5, -6.9]) {
  chevron(2.02, 1.5 + (z + 3) * 0.25, z); chevron(4.98, 1.5 + (z + 3) * 0.25, z);
}

// ---------------- Warehouse ----------------
// Container yard, front-left: two steel containers with a gap between, crate steps up to the first.
container(-8.75, -16.3, 5.0, "#9c3a2e", "#7a2c22");
container(-4.5, -16.3, 5.0, "#2f5d8a", "#244a6e");
hallCrate(-8.75, -13.35, 1.0);
hallCrate(-8.75, -13.35, 0.85, 1.0, 8);
hallPallet(-1.9, -16.4, 2, 2, 2);
hallPallet(-1.9, -12.9, 2, 1, 1);
// Loading dock at the end of the forklift lane: roll-up door, frame, bumpers, beacon and status panel.
put([3.5, HALL + 1.7, -31.975], [3.8, 3.4, 0.05], "metal", false);
for (let i = 0; i < 14; i++) put([3.5, HALL + 0.18 + i * 0.235, -31.94], [3.7, 0.05, 0.02], "dark", false);
for (const x of [1.45, 5.55]) put([x, HALL + 1.8, -31.93], [0.22, 3.6, 0.1], "dark", false);
put([3.5, HALL + 3.65, -31.93], [4.4, 0.25, 0.12], "yellow", false);
for (const x of [2.1, 4.9]) put([x, HALL + 0.5, -31.9], [0.3, 0.5, 0.12], "black", false);
put([3.5, HALL + 4.0, -31.92], [0.24, 0.24, 0.1], "red", false);
board("+z", 6.35, HALL + 2.0, -32.0, 0.9, 0.6, 21);
// Bollards guarding both sides of the dock door.
for (const x of [1.2, 5.8]) {
  put([x, HALL + 0.55, -30.4], [0.22, 1.1, 0.22], "yellow", true, { id: "bollard" });
  put([x, HALL + 0.3, -30.4], [0.26, 0.2, 0.26], "hazard", false);
}
forklift(3.5, -27.0);
// Dashed centre line down the lane.
for (let z = -12; z > -30.5; z -= 2) put([3.5, HALL + 0.006, z], [0.12, 0.012, 0.9], "yellow", false);
// Overhead ventilation duct along the lane, hung from the ceiling.
put([2.6, 2.65, -21], [0.8, 0.5, 19.8], "metal", false);
for (const z of [-12.5, -17, -21, -25, -29.5]) put([2.6, 3.2, z], [0.08, 0.6, 0.08], "dark", false);
// Machine: caged service ladder up its west face, onto the top.
for (const dz of [-0.32, 0.32]) put([6.7, HALL + 1.35, -28.6 + dz], [0.05, 2.5, 0.05], "dark");
for (let k = 0; k < 8; k++) put([6.7, HALL + 0.5 + k * 0.3, -28.6], [0.06, 0.04, 0.64], "dark");
// Plant gear in the front-right corner: air receiver tank, riser pipe to the overhead lines, control cabinet.
put([9.0, HALL + 0.85, -11.9], [1.0, 1.0, 2.4], "metal", true, { id: "air-tank" });
for (const dz of [-0.8, 0.8]) put([9.0, HALL + 0.2, -11.9 + dz], [0.8, 0.4, 0.14], "dark");
put([9.0, 1.4, -11.9], [0.25, 3.5, 0.25], "pipe");
put([8.49, HALL + 1.05, -11.9], [0.02, 0.28, 0.28], "screen", false);
put([6.5, HALL + 0.95, -10.6], [1.2, 1.9, 0.5], "dark");
put([6.5, HALL + 1.3, -10.86], [0.7, 0.4, 0.02], "screen", false);
put([6.0, HALL + 1.7, -10.86], [0.1, 0.1, 0.02], "red", false);
board("-x", 10.0, HALL + 2.3, -12.0, 1.7, 1.1, 8);
// Safety bollards at the aisle ends of the racking.
for (const z of [-20.5, -26, -30.2]) {
  put([0.5, HALL + 0.5, z], [0.2, 1.0, 0.2], "yellow", true, { id: "bollard" });
  put([0.5, HALL + 0.25, z], [0.24, 0.2, 0.24], "hazard", false);
}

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
var METAL_BOXES = blocks.filter((b) => b.solid !== false && b.quiet !== true && (b.metal === true || METAL_MATERIALS.includes(b.material))).map(toBox);

export { SPAWN, MIRROR_Z, MIRROR_WIDTH, MIRROR_HEIGHT, MAIN_DROP, MAP_BLOCKS, MAP_BOXES, QUIET_BOXES, METAL_BOXES };
