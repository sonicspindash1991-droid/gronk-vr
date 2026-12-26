// The facility map. Every block is a box, in metres:
//   centre [x, y, z] / size [x, y, z] / material
// Materials: "concrete" (floors), "wall", "plaster" (lobby walls/ceiling),
// "metal", "dark" (dark metal), "hazard", "light", "red", "screen",
// "pipe" (blue metal), "rust", "redpaint", "wood", "yellow" (yellow metal),
// "black", "desk" (laminate), "glass" (clear window), "sign" (lit sign),
// "lattice" (see-through gate mesh), "glow" (warm lantern halo), "lamp" (warm lamp glass).
// Custom-geometry material in world.js: "grating" (see-through bar grating).
// Or use color: "#rrggbb" for a plain tiled block.
// solid: false = decoration only (hands and body pass through it).
// quiet: true = touching it vibrates but plays no step sound.
// pitch: rotation around the X axis in radians (sloped ramps and rails).
// hidden: true = collision / step-sound surface only (not drawn as a box).
// model: "crate" draws crate.obj (wood_texture.png) instead of a plain box.
// metal: true = plays the metal step sound whatever the material.
// Round things (pipes, barrels, flanges) come from the pipe() / barrel() helpers further down.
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
// Back wall (mirror + sign wall) with the shop doorway at x 4.1..6.7, sealed by a metal door (see "Shop door").
put([-2.45, 2.5, 12.5], [13.1, 5, 1], "plaster");          // x -9..4.1
put([7.85, 2.5, 12.5], [2.3, 5, 1], "plaster");            // x 6.7..9
put([5.4, 4.0, 12.5], [2.6, 2.0, 1], "plaster");           // above the doorway (y 3..5)
put([5.4, 1.5, 12.75], [2.6, 3.0, 0.5], "plaster");        // solid plug behind the metal door (z 12.5..13)
put([-8.5, 2.075, -0.6], [1, 5.85, 2.8], "plaster");       // left wall, south of the window (z -2..0.8)
put([-8.5, 2.075, 5.1], [1, 5.85, 1.4], "plaster");        // pier between the two windows (z 4.4..5.8)
put([-8.5, 2.075, 8.8], [1, 5.85, 0.8], "plaster");        // jamb north of window B (z 8.4..9.2)
put([-8.5, 4.0, 7.1], [1, 2.0, 2.6], "plaster");           // wall above window B (y 3..5)
put([-8.13, -0.365, 7.1], [0.26, 0.97, 2.6], "plaster");   // low sill wall under window B (top y = 0.12)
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
put([-9.02, 1.875, 5.1], [0.05, 5.45, 1.4], "wall", false);                           // east wall, pier (z 4.4..5.8)
put([-9.02, 1.875, 8.8], [0.05, 5.45, 0.8], "wall", false);                           // east wall, jamb (z 8.4..9.2)
put([-9.02, 3.8, 7.1], [0.05, 1.6, 2.6], "wall", false);                              // wall face above window B
put([-8.56, 1.875, 5.785], [0.88, 5.45, 0.05], "wall", false);                        // window B south cheek (1 cm proud of z = 5.8)
put([-8.56, 1.875, 8.415], [0.88, 5.45, 0.05], "wall", false);                        // window B north cheek (1 cm proud of z = 8.4)
put([-8.28, -0.375, 7.1], [0.05, 0.95, 2.6], "wall", false);                          // sill face below window B
put([-8.565, 2.99, 7.1], [0.87, 0.04, 2.6], "wall", false);                           // soffit over window B
put([-9.02, 1.875, 11.3], [0.05, 5.45, 0.6], "wall", false);                          // east wall beside the loop doorway (z 11..11.6)
put([-9.02, 3.6, 10.1], [0.05, 2.0, 1.8], "wall", false);                             // east wall over the loop doorway (y 2.6..4.6)
put([-8.56, 1.875, 4.415], [0.88, 5.45, 0.05], "wall", false);                         // alcove north cheek (z = 4.4), up to the glass
put([-8.56, 1.875, 0.795], [0.88, 5.45, 0.05], "wall", false);                        // south cheek, 2 cm proud of the plaster face at z = 0.8
put([-8.28, -0.375, 2.6], [0.05, 0.95, 3.6], "wall", false);                          // sill face below the glass
put([-9.02, 3.8, 2.6], [0.05, 1.6, 3.6], "wall", false);                              // wall face above the glass
put([-8.565, 2.99, 2.6], [0.87, 0.04, 3.6], "wall", false);                           // soffit over the window alcove, up to the glass

