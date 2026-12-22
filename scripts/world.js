import * as THREE from "three";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { MAP_BLOCKS, MIRROR_Z, MIRROR_WIDTH, MIRROR_HEIGHT } from "./map.js";
import assets from "./assets.js";
import { mergeGeometries } from "../vendor/buffer-geometry-utils.js";

var SKY = "#0d0f14"; // the dark beyond the lights
// How many metres one copy of each texture covers. Bigger = larger texture.
var TILE = { concrete: 4, wall: 4, metal: 2, dark: 2, wood: 1 };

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
  // Lobby (floor y = 0, ceiling y = 5).
  lamp("#eef3ff", 20, -3, 3.9, 5);
  lamp("#eef3ff", 20, 3, 3.9, 5);
  lamp("#eef3ff", 18, 0, 3.9, 10);
  lamp("#ff2a1f", 14, -6.8, 3.2, 5);
  // Warehouse (floor y = -1.5, ceiling y = 3.5).
  lamp("#eef3ff", 22, -4.5, 2.55, -15.5);
  lamp("#eef3ff", 22, 4.5, 2.55, -15.5);
  lamp("#eef3ff", 22, -4.5, 2.55, -26.5);
  lamp("#eef3ff", 22, 4.5, 2.55, -26.5);

  const load = (name, metres) => finishTexture(new THREE.TextureLoader().load(assets[name]), metres);
  const metal = load("metal_texture.png", TILE.metal);
  const wood = new THREE.MeshLambertMaterial({
    map: load("wood_texture.png", TILE.wood),
    color: "#ffffff",
    emissive: "#2a180d",
    emissiveIntensity: 0.5
  });
  const materials = new Map([
    ["concrete", new THREE.MeshLambertMaterial({ map: load("concrete_texture.png", TILE.concrete), color: "#c8cacf" })],
    ["wall", new THREE.MeshLambertMaterial({ map: load("wall_texture.png", TILE.wall) })],
    ["metal", new THREE.MeshLambertMaterial({ map: metal })],
    ["dark", new THREE.MeshLambertMaterial({ map: metal, color: "#3a3d44" })],
    ["pipe", new THREE.MeshLambertMaterial({ map: metal, color: "#2f55d8" })],
    ["yellow", new THREE.MeshLambertMaterial({ map: metal, color: "#e0b020" })],
    ["wood", wood],
    ["black", new THREE.MeshLambertMaterial({ color: "#0c0d10" })],
    ["hazard", new THREE.MeshLambertMaterial({ map: makeHazardTexture() })],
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
    const key = block.material ?? block.color;
    let material = materials.get(key);
    if (!material) {
      tile ??= makeTileTexture();
      material = new THREE.MeshLambertMaterial({ color: block.color ?? "#ff00ff", map: tile });
      materials.set(key, material);
    }
    const geometry = blockGeometry(...block.size);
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
