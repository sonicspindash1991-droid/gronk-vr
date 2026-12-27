// Blood: a splash that lands around the spot and runs together into a puddle. Not tied to Rictus, so anything deadly can use it.
import * as THREE from "three";
import { MAP_BOXES } from "./map.js";
import { TUNING } from "./locomotion.js";

const STAYS = 20;        // seconds the puddle stays
const FADE = 1.5;        // seconds it takes to vanish after that
const SIZE = 0.55;       // radius of the puddle, in metres
const SPREAD = 1.6;      // seconds until it is full size
const DROPS = 70;        // flying drops; each one leaves a small spot where it lands
const MOST = 8;          // puddles at once; one more, and the oldest goes
const CORNERS = 48;

// nav: see nav.js. It knows how high the floor is, so puddles lie flat on ramps too.
export function createBlood(scene, nav) {
  const drop = new THREE.SphereGeometry(1, 8, 6), list = [];
  const wet = () => new THREE.MeshPhongMaterial({ color: "#6e0508", specular: "#8a6a6a", shininess: 90, transparent: true });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

  function remove(splash) {
    list.splice(list.indexOf(splash), 1);
    scene.remove(splash.group);
    splash.pool.geometry.dispose(); splash.pool.material.dispose(); splash.drops.material.dispose(); splash.drops.dispose();
  }
  // How far something can go from the middle towards (dx, dz) before a wall or a drop stops it: 0-1.
  function room(x, y, z, dx, dz, boxes) {
    const wall = nav.hit({ x, y: y + 0.12, z }, { x: x + dx, y: y + 0.12, z: z + dz }, boxes);
    let k = wall ? Math.max(0, wall.t - 0.03) : 1;
    while (k > 0.05 && nav.floor(x + dx * k, y, z + dz * k, 0.35) === null) k -= 0.1;
    return Math.max(0, k);
  }
  // A flat, uneven blob: thick in the middle, with a rounded wet edge that catches the light.
  function puddle(x, y, z, boxes) {
    const waves = [2, 3, 5, 7].map((n) => [n, Math.random() * 6.28, (0.22 / Math.sqrt(n)) * (0.5 + Math.random())]);
    const rings = [0, 0.45, 0.8, 0.94, 1], position = [], normal = [], index = [];
    for (let i = 0; i < CORNERS; i++) {
      const a = (i / CORNERS) * Math.PI * 2, r = SIZE * (1 + waves.reduce((sum, [n, shift, size]) => sum + Math.sin(a * n + shift) * size, 0));
      const dx = Math.cos(a) * r, dz = Math.sin(a) * r, k = room(x, y, z, dx, dz, boxes);
      rings.forEach((ring, j) => {
        const px = dx * k * ring, pz = dz * k * ring, h = nav.floor(x + px, y, z + pz, 0.35) ?? y, lean = j === 4 ? 1.1 : j === 3 ? 0.45 : 0;
        position.push(px, h - y + 0.012 - (j === 4 ? 0.006 : 0), pz);
        v.set(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
        normal.push(v.x, v.y, v.z);
        const here = i * rings.length + j, next = ((i + 1) % CORNERS) * rings.length + j;
        if (j) index.push(here - 1, next, here, here - 1, next - 1, next);
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    g.setIndex(index);
    return g;
  }

  return {
    list,
    // at: { x, y, z }, where the blood comes out. ground: height of the floor below it.
    splash(at, ground = nav.floor(at.x, at.y - 0.5, at.z, 3)) {
      if (ground === null) return;
      if (list.length >= MOST) remove(list[0]);
      const boxes = MAP_BOXES.filter((b) => at.x > b.min.x - 3 && at.x < b.max.x + 3 && at.z > b.min.z - 3 && at.z < b.max.z + 3 && at.y > b.min.y - 2 && at.y < b.max.y + 2);
      const group = new THREE.Group(), pool = new THREE.Mesh(puddle(at.x, ground, at.z, boxes), wet());
      Object.assign(pool.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
      pool.position.set(at.x, ground, at.z);
      pool.scale.set(0.001, 1, 0.001);
      const drops = new THREE.InstancedMesh(drop, wet(), DROPS);
      drops.frustumCulled = false; // its pieces are somewhere else than the mesh itself
      group.name = "blood";
      group.add(pool, drops);
      scene.add(group);
      const pieces = Array.from({ length: DROPS }, () => {
        const a = Math.random() * 6.28, speed = 0.3 + Math.random() ** 1.6 * 2.4, vy = 0.2 + Math.random() * 2.2, size = 0.007 + Math.random() ** 3 * 0.02;
        const time = (y) => (vy + Math.sqrt(vy * vy + 2 * TUNING.GRAVITY * Math.max(0.02, at.y - y))) / TUNING.GRAVITY; // seconds until it is down at height y
        const far = speed * time(ground), k = room(at.x, ground, at.z, Math.cos(a) * far, Math.sin(a) * far, boxes);
        const vel = new THREE.Vector3(Math.cos(a) * speed * k, vy, Math.sin(a) * speed * k);
        const floor = nav.floor(at.x + Math.cos(a) * far * k, ground, at.z + Math.sin(a) * far * k, 0.35) ?? ground;
        return { vel, size, floor, land: time(floor), turn: a };
      });
      list.push({ at: { ...at, x: at.x, y: at.y, z: at.z }, group, pool, drops, pieces, age: 0, resting: false });
    },
    update(dt) {
      for (const splash of [...list]) {
        splash.age += dt;
        const { age, at, pool, drops, pieces } = splash, left = STAYS + FADE - age;
        if (left <= 0) { remove(splash); continue; }
        const grown = ease((age - 0.2) / SPREAD); // the first drops need a moment to come down
        pool.visible = grown > 0;
        pool.scale.set(Math.max(0.001, grown), 1, Math.max(0.001, grown));
        pool.material.opacity = drops.material.opacity = 0.96 * Math.min(1, left / FADE);
        if (splash.resting) continue;
        splash.resting = true;
        pieces.forEach(({ vel, size, floor, land, turn }, i) => {
          const t = Math.min(age, land);
          p.set(at.x + vel.x * t, at.y + vel.y * t - (TUNING.GRAVITY * t * t) / 2, at.z + vel.z * t);
          if (age < land) { // stretched along its flight
            splash.resting = false;
            v.set(vel.x, vel.y - TUNING.GRAVITY * t, vel.z);
            const long = 1 + v.length() * 0.45;
            q.setFromUnitVectors(up, v.normalize());
            s.set(size, size * long, size);
          } else { // a small flat spot
            const flat = Math.min(1, (age - land) / 0.08);
            if (flat < 1) splash.resting = false;
            p.y = floor + 0.004;
            q.setFromAxisAngle(up, -turn);
            s.set(size * (1 + 1.6 * flat), Math.max(0.003, size * (1 - flat)), size * (1 + flat));
          }
          drops.setMatrixAt(i, m.compose(p, q, s));
        });
        drops.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
