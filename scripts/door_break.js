// What is left of a door that Splinter broke down: torn plates and bent bars that fly off, land and stay there until the door is back.
import * as THREE from "three";
import { MAP_BOXES } from "./map.js";
import { depenetrate } from "./locomotion.js";
import { volume } from "./settings.js";
import { playSound } from "./sound.js";
import { mergeGeometries } from "../vendor/buffer-geometry-utils.js";

export const GONE = 30; // seconds until a broken door is back

const GRAVITY = 9.8, SHRINK = 0.6; // SHRINK: seconds the pieces take to disappear at the end
const between = (a, b) => a + Math.random() * (b - a);

function createDebris(scene) {
  const live = [], skins = new Map(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  // The door's own look, but lit like the players: the pieces do not stay where the light was baked.
  const skin = ({ material: old }) => { if (!skins.has(old)) skins.set(old, new THREE.MeshLambertMaterial({ map: old.map ?? null, color: old.color, side: THREE.DoubleSide })); return skins.get(old); };
  // A plate with torn sides, around its own middle.
  function shard(points, thick) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    g.computeBoundingBox();
    const middle = g.boundingBox.getCenter(new THREE.Vector3());
    return { g: g.translate(-middle.x, -middle.y, -middle.z), middle };
  }
  // plate: true = the steel sheet, false = the dark bars and the frame.
  function pieces(w, h) {
    const list = [], top = h * 0.5, half = w / 2 - 0.06, hit = [between(-0.15, 0.15), h * 0.36], near = (p, k) => [hit[0] + (p[0] - hit[0]) * k, hit[1] + (p[1] - hit[1]) * k];
    const edge = [[-half, 0.02], [-half * 0.35, 0.02], [half * 0.4, 0.02], [half, 0.02], [half, top * 0.55], [half, top], [half * 0.3, top], [-half * 0.45, top], [-half, top], [-half, top * 0.45]].map(([x, y]) => [x + (Math.abs(x) < half ? between(-0.2, 0.2) : 0), y]);
    const cracks = edge.map((p) => { const [x, y] = near(p, between(0.35, 0.65)); return [x + between(-0.09, 0.09), y + between(-0.07, 0.07)]; }); // halfway every tear it makes a bend
    edge.forEach((p, i) => { const k = (i + 1) % edge.length; list.push({ ...shard([near(p, 0.08), cracks[i], p, edge[k], cracks[k]], 0.07), plate: true }); });
    for (const s of [-1, 1]) {
      const bars = []; // half of the lattice
      for (let i = 0; i < 7; i++) for (const lean of [-1, 1]) bars.push(new THREE.BoxGeometry(0.03, between(0.35, 0.95), 0.025).rotateZ(lean * between(0.65, 0.9)).translate(between(-0.42, 0.42), between(-0.2, 0.2), 0));
      list.push({ g: mergeGeometries(bars), middle: new THREE.Vector3(s * 0.55, h * 0.66, 0) });
      list.push({ g: new THREE.BoxGeometry(w * 0.42, 0.1, 0.1), middle: new THREE.Vector3((s * w) / 4, h - 0.06, 0) }, { g: new THREE.BoxGeometry(0.1, h * 0.8, 0.1), middle: new THREE.Vector3(s * half, h * 0.45, 0) }); // half of the beam at the top, and one side of the frame
    }
    return list;
  }
  const drop = (p) => { live.splice(live.indexOf(p), 1); scene.remove(p.body); p.body.geometry.dispose(); };
  return {
    live,
    // gate: see GATES in map.js, mesh: its group from world.js, dir: which way the blow went, stays: seconds.
    add(gate, mesh, dir, stays) {
      const turn = new THREE.Quaternion().setFromAxisAngle(v.set(0, 1, 0), gate.yaw), [dark, plates = dark] = mesh.children;
      const boxes = MAP_BOXES.filter((b) => b !== gate.box && Math.abs(b.centre.x - gate.x) < b.half.x + 6 && Math.abs(b.centre.z - gate.z) < b.half.z + 6 && b.max.y > gate.y - 4 && b.min.y < gate.y + 4);
      for (const { g, middle, plate } of pieces(gate.width, gate.height)) {
        const body = new THREE.Mesh(g, skin(plate ? plates : dark)), push = between(2.6, 5.2) * Math.exp(-Math.hypot(middle.x, middle.y - gate.height * 0.4) * 0.35);
        body.name = "door-piece"; body.quaternion.copy(turn);
        body.position.copy(middle).applyQuaternion(turn).add(v.set(gate.x, gate.y, gate.z));
        scene.add(body);
        live.push({ body, boxes, left: stays, flat: null, spin: between(3, 10), axis: new THREE.Vector3(between(-1, 1), between(-1, 1), between(-1, 1)).normalize(), vel: new THREE.Vector3(middle.x * between(0.4, 1.4), between(0.4, 2.2), 0).applyQuaternion(turn).addScaledVector(dir, push) });
      }
    },
    update(dt) {
      for (const p of [...live]) {
        const { body, vel } = p;
        if ((p.left -= dt) <= 0) { drop(p); continue; }
        if (p.left < SHRINK) body.scale.setScalar(p.left / SHRINK);
        if (p.flat) { if (p.flat.k < 1) { p.flat.k = Math.min(1, p.flat.k + dt / 0.18); body.quaternion.slerpQuaternions(p.flat.from, p.flat.to, p.flat.k); } continue; }
        for (let n = Math.ceil(dt / 0.02), i = 0; i < n && !p.flat; i++) {
          vel.y -= (GRAVITY * dt) / n; body.position.addScaledVector(vel, dt / n);
          const out = depenetrate(body.position, 0.06, p.boxes);
          body.position.set(out.pos.x, out.pos.y, out.pos.z);
          for (const w of out.normals) {
            const into = vel.x * w.x + vel.y * w.y + vel.z * w.z;
            if (into < 0) { vel.x -= w.x * into * 1.25; vel.y -= w.y * into * 1.25; vel.z -= w.z * into * 1.25; vel.multiplyScalar(0.72); p.spin *= 0.6; }
            if (w.y < 0.6 || vel.length() > 1) continue;
            const front = v.set(0, 0, 1).applyQuaternion(body.quaternion), up = new THREE.Vector3(w.x, w.y, w.z).multiplyScalar(front.y < 0 ? -1 : 1); // it comes to rest on its flat side
            p.flat = { k: 0, from: body.quaternion.clone(), to: new THREE.Quaternion().setFromUnitVectors(front, up).multiply(body.quaternion) };
            body.position.y -= 0.02;
            break;
          }
        }
        if (!p.flat) body.quaternion.premultiply(q.setFromAxisAngle(p.axis, p.spin * dt));
      }
    }
  };
}

