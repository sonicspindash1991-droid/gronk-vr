// Pure game rules: shared by the game and its tests. No rendering or browser imports.
export function bootProgress(elapsed, duration = 3.2) {
  const fade = Math.min(1, Math.max(0, (elapsed - duration) / 1.2));
  return { fade, active: fade < 1 };
}
export function advancePlayer(booting, state, input, boxes, dt, spawn, step) {
  if (booting) return;
  step(state, input, boxes, dt, spawn);
}
// Vibration and the step sound on every surface. `surface` is "metal" for
// metal blocks, "concrete" for everything else, or "quiet" for blocks marked
// quiet: true in map.js (which only vibrate).
export function contactFeedback(booting, touching, wasTouching, surface = "concrete") {
  const landed = !booting && touching && !wasTouching;
  const sound = landed && surface === "metal" ? "metal" : landed && surface !== "quiet" ? "concrete" : null;
  return { pulse: landed, sound };
}
function touchesBoxes(pos, boxes, reach = 0.09) {
  return boxes.some((b) => pos.x > b.min.x - reach && pos.x < b.max.x + reach
    && pos.y > b.min.y - reach && pos.y < b.max.y + reach
    && pos.z > b.min.z - reach && pos.z < b.max.z + reach);
}
// Is this hand resting on one of the quiet blocks?
export function touchesQuiet(pos, quietBoxes, reach = 0.09) {
  return touchesBoxes(pos, quietBoxes, reach);
}
// Is this hand resting on a metal block (for the metal step sounds)?
export function touchesMetal(pos, metalBoxes, reach = 0.09) {
  return touchesBoxes(pos, metalBoxes, reach);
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
