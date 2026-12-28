// Visible damage on a gronk: every punch leaves a real dent in the model, with torn flesh in it and bloody fur around it.
// More punches on the same spot make one deeper, wider hole.
// It also draws the cheese pull (the body stretching while it is pulled apart) and the torn ends of a corpse.
// Wounds are kept in the model's own resting pose (before the skeleton moves it), so they stick to the body and look the same for everybody.
import * as THREE from "three";

// ---- Looks you can tune. One unit is 1.3 metres (the size of the model file). ----
export const WOUND = {
  MOST: 4,                        // separate wounds on one gronk; one more joins the nearest
  JOIN: 0.085,                    // a punch this close to an older wound makes that one bigger
  RADIUS: [0, 0.074, 0.098, 0.118], // how wide the dent is after 1, 2 and 3 punches on one spot
  DEPTH: [0, 0.034, 0.064, 0.088],  // and how deep
  STRONG: 0.35,                   // a strong punch counts for this much extra
  ARM: 0.024                      // arms are thin, so they are never dented deeper than this
};
const NECK = WOUND.MOST, SHOULDER = NECK + 1, SLOTS = SHOULDER + 2; // after the wounds: the stump of a neck, and of the left and right arm
const ARM_STUMP = [1, -1].map((s) => ({ p: [s * 0.124, 0.557, 0], n: [-s, 0, 0], wide: 0.066, deep: 0.03 })), ARM_CUT = 0.112; // where an arm comes off, measured from the middle of the body
const PARTS = ["Head", "Torso", "Arm_L", "Arm_R"], BONES = ["head", "spine", "upperarm_L", "upperarm_R"];
const along = (list, level) => { const k = Math.min(level, list.length - 1), i = Math.min(Math.floor(k), list.length - 2); return list[i] + (list[i + 1] - list[i]) * (k - i); };
const round = (v) => Math.round(v * 1000) / 1000;

// Adds a punch to a list of wounds and returns the new list. spot: { part, p, n } from surface() below; n points into the body.
export function addWound(list, { part, p, n }, strong) {
  const power = 1 + (strong ? WOUND.STRONG : 0), far = (w) => Math.hypot(w.p[0] - p[0], w.p[1] - p[1], w.p[2] - p[2]);
  const near = list.reduce((best, w) => (!best || far(w) < far(best) ? w : best), null);
  if (!near || (far(near) > WOUND.JOIN && list.length < WOUND.MOST)) return [...list, { part, p, n, level: power }];
  const k = far(near) > WOUND.JOIN ? 0 : 0.35, turned = near.n.map((v, i) => v + (n[i] - v) * k), length = Math.hypot(...turned) || 1;
  return list.map((w) => (w === near ? { part: w.part, p: w.p.map((v, i) => v + (p[i] - v) * k), n: turned.map((v) => v / length), level: w.level + power } : w));
}
// For sending to the others, and never trusting what arrives.
export const packWounds = (list) => list.map((w) => [w.part, ...w.p.map(round), ...w.n.map(round), round(w.level)]);
export function unpackWounds(data) {
  if (!Array.isArray(data) || data.length > WOUND.MOST) return null;
  const list = data.map((d) => {
    const spot = Array.isArray(d) && d.length === 8 ? unpackSpot({ b: d[0], p: d.slice(1, 4), n: d.slice(4, 7) }) : null;
    return spot && Number.isFinite(d[7]) ? { ...spot, level: Math.min(9, Math.max(0, d[7])) } : null;
  });
  return list.every(Boolean) ? list : null;
}
export function unpackSpot({ b, p, n }) {
  const fine = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) < 1.5);
  if (!PARTS[b] || !fine(p) || !fine(n)) return null;
  const length = Math.hypot(...n);
  return length > 0.5 ? { part: b, p, n: n.map((v) => v / length) } : null;
}