// gates: see gates.js. heard(): is the listener on the map with the doors?
export function createDoorBreaker(scene, gates, heard = () => true) {
  const debris = createDebris(scene), shaking = new Map(), middle = ({ gate: { x, y, z, height } }) => ({ x, y: y + height / 2, z });
  const say = (name, at, loud = 1) => { if (heard()) playSound(name, { at, volume: volume("doors") * loud }); };
  return {
    debris,
    // The first blow: it rattles. dir: which way he hits.
    hit(i, dir) { if (gates.gates[i]?.mesh) shaking.set(gates.gates[i], { time: 0, dir }); },
    // It breaks. left: seconds until it is back. quiet: it was broken before we came in.
    smash(i, dir, left = GONE, quiet = false) {
      const g = gates.gates[i];
      if (!g || g.broken) return false;
      if (!quiet) { say("door_break.wav", middle(g), 2.2); if (g.mesh) debris.add(g.gate, g.mesh, dir, left); }
      gates.smash(i, left);
      return true;
    },
    // After gates.update().
    update(dt) {
      for (const g of gates.back) say("dooropen.wav", middle(g), 1.6);
      for (const [g, s] of shaking) {
        s.time += dt;
        const k = Math.max(0, 1 - s.time / 0.4), far = k * k * 0.09 * Math.cos(s.time * 70);
        g.mesh.position.x = s.dir.x * far; g.mesh.position.z = s.dir.z * far;
        if (!k) shaking.delete(g);
      }
      debris.update(dt);
    }
  };
}
