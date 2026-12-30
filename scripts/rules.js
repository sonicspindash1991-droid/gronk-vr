// Pure game rules: shared by the game and its tests. No rendering or browser imports.
import { closestOnBox } from "./locomotion.js";
export function bootProgress(elapsed, duration = 3.2) {
  const fade = Math.min(1, Math.max(0, (elapsed - duration) / 1.2));
  return { fade, active: fade < 1 };
}
export function advancePlayer(booting, state, input, boxes, dt, spawn, step) {
  if (booting) return;
  step(state, input, boxes, dt, spawn);
}
// When does a hand on a surface count as a new step? Only after it has really been lifted, or put down somewhere else.
// Shaking a hand against a wall or the floor is one step, not twenty.
export const STEP = {
  LIFT: 0.07,    // metres a hand must come away from everything before the next touch counts again
  AWAY: 0.4,     // or it touches down this far from the last step...
  OFF: 0.09,     // ...after being off the surface for this many seconds
  AGAIN: 0.1     // never two steps of one hand faster than this
};
export function createSteps() {
  const hands = [0, 1].map(() => ({ ready: true, off: 1, since: 1, at: null }));
  return {
    // down: the hands already lie on something, so touching it is no step.
    reset(down = false) { for (const h of hands) Object.assign(h, { ready: !down, off: down ? 0 : 1, since: 1, at: null }); },
    // Once a frame for each hand. clear(): how far the hand is from the nearest surface; only asked when it matters. Returns true for a new step.
    step(i, touching, pos, dt, clear, size = 1) {
      const h = hands[i];
      h.since += dt;
      if (!touching) {
        h.off += dt;
        if (!h.ready && clear() > STEP.LIFT * size) h.ready = true;
        return false;
      }
      const moved = h.at && Math.hypot(pos.x - h.at.x, pos.y - h.at.y, pos.z - h.at.z) > STEP.AWAY * size && h.off > STEP.OFF;
      const counts = (h.ready || moved) && h.since > STEP.AGAIN;
      h.off = 0;
      if (counts) { h.ready = false; h.since = 0; h.at = { x: pos.x, y: pos.y, z: pos.z }; }
      return counts;
    }
  };
}
// Vibration and the step sound on every surface. `surface` is "metal", "wood" or
// "concrete", or "quiet" for glass (which only vibrates).
export function contactFeedback(booting, landed, surface = "concrete") {
  landed = !booting && landed;
  return { pulse: landed, sound: landed && surface !== "quiet" ? surface : null };
}
// What is this hand resting on? The nearest box decides, so a crate on a steel rack still sounds like wood.
export function surfaceAt(pos, boxes) {
  let nearest = Infinity, kind;
  for (const b of boxes) {
    const { centre: c, half: h, turn } = b, dy = pos.y - c.y;
    let dx = pos.x - c.x, dz = pos.z - c.z;
    if (turn) [dx, dz] = [dx * turn.c - dz * turn.s, dx * turn.s + dz * turn.c];
    const ly = b.cos === undefined ? dy : dy * b.cos + dz * b.sin, lz = b.cos === undefined ? dz : -dy * b.sin + dz * b.cos;
    const spot = b.drum && closestOnBox(pos, b), away = spot ? Math.hypot(pos.x - spot.x, pos.y - spot.y, pos.z - spot.z) : Math.hypot(Math.max(0, Math.abs(dx) - h.x), Math.max(0, Math.abs(ly) - h.y), Math.max(0, Math.abs(lz) - h.z));
    if (away < nearest) { nearest = away; kind = b.kind; }
  }
  return kind ?? "concrete";
}
// Finger curl targets [thumb, index, other] from a controller's buttons.
// The thumb only curls while a face button (A/B or X/Y) is pressed down;
// resting the thumb on a button does nothing.
export function fingerTargets(buttons) {
  const thumb = [4, 5].some((b) => buttons[b]?.pressed === true) ? 1 : 0;
  return [thumb, buttons[0]?.value ?? 0, buttons[1]?.value ?? 0];
}
// Mouth opening (0 closed to 1 wide) from microphone loudness.
export var MOUTH = { QUIET: 0.015, LOUD: 0.08, OPEN_SPEED: 30, CLOSE_SPEED: 12 };
export function mouthOpen(current, loudness, dt) {
  const target = Math.min(1, Math.max(0, (loudness - MOUTH.QUIET) / (MOUTH.LOUD - MOUTH.QUIET)));
  const speed = target > current ? MOUTH.OPEN_SPEED : MOUTH.CLOSE_SPEED;
  return current + (target - current) * Math.min(1, dt * speed);
}