// ---- Drawing ----
const VERTEX = `
uniform vec4 woundAt[${SLOTS}];  // where, and how wide (0 = no wound)
uniform vec4 woundIn[${SLOTS}];  // which way it goes in, and how deep
uniform float woundMost;
uniform vec4 cut;                   // everything on this side of a plane is gone: direction, distance (9 = nothing is cut)
uniform vec3 pullBy;                // the cheese pull: how far the far end is pulled away...
uniform vec4 pullAxis;              // ...in which direction the body stretches, and where that begins
uniform vec4 pullMid;               // the middle of the stretch, and how long it is
uniform vec3 pullPart;              // is this part stretched, does it already move along completely, how thin it gets
uniform mat3 woundBack;             // from the resting pose to this part's own axes
varying vec3 vFlesh;
varying float vPull;
vec3 dentMove, dentTilt;
void dent(vec3 b) {
  dentMove = dentTilt = vec3(0.0);
  for (int i = 0; i < ${SLOTS}; i++) {
    if (woundAt[i].w <= 0.0) continue;
    vec3 away = b - woundAt[i].xyz; float wide = woundAt[i].w, deep = min(woundIn[i].w, woundMost), r2 = dot(away, away) / (wide * wide);
    if (r2 > 4.0) continue;
    float in1 = max(0.0, 1.0 - r2), lip = 0.22 * exp(-7.0 * (r2 - 1.15) * (r2 - 1.15));      // a bowl, with a swollen rim around it
    dentMove += woundIn[i].xyz * deep * (in1 * in1 - lip);
    float slope = (-2.0 * in1 + 14.0 * (r2 - 1.15) * lip) * 2.0 / (wide * wide);
    dentTilt += away * slope * deep * -1.0;
  }
  vPull = 0.0;
  if (pullPart.x > 0.0) {
    float t = clamp((dot(b, pullAxis.xyz) - pullAxis.w) / pullMid.w, 0.0, 1.0), k = t * t * (3.0 - 2.0 * t), thin = 4.0 * k * (1.0 - k);
    vec3 off = b - pullMid.xyz; off -= pullAxis.xyz * dot(off, pullAxis.xyz);
    dentMove += pullBy * (k - pullPart.y) - off * thin * pullPart.z;
    vPull = thin * thin * pullPart.z * 2.0; // 0 to 1: how badly the skin is stretched here
  }
  float over = dot(b, cut.xyz) - cut.w;
  if (over > 0.0) dentMove -= cut.xyz * (over - 0.008 - 0.007 * sin(b.y * 71.0 + b.z * 23.0) - 0.006 * sin(b.z * 97.0 - b.y * 41.0)); // flattened onto the plane, which closes the hole
}
`;
const FRAGMENT = `
uniform vec4 woundAt[${SLOTS}];
uniform vec4 woundIn[${SLOTS}];
uniform vec3 woundDown;
uniform vec4 cut;
uniform int wounds;
varying vec3 vFlesh;
varying float vPull;
float fleshHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float fleshNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); i += 200.0;
  return mix(mix(mix(fleshHash(i), fleshHash(i + vec3(1, 0, 0)), f.x), mix(fleshHash(i + vec3(0, 1, 0)), fleshHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fleshHash(i + vec3(0, 0, 1)), fleshHash(i + vec3(1, 0, 1)), f.x), mix(fleshHash(i + vec3(0, 1, 1)), fleshHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fleshRaw = 0.0, fleshHeight = 0.0;
void woundColor(inout vec3 color) {
  if (wounds == 0 && vPull <= 0.001 && cut.w > 8.0) return;
  float ragged = 0.0, fine = 0.0, open = 0.0, stain = 0.0, deep = 0.0; bool near = false;
  for (int i = 0; i < ${SLOTS}; i++) {
    float wide = woundAt[i].w; if (wide <= 0.0) continue;
    vec3 away = vFlesh - woundAt[i].xyz; float r = length(away) / wide;
    if (r > 3.0) continue;
    if (!near) { near = true; fine = fleshNoise(vFlesh * 190.0); ragged = fleshNoise(vFlesh * 34.0) * 0.6 + fleshNoise(vFlesh * 83.0) * 0.4; }
    float edge = r + (ragged - 0.5) * 0.8 + (fine - 0.5) * 0.16;
    open = max(open, 1.0 - smoothstep(0.76, 0.90, edge));
    stain = max(stain, 1.0 - smoothstep(0.92, 1.36, edge));
    deep = max(deep, (1.0 - smoothstep(0.0, 0.62, r)) * clamp(woundIn[i].w / ${WOUND.DEPTH[3].toFixed(3)}, 0.3, 1.0));
    // Blood runs down from it in a few thin trails.
    float down = dot(away, woundDown) / wide; vec3 side = away - woundDown * dot(away, woundDown);
    float trail = fleshNoise(vec3(side.x * 62.0, side.z * 62.0, float(i) * 7.0)), reach = 1.0 + 1.7 * fleshNoise(vec3(side.x * 45.0 + 9.0, side.z * 45.0, 3.0));
    stain = max(stain, step(0.0, down) * smoothstep(0.60, 0.70, trail) * (1.0 - smoothstep(reach * 0.8, reach, down)) * (1.0 - smoothstep(0.55, 0.8, length(side) / wide)) * 0.9);
  }
  float torn = dot(vFlesh, cut.xyz) - cut.w;
  if (torn > -0.09 || vPull > 0.001) {
    if (!near) { near = true; fine = fleshNoise(vFlesh * 190.0); ragged = fleshNoise(vFlesh * 34.0) * 0.6 + fleshNoise(vFlesh * 83.0) * 0.4; }
    open = max(open, smoothstep(-0.012, -0.002, torn + (ragged - 0.5) * 0.034));
    stain = max(stain, smoothstep(-0.07, -0.01, torn + (ragged - 0.5) * 0.06));
    float rip = vPull * 1.35 + (ragged - 0.5) * 0.9 * smoothstep(0.0, 0.25, vPull); // the skin tears open bit by bit while it stretches
    open = max(open, smoothstep(0.62, 0.74, rip)); stain = max(stain, smoothstep(0.34, 0.72, rip));
  }
  if (!near) return;
  color = mix(color, color * vec3(0.13, 0.010, 0.008) + vec3(0.030, 0.001, 0.001), stain * (0.80 + 0.20 * fine));
  float strands = fleshNoise(vFlesh * mix(vec3(95.0, 70.0, 95.0), vec3(150.0, 14.0, 150.0), step(0.001, vPull)));
  vec3 flesh = mix(vec3(0.040, 0.002, 0.002), vec3(0.215, 0.014, 0.011), smoothstep(0.30, 0.85, strands * 0.6 + ragged * 0.5));
  flesh = mix(flesh, vec3(0.34, 0.10, 0.07), smoothstep(0.80, 0.95, fine) * 0.35) * (1.0 - 0.80 * deep);
  color = mix(color, flesh, open);
  fleshRaw = max(open, stain);
  fleshHeight = open * open * (-0.003 + 0.007 * strands + 0.006 * ragged);
}
vec3 fleshNormal(vec3 at, vec3 normal, float side) { // light catches the bumps in the flesh and the torn edge
  if (fleshRaw <= 0.0) return normal;
  vec3 x = dFdx(at), y = dFdy(at), a = cross(y, normal), b = cross(normal, x); float d = dot(x, a) * side;
  return normalize(abs(d) * normal - sign(d) * (dFdx(fleshHeight) * a + dFdy(fleshHeight) * b) * 1.3);
}
`;

