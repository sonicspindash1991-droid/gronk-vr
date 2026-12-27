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
  const { mirror, gateMeshes, glass, keys, update: updateWorld } = await buildWorld(scene);
  const gates = createGates();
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
  const applySettings = () => { mirror.glass.visible = settings.mirror; };
  const computer = createComputer(keys, {
    onColor(hex) { player.setColor(hex); options.onColorChange?.(hex); },
    onChange: applySettings,
    onPress(hand) { playSound(keySound, "keys"); buzz(hand, 0.35, 18); }
  });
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
  const blackPlane = new THREE3.Mesh(new THREE3.PlaneGeometry(5, 5), blackMat);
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
    introGroup.visible = true;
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
        respawn(state, SPAWN);
        lastHandTouch = [false, false];
        yaw = SPAWN.yaw;
        turnArmed = true;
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
      if (index === 1 && !introActive) {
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
    const headAt = { x: state.pos.x + input.head.x, y: state.pos.y + input.head.y, z: state.pos.z + input.head.z };
    if (!introActive) playGateSounds(gates.update(dt, state.hands.map((h) => (h.init ? h.pos : null)), headAt));
    // Before moving: a window that is about to be hit hard enough breaks first, so the player flies on through.
    const smashed = introActive ? null : glass.update(dt, state, input);
    if (smashed) {
      playGlassSound(smashed);
      for (const hand of [0, 1]) buzz(hand, smashed.strong ? 1 : 0.7, smashed.strong ? 180 : 110);
    }
    advancePlayer(introActive, state, input, boxesNear(headAt), dt, SPAWN, stepPlayer);
    // Every surface vibrates and plays its own step sound, except glass, which only vibrates.
    for (let i = 0; i < 2; i++) {
      const hand = state.hands[i];
      const landing = hand.touching && !lastHandTouch[i];
      const feedback = contactFeedback(introActive, hand.touching, lastHandTouch[i], landing ? surfaceAt(hand.pos, nearBoxes) : undefined);
      if (feedback.sound) playStep(stepSounds[feedback.sound]);
      if (feedback.pulse) buzz(i, 0.5, 25);
      lastHandTouch[i] = introActive ? false : hand.touching;
    }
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
  // Microphone: only its loudness is read, to open the mouth. Nothing is recorded or sent.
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
    if (mic) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      mic = { stream, context, analyser, samples: new Float32Array(analyser.fftSize) };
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
    // The home page covers the game completely, so after one warm-up picture there is nothing to draw until VR starts.
    if (!inVR && ready && !demoOverride) return;
    if (inVR)
      stepVR(frame, dt);
    else
      stepDemo(time);
    mouth = mouthOpen(mouth, micLoudness(), Math.min(dt, 0.05));
    player.setMouth(mouth);
    player.setHeadVisible(!inVR);
    player.setPose(pose);
    if (!introActive) computer.update(Math.min(dt, 0.1), inVR || demoOverride ? readFingertips() : [null, null]);
    updateIntro();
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
      // In VR the head is hidden from the player's own eyes, but it must be
      // visible in the mirror. Restore the main-view visibility before drawing.
      player.setHeadVisible(true);
      mirror.render(renderer, scene);
      player.setHeadVisible(!inVR);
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
    respawn(state, SPAWN);
    lastHandTouch = [false, false];
    yaw = SPAWN.yaw;
    turnArmed = true;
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
    bootAudio.pause();
    applyAtmosphere(scene);
    container.dataset.phase = "menu";
    options.onSessionChange(false);
    onResize();
  };
  renderer.xr.addEventListener("sessionstart", onStart);
  renderer.xr.addEventListener("sessionend", onEnd);
  if (["localhost", "127.0.0.1"].includes(location.hostname)) {
    window.__gronk = { state, player, mirror, gates, glass, boxesNear, computer, settings, startIntro, updateIntro,
      get introActive() { return introActive; },
      setIntroElapsed(seconds) { introStart = performance.now() - seconds * 1000; },
      stepVR, renderer, scene, rig, camera,
      mirrorTarget: mirror.target, mirrorCamera: mirror.camera,
      get mouth() { return mouth; }, get yaw() { return yaw; },
      setDemo(value) { demoOverride = value; },
    };
  }
  return {
    async enterVR() {
      if (!navigator.xr)
        throw new Error("no-webxr");
      const session = await navigator.xr.requestSession("immersive-vr", {
        optionalFeatures: ["local-floor"]
      });
      await renderer.xr.setSession(session);
    },
    micNeedsPrompt,
    enableMic,
    setColor(color) {
      player.setColor(color);
      computer.setColor(color);
    },
    dispose() {
      window.removeEventListener("resize", onResize);
      renderer.xr.removeEventListener("sessionstart", onStart);
      renderer.xr.removeEventListener("sessionend", onEnd);
      renderer.xr.getSession()?.end().catch(() => {
        return;
      });
      mic?.stream.getTracks().forEach((track) => track.stop());
      void mic?.context.close();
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
