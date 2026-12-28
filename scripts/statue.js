// A gronk (or Rictus) that never moves: posed once while loading, then frozen into plain geometry.
// No skeleton to work out every frame, and only one draw per material, so it costs the headset next to nothing.
import * as THREE from "three";
import { mergeGeometries } from "../vendor/buffer-geometry-utils.js";
import { ARM_STRAIGHTNESS, Monkey } from "./monkey.js";

export const LEAN = 0.07; // how far the arms hang away from the body, in radians

// Upright, both arms hanging straight down: as low as the hands go without the arms getting longer.
function hang(monkey, lean) {
  const hand = () => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), curls: [0.1, 0.15, 0.2] });
  const pose = { headPos: new THREE.Vector3(), headQuat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.max(0, lean - 0.12)), hands: [hand(), hand()] };
  monkey.setPose(pose); // the shoulders are in place after this
  pose.hands.forEach(({ pos, quat }, i) => {
    const side = i ? "R" : "L", s = i ? 1 : -1;
    monkey.bones.get(`upperarm_${side}`).getWorldPosition(pos);
    const length = (monkey.arms[i][0] + monkey.arms[i][1]) * ARM_STRAIGHTNESS;
    pos.x += s * Math.sin(lean) * length; pos.y -= Math.cos(lean) * length;
    quat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2); // fingers down, palms towards the body
  });
  monkey.setPose(pose);
}

// Where every corner of one skinned mesh ends up. The same sum as the shader in monkey.js, long arms included.
function freeze(mesh, stretch) {
  const { skeleton, geometry, bindMatrix } = mesh, from = geometry.getAttribute("position"), normals = geometry.getAttribute("normal"), uvs = geometry.getAttribute("uv");
  const joints = geometry.getAttribute("skinIndex"), weights = geometry.getAttribute("skinWeight");
  const moves = skeleton.bones.map((bone, i) => new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, skeleton.boneInverses[i]));
  const binds = skeleton.boneInverses.map((inverse) => inverse.clone().invert());
  const origins = binds.map((m) => new THREE.Vector3().setFromMatrixPosition(m)), axes = binds.map((m) => new THREE.Vector3(0, 1, 0).transformDirection(m));
  const position = new Float32Array(from.count * 3), normal = new Float32Array(from.count * 3), uv = new Float32Array(from.count * 2);
  const { morphTargetInfluences: open = [] } = mesh, morphs = (geometry.morphAttributes.position ?? []).map((shape, k) => ({ shape, k: open[k] ?? 0 })).filter(({ k }) => k); // an open mouth
  const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), sum = new THREE.Vector3(), turned = new THREE.Vector3();
  for (let i = 0; i < from.count; i++) {
    p.fromBufferAttribute(from, i);
    for (const { shape, k } of morphs) p.addScaledVector(q.fromBufferAttribute(shape, i), k);
    p.applyMatrix4(bindMatrix);
    n.fromBufferAttribute(normals, i).transformDirection(bindMatrix);
    sum.set(0, 0, 0); turned.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const weight = weights.getComponent(i, k), j = joints.getComponent(i, k);
      if (!weight) continue;
      q.copy(p);
      if (stretch) q.addScaledVector(axes[j], q.sub(origins[j]).dot(axes[j]) * (stretch[j] - 1)).add(origins[j]);
      sum.addScaledVector(q.applyMatrix4(moves[j]), weight);
      turned.addScaledVector(q.copy(n).transformDirection(moves[j]), weight);
    }
    sum.toArray(position, i * 3); turned.normalize().toArray(normal, i * 3);
    uv[i * 2] = uvs.getX(i); uv[i * 2 + 1] = uvs.getY(i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

// template: what loadMonkey() returned. place: where its lowest point is, which way it faces and how big it is.
// lit(geometry): bakes the light of the map into the corners. size: see Monkey. mouth: 0 = closed, 1 = wide open. glow: names of materials that shine by themselves. Returns a list of meshes.
export function buildStatue(template, color, place, lit, { lean = LEAN, size, mouth = 0, glow = [] } = {}) {
  const monkey = new Monkey(template, color, size), kinds = new Map();
  monkey.setMouth(mouth);
  hang(monkey, lean);
  for (const mesh of monkey.meshes) {
    const g = freeze(mesh, monkey.armStretch.get(mesh.name)), index = mesh.geometry.index;
    const all = index ? [...index.array] : [...Array(g.getAttribute("position").count).keys()];
    const materials = [mesh.material].flat(), groups = Array.isArray(mesh.material) ? mesh.geometry.groups : [{ start: 0, count: all.length, materialIndex: 0 }];
    for (const { start, count, materialIndex } of groups) {
      const material = materials[materialIndex], part = g.clone();
      part.setIndex(all.slice(start, start + count));
      if (!kinds.has(material.name)) kinds.set(material.name, { material, parts: [] });
      kinds.get(material.name).parts.push(part);
    }
  }
  const whole = [...kinds].map(([name, { material, parts }]) => ({ name, material, g: mergeGeometries(parts) }));
  const bounds = new THREE.Box3();
  for (const { g } of whole) { g.computeBoundingBox(); bounds.union(g.boundingBox); }
  return whole.map(({ name, material, g }) => {
    lit(g.translate(0, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2).applyMatrix4(place)); // measured from the fingertips, its lowest point
    g.boundingBox = null;
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: material.map, color: material.color, vertexColors: !glow.includes(name) }));
    mesh.name = `statue-${name}`;
    return mesh;
  });
}
