// Every sound of the game goes through here, except voices (voice.js), which share the same output.
// All files are fetched and unpacked while the game loads, so a sound is always ready the moment it is needed.
// Browsers keep sound switched off until you press something, and may switch it off again for a moment when VR starts:
// care() keeps switching it back on, and a sound that may be late (the start-up one) waits for that instead of being lost.
import { retry } from "./retry.js";
import assets from "./assets.js";

const NAMES = Object.keys(assets).filter((name) => name.endsWith(".wav"));
const PATIENCE = 15000; // ms: loading never holds up the Play button longer than this
const LATE = 0.25;      // seconds a normal sound may come late; after that it no longer fits what you see

let context = null, checked = 0;
const ready = new Map(), loading = new Map(), waiting = new Set();
const running = () => context?.state === "running";

// Unpacking does not need the real output, so it works before anything has been pressed.
const unpacker = () => new OfflineAudioContext(1, 1, 48000);
function fetchSound(name) {
  if (!loading.has(name)) loading.set(name, retry(async () => {
    const answer = await fetch(assets[name]);
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    ready.set(name, await unpacker().decodeAudioData(await answer.arrayBuffer()));
  }).catch((error) => { console.warn("Sound:", error); loading.delete(name); })); // the next time it is needed, it is fetched again
  return loading.get(name);
}
// Resolves when every sound is ready, or when it takes too long.
export const loadSounds = () => Promise.race([Promise.all(NAMES.map(fetchSound)), new Promise((done) => setTimeout(done, PATIENCE))]);

function wake() { if (context && context.state !== "running" && context.state !== "closed") void context.resume().catch(() => {}); }
function flush() { if (running()) for (const start of [...waiting]) start(); }
export function useContext(next) { context = next; context?.addEventListener?.("statechange", () => { flush(); if (!running()) wake(); }); flush(); return context; }
// Call this straight from a press (Play, a key): that is when the browser allows sound.
export function unlockSound() {
  if (!context || context.state === "closed") useContext(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" }));
  wake();
  return context;
}
export const soundContext = () => context;
// Once a frame while playing.
export function careForSound() {
  const now = performance.now();
  if (running() || now - checked < 250) return;
  checked = now;
  wake();
}
if (typeof document !== "undefined") {
  for (const type of ["pointerdown", "pointerup", "keydown", "touchend"]) addEventListener(type, wake, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
}

// at: where it comes from in the world, or left out for "right here". from: skip this many seconds. pitch: 1 = as recorded.
// late: how many seconds it may wait for the file or the browser. Returns { started: promise of true or false, stop() }.
export function playSound(name, { volume = 1, at = null, pitch = 1, from = 0, late = LATE } = {}) {
  let source = null, over = false, tell;
  const started = new Promise((done) => { tell = done; }), asked = performance.now();
  const finish = (worked) => { waiting.delete(start); clearTimeout(timer); if (!over) { over = true; tell(worked); } };
  function start() {
    if (over) return;
    if ((performance.now() - asked) / 1000 > late + 0.05) { finish(false); return; }
    const buffer = ready.get(name);
    if (!buffer || !running()) return; // called again when that changes
    source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer; source.playbackRate.value = pitch; gain.gain.value = volume;
    source.connect(gain);
    let end = gain;
    if (at) end = gain.connect(new PannerNode(context, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 3, rolloffFactor: 1, maxDistance: 80, positionX: at.x, positionY: at.y, positionZ: at.z }));
    end.connect(context.destination);
    source.onended = () => end.disconnect();
    source.start(0, Math.min(from, buffer.duration));
    finish(true);
  }
  const timer = volume > 0 ? setTimeout(() => finish(false), late * 1000 + 60) : 0;
  if (!(volume > 0)) finish(false);
  else {
    waiting.add(start);
    wake();
    start();
    if (!over && !ready.has(name)) void fetchSound(name).then(start);
  }
  return { started, stop() { finish(false); try { source?.stop(); } catch { /* it was over already */ } } };
}
export const soundLength = (name) => ready.get(name)?.duration ?? null;
