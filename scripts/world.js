import * as THREE2 from "three";
import { MAP_BLOCKS, MIRROR_X, MAIN_DROP, SPAWN } from "./map.js";
import assets from "./assets.js";
import { mergeGeometries } from "../vendor/buffer-geometry-utils.js";
var SKY = "#0d0f14"; // the dark beyond the lights
// How many metres one copy of each texture covers. Bigger = larger texture.
var TILE = { concrete: 4, wall: 4, metal: 2, dark: 2 };
function applyAtmosphere(scene) {
  scene.background = new THREE2.Color(SKY);
  scene.fog = new THREE2.Fog(SKY, 18, 60);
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
  return finishTexture(new THREE2.CanvasTexture(canvas), 1);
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
  return finishTexture(new THREE2.CanvasTexture(canvas), 0.3);
}
function finishTexture(texture, metres) {
  texture.wrapS = texture.wrapT = THREE2.RepeatWrapping;
  texture.repeat.set(1 / metres, 1 / metres);
  texture.colorSpace = THREE2.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function blockGeometry(w, h, d) {
  const geometry = new THREE2.BoxGeometry(w, h, d);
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
function buildWorld(scene) {
  applyAtmosphere(scene);
  // Low fill light everywhere, then lamps like the ceiling panels.
  scene.add(new THREE2.HemisphereLight("#c9d4e6", "#4a4f5a", 1.2));
  const lamp = (color, power, x, y, z) => {
    const light = new THREE2.PointLight(color, power, 0, 1.6);
    light.position.set(x, y, z);
    scene.add(light);
  };
  lamp("#eef3ff", 20, -3, 3.9, 5);
  lamp("#eef3ff", 20, 3, 3.9, 5);
  lamp("#ff2a1f", 14, -6.8, 3.2, 5);
  lamp("#eef3ff", 24, -5, 3.9 - MAIN_DROP, -21);
  lamp("#eef3ff", 24, 5, 3.9 - MAIN_DROP, -21);
  const load = (name, metres) => finishTexture(new THREE2.TextureLoader().load(assets[name]), metres);
  const metal = load("metal_texture.png", TILE.metal);
  const materials = new Map([
    ["concrete", new THREE2.MeshLambertMaterial({ map: load("concrete_texture.png", TILE.concrete), color: "#c8cacf" })],
    ["wall", new THREE2.MeshLambertMaterial({ map: load("wall_texture.png", TILE.wall) })],
    ["metal", new THREE2.MeshLambertMaterial({ map: metal })],
    ["dark", new THREE2.MeshLambertMaterial({ map: metal, color: "#3a3d44" })],
    ["pipe", new THREE2.MeshLambertMaterial({ map: metal, color: "#2f55d8" })],
    ["yellow", new THREE2.MeshLambertMaterial({ map: metal, color: "#e0b020" })],
    ["wood", new THREE2.MeshLambertMaterial({ map: makeTileTexture(), color: "#9a6a3a" })],
    ["black", new THREE2.MeshLambertMaterial({ color: "#0c0d10" })],
    ["hazard", new THREE2.MeshLambertMaterial({ map: makeHazardTexture() })],
    ["light", new THREE2.MeshBasicMaterial({ color: "#ffffff", fog: false })],
    ["red", new THREE2.MeshBasicMaterial({ color: "#ff3b30" })],
    ["screen", new THREE2.MeshBasicMaterial({ color: "#8dffb0" })]
  ]);
  let tile;
  const batches = new Map();
  for (const block of MAP_BLOCKS) {
    const key = block.material ?? block.color;
    let material = materials.get(key);
    if (!material) {
      tile ??= makeTileTexture();
      material = new THREE2.MeshLambertMaterial({ color: block.color ?? "#ff00ff", map: tile });
      materials.set(key, material);
    }
    const geometry = blockGeometry(...block.size);
    geometry.translate(...block.centre);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  for (const [material, geometries] of batches) {
    const merged = mergeGeometries(geometries);
    scene.add(new THREE2.Mesh(merged, material));
    geometries.forEach(g => g.dispose());
  }
  const mirror = new THREE2.Group;
  mirror.position.set(MIRROR_X, 0, SPAWN.z);
  const mirrorTarget = new THREE2.WebGLRenderTarget(512, 512);
  mirrorTarget.texture.colorSpace = THREE2.SRGBColorSpace;
  const glass = new THREE2.Mesh(new THREE2.PlaneGeometry(3.4, 2.4), new THREE2.MeshBasicMaterial({ map: mirrorTarget.texture }));
  glass.name = "flat-mirror-panel";
  glass.position.x = 0.005;
  glass.rotation.y = Math.PI / 2;
  glass.position.y = 1.2;
  const frameMaterial = materials.get("dark");
  const bar = (w, h, d, y, z) => {
    const mesh = new THREE2.Mesh(new THREE2.BoxGeometry(w, h, d), frameMaterial);
    mesh.position.set(0, y, z);
    mirror.add(mesh);
  };
  bar(0.1, 0.1, 3.6, 2.45, 0);
  bar(0.1, 2.5, 0.1, 1.25, -1.75);
  bar(0.1, 2.5, 0.1, 1.25, 1.75);
  mirror.add(glass);
  scene.add(mirror);
  return { mirrorTarget };
}

export { SKY, applyAtmosphere, buildWorld };
