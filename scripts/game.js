import * as THREE3 from "three";
import { createPlayer, respawn, resetHands, stepPlayer } from "./locomotion.js";
import { MAP_BOXES, SPAWN } from "./map.js";
import { Monkey, loadMonkey } from "./monkey.js";
import { applyAtmosphere, buildWorld } from "./world.js";
import { createGates, createGateSounds } from "./gates.js";
import { createGlassSounds } from "./glass.js";
import { bootProgress, advancePlayer, contactFeedback, fingerTargets, mouthOpen, surfaceAt } from "./rules.js";
import { createComputer } from "./computer.js";
import { settings, volume } from "./settings.js";
import assets from "./assets.js";
import { createNet } from "./net.js";
import { NET } from "./netconfig.js";
import { createVoice } from "./voice.js";
import { WALK } from "./walk.js";
import { createSmoother, moved, packPose, unpackPose } from "./netcode.js";
import { createRictus } from "./rictus.js";
import { KILL } from "./rictus_brain.js";
import { createDesktop } from "./desktop.js";
var SMOOTH_TURN = Math.PI / 6; // radians per second for each step of TURN SPEED
var CURL_SPEED = 18;
var UP2 = new THREE3.Vector3(0, 1, 0);
async function isVRSupported() {
  try {
    return await navigator.xr?.isSessionSupported("immersive-vr") ?? false;
  } catch {
    return false;
  }
}
function emptyHand() {
  return { pos: new THREE3.Vector3, quat: new THREE3.Quaternion, curls: [0, 0, 0] };
}
async function createGame(container, options) {
  const template = await loadMonkey(assets);
  const renderer = new THREE3.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");
  container.appendChild(renderer.domElement);
  const scene = new THREE3.Scene;
  const gates = createGates();
  let audio = null, rictusNews = false; // audio: the page's sound output, once Play has been pressed
  const [{ mirror, gateMeshes, glass, keys, sees, update: updateWorld }, rictus] = await Promise.all([buildWorld(scene, template), createRictus(scene, {
    gateOpen: (i) => gates.gates[i].open > 0.85, context: () => audio,
    onCatch(id) { if (id === net.id) startDying(); }, onState() { rictusNews = true; }
  })]);
  const playGateSounds = createGateSounds();
  const playGlassSound = createGlassSounds();
  gates.gates.forEach((g, i) => { g.mesh = gateMeshes[i]; });
  const camera = new THREE3.PerspectiveCamera(65, container.clientWidth / Math.max(1, container.clientHeight), 0.08, 100);
  const rig = new THREE3.Group;
  rig.add(camera);
  scene.add(rig);
  const player = new Monkey(template, options.color);
  scene.add(player.group);
  // The computer at spawn: fingertips press its keys (see computer.js).
  const applySettings = () => { mirror.glass.visible = settings.mirror; voice.apply(); };
  const computer = createComputer(keys, {
    onColor(hex) { player.setColor(hex); net.setColor(hex); },
    onChange: applySettings,
    onPress(hand) { playSound(keySound, "keys"); buzz(hand, 0.35, 18); },
    onJoin(code) { net.join(code); },
    onPublic() { net.joinPublic(); },
    onLeave() { net.leave(); },
    voice: () => voice.status()
  });
  const desktop = createDesktop({ canvas: renderer.domElement, computer, gates, onMenu: () => leavePC() }); // playing without a headset
  // ---- Online rooms (net.js): the other players' monkeys ----
  const remotes = new Map(); // id -> { monkey, smoother, pose }
  const remotePose = () => ({ headPos: new THREE3.Vector3, headQuat: new THREE3.Quaternion, hands: [null, null], spare: [emptyHand(), emptyHand()] });
  function removeRemote(id) {
    const remote = remotes.get(id);
    if (!remote) return;
    scene.remove(remote.monkey.group);
    for (const mesh of remote.monkey.meshes) for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) mat.dispose();
    remotes.delete(id);
  }
  const net = createNet({
    onStatus(status) { computer.setNet(status); },
    onPlayers(list) {
      for (const id of [...remotes.keys()]) if (!list.some((p) => p.id === id)) removeRemote(id);
      for (const { id, color } of list) {
        let remote = remotes.get(id);
        if (!remote) {
          remote = { monkey: new Monkey(template, color), smoother: createSmoother(), pose: remotePose(), color };
          remote.monkey.group.visible = false; // until their first movement arrives
          scene.add(remote.monkey.group);
          remotes.set(id, remote);
        } else if (remote.color !== color) { remote.color = color; remote.monkey.setColor(color); }
      }
      voice.setPlayers(list.map((p) => p.id));
    },
    onPose(id, data) {
      const pose = unpackPose(data);
      if (pose) remotes.get(id)?.smoother.push(pose);
    },
    onEvent(name, data, from) {
      if (name === "voice") { void voice.receive(from, data); return; }
      if (name === "rictus") { if (from === leader()) rictus.brain.copy(data); return; }
      if (name === "gate" && gates.gates[data?.n]) setGate(gates.gates[data.n], data.t ? 1 : 0);
      else if (name === "glass" && glass.windows[data?.n] && Array.isArray(data.p) && Array.isArray(data.v) && [...data.p, ...data.v].every(Number.isFinite)) {
        const g = glass.windows[data.n];
        if (g.broken) return;
        glass.smash(g, { x: data.p[0], y: data.p[1], z: data.p[2] }, { x: data.v[0], y: data.v[1], z: data.v[2] });
        wasBroken[data.n] = true;
        playGlassSound({ strong: data.s === true });
      } else if (name === "world" && Array.isArray(data?.g) && Array.isArray(data?.w)) {
        // What a newcomer is told: which gates are open and which windows are already broken.
        gates.gates.forEach((g, i) => setGate(g, data.g[i] ? 1 : 0));
        glass.windows.forEach((g, i) => {
          if (!data.w[i] || g.broken) return;
          glass.smash(g, { x: (g.x[0] + g.x[1]) / 2, y: (g.y[0] + g.y[1]) / 2, z: g.z }, { x: 0, y: 0, z: 0 });
          wasBroken[i] = true;
        });
      }
    },
    onNewcomer() { net.sendEvent("world", { g: gates.gates.map((g) => g.target), w: glass.windows.map((g) => (g.broken ? 1 : 0)) }); }
  });
  net.setColor(options.color);
  const voice = createVoice({ id: net.id, send(message) { net.sendEvent("voice", message); }, onStatus() { if (computer.page === "VOICE") computer.refresh(); } });
  // A gate somebody else opened or closed.
  function setGate(g, target) {
    if (g.target === target) return;
    g.target = target;
    playGateSounds({ pressed: false, moving: 1 - Math.abs(g.target - g.open) });
  }
  const gateTargets = gates.gates.map((g) => g.target);
  const wasBroken = glass.windows.map(() => false);
  let sendClock = 0, idleClock = 0, lastSent = null;
  // Send our own movement: often while moving, rarely while still. Nothing is sent while alone.
  function sendPose(dt) {
    sendClock += dt; idleClock += dt;
    if (net.status.state !== "ONLINE" || !net.others.length || sendClock < 1 / NET.SEND_HZ) return;
    const data = packPose(pose, mouth);
    if (!moved(data, lastSent) && idleClock < 1 / NET.IDLE_HZ) return;
    sendClock = 0; idleClock = 0; lastSent = data;
    net.sendPose(data);
  }
  const earForward = new THREE3.Vector3, earUp = new THREE3.Vector3;
  function updateVoices() {
    earForward.set(0, 0, -1).applyQuaternion(pose.headQuat);
    earUp.set(0, 1, 0).applyQuaternion(pose.headQuat);
    voice.update(pose.headPos, earForward, earUp, (id) => {
      const remote = remotes.get(id);
      return remote?.smoother.quiet < 5 && (remote.monkey.group.visible || remote.gone > 0) ? remote.pose.headPos : null;
    });
  }
  function updateRemotes(dt) {
    const victim = rictus.victim;
    for (const [id, remote] of remotes) {
      const { monkey, smoother, pose: target } = remote, now = smoother.step(dt), caught = victim?.id === id;
      remote.gone = caught && victim.eaten ? 0.8 : Math.max(0, (remote.gone ?? 0) - dt); // eaten: out of sight until they are back at the start
      monkey.group.visible = Boolean(now) && smoother.quiet < 5 && !remote.gone; // hide anyone who has gone silent
      if (!monkey.group.visible) continue;
      if (caught) rictus.held(victim.time, target.headPos); else target.headPos.fromArray(now.head);
      target.headQuat.fromArray(now.headQ);
      now.hands.forEach((hand, i) => {
        if (!hand) { target.hands[i] = null; return; }
        const spare = target.spare[i];
        spare.pos.fromArray(hand.pos); spare.quat.fromArray(hand.quat); spare.curls = hand.curls;
        target.hands[i] = spare;
      });
      monkey.setMouth(now.mouth);
      monkey.setPose(target);
    }
  }
  // ---- Rictus. One player's game decides what he does: whoever has been in the room longest and can still be heard. ----
  function leader() {
    if (net.status.state === "ONLINE") for (const id of net.order) if (id === net.id || (remotes.get(id)?.smoother.quiet ?? 9) < 4) return id;
    return net.id;
  }
  const prey = [];
  let rictusClock = 0;
  function updateRictus(dt, playing) {
    prey.length = 0;
    if (playing) prey.push({ id: net.id, x: pose.headPos.x, y: pose.headPos.y, z: pose.headPos.z });
    for (const [id, remote] of remotes) if (remote.monkey.group.visible) prey.push({ id, x: remote.pose.headPos.x, y: remote.pose.headPos.y, z: remote.pose.headPos.z });
    const lead = leader() === net.id;
    rictus.update(dt, prey, lead, sees(pose.headPos, rictus.self));
    rictusClock += dt;
    if (lead && net.others.length && (rictusNews || rictusClock > (rictus.self.state === "idle" ? 0.9 : 0.15))) { rictusClock = 0; net.sendEvent("rictus", rictus.brain.pack()); }
    rictusNews = false;
  }
  // Caught: the player is held in front of his face, sees him take a look, then everything goes black. After that, back to the start.
  let dying = null, fade = 0;
  function startDying() {
    if (dying || introActive) return;
    const look = tmp.set(0, 0, -1).applyQuaternion(pose.headQuat), now = Math.atan2(-look.x, -look.z), want = Math.atan2(pose.headPos.x - rictus.self.x, pose.headPos.z - rictus.self.z);
    dying = { time: 0, turn: Math.atan2(Math.sin(want - now), Math.cos(want - now)), turned: 0, bitten: false };
    for (const hand of [0, 1]) buzz(hand, 0.9, 260);
  }
  function stepDying(dt) {
    dying.time += dt;
    const k = Math.min(1, dying.time / 0.25);
    yaw += dying.turn * (k - dying.turned); // turn the player towards him
    dying.turned = k;
    if (!dying.bitten && dying.time >= KILL.BITE) { dying.bitten = true; for (const hand of [0, 1]) buzz(hand, 1, 350); }
    if (dying.time < KILL.END) return;
    dying = null; fade = 1;
    toStart();
  }
  function toStart() {
    respawn(state, SPAWN);
    if (desktop.on && !starting) desktop.reset();
    lastHandTouch = [desktop.on, desktop.on]; // on a PC the hands already rest on the floor
    state.grounded = desktop.on;
    yaw = SPAWN.yaw;
    turnArmed = true;
  }
  function updateBlack(dt) {
    if (introActive) return;
    fade = Math.max(0, fade - dt / 0.7);
    blackMat.opacity = dying ? Number(dying.time >= KILL.BITE - 0.03) : fade;
    introGroup.visible = blackMat.opacity > 0;
    logoPlane.visible = false;
  }
  computer.setColor(options.color);
  applySettings();
  const fingertips = [new THREE3.Vector3(), new THREE3.Vector3()];
  // The very end of each index finger, as drawn; null while that hand is not tracked.
  const readFingertips = () => fingertips.map((tip, i) => pose.hands[i]
    ? player.bones.get(`index3_${i === 0 ? "L" : "R"}`).localToWorld(tip.set(0, 0.026, 0)) : null);
  // For the mirror pass the camera sits at a mirrored viewpoint behind the
  // glass; see updateMirror in world.js. The actual player is rendered. Leave
  // the mirror's target and camera reachable for local testing.
  // Boot intro overlay (black screen + logo)
  const introGroup = new THREE3.Group();
  const blackMat = new THREE3.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 1, depthTest: false, depthWrite: false });
  const blackPlane = new THREE3.Mesh(new THREE3.PlaneGeometry(14, 14), blackMat);
  blackPlane.position.z = -1.5;
  blackPlane.renderOrder = 1000;
  introGroup.add(blackPlane);
  const logoLoader = new THREE3.TextureLoader();
  const logoTex = logoLoader.load(assets["gronklogo.png"]);
  logoTex.colorSpace = THREE3.SRGBColorSpace;
  const logoMat = new THREE3.MeshBasicMaterial({ map: logoTex, transparent: true, opacity: 1, depthTest: false, depthWrite: false });
  const logoPlane = new THREE3.Mesh(new THREE3.PlaneGeometry(3.0, 1.2), logoMat); // wider/larger so readable from further
  logoPlane.position.z = -1.4;
  logoPlane.renderOrder = 1001;
  introGroup.add(logoPlane);
  camera.add(introGroup);
  introGroup.visible = false;
  let introActive = false;
  let introStart = 0;
  const bootAudio = new Audio(assets["bootup.wav"]);
  bootAudio.preload = "auto";
  // Two footsteps for each kind of surface: concretestep1.wav, concretestep2.wav, metalstep1.wav...
  const stepSounds = Object.fromEntries(["concrete", "metal", "wood"].map((kind) => [kind, [1, 2].map((n) => {
    const sound = new Audio(assets[`${kind}step${n}.wav`]);
    sound.preload = "auto";
    return sound;
  })]));
  const keySound = new Audio(assets["keyclick.wav"]);
  keySound.preload = "auto";
  let lastHandTouch = [false, false];
  function playSound(sound, kind) {
    sound.volume = volume(kind);
    if (!sound.volume) return;
    sound.currentTime = 0;
    sound.play().catch(() => {});
  }
  function playStep(sounds) {
    playSound(sounds[Math.floor(Math.random() * sounds.length)], "steps");
  }
  // Vibrate the controller in one hand (0 = left, 1 = right).
  function buzz(hand, strength, duration) {
    if (!settings.vibration) return;
    for (const source of renderer.xr.getSession()?.inputSources ?? []) {
      if (source.handedness !== (hand === 0 ? "left" : "right")) continue;
      const actuator = source.gamepad?.hapticActuators?.[0];
      if (actuator) void actuator.pulse(strength, duration).catch(() => {});
      else if (source.gamepad?.vibrationActuator) void source.gamepad.vibrationActuator.playEffect("dual-rumble", { duration, strongMagnitude: strength, weakMagnitude: strength }).catch(() => {});
    }
  }
  function startIntro() {
    introGroup.visible = logoPlane.visible = true;
    blackMat.opacity = 1;
    logoMat.opacity = 1;
    scene.background = new THREE3.Color(0x000000);
    scene.fog = null; // hide fog during intro
    introStart = performance.now();
    introActive = true;
    container.dataset.phase = "boot";
    bootAudio.volume = volume("boot");
    bootAudio.currentTime = 0;
    bootAudio.play().catch(() => {});
  }
  function updateIntro() {
    if (!introActive) return;
    const elapsed = (performance.now() - introStart) / 1000;
    const soundDur = Number.isFinite(bootAudio.duration) ? bootAudio.duration : 3.2;
    if (elapsed > soundDur) {
      const { fade: fadeT } = bootProgress(elapsed, soundDur);
      blackMat.opacity = 1 - fadeT;
      logoMat.opacity = 1 - fadeT;
      if (fadeT >= 1) {
        introActive = false;
        introGroup.visible = false;
        toStart();
        container.dataset.phase = "playing";
        applyAtmosphere(scene);
      }
    }
  }
  const state = createPlayer(SPAWN);
  let yaw = SPAWN.yaw;
  let turnArmed = true;
  let last = 0;
  let ready = false;
  let starting = false;
  const pose = {
    headPos: new THREE3.Vector3,
    headQuat: new THREE3.Quaternion,
    hands: [null, null]
  };
  const handPoses = [emptyHand(), emptyHand()];
  const curls = [
    [0, 0, 0],
    [0, 0, 0]
  ];
  const yawQuat = new THREE3.Quaternion;
  const tmp = new THREE3.Vector3;
  const toWorldAxes = (p) => {
    tmp.set(p.x, p.y, p.z).applyAxisAngle(UP2, yaw);
    return { x: tmp.x, y: tmp.y, z: tmp.z };
  };
  // Only the boxes near the player matter each frame; the list is refreshed as the player moves.
  const NEAR = 4;
  let nearBoxes = MAP_BOXES;
  let nearAt = null;
  function boxesNear(p) {
    if (nearAt && Math.hypot(p.x - nearAt.x, p.y - nearAt.y, p.z - nearAt.z) < 1) return nearBoxes;
    nearAt = { ...p };
    const moving = new Set([...gates.gates.map((g) => g.gate.box), ...glass.boxes]);
    nearBoxes = MAP_BOXES.filter((b) => moving.has(b) || (p.x > b.min.x - NEAR && p.x < b.max.x + NEAR
      && p.y > b.min.y - NEAR && p.y < b.max.y + NEAR && p.z > b.min.z - NEAR && p.z < b.max.z + NEAR));
    return nearBoxes;
  }
  function stepVR(frame, dt) {
    const space = renderer.xr.getReferenceSpace();
    const viewer = space ? frame.getViewerPose(space) : null;
    if (!space || !viewer)
      return;
    if (dying) stepDying(dt);
    const input = { head: toWorldAxes(viewer.transform.position), hands: [null, null] };
    const grips = [null, null];
    for (const source of frame.session.inputSources) {
      const index = source.handedness === "left" ? 0 : source.handedness === "right" ? 1 : -1;
      if (index < 0 || !source.gripSpace)
        continue;
      const grip = frame.getPose(source.gripSpace, space) ?? null;
      grips[index] = grip;
      const pad = source.gamepad;
      if (!pad)
        continue;
      const targets = fingerTargets(pad.buttons);
      const blend = Math.min(1, dt * CURL_SPEED);
      const mine = curls[index];
      for (let f = 0;f < 3; f++)
        mine[f] += ((targets[f] ?? 0) - mine[f]) * blend;
      if (index === 1 && !introActive && !dying) {
        const stick = pad.axes[2] ?? 0;
        // Turn around the head, so the view does not slide sideways.
        const turnBy = (angle) => {
          const before = input.head;
          yaw -= angle;
          const after = toWorldAxes(viewer.transform.position);
          state.pos.x += before.x - after.x;
          state.pos.z += before.z - after.z;
          input.head = after;
        };
        const dead = settings.deadzone / 100;
        if (settings.turning === "SMOOTH" && Math.abs(stick) > dead)
          turnBy(Math.sign(stick) * ((Math.abs(stick) - dead) / (1 - dead)) * settings.turnSpeed * SMOOTH_TURN * Math.min(dt, 0.05));
        if (Math.abs(stick) < 0.3)
          turnArmed = true;
        else if (settings.turning === "SNAP" && turnArmed && Math.abs(stick) > 0.7) {
          turnArmed = false;
          turnBy(Math.sign(stick) * settings.snapAngle * Math.PI / 180);
          resetHands(state);
        }
      }
    }
    for (let i = 0;i < 2; i++) {
      const grip = grips[i];
      input.hands[i] = grip ? toWorldAxes(grip.transform.position) : null;
    }
    stepWorld(dt, input, state.hands.map((h) => (h.init && !dying ? h.pos : null)), (boxes) => advancePlayer(introActive, state, input, boxes, dt, SPAWN, stepPlayer));
    rig.position.set(state.pos.x, state.pos.y, state.pos.z);
    rig.rotation.set(0, yaw, 0);
    yawQuat.setFromAxisAngle(UP2, yaw);
    pose.headPos.set(state.pos.x + input.head.x, state.pos.y + input.head.y, state.pos.z + input.head.z);
    const ho = viewer.transform.orientation;
    pose.headQuat.set(ho.x, ho.y, ho.z, ho.w).premultiply(yawQuat);
    for (let i = 0;i < 2; i++) {
      const grip = grips[i];
      const hand = state.hands[i];
      if (introActive || !grip || !hand.init) {
        pose.hands[i] = null;
        continue;
      }
      const target = handPoses[i];
      target.pos.set(hand.pos.x, hand.pos.y, hand.pos.z);
      const o = grip.transform.orientation;
      target.quat.set(o.x, o.y, o.z, o.w).premultiply(yawQuat);
      target.curls = curls[i];
      pose.hands[i] = target;
    }
  }
  // The same for a player on a PC: desktop.js stands in for the headset and the controllers.
  const EYES = { x: 0, y: WALK.EYES, z: 0 };
  function stepPC(dt) {
    if (dying) { stepDying(dt); desktop.caught(dt); }
    yaw = desktop.look(yaw);
    const input = { head: EYES, hands: [null, null] };
    stepWorld(dt, input, introActive || dying ? [null, null] : desktop.press(state, yaw, dt), (boxes) => {
      if (introActive) return;
      yaw = desktop.move(state, boxes, dt, yaw);
      desktop.head(state, yaw, dt, pose.headPos, pose.headQuat);
      desktop.hands(state, yaw, dt, pose.headPos, boxes, handPoses);
    });
    if (introActive || dying) {
      desktop.head(state, yaw, 0, pose.headPos, pose.headQuat);
      if (dying) handPoses.forEach((hand, i) => { // arms up, shaking
        const side = i ? 1 : -1, t = dying.time * 24;
        hand.pos.set(side * (0.34 + 0.05 * Math.sin(t + i)), -0.12 + 0.1 * Math.sin(t * 0.9 + i * 2), -0.34).applyQuaternion(pose.headQuat).add(pose.headPos);
        hand.quat.setFromAxisAngle(tmp.set(1, 0, 0), 0.9).premultiply(pose.headQuat);
      });
    }
    pose.hands[0] = introActive ? null : handPoses[0]; pose.hands[1] = introActive ? null : handPoses[1];
    desktop.view(camera, pose.headPos, yaw, dt);
  }
  // What happens around a player each frame, headset or not. fingers: hands that can press a door button. move: moves the player.
  function stepWorld(dt, input, fingers, move) {
    const headAt = { x: state.pos.x + input.head.x, y: state.pos.y + input.head.y, z: state.pos.z + input.head.z };
    if (!introActive) {
      const pressed = gates.update(dt, fingers, headAt);
      playGateSounds(pressed);
      // Tell the room about a gate this player just opened or closed.
      gates.gates.forEach((g, i) => {
        if (pressed.pressed && g.target !== gateTargets[i]) net.sendEvent("gate", { n: i, t: g.target });
        gateTargets[i] = g.target;
      });
    }
    // Before moving: a window that is about to be hit hard enough breaks first, so the player flies on through.
    const smashed = introActive ? null : dying ? glass.update(dt) : glass.update(dt, state, input);
    if (smashed) {
      playGlassSound(smashed);
      for (const hand of [0, 1]) buzz(hand, smashed.strong ? 1 : 0.7, smashed.strong ? 180 : 110);
    }
    // Tell the room about a window this player just broke.
    glass.windows.forEach((g, i) => {
      if (smashed && g.broken && !wasBroken[i]) net.sendEvent("glass", { n: i, p: [headAt.x, headAt.y, g.z], v: [state.vel.x, state.vel.y, state.vel.z].map((v) => Math.round(v * 100) / 100), s: smashed.strong });
      wasBroken[i] = g.broken;
    });
    if (dying) { // Rictus carries the player; walls and gravity do not matter
      const at = rictus.held(dying.time);
      state.pos = { x: at.x - input.head.x, y: at.y - input.head.y, z: at.z - input.head.z };
      state.vel = { x: 0, y: 0, z: 0 };
      state.hands.forEach((hand, i) => {
        const h = input.hands[i];
        hand.touching = false; hand.init = Boolean(h);
        if (h) hand.pos = { x: state.pos.x + h.x, y: state.pos.y + h.y, z: state.pos.z + h.z };
      });
    } else move(boxesNear(headAt));
    // Every surface vibrates and plays its own step sound, except glass, which only vibrates.
    for (let i = 0; i < 2; i++) {
      const hand = state.hands[i];
      const landing = hand.touching && !lastHandTouch[i];
      const feedback = contactFeedback(introActive, hand.touching, lastHandTouch[i], landing ? surfaceAt(hand.pos, nearBoxes) : undefined);
      if (feedback.sound) playStep(stepSounds[feedback.sound]);
      if (feedback.pulse) buzz(i, 0.5, 25);
      lastHandTouch[i] = introActive ? false : hand.touching;
    }
  }
  // Microphone: its loudness opens the mouth, and in an online room voice.js sends it to the other players. Nothing is recorded.
  let mic = null;
  let mouth = 0;
  async function micNeedsPrompt() {
    if (mic) return false;
    try {
      return (await navigator.permissions.query({ name: "microphone" })).state === "prompt";
    } catch {
      return true;
    }
  }
  async function enableMic() {
    const context = audio = voice.unlock(); // also without a microphone: others and Rictus can still be heard
    if (mic) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      mic = { stream, analyser, samples: new Float32Array(analyser.fftSize) };
      voice.setMic(stream.getAudioTracks()[0]);
      return true;
    } catch {
      return false;
    }
  }
  function micLoudness() {
    if (!mic || !settings.mouth) return 0;
    mic.analyser.getFloatTimeDomainData(mic.samples);
    let sum = 0;
    for (const sample of mic.samples) sum += sample * sample;
    return Math.sqrt(sum / mic.samples.length);
  }
  let demoOverride = null;
  function stepDemo(time) {
    const t = time / 1000;
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, 0, 0);
    if (demoOverride) {
      const o = demoOverride;
      camera.position.set(...o.cam);
      camera.lookAt(...o.look);
      pose.headPos.set(...o.head);
      pose.headQuat.setFromEuler(new THREE3.Euler(...(o.headEuler ?? [0, 0, 0]), "YXZ"));
      for (let i = 0; i < 2; i++) {
        const h = o.hands?.[i];
        if (!h) { pose.hands[i] = null; continue; }
        handPoses[i].pos.set(...h.pos);
        handPoses[i].quat.setFromEuler(new THREE3.Euler(...(h.euler ?? [0, 0, 0]), "YXZ"));
        handPoses[i].curls = h.curls ?? [0, 0, 0];
        pose.hands[i] = handPoses[i];
      }
      return;
    }
    // Orbit in front of the monkey, looking back at it with the computer desk behind.
    const away = SPAWN.yaw + Math.PI, angle = 0.35 + Math.sin(t * 0.25) * 0.6;
    const spot = (target, right, up, back) => target.set(right, up, back).applyAxisAngle(UP2, away).add(tmp.set(SPAWN.x, SPAWN.y, SPAWN.z));
    yawQuat.setFromAxisAngle(UP2, away);
    spot(camera.position, Math.sin(angle) * 1.7, 1.15, -Math.cos(angle) * 1.7);
    camera.lookAt(SPAWN.x, 0.36, SPAWN.z);
    spot(pose.headPos, 0, player.bodyBottom + 0.01 + Math.sin(t * 2) * 0.008, 0);
    pose.headQuat.setFromEuler(new THREE3.Euler(0.05, Math.sin(t * 0.8) * 0.25, Math.sin(t * 0.6) * 0.12)).premultiply(yawQuat);
    const left = handPoses[0];
    spot(left.pos, -0.32, 0.07, -0.24);
    left.quat.setFromEuler(new THREE3.Euler(-0.5, 0, 0.2)).premultiply(yawQuat);
    left.curls = [0.6, 0.8, 0.9];
    const right = handPoses[1];
    const wave = Math.sin(t * 5) * 0.35;
    spot(right.pos, 0.4 + wave * 0.1, 0.85, -0.25);
    right.quat.setFromEuler(new THREE3.Euler(1.2, -1.2, wave)).premultiply(yawQuat);
    right.curls = [
      0.5 + 0.5 * Math.sin(t * 2.2),
      0.5 + 0.5 * Math.sin(t * 2.2 + 1.2),
      0.5 + 0.5 * Math.sin(t * 2.2 + 2.4)
    ];
    pose.hands[0] = left;
    pose.hands[1] = right;
  }
  const mirrorViewPos = new THREE3.Vector3;
  const mirrorViewQuat = new THREE3.Quaternion;
  renderer.setAnimationLoop((time, frame) => {
    const dt = last ? (time - last) / 1000 : 1 / 72;
    last = time;
    const inVR = renderer.xr.isPresenting && frame !== undefined;
    const active = inVR || desktop.on; // somebody is playing, seeing through the gronk's own eyes
    // The home page covers the game completely, so after one warm-up picture there is nothing to draw until playing starts.
    if (!active && ready && !demoOverride) return;
    if (inVR)
      stepVR(frame, dt);
    else if (desktop.on)
      stepPC(Math.min(dt, 0.1));
    else
      stepDemo(time);
    mouth = mouthOpen(mouth, micLoudness(), Math.min(dt, 0.05));
    player.setMouth(mouth);
    player.setHeadVisible(!active);
    player.setPose(pose);
    if (active && !introActive) sendPose(dt);
    updateRemotes(Math.min(dt, 0.1));
    updateVoices();
    if (!introActive) computer.update(Math.min(dt, 0.1), (inVR || demoOverride) && !dying ? readFingertips() : [null, null]);
    if (active || demoOverride) updateRictus(Math.min(dt, 0.1), active && !introActive);
    else rictus.rig.group.visible = false;
    updateIntro();
    updateBlack(dt);
    // True planar mirror: reflect the actual viewer across the glass, render
    // the actual room and monkey into the mirror texture, then draw the main view.
    if (inVR) {
      mirrorViewPos.copy(pose.headPos);
      mirrorViewQuat.copy(pose.headQuat);
    } else {
      camera.updateWorldMatrix(true, false);
      camera.getWorldPosition(mirrorViewPos);
      camera.getWorldQuaternion(mirrorViewQuat);
    }
    updateWorld(Math.min(dt, 0.1), pose.headPos, mirrorViewPos);
    if (settings.mirror && mirror.inView(mirrorViewPos, mirrorViewQuat)) {
      mirror.update(mirrorViewPos, mirrorViewQuat, camera.projectionMatrix, camera.near, camera.far);
      // While playing, the head is hidden from the player's own eyes, but it must be
      // visible in the mirror. Restore the main-view visibility before drawing.
      player.setHeadVisible(true);
      mirror.render(renderer, scene);
      player.setHeadVisible(!active);
    }
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      container.setAttribute("data-scene-ready", "true");
    }
  });
  const onResize = () => {
    if (renderer.xr.isPresenting)
      return;
    const width = container.clientWidth;
    const height = Math.max(1, container.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  };
  window.addEventListener("resize", onResize);
  const onStart = () => {
    starting = true; toStart(); starting = false;
    dying = null; fade = 0;
    rictus.brain.reset();
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    rig.position.set(SPAWN.x, SPAWN.y, SPAWN.z);
    rig.rotation.set(0, yaw, 0);
    last = 0;
    startIntro();
    options.onSessionChange(true);
  };
  const onEnd = () => {
    introActive = false;
    introGroup.visible = false;
    dying = null; fade = 0;
    bootAudio.pause();
    applyAtmosphere(scene);
    container.dataset.phase = "menu";
    net.leave(); // taking the headset off, or going back to the menu, leaves the room
    options.onSessionChange(false);
    onResize();
  };
  function enterPC() {
    if (desktop.on || renderer.xr.isPresenting) return;
    desktop.start();
    onStart();
    rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); // desktop.js places the camera itself
    onResize();
  }
  function leavePC() {
    if (!desktop.on) return;
    desktop.stop();
    camera.fov = 65;
    onEnd();
  }
  renderer.xr.addEventListener("sessionstart", onStart);
  renderer.xr.addEventListener("sessionend", onEnd);
  if (["localhost", "127.0.0.1"].includes(location.hostname)) {
    window.__gronk = { desktop, enterPC, leavePC, stepPC, toStart, setYaw(value) { yaw = value; }, rictus, updateRictus, updateBlack, updateRemotes, leader, get dying() { return dying; }, setAudio(context) { audio = context; }, net, voice, remotes, pose, sendPose, state, player, mirror, gates, glass, boxesNear, computer, settings, startIntro, updateIntro,
      get introActive() { return introActive; },
      setIntroElapsed(seconds) { introStart = performance.now() - seconds * 1000; },
      stepVR, renderer, scene, rig, camera,
      mirrorTarget: mirror.target, mirrorCamera: mirror.camera,
      get mouth() { return mouth; }, get yaw() { return yaw; },
      setDemo(value) { demoOverride = value; },
    };
  }
  return {
    enterPC,
    async enterVR() {
      if (desktop.on) return;
      if (!navigator.xr)
        throw new Error("no-webxr");
      const session = await navigator.xr.requestSession("immersive-vr", {
        optionalFeatures: ["local-floor"]
      });
      await renderer.xr.setSession(session);
    },
    micNeedsPrompt,
    enableMic,
    dispose() {
      window.removeEventListener("resize", onResize);
      renderer.xr.removeEventListener("sessionstart", onStart);
      renderer.xr.removeEventListener("sessionend", onEnd);
      net.leave();
      renderer.xr.getSession()?.end().catch(() => {
        return;
      });
      mic?.stream.getTracks().forEach((track) => track.stop());
      voice.close();
      renderer.setAnimationLoop(null);
      mirror.target.dispose();
      mirror.material.dispose();
      mirror.glass.geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}


export { createGame, isVRSupported };
