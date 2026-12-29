// Draws the map described in map.js: materials, models, pipes, signs and the mirror.
// All light on the map is worked out once while loading (see LightBaker in level.js) and stored
// in the corners of the geometry, so the headset never has to calculate a lamp.
import * as THREE from "three";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { mergeGeometries } from "../vendor/buffer-geometry-utils.js";
import { BLOCKS, GATES, LEVEL, LIGHTS, MIRRORS, PIPES, PODIUMS, PROPS, RAMPS, ROOMS, SHADERS, SHADOWS, SHAFTS, SIGNS, STATUES, VIEWS, WALKWAYS, placeOf } from "./map.js";
import { LightBaker, tone } from "./level.js";
import { LOBBY } from "./splash_map.js";
import { dotTexture, labelTexture, picture } from "./signs.js";
import { buildKeys, screenTexture } from "./computer.js";
import { buildGlass } from "./glass.js";
import { buildStatue } from "./statue.js";
import { UNDERTOW_FUR, loadUndertow } from "./undertow.js";
import { buildButtons } from "./buttons.js";
import { FUR, RICTUS_SIZE } from "./rictus.js";
import { retry } from "./retry.js";
import assets from "./assets.js";

export const MIST = { color: "#a5d0f2", near: 5, far: 80 }; // the damp air of the pool: the other end only shows up on the way
export const SKY = "#0d0f14"; // the dark beyond the walls
export function applyAtmosphere(scene, place = "main") {
  if (place === "splash") { scene.background = new THREE.Color(MIST.color); scene.fog = new THREE.Fog(MIST.color, MIST.near, MIST.far); return; }
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog("#2a2c32", 20, 110);
}

// ---- Materials: name -> [texture, metres one copy covers, colour, brightness] ----
const TEXTURED = {
  plaster: ["plaster.jpg", 5.2, "#f4eee4"], concrete: ["concrete_texture.png", 4, "#f6f1ea", 1.5], slabs: ["floor_slabs.jpg", 5, "#ffffff", 1.05],
  skirting: ["concrete_texture.png", 2, "#8b8781", 0.55],
  dark: ["metal_texture.png", 2, "#5b5f68", 1.15], steel: ["metal_texture.png", 2, "#8b9096", 0.9], podium: ["metal_texture.png", 2, "#7d8088", 0.9],
  chest: ["metal_texture.png", 1.5, "#6b6660", 0.9], counter: ["metal_texture.png", 1.5, "#3d4149", 0.9], keycap: ["wall_texture.png", 0.5, "#b9a095"],
  plastic: ["wall_texture.png", 1.1, "#a59389"], letters: ["plaster.jpg", 2, "#f3f3f0"], shutter: ["worn_paint.jpg", 2.4, "#8a9097"],
  wood: ["crate_wood.jpg", 1, "#ffffff", 1.25], pallet: ["crate_wood.jpg", 1, "#fff2e2", 1.15], plank: ["crate_wood.jpg", 1.6, "#fff4e4", 1.45],
  desk: ["wall_texture.png", 2.4, "#cdbda6"], stone: ["wall_texture.png", 1.2, "#b9bdc2"], stone_dark: ["concrete_texture.png", 1.2, "#c9c3b8", 1.2],
  planter: ["wall_texture.png", 1.4, "#8f8b84"], rust: ["rust.jpg", 1.7, "#ffffff", 1.15], rusty_steel: ["rusty_steel.jpg", 2, "#ffffff", 1.1],
  redpaint: ["worn_paint.jpg", 1.5, "#84302a"], bluepaint: ["worn_paint.jpg", 1.8, "#31456d"], greenpaint: ["worn_paint.jpg", 1.8, "#34503b"],
  yellowpaint: ["worn_paint.jpg", 1.5, "#b8963f"], greypaint: ["worn_paint.jpg", 1.5, "#6d7075"], doorpaint: ["worn_paint.jpg", 2, "#9db0bb"], yellow: ["worn_paint.jpg", 1.5, "#d9a520"]
};
const PLAIN = { black: "#17181b", gold: "#a8793f" };
const GLOWING = {
  light: "#ffffff", light_warm: "#fff0d6", lamp: "#ffe6b8", red_light: "#ff3b2e", green_light: "#36d957", amber_light: "#ffab2e",
  glow_blue: "#4aa0ff", glow_green: "#a4ff3a", glow_red: "#ff4d42", glow_orange: "#ffa838", glow_violet: "#5b3dff"
};

