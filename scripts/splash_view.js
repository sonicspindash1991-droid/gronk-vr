// Draws DON'T SPLASH: the tiled rooms, the water, the platforms, the timer and the camera screen. Where everything is: splash_map.js.
// All tiles are one material: one picture of tiles, and the colours and the light are in the corners of the walls.
import * as THREE from "three";
import { MIST } from "./world.js";
import { DECK, DOOR, GOAL, HALL, LOBBY, MID, PILLAR, PILLARS, PLATFORM, TILE, WATER, toWorld, waterLevel } from "./splash_map.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COLORS = { wall: "#a7c4dc", band: "#56697a", ceiling: "#bcd6e8", deck: "#b7bdae", edge: "#5d6a70", mint: "#7bcdb5", mintside: "#8fdcc4", border: "#24282c", bottom: "#4b86c4", lobby: "#b4d2e2", lobbyfloor: "#c3c8ba", goal: "#eebd72", goalfloor: "#d9a968", pillar: "#9db8d0" };
const BIG = TILE, SMALL = 0.3; // size of a tile on the floor and on the walls, in metres
const SCREEN = { w: 4.9, h: 2.62, y: 1.72 }, CLOCK = { w: 2.9, h: 1.3, y: 4.0 }; // on the north wall of the lobby
const FPS = 15;               // pictures per second on the camera screen

// ================= Tiles =================
function tilePicture() {
  const N = 4, S = 128, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  canvas.width = canvas.height = N * S;
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  ctx.fillStyle = "#33413f"; ctx.fillRect(0, 0, N * S, N * S); // the grout
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * S + 3, y = j * S + 3, s = S - 6, base = 214 + rand() * 30, g = ctx.createRadialGradient(x + s * (0.3 + rand() * 0.4), y + s * (0.3 + rand() * 0.4), 4, x + s / 2, y + s / 2, s * 0.85);
    const grey = (v) => `rgb(${v},${v},${v})`;
    g.addColorStop(0, grey(Math.min(255, base + 11))); g.addColorStop(0.7, grey(base)); g.addColorStop(1, grey(base - 26));
    ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x, y, s, 2); ctx.fillRect(x, y, 2, s);
    ctx.fillStyle = "rgba(0,0,0,.16)"; ctx.fillRect(x, y + s - 2, s, 2); ctx.fillRect(x + s - 2, y, 2, s);
    for (let k = 0; k < 90; k++) { ctx.fillStyle = `rgba(${rand() < 0.5 ? "255,255,255" : "20,40,40"},${rand() * 0.05})`; ctx.fillRect(x + rand() * (s - 10), y + rand() * (s - 10), 3 + rand() * 10, 2 + rand() * 7); }
    if (rand() < 0.22) { ctx.strokeStyle = "rgba(30,45,45,.45)"; ctx.lineWidth = 1; ctx.beginPath(); let a = x + rand() * s, b = y; ctx.moveTo(a, b); while (b < y + s) { a = Math.min(x + s, Math.max(x, a + (rand() - 0.4) * 26)); b = Math.min(y + s, b + 14 + rand() * 20); ctx.lineTo(a, b); } ctx.stroke(); }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