// Thick square piers on dark plinths (running up into the beams) and matching pilasters on the
// right and back walls, GILLA-style: the beams cross the whole hall and land on them.
var pillar = (px, pz) => {
  put([px, 2.5, pz], [1.0, 5.0, 1.0], "plaster", true, { id: "pillar" });
  put([px, 0.225, pz], [1.16, 0.45, 1.16], "dark", true);
};
for (const px of [-4.4, 4.4]) for (const pz of [2.6, 9.1]) pillar(px, pz);
for (const pz of [2.6, 9.1]) {            // pilasters on the right wall (face x = 7.55)
  put([7.775, 2.5, pz], [0.45, 5.0, 1.0], "plaster", true, { id: "pilaster" });
  put([7.74, 0.225, pz], [0.52, 0.45, 1.16], "dark", true);
}
for (const px of [-3.5, 3.5, 7.3]) {      // pilasters on the back wall (face z = 11.55)
  put([px, 2.5, 11.775], [0.9, 5.0, 0.45], "plaster", true, { id: "pilaster" });
  put([px, 0.225, 11.74], [1.16, 0.45, 0.52], "dark", true);
}
put([0, 4.72, 2.6], [16, 0.56, 1.0], "plaster", false);   // full-width beams (bottom 4.44)
put([0, 4.72, 9.1], [16, 0.56, 1.0], "plaster", false);

// Clear-glass windows overlooking the lower bay: slim steel frame and pane, set into the deep reveals.
function overlookWindow(zc, width, mullion, id) {
  put([-8.03, 1.56, zc], [0.03, 2.88, width - 0.04], "glass", true, { quiet: true, id }); // pane sits inside the frame depth
  put([-8.03, 0.16, zc], [0.16, 0.08, width + 0.08], "metal", false);             // sill rail
  put([-8.03, 2.96, zc], [0.16, 0.08, width + 0.08], "metal", false);             // head rail
  for (const dz of [-1, 1]) put([-8.03, 1.56, zc + dz * (width / 2 - 0.04)], [0.16, 2.8, 0.08], "metal", false); // jambs
  if (mullion) put([-8.03, 1.56, zc], [0.16, 2.8, 0.07], "metal", false);         // centre mullion
}
overlookWindow(2.6, 3.6, true, "overlook-glass");
overlookWindow(7.1, 2.6, false, "overlook-glass-b");

// Dark steel trim around the corridor doorway.
put([1.96, 1.3, -1.97], [0.12, 2.6, 0.06], "dark", false);
put([5.04, 1.3, -1.97], [0.12, 2.6, 0.06], "dark", false);
put([3.5, 2.64, -1.97], [3.2, 0.12, 0.06], "dark", false);

// Dark skirting along the lobby walls (split around the mirror, door and window).
put([-4.925, 0.1, 11.975], [6.15, 0.2, 0.05], "dark", false);
put([2.975, 0.1, 11.975], [2.25, 0.2, 0.05], "dark", false);   // back wall, right of the mirror, stops at the shop doorway
put([7.35, 0.1, 11.975], [1.3, 0.2, 0.05], "dark", false);
put([7.975, 0.1, 5], [0.05, 0.2, 14], "dark", false);
put([-3, 0.1, -1.975], [10, 0.2, 0.05], "dark", false);
put([6.5, 0.1, -1.975], [3, 0.2, 0.05], "dark", false);
put([-7.975, 0.1, -0.6], [0.05, 0.2, 2.8], "dark", false);
put([-7.975, 0.1, 5.1], [0.05, 0.2, 1.4], "dark", false);
put([-7.975, 0.1, 8.8], [0.05, 0.2, 0.8], "dark", false);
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

