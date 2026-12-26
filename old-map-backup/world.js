import * as THREE from "three";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { MAP_BLOCKS, MIRROR_Z, MIRROR_WIDTH, MIRROR_HEIGHT } from "./map.js";
import assets from "./assets.js";
import { mergeGeometries } from "../vendor/buffer-geometry-utils.js";

var SKY = "#0d0f14"; // the dark beyond the lights
// How many metres one copy of each texture covers. Bigger = larger texture.
var TILE = { concrete: 4, wall: 4, metal: 2, dark: 2, wood: 1, grating: 1.2 };

function applyAtmosphere(scene) {
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 18, 60);
}
function makeTileTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, size, size);
  return finishTexture(new THREE.CanvasTexture(canvas), 1);
}
function makeHazardTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f2c811";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#15151a";
  for (const shift of [-size, 0, size]) {
    ctx.beginPath();
    ctx.moveTo(shift, size); ctx.lineTo(shift + size / 2, size);
    ctx.lineTo(shift + size * 1.5, 0); ctx.lineTo(shift + size, 0);
    ctx.fill();
  }
  return finishTexture(new THREE.CanvasTexture(canvas), 0.3);
}
function makeLatticeTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 10;
  for (let k = -3; k <= 3; k++) { // diagonal bars both ways: period 64 px, so it tiles cleanly
    ctx.beginPath(); ctx.moveTo(k * 64, 0); ctx.lineTo(k * 64 + size * 2, size * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(k * 64 + size * 2, 0); ctx.lineTo(k * 64, size * 2); ctx.stroke();
  }
  return finishTexture(new THREE.CanvasTexture(canvas), 0.5);
}
function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,196,120,0.85)");
  g.addColorStop(0.35, "rgba(255,170,90,0.35)");
  g.addColorStop(1, "rgba(255,150,70,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function finishTexture(texture, metres) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / metres, 1 / metres);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function blockGeometry(w, h, d) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.getAttribute("uv");
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  faces.forEach(([u, v], face) => {
    for (let i = 0; i < 4; i++) {
      const index = face * 4 + i;
      uv.setXY(index, uv.getX(index) * u, uv.getY(index) * v);
    }
  });
  return geometry;
}