class Tiles {
  constructor() { this.position = []; this.uv = []; this.color = []; this.index = []; }
  // A flat piece: from corner o along u and v; it faces u x v. size: of one tile. light(p, n): how bright it is there, 1 = as it is, or [r, g, b]; n: which way it faces.
  quad(o, u, v, size, color, light = () => 1, cell = 2) {
    const nu = Math.max(1, Math.round(u.length() / cell)), nv = Math.max(1, Math.round(v.length() / cell)), a = u.clone().normalize(), b = v.clone().normalize(), first = this.position.length / 3, c = new THREE.Color(color), p = V(), face = V().crossVectors(a, b);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      p.copy(o).addScaledVector(u, i / nu).addScaledVector(v, j / nv);
      const [r, g, l] = [light(p, face)].flat(), k = l === undefined;
      this.position.push(p.x, p.y, p.z); this.uv.push(p.dot(a) / size / 4, p.dot(b) / size / 4); this.color.push(c.r * r, c.g * (k ? r : g), c.b * (k ? r : l));
      if (i && j) { const k = first + j * (nu + 1) + i; this.index.push(k - nu - 2, k - nu - 1, k, k - nu - 2, k, k - 1); }
    }
    return this;
  }
  // The outside of a box. faces: which sides, some of "tnsew" (top, north, south, east, west).
  box(x, y, z, size, color, light, faces = "tnsew", cell = 2) {
    const w = x[1] - x[0], h = y[1] - y[0], d = z[1] - z[0];
    if (faces.includes("t")) this.quad(V(x[0], y[1], z[1]), V(w), V(0, 0, -d), size, color, light, cell);
    if (faces.includes("s")) this.quad(V(x[0], y[0], z[1]), V(w), V(0, h), size, color, light, cell);
    if (faces.includes("n")) this.quad(V(x[1], y[0], z[0]), V(-w), V(0, h), size, color, light, cell);
    if (faces.includes("e")) this.quad(V(x[1], y[0], z[1]), V(0, 0, -d), V(0, h), size, color, light, cell);
    if (faces.includes("w")) this.quad(V(x[0], y[0], z[0]), V(0, 0, d), V(0, h), size, color, light, cell);
    return this;
  }
  // The inside of a room without its floor. skip: walls to leave out ("n", "s"), "c" = the ceiling.
  room({ x, z, top }, floor, size, color, ceiling, light, skip = "", cell = 2) {
    const w = x[1] - x[0], h = top - floor, d = z[1] - z[0];
    if (!skip.includes("n")) this.quad(V(x[0], floor, z[0]), V(w), V(0, h), size, color, light, cell);
    if (!skip.includes("s")) this.quad(V(x[1], floor, z[1]), V(-w), V(0, h), size, color, light, cell);
    this.quad(V(x[0], floor, z[1]), V(0, 0, -d), V(0, h), size, color, light, cell);
    this.quad(V(x[1], floor, z[0]), V(0, 0, d), V(0, h), size, color, light, cell);
    if (!skip.includes("c")) this.quad(V(x[0], top, z[0]), V(w), V(0, 0, d), size, ceiling, light, cell);
    return this;
  }
  // Moves everything that was added since `from` corners: platform p was drawn with one corner at 0, 0.
  put(from, p) {
    for (let i = from * 3; i < this.position.length; i += 3) { const o = toWorld(p, this.position[i] - p.w / 2, this.position[i + 2] - p.d / 2); this.position[i] = o.x; this.position[i + 2] = o.z; }
    return this;
  }
  pillar(x, z, radius, y0, y1, color, light) {
    const N = 40, first = this.position.length / 3, rows = Math.max(1, Math.round((y1 - y0) / 1.5)), c = new THREE.Color(color), around = Math.round((radius * 2 * Math.PI) / SMALL / 4) || 1;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, y = y0 + ((y1 - y0) * j) / rows, n = { x: Math.sin(a), y: 0, z: Math.cos(a) }, l = [light({ x: x + n.x * radius, y, z: z + n.z * radius }, n)].flat(), [r, g, b] = l.length > 1 ? l : [l[0], l[0], l[0]];
      this.position.push(x + Math.sin(a) * radius, y, z + Math.cos(a) * radius); this.uv.push((i / N) * around, y / SMALL / 4); this.color.push(c.r * r, c.g * g, c.b * b);
      if (i && j) { const k = first + j * (N + 1) + i; this.index.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1); }
    }
    return this;
  }
  mesh(material, name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    const mesh = new THREE.Mesh(g, material); mesh.name = name;
    return mesh;
  }
}
// ================= Lamps =================
const ROW = { x: 9.2, z: 9.5, first: [MID - 23, 6], w: 2.2, d: 1.1 };  // the lamps under the ceiling of the hall: how far apart, where the first one is, how big. The water mirrors them
const HALL_LAMPS = [];
for (let z = ROW.first[1]; z < HALL.z[1]; z += ROW.z) for (let i = 0; i < 6; i++) { const x = ROW.first[0] + i * ROW.x; if (!PILLARS.some(([px, pz]) => Math.hypot(px - x, pz - z) < PILLAR + 1.4)) HALL_LAMPS.push([x, HALL.top, z, ROW.w, ROW.d]); }
// How much light these lamps throw on a spot that faces n. They shine down.
function lampLight(lamps, p, n, power, reach) {
  let sum = 0;
  for (const [x, y, z] of lamps) {
    const dx = x - p.x, dy = y - p.y, dz = z - p.z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > reach * reach || dy <= 0) continue;
    const d = Math.sqrt(d2), facing = (dx * n.x + dy * n.y + dz * n.z) / d;
    if (facing > 0) sum += (power * facing * (dy / d) ** 2 * (1 - (d / reach) ** 4)) / (d2 + 0.6);
  }
  return sum;
}
// Light you can see: halos, shafts under the lamps. It is added to what is behind it and gets lost in the mist.
function glowMaterial(kind) {
  return new THREE.ShaderMaterial({
    name: `glow-${kind}`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { tint: { value: new THREE.Color() } },
    vertexShader: `varying vec2 vUv; varying float vFar; varying vec3 vN, vEye;
      void main() { mat4 m = modelViewMatrix;
        #ifdef USE_INSTANCING
          m = modelViewMatrix * instanceMatrix;
        #endif
        vec4 e = m * vec4(position, 1.0); vUv = uv; vFar = -e.z; vEye = -e.xyz; vN = mat3(m) * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))); gl_Position = projectionMatrix * e; }`,
    fragmentShader: `uniform vec3 tint; varying vec2 vUv; varying float vFar; varying vec3 vN, vEye;
      void main() { float clearAir = 1.0 - smoothstep(${MIST.near.toFixed(1)}, ${(MIST.far * (kind === "beacon" ? 1.9 : 0.8)).toFixed(1)}, vFar), k;
        ${kind === "shaft" ? "float f = abs(dot(normalize(vN), normalize(vEye))); k = f * f * vUv.y * vUv.y * smoothstep(0.5, 3.0, length(vEye));" : "vec2 c = vUv * 2.0 - 1.0; k = max(0.0, 1.0 - length(c)); k = k * k;"}
        gl_FragColor = vec4(tint * k * clearAir, 1.0); }`
  });
}
// The shining side of a lamp. It comes through the mist from further away than a wall does.
function lensMaterial(map, color) {
  return new THREE.ShaderMaterial({
    name: "lens", uniforms: { map: { value: map }, tint: { value: new THREE.Color(color) }, fogTint: { value: new THREE.Color(MIST.color) } },
    vertexShader: "varying vec2 vUv; varying float vFar; void main() { vec4 e = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vUv = uv; vFar = -e.z; gl_Position = projectionMatrix * e; }",
    fragmentShader: `uniform sampler2D map; uniform vec3 tint, fogTint; varying vec2 vUv; varying float vFar;
      void main() { gl_FragColor = vec4(mix(texture2D(map, vUv).rgb * tint, fogTint, smoothstep(${MIST.near.toFixed(1)}, ${(MIST.far * 1.6).toFixed(1)}, vFar)), 1.0);
        #include <colorspace_fragment>
      }`
  });
}
function lensPicture() {
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 128; c.height = 64;
  const g = x.createRadialGradient(64, 32, 6, 64, 32, 74); g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#f2faff"); g.addColorStop(1, "#b9d6e6");
  x.fillStyle = g; x.fillRect(0, 0, 128, 64);
  x.fillStyle = "rgba(70,105,125,.38)"; for (let i = 1; i < 8; i++) x.fillRect(i * 16 - 1, 0, 2, 64); x.fillRect(0, 31, 128, 2);
  x.strokeStyle = "rgba(60,90,110,.7)"; x.lineWidth = 4; x.strokeRect(0, 0, 128, 64);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
const near = (d, far, dark) => 1 - dark * Math.max(0, 1 - d / far); // darker close to a corner

// ================= Water =================
const DITHER = `
float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a); }
float dots(float amount, vec2 at) { // a pattern of small squares, which turns into plain colour far away
  vec2 cell = at / 0.055; float far = smoothstep(0.35, 0.95, max(length(dFdx(cell)), length(dFdy(cell))));
  return mix(step(bayer4(cell) + 0.03, amount), clamp(amount, 0.0, 1.0), far);
}
float waves(vec2 p, float t) {
  p += 0.55 * vec2(sin(p.y * 0.61 + t * 0.35), cos(p.x * 0.53 - t * 0.3));
  return 0.5 + 0.25 * sin(p.x * 0.83 + t * 0.5 + sin(p.y * 0.9 - t * 0.2) * 1.4) + 0.25 * sin(p.y * 0.97 - t * 0.42 + sin(p.x * 0.7) * 1.2);
}
vec3 mist(vec3 color, float far) { return mix(color, fogTint, smoothstep(${MIST.near.toFixed(1)}, ${MIST.far.toFixed(1)}, far)); }`;
function waterMaterial(time, foam) {
  return new THREE.ShaderMaterial({
    name: foam ? "foam" : "water", transparent: true, depthWrite: false, side: foam ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { time, fogTint: { value: new THREE.Color(MIST.color) } },
    vertexShader: `${foam ? "attribute float edge; varying float vEdge;" : ""} varying vec2 vAt; varying float vFar, vHigh;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; vHigh = w.y; vec4 e = viewMatrix * w; vFar = -e.z; ${foam ? "vEdge = edge;" : ""} gl_Position = projectionMatrix * e; }`,
    fragmentShader: `uniform float time; uniform vec3 fogTint; varying vec2 vAt; varying float vFar, vHigh; ${foam ? "varying float vEdge;" : ""}
      ${DITHER}
      void main() {
        ${foam ? `float n = waves(vAt * 3.1, time * 1.7), white = smoothstep(0.80, 0.98, vEdge + n * 0.12), light = vEdge * 0.95 + n * 0.3 - 0.28;
        float on = max(dots(light, vAt), white); if (on < 0.02) discard;
        gl_FragColor = vec4(mist(mix(vec3(0.27, 0.62, 0.95), vec3(0.86, 0.95, 1.0), white), vFar), on * 0.92);`
        : `float n = waves(vAt, time), light = smoothstep(0.50, 0.95, n) * 0.85;
        vec3 deep = mix(vec3(0.045, 0.20, 0.72), vec3(0.075, 0.28, 0.82), smoothstep(0.15, 0.6, n));
        // lights in the walls below the surface
        float side = min(vAt.x - ${HALL.x[0].toFixed(1)}, ${HALL.x[1].toFixed(1)} - vAt.x), along = mod(vAt.y - ${(ROW.first[1] + ROW.z / 2).toFixed(2)}, ${ROW.z.toFixed(1)}) - ${(ROW.z / 2).toFixed(2)};
        float lit = exp(-side * 0.42) * exp(-along * along * 0.075);
        deep += vec3(0.04, 0.34, 0.36) * lit;
        vec3 color = mix(deep, vec3(0.23, 0.56, 0.94) + vec3(0.12, 0.26, 0.05) * lit, dots(light, vAt));
        // the lamps under the ceiling, mirrored in the waves
        vec3 at = vec3(vAt.x, vHigh, vAt.y), look = normalize(at - cameraPosition);
        float calm = 1.0 / (1.0 + vFar * 0.035);
        vec3 up = normalize(vec3((0.012 * sin(vAt.x * 1.3 + vAt.y * 0.7 + time * 1.1) + 0.007 * sin(vAt.y * 3.1 - time * 1.7)) * calm, 1.0, (0.014 * cos(vAt.y * 1.2 - vAt.x * 0.8 - time * 0.9) + 0.007 * sin(vAt.x * 3.3 + time * 1.5)) * calm));
        vec3 back = reflect(look, up); back.y = max(back.y, 0.02);
        vec2 hit = vAt + back.xz * ((${HALL.top.toFixed(1)} - vHigh) / back.y);
        vec2 cell = mod(hit - vec2(${(ROW.first[0] - ROW.x / 2).toFixed(2)}, ${(ROW.first[1] - ROW.z / 2).toFixed(2)}), vec2(${ROW.x.toFixed(1)}, ${ROW.z.toFixed(1)})) - vec2(${(ROW.x / 2).toFixed(2)}, ${(ROW.z / 2).toFixed(2)});
        vec2 box = smoothstep(vec2(1.5, 0.95), vec2(0.8, 0.35), abs(cell));
        float inside = step(abs(hit.x - ${MID.toFixed(1)}), ${((HALL.x[1] - HALL.x[0]) / 2).toFixed(1)}) * step(0.0, hit.y) * step(hit.y, ${HALL.z[1].toFixed(1)});
        float shine = 0.16 + 0.84 * pow(1.0 - max(0.0, dot(-look, up)), 3.0);
        color += shine * inside * (vec3(0.80, 0.92, 1.0) * box.x * box.y + vec3(0.10, 0.17, 0.22) * exp(-dot(cell, cell) * 0.16));
        gl_FragColor = vec4(mist(color, vFar), mix(0.80, 1.0, max(smoothstep(6.0, 30.0, vFar), shine * box.x * box.y * inside)));`}
        #include <colorspace_fragment>
      }`
  });
}
// A strip of foam around an outline. points: [{ x, z, nx, nz }], where it touches the water and which way is out.
function foamRing(points, wide) {
  const position = [], edge = [], index = [], n = points.length;
  points.forEach(({ x, z, nx, nz }, i) => { position.push(x, 0, z, x + nx * wide, 0, z + nz * wide); edge.push(1, 0); const a = i * 2, b = ((i + 1) % n) * 2; index.push(a, b, a + 1, a + 1, b, b + 1); });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(index);
  return g;
}
function around({ x, z }) {
  const list = [];
  for (const [cx, cz, from] of [[x[1], z[1], 0], [x[1], z[0], 1], [x[0], z[0], 2], [x[0], z[1], 3]]) for (let k = 0; k <= 4; k++) { const a = Math.PI / 2 - (from + k / 4) * (Math.PI / 2) + 0; list.push({ x: cx, z: cz, nx: Math.cos(a - 0), nz: Math.sin(a - 0) }); }
  return list;
}
const circle = (x, z, r) => Array.from({ length: 40 }, (_, i) => { const a = -(i / 40) * Math.PI * 2; return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) }; });

