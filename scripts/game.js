import * as THREE3 from "three";
import { createPlayer, respawn, resetHands, stepPlayer } from "./locomotion.js";
import { MAP_BOXES, QUIET_BOXES, MIRROR_X, SPAWN } from "./map.js";
import { Monkey, loadMonkey } from "./monkey.js";
import { applyAtmosphere, buildWorld } from "./world.js";
import { bootProgress, advancePlayer, contactFeedback, fingerTargets, mouthOpen, touchesQuiet } from "./rules.js";
import assets from "./assets.js";
var SNAP_TURN = Math.PI / 6;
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
  const { mirrorTarget } = buildWorld(scene);
  const camera = new THREE3.PerspectiveCamera(65, container.clientWidth / Math.max(1, container.clientHeight), 0.05, 120);
  const rig = new THREE3.Group;
  rig.add(camera);
  scene.add(rig);
  const player = new Monkey(template, options.color);
  const reflection = new Monkey(template, options.color);
  scene.add(player.group);
  // The reflected character is drawn into a flat wall image, not placed in
  // a second walkable room behind translucent glass.
  const mirrorScene = new THREE3.Scene();
  mirrorScene.background = new THREE3.Color("#68727c");
  mirrorScene.add(new THREE3.HemisphereLight("#eef3ff", "#606060", 2), reflection.group);
  const mirrorCamera = new THREE3.OrthographicCamera(-1.7, 1.7, 1.2, -1.2, 0.05, 30);
  mirrorCamera.position.set(MIRROR_X + 3, 1.2, SPAWN.z);
  mirrorCamera.lookAt(MIRROR_X - 2, 1.2, SPAWN.z);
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
  const stepSounds = [new Audio(assets["concretestep1.wav"]), new Audio(assets["concretestep2.wav"])];
  stepSounds.forEach(a => { a.preload = "auto"; a.volume = 0.7; });
  let lastHandTouch = [false, false];
  function playStep() {
    const s = stepSounds[Math.floor(Math.random() * stepSounds.length)];
    s.currentTime = 0;
    s.play().catch(() => {});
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
        yaw = 0;
        turnArmed = true;
        container.dataset.phase = "playing";
        applyAtmosphere(scene);
      }
    }
  }
  const state = createPlayer(SPAWN);
  let yaw = 0;
  let turnArmed = true;
  let last = 0;
  let ready = false;
  const pose = {
    headPos: new THREE3.Vector3,
    headQuat: new THREE3.Quaternion,
    hands: [null, null]
  };
  const mirrored = {
    headPos: new THREE3.Vector3,
    headQuat: new THREE3.Quaternion,
    hands: [null, null]
  };
  const handPoses = [emptyHand(), emptyHand()];
  const mirrorPoses = [emptyHand(), emptyHand()];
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
  function mirrorPose() {
    mirrored.headPos.copy(pose.headPos);
    mirrored.headPos.x = 2 * MIRROR_X - pose.headPos.x;
    const q = pose.headQuat;
    mirrored.headQuat.set(q.x, -q.y, -q.z, q.w);
    for (let i = 0;i < 2; i++) {
      const source = pose.hands[1 - i] ?? null;
      if (!source) {
        mirrored.hands[i] = null;
        continue;
      }
      const target = mirrorPoses[i];
      target.pos.copy(source.pos);
      target.pos.x = 2 * MIRROR_X - source.pos.x;
      target.quat.set(source.quat.x, -source.quat.y, -source.quat.z, source.quat.w);
      target.curls = source.curls;
      mirrored.hands[i] = target;
    }
    reflection.group.visible = pose.headPos.x > MIRROR_X && Math.abs(pose.headPos.z - SPAWN.z) < 6 && pose.headPos.x < 6;
    reflection.setPose(pose);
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
        if (Math.abs(stick) < 0.3)
          turnArmed = true;
        else if (turnArmed && Math.abs(stick) > 0.7) {
          turnArmed = false;
          const before = input.head;
          yaw -= Math.sign(stick) * SNAP_TURN;
          const after = toWorldAxes(viewer.transform.position);
          state.pos.x += before.x - after.x;
          state.pos.z += before.z - after.z;
          input.head = after;
          resetHands(state);
        }
      }
    }
    for (let i = 0;i < 2; i++) {
      const grip = grips[i];
      input.hands[i] = grip ? toWorldAxes(grip.transform.position) : null;
    }
    advancePlayer(introActive, state, input, MAP_BOXES, dt, SPAWN, stepPlayer);
    // Every surface vibrates and makes the step sound, except blocks marked quiet in map.js.
    for (let i = 0; i < 2; i++) {
      const hand = state.hands[i];
      const feedback = contactFeedback(introActive, hand.touching, lastHandTouch[i], touchesQuiet(hand.pos, QUIET_BOXES));
      if (feedback.sound) playStep();
      if (feedback.pulse) {
        for (const source of frame.session.inputSources) {
          const index = source.handedness === "left" ? 0 : source.handedness === "right" ? 1 : -1;
          if (index !== i) continue;
          const actuator = source.gamepad?.hapticActuators?.[0];
          if (actuator) void actuator.pulse(0.5, 25).catch(() => {});
          else if (source.gamepad?.vibrationActuator) void source.gamepad.vibrationActuator.playEffect("dual-rumble", { duration: 25, strongMagnitude: 0.5, weakMagnitude: 0.5 }).catch(() => {});
        }
      }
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
    if (!mic) return 0;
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
    const angle = 0.6 + Math.sin(t * 0.25) * 0.7;
    camera.position.set(SPAWN.x + Math.sin(angle) * 2.4, 1.0, SPAWN.z - 0.4 - Math.cos(angle) * 2.4);
    camera.lookAt(SPAWN.x, 0.1, SPAWN.z - 0.2);
    pose.headPos.set(SPAWN.x, player.bodyBottom + 0.01 + Math.sin(t * 2) * 0.008, SPAWN.z);
    pose.headQuat.setFromEuler(new THREE3.Euler(0.05, Math.sin(t * 0.8) * 0.25, Math.sin(t * 0.6) * 0.12));
    const left = handPoses[0];
    left.pos.set(SPAWN.x - 0.32, 0.07, SPAWN.z - 0.24);
    left.quat.setFromEuler(new THREE3.Euler(-0.5, 0, 0.2));
    left.curls = [0.6, 0.8, 0.9];
    const right = handPoses[1];
    const wave = Math.sin(t * 5) * 0.35;
    right.pos.set(SPAWN.x + 0.4 + wave * 0.1, 0.85, SPAWN.z - 0.25);
    right.quat.setFromEuler(new THREE3.Euler(1.2, -1.2, wave));
    right.curls = [
      0.5 + 0.5 * Math.sin(t * 2.2),
      0.5 + 0.5 * Math.sin(t * 2.2 + 1.2),
      0.5 + 0.5 * Math.sin(t * 2.2 + 2.4)
    ];
    pose.hands[0] = left;
    pose.hands[1] = right;
  }
  renderer.setAnimationLoop((time, frame) => {
    const dt = last ? (time - last) / 1000 : 1 / 72;
    last = time;
    const inVR = renderer.xr.isPresenting && frame !== undefined;
    if (inVR)
      stepVR(frame, dt);
    else
      stepDemo(time);
    mouth = mouthOpen(mouth, micLoudness(), Math.min(dt, 0.05));
    player.setMouth(mouth);
    reflection.setMouth(mouth);
    player.setHeadVisible(!inVR);
    player.setPose(pose);
    mirrorPose();
    // A fixed front-facing portrait camera keeps the flat image legible.
    const portraitForward = new THREE3.Vector3(0, 0, -1).applyQuaternion(pose.headQuat).setY(0).normalize();
    mirrorCamera.position.copy(pose.headPos).addScaledVector(portraitForward, 3);
    mirrorCamera.position.y = 1.2;
    mirrorCamera.lookAt(pose.headPos.x, 1.2, pose.headPos.z);
    updateIntro();
    const oldTarget = renderer.getRenderTarget();
    const xrEnabled = renderer.xr.enabled;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(mirrorTarget);
    renderer.render(mirrorScene, mirrorCamera);
    renderer.setRenderTarget(oldTarget);
    renderer.xr.enabled = xrEnabled;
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
    yaw = 0;
    turnArmed = true;
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    rig.position.set(SPAWN.x, SPAWN.y, SPAWN.z);
    rig.rotation.set(0, 0, 0);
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
    window.__gronk = { state, player, reflection, startIntro, updateIntro,
      get introActive() { return introActive; },
      setIntroElapsed(seconds) { introStart = performance.now() - seconds * 1000; },
      stepVR, renderer, scene, rig, camera, mirrorScene, mirrorTarget, mirrorCamera,
      get mouth() { return mouth; },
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
      reflection.setColor(color);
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
      mirrorTarget.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}


export { createGame, isVRSupported };
