// Sliding gates: touch a green button to open the gate, touch it again to close it. A gate that comes down stops for nobody: game.js looks at `falling` and works out who it lands on.
import { GATES, placeGate } from "./map.js";
import { volume } from "./settings.js";
import { playSound } from "./sound.js";

const TRAVEL_TIME = 1.1;   // seconds to slide all the way (dooropen.wav slams at this moment: see TRAVEL in tools/make_sounds.py)
const REACH = 0.13;        // how close a hand must be to press a button

// The parts, not the group: world.js decides about that one.
const show = (g, on) => { for (const part of g.mesh?.children ?? []) part.visible = on; };

export function createGates() {
  const gates = GATES.map((gate) => ({ gate, open: 0, target: 0, pressed: false, mesh: null, broken: 0 })); // broken: seconds until it is back, 0 = whole. Until then it counts as open
  const falling = [], back = [];
  return {
    gates,
    falling, // gates that moved down in the last update: { box, was: how high the bottom edge was before }
    back, // gates that came back in the last update: they appear at the top and slide down, shut
    // Splinter breaks one (door_break.js draws the pieces).
    smash(i, seconds) {
      const g = gates[i];
      Object.assign(g, { broken: seconds, open: 1, target: 1 });
      placeGate(g.gate, -40); // far below the map: nobody bumps into it
      show(g, false);
    },
    // hands: positions of the hands (null when not tracked).
    // Returns { pressed: a button was just pushed, moving: null, or how far along (0-1) a gate that just set off already was }.
    update(dt, hands) {
      let pressed = false, moving = null;
      falling.length = back.length = 0;
      for (const g of gates) {
        const touching = g.gate.buttons.some((b) => hands.some((h) => h
          && Math.abs(h.x - b.x) < 0.1 + REACH && Math.abs(h.y - b.y) < 0.13 + REACH && Math.abs(h.z - b.z) < 0.1 + REACH));
        if (g.broken > 0) {
          g.pressed = touching;
          if ((g.broken -= dt) > 0) continue;
          Object.assign(g, { broken: 0, target: 0 });
          placeGate(g.gate, 1); show(g, true); back.push(g);
        }
        const before = g.target;
        if (touching && !g.pressed) { g.target = g.target ? 0 : 1; pressed = true; }
        g.pressed = touching;
        if (g.open === g.target) continue;
        if (g.target !== before && g.open !== g.target) moving = 1 - Math.abs(g.target - g.open);
        const step = dt / TRAVEL_TIME;
        g.open = g.target > g.open ? Math.min(1, g.open + step) : Math.max(0, g.open - step);
        const eased = g.open * g.open * (3 - 2 * g.open);
        const was = g.gate.box.min.y;
        placeGate(g.gate, eased);
        if (g.gate.box.min.y < was) falling.push({ box: g.gate.box, was });
        if (g.mesh) g.mesh.position.y = eased * g.gate.height;
      }
      return { pressed, moving };
    }
  };
}

// Plays the button and door sounds. Give it what update() returned.
export function createGateSounds() {
  let door = null; // one door sound at a time
  return ({ pressed, moving }) => {
    if (pressed) playSound("doorbutton.wav", { volume: volume("doors") });
    if (moving !== null) { door?.stop(); door = playSound("dooropen.wav", { volume: volume("doors"), from: moving * TRAVEL_TIME }); } // turned round halfway: skip ahead, so the slam still lands when it stops
  };
}