// ---- Framed status board on the right wall (GILLA lobby wall display), centred over the desk ----
var BZ = 6.6;
put([7.96, 2.08, BZ], [0.08, 1.72, 3.44], "dark", false);      // frame
put([7.91, 2.08, BZ], [0.04, 1.5, 3.22], "black", false);      // dark screen bed
put([7.875, 2.66, BZ - 0.58], [0.03, 0.12, 1.16], "screen", false);  // headings
put([7.875, 2.66, BZ + 0.56], [0.03, 0.12, 0.56], "screen", false);
for (const [y, z, len] of [
  [1.42, -0.9, 0.3], [1.42, 0.9, 0.3], [1.7, -0.68, 0.86], [1.9, -0.5, 1.22], [2.1, -0.68, 0.9],
  [2.3, -0.54, 1.1], [1.86, 0.56, 0.5], [2.1, 0.56, 0.5], [2.3, 0.54, 0.62]
]) put([7.875, y, BZ + z], [0.03, y === 1.42 ? 0.06 : 0.045, len], y === 1.42 ? "red" : "screen", false);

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

// ---- Round things: pipes, barrels, elbows (drawn round, collide as a chunky octagon) ----
var AXIS_INDEX = { x: 0, y: 1, z: 2 };
function cyl(axis, centre, length, radius, material, segments = 14) {
  blocks.push({ centre, size: [0, 0, 0], material, solid: false, cylinder: { axis, radius, length, segments } });
}
function ball(centre, radius, material) {
  blocks.push({ centre, size: [0, 0, 0], material, solid: false, sphere: { radius } });
}
// Collision for a round object: two crossed boxes (a plus shape; its corners stick out about 10%).
function roundCollider(axis, c, length, r, id) {
  const hl = r * 0.97, hs = r * 0.55;
  const dims = (a, b) => (axis === "x" ? [length, a, b] : axis === "y" ? [a, length, b] : [a, b, length]);
  put(c, dims(2 * hl, 2 * hs), "metal", true, { hidden: true, metal: true, id });
  put(c, dims(2 * hs, 2 * hl), "metal", true, { hidden: true, metal: true, id });
}
// A pipe along axis "x" | "y" | "z". o.flanges = offsets (from the pipe's centre) of bolted flange pairs;
// o.brackets = offsets of wall brackets, with o.wall = direction to the wall and o.wallDist = distance from the pipe centre to it.
function pipe(axis, centre, length, radius, material = "rust", o = {}) {
  const seg = o.segments ?? 16, k = AXIS_INDEX[axis];
  cyl(axis, centre, length, radius, material, seg);
  if (o.solid !== false) roundCollider(axis, centre, length, radius, o.id ?? "pipe");
  const at = (t) => { const q = [...centre]; q[k] += t; return q; };
  for (const t of o.flanges ?? []) {
    cyl(axis, at(t), 0.06, radius + 0.06, "metal", seg);
    cyl(axis, at(t + 0.1), 0.06, radius + 0.06, "metal", seg);
  }
  if (o.wall) {
    const [dx, dy, dz] = o.wall, reach = o.wallDist - radius;
    for (const t of o.brackets ?? []) {
      const q = at(t), m = radius + reach / 2;
      cyl(axis, q, 0.07, radius + 0.025, "dark", seg);
      const size = [0.1, 0.1, 0.1];
      size[AXIS_INDEX[dx ? "x" : dy ? "y" : "z"]] = reach;
      put([q[0] + dx * m, q[1] + dy * m, q[2] + dz * m], size, "dark", false);
    }
  }
}
function barrel(x, z, base = 0, material = "redpaint") {
  const r = 0.29, h = 0.9;
  cyl("y", [x, base + h / 2, z], h, r, material);
  for (const y of [0.18, 0.72]) cyl("y", [x, base + y, z], 0.05, r + 0.018, "dark");   // rolled hoops
  cyl("y", [x, base + h + 0.008, z], 0.016, r - 0.04, "dark");                          // lid
  roundCollider("y", [x, base + h / 2, z], h, r, "barrel");
}

