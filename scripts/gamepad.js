// A controller on a PC: PlayStation, Xbox and anything that works like them. What the buttons do is in desktop.js; this only reads them.
// Buttons have the names of the PlayStation ones: cross is A on Xbox, circle B, square X, triangle Y.
const DEAD = 0.13;       // sticks never rest exactly in the middle: this much does not count
const DOWN = 0.4;        // how far a trigger must be pulled to count as pressed
const NAMES = ["cross", "circle", "square", "triangle", "l1", "r1", "l2", "r2", "share", "options", "l3", "r3", "up", "down", "left", "right"];
// What to call them on screen.
const LABELS = {
  sony: { cross: "✕", circle: "○", square: "□", triangle: "△", l1: "L1", r1: "R1", l2: "L2", r2: "R2", options: "Options" },
  xbox: { cross: "A", circle: "B", square: "X", triangle: "Y", l1: "LB", r1: "RB", l2: "LT", r2: "RT", options: "Menu" }
};
const SONY = /054c|playstation|dualsense|dualshock|wireless controller/i;

// A stick without its dead middle: { x, y }, together never longer than 1. y: + = towards you.
function stick(x = 0, y = 0) {
  const far = Math.hypot(x, y);
  if (!(far > DEAD)) return { x: 0, y: 0 };
  const k = Math.min(1, (far - DEAD) / (0.97 - DEAD)) / far;
  return { x: x * k, y: y * k };
}
// Some browsers hand over a PlayStation controller in its own order instead of the usual one.
function sorted(pad) {
  const value = (i) => pad.buttons[i]?.value ?? 0;
  if (pad.mapping === "standard" || !SONY.test(pad.id) || pad.axes.length < 6) return { left: [pad.axes[0], pad.axes[1]], right: [pad.axes[2], pad.axes[3]], values: NAMES.map((_, i) => value(i)) };
  const hat = pad.axes[9] ?? 9, turn = Math.round((hat + 1) * 3.5), cross = (list) => (hat <= 1.05 && list.includes(turn) ? 1 : 0); // the direction buttons are one axis: 0 = up, then clockwise
  return { left: [pad.axes[0], pad.axes[1]], right: [pad.axes[2], pad.axes[5]], values: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(value).concat([cross([7, 0, 1]), cross([3, 4, 5]), cross([5, 6, 7]), cross([1, 2, 3])]) };
}

export function createGamepad() {
  let before = new Set(), seen = null;
  return {
    labels: LABELS.sony,
    // Once a frame. Returns null without a controller, else { move, look: sticks, down: Set of buttons that are held, pressed: those that just went down, used: is anything touched at all? }.
    read() {
      let pad = null;
      if (document.hasFocus()) for (const p of navigator.getGamepads?.() ?? []) if (p?.connected && p.axes.length >= 4 && p.buttons.length >= 10 && (!pad || p.timestamp > pad.timestamp)) pad = p; // the one that was touched last
      if (!pad) { before = new Set(); seen = null; return null; }
      this.labels = SONY.test(pad.id) ? LABELS.sony : LABELS.xbox;
      const { left, right, values } = sorted(pad), move = stick(...left), look = stick(...right), down = new Set(NAMES.filter((_, i) => values[i] > DOWN));
      if (seen !== pad.id) { seen = pad.id; before = new Set(down); } // just plugged in: whatever is held already does not count
      const pressed = new Set([...down].filter((name) => !before.has(name)));
      before = down;
      return { move, look, down, pressed, used: Boolean(move.x || move.y || look.x || look.y || down.size) };
    }
  };
}