// ================= Everything together =================
export function createPool(scene) {
  const group = new THREE.Group(), hall = new THREE.Group(), goal = new THREE.Group(), lobby = new THREE.Group();
  group.name = "splash"; group.visible = false;
  group.add(hall, goal, lobby); scene.add(group);
  const tiles = new THREE.MeshBasicMaterial({ map: tilePicture(), vertexColors: true }), lens = lensPicture(), black = new THREE.MeshBasicMaterial({ color: "#14181b" });
  const time = { value: 0 };

  // ---- The hall ----
  const [hx, hz] = [HALL.x, HALL.z];
  // The lamps above, a green-blue shimmer that comes up from the water, and warm light that falls out of the door.
  const hallLight = (p, n) => {
    const low = Math.max(0, p.y), base = (0.5 + 0.2 * Math.min(1, low / 12)) * near(Math.min(p.x - hx[0], hx[1] - p.x) + Math.min(p.z - hz[0], hz[1] - p.z), 2.6, 0.2) + lampLight(HALL_LAMPS, p, n, 62, 24);
    const water = (p.z > WATER.z[0] - 3 && p.z < WATER.z[1] + 3 && n.y < 0.5 ? 0.2 : 0) * Math.exp(-low / 2.6), door = 0.62 * Math.exp(-Math.hypot(p.x - MID, p.y * 0.8, p.z) / 4.2) * (n.y > 0.5 || n.z > 0.5 ? 1 : 0);
    return [base * 0.97 + door, base + water * 0.75 + door * 0.62, base * 1.03 + water * 0.85 + door * 0.22];
  };
  const h = new Tiles(), BAND = 0.95;
  h.room({ x: hx, z: hz, top: HALL.top }, BAND, SMALL, COLORS.wall, COLORS.ceiling, hallLight, "n", 1.4);
  h.room({ x: hx, z: hz, top: BAND }, WATER.floor, SMALL, COLORS.band, COLORS.band, (p, n) => { const k = hallLight(p, n).map((v) => v * 1.25), z = ((p.z - ROW.first[1] + ROW.z / 2) % ROW.z) - ROW.z / 2, deep = p.y < -0.3 && Math.abs(n.x) > 0.5 ? 1.5 * Math.exp(-z * z * 0.35) : 0; return [k[0] + deep * 0.3, k[1] + deep, k[2] + deep]; }, "nsc", 1.2); // a dark band along the water
  h.quad(V(hx[1], DECK, hz[1]), V(hx[0] - hx[1]), V(0, BAND), SMALL, COLORS.band, (p, n) => hallLight(p, n).map((v) => v * 1.25));
  const [dx, dt] = [DOOR.x, DOOR.top];
  for (const [a, b, lo, hi, color] of [[hx[0], dx[0], DECK, BAND, COLORS.band], [dx[1], hx[1], DECK, BAND, COLORS.band], [hx[0], dx[0], BAND, HALL.top, COLORS.wall], [dx[1], hx[1], BAND, HALL.top, COLORS.wall], [dx[0], dx[1], dt, HALL.top, COLORS.wall]]) h.quad(V(a, lo, 0), V(b - a), V(0, hi - lo), SMALL, color, hallLight, 1.2);
  for (const z of [[WATER.z[1], hz[1]], [hz[0], WATER.z[0]]]) h.quad(V(hx[0], DECK, z[1]), V(hx[1] - hx[0]), V(0, 0, z[0] - z[1]), BIG, COLORS.deck, (p, n) => hallLight(p, n).map((v) => v * 1.08), 1.2);
  h.box(hx, [WATER.floor, DECK + 0.005], [WATER.z[1], WATER.z[1] + 0.14], BIG, COLORS.edge, undefined, "tn"); h.box(hx, [WATER.floor, DECK + 0.005], [WATER.z[0] - 0.14, WATER.z[0]], BIG, COLORS.edge, undefined, "ts");
  h.quad(V(hx[0], WATER.floor, WATER.z[1]), V(hx[1] - hx[0]), V(0, 0, WATER.z[0] - WATER.z[1]), BIG, COLORS.bottom, undefined, 8);
  for (const [x, z] of PILLARS) { h.pillar(x, z, PILLAR, BAND, HALL.top, COLORS.pillar, hallLight); h.pillar(x, z, PILLAR, WATER.floor, BAND, COLORS.band, (p, n) => hallLight(p, n).map((v) => v * (p.y < -0.3 ? 0.95 : 1.25))); }
  hall.add(h.mesh(tiles, "splash-hall"));
  // A set of lamps under a ceiling: a flat steel box, a shining lens below it, and a halo on the ceiling. list: [x, height of the ceiling, z, width, depth].
  const steel = new THREE.MeshBasicMaterial({ color: "#5f7787" }), square = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), cube = new THREE.BoxGeometry(1, 1, 1);
  const many = (shape, skin, list, name) => { const mesh = new THREE.InstancedMesh(shape, skin, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(); list.forEach(([at, size], i) => mesh.setMatrixAt(i, m.compose(V(...at), q, V(...size)))); mesh.frustumCulled = false; mesh.name = name; return mesh; };
  function lampsOf(list, name, { thick = 0.1, color = "#ffffff", halo = "#b4d6e6", wide = 1.7 } = {}) {
    const set = new THREE.Group(), ring = glowMaterial("halo"); ring.uniforms.tint.value.set(halo);
    set.add(many(cube, steel, list.map(([x, y, z, w, d]) => [[x, y - thick / 2, z], [w + 0.2, thick, d + 0.2]]), `${name}-boxes`),
      many(square, lensMaterial(lens, color), list.map(([x, y, z, w, d]) => [[x, y - thick - 0.006, z], [w, 1, d]]), name),
      many(square, ring, list.map(([x, y, z, w, d]) => [[x, y - 0.015, z], [w + wide * 2, 1, d + wide * 2]]), `${name}-halos`));
    return set;
  }
  hall.add(lampsOf(HALL_LAMPS, "splash-lamps", { thick: 0.24, wide: 3 }));
  // Under some of them you can see the light in the damp air.
  const beam = glowMaterial("shaft"); beam.uniforms.tint.value.set("#c4e4ff").multiplyScalar(0.62);
  const beams = many(new THREE.CylinderGeometry(0.42, 1, 1, 24, 1, true).translate(0, -0.5, 0), beam, HALL_LAMPS.filter(([x, , z]) => (Math.round((x - ROW.first[0]) / ROW.x) + 2 * Math.round((z - ROW.first[1]) / ROW.z)) % 4 === 1).map(([x, y, z]) => [[x, y - 0.26, z], [2.5, 11, 2.2]]), "splash-beams");
  beams.renderOrder = 4; hall.add(beams);
  // Round lights in the walls, below the surface.
  const round = [];
  for (let z = ROW.first[1] + ROW.z; z < WATER.z[1]; z += ROW.z) for (const s of [-1, 1]) round.push([[s < 0 ? hx[0] + 0.03 : hx[1] - 0.03, -1.35, z], [0.06, 0.62, 0.62]]);
  hall.add(many(new THREE.CylinderGeometry(0.5, 0.5, 1, 20).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#d8fff6" }), round, "splash-deep-lamps"));

  // ---- The room on the other side: warm, so you see it from far away ----
  const GOAL_LAMPS = [-3.6, -8.6].flatMap((z) => [MID - 3.5, MID + 3.5].map((x) => [x, GOAL.top, z, 1.5, 0.8]));
  const g = new Tiles(), warm = (p, n) => (0.54 + lampLight(GOAL_LAMPS, p, n, 8.5, 11)) * near(Math.min(p.x - GOAL.x[0], GOAL.x[1] - p.x) + Math.min(p.z - GOAL.z[0], GOAL.z[1] - p.z), 1.4, 0.2);
  g.room(GOAL, 0, SMALL, COLORS.goal, COLORS.goal, warm, "s");
  g.quad(V(GOAL.x[0], 0, GOAL.z[1]), V(GOAL.x[1] - GOAL.x[0]), V(0, 0, GOAL.z[0] - GOAL.z[1]), BIG, COLORS.goalfloor, (p, n) => warm(p, n), 1);
  for (const [a, b, lo] of [[GOAL.x[0], dx[0], 0], [dx[1], GOAL.x[1], 0], [dx[0], dx[1], dt]]) g.quad(V(b, lo, GOAL.z[1]), V(a - b), V(0, GOAL.top - lo), SMALL, COLORS.goal, warm);
  g.quad(V(dx[0], 0, 0), V(dx[1] - dx[0]), V(0, 0, DOOR.z[0]), BIG, COLORS.goalfloor); g.quad(V(dx[0], dt, DOOR.z[0]), V(dx[1] - dx[0]), V(0, 0, -DOOR.z[0]), SMALL, COLORS.goal);
  g.quad(V(dx[0], 0, 0), V(0, 0, DOOR.z[0]), V(0, dt), SMALL, COLORS.goal); g.quad(V(dx[1], 0, DOOR.z[0]), V(0, 0, -DOOR.z[0]), V(0, dt), SMALL, COLORS.goal);
  goal.add(g.mesh(tiles, "splash-goal"), lampsOf(GOAL_LAMPS, "splash-goal-lamps", { color: "#fff0d2", halo: "#80592a", wide: 1.2 }));
  // Two lamps next to the door: they shine through the mist from much further away than anything else.
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.75, 0.24), new THREE.MeshBasicMaterial({ color: "#ffdf9e", fog: false })); m.position.set(MID + s * 3.5, 2.2, 0.14); m.name = "splash-door-lamp"; goal.add(m); }
  const beacon = glowMaterial("beacon"); beacon.uniforms.tint.value.set("#d08a3c");
  goal.add(many(new THREE.PlaneGeometry(1, 1), beacon, [-1, 1].map((s) => [[MID + s * 3.5, 2.2, 0.3], [3.6, 3.6, 1]]), "splash-door-halos"));
  const shut = new Tiles().box(dx, [0, dt], [DOOR.z[0] + 0.1, DOOR.z[1] - 0.1], SMALL, COLORS.edge, undefined, "ns").mesh(tiles, "splash-door");
  shut.visible = false; goal.add(shut);

  // ---- The lobby: a square of tiles ----
  const l = new Tiles(), [lx, lz] = [LOBBY.x, LOBBY.z], LOBBY_LAMPS = [-2.5, 2.5].flatMap((a) => [-2.5, 2.5].map((b) => [150 + a, LOBBY.top, 25 + b, 1.5, 0.8])), soft = (p, n) => (0.58 + lampLight(LOBBY_LAMPS, p, n, 9.5, 11)) * near(Math.min(p.x - lx[0], lx[1] - p.x) + Math.min(p.z - lz[0], lz[1] - p.z), 1.6, 0.2) * near(LOBBY.top - p.y, 0.8, 0.1);
  l.room({ x: lx, z: lz, top: LOBBY.top }, BAND, SMALL, COLORS.lobby, COLORS.ceiling, soft, "", 1);
  for (const [o, u] of [[V(lx[0], 0, lz[0]), V(10)], [V(lx[1], 0, lz[1]), V(-10)], [V(lx[0], 0, lz[1]), V(0, 0, -10)], [V(lx[1], 0, lz[0]), V(0, 0, 10)]]) l.quad(o, u, V(0, BAND), SMALL, COLORS.band, (p, n) => soft(p, n) * 1.25, 1);
  l.quad(V(lx[0], 0, lz[1]), V(10), V(0, 0, -10), BIG, COLORS.lobbyfloor, (p, n) => soft(p, n), 1);
  lobby.add(l.mesh(tiles, "splash-lobby"), lampsOf(LOBBY_LAMPS, "splash-lobby-lamps", { wide: 1.1 }));
  const slab = (w, height, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), black); m.position.set(x, y, z); lobby.add(m); };

  // ---- The timer in the lobby: M:SS, with a small line above it ----
  const face = document.createElement("canvas"), pen = face.getContext("2d"); face.width = 512; face.height = 230;
  const clockMap = new THREE.CanvasTexture(face); clockMap.colorSpace = THREE.SRGBColorSpace; clockMap.anisotropy = 4;
  const timer = new THREE.Mesh(new THREE.PlaneGeometry(CLOCK.w, CLOCK.h), new THREE.MeshBasicMaterial({ map: clockMap, fog: false }));
  slab(CLOCK.w + 0.16, CLOCK.h + 0.16, 0.08, 150, CLOCK.y, lz[0] + 0.04); timer.position.set(150, CLOCK.y, lz[0] + 0.09); lobby.add(timer);
  let shown = "";
  function clock(words, line, hurry = false) {
    const key = words + line + hurry;
    if (key === shown) return;
    shown = key;
    pen.fillStyle = "#05090c"; pen.fillRect(0, 0, 512, 230);
    pen.textAlign = "center"; pen.textBaseline = "middle"; pen.shadowBlur = 14;
    pen.fillStyle = pen.shadowColor = "#8fc9e8"; pen.font = "bold 34px 'Courier New', 'Droid Sans Mono', monospace"; pen.fillText(line, 256, 32);
    pen.fillStyle = pen.shadowColor = hurry ? "#ff5a48" : "#7ff0ff"; pen.font = "bold 176px 'Courier New', 'Droid Sans Mono', monospace"; pen.fillText(words, 256, 142);
    pen.shadowBlur = 0;
    clockMap.needsUpdate = true;
  }
  clock("0:15", "NEXT ROUND");

  // ---- The camera screen ----
  const target = new THREE.WebGLRenderTarget(768, 410, { samples: 2 }), eye = new THREE.PerspectiveCamera(58, SCREEN.w / SCREEN.h, 0.1, 170), eyeAt = V(), eyeLook = V();
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const off = document.createElement("canvas"); off.width = 384; off.height = 205;
  { const c = off.getContext("2d"); c.fillStyle = "#0a1116"; c.fillRect(0, 0, 384, 205); for (let y = 0; y < 205; y += 3) { c.fillStyle = `rgba(150,200,225,${0.03 + Math.random() * 0.05})`; c.fillRect(0, y, 384, 1); } c.textAlign = "center"; c.fillStyle = "#8fc9e8"; c.font = "bold 30px 'Courier New', monospace"; c.fillText("CAMERA", 192, 92); c.font = "bold 17px 'Courier New', monospace"; c.fillStyle = "#5f8aa3"; c.fillText("NOBODY IS OUT THERE", 192, 124); }
  const offMap = new THREE.CanvasTexture(off); offMap.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), new THREE.MeshBasicMaterial({ map: offMap, fog: false }));
  slab(SCREEN.w + 0.2, SCREEN.h + 0.2, 0.1, 150, SCREEN.y, lz[0] + 0.05); screen.position.set(150, SCREEN.y, lz[0] + 0.115); lobby.add(screen);
  let rest = 0, following = "";
  // focus: whom to show, { id, at }, or null. Call it once a frame while somebody is in the lobby.
  function film(renderer, dt, focus) {
    if (!focus) { screen.material.map = offMap; following = ""; return; }
    const { at } = focus, cut = following !== focus.id || eyeLook.distanceTo(at) > 6, k = cut ? 1 : 1 - Math.exp(-dt * 4);
    following = focus.id;
    const x = Math.min(HALL.x[1] - 1, Math.max(HALL.x[0] + 1, at.x + (at.x > MID ? -1.3 : 1.3)));
    eyeLook.lerp(V(at.x, at.y - 0.1, at.z - 0.8), k); eyeAt.lerp(V(x, Math.max(at.y + 1.5, waterLevel() + 0.6), Math.min(HALL.z[1] - 0.6, at.z + 3.3)), k);
    if ((rest -= dt) > 0) return;
    rest = 1 / FPS;
    eye.position.copy(eyeAt); eye.lookAt(eyeLook); eye.updateMatrixWorld();
    const was = renderer.getRenderTarget(), xr = renderer.xr.enabled, parts = [hall, goal, lobby], seen = parts.map((p) => p.visible);
    hall.visible = goal.visible = true; lobby.visible = false; renderer.xr.enabled = false;
    renderer.setRenderTarget(target); renderer.state.buffers.depth.setMask(true); renderer.render(scene, eye);
    renderer.setRenderTarget(was); renderer.xr.enabled = xr; parts.forEach((p, i) => { p.visible = seen[i]; });
    screen.material.map = target.texture;
  }

  // ---- Water, foam ----
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(hx[1] - hx[0], hz[1] - hz[0]).rotateX(-Math.PI / 2), waterMaterial(time, false)), wet = new THREE.Group(), foamSkin = waterMaterial(time, true);
  surface.position.set((hx[0] + hx[1]) / 2, 0, (hz[0] + hz[1]) / 2); surface.renderOrder = 1; surface.name = "splash-water";
  wet.add(surface);
  const foam = (points, wide, parent = wet) => { const m = new THREE.Mesh(foamRing(points, wide), foamSkin); m.position.y = 0.012; m.renderOrder = 2; m.name = "splash-foam"; parent.add(m); return m; };
  for (const [x, z] of PILLARS) foam(circle(x, z, PILLAR), 1);
  hall.add(wet);

  // ---- Platforms: everything that stays is one mesh, each one that sinks has its own ----
  const boards = new THREE.Group(); hall.add(boards);
  let pieces = [];
  function drawPlatform(t, slab, border) {
    const { stays, w, d } = slab, x = [0, w], z = [0, d], from = t.position.length / 3, dy = 0;
    const y = [PLATFORM.TOP - PLATFORM.THICK + dy, PLATFORM.TOP + dy], W = 0.34, top = (p) => 0.93 + 0.1 * near(Math.min(p.x - x[0], x[1] - p.x, p.z - z[0], z[1] - p.z), 0.8, 0.5);
    t.box(x, y, z, BIG, COLORS.mintside, (p) => (p.y > y[0] + 0.1 ? 1 : 0.6), "nsew"); t.quad(V(x[0], y[1], z[1]), V(x[1] - x[0]), V(0, 0, z[0] - z[1]), BIG, COLORS.mint, top, 1);
    if (!border || !stays) return t.put(from, slab);
    for (const [a, b] of [[x, [z[0], z[0] + W]], [x, [z[1] - W, z[1]]], [[x[0], x[0] + W], [z[0] + W, z[1] - W]], [[x[1] - W, x[1]], [z[0] + W, z[1] - W]]]) t.box(a, [y[1] - 0.2, y[1] + 0.022], b, SMALL, COLORS.border);
    for (const [a, b] of [[[x[0] - 0.02, x[1] + 0.02], [z[0] - 0.02, z[0]]], [[x[0] - 0.02, x[1] + 0.02], [z[1], z[1] + 0.02]], [[x[0] - 0.02, x[0]], z], [[x[1], x[1] + 0.02], z]]) t.box(a, [y[1] - 0.2, y[1] + 0.022], b, SMALL, COLORS.border);
    return t.put(from, slab);
  }
  function setLevel(list, level) {
    for (const m of [...boards.children]) { m.traverse((o) => o.geometry?.dispose()); boards.remove(m); }
    for (const m of wet.children.filter((o) => o.userData.board)) { m.geometry.dispose(); wet.remove(m); }
    const still = new Tiles();
    pieces = list.map((p) => {
      const ring = foam(around({ x: [0, p.w], z: [0, p.d] }).map(({ x, z, nx, nz }) => ({ ...toWorld(p, x - p.w / 2, z - p.d / 2), nx: nx * p.turn.c + nz * p.turn.s, nz: nz * p.turn.c - nx * p.turn.s })), 0.65); ring.userData.board = true;
      if (p.stays) { drawPlatform(still, p, level > 1); return { ring, mesh: null }; }
      const t = new Tiles(); drawPlatform(t, p, level > 1);
      const mesh = t.mesh(tiles, "splash-platform"); boards.add(mesh);
      return { ring, mesh };
    });
    if (still.index.length) boards.add(still.mesh(tiles, "splash-platforms"));
  }
  // down: how far platform i has sunk, in metres. shake: 0 to 1, about to go.
  function sink(i, down, shake) {
    const { mesh, ring } = pieces[i] ?? {};
    if (!mesh) return;
    mesh.position.set(Math.sin(time.value * 61) * 0.012 * shake, -down + Math.sin(time.value * 47) * 0.008 * shake, Math.cos(time.value * 53) * 0.012 * shake);
    mesh.visible = down < 2.2;
    ring.visible = down < 0.3 && waterLevel() < PLATFORM.TOP;
  }

  // ---- Splashes: flying drops and rings that run outward ----
  const DROPS = 90, drop = new THREE.SphereGeometry(1, 6, 5), dropSkin = new THREE.MeshBasicMaterial({ color: "#cfeaff" }), bursts = [], rings = [], ringShape = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) { const mesh = new THREE.InstancedMesh(drop, dropSkin, DROPS); mesh.frustumCulled = false; mesh.visible = false; mesh.name = "splash-drops"; hall.add(mesh); bursts.push({ mesh, age: 9, at: V(), drops: [] }); }
  for (let i = 0; i < 28; i++) { const mesh = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color: "#e4f5ff", transparent: true, depthWrite: false })); mesh.visible = false; mesh.renderOrder = 3; wet.add(mesh); rings.push({ mesh, age: 9, life: 1, size: 1 }); }
  function ripple(x, z, size = 1, life = 1.1) { const r = rings.reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a)); Object.assign(r, { age: 0, life, size }); r.mesh.position.set(x, 0.02, z); r.mesh.visible = true; }
  // Something hits the water. big: 1 = a gronk.
  function splash(x, z, big = 1) {
    const b = bursts.reduce((a, c) => (c.age > a.age ? c : a));
    b.age = 0; b.at.set(x, waterLevel(), z); b.mesh.visible = true;
    b.mesh.count = Math.round(DROPS * Math.min(1, 0.25 + 0.75 * big));
    b.drops = Array.from({ length: b.mesh.count }, () => { const a = Math.random() * 6.283, out = (0.4 + Math.random() * 1.9) * (0.5 + 0.5 * big), up = (1.6 + Math.random() * 3.6) * (0.45 + 0.55 * big); return { v: V(Math.cos(a) * out, up, Math.sin(a) * out), size: (0.009 + Math.random() ** 2 * 0.026) * (0.6 + 0.4 * big) }; });
    ripple(x, z, 1.5 * big + 0.3, 0.9); if (big > 0.6) { ripple(x, z, 2.6 * big, 1.5); }
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(), s = V();
  function update(dt) {
    time.value += dt;
    wet.position.y = waterLevel();
    if (waterLevel() > PLATFORM.TOP) for (const { ring } of pieces) ring.visible = false;
    for (const b of bursts) {
      if (!b.mesh.visible) continue;
      b.age += dt; let busy = false;
      b.drops.forEach(({ v, size }, i) => {
        p.copy(b.at).addScaledVector(v, b.age); p.y -= 4.9 * b.age * b.age;
        const alive = p.y > b.at.y - 0.05; busy ||= alive;
        b.mesh.setMatrixAt(i, m.compose(p, q, s.set(size, size * 1.7, size).multiplyScalar(alive ? 1 : 0)));
      });
      b.mesh.instanceMatrix.needsUpdate = true; b.mesh.visible = busy;
    }
    for (const r of rings) {
      if (!r.mesh.visible) continue;
      r.age += dt; const k = r.age / r.life;
      if (k >= 1) { r.mesh.visible = false; continue; }
      r.mesh.scale.setScalar(0.12 + r.size * (1 - (1 - k) ** 2)); r.mesh.material.opacity = 0.75 * (1 - k) ** 1.5;
    }
  }
  return {
    group, hall, target, screen, setLevel, sink, splash, ripple, update, clock, film,
    // part: where the player is, "lobby", "hall" or "goal"; null = on another map. all: draw everything (test.html).
    show(part, all = false) { group.visible = Boolean(part) || all; lobby.visible = part === "lobby" || all; hall.visible = goal.visible = part !== "lobby" || all; },
    // k: 0 = open, 1 = shut.
    door(k) { shut.visible = k > 0; shut.position.y = dt * (1 - k); }
  };
}

