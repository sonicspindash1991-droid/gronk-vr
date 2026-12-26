// Sliding gates: touch a green button to open the gate, touch it again to close it.
import { GATES, placeGate } from "./map.js";

const TRAVEL_TIME = 1.1;   // seconds to slide all the way
const REACH = 0.13;        // how close a hand must be to press a button

export function createGates() {
  const gates = GATES.map((gate) => ({ gate, open: 0, target: 0, pressed: false, mesh: null }));
  const underGate = ({ gate }, body) => {
    const { centre, half } = gate.box;
    return Math.abs(body.x - centre.x) < half.x + 0.45 && Math.abs(body.z - centre.z) < half.z + 0.45 && body.y > gate.y - 0.5 && body.y < gate.y + gate.height + 0.3;
  };
  return {
    gates,
    // hands: positions of the hands (null when not tracked). body: the head. Returns true when a button was just pressed.
    update(dt, hands, body) {
      let clicked = false;
      for (const g of gates) {
        const touching = g.gate.buttons.some((b) => hands.some((h) => h
          && Math.abs(h.x - b.x) < 0.1 + REACH && Math.abs(h.y - b.y) < 0.13 + REACH && Math.abs(h.z - b.z) < 0.1 + REACH));
        if (touching && !g.pressed) { g.target = g.target ? 0 : 1; clicked = true; }
        g.pressed = touching;
        if (g.open === g.target) continue;
        if (g.target === 0 && body && underGate(g, body)) g.target = 1; // never close on somebody
        const step = dt / TRAVEL_TIME;
        g.open = g.target > g.open ? Math.min(1, g.open + step) : Math.max(0, g.open - step);
        const eased = g.open * g.open * (3 - 2 * g.open);
        placeGate(g.gate, eased);
        if (g.mesh) g.mesh.position.y = eased * g.gate.height;
      }
      return clicked;
    }
  };
}
