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
  // Spawn bay light fixtures and their lamps are built below with the bay geometry.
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
    ["desk", new THREE.MeshLambertMaterial({ map: metal, color: "#c3c8d1" })],
    ["glass", new THREE.MeshLambertMaterial({ color: "#0d2733", emissive: "#2e8ea8", emissiveIntensity: 0.9 })],
    ["sign", new THREE.MeshLambertMaterial({ map: metal, color: "#edf1f6", emissive: "#8f9db0", emissiveIntensity: 0.55 })],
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
    if (block.hidden) continue; // collision / step-sound only; drawn as custom geometry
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

  // ---- Spawn bay: industrial ceiling fixtures, pipe run, desk details, wall sign ----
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
  // High-bay ceiling fixtures: mount plate, stem, spun shade, fins, lens and wire guard.
  const addHighBay = (x, z, power, color) => {
    addBox("dark", [0.56, 0.05, 0.56], [x, 4.975, z]);                       // ceiling plate
    addCyl("metal", 0.035, 0.035, 0.36, 8, [x, 4.79, z]);                    // stem
    addCyl("dark", 0.075, 0.075, 0.07, 8, [x, 4.965, z]);                    // stem collar
    addCyl("dark", 0.16, 0.46, 0.32, 14, [x, 4.42, z], "y", true);           // spun shade
    addCyl("metal", 0.17, 0.17, 0.05, 12, [x, 4.6, z]);                      // top cap
    addCyl("dark", 0.09, 0.16, 0.12, 12, [x, 4.56, z]);                      // neck
    addRing("metal", 0.46, 0.028, [x, 4.26, z], "y", 18);                    // rolled rim
    addRing("metal", 0.29, 0.018, [x, 4.505, z], "y", 16);                   // cooling fins
    addRing("metal", 0.36, 0.018, [x, 4.475, z], "y", 16);
    addCyl("metal", 0.42, 0.42, 0.04, 14, [x, 4.3, z]);                      // reflector disc
    addCyl("light", 0.33, 0.33, 0.035, 14, [x, 4.275, z]);                   // glowing lens
    addRing("metal", 0.34, 0.02, [x, 4.25, z], "y", 16);                     // lens bezel
    for (const a of [0, Math.PI / 2]) {                                      // wire guard bars
      const g = new THREE.CylinderGeometry(0.012, 0.012, 0.9, 5);
      g.rotateZ(Math.PI / 2);
      g.rotateY(a);
      g.translate(x, 4.235, z);
      addPart("dark", g);
    }
    addRing("dark", 0.23, 0.011, [x, 4.235, z], "y", 14);                    // wire guard ring
    const light = new THREE.PointLight(color, power, 0, 1.6);
    light.position.set(x, 3.95, z);
    scene.add(light);
  };
  // [x, z, power, colour]
  const HIGH_BAYS = [
    [-3.2, 1.4, 12, "#eef3ff"],
    [2.2, 1.4, 12, "#eef3ff"],
    [-3.0, 5.4, 14, "#f4f6ff"],
    [2.9, 5.0, 14, "#f4f6ff"],
    [-4.4, 10.2, 12, "#eef3ff"],
    [0.0, 9.9, 16, "#fff2dd"],
    [4.3, 7.2, 12, "#eef3ff"]
  ];
  for (const [x, z, power, color] of HIGH_BAYS) addHighBay(x, z, power, color);
  // Warm lamp over the control-bay console.
  const bayLamp = new THREE.PointLight("#ffd9ad", 6, 0, 1.6);
  bayLamp.position.set(-9.1, 2.95, 2.6);
  scene.add(bayLamp);

  // Cylindrical service pipes on ONE ceiling section only: a trapeze run along x
  // near the door wall (z -1.6..-0.8), with evenly spaced round flanges.
  const PIPE_X0 = -7.6, PIPE_X1 = 1.6, PIPE_LEN = PIPE_X1 - PIPE_X0, PIPE_XC = (PIPE_X0 + PIPE_X1) / 2;
  const pipes = [
    { z: -1.58, y: 4.52, r: 0.13, mat: "pipe" },
    { z: -1.22, y: 4.6, r: 0.085, mat: "metal" },
    { z: -0.9, y: 4.56, r: 0.06, mat: "yellow" }
  ];
  for (const p of pipes) {
    addCyl(p.mat, p.r, p.r, PIPE_LEN, 12, [PIPE_XC, p.y, p.z], "x");
    for (let i = 0; i < 7; i++) {                       // 7 round flanges, 1.53 m apart
      const fx = PIPE_X0 + (PIPE_LEN * i) / 6;
      const fm = i === 0 || i === 6 ? "metal" : p.mat;
      addCyl(fm, p.r + 0.055, p.r + 0.055, 0.055, 12, [fx, p.y, p.z], "x");
      addRing(fm, p.r + 0.012, 0.018, [fx, p.y, p.z], "x", 12);
    }
  }
  // Trapeze hangers between the flanges: strut channel, rods and pipe clamps.
  for (const i of [0, 2, 4]) {
    const hx = PIPE_X0 + (PIPE_LEN * (i + 0.5)) / 6;
    addBox("dark", [0.07, 0.05, 1.08], [hx, 4.82, -1.24]);
    for (const z of [-1.72, -0.76]) addCyl("metal", 0.018, 0.018, 0.155, 6, [hx, 4.9225, z]);
    for (const p of pipes) {
      addRing("metal", p.r + 0.022, 0.022, [hx, p.y, p.z], "x", 12);
      const top = p.y + p.r + 0.022;
      addCyl("metal", 0.014, 0.014, 4.8 - top, 5, [hx, (4.8 + top) / 2, p.z]);
    }
  }
  // Gate valve with red handwheel on the big blue main.
  addCyl("pipe", 0.18, 0.18, 0.24, 12, [-4.7, 4.52, -1.58], "x");
  addCyl("metal", 0.045, 0.045, 0.24, 8, [-4.7, 4.78, -1.58]);
  addCyl("dark", 0.03, 0.03, 0.14, 6, [-4.7, 4.94, -1.58]);
  addRing("red", 0.13, 0.024, [-4.7, 4.99, -1.58], "y", 14);
  for (const a of [0, Math.PI / 2]) {
    const g = new THREE.CylinderGeometry(0.014, 0.014, 0.25, 5);
    g.rotateZ(Math.PI / 2); g.rotateY(a); g.translate(-4.7, 4.99, -1.58);
    addPart("red", g);
  }
  // Drop leg at the right end of the blue main, with flanges and an end cap.
  addCyl("pipe", 0.13, 0.13, 1.5, 12, [PIPE_X1, 3.85, -1.58]);
  for (const y of [4.05, 3.45]) addCyl("metal", 0.185, 0.185, 0.055, 12, [PIPE_X1, y, -1.58]);
  addCyl("metal", 0.15, 0.11, 0.08, 12, [PIPE_X1, 3.06, -1.58]);
  // Desk cable grommet and a short cable drop toward the under-desk tray.
  addCyl("dark", 0.05, 0.05, 0.016, 10, [0.34, 0.763, 4.55]);
  addRing("metal", 0.06, 0.012, [0.34, 0.765, 4.55], "y", 12);
  addCyl("dark", 0.018, 0.018, 0.2, 6, [0.34, 0.66, 4.55]);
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
