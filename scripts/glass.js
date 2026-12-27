// Breakable windows. Jump into one fast enough and it shatters; it comes back by itself.
import * as THREE from "three";
import { GLASS } from "./map.js";
import { TUNING } from "./locomotion.js";
import { volume } from "./settings.js";
import assets from "./assets.js";

const BREAK_SPEED = 3.5;    // metres per second towards the glass that breaks it (the fastest jump is about 7)
const STRONG_SPEED = 5.2;   // this fast, and head first: strong_smash_glass.wav
const RESPAWN = 8;          // seconds until the glass is back
const KEEP_SPEED = 0.85;    // how much of the player's speed is left after going through
const SHARDS = 150;         // pieces per window
const SHARD_LIFE = 3.4;     // seconds before the pieces have shrunk away

const away = 1000;          // a broken window's collision box is parked this far below the map
function moveBox(box, dy) { box.centre.y += dy; box.min.y += dy; box.max.y += dy; }

export function buildGlass(scene, material) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3(), tint = new THREE.Color();
  // One lopsided triangle; stretching it differently for each piece makes them all look different.
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.36, 0, 0.56, -0.22, 0, -0.08, 0.6, 0], 3));
  const shardMaterial = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  const toothMaterial = new THREE.MeshBasicMaterial({ color: "#cfe4ea", transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });

  const windows = GLASS.map(({ x, y, z, box, floors, ledge }) => {
    const group = new THREE.Group(), w = x[1] - x[0], h = y[1] - y[0];
    group.name = "window";
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), material.clone());
    pane.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z);
    // Jagged bits left standing in the frame while the window is broken.
    const teeth = [];
    const edge = (length, at) => {
      for (let a = 0; a < length;) {
        const b = Math.min(length, a + 0.10 + Math.random() * 0.24), tip = a + (b - a) * (0.2 + Math.random() * 0.6), deep = 0.05 + Math.random() ** 2.2 * 0.42;
        teeth.push(...at(a, 0), ...at(b, 0), ...at(tip, deep));
        a = b;
      }
    };
    edge(w, (a, d) => [x[0] + a, y[0] + d, z]); edge(w, (a, d) => [x[0] + a, y[1] - d, z]);
    edge(h, (a, d) => [x[0] + d, y[0] + a, z]); edge(h, (a, d) => [x[1] - d, y[0] + a, z]);
    const rest = new THREE.Mesh(new THREE.BufferGeometry(), toothMaterial);
    rest.geometry.setAttribute("position", new THREE.Float32BufferAttribute(teeth, 3));
    rest.visible = false;
    const shards = new THREE.InstancedMesh(shape, shardMaterial, SHARDS);
    shards.frustumCulled = false;
    shards.visible = false;
    group.add(pane, rest, shards);
    scene.add(group);
    return { x, y, z, box, floors, ledge, pane, rest, shards, clear: material.opacity, broken: false, timer: 0, age: 0, fade: 1, pieces: [] };
  });

  // point: where it was hit. velocity: of whoever hit it.
  function smash(g, point, velocity) {
    if (g.broken) return;
    g.broken = true; g.timer = RESPAWN; g.age = 0;
    moveBox(g.box, -away);
    g.pane.visible = false; g.rest.visible = true; g.shards.visible = true;
    g.pieces = Array.from({ length: SHARDS }, (_, i) => {
      const near = i < SHARDS * 0.4; // more, smaller pieces around the hit
      const px = near ? point.x + (Math.random() - 0.5) * 1.3 : g.x[0] + Math.random() * (g.x[1] - g.x[0]);
      const py = near ? point.y + (Math.random() - 0.5) * 1.3 : g.y[0] + Math.random() * (g.y[1] - g.y[0]);
      const pos = new THREE.Vector3(Math.min(g.x[1], Math.max(g.x[0], px)), Math.min(g.y[1], Math.max(g.y[0], py)), g.z);
      const dx = pos.x - point.x, dy = pos.y - point.y, far = Math.hypot(dx, dy), push = Math.exp(-far * 0.9), size = (near ? 0.05 : 0.09) + Math.random() ** 2 * (near ? 0.13 : 0.3);
      return {
        pos, size: new THREE.Vector3(size * (0.6 + Math.random() * 0.8), size * (0.7 + Math.random()), 1),
        vel: new THREE.Vector3(velocity.x * push * 0.7 + (dx / (far + 0.3)) * push * 2.2 + (Math.random() - 0.5) * 0.8, velocity.y * push * 0.4 + (dy / (far + 0.3)) * push * 1.8 + Math.random() * 0.5,
          velocity.z * (0.12 + push * (0.45 + Math.random() * 0.55)) + (Math.random() - 0.5) * 0.7),
        turn: new THREE.Quaternion().setFromAxisAngle(n.set(0, 0, 1), Math.random() * 6.3), axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: (2 + Math.random() * 9) * (0.4 + push), still: false
      };
    });
  }
  function fly(g, dt) {
    g.age += dt;
    const shrink = Math.min(1, Math.max(0, (SHARD_LIFE - g.age) / 0.8));
    if (!shrink) { g.shards.visible = false; g.pieces = []; return; }
    g.pieces.forEach((piece, i) => {
      if (!piece.still) {
        piece.vel.y -= TUNING.GRAVITY * dt;
        piece.pos.addScaledVector(piece.vel, dt);
        piece.turn.premultiply(q.setFromAxisAngle(piece.axis, piece.spin * dt));
        const ground = (piece.pos.z > g.ledge[0] && piece.pos.z < g.ledge[1] ? g.y[0] : g.floors[piece.pos.z < g.z ? 0 : 1]) + 0.012;
        if (piece.pos.y < ground) {
          piece.pos.y = ground;
          if (piece.vel.y < -1.6) { piece.vel.set(piece.vel.x * 0.5, -piece.vel.y * 0.24, piece.vel.z * 0.5); piece.spin *= 0.6; }
          else { piece.still = true; piece.turn.setFromAxisAngle(n.set(1, 0, 0), -Math.PI / 2).premultiply(q.setFromAxisAngle(n.set(0, 1, 0), i * 2.4)); } // lies flat
        }
      }
      g.shards.setMatrixAt(i, m.compose(piece.pos, piece.turn, s.copy(piece.size).multiplyScalar(shrink)));
      const shine = Math.abs(n.set(0, 0, 1).applyQuaternion(piece.turn).dot(p.set(0.3, 0.8, 0.52))); // glints as it tumbles
      g.shards.setColorAt(i, tint.setRGB(0.42 + shine ** 6 * 1.2, 0.52 + shine ** 6 * 1.1, 0.56 + shine ** 6 * 1.05));
    });
    g.shards.instanceMatrix.needsUpdate = true;
    if (g.shards.instanceColor) g.shards.instanceColor.needsUpdate = true;
  }

  // Everything of the player that can meet a window: where it is, and where it will be by the end of this frame.
  function partsOf(state, input, dt) {
    const world = (local, ahead) => ({ x: state.pos.x + local.x + state.vel.x * ahead, y: state.pos.y + local.y + state.vel.y * ahead, z: state.pos.z + local.z + state.vel.z * ahead });
    const size = state.size ?? 1, chest = { x: input.head.x, y: input.head.y - TUNING.TORSO_DROP * size, z: input.head.z };
    const parts = [{ name: "head", radius: TUNING.HEAD_RADIUS * size, now: world(input.head, 0), next: world(input.head, dt) }, { name: "body", radius: TUNING.TORSO_RADIUS * size, now: world(chest, 0), next: world(chest, dt) }];
    input.hands.forEach((hand, i) => { if (hand && state.hands[i].init) parts.push({ name: "hand", radius: TUNING.HAND_RADIUS, now: state.hands[i].pos, next: world(hand, dt) }); });
    return parts;
  }
  const inside = (g, at, margin) => at.x > g.x[0] - margin && at.x < g.x[1] + margin && at.y > g.y[0] - margin && at.y < g.y[1] + margin;

  return {
    windows, smash,
    boxes: GLASS.map((g) => g.box),
    // Call once a frame, before the player moves. Returns null, or { strong } when a window has just been broken.
    update(dt, state = null, input = null) {
      dt = Math.min(dt, 0.05);
      const parts = state ? partsOf(state, input, dt) : [];
      let result = null;
      for (const g of windows) {
        if (g.broken) {
          if (g.pieces.length) fly(g, dt);
          g.timer -= dt;
          // Never come back while somebody is standing in the frame.
          if (g.timer <= 0 && !parts.some((part) => Math.abs(part.now.z - g.z) < part.radius + 0.12 && inside(g, part.now, part.radius))) {
            g.broken = false; g.fade = 0;
            moveBox(g.box, away);
            g.pane.visible = true; g.rest.visible = false; g.shards.visible = false; g.pieces = [];
          }
          continue;
        }
        if (g.fade < 1) { g.fade = Math.min(1, g.fade + dt / 0.5); g.pane.material.opacity = g.clear * g.fade; }
        if (!state || Math.abs(state.vel.z) < BREAK_SPEED) continue;
        // How far each part still is from the glass, for the parts that are flying towards it.
        const side = -Math.sign(state.vel.z), gap = (part, at) => side * (at.z - g.z) - part.radius - 0.03;
        const coming = parts.filter((part) => gap(part, part.now) > -part.radius && inside(g, part.next, 0));
        const first = coming.reduce((best, part) => (!best || gap(part, part.next) < gap(best, best.next) ? part : best), null);
        if (!first || gap(first, first.next) > 0.01) continue;
        const head = coming.find((part) => part.name === "head"), headFirst = head && gap(head, head.next) < gap(first, first.next) + 0.1;
        const speed = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
        smash(g, first.next, state.vel);
        state.vel.x *= KEEP_SPEED; state.vel.z *= KEEP_SPEED;
        result = { strong: Boolean(headFirst && speed >= STRONG_SPEED) };
      }
      return result;
    }
  };
}

export function createGlassSounds() {
  const [normal, strong] = ["smash_glass.wav", "strong_smash_glass.wav"].map((name) => { const a = new Audio(assets[name]); a.preload = "auto"; return a; });
  return (hit) => {
    const sound = hit.strong ? strong : normal;
    sound.volume = volume("glass");
    if (!sound.volume) return;
    sound.currentTime = 0;
    sound.play().catch(() => {});
  };
}
