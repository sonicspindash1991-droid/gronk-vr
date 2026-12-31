import * as THREE3 from "three";
import { TUNING, closestOnBox, createPlayer, respawn, resetHands, stepPlayer } from "./locomotion.js";
import { MAP_BOXES, PLACES, SPAWN, inPvp, placeOf } from "./map.js";
import { Monkey, loadMonkey } from "./monkey.js";
import { applyAtmosphere, buildWorld } from "./world.js";
import { createGates, createGateSounds } from "./gates.js";
import { createGlassSounds } from "./glass.js";
import { careForSound, loadSounds, playSound, soundContext, soundLength, unlockSound, useContext } from "./sound.js";
import { bootProgress, advancePlayer, contactFeedback, createSteps, fingerTargets, mouthOpen, surfaceAt } from "./rules.js";
import { createComputer } from "./computer.js";
import { settings, volume } from "./settings.js";
import assets from "./assets.js";
import { createNet } from "./net.js";
import { NET } from "./netconfig.js";
import { createVoice } from "./voice.js";
import { WALK } from "./walk.js";
import { createSmoother, moved, packPose, unpackPose } from "./netcode.js";
import { BIG, FUR, RICTUS_SIZE, createRictus, loadRictus } from "./rictus.js";
import { createButtons } from "./buttons.js";
import { createPvp } from "./pvp.js";
import { HOLD, follow, heldHand, limpHand, shoulderOf, solve, unpackGrip } from "./hold.js";
import { KINDS, createCorpses } from "./corpse.js";
import { createCorpseHands } from "./corpse_hands.js";
import { createObjects } from "./objects.js";
import { createExplosions } from "./explosion.js";
import { labelTexture } from "./signs.js";
import { KILL } from "./rictus_brain.js";
import { packWounds, surface, unpackWounds, woundPlace } from "./damage.js";
import { createDesktop } from "./desktop.js";
import { createSplash } from "./splash.js";
import { createCountdown } from "./splash_view.js";
import { BITE, heldAt } from "./undertow.js";
import { NECK, VIGIL, createVigil, loadVigil, twistAt } from "./vigil.js";
import { IMPALE, createSplinter, loadSplinter } from "./splinter.js";
import { GONE, createDoorBreaker } from "./door_break.js";
var SMOOTH_TURN = Math.PI / 6; // radians per second for each step of TURN SPEED
var CURL_SPEED = 18;
const RICTUS_FAST = 1.18;                              // how much faster than a gronk Rictus runs on a PC
const SHUFFLE = 1.1;                                   // VR: how fast a gronk without arms gets along, in metres per second
const HIGHER = 1.38, LOWER = 0.72;                     // Rictus hears gronks higher, gronks hear Rictus lower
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
  let rictusNews = false, splinterNews = false;
  const sounds = loadSounds(); // the Play button waits for them
  const monster = loadRictus(), angel = loadVigil(), spiked = loadSplinter();
  const [{ undertow, mirror, gateMeshes, buttonMeshes, glass, keys, sees, makeBarrel, update: updateWorld }, rictus, rictusModel] = await Promise.all([buildWorld(scene, template, monster), createRictus(scene, {
    model: monster,
    gateOpen: (i) => gates.gates[i].open > 0.85,
    onCatch(id) { if (id === net.id) startDying(); }, onState() { rictusNews = true; }
  }), monster]);
  const vigil = createVigil(scene, {
    model: await angel, nav: rictus.nav, gateOpen: (i) => gates.gates[i].open > 0.85,
    onCatch(id) { if (id === net.id) neckGrabbed(); }, onSnap: neckSnapped, onDrop: neckDropped, onChange() { vigilNews = true; }
  });
  const doors = createDoorBreaker(scene, gates, () => place === "main");
  const splinter = createSplinter(scene, {
    model: await spiked, nav: rictus.nav, blood: rictus.blood, gateOpen: (i) => gates.gates[i].open > 0.85,
    onCatch(id) { if (id === net.id) speared(); }, onStab: impaled, onRip: beheaded, onFlick: flicked, onState() { splinterNews = true; },
    onHit: doors.hit, onBreak(i, dir) { if (doors.smash(i, dir)) net.sendEvent("broke", { n: i, d: [dir.x, dir.z].map((v) => Math.round(v * 1000) / 1000) }); }
  });
  const foes = [rictus, vigil, splinter].filter(Boolean);
  const inHands = (id, but = null) => foes.some((m) => m !== but && m.victim?.id === id); // does a monster have this player already?
  if (vigil) MAP_BOXES.push(vigil.box); // after the monsters have learned the map: they do not walk around it
  const playGateSounds = createGateSounds();
  const playGlassSound = createGlassSounds();
  gates.gates.forEach((g, i) => { g.mesh = gateMeshes[i]; });
  const camera = new THREE3.PerspectiveCamera(65, container.clientWidth / Math.max(1, container.clientHeight), 0.08, 170);
  const rig = new THREE3.Group;
  rig.add(camera);
  scene.add(rig);
  // Where the player is ("main", "sandbox" or "splash"), and what they are ("gronk" or "rictus"; Rictus only in SANDBOX).
  let place = "main", form = "gronk", colorNow = options.color;
  const makeBody = (what, color) => (what === "rictus" ? new Monkey(rictusModel, FUR, RICTUS_SIZE) : new Monkey(template, color, undefined, { wounds: true })); // Rictus keeps his own colour
  const bodies = { gronk: makeBody("gronk", options.color), rictus: makeBody("rictus") };
  let player = bodies.gronk;
  scene.add(player.group);
  const buttons = createButtons(buttonMeshes);
  // The computer at spawn: fingertips press its keys (see computer.js).
  const applySettings = () => { mirror.show(settings.mirror); voice.apply(); };
  const computer = createComputer(keys, {
    onColor(hex) { colorNow = hex; bodies.gronk.setColor(hex); net.setColor(hex); },
    onChange: applySettings,
    onPress(hand) { playSound("keyclick.wav", { volume: volume("keys") }); buzz(hand, 0.35, 18); },
    onJoin(code) { net.join(code); },
    onPublic() { net.joinPublic(); },
    onLeave() { net.leave(); },
    voice: () => voice.status()
  });
  const desktop = createDesktop({ canvas: renderer.domElement, computer, gates, buttons, offer: (aim) => (objects.full ? objects : pvp.full ? pvp : corpseHands.full ? corpseHands : null)?.offer(aim) ?? (objects.full || corpseHands.full || pvp.full ? null : pvp.offer(aim) ?? corpseHands.offer(aim) ?? objects.offer(aim)), canStrike: (aim) => pvp.canStrike(aim), onMenu: () => leavePC() }); // playing without a headset
  // ---- Online rooms (net.js): the other players' monkeys ----
  const remotes = new Map(); // id -> { monkey, smoother, pose, form, seen() }
  const remotePose = () => ({ headPos: new THREE3.Vector3, headQuat: new THREE3.Quaternion, hands: [null, null], spare: [emptyHand(), emptyHand()] });
  function dropBody(monkey) {
    scene.remove(monkey.group);
    for (const mesh of monkey.meshes) for (const mat of [mesh.material].flat()) mat.dispose();
  }
  // Where the shoulder, elbow and wrist of somebody are, or null.
  const joints = [new THREE3.Vector3, new THREE3.Vector3, new THREE3.Vector3];
  const jointsOf = ({ monkey, pose }, i) => (pose.hands[i] ? ["upperarm", "lowerarm", "hand"].map((name, k) => joints[k].setFromMatrixPosition(monkey.bones.get(`${name}_${i ? "R" : "L"}`).matrixWorld)) : null);
  function removeRemote(id) {
    const remote = remotes.get(id);
    if (!remote) return;
    dropBody(remote.monkey);
    remotes.delete(id);
    objects.left(id);
  }
  const net = createNet({
    onStatus(status) { computer.setNet(status); },
    onPlayers(list) {
      for (const id of [...remotes.keys()]) if (!list.some((p) => p.id === id)) removeRemote(id);
      for (const { id, color, form: what } of list) {
        let remote = remotes.get(id);
        if (!remote) {
          remote = { monkey: makeBody(what, color), smoother: createSmoother(), pose: remotePose(), color, form: what, seen() { return this.monkey.group.visible; }, surface(point, dir) { return surface(this.monkey, point, dir); }, joints(i) { return jointsOf(this, i); } };
          remote.monkey.group.visible = false; // until their first movement arrives
          scene.add(remote.monkey.group);
          remotes.set(id, remote);
          setTimeout(() => { // once they know who is here
            pvp.introduce();
            objects.introduce();
            const mine = corpses.pack(net.id);
            const { wounds, color: fur } = corpses.all.get(net.id) ?? corpses.all.get(`${net.id}:0`) ?? corpses.all.get(`${net.id}:1`) ?? {};
            if (mine) net.sendEvent("corpse", { ...mine, w: packWounds(wounds), h: fur });
          }, 1500);
        } else {
          if (remote.form !== what) { // became somebody else
            dropBody(remote.monkey);
            remote.form = what; remote.color = color; remote.monkey = makeBody(what, color);
            remote.monkey.group.visible = false;
            scene.add(remote.monkey.group);
          }
          if (remote.color !== color) { remote.color = color; if (what !== "rictus") remote.monkey.setColor(color); }
        }
      }
      voice.setPlayers(list.map((p) => p.id));
    },
    onPose(id, data) {
      const pose = unpackPose(data);
      if (pose) remotes.get(id)?.smoother.push(pose);
    },
    onEvent(name, data, from) {
      if (name === "voice") { void voice.receive(from, data); return; }
      if (["grab", "held", "throw", "loose", "splat", "punch", "hurt", "wounds", "free", "rip", "torn", "arm"].includes(name)) {
        const remote = remotes.get(from), last = remote && pullOf(from); // as it was drawn, before pvp.js forgets it
        pvp.receive(name, data, from);
        const kind = [0, 1, 2].includes(data?.k) ? data.k : 0;
        if (name === "torn" && remote && (data.m === 1 || data.m === 2)) {
          const grips = [0, 1].map((i) => unpackGrip(data.g?.[i])), a = data.a === 0 ? 0 : 1;
          remote.gone = 1.7;
          leave(from, remote, data.c, { mode: data.m, side: data.s < 0 ? -1 : 1, hold: { by: data.by, hands: [a, 1 - a], grips } }, last);
          if (seesIt(remote.pose.headPos)) tear(remote.pose.headPos, remote.pose.headQuat, data.m, kind);
          if (data.by === net.id) for (const hand of [0, 1]) buzz(hand, 1, 350);
        }
        if (name === "splat" && remote && pvp.good(data?.p, 500) && pvp.good(data?.n, 2)) {
          remote.gone = 1.7; // out of sight until they are back at the start
          leave(from, remote, data.c);
          if (place === "sandbox") splat({ x: data.p[0], y: data.p[1], z: data.p[2] }, { x: data.n[0], y: data.n[1], z: data.n[2] }, kind);
        }
        return;
      }
      if (["round", "round?", "sink", "swim", "under"].includes(name)) { if (remotes.has(from)) splash.receive(name, data, from); return; }
      if (name === "obj") { if (data && remotes.has(from)) objects.receive(data, from); return; }
      if (["cgrab", "cfree", "drop", "crip"].includes(name)) { if (Number.isInteger(data?.i) && remotes.has(from)) corpseHands.receive(name, data, from); return; }
      if (name === "corpse") { // somebody died before we came in
        const look = { color: /^#[0-9a-f]{6}$/i.test(data?.h) ? data.h : "#555555", wounds: unpackWounds(data?.w) ?? [] }, old = (a) => (Number.isFinite(a) ? Math.max(0, a) : 0);
        if (Array.isArray(data?.x)) for (const x of data.x.slice(0, 2)) { const i = x?.i === 0 ? 0 : 1; if (!corpses.all.has(`${from}:${i}`)) corpses.addArm(from, i, { ...look, start: x, age: old(x?.a) }); }
        if (!corpses.all.has(from) && Array.isArray(data?.r) && data.r.length && data.r.length <= 3) corpses.add(from, { ...look, losts: Array.isArray(data.o) ? data.r.map((_, i) => [0, 1].map((k) => data.o[i]?.[k] === 1)) : null, kinds: Array.isArray(data.k) && data.k.length === data.r.length && data.k.every((k) => KINDS.includes(k)) ? data.k : data.r.map(() => "whole"), starts: data.r, age: old(data.a), faceless: data.f === 1, twist: data.n === 1 ? twistAt(9) : 0 });
        return;
      }
      if (name === "vigil") { if (from === leader()) vigil?.copy(data); return; }
      if (name === "look") { if (remotes.has(from)) { vigil?.look(from, data?.v === 1, data?.p, data?.c === 1); } return; } // c: they were close
      if (name === "rictus") { if (from === leader()) rictus.brain.copy(data); return; }
      if (name === "splinter") { if (from === leader()) splinter?.brain.copy(data); return; }
      if (name === "broke") { if (from === leader() && gates.gates[data?.n] && Array.isArray(data.d) && data.d.length === 2 && data.d.every((v) => Number.isFinite(v) && Math.abs(v) < 1.1)) doors.smash(data.n, new THREE3.Vector3(data.d[0], 0, data.d[1])); return; }
      if (name === "gate" && gates.gates[data?.n]) setGate(gates.gates[data.n], data.t ? 1 : 0);
      else if (name === "glass" && glass.windows[data?.n] && Array.isArray(data.p) && Array.isArray(data.v) && [...data.p, ...data.v].every(Number.isFinite)) {
        const g = glass.windows[data.n];
        if (g.broken) return;
        glass.smash(g, { x: data.p[0], y: data.p[1], z: data.p[2] }, { x: data.v[0], y: data.v[1], z: data.v[2] });
        wasBroken[data.n] = true;
        playGlassSound({ strong: data.s === true });
      } else if (name === "world" && Array.isArray(data?.g) && Array.isArray(data?.w)) {
        // What a newcomer is told: which gates are open and which windows are already broken.
        gates.gates.forEach((g, i) => { const left = data.b?.[i]; if (Number.isFinite(left) && left > 0) doors.smash(i, null, Math.min(left, GONE), true); else setGate(g, data.g[i] ? 1 : 0); });
        glass.windows.forEach((g, i) => {
          if (!data.w[i] || g.broken) return;
          glass.smash(g, { x: (g.x[0] + g.x[1]) / 2, y: (g.y[0] + g.y[1]) / 2, z: g.z }, { x: 0, y: 0, z: 0 });
          wasBroken[i] = true;
        });
      }
    },
    onNewcomer() { net.sendEvent("world", { g: gates.gates.map((g) => g.target), b: gates.gates.map((g) => Math.ceil(g.broken)), w: glass.windows.map((g) => (g.broken ? 1 : 0)) }); }
  });
  net.setColor(options.color);
  const voice = createVoice({ id: net.id, send(message) { net.sendEvent("voice", message); }, onStatus() { if (computer.page === "VOICE") computer.refresh(); } });
  // A gate somebody else opened or closed.
  function setGate(g, target) {
    if (g.target === target || g.broken) return;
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
      if (!(remote?.smoother.quiet < 5 && (remote.monkey.group.visible || remote.gone > 0))) return null;
      const at = remote.pose.headPos;
      return { at, loud: placeOf(at.x) === place ? 1 : 0, pitch: remote.form === form ? 1 : form === "rictus" ? HIGHER : LOWER };
    });
  }
  function updateRemotes(dt) {
    const victims = foes.filter((m) => m.victim).map((m) => ({ m, victim: m.victim }));
    for (const [id, remote] of remotes) {
      const { monkey, smoother, pose: target } = remote, now = smoother.step(dt), { m: foe = null, victim = null } = victims.find((v) => v.victim.id === id) ?? {}, caught = Boolean(foe);
      remote.gone = caught && victim.eaten ? 0.8 : Math.max(0, (remote.gone ?? 0) - dt); // eaten: out of sight until they are back at the start
      if (caught && victim.eaten && foe === rictus) corpses.remove(id); // died again
      monkey.group.visible = Boolean(now) && smoother.quiet < 5 && !remote.gone; // hide anyone who has gone silent
      if (!monkey.group.visible) continue;
      if (caught) foe.held(victim.time, target.headPos); else target.headPos.fromArray(now.head);
      target.headQuat.fromArray(now.headQ);
      if (caught && foe !== rictus) target.headQuat.slerp(foe.facing(), Math.min(1, victim.time / 0.3));
      now.hands.forEach((hand, i) => {
        if (!hand || remote.lost?.[i]) { target.hands[i] = null; return; }
        const spare = target.spare[i];
        spare.pos.fromArray(hand.pos); spare.quat.fromArray(hand.quat); spare.curls = hand.curls;
        target.hands[i] = spare;
      });
      moveCarried(id, remote, target, dt);
      const sea = place === "splash" ? splash.victim(id) : null;
      if (sea) { // in the hands of Undertow
        target.headPos.copy(sea.pos); target.headQuat.copy(sea.quat);
        target.hands.forEach((h, i) => { if (h) { shoulderOf(i, sea.pos, sea.quat, null, shoulder); limpHand(h, wanted.set(Math.sin(performance.now() / 70 + i * 2) * 0.1 + (i ? 0.1 : -0.1), -0.34, Math.cos(performance.now() / 85 + i) * 0.12).applyQuaternion(sea.quat).add(shoulder), shoulder); } });
      }
      monkey.setMouth(now.mouth);
      monkey.setPose(target);
    }
  }
  // Somebody in the hands of a Rictus, or just thrown by him, is drawn where his hands are, not where the network last said.
  const wanted = new THREE3.Vector3, shift = new THREE3.Vector3, sentTurn = new THREE3.Quaternion, shoulder = new THREE3.Vector3;
  const handsOf = (id) => (id === net.id ? pose : remotes.get(id)?.pose)?.hands;
  const pullOf = (id) => { const c = pvp.carried.get(id), hands = c && handsOf(c.by); return hands ? solve(c, hands).pull : null; };
  function moveCarried(id, remote, target, dt) {
    const c = pvp.carried.get(id), hands = c && handsOf(c.by), now = hands ? solve(c, hands) : null, sent = shift.copy(target.headPos);
    sentTurn.copy(target.headQuat).invert();
    target.pull = null;
    if (now && (now.pos || now.rope >= 0)) {
      remote.shown ??= { pos: target.headPos.clone(), quat: target.headQuat.clone() };
      if (now.pos) { remote.shown.time = (remote.shown.time ?? 0) + dt; follow(now, remote.shown.pos, remote.shown.quat, dt, remote.shown.time, 20); target.headPos.copy(remote.shown.pos); target.headQuat.copy(remote.shown.quat); }
      else { // by one arm: their own game knows best how they swing, as long as the arm can reach
        const { palm, u } = now.ropes[now.rope], long = 0.4 * u + 0.12 + (now.pull?.k ?? 0) * HOLD.RIP_ARM, off = wanted.subVectors(shoulderOf(now.rope, target.headPos, target.headQuat, null, shoulder), palm);
        if (off.length() > long) target.headPos.add(off.setLength(off.length() - long).negate());
        remote.shown.pos.copy(target.headPos); remote.shown.quat.copy(target.headQuat);
      }
      target.pull = now.pull;
      remote.fling = null;
    } else if (remote.fling) { // flies on by itself for a moment, then follows the real one
      const f = remote.fling;
      f.time += dt;
      f.v.y -= 9 * dt; f.p.x += f.v.x * dt; f.p.y = Math.max(0.3, f.p.y + f.v.y * dt); f.p.z += f.v.z * dt;
      const k = Math.min(1, f.time / 0.4);
      target.headPos.lerp(wanted.set(f.p.x, f.p.y, f.p.z), 1 - k * k);
      remote.shown = null;
      if (k >= 1) remote.fling = null;
    } else { remote.shown = null; return; }
    target.hands.forEach((h, i) => { // the hands go along with the body, unless one of them is held
      if (!h) return;
      h.pos.sub(sent).applyQuaternion(sentTurn).applyQuaternion(target.headQuat).add(target.headPos);
      h.quat.premultiply(sentTurn).premultiply(target.headQuat);
      if (now?.arms[i]) { shoulderOf(i, target.headPos, target.headQuat, target.pull, shoulder); limpHand(h, heldHand(shoulder, now.arms[i], wanted), shoulder); }
      else if (target.pull?.mode === 2 && (i ? 1 : -1) === target.pull.side) h.pos.add(wanted.copy(target.pull.v).applyQuaternion(target.headQuat));
    });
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
    if (playing && place === "main" && !dying?.splat && !dying?.keep) prey.push({ id: net.id, x: pose.headPos.x, y: pose.headPos.y, z: pose.headPos.z });
    for (const [id, remote] of remotes) if (remote.monkey.group.visible && placeOf(remote.pose.headPos.x) === "main" && !inHands(id, rictus)) prey.push({ id, x: remote.pose.headPos.x, y: remote.pose.headPos.y, z: remote.pose.headPos.z });
    const lead = leader() === net.id;
    rictus.update(dt, prey, lead, sees(pose.headPos, rictus.self), place === "main");
    rictusClock += dt;
    if (lead && net.others.length && (rictusNews || rictusClock > (rictus.self.state === "idle" ? 0.9 : 0.15))) { rictusClock = 0; net.sendEvent("rictus", rictus.brain.pack()); }
    rictusNews = false;
  }
  // ---- Vigil (vigil.js). The same player's game moves it, but everybody says for themselves whether they see it. ----
  let vigilNews = false, vigilClock = 0, looking = false, close = false, lookClock = 0; // close: near enough to wake it, at any moment of this look
  const seenBy = new THREE3.Frustum, lens = new THREE3.Matrix4, crowd = [];
  // Is any part of it in my picture right now, with nothing in front of it?
  function seeVigil(inVR) {
    const { self } = vigil, eye = pose.headPos;
    if (place !== "main" || introActive || trip || dying || fade > 0.6 || !sees(eye, self) || Math.hypot(self.x - eye.x, self.z - eye.z) > VIGIL.SEEN) return false;
    const view = inVR ? renderer.xr.getCamera() : camera; // in VR: what both eyes see together
    if (!inVR) camera.updateWorldMatrix(true, false);
    lens.copy(view.matrixWorld).invert().premultiply(view.projectionMatrix); seenBy.setFromProjectionMatrix(lens);
    return vigil.inView(seenBy, eye);
  }
  function updateVigil(dt, playing, inVR) {
    if (!vigil) return;
    const now = playing && seeVigil(inVR);
    lookClock += dt;
    const near = now && vigil.near(pose.headPos), came = near && !close;
    if (now && !looking) close = false;
    close ||= near;
    vigil.look(net.id, now, null, near);
    if (now !== looking || came || (now && lookClock > 1.5)) { looking = now; lookClock = 0; if (net.others.length) net.sendEvent("look", { v: now ? 1 : 0, c: close ? 1 : 0, ...(now && { p: vigil.where() }) }); }
    crowd.length = 0;
    if (playing && place === "main" && !dying?.splat && !inHands(net.id, vigil)) crowd.push({ id: net.id, x: pose.headPos.x, y: pose.headPos.y, z: pose.headPos.z });
    for (const [id, remote] of remotes) if ((remote.monkey.group.visible || vigil.victim?.id === id) && placeOf(remote.pose.headPos.x) === "main" && !inHands(id, vigil)) crowd.push({ id, x: remote.pose.headPos.x, y: remote.pose.headPos.y, z: remote.pose.headPos.z });
    const lead = leader() === net.id;
    vigil.update(dt, crowd, lead, place === "main" && sees(pose.headPos, vigil.self), place === "main");
    const c = vigil.victim && corpses.all.get(vigil.victim.id)?.pieces[0]; // still in its hands
    if (c?.pin) { c.pin.pos.copy(vigil.held(vigil.victim.time)); c.twist = twistAt(vigil.victim.time); }
    vigilClock += dt;
    if (lead && net.others.length && (vigilNews || vigilClock > (vigil.self.moving ? 0.08 : 1))) { vigilClock = 0; net.sendEvent("vigil", vigil.pack()); }
    vigilNews = false;
  }
  // ---- Splinter (splinter.js). The same player's game moves him too. ----
  let splinterClock = 0;
  const meat = [];
  function updateSplinter(dt, playing) {
    if (!splinter) return;
    const { self } = splinter;
    meat.length = 0;
    if (playing && place === "main" && (!dying || dying.held === spitted) && !inHands(net.id, splinter)) meat.push({ id: net.id, x: pose.headPos.x, y: pose.headPos.y, z: pose.headPos.z });
    for (const [id, remote] of remotes) if (remote.monkey.group.visible && placeOf(remote.pose.headPos.x) === "main" && !inHands(id, splinter)) meat.push({ id, x: remote.pose.headPos.x, y: remote.pose.headPos.y, z: remote.pose.headPos.z });
    const lead = leader() === net.id;
    splinter.update(dt, meat, lead, place === "main" && sees(pose.headPos, self), place === "main");
    const stuck = corpses.all.get(self.target)?.pieces.find((p) => p.spiked); // on his spike
    if (stuck) if (self.state === "kill") splinter.stuck(stuck.pin.pos, stuck.pin.quat); else flicked(self.target);
    splinterClock += dt;
    if (lead && net.others.length && (splinterNews || splinterClock > (self.state === "idle" ? 0.9 : 0.15))) { splinterClock = 0; net.sendEvent("splinter", splinter.brain.pack()); }
    splinterNews = false;
  }
  // He has me by the throat: I see the spike come up, and then nothing any more.
  const spitted = (t) => splinter.held(Math.min(t, IMPALE.STAB));
  function speared() {
    if (dying || introActive) return;
    const look = tmp.set(0, 0, -1).applyQuaternion(pose.headQuat), turn = Math.atan2(pose.headPos.x - splinter.self.x, pose.headPos.z - splinter.self.z) - Math.atan2(-look.x, -look.z);
    dying = { time: 0, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), turned: 0, bitten: false, script: { BITE: IMPALE.STAB + 0.04, END: IMPALE.BACK }, held: spitted, keep: true };
    for (const hand of [0, 1]) buzz(hand, 0.9, 260);
  }
  const FACE = { part: 0, p: [0, 0.684, 0.142], n: [0, 0.05, -0.999], level: 2.3 }; // the hole he leaves
  function impaled(id) {
    const mine = id === net.id, who = mine ? { monkey: bodies.gronk, color: colorNow, pose, lost: pvp.lost.slice() } : remotes.get(id);
    if (!who || (mine && dying?.held !== spitted)) return;
    if (!mine) who.gone = IMPALE.BACK - IMPALE.STAB + 0.7;
    const pin = { pos: new THREE3.Vector3, quat: new THREE3.Quaternion };
    splinter.stuck(pin.pos, pin.quat);
    corpses.add(id, { color: who.color, wounds: [...(who.monkey.damage?.list ?? []).slice(0, 3), FACE], lost: who.lost, starts: [{ p: pin.pos.toArray(), q: pin.quat.toArray(), v: [0, 0, 0] }], hands: who.pose.hands.map((h) => h && h.pos.clone()) });
    const piece = corpses.all.get(id)?.pieces[0];
    if (piece) Object.assign(piece, { pin, spiked: true });
  }
  const throwPiece = (piece, v, spin) => piece.place(piece.pose.headPos.clone(), piece.pose.headQuat.clone(), v, spin, piece.arms.map((arm) => arm?.now.clone() ?? null));
  const beside = (right, up, ahead) => new THREE3.Vector3(right, up, -ahead).applyAxisAngle(UP2, splinter.self.yaw + Math.PI); // seen from him
  function beheaded(id) { // the body goes, the head stays
    const pin = corpses.all.get(id)?.pieces[0]?.pin;
    if (!pin) return;
    corpses.rip(id, 0, 1, 1, [0, 1]);
    const [rest, head] = corpses.all.get(id).pieces;
    throwPiece(rest, beside(-2.6, 0.4, 0.9), beside(0.5, 0, 3));
    Object.assign(head, { pin, spiked: true });
  }
  function flicked(id) {
    const head = corpses.all.get(id)?.pieces.find((p) => p.spiked);
    if (!head) return;
    head.pin = null; head.spiked = false;
    throwPiece(head, beside(4.2, 1.1, 1.2), beside(2, 5, -7));
  }
  // It has me: I hang in front of its face, its head goes round, my neck breaks, everything goes black.
  function neckGrabbed() {
    if (dying || introActive) return;
    const look = tmp.set(0, 0, -1).applyQuaternion(pose.headQuat), turn = Math.atan2(pose.headPos.x - vigil.self.x, pose.headPos.z - vigil.self.z) - Math.atan2(-look.x, -look.z);
    dying = { time: 0, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), turned: 0, bitten: false, script: { BITE: NECK.BLACK, END: NECK.END }, held: (t) => vigil.held(Math.min(t, NECK.DROP)), keep: true, wrench: [NECK.SNAP, 1.1, 0] };
    for (const hand of [0, 1]) buzz(hand, 0.9, 260);
  }
  // The body stays, with its head the wrong way round.
  function neckSnapped(id) {
    const mine = id === net.id, who = mine ? { monkey: bodies.gronk, color: colorNow, pose, lost: pvp.lost.slice() } : remotes.get(id);
    if (!who || (mine && !dying?.keep)) return;
    if (!mine) who.gone = NECK.END - NECK.SNAP + 0.7;
    const quat = vigil.facing(), pos = vigil.held(NECK.SNAP);
    corpses.add(id, { color: who.color, wounds: who.monkey.damage?.list ?? [], lost: who.lost, starts: [{ p: pos.toArray(), q: quat.toArray(), v: [0, 0, 0] }], hands: who.pose.hands.map((h) => h && h.pos.clone()) });
    const piece = corpses.all.get(id)?.pieces[0];
    if (piece) piece.pin = { pos, quat };
  }
  function neckDropped(id) {
    const piece = corpses.all.get(id)?.pieces[0];
    if (!piece?.pin) return;
    const { pos, quat } = piece.pin;
    piece.pin = null; piece.twist = twistAt(9);
    piece.place(pos.clone(), quat.clone(), new THREE3.Vector3(0, -0.2, 0), new THREE3.Vector3(Math.cos(vigil.self.yaw), 0, -Math.sin(vigil.self.yaw)).multiplyScalar(-1.1), piece.arms.map((arm) => arm?.now.clone() ?? null));
  }
  // Caught: the player is held in front of his face, sees him take a look, then everything goes black. After that, back to the start.
  let dying = null, fade = 0;
  function startDying() {
    if (dying || introActive) return;
    const look = tmp.set(0, 0, -1).applyQuaternion(pose.headQuat), now = Math.atan2(-look.x, -look.z), want = Math.atan2(pose.headPos.x - rictus.self.x, pose.headPos.z - rictus.self.z);
    dying = { time: 0, turn: Math.atan2(Math.sin(want - now), Math.cos(want - now)), turned: 0, bitten: false };
    for (const hand of [0, 1]) buzz(hand, 0.9, 260);
  }
  // Undertow has me: I hang in front of her face, she bites, everything goes black, and I am back in the lobby.
  function pulledUnder(attack) {
    if (dying) return;
    const look = tmp.set(0, 0, -1).applyQuaternion(pose.headQuat), turn = Math.atan2(attack.dir.x, attack.dir.z) - Math.atan2(-look.x, -look.z);
    spot = null;
    dying = { time: 0, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), turned: 0, bitten: false, script: { BITE: BITE.SNAP, END: BITE.END }, held: (t) => heldAt(attack, Math.min(t, BITE.THROW)).pos, water: true };
    for (const hand of [0, 1]) buzz(hand, 1, 300);
  }
  // Thrown into a wall: black at once, then back to the start of SANDBOX.
  const SPLAT = { BLACK: 0.09, END: 1.5 };
  function splat(p, n, kind) {
    void rictus.sounds.play(`basic_kill_${kind + 1}.wav`, p);
    rictus.blood.splash({ x: p.x + n.x * 0.15, y: p.y, z: p.z + n.z * 0.15 }, rictus.nav.floor(p.x + n.x * 0.15, 0, p.z + n.z * 0.15, 6) ?? 0);
    rictus.blood.wall(p, n);
  }
  const under = ({ x, y, z }) => rictus.nav.floor(x, y - 0.4, z, 4) ?? y - 0.5; // the floor below a spot, for blood
  const seesIt = (eyes) => placeOf(eyes.x) === place; // did it happen on the map I am on?
  // Doors stop for nobody. A door that lands on an arm cuts it off; on anything else, it cuts the gronk in half.
  function underDoors(head) {
    for (const { box } of gates.falling) corpses.nudge(box);
    if (!gates.falling.length || place !== "main" || dying || trip || introActive) return;
    const upright = new THREE3.Quaternion().setFromAxisAngle(UP2, lookYaw(pose.headQuat));
    for (const { box, was } of gates.falling) {
      const { centre: c, half: h, min } = box, [along, across] = h.x > h.z ? ["x", "z"] : ["z", "x"], bottom = min.y;
      if (Math.abs(head[along] - c[along]) < h[along] + 0.05 && Math.abs(head[across] - c[across]) < h[across] + 0.13 && bottom < head.y + 0.21 && was > head.y - WALK.EYES) { pvp.crush(); return; }
      for (const i of [0, 1]) {
        const hand = pose.hands[i];
        if (!hand || pvp.lost[i]) continue;
        const from = shoulderOf(i, pose.headPos, upright, null, wanted), a = from[across] - c[across], b = hand.pos[across] - c[across];
        if (a * b > 0 && Math.abs(b) > h[across] + 0.07) continue; // all of it on one side
        const k = a * b < 0 ? a / (a - b) : 1, y = from.y + (hand.pos.y - from.y) * k, at = from[along] + (hand.pos[along] - from[along]) * k;
        if (Math.abs(at - c[along]) < h[along] && bottom < y + 0.09 && was > y - 0.06) pvp.cut(i, upright);
      }
    }
  }
  // An arm came off: less blood than a death, and a higher sound. eyes, turn: the body it came from.
  function tearArm(eyes, turn, arm) {
    const at = shoulderOf(arm, eyes, turn, null, wanted).clone();
    void rictus.sounds.play("basic_kill_2.wav", at, { loud: 0.7, pitch: 1.22 + Math.random() * 0.1 });
    rictus.blood.splash(at, under(at), 0.55);
  }
  // Torn apart: blood where it came off.
  function tear(eyes, turn, mode, kind) {
    const at = wanted.set(0, mode === 1 ? -0.14 : -0.32, 0.1).applyQuaternion(turn).add(eyes).clone(), ground = under(at);
    rictus.sounds.play(`basic_kill_${kind + 1}.wav`, at);
    rictus.blood.splash(at, ground);
    if (mode === 2) rictus.blood.splash({ x: at.x + 0.2, y: at.y, z: at.z }, ground, 0.6);
  }
  // ---- Corpses (corpse.js) ----
  const corpses = createCorpses({ scene, makeBody: (color) => makeBody("gronk", color), handsOf, jointsOf });
  const corpseHands = createCorpseHands({
    corpses, onGrab: (hand) => buzz(hand, 0.75, 90), onPull: shake,
    me: { id: net.id, get pose() { return pose; }, clear, able: () => form === "rictus" && place === "sandbox" && !dying && !introActive && !trip, busy: (hand) => Boolean(pvp.holding?.grips[hand]) || objects.holding(hand), send: (name, data) => net.sendEvent(name, data) },
    onRip({ pose: last }, mode, kind, mine, arm) {
      if (place === "sandbox") mode === 3 ? tearArm(last.headPos, last.headQuat, arm) : tear(last.headPos, last.headQuat, mode, kind);
      if (mine) for (const hand of [0, 1]) buzz(hand, 1, 350);
    }
  });
  // A player died in SANDBOX or under a door: the body stays. start: see corpse() in pvp.js.
  function leave(id, { monkey, color, pose: last, lost }, start, torn = {}, pull = null) {
    if (!start) return;
    const starts = [start];
    if (torn.mode === 1 && pull && Array.isArray(start.p) && Array.isArray(start.q)) { const up = wanted.copy(pull.v).applyQuaternion(sentTurn.fromArray(start.q)); starts.push({ ...start, p: start.p.map((v, i) => v + up.getComponent(i)) }); } // the head was already up there
    corpses.add(id, { color, wounds: monkey.damage?.list ?? [], lost, starts, hands: last.hands.map((h) => h && h.pos.clone()), ...torn });
  }
  // ---- DON'T SPLASH (splash.js) ----
  let spot = null; // where I start again, when that is not the usual place
  const swimmers = new Map(); // the other players, as splash.js wants them
  const splash = createSplash({
    scene, model: undertow, nav: rictus.nav, corpses, say: announce,
    others: { get: (id) => swimmers.get(id), [Symbol.iterator]: () => swimmers[Symbol.iterator]() },
    me: { id: net.id, get head() { return pose.headPos; }, get state() { return state; }, send: (name, data) => net.sendEvent(name, data), order: () => (net.status.state === "ONLINE" ? net.order : [net.id]), caught: pulledUnder,
      warp(to) { if (trip || dying || introActive) return false; trip = { to: place, time: 0, spot: to }; return true; } },
    bitten(id, attack, { pos, quat }) {
      const mine = id === net.id, who = mine ? { monkey: bodies.gronk, color: colorNow, pose, lost: pvp.lost.slice() } : remotes.get(id);
      if (!who) return null;
      if (!mine) who.gone = BITE.END - BITE.SNAP + 0.7; // out of sight until they are back in the lobby
      const list = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
      corpses.add(id, { color: who.color, wounds: who.monkey.damage?.list ?? [], lost: who.lost, starts: [{ p: list(pos), q: list(quat), v: [0, 0, 0] }], hands: who.pose.hands.map((h) => h && h.pos.clone()), faceless: true });
      return corpses.all.get(id) ?? null;
    },
    sound: (name, at, how) => { if (place === "splash") void rictus.sounds.play(name, at, how); }
  });
  function seeSwimmers() {
    for (const id of [...swimmers.keys()]) if (!remotes.has(id)) swimmers.delete(id);
    for (const [id, remote] of remotes) { const known = swimmers.get(id) ?? {}; swimmers.set(id, Object.assign(known, { pose: remote.pose, quiet: remote.smoother.quiet, here: placeOf(remote.pose.headPos.x) === "splash" && remote.pose.headPos.x < 500 })); }
  }
  const countdown = createCountdown(camera);
  // vr: does the player wear a headset? Then the line hangs a little higher, where the lenses are still sharp.
  function updateSplash(dt, vr = false) {
    countdown.update(dt, dying || trip || introActive ? null : splash.left, vr ? 0.46 : Math.tan((camera.fov * Math.PI) / 360) * 1.3 * 0.82);
    if (place !== "splash") return;
    seeSwimmers();
    splash.update(dt, renderer, !dying && !trip && !introActive, front.set(0, 0, -1).applyQuaternion(pose.headQuat));
  }
  const leaveMine = (c, torn, pull) => leave(net.id, { monkey: bodies.gronk, color: colorNow, pose, lost: pvp.lost.slice() }, c, torn, pull);
  function clear(a, b) { return !rictus.nav.hit(a, b, MAP_BOXES); } // nothing in between?
  // ---- Barrels (objects.js) and what happens when a red one goes off ----
  const explosions = createExplosions(scene);
  const objects = createObjects({
    scene, makeBarrel, handsOf,
    me: {
      id: net.id, get pose() { return pose; }, clear, here: () => place === "sandbox",
      able: () => place === "sandbox" && !dying && !introActive && !trip && !pvp.held && !pvp.tip && !pvp.flying,
      busy: (hand) => Boolean(pvp.holding?.grips[hand]) || corpseHands.holding(hand), body: () => ({ pose, size: state.size, vel: state.vel }), main: () => desktop.main, send: (data) => net.sendEvent("obj", data),
      nudge(v) { state.vel = { x: state.vel.x + v.x, y: state.vel.y + v.y, z: state.vel.z + v.z }; for (const hand of [0, 1]) buzz(hand, 0.6, 70); }
    },
    players: () => (function* () { for (const r of remotes.values()) if (r.seen() && placeOf(r.pose.headPos.x) === "sandbox") yield { pose: r.pose, size: r.form === "rictus" ? BIG : 1 }; })(),
    onGrab(hand) { buzz(hand, 0.5, 50); },
    onBoom(p) {
      const here = place === "sandbox";
      explosions.add(p, rictus.nav.floor(p.x, 0, p.z, 6) ?? 0);
      corpses.blast(p);
      if (!here) return;
      void rictus.sounds.play("explode.wav", p, { loud: 0.65, pitch: 0.95 + Math.random() * 0.1 });
      const far = Math.hypot(p.x - pose.headPos.x, p.y - pose.headPos.y, p.z - pose.headPos.z);
      if (far < 10) for (const hand of [0, 1]) buzz(hand, 1 - far / 11, 260);
      pvp.blast(p);
    }
  });
  const pvp = createPvp({
    me: { get state() { return state; }, get pose() { return pose; }, id: net.id, form: () => form, alive: () => !dying && !introActive && !trip && place === "sandbox", send: (name, data) => net.sendEvent(name, data), clear, surface: (point, dir) => surface(bodies.gronk, point, dir), busy: (hand) => objects.holding(hand) || corpseHands.holding(hand) },
    others: remotes, vector: () => new THREE3.Vector3,
    onDeath({ kind, p, n, c, torn }) {
      dying = { time: 0, splat: true };
      for (const hand of [0, 1]) buzz(hand, 1, 400);
      leaveMine(c, torn ? { mode: torn.mode, side: torn.side, hold: torn } : {}, pose.pull);
      if (torn) tear(pose.headPos, pose.headQuat, torn.mode, kind); else splat(p, n, kind);
    },
    onGrab(hand) { buzz(hand, 0.75, 90); },
    onPull: shake,
    onPunch({ id, hand, at, strong }) { // I hit somebody: heard at once, before their game has answered
      thump(at);
      buzz(hand, 1, strong ? 160 : 90);
    },
    onHurt(id, wounds, news) {
      const mine = id === "", monkey = mine ? bodies.gronk : remotes.get(id)?.monkey;
      if (!monkey?.damage) return;
      monkey.damage.set(wounds);
      monkey.damage.lose((mine ? pvp.lost : remotes.get(id).lost) ?? [false, false]);
      if (!news || place !== "sandbox") return;
      const at = woundPlace(monkey, wounds[news.newest]), ground = rictus.nav.floor(at.x, 0, at.z, 6) ?? 0, dead = news.kind >= 0;
      if (news.by !== net.id && news.by !== "boom") thump(at);
      rictus.blood.splash(at, ground, dead ? 1 : news.strong ? 0.3 : 0.16);
      if (dead) {
        void rictus.sounds.play(`basic_kill_${news.kind + 1}.wav`, at);
        const torn = news.mode ? { mode: news.mode } : {}; if (mine) { leaveMine(news.c, torn); dying = { time: 0, splat: true }; } else { leave(id, remotes.get(id), news.c, torn); remotes.get(id).gone = 1.7; }
      }
      if (mine) { for (const hand of [0, 1]) buzz(hand, 1, dead ? 400 : 220); if (!dead) fade = Math.max(fade, 0.6); } // a blink of darkness, which also makes falling over easier on the stomach
    },
    onArm(id, { arm, by, h, g, c }) { // an arm came off, but they live on
      const mine = id === "", who = mine ? { monkey: bodies.gronk, color: colorNow, pose, lost: pvp.lost } : remotes.get(id), grip = unpackGrip(g), eyes = who.pose.headPos.clone(), turn = who.pose.headQuat.clone();
      who.monkey.damage?.lose(who.lost);
      who.pose.hands[arm] = null;
      corpses.addArm(mine ? net.id : id, arm, { color: who.color, wounds: who.monkey.damage?.list ?? [], start: c, hold: grip && { by, grips: [0, 1].map((k) => (k === h ? grip : null)), order: [h], time: 0.4 } });
      if (seesIt(eyes)) tearArm(eyes, turn, arm);
      if (mine || by === net.id) for (const hand of [0, 1]) buzz(hand, 1, 350);
      if (mine) fade = Math.max(fade, 0.5);
    },
    onStand() { resetHands(state); state.history = []; state.wasTouching = false; }
  });
  let shaking = 0; // seconds until the controllers shake again
  // The nearer the rip, the harder and faster both controllers shake. k: 0 to 1.
  function shake(k, hands, dt) {
    if ((shaking -= dt) > 0) return;
    shaking = 0.11 - 0.06 * k;
    for (const hand of hands) buzz(hand, 0.12 + 0.88 * k * k, 30 + 40 * k);
  }
  // The sound of a fist, every time a little different in pitch. The file is very loud by itself.
  function thump(at) { void rictus.sounds.play("punch.wav", at, { loud: 0.5, pitch: 0.94 + Math.random() * 0.12 }); }
  // Held or thrown: the body hangs from the hand that holds it and the arms are limp, whatever the player does. hang: see pvp.js.
  function hangLoose(hang) {
    pose.headQuat.slerp(hang.quat, hang.k);
    pose.pull = hang.pull;
    pose.hands.forEach((hand, i) => { if (hand) limpHand(hand, hang.hands[i], shoulderOf(i, pose.headPos, pose.headQuat, hang.pull, shoulder), hang.k); });
  }
  // How far the eyes are pulled away from the body.
  const stretched = (out) => (pose.pull?.k > 0 && pose.pull.mode !== 3 ? out.copy(pose.pull.v).multiplyScalar(pose.pull.mode === 1 ? 1 : 0.5).applyQuaternion(pose.headQuat) : out.set(0, 0, 0));
  // Knocked over: the body lies on its back with the arms thrown out, whatever the player does. tip: see pvp.js.
  const VIEW = 0.85;                                   // how far the player's own view tips back, in radians. Less than lying flat (1.57), so Rictus stays in sight
  const tilt = new THREE3.Quaternion, flat = new THREE3.Quaternion, side = new THREE3.Vector3, limp = new THREE3.Vector3, limpTurn = new THREE3.Quaternion, axes = [new THREE3.Vector3, new THREE3.Vector3, new THREE3.Vector3], frame3 = new THREE3.Matrix4;
  const tiltBy = (tip, angle) => tilt.setFromAxisAngle(side.set(Math.cos(tip.yaw), 0, -Math.sin(tip.yaw)), angle * tip.k);
  function layDown(tip) {
    flat.setFromAxisAngle(UP2, tip.yaw).premultiply(tilt.setFromAxisAngle(side.set(Math.cos(tip.yaw), 0, -Math.sin(tip.yaw)), Math.PI / 2));
    pose.headQuat.slerp(flat, tip.k);
    const [x, y, z] = axes;
    pose.hands.forEach((hand, i) => {
      if (!hand) return;
      const s = i ? 1 : -1, air = tip.landed ? 0 : 1 - tip.k * 0.6;
      limp.set(s * (0.45 - 0.1 * air), -0.06 - i * 0.14 + 0.1 * air, 0.19 - 0.5 * air).applyQuaternion(pose.headQuat).add(pose.headPos);
      z.set(-s * 0.85, i ? 0.5 : -0.5, 0).normalize(); x.set(0, 0, s); y.crossVectors(z, x); // fingers away from the body, palm up
      limpTurn.setFromRotationMatrix(frame3.makeBasis(x, y, z)).premultiply(pose.headQuat);
      const k = Math.min(1, tip.k * 1.6);
      hand.pos.lerp(limp, k); hand.quat.slerp(limpTurn, k);
      hand.curls = hand.curls.map((c) => c + (0.35 - c) * k);
    });
  }
  function stepDying(dt) {
    dying.time += dt;
    const { BITE: snap, END } = dying.script ?? KILL;
    if (dying.splat) { if (dying.time >= SPLAT.END) { dying = null; fade = 1; toStart(); } return; }
    const k = Math.min(1, dying.time / 0.25);
    yaw += dying.turn * (k - dying.turned); // turn the player towards him
    dying.turned = k;
    if (dying.wrench) { const [at, far, done] = dying.wrench, now = far * Math.min(1, Math.max(0, (dying.time - at) / 0.1)); yaw += now - done; dying.wrench[2] = now; } // my head is turned around
    if (!dying.bitten && dying.time >= snap) { dying.bitten = true; if (!dying.water && !dying.keep) corpses.remove(net.id); for (const hand of [0, 1]) buzz(hand, 1, 350); }
    if (dying.time < END) return;
    dying = null; fade = 1;
    toStart();
  }
  const home = () => spot ?? PLACES[place].spawn;
  // Become a gronk or Rictus.
  function setForm(what) {
    if (form === what) return;
    pvp.reset();
    const before = state.size;
    form = what;
    scene.remove(player.group);
    player = bodies[what];
    scene.add(player.group);
    state.size = what === "rictus" ? BIG : 1; state.fast = what === "rictus" ? RICTUS_FAST : 1;
    resetHands(state);
    lastHead && (state.pos.x += lastHead.x * (before - state.size), state.pos.z += lastHead.z * (before - state.size)); // stay on the same spot in the room
    net.setForm(what);
    fade = Math.max(fade, 0.8);
  }
  // To the other map: fade out, move, fade in.
  let trip = null;
  const FADE_OUT = 0.35;
  function travel(to) { if (!trip && !dying && !introActive) trip = { to, time: 0 }; }
  function stepTrip(dt) {
    if (!trip) return;
    trip.time += dt;
    if (trip.time < FADE_OUT) return;
    const { to, spot: next = null } = trip;
    if (to !== place) setPlace(to);
    spot = next;
    trip = null; fade = 1;
    toStart();
  }
  function setPlace(to) {
    objects.dropAll();
    pvp.reset();
    if (place === "splash" && to !== "splash") splash.leave();
    const arrived = to === "splash" && place !== "splash";
    place = to; spot = null;
    computer.setPlace(to);
    applyAtmosphere(scene, to);
    if (arrived) { seeSwimmers(); splash.enter(); }
    if (to !== "sandbox") setForm("gronk");
  }
  const ACTIONS = { splash: () => travel("splash"), sandbox: () => travel("sandbox"), main: () => travel("main"), "spawn-blue": () => objects.spawn("blue"), "spawn-red": () => objects.spawn("red"), "be-gronk": () => setForm("gronk"), "be-rictus": () => setForm("rictus") };
  // Words in front of the eyes for a moment, in VR and on a PC.
  const banner = new THREE3.Mesh(new THREE3.PlaneGeometry(1, 1), new THREE3.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false }));
  banner.renderOrder = 990; banner.visible = false; banner.position.set(0, 0.34, -1.3);
  camera.add(banner);
  const written = new Map();
  let bannerTime = 0, wasInside = false;
  function announce(words, color) {
    if (!written.has(words)) written.set(words, labelTexture(words, 4));
    const map = written.get(words), high = 0.13;
    banner.material.map = map; banner.material.color.set(color); banner.material.needsUpdate = true;
    banner.scale.set((high * map.image.width) / map.image.height, high, 1);
    bannerTime = 2.4;
  }
  function updateBanner(dt) {
    const inside = place === "sandbox" && !introActive && !dying && !trip && inPvp(pose.headPos);
    if (inside !== wasInside) { if (place === "sandbox" && !dying && !trip && fade < 0.5) announce(inside ? "PVP ZONE" : "SAFE ZONE", inside ? "#ff4133" : "#7dff8a"); wasInside = inside; }
    bannerTime = Math.max(0, bannerTime - dt);
    banner.visible = bannerTime > 0;
    banner.material.opacity = Math.min(1, bannerTime / 0.5);
  }
  function toStart() {
    pvp.reset();
    respawn(state, home());
    if (desktop.on && !starting) desktop.reset();
    steps.reset(desktop.on); // on a PC the hands already rest on the floor
    state.grounded = desktop.on;
    yaw = home().yaw;
    turnArmed = true;
  }
  function updateBlack(dt) {
    if (introActive) return;
    fade = Math.max(0, fade - dt / 0.7);
    blackMat.opacity = dying ? Number(dying.time >= (dying.splat ? SPLAT.BLACK : (dying.script ?? KILL).BITE - 0.03)) : trip ? Math.max(fade, Math.min(1, trip.time / (FADE_OUT - 0.03))) : fade;
    introGroup.visible = blackMat.opacity > 0;
    logoPlane.visible = false;
  }
  computer.setColor(options.color);
  applySettings();
  const fingertips = [new THREE3.Vector3(), new THREE3.Vector3()];
  // The very end of each index finger, as drawn; null while that hand is not tracked.
  const boneTurn = new THREE3.Quaternion;
  const beyond = (bone, far, out) => out.set(0, far, 0).applyQuaternion(bone.getWorldQuaternion(boneTurn)).add(shift.setFromMatrixPosition(bone.matrixWorld));
  const readFingertips = () => fingertips.map((tip, i) => pose.hands[i]
    ? beyond(player.bones.get(`index3_${i === 0 ? "L" : "R"}`), 0.034 * state.size, tip) : null);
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
  let bootSound = null;
  // Two footsteps for each kind of surface: concretestep1.wav, concretestep2.wav, metalstep1.wav...
  const stepSounds = Object.fromEntries(["concrete", "metal", "wood"].map((kind) => [kind, [1, 2].map((n) => `${kind}step${n}.wav`)]));
  const steps = createSteps(); // what counts as a new step: see STEP in rules.js
  // How far a hand is from the nearest thing it could touch.
  const clearance = (pos) => touchable.reduce((least, box) => { const p = closestOnBox(pos, box); return Math.min(least, Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z)); }, Infinity) - TUNING.HAND_RADIUS;
  function playStep(names) {
    playSound(names[Math.floor(Math.random() * names.length)], { volume: volume("steps") });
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
  const BOOT_WAIT = 5; // seconds the start-up sound may take to begin, while the browser is busy starting VR
  function startIntro() {
    introGroup.visible = logoPlane.visible = true;
    blackMat.opacity = 1;
    logoMat.opacity = 1;
    scene.background = new THREE3.Color(0x000000);
    scene.fog = null; // hide fog during intro
    introStart = Infinity; // the logo waits for its sound
    introActive = true;
    container.dataset.phase = "boot";
    bootSound?.stop();
    const mine = bootSound = playSound("bootup.wav", { volume: volume("boot"), late: BOOT_WAIT });
    void mine.started.then(() => { if (introActive && bootSound === mine && introStart === Infinity) introStart = performance.now(); }); // also when it could not play: never get stuck here
  }
  function updateIntro() {
    if (!introActive) return;
    const elapsed = (performance.now() - introStart) / 1000;
    const soundDur = soundLength("bootup.wav") ?? 3.2;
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
  const lookYaw = (turn) => { const { x, z } = front.set(0, 0, -1).applyQuaternion(turn); return Math.atan2(-x, -z); };
  const tmp = new THREE3.Vector3;
  let lastHead = null; // where the headset is in the room, turned with the player
  const pulls = [false, false]; // are the triggers down? [left, right]
  const toWorldAxes = (p) => {
    tmp.set(p.x, p.y, p.z).multiplyScalar(state.size).applyAxisAngle(UP2, yaw);
    return { x: tmp.x, y: tmp.y, z: tmp.z };
  };
  // Only the boxes near the player matter each frame; the list is refreshed as the player moves.
  const NEAR = 4;
  let nearBoxes = MAP_BOXES, touchable = MAP_BOXES; // touchable: the same, with the barrels that lie around
  let nearAt = null;
  function boxesNear(p) {
    if (nearAt && Math.hypot(p.x - nearAt.x, p.y - nearAt.y, p.z - nearAt.z) < 1) return nearBoxes;
    nearAt = { ...p };
    const moving = new Set([...gates.gates.map((g) => g.gate.box), ...glass.boxes, vigil?.box]);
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
    const { lost } = pvp;
    state.arms = 2 - Number(lost[0]) - Number(lost[1]);
    lastHead = new THREE3.Vector3().copy(viewer.transform.position).applyAxisAngle(UP2, yaw);
    const input = { head: toWorldAxes(viewer.transform.position), hands: [null, null] };
    pulls[0] = pulls[1] = false;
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
      pulls[index] = Math.max(pad.buttons[0]?.value ?? 0, pad.buttons[1]?.value ?? 0) > 0.55;
      const blend = Math.min(1, dt * CURL_SPEED);
      const mine = curls[index];
      for (let f = 0;f < 3; f++)
        mine[f] += ((targets[f] ?? 0) - mine[f]) * blend;
      if (index === 0 && !state.arms && state.grounded && !introActive && !dying) { // no arms left: the left stick still lets them shuffle along
        const push = tmp.set(pad.axes[2] ?? 0, 0, pad.axes[3] ?? 0);
        if (push.length() > 0.2) { const { x, z } = push.clampLength(0, 1).multiplyScalar(SHUFFLE).applyAxisAngle(UP2, lookYaw(pose.headQuat)); state.vel.x = x; state.vel.z = z; }
      }
      if (index === 1 && !introActive && !dying && !pvp.tip) {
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
      input.hands[i] = grip && !lost[i] ? toWorldAxes(grip.transform.position) : null;
    }
    const able = !dying && !pvp.tip && !pvp.hang, face = able && !state.arms ? front.set(0, -0.04, -0.12).applyQuaternion(pose.headQuat).add(pose.headPos).clone() : null; // without arms: press buttons with your face
    stepWorld(dt, input, face ? [face, null] : state.hands.map((h) => (h.init && able ? h.pos : null)), (boxes, free) => {
      if (free) advancePlayer(introActive, state, input, boxes, dt, home(), stepPlayer);
      else carryHands(input);
    });
    rig.position.set(state.pos.x, state.pos.y, state.pos.z);
    rig.scale.setScalar(state.size); // for somebody big, the whole room is a bit smaller
    rig.rotation.set(0, yaw, 0);
    yawQuat.setFromAxisAngle(UP2, yaw);
    pose.headPos.set(state.pos.x + input.head.x, state.pos.y + input.head.y, state.pos.z + input.head.z);
    const ho = viewer.transform.orientation;
    pose.headQuat.set(ho.x, ho.y, ho.z, ho.w).premultiply(yawQuat);
    for (let i = 0;i < 2; i++) {
      const grip = grips[i];
      const hand = state.hands[i];
      if (introActive || !grip || !hand.init || lost[i]) {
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
    const tip = pvp.tip, hang = pvp.hang;
    pose.pull = null;
    if (hang && !dying) { hangLoose(hang); rig.position.add(stretched(tmp)); }
    if (tip) { // the whole room tips over around the eyes
      rig.quaternion.copy(yawQuat).premultiply(tiltBy(tip, VIEW));
      rig.position.copy(viewer.transform.position).multiplyScalar(state.size).applyQuaternion(rig.quaternion).negate().add(pose.headPos);
      layDown(tip);
    }
  }
  // The same for a player on a PC: desktop.js stands in for the headset and the controllers.
  function stepPC(dt) {
    desktop.pad();
    if (dying) { stepDying(dt); desktop.caught(dt); }
    if (pvp.tip || pvp.held || splash.swimming) desktop.stunned(dt, Boolean(pvp.tip));
    const { lost } = pvp;
    state.arms = 2 - Number(lost[0]) - Number(lost[1]); desktop.setArms(lost);
    yaw = desktop.look(yaw, dt);
    const input = { head: { x: 0, y: WALK.EYES * state.size, z: 0 }, hands: [null, null] };
    stepWorld(dt, input, introActive || dying || pvp.tip || pvp.hang ? [null, null] : desktop.press(state, yaw, dt), (boxes, free) => {
      if (introActive) return;
      if (free) yaw = desktop.move(state, boxes, dt, yaw, home());
      desktop.head(state, yaw, dt, pose.headPos, pose.headQuat);
      desktop.hands(state, yaw, dt, pose.headPos, boxes, handPoses, objects.full ? "barrel" : pvp.full || corpseHands.full);
      state.hands.forEach((hand, i) => { if (pvp.tip || pvp.hang || lost[i]) hand.touching = false; });
    });
    // A click takes hold of the gronk you look at, the next one throws it.
    const aim = desktop.aim(yaw).clone();
    const fist = !introActive && !dying && desktop.takePunch(form === "rictus" && place === "sandbox" && !pvp.pulling && !corpseHands.pulling, pvp.full || objects.full || corpseHands.full);
    if (fist) pvp.strike(aim, state.vel.x * aim.x + state.vel.y * aim.y + state.vel.z * aim.z, fist.hand);
    if (desktop.takeClick()) {
      const can = objects.full || (corpseHands.full && !pvp.full) ? null : pvp.offer(aim);
      if (can) pulls[1] = can === "grab";
      else if (!pvp.full && (corpseHands.full || (!objects.full && corpseHands.offer(aim)))) corpseHands.click(aim);
      else if (!pvp.full) objects.click(aim);
    }
    if (introActive || dying) {
      desktop.head(state, yaw, 0, pose.headPos, pose.headQuat);
      if (dying) handPoses.forEach((hand, i) => { // arms up, shaking
        const side = i ? 1 : -1, t = dying.time * 24;
        hand.pos.set(side * (0.34 + 0.05 * Math.sin(t + i)), -0.12 + 0.1 * Math.sin(t * 0.9 + i * 2), -0.34).applyQuaternion(pose.headQuat).add(pose.headPos);
        hand.quat.setFromAxisAngle(tmp.set(1, 0, 0), 0.9).premultiply(pose.headQuat);
      });
    }
    for (const i of [0, 1]) pose.hands[i] = introActive || lost[i] ? null : handPoses[i];
    if (!introActive) {
      if (pvp.holding) { if (desktop.pulling === null) corpseHands.pcPull(null); pvp.pcPull(desktop.pulling); if (pvp.pulling) corpseHands.free(); if (!dying) pvp.pcHands(dt, handPoses); }
      else if (corpseHands.full) { corpseHands.pcPull(desktop.pulling); corpseHands.pcHands(dt, handPoses); }
      pvp.update(dt, pulls, aim);
      if (!pvp.full) pulls[1] = false;
      corpseHands.update(dt, null);
      objects.update(dt, null, place === "sandbox");
    }
    const tip = introActive || dying ? null : pvp.tip;
    const hang = introActive || dying ? null : pvp.hang;
    pose.pull = null;
    if (hang) hangLoose(hang);
    if (tip) layDown(tip);
    desktop.view(camera, hang ? stretched(tmp).add(pose.headPos) : pose.headPos, yaw, dt, tip && tiltBy(tip, VIEW));
  }
  // Hands of somebody who does not move by themselves: they just go along.
  function carryHands(input) {
    state.hands.forEach((hand, i) => {
      const h = input.hands[i];
      hand.touching = false; hand.init = Boolean(h);
      if (h) hand.pos = { x: state.pos.x + h.x, y: state.pos.y + h.y, z: state.pos.z + h.z };
    });
  }
  // What happens around a player each frame, headset or not. fingers: hands that can press a button. move(boxes, free): moves the player; free is false while Rictus has them.
  function stepWorld(dt, input, fingers, move) {
    const headNow = () => ({ x: state.pos.x + input.head.x, y: state.pos.y + input.head.y, z: state.pos.z + input.head.z });
    let headAt = headNow();
    if (!introActive) {
      const pressed = gates.update(dt, fingers);
      doors.update(dt);
      underDoors(headAt);
      playGateSounds(pressed);
      // Tell the room about a gate this player just opened or closed.
      gates.gates.forEach((g, i) => {
        if (pressed.pressed && g.target !== gateTargets[i]) net.sendEvent("gate", { n: i, t: g.target });
        gateTargets[i] = g.target;
      });
    }
    if (!introActive) {
      const id = buttons.update(dt, dying || trip ? [] : fingers);
      if (id) { playGateSounds({ pressed: true, moving: null }); for (const hand of [0, 1]) buzz(hand, 0.5, 30); ACTIONS[id]?.(); }
      stepTrip(dt);
      headAt = headNow();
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
    if (dying?.splat) { state.vel = { x: 0, y: 0, z: 0 }; carryHands(input); }
    else if (dying) { // Rictus or Undertow carries the player; walls and gravity do not matter
      const at = dying.held ? dying.held(dying.time) : rictus.held(dying.time);
      state.pos = { x: at.x - input.head.x, y: at.y - input.head.y, z: at.z - input.head.z };
      state.vel = { x: 0, y: 0, z: 0 };
      carryHands(input);
    } else { const walls = boxesNear(headAt), drums = place === "sandbox" ? objects.solids(headAt) : [], near = touchable = drums.length ? [...walls, ...drums] : walls; move(near, introActive || !(splash.float(dt, state, input.head) || pvp.moveMe(dt, input.head, near))); }
    // Every surface vibrates and plays its own step sound, except glass, which only vibrates.
    for (let i = 0; i < 2; i++) {
      const hand = state.hands[i];
      const landing = steps.step(i, hand.touching, hand.pos, dt, () => (hand.init ? clearance(hand.pos) : 0), state.size);
      const feedback = contactFeedback(introActive, landing, landing ? surfaceAt(hand.pos, touchable) : undefined);
      if (feedback.sound && form === "rictus") void rictus.sounds.play("rictus_step.wav", hand.pos, { loud: 0.3, pitch: i ? 0.9 : 1.07 });
      else if (feedback.sound) playStep(stepSounds[feedback.sound]);
      if (feedback.pulse) buzz(i, 0.5, 25);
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
    const context = voice.unlock(); // also without a microphone: others and Rictus can still be heard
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
  const mirrorViewPos = new THREE3.Vector3, front = new THREE3.Vector3;
  const mirrorViewQuat = new THREE3.Quaternion;
  renderer.setAnimationLoop((time, frame) => {
    const dt = last ? (time - last) / 1000 : 1 / 72;
    last = time;
    const inVR = renderer.xr.isPresenting && frame !== undefined;
    if (inVR || desktop.on) careForSound();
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
    if (inVR && !introActive) { pvp.update(dt, pulls); corpseHands.update(Math.min(dt, 0.1), pulls); objects.update(Math.min(dt, 0.1), pulls, place === "sandbox"); }
    if (active && !introActive) sendPose(dt);
    updateRemotes(Math.min(dt, 0.1));
    updateVoices();
    if (!introActive) computer.update(Math.min(dt, 0.1), (inVR || demoOverride) && !dying ? readFingertips() : [null, null]);
    if (active) explosions.update(Math.min(dt, 0.1), place === "sandbox");
    if (active) corpses.update(Math.min(dt, 0.1), pose.headPos, front.set(0, 0, -1).applyQuaternion(inVR ? pose.headQuat : camera.quaternion), (x) => placeOf(x) === place, (piece, hit) => { if (place === "splash") splash.knock(hit); });
    if (active) updateSplash(Math.min(dt, 0.1), inVR);
    if (active || demoOverride) updateRictus(Math.min(dt, 0.1), active && !introActive);
    else rictus.rig.group.visible = false;
    if (active) updateVigil(Math.min(dt, 0.1), !introActive, inVR); else if (vigil) vigil.body.monkey.group.visible = false;
    if (active) updateSplinter(Math.min(dt, 0.1), !introActive); else if (splinter) splinter.body.monkey.group.visible = false;
    updateIntro();
    updateBlack(dt);
    updateBanner(dt);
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
  await sounds;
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
    trip = null; setPlace("main");
    starting = true; toStart(); starting = false;
    dying = null; fade = 0;
    rictus.brain.reset(); vigil?.reset(); splinter?.reset();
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
    dying = trip = null; setPlace("main"); fade = 0;
    corpses.clear(); objects.clear();
    rig.scale.setScalar(1);
    bootSound?.stop();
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
    window.__gronk = { vigil, updateVigil, splinter, doors, splash, updateSplash, get trip() { return trip; }, pvp, corpses, corpseHands, objects, explosions, buttons, travel, setForm, bodies, get place() { return place; }, get form() { return form; }, get player() { return player; }, moveCarried, updateBanner, pulls, desktop, enterPC, leavePC, stepPC, toStart, setYaw(value) { yaw = value; }, rictus, updateRictus, updateBlack, updateRemotes, leader, get dying() { return dying; }, setAudio: useContext, soundContext, net, voice, remotes, pose, sendPose, state, mirror, gates, glass, boxesNear, computer, settings, startIntro, updateIntro,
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
    unlockSound,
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
      mirror.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}


export { createGame, isVRSupported };
