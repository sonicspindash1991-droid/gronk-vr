// Sliding gates: touch a green button to open the gate, touch it again to close it.
import { GATES, placeGate } from "./map.js";
import { volume } from "./settings.js";
import assets from "./assets.js";

const TRAVEL_TIME = 1.1;   // seconds to slide all the way (dooropen.wav slams at this moment: see TRAVEL in tools/make_sounds.py)
const REACH = 0.13;        // how close a hand must be to press a button

export function createGates() {
  const gates = GATES.map((gate) => ({ gate, open: 0, target: 0, pressed: false, mesh: null }));
  const underGate = ({ gate }, body) => {
    const { centre, half } = gate.box;
    return Math.abs(body.x - centre.x) < half.x + 0.45 && Math.abs(body.z - centre.z) < half.z + 0.45 && body.y > gate.y - 0.5 && body.y < gate.y + gate.height + 0.3;
  };
  return {
    gates,
    // hands: positions of the hands (null when not tracked). body: the head.
    // Returns { pressed: a button was just pushed, moving: null, or how far along (0-1) a gate that just set off already was }.
    update(dt, hands, body) {
      let pressed = false, moving = null;
      for (const g of gates) {
        const touching = g.gate.buttons.some((b) => hands.some((h) => h
          && Math.abs(h.x - b.x) < 0.1 + REACH && Math.abs(h.y - b.y) < 0.13 + REACH && Math.abs(h.z - b.z) < 0.1 + REACH));
        const before = g.target;
        if (touching && !g.pressed) { g.target = g.target ? 0 : 1; pressed = true; }
        g.pressed = touching;
        if (g.open === g.target) continue;
        if (g.target === 0 && body && underGate(g, body)) g.target = 1; // never close on somebody
        if (g.target !== before && g.open !== g.target) moving = 1 - Math.abs(g.target - g.open);
        const step = dt / TRAVEL_TIME;
        g.open = g.target > g.open ? Math.min(1, g.open + step) : Math.max(0, g.open - step);
        const eased = g.open * g.open * (3 - 2 * g.open);
        placeGate(g.gate, eased);
        if (g.mesh) g.mesh.position.y = eased * g.gate.height;
      }
      return { pressed, moving };
    }
  };
}

// Plays the button and door sounds. Give it what update() returned.
export function createGateSounds() {
  const [button, door] = ["doorbutton.wav", "dooropen.wav"].map((name) => { const a = new Audio(assets[name]); a.preload = "auto"; return a; });
  const play = (sound, from) => {
    sound.volume = volume("doors");
    if (!sound.volume) return;
    sound.currentTime = from;
    sound.play().catch(() => {});
  };
  return ({ pressed, moving }) => {
    if (pressed) play(button, 0);
    if (moving !== null) play(door, moving * TRAVEL_TIME); // turned round halfway: skip ahead, so the slam still lands when it stops
  };
}