// ---- Block letters (5x5 pixel font): text(face, x, y, z, "WORDS", pixelSize, material) ----
var GLYPHS = {
  A: [".XXX.", "X...X", "XXXXX", "X...X", "X...X"], C: [".XXXX", "X....", "X....", "X....", ".XXXX"],
  D: ["XXXX.", "X...X", "X...X", "X...X", "XXXX."], E: ["XXXXX", "X....", "XXXX.", "X....", "XXXXX"],
  G: [".XXXX", "X....", "X..XX", "X...X", ".XXXX"], H: ["X...X", "X...X", "XXXXX", "X...X", "X...X"],
  I: ["XXXXX", "..X..", "..X..", "..X..", "XXXXX"], M: ["X...X", "XX.XX", "X.X.X", "X...X", "X...X"],
  N: ["X...X", "XX..X", "X.X.X", "X..XX", "X...X"], O: [".XXX.", "X...X", "X...X", "X...X", ".XXX."],
  P: ["XXXX.", "X...X", "XXXX.", "X....", "X...."], R: ["XXXX.", "X...X", "XXXX.", "X..X.", "X...X"],
  S: [".XXXX", "X....", ".XXX.", "....X", "XXXX."], T: ["XXXXX", "..X..", "..X..", "..X..", "..X.."],
  W: ["X...X", "X...X", "X.X.X", "XX.XX", "X...X"]
};
// (cx, cy, cz) = centre of the text on the wall plane; face = which way the wall faces ("+z", "-z", "+x", "-x").
function text(face, cx, cy, cz, str, px, material, depth = 0.02) {
  const cols = str.length * 6 - 1, uSign = { "+z": 1, "-z": -1, "+x": -1, "-x": 1 }[face];
  const lit = (c, r) => c % 6 < 5 && GLYPHS[str[Math.floor(c / 6)]]?.[r][c % 6] === "X";
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < cols; c++) {
      if (!lit(c, r)) continue;
      let e = c;
      while (e + 1 < cols && lit(e + 1, r)) e++;
      onWall(face, cx, cy, cz, uSign * ((c + e) / 2 - (cols - 1) / 2) * px, (2 - r) * px, depth / 2, (e - c + 1) * px, px, depth, material);
      c = e;
    }
  }
}
// A wall lantern with a warm halo, like the ones beside GILLA's hallway door. cy = centre height.
function lantern(face, cx, cy, cz) {
  onWall(face, cx, cy, cz, 0, 0, 0.012, 1.5, 1.5, 0.004, "glow");        // halo on the wall
  onWall(face, cx, cy, cz, 0, 0, 0.03, 0.2, 0.42, 0.06, "dark");         // back plate
  onWall(face, cx, cy, cz, 0, 0, 0.11, 0.15, 0.28, 0.1, "lamp");         // glowing body
  for (const du of [-0.085, 0.085]) onWall(face, cx, cy, cz, du, 0, 0.11, 0.025, 0.3, 0.12, "dark"); // frame posts
  onWall(face, cx, cy, cz, 0, 0.165, 0.11, 0.22, 0.04, 0.16, "dark");    // cap
  onWall(face, cx, cy, cz, 0, -0.165, 0.11, 0.2, 0.03, 0.14, "dark");    // base
}
// A closed lattice gate in a shallow steel frame on a wall that faces -z (z of the wall face = zw), standing on y0.
function latticeGate(xc, zw, y0) {
  const h = 2.2;
  for (const sx of [-1, 1]) put([xc + sx * 1.125, y0 + h / 2, zw - 0.15], [0.25, h, 0.3], "wall");   // jambs
  put([xc, y0 + h + 0.125, zw - 0.15], [2.5, 0.25, 0.3], "wall");                                    // header
  put([xc, y0 + h + 0.125, zw - 0.31], [2.5, 0.22, 0.02], "hazard", false);                          // hazard band on the header
  put([xc, y0 + h / 2, zw - 0.005], [2.0, h, 0.02], "black", false);                                 // dark room behind
  put([xc, y0 + 0.4, zw - 0.2], [2.0, 0.8, 0.05], "rust");                                           // solid lower panel
  put([xc, y0 + 0.1, zw - 0.235], [2.0, 0.2, 0.02], "hazard", false);                                // hazard band on it
  put([xc, y0 + 1.5, zw - 0.2], [2.0, 1.4, 0.04], "lattice");                                        // the gate mesh
  put([xc, y0 + h - 0.04, zw - 0.2], [2.0, 0.08, 0.07], "dark", false);                              // top rail
  put([xc, y0 + h - 0.015, zw - 0.17], [1.4, 0.03, 0.25], "light", false);                           // lamp inside
  put([xc + 1.4, y0 + 1.1, zw - 0.01], [0.14, 0.2, 0.02], "dark", false);                            // button plate
  put([xc + 1.4, y0 + 1.12, zw - 0.025], [0.07, 0.07, 0.02], "screen", false);                       // green button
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
// Hallway portal: hazard threshold and a warm lantern each side of the door.
put([3.5, 0.008, -1.7], [3, 0.016, 0.3], "hazard", false);
for (const x of [1.4, 5.6]) lantern("+z", x, 1.95, -2.0);
// Shop door (behind spawn): the doorway is closed with a metal door and a work-in-progress sign.
{
  const cx = 5.4;
  put([4.16, 1.5, 12.4], [0.12, 3.0, 0.2], "dark");                                // steel frame in the reveal
  put([6.64, 1.5, 12.4], [0.12, 3.0, 0.2], "dark");
  put([cx, 2.94, 12.4], [2.6, 0.12, 0.2], "dark");
  put([cx, 1.44, 12.42], [2.36, 2.88, 0.12], "metal", true, { id: "shop-door" });  // the door leaf (front face z = 12.36)
  for (const y of [0.75, 1.45, 2.4]) put([cx, y, 12.345], [2.28, 0.08, 0.03], "dark", false);   // ribs
  put([cx, 0.2, 12.345], [2.36, 0.3, 0.03], "hazard", false);                      // hazard band along the bottom
  put([cx, 1.0, 12.31], [1.6, 0.06, 0.06], "dark", false);                         // push bar
  for (const dx of [-0.7, 0.7]) put([cx + dx, 1.0, 12.335], [0.04, 0.04, 0.05], "dark", false);
  put([cx, 1.75, 12.335], [1.5, 1.1, 0.05], "yellow", false);                      // the sign plate (front face z = 12.31)
  text("-z", cx, 2.0, 12.31, "WIP", 0.075, "black", 0.016);
  text("-z", cx, 1.62, 12.31, "COMING", 0.03, "black", 0.016);
  text("-z", cx, 1.4, 12.31, "SOON", 0.03, "black", 0.016);
  text("-z", cx, 3.7, 12.0, "SHOP", 0.1, "sign", 0.03);                            // lettering over the doorway
  for (const x of [3.5, 7.3]) lantern("-z", x, 1.95, 11.55);
}
// Storage along the walls: steel shelving with crates, and a cluster of barrels in the front-right corner.
shelf(-5.9, 11.55);
shelf(-6.2, -1.5);
board("+z", -1.0, 1.75, -2.0, 2.3, 1.3, 7);   // framed notice board on the front wall
barrel(7.3, -0.4, 0, "redpaint");
barrel(6.65, -0.55, 0, "pipe");
barrel(7.35, 0.3, 0, "yellow");
// A big rusty pipe along the right wall, bolted to the wall and rising into the ceiling by the front wall.
pipe("z", [7.15, 3.6, 5.025], 12.95, 0.26, "rust", { flanges: [-5.0, -0.5, 4.2], brackets: [-4, -1.9, 1.0, 5.5], wall: [1, 0, 0], wallDist: 0.85, id: "lobby-pipe" });
ball([7.15, 3.6, -1.45], 0.3, "rust");
pipe("y", [7.15, 4.3, -1.45], 1.4, 0.26, "rust", { solid: false });
// Fire extinguishers on two of the piers.
for (const [x, z, face] of [[-4.4, 3.1, "+z"], [4.4, 8.6, "-z"]]) {
  onWall(face, x, 1.3, z, 0, 0, 0.07, 0.2, 0.5, 0.14, "redpaint");
  onWall(face, x, 1.3, z, 0, 0.3, 0.07, 0.1, 0.08, 0.1, "black");
}
// The loop door: dark steel trim and a hazard strip, so it reads as a way through.
put([-7.97, 1.3, 9.2], [0.06, 2.6, 0.12], "dark", false);
put([-7.97, 1.3, 11.0], [0.06, 2.6, 0.12], "dark", false);
put([-7.955, 2.56, 10.1], [0.05, 0.12, 1.92], "hazard", false);

// ---------------- Corridor ----------------
// Handrail on the right; the big pipe fills the left wall.
rampRail(entryRamp, 4.7, -3, 0, -9, HALL);
for (const x of [2.025, 4.975])
  put([x, entryRamp.top.y + entryRamp.ny * 0.12, entryRamp.top.z + entryRamp.nz * 0.12], [0.05, 0.2, entryRamp.length], "hazard", false, { pitch: entryRamp.pitch });
for (const z of [-4.1, -5.5, -6.9]) chevron(4.98, 1.5 + (z + 3) * 0.25, z);
// A big rusty pipe on the left wall, with flanges and wall brackets. It bends up into the ceiling at the far end.
// It is solid: grab it, stand on it, run along it.
pipe("x", [1.5, 1.3, -3.9], 1.8, 0.32, "rust", { flanges: [0.45], id: "hall-pipe-in" });   // comes out of the left wall...
ball([2.4, 1.3, -3.9], 0.34, "rust");                                                      // ...elbows...
pipe("z", [2.4, 1.3, -6.1], 4.4, 0.32, "rust", { flanges: [-1.2, 1.0], brackets: [-1.6, 0.4, 1.8], wall: [-1, 0, 0], wallDist: 0.4, id: "hall-pipe" }); // ...and runs down the hall
ball([2.4, 1.3, -8.3], 0.34, "rust");
pipe("y", [2.4, 2.3, -8.3], 2.0, 0.32, "rust", { flanges: [-0.4], id: "hall-riser" });
// Cool ceiling lights down the run.
for (const z of [-4.4, -7.6]) put([3.5, 2.56, z], [0.8, 0.06, 0.3], "light", false);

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

// ---------------- Glass room (the lower bay behind the windows) ----------------
// Long wall pipes, rust below and blue above, with collision so you can grab and run along them;
// the blue one turns the corner along the north wall. A red standpipe rises in the south-west corner.
pipe("z", [-15.7, 2.5, 6.2], 10.4, 0.2, "rust", { flanges: [-4.2, -1.2, 1.8, 4.6], brackets: [-3.0, 0.0, 3.0], wall: [-1, 0, 0], wallDist: 0.3, id: "bay-pipe-rust" });
pipe("z", [-15.7, 3.1, 6.2], 10.4, 0.125, "pipe", { flanges: [-3.2, 0.2, 3.6], brackets: [-4.4, -0.8, 2.4], wall: [-1, 0, 0], wallDist: 0.3, id: "bay-pipe-blue" });
ball([-15.7, 3.1, 11.4], 0.16, "pipe");
pipe("x", [-12.55, 3.1, 11.4], 6.3, 0.12, "pipe", { flanges: [-2.4, 0.2, 2.6], brackets: [-1.3, 1.3], wall: [0, 0, 1], wallDist: 0.2, id: "bay-pipe-north" });
pipe("y", [-15.7, -0.05, 0.98], 5.1, 0.14, "redpaint", { flanges: [1.9], id: "bay-riser" });
// Two lattice gates in the north wall above the landing, each with a hazard-striped header and a green button.
latticeGate(-14.3, 11.6, DECK_Y);
latticeGate(-10.9, 11.6, DECK_Y);
// Barrels: a cluster under the landing, another by the foot of the stairs.
barrel(-9.9, 10.5, BAY_FLOOR, "redpaint");
barrel(-9.35, 10.95, BAY_FLOOR, "pipe");
barrel(-9.95, 11.2, BAY_FLOOR, "yellow");
barrel(-14.0, 2.4, BAY_FLOOR, "rust");
barrel(-13.45, 2.95, BAY_FLOOR, "redpaint");
// The step out into window B's reveal: grating deck collision.
put([-8.63, 0.15, 7.1], [0.74, 0.1, 2.6], "metal", true, { hidden: true, id: "bay-grating-window-b" });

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