async function buildWorld(scene) {
  applyAtmosphere(scene);
  // Low fill light everywhere, then lamps like the ceiling panels.
  scene.add(new THREE.HemisphereLight("#c9d4e6", "#4a4f5a", 1.25));
  const lamp = (color, power, x, y, z) => {
    const light = new THREE.PointLight(color, power, 0, 1.6);
    light.position.set(x, y, z);
    scene.add(light);
  };
  // Spawn bay light fixtures and their lamps are built below with the bay geometry.
  // Warehouse (floor y = -1.5, ceiling y = 3.5).
  lamp("#eef3ff", 22, -4.5, 2.55, -15.5);
  lamp("#eef3ff", 22, 4.5, 2.55, -15.5);
  lamp("#eef3ff", 22, -4.5, 2.55, -26.5);
  lamp("#eef3ff", 22, 4.5, 2.55, -26.5);

  const load = (name, metres) => finishTexture(new THREE.TextureLoader().load(assets[name]), metres);
  const metal = load("metal_texture.png", TILE.metal);
  const wallTexture = load("wall_texture.png", TILE.wall);
  const concreteTexture = load("concrete_texture.png", TILE.concrete);
  const gratingTexture = load("grating_texture.png", TILE.grating);
  const wood = new THREE.MeshLambertMaterial({
    map: load("wood_texture.png", TILE.wood),
    color: "#ffffff",
    emissive: "#2a180d",
    emissiveIntensity: 0.5
  });
  const materials = new Map([
    ["concrete", new THREE.MeshLambertMaterial({ map: concreteTexture, color: "#c8cacf" })],
    ["wall", new THREE.MeshLambertMaterial({ map: wallTexture })],
    ["plaster", new THREE.MeshLambertMaterial({ map: wallTexture, color: "#ecdfca" })],
    ["metal", new THREE.MeshLambertMaterial({ map: metal })],
    ["grating", new THREE.MeshLambertMaterial({
      map: gratingTexture, color: "#f0f3f5", side: THREE.DoubleSide,
      transparent: true, alphaTest: 0.3, depthWrite: true
    })],
    ["dark", new THREE.MeshLambertMaterial({ map: metal, color: "#3a3d44" })],
    ["pipe", new THREE.MeshLambertMaterial({ map: metal, color: "#2f55d8" })],
    ["yellow", new THREE.MeshLambertMaterial({ map: metal, color: "#e0b020" })],
    ["rust", new THREE.MeshLambertMaterial({ map: metal, color: "#7d4f3d" })],
    ["redpaint", new THREE.MeshLambertMaterial({ map: metal, color: "#a13228" })],
    ["wood", wood],
    ["black", new THREE.MeshLambertMaterial({ color: "#0c0d10" })],
    ["desk", new THREE.MeshLambertMaterial({ map: wallTexture, color: "#f2ede4", emissive: "#4b463f", emissiveIntensity: 0.4 })],
    ["glass", new THREE.MeshLambertMaterial({
      color: "#cfe4ec", transparent: true, opacity: 0.18, depthWrite: false,
      emissive: "#4b6470", emissiveIntensity: 0.35
    })],
    ["sign", new THREE.MeshLambertMaterial({ map: metal, color: "#edf1f6", emissive: "#8f9db0", emissiveIntensity: 0.55 })],
    ["hazard", new THREE.MeshLambertMaterial({ map: makeHazardTexture() })],
    ["lattice", new THREE.MeshLambertMaterial({
      map: makeLatticeTexture(), color: "#8f959d", side: THREE.DoubleSide, transparent: true, alphaTest: 0.4
    })],
    ["glow", new THREE.MeshBasicMaterial({
      map: makeGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    })],
    ["lamp", new THREE.MeshBasicMaterial({ color: "#ffd9a2", fog: false })],
    ["light", new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false })],
    ["red", new THREE.MeshBasicMaterial({ color: "#ff3b30" })],
    ["screen", new THREE.MeshBasicMaterial({ color: "#8dffb0" })]
  ]);

  // Merge all ordinary boxes into one mesh per material. Crate blocks are
  // drawn from crate.obj with the same wood texture instead.
  let tile;
  const batches = new Map();
  const crateBlocks = [];
  for (const block of MAP_BLOCKS) {
    if (block.model === "crate") {
      crateBlocks.push(block);
      continue;
    }
    if (block.hidden) continue; // collision / step-sound only; drawn as custom geometry
    const key = block.material ?? block.color;
    let material = materials.get(key);
    if (!material) {
      tile ??= makeTileTexture();
      material = new THREE.MeshLambertMaterial({ color: block.color ?? "#ff00ff", map: tile });
      materials.set(key, material);
    }
    let geometry;
    if (block.cylinder) { // round pipes, barrels, flanges: { axis: "x" | "y" | "z", radius, length, segments }
      const { axis, radius, length, segments = 14 } = block.cylinder;
      geometry = new THREE.CylinderGeometry(radius, radius, length, segments, 1, false);
      const uv = geometry.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * radius, uv.getY(i) * length);
      if (axis === "x") geometry.rotateZ(Math.PI / 2);
      else if (axis === "z") geometry.rotateX(Math.PI / 2);
    } else if (block.sphere) { // pipe elbows
      const { radius } = block.sphere;
      geometry = new THREE.SphereGeometry(radius, 14, 10);
      const uv = geometry.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * radius, uv.getY(i) * Math.PI * radius);
    } else if (block.material === "glow") {
      geometry = new THREE.BoxGeometry(...block.size); // 0..1 UVs so the gradient fits the face
    } else {
      geometry = blockGeometry(...block.size);
    }
    if (block.pitch) geometry.rotateX(block.pitch);
    if (block.yaw) geometry.rotateY(block.yaw);
    geometry.translate(...block.centre);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  for (const [material, geometries] of batches) {
    const merged = mergeGeometries(geometries);
    scene.add(new THREE.Mesh(merged, material));
    geometries.forEach((g) => g.dispose());
  }

  // New crate model: crate.obj (with crate.mtl) mapped with wood_texture.png.
  if (crateBlocks.length > 0) {
    const crateTemplate = await new OBJLoader().loadAsync(assets["crate.obj"]);
    let crateGeometry = null;
    crateTemplate.traverse((node) => {
      if (!crateGeometry && node.isMesh) crateGeometry = node.geometry;
    });
    if (!crateGeometry) throw new Error("crate.obj has no mesh");
    if (!crateGeometry.getAttribute("normal")) crateGeometry.computeVertexNormals();
    const crates = new THREE.InstancedMesh(crateGeometry, wood, crateBlocks.length);
    crates.name = "crates";
    const dummy = new THREE.Object3D();
    crateBlocks.forEach((block, index) => {
      dummy.position.set(...block.centre);
      dummy.rotation.set(0, block.yaw ?? 0, 0);
      dummy.scale.set(...block.size);
      dummy.updateMatrix();
      crates.setMatrixAt(index, dummy.matrix);
    });
    crates.instanceMatrix.needsUpdate = true;
    crates.frustumCulled = false;
    scene.add(crates);
  }

  // ---- Spawn bay: GILLA-style ceiling light panels and window-bay fittings ----
  const bayParts = new Map(); // material name -> geometries, merged into one mesh per material
  const addPart = (mat, geometry) => {
    if (!bayParts.has(mat)) bayParts.set(mat, []);
    bayParts.get(mat).push(geometry);
  };
  const addBox = (mat, size, pos) => {
    const g = new THREE.BoxGeometry(...size);
    g.translate(...pos);
    addPart(mat, g);
  };
  const addCyl = (mat, rTop, rBot, h, seg, pos, axis = "y", open = false) => {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open);
    if (axis === "x") g.rotateZ(Math.PI / 2);
    else if (axis === "z") g.rotateX(Math.PI / 2);
    g.translate(...pos);
    addPart(mat, g);
  };
  const addRing = (mat, R, tube, pos, axis = "y", seg = 16) => {
    const g = new THREE.TorusGeometry(R, tube, 5, seg);
    if (axis === "x") g.rotateY(Math.PI / 2);
    else if (axis === "y") g.rotateX(Math.PI / 2);
    g.translate(...pos);
    addPart(mat, g);
  };
  // Surface-mounted rectangular light panel: thin dark rim around a glowing
  // lens, on a shallow back plate. GILLA's lobby ceiling is lined with these.
  const addPanel = (x, z, power, color, opts = {}) => {
    const { w = 1.2, d = 0.76, ceiling = 5.0 } = opts;
    const rim = 0.05, rimW = 0.05;
    addBox("dark", [w + rim * 2, 0.03, d + rim * 2], [x, ceiling - 0.015, z]); // back plate
    addBox("light", [w, 0.035, d], [x, ceiling - 0.06, z]);                    // lens
    addBox("dark", [w + rim * 2, rim, rimW], [x, ceiling - 0.06, z + d / 2 + rimW / 2]);
    addBox("dark", [w + rim * 2, rim, rimW], [x, ceiling - 0.06, z - d / 2 - rimW / 2]);
    addBox("dark", [rimW, rim, d], [x + w / 2 + rimW / 2, ceiling - 0.06, z]);
    addBox("dark", [rimW, rim, d], [x - w / 2 - rimW / 2, ceiling - 0.06, z]);
    if (power > 0) {
      const light = new THREE.PointLight(color, power, 0, 1.6);
      light.position.set(x, ceiling - 0.7, z);
      scene.add(light);
    }
  };
  // [x, z, power, colour]: three rows of warm-white panels across the lobby.
  const LOBBY_PANELS = [
    [-4.6, 1.0, 9.5, "#fff1dd"], [4.6, 1.0, 9.5, "#fff1dd"],
    [-4.6, 5.4, 9.5, "#fff1dd"], [0.0, 5.4, 11, "#fff3e2"], [4.6, 5.4, 9.5, "#fff1dd"],
    [-4.6, 10.1, 9.5, "#fff2df"], [0.0, 10.1, 9.5, "#fff2df"], [4.6, 10.1, 9.5, "#fff2df"]
  ];
  for (const [x, z, power, color] of LOBBY_PANELS) addPanel(x, z, power, color);

  // Service hallway ceiling panels: narrow cool fixtures along the hallway run.
  for (const z of [-11.2, -6.3, -1.4])
    addPanel(-12.0, z, 3.0, "#e8eef8", { w: 0.36, d: 1.15, ceiling: 1.8 });

  // Lower service bay: tall grey room (floor -2.6, ceiling 4.6) with cool
  // ceiling panels, wall lights, rusty wall pipes, a red standpipe and the
  // steel frame for the high bar-grating gallery (grating_texture.png).
  const BAY_FLOOR = -2.6, BAY_CEIL = 4.6, DECK_Y = 0.2, FR = 0.08;
  addPanel(-13.2, 2.8, 7.5, "#dfe9f5", { w: 1.2, d: 0.7, ceiling: BAY_CEIL });
  addPanel(-10.4, 6.7, 5.5, "#dfe9f5", { w: 1.0, d: 0.66, ceiling: BAY_CEIL });
  addPanel(-12.5, 10.3, 6.5, "#dfe9f5", { w: 1.1, d: 0.7, ceiling: BAY_CEIL });
  // Small lamps under the grating decks and the upper landing.
  const addUnderLight = (x, z, power, ceiling) => {
    addBox("dark", [0.5, 0.03, 0.5], [x, ceiling - 0.015, z]);
    addBox("light", [0.34, 0.02, 0.34], [x, ceiling - 0.04, z]);
    const light = new THREE.PointLight("#dfe9f5", power, 0, 1.6);
    light.position.set(x, ceiling - 0.85, z);
    scene.add(light);
  };
  addUnderLight(-10.45, 2.5, 3.5, DECK_Y - 0.10);
  addUnderLight(-10.0, 6.6, 3.5, DECK_Y - 0.10);
  addUnderLight(-12.5, 10.2, 3.5, -0.10);
  // Square wall lights under the gallery and on the west wall.
  addBox("dark", [0.42, 0.42, 0.05], [-10.9, -0.8, 0.83]);
  addBox("light", [0.3, 0.3, 0.03], [-10.9, -0.8, 0.86]);
  addBox("dark", [0.05, 0.42, 0.42], [-15.97, 0.2, 2.6]);
  addBox("light", [0.03, 0.3, 0.3], [-15.94, 0.2, 2.6]);
  for (const [x, y, z, power] of [[-10.9, -0.8, 1.35, 2.8], [-15.35, 0.2, 2.6, 3.2]]) {
    const light = new THREE.PointLight("#dfe9f5", power, 0, 1.6);
    light.position.set(x, y, z);
    scene.add(light);
  }
  // The wall pipes and the red standpipe are built from map.js now (round, with collision).
  // High bar-grating gallery (top y = 0.2): window deck and north catwalk.
  // The grating planes use metre UVs, so the texture repeats every TILE.grating.
  // One plane per deck: the material is double-sided, so the same single layer
  // of bars is seen from above and from below (no second underside layer).
  const addGrating = (x0, x1, z0, z1, y) => {
    const w = x1 - x0, d = z1 - z0;
    const g = new THREE.PlaneGeometry(w, d);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    addPart("grating", g);
  };
  const addGratingDeck = (x0, x1, z0, z1, topY) => {
    // Single layer of bars on the inner panel (visible from both sides).
    addGrating(x0 + FR, x1 - FR, z0 + FR, z1 - FR, topY - 0.002);
    // Dark steel perimeter frame rails (0.10 deep).
    for (const z of [z0 + FR / 2, z1 - FR / 2])
      addBox("dark", [x1 - x0, 0.10, FR], [(x0 + x1) / 2, topY - 0.05, z]);
    for (const x of [x0 + FR / 2, x1 - FR / 2])
      addBox("dark", [FR, 0.10, z1 - z0 - FR * 2], [x, topY - 0.05, (z0 + z1) / 2]);
    // Joists under the grating.
    const span = x1 - x0 - FR * 2, n = Math.max(1, Math.round((z1 - z0 - FR * 2) / 0.55));
    for (let i = 1; i < n; i++)
      addBox("dark", [span, 0.05, 0.06], [(x0 + x1) / 2, topY - 0.075, z0 + FR + ((z1 - z0 - FR * 2) * i) / n]);
    // Steel legs down to the bay floor.
    const cols = x1 - x0 > 2.5 ? [x0 + 0.05, (x0 + x1) / 2, x1 - 0.05] : [x0 + 0.05, x1 - 0.05];
    const rows = Math.max(1, Math.round((z1 - z0) / 1.4));
    for (const x of cols) for (let i = 0; i <= rows; i++) {
      const z = z0 + 0.08 + ((z1 - z0 - 0.16) * i) / rows;
      addBox("dark", [0.075, topY - 0.10 - BAY_FLOOR, 0.075], [x, (topY - 0.10 + BAY_FLOOR) / 2, z]);
    }
  };
  addGratingDeck(-11.0, -8.26, 0.8, 4.4, DECK_Y);   // deck along the window, east of the open entry
  addGratingDeck(-11.0, -9.0, 4.4, 9.0, DECK_Y);    // catwalk to the upper landing
  addGratingDeck(-9.0, -8.26, 5.8, 8.4, DECK_Y);    // the catwalk's step out into window B's reveal
  // Dark steel handrail on the open (east) side of the concrete stair ramp.
  const stairPitch = Math.atan2(BAY_FLOOR - DECK_Y, -(3.6 - 9.0));
  const railX = -14.13, railY = (BAY_FLOOR + DECK_Y) / 2 + 0.86, railZ = 6.3;
  for (const [dy, thick] of [[0, 0.06], [-0.36, 0.035]]) {
    const g = new THREE.BoxGeometry(0.05, thick, 5.5);
    g.rotateX(stairPitch);
    g.translate(railX, railY + dy, railZ);
    addPart("dark", g);
  }
  for (let i = 0; i <= 5; i++) {
    const s = 0.08 + (i / 5) * 0.84;
    addBox("dark", [0.05, 0.86, 0.05], [railX, DECK_Y + (BAY_FLOOR - DECK_Y) * s + 0.43, 9.0 + (3.6 - 9.0) * s]);
  }
  // Merge the custom spawn-bay pieces into one mesh per material.
  for (const [mat, geoms] of bayParts) {
    const mesh = new THREE.Mesh(mergeGeometries(geoms), materials.get(mat));
    mesh.name = "spawn-bay-" + mat;
    scene.add(mesh);
    geoms.forEach((g) => g.dispose());
  }

  // ---- GRONK logo sign mounted on the wall above the mirror ----
  const SIGN_Y = 3.68, SIGN_W = 4.0, SIGN_H = 1.86;
  const signGroup = new THREE.Group();
  const signFrame = materials.get("dark");
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(SIGN_W, SIGN_H, 0.14), materials.get("sign"));
  signPanel.position.set(0, SIGN_Y, 11.93); // front face z = 11.86
  signGroup.add(signPanel);
  for (const y of [SIGN_Y + SIGN_H / 2 + 0.03, SIGN_Y - SIGN_H / 2 - 0.03]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(SIGN_W + 0.12, 0.08, 0.18), signFrame);
    bar.position.set(0, y, 11.92);
    signGroup.add(bar);
  }
  for (const x of [-(SIGN_W / 2 + 0.03), SIGN_W / 2 + 0.03]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, SIGN_H + 0.1, 0.18), signFrame);
    bar.position.set(x, SIGN_Y, 11.92);
    signGroup.add(bar);
  }
  const logoTexture = new THREE.TextureLoader().load(assets["gronklogo.png"]);
  logoTexture.colorSpace = THREE.SRGBColorSpace;
  logoTexture.anisotropy = 4;
  const logoW = 3.36;
  const logoMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(logoW, logoW * 772 / 2037),
    new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true, alphaTest: 0.05, depthWrite: false })
  );
  logoMesh.name = "gronk-logo";
  logoMesh.rotation.y = Math.PI; // face into the room (-z)
  logoMesh.position.set(0, SIGN_Y, 11.858);
  signGroup.add(logoMesh);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { // corner mounting bolts
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8), signFrame);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(sx * 1.88, SIGN_Y + sy * 0.8, 11.85);
    signGroup.add(bolt);
  }
  scene.add(signGroup);

  // ---- Mirror mounted against the back lobby wall (plane z = MIRROR_Z) ----
  // It is a real planar reflection: a virtual camera mirrored behind the
  // glass renders the actual room and the actual monkey, so left/right and
  // every movement line up like a real mirror.
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 0, MIRROR_Z);
  const mirrorTarget = new THREE.WebGLRenderTarget(1024, 1024, { samples: 4 });
  mirrorTarget.texture.colorSpace = THREE.SRGBColorSpace;
  const textureMatrix = new THREE.Matrix4();
  const mirrorMaterial = new THREE.ShaderMaterial({
    name: "gronk-mirror",
    uniforms: {
      tDiffuse: { value: mirrorTarget.texture },
      textureMatrix: { value: textureMatrix },
      tint: { value: new THREE.Color("#e4edf5") }
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec3 tint;
      varying vec4 vUv;
      void main() {
        vec4 base = texture2DProj(tDiffuse, vUv);
        gl_FragColor = vec4(base.rgb * tint, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(MIRROR_WIDTH, MIRROR_HEIGHT), mirrorMaterial);
  glass.name = "mirror-glass";
  glass.rotation.y = Math.PI; // face into the lobby (-z)
  glass.position.set(0, MIRROR_HEIGHT / 2, 0);
  mirrorGroup.add(glass);
  const frameMaterial = materials.get("dark");
  const bar = (w, h, d, x, y) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMaterial);
    mesh.position.set(x, y, 0.02);
    mirrorGroup.add(mesh);
  };
  bar(MIRROR_WIDTH + 0.2, 0.1, 0.1, 0, MIRROR_HEIGHT + 0.05);
  bar(MIRROR_WIDTH + 0.2, 0.1, 0.1, 0, 0.05);
  bar(0.1, MIRROR_HEIGHT + 0.1, 0.1, -(MIRROR_WIDTH / 2 + 0.05), MIRROR_HEIGHT / 2);
  bar(0.1, MIRROR_HEIGHT + 0.1, 0.1, MIRROR_WIDTH / 2 + 0.05, MIRROR_HEIGHT / 2);
  scene.add(mirrorGroup);
  mirrorGroup.updateMatrixWorld(true);

  const mirrorCamera = new THREE.PerspectiveCamera();
  const mirrorNormal = new THREE.Vector3(0, 0, -1); // points out of the wall into the lobby
  const mirrorPoint = new THREE.Vector3(0, 0, MIRROR_Z);
  const mirrorPlane = new THREE.Plane();
  const clipPlane = new THREE.Vector4();
  const clipQ = new THREE.Vector4();
  const lookForward = new THREE.Vector3();
  const lookUp = new THREE.Vector3();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  // viewPos / viewQuat: the viewer's eye in world space; projectionMatrix:
  // the main camera's clean perspective projection.
  function updateMirror(viewPos, viewQuat, projectionMatrix, near, far) {
    mirrorGroup.updateMatrixWorld(true);
    // Mirror the viewpoint across z = MIRROR_Z.
    mirrorCamera.position.set(viewPos.x, viewPos.y, 2 * MIRROR_Z - viewPos.z);
    lookForward.set(0, 0, -1).applyQuaternion(viewQuat);
    lookForward.z = -lookForward.z;
    lookUp.set(0, 1, 0).applyQuaternion(viewQuat);
    lookUp.z = -lookUp.z;
    mirrorCamera.up.copy(lookUp);
    mirrorCamera.lookAt(
      mirrorCamera.position.x + lookForward.x,
      mirrorCamera.position.y + lookForward.y,
      mirrorCamera.position.z + lookForward.z
    );
    mirrorCamera.near = near;
    mirrorCamera.far = far;
    mirrorCamera.updateMatrixWorld();
    mirrorCamera.projectionMatrix.copy(projectionMatrix);
    // The reflected image is horizontally flipped; mirror the view offset too.
    mirrorCamera.projectionMatrix.elements[8] *= -1;
    mirrorCamera.projectionMatrix.elements[12] *= -1;
    mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();
    // Projective texture matrix: maps each point of the glass to its texel.
    textureMatrix.copy(bias)
      .multiply(mirrorCamera.projectionMatrix)
      .multiply(mirrorCamera.matrixWorldInverse)
      .multiply(glass.matrixWorld);
    // Oblique near plane = the mirror plane, so the wall behind the glass
    // never blocks the reflected view.
    mirrorPlane.setFromNormalAndCoplanarPoint(mirrorNormal, mirrorPoint).applyMatrix4(mirrorCamera.matrixWorldInverse);
    clipPlane.set(mirrorPlane.normal.x, mirrorPlane.normal.y, mirrorPlane.normal.z, mirrorPlane.constant);
    const e = mirrorCamera.projectionMatrix.elements;
    clipQ.x = (Math.sign(clipPlane.x) + e[8]) / e[0];
    clipQ.y = (Math.sign(clipPlane.y) + e[9]) / e[5];
    clipQ.z = -1.0;
    clipQ.w = (1.0 + e[10]) / e[14];
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(clipQ));
    e[2] = clipPlane.x;
    e[6] = clipPlane.y;
    e[10] = clipPlane.z + 1.0;
    e[14] = clipPlane.w;
    mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();
  }

  // Render the room from the mirrored viewpoint into the mirror texture.
  // The caller shows the monkey's head while this runs (VR hides it from the
  // player's own eyes) and restores it before the normal view is drawn.
  function renderMirror(renderer, sceneToRender) {
    const oldTarget = renderer.getRenderTarget();
    const xrEnabled = renderer.xr.enabled;
    renderer.xr.enabled = false;
    mirrorGroup.visible = false;
    renderer.setRenderTarget(mirrorTarget);
    renderer.state.buffers.depth.setMask(true);
    renderer.render(sceneToRender, mirrorCamera);
    renderer.setRenderTarget(oldTarget);
    renderer.xr.enabled = xrEnabled;
    mirrorGroup.visible = true;
  }

  return {
    mirror: {
      target: mirrorTarget,
      camera: mirrorCamera,
      group: mirrorGroup,
      glass,
      material: mirrorMaterial,
      update: updateMirror,
      render: renderMirror
    }
  };
}

export { SKY, applyAtmosphere, buildWorld };