// One per gronk. add(material, mesh) before the first picture; set(list) shows wounds.
const NONE = { x: 0, y: 0, z: 0 };
export function createDamage() {
  const cut = new THREE.Vector4(0, 0, 0, 9), pullBy = new THREE.Vector3(), pullAxis = new THREE.Vector4(), pullMid = new THREE.Vector4(0, 0, 0, 1), body = new THREE.Vector3(), head = new THREE.Vector3(), none = new THREE.Vector3();
  let stump = null, gone = [false, false], tug = [0, 0]; // gone: arms that came off; tug: how far they are being pulled, 0 to 1
  const armCut = new THREE.Vector4(0, 0, 0, 9);
  const at = Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, 0)), into = Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, 0)), count = { value: 0 };
  let list = [];
  const recount = () => { count.value = list.length + (stump ? 1 : 0) + [0, 1].filter((i) => gone[i] || tug[i] > 0).length; };
  function shoulders() {
    ARM_STUMP.forEach(({ p, n, wide, deep }, i) => { const k = gone[i] ? 1 : tug[i]; at[SHOULDER + i].set(...p, wide * Math.min(1, k * 1.15)); into[SHOULDER + i].set(...n, gone[i] ? deep : 0); });
    recount();
  }
  return {
    get list() { return list; },
    set(next) {
      list = next;
      recount();
      at.forEach((v, i) => { if (i >= WOUND.MOST) return; const w = list[i]; w ? v.set(...w.p, along(WOUND.RADIUS, w.level)) : v.set(0, 0, 0, 0); });
      into.forEach((v, i) => { if (i >= WOUND.MOST) return; const w = list[i]; w ? v.set(...w.n, along(WOUND.DEPTH, w.level)) : v.set(0, 0, 0, 0); });
    },
    // Her teeth: the whole front of the head is gone (undertow.js). It uses the place of the neck, which a whole body does not need.
    bite() { stump = { p: [0, 0.684, 0.142], n: [0, 0.05, -1], wide: 0.118, deep: 0.1 }; at[NECK].set(...stump.p, stump.wide); into[NECK].set(...stump.n, stump.deep); recount(); },
    // Which arms are gone: [left, right]. The wound where they were stays.
    lose(arms) { gone = [Boolean(arms[0]), Boolean(arms[1])]; shoulders(); },
    // A piece of a corpse (corpse.js): "left" and "right" halves, "body" without a head, "head", or one arm.
    tear(kind) {
      if (kind.startsWith("arm")) { const s = kind === "arm-l" ? 1 : -1; armCut.set(-s, 0, 0, -ARM_CUT); return; }
      if (kind === "left") cut.set(-1, 0, 0, 0); else if (kind === "right") cut.set(1, 0, 0, 0); // the model faces us: its left is on the plus side
      if (kind === "body") stump = { p: [0, 0.614, 0], n: [0, -1, 0], wide: 0.078, deep: 0.03 };
      else if (kind !== "whole") stump = kind === "head" ? { p: [0, 0.599, 0], n: [0, 1, 0], wide: 0.08, deep: 0.026 } : { p: [0, 0.614, 0], n: [0, -1, 0], wide: 0.07, deep: 0.02 };
      if (stump) { at[NECK].set(...stump.p, stump.wide); into[NECK].set(...stump.n, stump.deep); recount(); }
    },
    // The cheese pull: see solve() in hold.js. pull: null, or { mode, v: how far (body axes, metres), side, k: 0 to 1 }.
    stretch(pull, size) {
      const arm = pull?.mode === 3 ? pull.arm : -1, was = tug[0] + tug[1];
      tug = [0, 1].map((i) => (i === arm ? Math.min(1, Math.max(0, pull.k)) : 0)); // the skin around the shoulder gives way bit by bit
      if (was || arm >= 0) shoulders();
      if (!pull || pull.k <= 0 || arm >= 0) { body.x = head.x = 0; return; }
      const thin = Math.min(0.5, 0.5 * pull.k ** 0.8), { x, y, z } = pull.v ?? NONE;
      pullBy.set(-x, y, -z).divideScalar(size);
      if (pull.mode === 1) { pullAxis.set(0, 1, 0, 0.49); pullMid.set(0, 0.6, 0, 0.17); body.set(1, 0, thin); head.set(1, 1, thin); }
      else { pullAxis.set(-pull.side, 0, 0, -0.1); pullMid.set(0, 0.45, 0, 0.2); body.set(1, 0, thin); head.set(0, 0, 0); }
    },
    // Changes the shader of one part of the body.
    shader(shader, { name, bindMatrix }) {
      const part = name === "Torso" ? body : ["Head", "Nose", "Eye_L", "Eye_R", "Ear_L", "Ear_R"].includes(name) ? head : none;
      Object.assign(shader.uniforms, { cut: { value: name === "Torso" ? cut : name.startsWith("Arm_") ? armCut : new THREE.Vector4(0, 0, 0, 9) }, pullBy: { value: pullBy }, pullAxis: { value: pullAxis }, pullMid: { value: pullMid }, pullPart: { value: part } });
      const arm = name.startsWith("Arm_") || name.startsWith("Hand_");
      Object.assign(shader.uniforms, { woundBack: { value: new THREE.Matrix3().setFromMatrix4(bindMatrix).invert() }, woundAt: { value: at }, woundIn: { value: into }, wounds: count, woundMost: { value: arm ? WOUND.ARM : 1 }, woundDown: { value: new THREE.Vector3(arm ? (name.endsWith("L") ? 1 : -1) : 0, arm ? 0 : -1, 0) } });
      shader.vertexShader = shader.vertexShader.replace("void main() {", `${VERTEX}\nvoid main() {`)
        .replace("#include <morphnormal_vertex>", `#include <morphnormal_vertex>
          vFlesh = (bindMatrix * vec4(position, 1.0)).xyz;
          dent(vFlesh);
          vec3 bindNormal = normalize(mat3(bindMatrix) * objectNormal);
          float facing = 0.0; for (int i = 0; i < ${SLOTS}; i++) if (woundAt[i].w > 0.0 && distance(vFlesh, woundAt[i].xyz) < woundAt[i].w * 2.0) facing = min(facing, dot(bindNormal, woundIn[i].xyz));
          objectNormal = woundBack * (dot(vFlesh, cut.xyz) > cut.w ? cut.xyz : normalize(bindNormal + dentTilt * facing));`)
        .replace("#include <morphtarget_vertex>", `#include <morphtarget_vertex>
          transformed += woundBack * dentMove;`);
      shader.fragmentShader = shader.fragmentShader.replace("void main() {", `${FRAGMENT}\nvoid main() {`)
        .replace("#include <map_fragment>", "#include <map_fragment>\nwoundColor(diffuseColor.rgb);")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = fleshNormal(-vViewPosition, normal, faceDirection);")
        .replace("#include <lights_phong_fragment>", "#include <lights_phong_fragment>\nmaterial.specularColor = mix(material.specularColor, vec3(0.055, 0.040, 0.040), fleshRaw);\nmaterial.specularShininess = mix(material.specularShininess, 22.0, fleshRaw);");
    }
  };
}