function makeMaterials() {
  const loader = new THREE.TextureLoader(), files = new Map(), materials = new Map(), loading = [];
  const texture = (name, metres) => {
    if (!files.has(name)) files.set(name, retry(() => loader.loadAsync(assets[name])));
    const map = new THREE.Texture();
    loading.push(files.get(name).then((source) => { map.source = source.source; map.needsUpdate = true; }));
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / metres, 1 / metres);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  };
  const add = (name, options) => { const m = new THREE.MeshBasicMaterial(options); m.name = name; materials.set(name, m); return m; };
  for (const [name, [file, metres, color, brightness = 1]] of Object.entries(TEXTURED))
    add(name, { map: texture(file, metres), color: new THREE.Color(color).multiplyScalar(brightness), vertexColors: true });
  for (const [name, color] of Object.entries(PLAIN)) add(name, { color, vertexColors: true });
  for (const [name, color] of Object.entries(GLOWING)) add(name, { color, fog: false }).userData.unlit = true;
  add("hazard", { map: hazardTexture(), vertexColors: true });
  add("grating", { map: texture("grating_texture.png", 1.2), color: new THREE.Color(1.5, 1.5, 1.5), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.35 });
  add("glass", { color: "#bcd4dd", transparent: true, opacity: 0.09, depthWrite: false }).userData.unlit = true;
  add("screen_computer", { map: screenTexture, fog: false }).userData.unlit = true;
  return { materials, ready: Promise.all(loading) };
}
function hazardTexture() {
  const size = 128, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e3b31c"; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#17171a";
  for (const shift of [-size, 0, size]) {
    ctx.beginPath(); ctx.moveTo(shift, size); ctx.lineTo(shift + size / 2, size); ctx.lineTo(shift + size * 1.5, 0); ctx.lineTo(shift + size, 0); ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / 0.42, 1 / 0.42);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// ---- Geometry collected per area and material, then joined into a few big meshes ----
class Batches {
  constructor(baker, materials) { this.baker = baker; this.materials = materials; this.lists = new Map(); this.light = [0, 0, 0]; }
  zone(x, y, z) {
    if (placeOf(x) === "splash") return "splash";
    let best = "lobby", near = Infinity;
    for (const { box, zone, fill } of ROOMS) {
      if (fill) continue;
      const d = [x, y, z].reduce((sum, v, i) => sum + Math.max(box[i][0] - v, v - box[i][1], 0), 0);
      if (d < near) { near = d; best = zone; }
    }
    return best;
  }
  // Bake light into a geometry's corners (moved into place first).
  lit(geometry) {
    const p = geometry.getAttribute("position"), n = geometry.getAttribute("normal");
    const colors = new Float32Array(p.count * 3), seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const key = `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)},${Math.round(nx * 6)},${Math.round(ny * 6)},${Math.round(nz * 6)}`;
      let c = seen.get(key);
      if (!c) { this.baker.sample(x, y, z, nx, ny, nz, false, this.light); c = this.light.map(tone); seen.set(key, c); }
      colors.set(c, i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geometry;
  }
  add(geometry, material, zone) {
    const m = this.materials.get(material);
    if (!m) throw new Error(`Unknown material: ${material}`);
    if (!m.userData.unlit && !geometry.getAttribute("color")) this.lit(geometry);
    geometry.deleteAttribute("normal");
    if (m.userData.unlit) geometry.deleteAttribute("color");
    geometry = geometry.index ? geometry : indexed(geometry);
    const key = `${zone}|${material}`;
    if (!this.lists.has(key)) this.lists.set(key, []);
    this.lists.get(key).push(geometry);
  }
  build(scene) {
    for (const [key, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list), this.materials.get(key.split("|")[1]));
      mesh.name = key;
      mesh.matrixAutoUpdate = false;
      mesh.userData.zone = key.split("|")[0];
      scene.add(mesh);
      list.forEach((g) => g.dispose());
    }
  }
}
function indexed(geometry) {
  geometry.setIndex([...Array(geometry.getAttribute("position").count).keys()]);
  return geometry;
}
function boxGeometry([w, h, d], cell = 0.6) {
  const n = [w, h, d].map((v) => Math.max(1, Math.ceil(v / cell)));
  const g = new THREE.BoxGeometry(w, h, d, ...n);
  const uv = g.getAttribute("uv"), p = g.getAttribute("position"), normal = g.getAttribute("normal");
  for (let i = 0; i < uv.count; i++) { // texture coordinates in metres
    if (Math.abs(normal.getX(i)) > 0.5) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return g;
}

// ---- Walls, floors and ceilings ----
const CELL = 0.42; // size of the squares light is worked out on
function buildShell(baker, batches) {
  const shells = new Map(), light = [0, 0, 0], patches = new Map(), later = [];
  for (const face of LEVEL.faces) {
    const { axis, normal, plane, lo, hi, material, room } = face;
    const [u, v] = [0, 1, 2].filter((a) => a !== axis);
    const key = `${room.zone}|${material}`;
    if (!shells.has(key)) shells.set(key, { position: [], uv: [], color: [], weight: [], index: [], corner: new Map() });
    const shell = shells.get(key);
    const nu = Math.ceil((hi[u] - lo[u]) / CELL), nv = Math.ceil((hi[v] - lo[v]) / CELL);
    const point = [0, 0, 0], n = [0, 0, 0];
    n[axis] = normal; point[axis] = plane;
    const corner = (a, b) => {
      point[u] = lo[u] + ((hi[u] - lo[u]) * a) / nu; point[v] = lo[v] + ((hi[v] - lo[v]) * b) / nv;
      const id = `${axis * 2 + (normal > 0 ? 1 : 0)},${point.map((c) => Math.round(c * 200)).join()}`;
      let index = shell.corner.get(id);
      if (index === undefined) {
        index = shell.weight.length;
        shell.corner.set(id, index);
        shell.position.push(...point); shell.color.push(0, 0, 0); shell.weight.push(0);
        shell.uv.push(axis === 0 ? point[2] : point[0], axis === 1 ? point[2] : point[1]);
      }
      return index;
    };
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) {
      const q = [corner(a, b), corner(a + 1, b), corner(a + 1, b + 1), corner(a, b + 1)];
      point[u] = lo[u] + ((hi[u] - lo[u]) * (a + 0.5)) / nu; point[v] = lo[v] + ((hi[v] - lo[v]) * (b + 0.5)) / nv;
      light.fill(0);
      baker.lamps(...point, ...n, true, light);
      const spot = `${axis * 2 + (normal > 0 ? 1 : 0)},${plane},${Math.floor(point[u] / 1.5)},${Math.floor(point[v] / 1.5)}`, area = ((hi[u] - lo[u]) / nu) * ((hi[v] - lo[v]) / nv);
      let patch = patches.get(spot);
      if (!patch) patches.set(spot, patch = { sum: [0, 0, 0], n: [...n], area: 0, light: [0, 0, 0] });
      patch.area += area;
      for (let c = 0; c < 3; c++) { patch.sum[c] += (point[c] + n[c] * 0.13) * area; patch.light[c] += light[c] * area; }
      later.push([shell, q, [...point], n, [...light]]);
      if (normal === (axis === 1 ? -1 : 1)) shell.index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else shell.index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  // First what the lamps do; then what comes back from the lit walls and floors.
  baker.collect([...patches.values()].map(({ sum, n, area, light }) => ({ x: sum[0] / area, y: sum[1] / area, z: sum[2] / area, n, area, light: light.map((v) => v / area) })));
  for (const [shell, q, point, n, lamps] of later) {
    baker.soft(...point, ...n, light);
    for (const i of q) { for (let c = 0; c < 3; c++) shell.color[i * 3 + c] += light[c] + lamps[c]; shell.weight[i]++; }
  }
  for (const [key, shell] of shells) {
    const g = new THREE.BufferGeometry(), [zone, material] = key.split("|");
    g.setAttribute("position", new THREE.Float32BufferAttribute(shell.position, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(shell.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(shell.color.map((c, i) => tone(c / shell.weight[Math.floor(i / 3)])), 3));
    g.setIndex(shell.index);
    batches.add(g, material, zone);
  }
  // Skirting boards wherever a wall meets the floor.
  const H = 0.24, T = 0.045;
  for (const { axis, normal, plane, y, from, to, room } of LEVEL.edges) {
    const length = to - from + T * 2, at = plane + (normal * T) / 2, middle = (from + to) / 2;
    const g = boxGeometry(axis === 0 ? [T, H, length] : [length, H, T]);
    g.translate(axis === 0 ? at : middle, y + H / 2, axis === 0 ? middle : at);
    batches.add(g, room.skirting, room.zone);
  }
}
function buildRamp({ x, zHigh, yHigh, zLow, yLow }, baker, batches) {
  const nx = Math.ceil((x[1] - x[0]) / CELL), nz = Math.ceil(Math.abs(zLow - zHigh) / CELL);
  const slope = Math.hypot(zLow - zHigh, yLow - yHigh), ny = Math.abs(zLow - zHigh) / slope, nzz = ((yHigh - yLow) / slope) * Math.sign(zLow - zHigh);
  const position = [], normal = [], uv = [], color = [], index = [], light = [0, 0, 0];
  const point = (px, py, pz, n, u, v, soft) => {
    position.push(px, py, pz); normal.push(...n); uv.push(u, v);
    baker.sample(px, py + (soft ? 0.12 : 0), pz, ...n, soft, light);
    color.push(...light.map(tone));
    return position.length / 3 - 1;
  };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const t = j / nz, px = x[0] + ((x[1] - x[0]) * i) / nx, pz = zHigh + (zLow - zHigh) * t;
    point(Math.min(Math.max(px, x[0]), x[1]), yHigh + (yLow - yHigh) * t, pz, [0, ny, nzz], px, pz, true);
  }
  const up = zLow > zHigh;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1;
    if (up) index.push(a, d, c, a, c, b); else index.push(a, c, d, a, b, c);
  }
  for (const side of [-1, 1]) for (let j = 0; j < nz; j++) { // the open sides
    const px = side < 0 ? x[0] : x[1], n = [side, 0, 0];
    const [z0, z1] = [j, j + 1].map((k) => zHigh + ((zLow - zHigh) * k) / nz), [y0, y1] = [j, j + 1].map((k) => yHigh + ((yLow - yHigh) * k) / nz);
    const q = [point(px, yLow, z0, n, z0, yLow), point(px, yLow, z1, n, z1, yLow), point(px, y1, z1, n, z1, y1), point(px, y0, z0, n, z0, y0)];
    if ((side > 0) === up) index.push(q[0], q[2], q[1], q[0], q[3], q[2]); else index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  batches.add(g, "concrete", batches.zone((x[0] + x[1]) / 2, Math.max(yHigh, yLow) + 0.2, (zHigh + zLow) / 2));
}

// ---- Models ----
async function loadModels() {
  const names = [...new Set([...PROPS.map((p) => p.model), "gate", "pipe_flange", "pipe_strap"])];
  const loader = new OBJLoader(), models = new Map();
  await Promise.all(names.map(async (name) => {
    const root = await retry(() => loader.loadAsync(name === "crate" ? assets["crate.obj"] : `./models/${name}.obj`));
    const parts = [];
    root.traverse((node) => {
      if (!node.isMesh) return;
      const g = node.geometry, list = Array.isArray(node.material) ? node.material : [node.material];
      const groups = g.groups.length ? g.groups : [{ start: 0, count: g.getAttribute("position").count, materialIndex: 0 }];
      for (const { start, count, materialIndex } of groups) {
        const part = new THREE.BufferGeometry();
        for (const [key, size] of [["position", 3], ["normal", 3], ["uv", 2]])
          part.setAttribute(key, new THREE.BufferAttribute(g.getAttribute(key).array.slice(start * size, (start + count) * size), size));
        parts.push({ geometry: part, material: name === "crate" ? "wood" : list[materialIndex].name });
      }
    });
    if (!parts.length) throw new Error(`${name}.obj has no mesh`);
    models.set(name, parts);
  }));
  return models;
}
const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), tip = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);
function placed(geometry, m) { return geometry.clone().applyMatrix4(m); }
function buildProps(models, batches) {
  for (const { model, pos, yaw, scale, paint, tilt } of PROPS) {
    turn.setFromAxisAngle(UP, yaw);
    if (tilt) turn.multiply(tip.setFromAxisAngle(SIDE, tilt));
    matrix.compose(new THREE.Vector3(...pos), turn, new THREE.Vector3(scale, scale, scale));
    const zone = batches.zone(...pos);
    for (const { geometry, material } of models.get(model)) {
      const g = placed(geometry, matrix);
      if (model === "crate") { // darken the sunken panels so the frame stands out from far away
        const local = geometry.getAttribute("position"), colors = batches.lit(g).getAttribute("color");
        for (let i = 0; i < local.count; i++) {
          if (Math.max(Math.abs(local.getX(i)), Math.abs(local.getY(i)), Math.abs(local.getZ(i))) > 0.49) continue;
          colors.setXYZ(i, colors.getX(i) * 0.66, colors.getY(i) * 0.64, colors.getZ(i) * 0.62);
        }
      }
      batches.add(g, material === "paint" ? paint : material, zone);
    }
  }
}

// ---- Pipes: a round tube with elbows, bolted flanges, straps and wall brackets ----
function buildPipe({ path, radius, material, wall, reach, spacing = 3 }, models, batches) {
  const P = path.map((p) => new THREE.Vector3(...p)), rings = [], bend = radius * 1.7, joints = [];
  const middle = P[0].clone().lerp(P[P.length - 1], 0.5), zone = batches.zone(...middle);
  let from = P[0].clone();
  for (let i = 1; i < P.length; i++) {
    const dir = P[i].clone().sub(P[i - 1]).normalize(), last = i === P.length - 1;
    const to = last ? P[i].clone() : P[i].clone().addScaledVector(dir, -bend);
    const length = from.distanceTo(to), steps = Math.max(1, Math.ceil(length / 0.5));
    for (let k = 0; k <= steps; k++) rings.push([from.clone().lerp(to, k / steps), dir.clone()]);
    const bolted = Math.max(1, Math.round(length / spacing));
    for (let k = 0; k <= bolted; k++) joints.push([from.clone().lerp(to, Math.min(Math.max(k / bolted, 0.04 / length), 1 - 0.04 / length)), dir.clone()]);
    if (wall) for (let k = 0; k < bolted; k++) { // strap and bracket halfway between flanges
      const at = from.clone().lerp(to, (k + 0.5) / bolted);
      strap(at, dir);
    }
    if (last) break;
    const next = P[i + 1].clone().sub(P[i]).normalize(), centre = to.clone().addScaledVector(next, bend);
    for (let k = 1; k < 8; k++) {
      const a = (k / 8) * (Math.PI / 2);
      rings.push([centre.clone().addScaledVector(next, -bend * Math.cos(a)).addScaledVector(dir, bend * Math.sin(a)), dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(next, Math.sin(a))]);
    }
    from = P[i].clone().addScaledVector(next, bend);
  }
  function strap(at, dir) {
    turn.setFromUnitVectors(SIDE, dir);
    for (const part of models.get("pipe_strap"))
      batches.add(placed(part.geometry, matrix.compose(at, turn, new THREE.Vector3(0.45, radius, radius))), part.material, zone);
    const along = Math.abs(dir.x) > 0.5 ? 0 : 2, size = [0.16, 0.13, 0.16];
    size[along === 0 ? 2 : 0] = reach;
    const g = boxGeometry(size);
    g.translate(at.x + (wall[0] * reach) / 2, at.y - radius - 0.08, at.z + (wall[2] * reach) / 2);
    batches.add(g, "black", zone);
  }
  for (const [at, dir] of joints) {
    turn.setFromUnitVectors(SIDE, dir);
    for (const part of models.get("pipe_flange"))
      batches.add(placed(part.geometry, matrix.compose(at, turn, new THREE.Vector3(0.34, radius, radius))), part.material === "paint" ? material : part.material, zone);
  }
  // The tube itself, swept through the rings.
  const SEG = 18, position = [], normal = [], uv = [], index = [];
  let across = Math.abs(rings[0][1].y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), run = 0;
  rings.forEach(([at, dir], r) => {
    across = across.addScaledVector(dir, -across.dot(dir)).normalize();
    const other = new THREE.Vector3().crossVectors(dir, across);
    if (r) run += at.distanceTo(rings[r - 1][0]);
    for (let k = 0; k <= SEG; k++) {
      const a = (k / SEG) * Math.PI * 2, n = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
      position.push(at.x + n.x * radius, at.y + n.y * radius, at.z + n.z * radius); normal.push(n.x, n.y, n.z); uv.push(a * radius, run);
      if (r && k < SEG) { const i = r * (SEG + 1) + k, j = i - SEG - 1; index.push(j, j + 1, i, i, j + 1, i + 1); }
    }
  });
  for (const [ring, side] of [[0, -1], [rings.length - 1, 1]]) { // end caps
    const [at, dir] = rings[ring], n = dir.clone().multiplyScalar(side), start = position.length / 3;
    for (let k = 0; k <= SEG; k++) { const i = (ring * (SEG + 1) + k) * 3; position.push(position[i], position[i + 1], position[i + 2]); normal.push(n.x, n.y, n.z); uv.push(k / SEG, 0); }
    position.push(at.x, at.y, at.z); normal.push(n.x, n.y, n.z); uv.push(0.5, 0.3);
    for (let k = 0; k < SEG; k++) side > 0 ? index.push(start + k, start + k + 1, start + SEG + 1) : index.push(start + k + 1, start + k, start + SEG + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  batches.add(g, material, zone);
}

// ---- Soft shadows where things stand on the floor, and light in the air under hanging lamps ----
const RINGS = [[-0.04, 0.62], [0.12, 0.3], [0.42, 0]]; // metres outside the thing, how dark
function buildShadows(scene, batches) {
  const zones = new Map();
  for (const { x, y, z, w, d, yaw } of SHADOWS) {
    const zone = batches.zone(x, y + 0.2, z), c = Math.cos(yaw), s = Math.sin(yaw);
    if (!zones.has(zone)) zones.set(zone, { position: [], color: [], index: [] });
    const { position, color, index } = zones.get(zone), first = position.length / 3;
    for (const [out, dark] of RINGS) for (let k = 0; k < 12; k++) { // rounded corners: three points each
      const side = [[1, 1], [-1, 1], [-1, -1], [1, -1]][Math.floor(k / 3)], a = (Math.floor(k / 3) + (k % 3) / 2) * (Math.PI / 2), r = Math.max(0, out), i = Math.min(0, out);
      const px = side[0] * (w / 2 + i) + Math.cos(a) * r, pz = side[1] * (d / 2 + i) + Math.sin(a) * r;
      position.push(x + px * c + pz * s, y + 0.004, z - px * s + pz * c); color.push(0, 0, 0, dark);
    }
    for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 12; k++) { const p = first + ring * 12 + k, q = first + ring * 12 + ((k + 1) % 12); index.push(p, q, p + 12, q, q + 12, p + 12); }
    for (let k = 1; k < 11; k++) index.push(first, first + k + 1, first + k);
  }
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  for (const [zone, { position, color, index }] of zones) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(color, 4)); g.setIndex(index);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `shadows-${zone}`; mesh.userData.zone = zone; mesh.renderOrder = -1; mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
}
function buildShafts(scene, batches) {
  const zones = new Map();
  for (const { x, y, z, color, top, wide, high } of SHAFTS) {
    const g = new THREE.CylinderGeometry(top, wide, high, 28, 1, true), tint = new THREE.Color(color), n = g.getAttribute("position").count;
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => tint.toArray()).flat(), 3));
    const zone = batches.zone(x, y, z);
    if (!zones.has(zone)) zones.set(zone, []);
    zones.get(zone).push(g.translate(x, y - high / 2, z));
  }
  const material = new THREE.ShaderMaterial({
    name: "light-shaft", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; varying vec3 vColor, vNormalAt, vEye; varying float vHigh;
      void main() { vColor = color; vHigh = uv.y; vec4 at = modelViewMatrix * vec4(position, 1.0); vEye = -at.xyz; vNormalAt = normalMatrix * normal; gl_Position = projectionMatrix * at; }`,
    fragmentShader: `varying vec3 vColor, vNormalAt, vEye; varying float vHigh;
      void main() { float face = abs(dot(normalize(vNormalAt), normalize(vEye))), near = smoothstep(0.4, 2.2, length(vEye)); // no hard edge, and nothing right in front of the eyes
        gl_FragColor = vec4(vColor * 0.115 * face * face * vHigh * vHigh * near, 1.0); }`
  });
  for (const [zone, parts] of zones) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.name = `light-shafts-${zone}`; mesh.userData.zone = zone; mesh.renderOrder = 5; mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
}

// ---- Signs, podium holograms, glass ----
const FACING = { "+z": 0, "-z": Math.PI, "+x": Math.PI / 2, "-x": -Math.PI / 2 };
function buildSigns(scene) {
  for (const { picture: name, face, pos, w, h } of SIGNS) {
    let map;
    if (name === "logo") {
      map = new THREE.TextureLoader().load(assets["gronklogo.png"]);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
    } else map = picture(name);
    const material = new THREE.MeshBasicMaterial({ map, transparent: name === "logo", color: name === "logo" || name === "closed" ? "#d8d2c6" : "#ffffff" });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.name = `sign-${name}`;
    mesh.position.set(...pos);
    mesh.rotation.y = FACING[face];
    scene.add(mesh);
  }
}
function buildPodiums(scene, materials, monkey, undertow, lit) {
  const dots = dotTexture();
  dots.repeat.set(52, 1);
  for (const { x, y, z, yaw, color, text, mode } of PODIUMS) {
    const tint = materials.get(`glow_${color}`).color, group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    const cone = new THREE.CylinderGeometry(0.71, 0.79, 0.44, 32, 1, true);
    cone.translate(0, 0.28, 0);
    const hologram = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ map: dots, color: tint, alphaTest: 0.5, side: THREE.DoubleSide, fog: false }));
    const words = labelTexture(text, mode ? 4 : 0, text.includes("H")), wide = words.image.width / words.image.height, high = Math.min((0.37 * words.image.height) / 56, (1.7 * 0.83) / wide), arc = wide * high / 0.83, // long words get smaller, so they do not run around the corner
       band = new THREE.CylinderGeometry(0.83, 0.83, high, 16, 1, true, -arc / 2, arc);
    band.translate(0, 0.62, 0);
    const label = new THREE.Mesh(band, new THREE.MeshBasicMaterial({ map: words, color: tint, alphaTest: 0.5, fog: false }));
    label.name = `podium-label-${text}`;
    group.add(hologram, label);
    if (mode) {
      const place = new THREE.Matrix4().compose(new THREE.Vector3(x, y + mode.float, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw + Math.PI), new THREE.Vector3().setScalar(mode.size));
      if (mode.who !== "undertow") scene.add(...buildStatue(monkey, mode.statue, place, lit));
      else if (undertow) scene.add(...buildStatue(undertow, UNDERTOW_FUR, place, lit, { lean: 0.24, size: 0.01, mouth: 1, glow: ["Eyes"] }));
    }
    scene.add(group);
  }
}

// monkey: the gronk model from loadMonkey(), rictus: his model from loadRictus(), or promises of them. The statues are made from them.
export async function buildWorld(scene, monkey, rictus) {
  applyAtmosphere(scene);
  const { materials, ready } = makeMaterials();
  const [models, gronk, monster, undertow] = await Promise.all([loadModels(), monkey, rictus, loadUndertow(), ready]);

  const baker = new LightBaker(ROOMS, LIGHTS);
  baker.rooms.push({ box: [LOBBY.x, [0, LOBBY.top], LOBBY.z], ambient: [0.36, 0.42, 0.46] }); // for the desk and the podium in there; its tiles have their own light
  for (const { x, zHigh, yHigh, zLow, yLow } of RAMPS)
    baker.fill([x, [yLow - 0.5, yHigh], [Math.min(zHigh, zLow), Math.max(zHigh, zLow)]], 1, false, (px, py, pz) => py < yHigh + ((yLow - yHigh) * (pz - zHigh)) / (zLow - zHigh) - 0.05);
  for (const { centre, size, grating } of SHADERS) {
    const box = centre.map((c, i) => [c - size[i] / 2, c + size[i] / 2]);
    if (grating) baker.addMesh([box[0], [box[1][1] - 0.25, box[1][1]], box[2]]);
    else baker.addProp(box);
  }

  const batches = new Batches(baker, materials);
  buildShell(baker, batches);
  for (const ramp of RAMPS) buildRamp(ramp, baker, batches);
  for (const { centre, size, material, shift } of BLOCKS) {
    const g = boxGeometry(size), uv = g.getAttribute("uv");
    if (shift) for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + shift);
    g.translate(...centre);
    batches.add(g, material, batches.zone(...centre));
  }
  buildProps(models, batches);
  for (const pipe of PIPES) buildPipe(pipe, models, batches);
  for (const { x, z, top } of WALKWAYS) { // walkway grating
    const w = x[1] - x[0], d = z[1] - z[0];
    const g = new THREE.PlaneGeometry(w - 0.1, d - 0.1, Math.ceil(w / 0.5), Math.ceil(d / 0.5));
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
    g.rotateX(-Math.PI / 2);
    g.translate((x[0] + x[1]) / 2, top - 0.004, (z[0] + z[1]) / 2);
    batches.add(g, "grating", batches.zone((x[0] + x[1]) / 2, top + 0.2, (z[0] + z[1]) / 2));
  }
  batches.build(scene);
  buildShadows(scene, batches);
  buildShafts(scene, batches);
  const glass = buildGlass(scene, materials.get("glass"));
  buildPodiums(scene, materials, gronk, undertow, (g) => batches.lit(g));
  for (const { who, x, y, z, yaw, size, color, lean } of STATUES) {
    const place = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw + Math.PI), new THREE.Vector3().setScalar(size));
    scene.add(...(who === "rictus" ? buildStatue(monster, FUR, place, (g) => batches.lit(g), { lean, size: RICTUS_SIZE }) : buildStatue(gronk, color, place, (g) => batches.lit(g), { lean })));
  }
  const buttonMeshes = buildButtons(scene);
  buildSigns(scene);
  const keys = buildKeys(scene, (g) => batches.lit(g), materials.get("keycap"));

  // A barrel that can be picked up (objects.js): half as big as the ones on the map, its middle at 0, lit live like the players.
  const barrelParts = models.get("barrel").map(({ geometry, material }) => ({ geometry: geometry.clone().scale(0.5, 0.5, 0.5).translate(0, -0.225, 0), material }));
  const barrelShape = mergeGeometries(barrelParts.map((p) => p.geometry), true), live = new Map();
  const liveMaterial = (name) => { if (!live.has(name)) { const { map, color } = materials.get(name); live.set(name, new THREE.MeshLambertMaterial({ map: map ?? null, color })); } return live.get(name); };
  const makeBarrel = (kind) => { const mesh = new THREE.Mesh(barrelShape, barrelParts.map(({ material }) => liveMaterial(material === "paint" ? `${kind}paint` : material))); mesh.name = `barrel-${kind}`; return mesh; };

  // Gates move, so each one is its own mesh.
  const gateMeshes = GATES.map((gate) => {
    const group = new THREE.Group();
    group.name = `gate-${gate.id}`;
    turn.setFromAxisAngle(UP, gate.yaw);
    matrix.compose(new THREE.Vector3(gate.x, gate.y, gate.z), turn, new THREE.Vector3(gate.width / 3, gate.height / 2.75, 1));
    for (const { geometry, material } of models.get("gate")) group.add(new THREE.Mesh(batches.lit(placed(geometry, matrix)), materials.get(material)));
    scene.add(group);
    return group;
  });

  // Everything knows its area, so areas that cannot be seen from where the player is are skipped.
  const middle = new THREE.Vector3(), bounds = new THREE.Box3(), areas = scene.children.filter((o) => o.isMesh || o.isGroup);
  for (const object of areas) {
    if (object.userData.zone) continue;
    bounds.setFromObject(object).getCenter(middle);
    object.userData.zone = batches.zone(middle.x, middle.y, middle.z);
  }
  let seenFrom = "";
  function hideUnseen(at, everything) {
    const area = batches.zone(at.x, at.y, at.z), state = everything ? "all" : area;
    if (state === seenFrom) return;
    seenFrom = state;
    const seen = new Set(VIEWS[area]);
    for (const object of areas) object.visible = everything || seen.has(object.userData.zone);
  }

  // Can something standing at b be seen by an eye at a? Only as precise as the VIEWS list in map.js.
  const sees = (a, b) => VIEWS[batches.zone(a.x, a.y, a.z)].includes(batches.zone(b.x, b.y, b.z));

  // The monkeys and Rictus are the only things lit live: one soft sky light tinted by the baked light around it.
  const sky = new THREE.HemisphereLight("#ffffff", "#ffffff", Math.PI * 0.72);
  const key = new THREE.DirectionalLight("#ffffff", 1.7);
  key.position.set(0.5, 1, -0.6);
  scene.add(sky, key);
  const above = [0, 0, 0], below = [0, 0, 0], wantSky = new THREE.Color(), wantGround = new THREE.Color();
  // at: the player's head. eye: where the picture is taken from.
  // everything: draw all areas, even hidden ones (test.html, where the camera flies through walls).
  function update(dt, at, eye = at, everything = false) {
    hideUnseen(eye, everything);
    if (placeOf(at.x) === "splash") { above.splice(0, 3, 0.62, 0.8, 0.95); below.splice(0, 3, 0.3, 0.5, 0.62); } // bright and blue everywhere
    else {
      baker.sample(at.x, at.y, at.z, 0, 1, 0, false, above);
      baker.sample(at.x, at.y, at.z, 0, -1, 0, false, below);
    }
    const blend = Math.min(1, dt * 6);
    sky.color.lerp(wantSky.setRGB(...above.map((v) => tone(v) * 0.85)), blend);
    sky.groundColor.lerp(wantGround.setRGB(...above.map((v, i) => tone(v * 0.45 + below[i] * 0.4))), blend);
    key.color.copy(sky.color);
  }
  return { undertow, mirror: buildMirrors(scene, materials), gateMeshes, buttonMeshes, glass, keys, sees, update, makeBarrel };
}

// ---- Mirrors ----
// A real planar reflection: a virtual camera behind the glass draws the actual room and monkey,
// so left/right and every movement line up like a real mirror. They share one picture: nobody can see two of them at once.
function buildMirrors(scene, materials) {
  const target = new THREE.WebGLRenderTarget(1024, 1024, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const textureMatrix = new THREE.Matrix4();
  const material = new THREE.ShaderMaterial({
    name: "gronk-mirror",
    uniforms: { tDiffuse: { value: target.texture }, textureMatrix: { value: textureMatrix }, tint: { value: new THREE.Color("#e4edf5") }, live: { value: 0 }, idle: { value: new THREE.Color() } },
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
      uniform float live; // 0 = too far away to be worth drawing: plain glass
      uniform vec3 idle;
      varying vec4 vUv;
      void main() {
        vec4 base = texture2DProj(tDiffuse, vUv);
        gl_FragColor = vec4(mix(idle, base.rgb * tint, live), 1.0);
        #include <colorspace_fragment>
      }`
  });
  const frame = new THREE.MeshBasicMaterial({ map: materials.get("dark").map, color: "#3b342b" });
  const hung = MIRRORS.map((spot) => {
    const { x, z, width, height, facing } = spot, group = new THREE.Group(), glass = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    group.position.set(x, 0.06, z);
    glass.name = "mirror-glass";
    glass.rotation.y = facing > 0 ? 0 : Math.PI;
    glass.position.set(0, height / 2, 0);
    group.add(glass);
    const bar = (w, h, bx, by) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.09), frame);
      mesh.position.set(bx, by, 0);
      group.add(mesh);
    };
    bar(width + 0.18, 0.09, 0, height + 0.04); bar(width + 0.18, 0.09, 0, -0.01);
    for (const s of [-1, 1]) bar(0.09, height + 0.1, s * (width / 2 + 0.045), height / 2);
    scene.add(group);
    group.updateMatrixWorld(true);
    return { ...spot, group, glass, normal: new THREE.Vector3(0, 0, facing), point: new THREE.Vector3(0, 0, z) };
  });
  let now = hung[0]; // the one the player is closest to
  const DULL = new THREE.Color(0.13, 0.12, 0.105), WARM = new THREE.Color("#d2a466"), DAMP = new THREE.Color(MIST.color);

  const camera = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane(), clipPlane = new THREE.Vector4(), clipQ = new THREE.Vector4();
  const lookForward = new THREE.Vector3(), lookUp = new THREE.Vector3(), toGlass = new THREE.Vector3();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  return {
    target, camera,
    // on: with a picture in it, or only the frame.
    show(on) { for (const { glass } of hung) glass.visible = on; },
    dispose() { target.dispose(); material.dispose(); for (const { glass } of hung) glass.geometry.dispose(); },
    // Only worth drawing when the viewer is in front of the glass, near it, and roughly facing it.
    inView(viewPos, viewQuat) {
      for (const m of hung) if (Math.abs(m.x - viewPos.x) < Math.abs(now.x - viewPos.x)) now = m;
      toGlass.set(now.x - viewPos.x, now.height / 2 - viewPos.y, now.z - viewPos.z);
      const distance = toGlass.length(), inFront = -toGlass.z * now.facing > 0.02;
      const seen = inFront && distance < 14 && (distance < 2.5 || lookForward.set(0, 0, -1).applyQuaternion(viewQuat).dot(toGlass) / distance > 0.2);
      material.uniforms.live.value = seen ? 1 : 0;
      if (placeOf(now.x) === "splash") material.uniforms.idle.value.copy(WARM).lerp(DAMP, Math.min(1, Math.max(0, (distance - MIST.near) / (MIST.far - MIST.near)))); // seen from far across the water
      else material.uniforms.idle.value.copy(DULL);
      return seen;
    },
    // viewPos / viewQuat: the viewer's eye in world space; projectionMatrix: the main camera's projection.
    update(viewPos, viewQuat, projectionMatrix, near, far) {
      camera.position.set(viewPos.x, viewPos.y, 2 * now.z - viewPos.z);
      lookForward.set(0, 0, -1).applyQuaternion(viewQuat);
      lookForward.z = -lookForward.z;
      lookUp.set(0, 1, 0).applyQuaternion(viewQuat);
      lookUp.z = -lookUp.z;
      camera.up.copy(lookUp);
      camera.lookAt(camera.position.x + lookForward.x, camera.position.y + lookForward.y, camera.position.z + lookForward.z);
      camera.near = near;
      camera.far = far;
      camera.updateMatrixWorld();
      camera.projectionMatrix.copy(projectionMatrix);
      // The reflected image is horizontally flipped; mirror the view offset too.
      camera.projectionMatrix.elements[8] *= -1;
      camera.projectionMatrix.elements[12] *= -1;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      // Maps each point of the glass to its place in the reflected picture.
      textureMatrix.copy(bias).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(now.glass.matrixWorld);
      // Cut off everything behind the glass, so the wall never blocks the reflected view.
      plane.setFromNormalAndCoplanarPoint(now.normal, now.point).applyMatrix4(camera.matrixWorldInverse);
      clipPlane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = camera.projectionMatrix.elements;
      clipQ.x = (Math.sign(clipPlane.x) + e[8]) / e[0];
      clipQ.y = (Math.sign(clipPlane.y) + e[9]) / e[5];
      clipQ.z = -1.0;
      clipQ.w = (1.0 + e[10]) / e[14];
      clipPlane.multiplyScalar(2.0 / clipPlane.dot(clipQ));
      e[2] = clipPlane.x;
      e[6] = clipPlane.y;
      e[10] = clipPlane.z + 1.0;
      e[14] = clipPlane.w;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
    // The caller shows the monkey's head while this runs (VR hides it from the player's own eyes).
    render(renderer, sceneToRender) {
      const oldTarget = renderer.getRenderTarget(), xrEnabled = renderer.xr.enabled;
      renderer.xr.enabled = false;
      now.group.visible = false;
      renderer.setRenderTarget(target);
      renderer.state.buffers.depth.setMask(true);
      renderer.render(sceneToRender, camera);
      renderer.setRenderTarget(oldTarget);
      renderer.xr.enabled = xrEnabled;
      now.group.visible = true;
    }
  };
}
