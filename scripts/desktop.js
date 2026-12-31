// Playing on a PC: mouse, keyboard, controller (gamepad.js), the eyes, and what the gronk's hands do meanwhile. How it moves is in walk.js.
// game.js asks for one thing after another each frame: pad(), look(), move(), hands(), view().
import * as THREE from "three";
import { TUNING, depenetrate } from "./locomotion.js";
import { settings } from "./settings.js";
import { liftTurn } from "./hold.js";
import { createGamepad } from "./gamepad.js";
import { WALK, createWalk, stepWalk } from "./walk.js";

const MOUSE = 0.00044;           // radians per pixel for each step of MOUSE SPEED
const STICK = 0.62;              // radians per second for each step of STICK SPEED, with the stick all the way over
const REACH = 1.25;              // how far away you can use a door button
const WAVE = 2.1;                // seconds
const NOD = 0.55;                // the body hangs from the head, so the gronk nods less than you look up or down
const AT_COMPUTER = { NEAR: 1.75, FOV: 44, TIME: 0.4, BACK: 0.76, UP: 0.13 }; // BACK, UP: where the view sits in front of the screen
const RUN = { STRIDE: 2.1, DOWN: 0.42, FRONT: 0.62, LIFT: 0.26 }; // metres per full cycle, share of it a hand is on the floor, how far ahead it lands, how high it swings
const LOOK_UP = [0.3, 0.62];     // looking up this far (radians) starts to turn a wall bounce upward; from the second number it goes straight up
const JAB = { OUT: 0.1, STAY: 0.05, BACK: 0.22, FAR: 1.05 }; // a punch: seconds out, held there and back, and how far in front of the eyes the fist goes
const PALM = 0.065;              // height of a resting hand above the floor

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => t * t * (3 - 2 * t);
// What a held gronk or corpse can still lose, in words. keys: some of "RTG", see pulling().
const PULLS = { R: "head", T: "tear in half", G: "arm" };
const PULL_PAD = { R: "l1", T: "l2", G: "circle" }; // the same on a controller
const pullKeys = (keys, labels) => (keys ? `, or hold ${Array.from(keys).map((k) => `${labels?.[PULL_PAD[k]] ?? k} (${PULLS[k]})`).join(", ")}` : "");
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), RIGHT = V(1, 0, 0), BACK = V(0, 0, 1);
const turned = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
// How a hand is held, before turning with the body. [left, right]
const FLAT = [-1, 1].map((s) => turned(BACK, s * 1.45));                                      // palm on the floor
const POINT = [-1, 1].map((s) => turned(BACK, s * 0.5));                                      // pushing a button
const HELLO = [-1, 1].map((s) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, s), V(-s, 0, 0), V(0, -1, 0)))); // palm forward, fingers up

