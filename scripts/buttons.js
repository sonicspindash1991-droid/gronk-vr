// The red buttons on podiums and stands. Touch one with a hand in VR, or use E on a PC. What each one does is decided in game.js.
import * as THREE from "three";
import { BUTTONS } from "./map.js";
import { labelTexture } from "./signs.js";

const REST = 0.9;      // seconds before any button can be pressed again
const TRAVEL = 0.014;  // how far one moves in, in metres

// The same red button for every panel, with its own words.
function buttonMesh({ words }) {
  const w = 0.236, h = 0.118, r = 0.022, x = w / 2, y = h / 2, shape = new THREE.Shape();
  shape.moveTo(r - x, -y); shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, r - y); shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(r - x, y); shape.quadraticCurveTo(-x, y, -x, y - r); shape.lineTo(-x, r - y); shape.quadraticCurveTo(-x, -y, r - x, -y);
  const body = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelOffset: -0.006, bevelSegments: 2, curveSegments: 5 });
  const button = new THREE.Mesh(body, [new THREE.MeshBasicMaterial({ color: "#e0231b", fog: false }), new THREE.MeshBasicMaterial({ color: "#8a120e", fog: false })]);
  const map = labelTexture(words), high = Math.min(0.09, (0.2 * map.image.height) / map.image.width);
  const label = new THREE.Mesh(new THREE.PlaneGeometry((high * map.image.width) / map.image.height, high), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, fog: false }));
  label.position.z = 0.0295;
  button.add(label);
  button.name = `button-${words}`;
  return button;
}
export function buildButtons(scene) {
  return BUTTONS.map((b) => {
    const mesh = buttonMesh(b);
    mesh.position.set(b.x, b.y, b.z);
    mesh.rotation.y = b.yaw;
    scene.add(mesh);
    return mesh;
  });
}

export function createButtons(meshes) {
  const depth = BUTTONS.map(() => 0), held = BUTTONS.map(() => false);
  let rest = 0;
  return {
    list: BUTTONS,
    // points: hands and fingertips in the world (null = not tracked). Returns the id of a button that was just pressed, or null.
    update(dt, points) {
      let pressed = null;
      rest = Math.max(0, rest - dt);
      BUTTONS.forEach((b, i) => {
        const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
        const touching = points.some((p) => {
          if (!p) return false;
          const dx = p.x - b.x, dz = p.z - b.z, side = dx * c - dz * s, out = dx * s + dz * c;
          return Math.abs(side) < 0.17 && Math.abs(p.y - b.y) < 0.13 && out > -0.12 && out < 0.11;
        });
        if (touching && !held[i] && !rest) { pressed = b.id; rest = REST; depth[i] = 1; }
        held[i] = touching;
        depth[i] = touching ? Math.min(1, depth[i] + dt * 20) : Math.max(0, depth[i] - dt * 6);
        const k = depth[i] * TRAVEL;
        meshes[i].position.set(b.x - s * k, b.y, b.z - c * k);
      });
      return pressed;
    }
  };
}
