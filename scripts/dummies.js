// Gronk dummies for test.html: cyan gronks that just stand there, so Rictus has somebody to hunt. Not used by the game.
import * as THREE from "three";
import { MAP_BOXES } from "./map.js";
import { Monkey } from "./monkey.js";
import { KILL } from "./rictus_brain.js";
import { NECK, twistAt } from "./vigil.js";
import { IMPALE } from "./splinter.js";

const COLOR = "#22d3ee";
const EYES = 0.56;     // eye height above the floor
const MOST = 7;        // one more, and the oldest one makes room
const FAR = 80;

export function createDummies(scene, template, camera, rictus, vigil = null, splinter = null) {
  const list = [], solid = MAP_BOXES.filter((b) => b.kind !== "quiet"); // everything but glass
  const { hit } = rictus.nav, ray = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), offset = new THREE.Vector3(), turn = new THREE.Quaternion();
  let holding = null, mouse = { x: 0, y: 0 }, clock = 0, count = 0;

  // Height of the floor under a dummy's eyes, or null when there is none. Its whole body counts, so it can stand on an edge.
  function ground(x, y, z) {
    let best = null;
    for (const [a, b] of [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]]) {
      const h = hit({ x: x + a, y, z: z + b }, { x: x + a, y: y - FAR, z: z + b }, solid);
      if (h) best = Math.max(best ?? -Infinity, y - h.t * FAR);
    }
    return best;
  }
  const direction = () => ray.set(mouse.x, mouse.y, 0.5).unproject(camera).sub(camera.position).normalize();
  // The nearest dummy under the mouse that is not behind a wall.
  function under() {
    const c = camera.position, d = direction(), wall = hit(c, { x: c.x + d.x * FAR, y: c.y + d.y * FAR, z: c.z + d.z * FAR }, solid);
    let best = null, near = wall ? wall.t * FAR + 0.3 : FAR;
    for (const dummy of list) {
      if (dummy.caught) continue;
      for (const [low, radius] of [[0, 0.22], [0.2, 0.24], [0.42, 0.24]]) { // three balls: head, chest, bottom
        offset.set(dummy.x, dummy.y - low, dummy.z).sub(c);
        const along = offset.dot(d);
        if (along > 0 && along < near && offset.lengthSq() - along * along < radius * radius) { near = along; best = dummy; }
      }
    }
    return best;
  }
  function remove(dummy) {
    list.splice(list.indexOf(dummy), 1);
    if (holding === dummy) holding = null;
    scene.remove(dummy.monkey.group);
    for (const mesh of dummy.monkey.meshes) for (const m of [mesh.material].flat()) m.dispose();
  }
  // Held by the mouse: stands on whatever the mouse points at.
  function carry(dummy) {
    const c = camera.position, d = direction(), end = { x: c.x + d.x * FAR, y: c.y + d.y * FAR, z: c.z + d.z * FAR }, h = hit(c, end, solid);
    if (!h) return;
    const reach = h.t * FAR - (h.up ? 0 : 0.3); // against a wall: a little in front of it
    dummy.x = c.x + d.x * reach; dummy.z = c.z + d.z * reach;
    dummy.y = c.y + d.y * reach + (h.up ? EYES : 0);
    dummy.fall = 0;
  }
  const hand = () => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), curls: [0.1, 0.15, 0.2] });
  function draw(dummy) {
    const { pose, monkey } = dummy, scared = dummy.caught ? 1 : 0, t = clock * (scared ? 24 : 1.6) + dummy.beat;
    pose.headPos.set(dummy.x, dummy.y, dummy.z);
    pose.headQuat.setFromAxisAngle(up, dummy.yaw);
    pose.hands.forEach((h, i) => {
      const s = i ? 1 : -1;
      if (scared) offset.set(s * (0.36 + 0.06 * Math.sin(t + i)), -0.16 + 0.16 * Math.sin(t * 0.9 + i * 2), -0.2);
      else offset.set(s * 0.33, -EYES + 0.065, -0.17);
      h.pos.copy(offset).applyQuaternion(pose.headQuat).add(pose.headPos);
      h.quat.copy(pose.headQuat).multiply(scared ? turn.setFromAxisAngle(offset.set(1, 0, 0), 0.9) : turn.setFromAxisAngle(offset.set(0, 0, 1), s * 1.45)); // palms on the floor
    });
    monkey.setMouth(scared ? 0.7 + 0.3 * Math.sin(t) : 0);
    if (dummy.twist) { // its neck is broken
      const neck = new THREE.Vector3(0, 0, 0.117), crooked = turn.setFromAxisAngle(up, dummy.twist).clone();
      pose.bodyQuat = pose.headQuat.clone(); pose.headPos.add(neck.clone().sub(neck.clone().applyQuaternion(crooked)).applyQuaternion(pose.headQuat)); pose.headQuat.multiply(crooked);
      pose.hands.forEach((h, i) => { h.pos.set((i ? 1 : -1) * 0.24, -0.55, 0.1).applyQuaternion(pose.bodyQuat).add(pose.headPos); });
      monkey.setMouth(0.4);
    } else pose.bodyQuat = null;
    monkey.setPose(pose);
  }

  return {
    list, // [{ id, x, y, z }]: the shape rictus.update() wants
    // Put one down at the camera; it drops to the floor below. Returns false when there is no floor.
    spawn(at, yaw) {
      if (ground(at.x, at.y, at.z) === null) return false;
      if (list.length >= MOST) remove(list.find((d) => !d.caught) ?? list[0]);
      const dummy = { id: `dummy${++count}`, x: at.x, y: at.y, z: at.z, yaw, fall: 0, caught: false, beat: count * 1.7, monkey: new Monkey(template, COLOR), pose: { headPos: new THREE.Vector3(), headQuat: new THREE.Quaternion(), hands: [hand(), hand()] } };
      scene.add(dummy.monkey.group);
      list.push(dummy);
      return true;
    },
    // The mouse, from -1 to 1 across the picture.
    point(at) { mouse = at; return Boolean(holding ?? under()); },
    grab(at) { mouse = at; holding = under(); return Boolean(holding); },
    drop() { holding = null; },
    update(dt) {
      clock += dt;
      for (const dummy of [...list]) {
        const foe = [rictus, vigil, splinter].find((m) => m?.victim?.id === dummy.id), victim = foe?.victim;
        dummy.caught = Boolean(victim) && !(foe === vigil && victim.time > NECK.DROP);
        if (victim && foe === vigil) {
          dummy.twist = twistAt(victim.time); dummy.fall = 0; dummy.dead = victim.time >= NECK.DROP ? 1.5 : 0;
          dummy.yaw = vigil.self.yaw + Math.PI;
          if (dummy.caught) { if (holding === dummy) holding = null; const at = vigil.held(victim.time); dummy.x = at.x; dummy.y = at.y; dummy.z = at.z; draw(dummy); continue; }
        } else if (dummy.dead && (dummy.dead -= dt) <= 0) { remove(dummy); continue; }
        if (dummy.caught) {
          if (holding === dummy) holding = null;
          if (foe === rictus ? victim.eaten : victim.time > IMPALE.RIP) { remove(dummy); continue; }
          if (victim.time > KILL.GRAB * 0.5) dummy.yaw = foe.self.yaw; // face to face
          const at = foe.held(victim.time);
          dummy.x = at.x; dummy.y = at.y; dummy.z = at.z;
        } else if (holding === dummy) carry(dummy);
        else {
          const floor = ground(dummy.x, dummy.y, dummy.z);
          if (floor === null) { remove(dummy); continue; }
          dummy.fall += 9.8 * dt;
          dummy.y -= dummy.fall * dt;
          if (dummy.y <= floor + EYES) { dummy.y = floor + EYES; dummy.fall = 0; }
        }
        draw(dummy);
      }
    }
  };
}