// canStrike(aim): would a punch hit somebody? buttons: see buttons.js. offer(aim): what a click would do to somebody in front of you, "grab", "throw RTG" or null (pvp.js), or "pick", "toss" for a barrel (objects.js), or "lift", "heave RTG" for a corpse (corpse_hands.js).
export function createDesktop({ canvas, computer, gates, buttons, offer, canStrike, onMenu }) {
  const $ = (id) => document.getElementById(id);
  const hud = $("hud"), prompt = $("prompt"), typing = $("typing"), pause = $("pause"), controls = $("controls");
  let mode = "off";              // off, play or computer
  let paused = false;            // the mouse is not held by the page, so the keys do nothing
  let playing = false;           // false during the start-up logo
  let pitch = 0, moveX = 0, moveY = 0, space = false, use = false, click = false, wave = 0;
  let swing = false, jab = null, last = 0; // swing: a punch was asked for. jab: { hand, time, hit }, the one going on now
  let main = 1;                  // the hand that does things: the right one, or the left one when Rictus has pulled that off. -1 = none left
  const held = new Set();
  // ---- The controller ----
  // Left stick: move. Right stick: look. Cross: jump. Square: use. Triangle: wave. R2: pick up and throw. R1: punch. L1, L2, circle: the cheese pulls. Options: pause.
  // At the computer: direction buttons and cross work like the arrows and Enter, square = Backspace, L1 R1 triangle = the option keys, circle leaves.
  const gamepad = createGamepad(), KEYBOARD_HINT = controls.innerHTML;
  let sticks = null;             // what it says this frame, or null
  let padded = false;            // was the controller the last thing that was used? Then the page does not need to hold the mouse
  const AT_KEYS = { up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", cross: "ENTER", square: "BACK", l1: "OPTION1", r1: "OPTION2", triangle: "OPTION3" };
  function usePad(on) {
    if (padded === on) return;
    padded = on;
    const l = gamepad.labels;
    controls.innerHTML = on ? `<kbd>Left stick</kbd> move &nbsp; <kbd>Right stick</kbd> look &nbsp; <kbd>${l.cross}</kbd> jump, and again at a wall to bounce &nbsp; <kbd>${l.square}</kbd> use &nbsp; <kbd>${l.triangle}</kbd> wave` : KEYBOARD_HINT;
    document.querySelectorAll("#typing [data-pad]").forEach((k) => { k.dataset.key ??= k.textContent; k.textContent = on ? l[k.dataset.pad] : k.dataset.key; });
    show($("typing-pad"), on);
  }
  function readPad() {
    sticks = mode === "off" ? null : gamepad.read();
    if (!sticks) return;
    const { pressed } = sticks;
    if (sticks.used) usePad(true);
    if (mode === "computer") {
      if (pressed.has("circle") || pressed.has("options")) leaveComputer();
      else for (const name of pressed) if (AT_KEYS[name]) type(AT_KEYS[name]);
      return;
    }
    if (paused) { if (pressed.has("options") || pressed.has("cross")) setPaused(false); sticks = null; return; } // the press that goes on does not also jump
    if (pressed.has("options")) { setPaused(true); if (locked()) document.exitPointerLock(); sticks = null; return; }
    if (!playing) return;
    if (pressed.has("cross")) space = true;
    if (pressed.has("square")) use = true;
    if (pressed.has("r2")) click = true;
    if (pressed.has("r1")) swing = true;
    if (pressed.has("triangle") && !wave) wave = WAVE;
    if (sticks.used && !controls.hidden && !pressed.has("square")) controls.classList.add("gone");
  }
  const walk = createWalk();
  // Looks: how far each kind of hand movement is blended in, 0 to 1.
  let run = 0, air = 0, phase = 0, bounce = 0, wall = null, bob = 0, dip = 0, dipSpeed = 0, near = 0;
  let carry = 0, big = false;    // how far the right hand is up, holding somebody. big: it is a barrel, which goes above the head
  let push = null;               // { spot, time, done }: reaching for a door button
  let strike = null;             // { hand, id, time }: typing on the computer
  const show = (element, on) => { if (element.hidden === on) element.hidden = !on; };

  // ---- Holding the mouse ----
  function setPaused(on) {
    paused = on && mode === "play";
    held.clear(); space = use = click = swing = false;
    show(pause, paused);
  }
  let loose = false;             // this browser never lets a page hold the mouse: drag to look instead
  function refused(error) {
    if (locked()) return;
    if (padded) return;          // a controller plays on without the mouse
    if (["WrongDocumentError", "NotSupportedError", "TypeError"].includes(error?.name)) { loose = true; setPaused(false); }
    else setPaused(true);        // only for now: another click does it
  }
  function lock() {
    if (loose || (padded && !navigator.userActivation?.isActive)) { setPaused(false); return; } // only a click or a key can catch the mouse
    try { canvas.requestPointerLock()?.catch?.(refused); } catch (error) { refused(error); }
  }
  const locked = () => document.pointerLockElement === canvas;
  document.addEventListener("pointerlockchange", () => {
    if (mode === "off") return;
    if (locked()) { if (mode === "computer") document.exitPointerLock(); else setPaused(false); }
    else if (mode === "play" && !paused) setPaused(true); // Escape, or another window
  });
  document.addEventListener("pointerlockerror", () => { if (mode === "play" && !locked() && !loose && !padded) setPaused(true); });
  canvas.addEventListener("mousedown", () => { if (mode === "play" && !paused && !loose && !locked()) { usePad(false); lock(); } }); // from the controller back to the mouse
  pause.addEventListener("click", (event) => { if (!event.target.closest("#leave")) lock(); });
  $("leave").addEventListener("click", () => onMenu());
  addEventListener("mousemove", (event) => {
    if (mode !== "play" || !(locked() || (loose && !paused && event.buttons))) return;
    if (Math.abs(event.movementX) + Math.abs(event.movementY) > 2) usePad(false);
    moveX += clamp(event.movementX, -400, 400); // browsers sometimes report one wild jump
    moveY += clamp(event.movementY, -400, 400);
  });

  addEventListener("mousedown", (event) => { if (mode === "play" && playing && locked()) { if (event.button === 0) click = true; else if (event.button === 2) swing = true; } });
  addEventListener("contextmenu", (event) => { if (mode !== "off") event.preventDefault(); }); // the right button punches

  // ---- Keys ----
  const KEYPAD = { ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT", Enter: "ENTER", Backspace: "BACK", F1: "OPTION1", F2: "OPTION2", F3: "OPTION3" };
  function type(id) {
    strike = { id, time: 0, hand: computer.keySide(id) };
    computer.tap(id);
  }
  function typeKey(event) {
    if (event.key === "Escape") { event.preventDefault(); leaveComputer(); return; }
    const id = KEYPAD[event.key] ?? (/^[a-z0-9]$/i.test(event.key) ? event.key.toUpperCase() : /^Digit\d$/.test(event.code) ? event.code.slice(5) : null); // Digit: keyboards where numbers need Shift
    if (!id) return;
    event.preventDefault();
    if (!event.repeat || id === "BACK" || event.key.startsWith("Arrow")) type(id);
  }
  addEventListener("keydown", (event) => {
    if (mode === "off" || event.ctrlKey || event.metaKey || event.altKey) return;
    usePad(false);
    if (mode === "computer") { typeKey(event); return; }
    if (loose && event.key === "Escape" && !event.repeat) { setPaused(!paused); return; }
    if (paused || !playing) return;
    if (["KeyW", "KeyA", "KeyS", "KeyD", "KeyR", "KeyT", "KeyG"].includes(event.code)) held.add(event.code);
    else if (event.code === "Space") { if (!event.repeat) space = true; }
    else if (event.code === "KeyE") { if (!event.repeat) use = true; }
    else if (event.code === "KeyF") { if (!event.repeat) click = true; } // the same as a click
    else if (event.code === "KeyQ") { if (!event.repeat) swing = true; } // the same as a right click
    else if (event.code === "Digit1" || event.code === "Numpad1") { if (!event.repeat && !wave) wave = WAVE; }
    else return;
    event.preventDefault();
    if (!controls.hidden && event.code !== "KeyE") controls.classList.add("gone");
  });
  addEventListener("keyup", (event) => held.delete(event.code));
  addEventListener("blur", () => held.clear());
  for (const button of typing.querySelectorAll("button")) button.addEventListener("click", () => {
    button.blur(); // so Enter does not press it again
    if (mode === "computer") button.dataset.key ? type(button.dataset.key) : leaveComputer();
  });

  // ---- The computer ----
  function useComputer() {
    mode = "computer";
    held.clear(); wave = 0; strike = null;
    show(typing, true); show(controls, false);
    document.exitPointerLock?.();
  }
  function leaveComputer() {
    if (mode !== "computer") return;
    mode = "play";
    show(typing, false); show(controls, !controls.classList.contains("gone"));
    lock();
  }

  const tmp = V(), spot = V(), other = V(), turn = new THREE.Quaternion(), facing = new THREE.Quaternion(), eye = V(), eyeTurn = new THREE.Quaternion(), look = V();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const forward = (yaw) => look.set(0, 0, -1).applyEuler(euler.set(pitch, yaw, 0));
  // Towards the player from the screen of the computer on this map.
  const outward = (out) => { const { yaw } = computer.desk.screen; return out.set(Math.sin(yaw), 0, Math.cos(yaw)); };
  // What E would do from here: null, "computer", or { spot, words, id } for a button. Door buttons have no id: gates.js notices the hand.
  function target(state, yaw) {
    const head = eye.set(state.pos.x, state.pos.y + WALK.EYES * state.size, state.pos.z), aim = forward(yaw);
    tmp.set(...computer.desk.screen.pos).sub(head);
    const far = tmp.length();
    if (tmp.dot(outward(other)) < -0.3 && far < AT_COMPUTER.NEAR && aim.dot(tmp) / far > 0.6) return "computer";
    let best = null, most = 0.6;
    for (const g of gates.gates) if (!g.broken) for (const b of g.gate.buttons) {
      tmp.set(b.x, b.y, b.z).sub(head);
      const away = tmp.length(), out = b.face === "+x" ? -tmp.x : b.face === "-x" ? tmp.x : b.face === "+z" ? -tmp.z : tmp.z;
      if (away > REACH || out < 0.05 || aim.dot(tmp) / away < most) continue; // out: in front of the button, not behind its wall
      most = aim.dot(tmp) / away; best = { spot: V(b.x, b.y, b.z), words: g.target === 1 ? "to Close" : "to Open" };
    }
    for (const b of buttons.list) {
      tmp.set(b.x, b.y, b.z).sub(head);
      const away = tmp.length(), out = -(tmp.x * Math.sin(b.yaw) + tmp.z * Math.cos(b.yaw));
      if (away > REACH + 0.65 || out < 0.05 || aim.dot(tmp) / away < most) continue;
      most = aim.dot(tmp) / away; best = { spot: V(b.x, b.y, b.z), words: b.prompt, id: b.id };
    }
    return best;
  }

  return {
    get on() { return mode !== "off"; },
    get mode() { return mode; },
    get paused() { return paused; },
    walk, target,
    aim: (yaw) => forward(yaw),
    // Has the player clicked since the last time this was asked?
    takeClick() { const was = click; click = false; return was; },
    // Throws a punch when it was asked for. Returns { hand } once, at the moment the fist arrives. full: the right hand is holding somebody.
    takePunch(allowed, full) {
      if (swing && allowed && !jab) { last = full ? 0 : 1 - last; jab = { hand: last, time: 0, hit: false }; }
      swing = false;
      if (!jab || jab.hit || jab.time < JAB.OUT) return null;
      jab.hit = true;
      return { hand: jab.hand };
    },
    // On the floor after a punch: you can only look around.
    // tipped: also let the view fall back.
    stunned(dt, tipped = true) {
      if (mode === "computer") leaveComputer();
      space = use = click = swing = false; push = jab = null; wave = 0;
      show(prompt, false);
      if (tipped) pitch *= Math.exp(-dt * 5);
    },
    // lost: which arms are gone, [left, right].
    setArms(lost) { main = !lost[1] ? 1 : lost[0] ? -1 : 0; },
    get main() { return main; },
    // Which cheese pull is being asked for: 1 = the head (R), 2 = in half (T), 3 = an arm (G), or null.
    get pulling() { const d = sticks?.down; return mode !== "play" || paused ? null : held.has("KeyR") || d?.has("l1") ? 1 : held.has("KeyT") || d?.has("l2") ? 2 : held.has("KeyG") || d?.has("circle") ? 3 : null; },
    // Reads the controller. Before anything else in a frame.
    pad: readPad,
    get padded() { return padded; },
    start() {
      mode = "play"; pitch = 0; playing = false;
      show(hud, true); show(prompt, false); show(typing, false); show(controls, false);
      controls.classList.remove("gone");
      setPaused(false);
      computer.setPC(true);
      lock();
    },
    stop() {
      mode = "off"; setPaused(false);
      show(hud, false);
      computer.setPC(false);
      if (locked()) document.exitPointerLock();
    },
    // Back at the start: the logo is gone, or Rictus got you.
    reset() {
      if (mode === "computer") leaveComputer();
      if (!playing && mode !== "off") show(controls, true);
      playing = true; pitch = 0; moveX = moveY = 0; space = use = click = false;
      Object.assign(walk, createWalk());
      run = air = bounce = carry = wave = bob = dip = dipSpeed = near = 0; push = jab = null; swing = false;
    },
    // Caught: hands off the computer, eyes level.
    caught(dt) {
      if (mode === "computer") leaveComputer();
      held.clear(); space = use = click = swing = false; push = jab = null; wave = 0;
      show(prompt, false); show(controls, false);
      pitch *= Math.exp(-dt * 10);
      moveX = moveY = 0; near = 0; bob = dip = 0;
    },
    // Turns with the mouse and the right stick. Returns the new yaw.
    look(yaw, dt = 0) {
      if (mode === "play" && playing) {
        const speed = MOUSE * settings.mouse;
        yaw -= moveX * speed;
        pitch = clamp(pitch - moveY * speed, -1.5, 1.5);
        if (sticks && !paused) { // slow near the middle, so you can aim
          const { x, y } = sticks.look, far = Math.hypot(x, y), fast = STICK * settings.stick * far * dt;
          yaw -= x * fast;
          pitch = clamp(pitch - y * fast * 0.7, -1.5, 1.5);
        }
      }
      moveX = moveY = 0;
      return yaw;
    },
    // Hands for the gates and buttons: only the one that pushes a button, and only once.
    press(state, yaw, dt) {
      const free = mode === "play" && playing && !paused && !push, grab = free ? offer(forward(yaw)) : null, found = free && grab !== "grab" && !grab?.startsWith("throw") ? target(state, yaw) : null; // with a barrel you can still press buttons
      show(prompt, Boolean(found || grab));
      const names = padded ? gamepad.labels : null;
      const words = ` ${found ? (found === "computer" ? "to Interact" : found.words) : grab === "pick" || grab === "lift" ? "to Pick up" : /^(heave|throw) /.test(grab) ? `to Throw${pullKeys(grab.slice(6), names)}` : grab === "toss" ? "to Throw" : grab === "grab" ? `to Grab${canStrike(forward(yaw)) ? `, ${names?.r1 ?? "right-click"} to Punch` : ""}` : ""}`, key = found ? names?.square ?? "E" : names?.r2 ?? "Click";
      if ((found || grab) && (prompt.lastChild.textContent !== words || prompt.firstChild.textContent !== key)) { prompt.lastChild.textContent = words; prompt.firstChild.textContent = key; }
      if (use && found === "computer") useComputer();
      else if (use && found) push = { spot: found.spot, time: 0, done: false };
      use = false;
      if (!push) return [null, null];
      push.time += dt;
      const now = !push.done && push.time > 0.13;
      if (now) push.done = true;
      const hands = [null, now ? push.spot : null];
      if (push.time > 0.42) push = null;
      return hands;
    },
    // One frame of moving. Turns the player to the computer while it is being used.
    // home: where to start again after falling out of the map.
    move(state, boxes, dt, yaw, home) {
      if (mode === "computer") {
        const k = 1 - Math.exp(-dt * 12), SPAWN = computer.desk.seat ?? computer.desk.spawn;
        state.pos = { x: state.pos.x + (SPAWN.x - state.pos.x) * k, y: state.pos.y + (SPAWN.y - state.pos.y) * k, z: state.pos.z + (SPAWN.z - state.pos.z) * k };
        state.vel = { x: 0, y: 0, z: 0 };
        state.grounded = true;
        space = false;
        pitch += (-0.25 - pitch) * k;
        const back = Math.atan2(Math.sin(SPAWN.yaw - yaw), Math.cos(SPAWN.yaw - yaw));
        return yaw + back * k;
      }
      const axis = (plus, minus) => Number(held.has(plus)) - Number(held.has(minus));
      const wish = tmp.set(axis("KeyD", "KeyA"), 0, axis("KeyS", "KeyW")).normalize();
      if (sticks) { tmp.x += sticks.move.x; tmp.z += sticks.move.y; if (tmp.length() > 1) tmp.normalize(); } // half over = half as fast
      wish.applyAxisAngle(UP, yaw);
      const news = stepWalk(state, walk, wish, space, boxes, dt, home, smooth(clamp((pitch - LOOK_UP[0]) / (LOOK_UP[1] - LOOK_UP[0]), 0, 1)));
      space = false;
      if (news.bounced) { bounce = 0.2; wall = news.bounced; dipSpeed -= 0.5; }
      if (news.jumped) dipSpeed += 0.35;
      if (news.landed) dipSpeed -= Math.min(1.5, news.landed * 0.2);
      dip -= news.climbed; // the eyes glide over a ledge instead of jumping up
      return yaw;
    },
    // Where the eyes are (game.js puts the gronk's head there), and which way the head points.
    head(state, yaw, dt, position, quaternion) {
      dt = Math.min(dt, 0.05);
      const speed = Math.hypot(state.vel.x, state.vel.z), ease = (rate) => 1 - Math.exp(-dt * rate);
      run += ((state.grounded ? clamp(speed / 1.6, 0, 1) : 0) - run) * ease(14);
      air += ((state.grounded ? 0 : 1) - air) * ease(state.grounded ? 22 : 10);
      if (state.grounded) phase = (phase + speed * dt / (RUN.STRIDE * state.size)) % 1;
      if (run < 0.02) phase = 0.2;
      dipSpeed += (-dip * 230 - dipSpeed * 25) * dt;
      dip += dipSpeed * dt;
      bob = Math.sin(phase * Math.PI * 4) * 0.011 * run;
      position.set(state.pos.x, state.pos.y + WALK.EYES * state.size + clamp(dip, -0.26, 0.26) + bob, state.pos.z);
      quaternion.setFromEuler(euler.set(pitch * NOD, yaw, 0));
    },
    // Puts both hands where they belong. holding: the right hand holds somebody up, "barrel" = a barrel. poses: [{ pos, quat, curls }], also written to state.hands, which makes the step sounds.
    hands(state, yaw, dt, headPos, boxes, poses, holding = false) {
      const Z = state.size; // a bigger body reaches further
      carry += ((holding ? 1 : 0) - carry) * (1 - Math.exp(-dt * 14));
      if (holding) big = holding === "barrel";
      facing.setFromAxisAngle(UP, yaw);
      wave = Math.max(0, wave - dt); bounce = Math.max(0, bounce - dt);
      if (strike && (strike.time += dt) > 0.6) strike = null;
      if (jab && (jab.time += dt) > JAB.OUT + JAB.STAY + JAB.BACK) jab = null;
      const speed = Math.hypot(state.vel.x, state.vel.z), n = walk.normal;
      const way = other.set(speed > 0.1 ? state.vel.x / speed : 0, 0, speed > 0.1 ? state.vel.z / speed : 0);
      const waving = wave ? smooth(clamp(Math.min((WAVE - wave) / 0.2, wave / 0.28), 0, 1)) : 0;
      poses.forEach((hand, i) => {
        const s = i ? 1 : -1, mine = state.hands[i];
        // On the floor: resting, or taking turns to run. A hand that is down stays on its spot while the body passes over it.
        const p = (phase + i * 0.5) % 1, down = p < RUN.DOWN, q = (p - RUN.DOWN) / (1 - RUN.DOWN), far = RUN.STRIDE * RUN.DOWN;
        const along = down ? RUN.FRONT - p * RUN.STRIDE : RUN.FRONT - far + far * smooth(q), lift = down ? 0 : Math.sin(Math.PI * q) * RUN.LIFT;
        spot.set(s * (0.31 - 0.05 * run), 0, -0.24 * (1 - run)).applyQuaternion(facing).addScaledVector(way, along * run).multiplyScalar(Z);
        spot.y = clamp(-(n.x * spot.x + n.z * spot.z) / n.y, -0.35, 0.35) + PALM * Z + lift * run * Z;
        hand.quat.copy(facing).multiply(FLAT[i]).multiply(turn.setFromAxisAngle(RIGHT, -lift * run * 3));
        // In the air: arms out, higher while falling.
        if (air > 0.01) {
          tmp.set(s * 0.4, 0.4 - clamp(state.vel.y, -5, 5) * 0.035, -0.36).multiplyScalar(Z).applyQuaternion(facing);
          spot.lerp(tmp, air);
        }
        spot.x += state.pos.x; spot.y += state.pos.y; spot.z += state.pos.z;
        // Out of walls and crates.
        const free = depenetrate(spot, TUNING.HAND_RADIUS, boxes).pos;
        spot.set(free.x, free.y, free.z);
        let touching = state.grounded && (run < 0.35 || down), curl = 0.12 + 0.25 * run * (down ? 0 : 1);
        if (bounce) { // both hands shove the wall
          tmp.set(wall.at.x + wall.n.x * 0.05 - wall.n.z * s * 0.2, wall.at.y - 0.08, wall.at.z + wall.n.z * 0.05 + wall.n.x * s * 0.2);
          spot.lerp(tmp, smooth(clamp(bounce / 0.12, 0, 1)));
          touching = bounce > 0.08;
        }
        if ((holding || carry > 0.01) && i === main && big) {
          tmp.set(s * 0.1, 0.27, -0.24).multiplyScalar(Z).applyQuaternion(facing).add(headPos);
          spot.lerp(tmp, carry); hand.quat.slerp(liftTurn(tmp.set(0, 0, -1).applyQuaternion(facing), i), holding ? 1 : carry);
          touching = false;
        } else if ((holding || carry > 0.01) && i === main) { // held out in front, a little higher or lower with the eyes
          tmp.set(s * 0.16, -0.12, -0.68).multiplyScalar(Z).applyEuler(euler.set(clamp(pitch, -0.5, 0.7), yaw, 0)).add(headPos);
          spot.lerp(tmp, carry); hand.quat.slerp(turn.setFromEuler(euler.set(clamp(pitch, -0.5, 0.7), yaw, 0)), holding ? 1 : carry); // turned at once, so whoever is held does not swing round
          touching = false; curl += (0.55 - curl) * carry;
        }
        if (jab?.hand === i) { // a closed fist, straight to where you look
          const k = smooth(clamp(Math.min(jab.time / JAB.OUT, (JAB.OUT + JAB.STAY + JAB.BACK - jab.time) / JAB.BACK), 0, 1));
          euler.set(pitch, yaw, 0);
          tmp.set(s * 0.07, -0.1, -JAB.FAR).multiplyScalar(Z).applyEuler(euler).add(headPos);
          spot.lerp(tmp, k); hand.quat.slerp(turn.setFromEuler(euler).multiply(FLAT[i]), k);
          touching = false; curl += (1 - curl) * Math.min(1, k * 2);
        }
        if (push && i === main) {
          const k = smooth(clamp(Math.min(push.time / 0.13, (0.42 - push.time) / 0.2), 0, 1));
          tmp.set(0, -0.02, 0.17).applyQuaternion(facing).add(push.spot); // the fingertips are this far ahead of the hand
          spot.lerp(tmp, k); hand.quat.slerp(turn.copy(facing).multiply(POINT[i]), k);
          touching = false;
        }
        if (waving && i === main) {
          const swing = Math.sin((WAVE - wave) * 11);
          tmp.set(s * 0.43 + swing * 0.07, 0.03, -0.54).multiplyScalar(Z).applyQuaternion(facing).add(headPos);
          spot.lerp(tmp, waving);
          hand.quat.slerp(turn.copy(facing).multiply(HELLO[i]).premultiply(turn2.setFromAxisAngle(tmp.set(0, 0, -1).applyQuaternion(facing), swing * 0.42)), waving);
          touching = false; curl *= 1 - waving;
        }
        if (mode === "computer") { // over the keyboard; the right finger goes to each key you press
          const typingNow = strike?.hand === i, hit = typingNow ? 1 - smooth(clamp((strike.time - 0.07) / 0.16, 0, 1)) : 0;
          computer.keySpot(typingNow ? strike.id : i ? "J" : "F", tmp, 0.045 + 0.045 * (1 - hit));
          tmp.addScaledVector(outward(back), 0.19 * Z); // from the fingertips back to the hand
          keys[i].lerp(tmp, near > 0.02 ? 1 - Math.exp(-dt * 30) : 1);
          spot.lerp(keys[i], smooth(near));
          touching = false;
        }
        hand.pos.copy(spot);
        for (let f = 0; f < 3; f++) hand.curls[f] = curl;
        mine.pos = { x: spot.x, y: spot.y, z: spot.z };
        mine.init = true; mine.touching = touching;
      });
    },
    // Puts the camera at the eyes, or in front of the computer screen.
    // tilt: how far a fall has turned the view over, or null.
    view(camera, eyes, yaw, dt, tilt = null) {
      near = clamp(near + (mode === "computer" ? dt : -dt) / AT_COMPUTER.TIME, 0, 1);
      camera.position.copy(eyes);
      camera.quaternion.setFromEuler(euler.set(pitch, yaw, 0));
      if (tilt) camera.quaternion.premultiply(tilt);
      let fov = settings.fov;
      if (near > 0) {
        const k = smooth(near);
        tmp.set(...computer.desk.screen.pos); eye.copy(tmp).addScaledVector(outward(back), AT_COMPUTER.BACK); eye.y += AT_COMPUTER.UP;
        tmp.y -= 0.07; // look a little below the middle, so the keys and hands show too
        eyeTurn.setFromRotationMatrix(matrix.lookAt(eye, tmp, UP));
        camera.position.lerp(eye, k); camera.quaternion.slerp(eyeTurn, k);
        fov += (AT_COMPUTER.FOV - fov) * k;
      }
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
  };
}
const back = V(), turn2 = new THREE.Quaternion(), matrix = new THREE.Matrix4(), keys = [V(), V()];