// ---- Where a punch lands ----
const m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), origin = new THREE.Vector3(), aim = new THREE.Vector3(), base = new THREE.Vector3(), axis = new THREE.Vector3();
// From the resting pose of one part to where that part is now.
function moveOf(monkey, part, out) {
  const mesh = monkey.meshes.find((x) => x.name === PARTS[part]), { bones, boneInverses } = mesh.skeleton, i = bones.findIndex((b) => b.name === BONES[part]);
  const stretch = monkey.armStretch.get(mesh.name)?.[i] ?? 1;
  out.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]);
  if (stretch !== 1) { // long arms: see extendArm in monkey.js
    const bind = boneInverses[i].clone().invert(); base.setFromMatrixPosition(bind); axis.set(0, 1, 0).transformDirection(bind);
    const { x, y, z } = axis, s = stretch - 1, d = base.dot(axis) * s;
    out.multiply(new THREE.Matrix4().set(1 + s * x * x, s * x * y, s * x * z, -d * x, s * x * y, 1 + s * y * y, s * y * z, -d * y, s * x * z, s * y * z, 1 + s * z * z, -d * z, 0, 0, 0, 1));
  }
  return { mesh, i };
}
// The spot on the skin that a fist at `point`, moving along `dir`, meets first: { part, p, n, at }, or null. at: where that is in the world.
export function surface(monkey, point, dir) {
  let best = null, least = Infinity;
  for (let part = 0; part < PARTS.length; part++) {
    const { mesh, i: bone } = moveOf(monkey, part, m), back = m.clone().invert(), { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!mesh.visible && part > 1) continue;
    origin.copy(point).applyMatrix4(back); aim.copy(dir).transformDirection(back);
    for (let i = 0; i < position.count; i++) {
      if (part > 1 && !(skinIndex.getX(i) === bone && skinWeight.getX(i) > 0.5)) continue; // only the upper arm
      n.fromBufferAttribute(normal, i).transformDirection(mesh.bindMatrix);
      if (n.dot(aim) > -0.15) continue; // the far side
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
      const x = v.x - origin.x, y = v.y - origin.y, z = v.z - origin.z, ahead = x * aim.x + y * aim.y + z * aim.z, score = x * x + y * y + z * z - ahead * ahead * 0.95;
      if (score >= least) continue;
      least = score;
      best = { part, p: v.toArray(), n: n.multiplyScalar(-0.6).addScaledVector(aim, 0.4).normalize().toArray(), at: new THREE.Vector3().copy(v).applyMatrix4(m) };
    }
  }
  return best;
}
// Where a wound is in the world right now.
export function woundPlace(monkey, { part, p }, out = new THREE.Vector3()) { moveOf(monkey, part, m); return out.fromArray(p).applyMatrix4(m); }