// ================= How much time is left, at the bottom of the player's own view =================
// It flickers like a lamp with a loose wire: when it appears, and again every few seconds.
export function createCountdown(camera) {
  const W = 640, H = 120, canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.12), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  mesh.name = "countdown"; mesh.renderOrder = 989; mesh.visible = false; camera.add(mesh);
  let shown = "", rest = 0, flicker = 0;
  return {
    mesh,
    // left: { words, hurry } or null = nothing. low: how far below the middle of the view, 1.3 m away.
    update(dt, left, low) {
      if (!left) { mesh.visible = false; return; }
      if (!mesh.visible) { mesh.visible = true; flicker = 0.7; }
      const key = left.words + left.hurry;
      if (key !== shown) {
        shown = key;
        pen.clearRect(0, 0, W, H);
        pen.font = "bold 88px Impact, 'Arial Black', 'Roboto Condensed', sans-serif"; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.lineJoin = "round";
        pen.lineWidth = 14; pen.strokeStyle = "#071016"; pen.strokeText(left.words, W / 2, H / 2 + 4);
        pen.fillStyle = left.hurry ? "#ff5a48" : "#d9f7ff"; pen.fillText(left.words, W / 2, H / 2 + 4);
        map.needsUpdate = true;
      }
      if ((flicker -= dt) < -rest) { flicker = 0.2 + Math.random() * 0.3; rest = (left.hurry ? 0.8 : 1.6) + Math.random() * 2.2; }
      mesh.material.opacity = flicker > 0 ? (Math.sin(flicker * 41) + 0.6 * Math.sin(flicker * 67) > 0.15 ? 0.25 : 0.95) : 0.95;
      mesh.position.set(0, -low, -1.3);
    }
  };
}
