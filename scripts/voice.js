// Voice chat between the players of one online room.
// Sound goes straight from player to player (WebRTC); it never passes through the room server and is never stored.
// The room (net.js) is only used to introduce two players to each other. Each voice comes from that player's monkey.
import { NET } from "./netconfig.js";
import { settings, volume } from "./settings.js";
import { createPitch } from "./pitch.js";

const HEAR = { refDistance: 1.6, rolloffFactor: 1.1, maxDistance: 60 }; // full loudness up to refDistance metres, then fading
const GATHER_TIME = 1500;   // ms to look for ways to reach the other player before sending what was found
const CONNECT_TIME = 9000;  // ms before an attempt counts as failed
const TRIES = 5;

// Messages: { to, k: "hi" } "I am ready", "offer" and "answer" (n = attempt, s = connection details), "bye".
// Of each pair, the player with the lower id makes the offers, so the two never talk across each other.
export function createVoice({ id, send, onStatus = () => {} }) {
  let context = null, out = null, mic = null, players = [];
  const peers = new Map(); // id -> { pc, n, tries, timer, nodes }
  const offers = (other) => id < other;
  const report = () => onStatus(status());
  const status = () => ({ mic: Boolean(mic), connected: [...peers.values()].filter((p) => p.pc?.connectionState === "connected").length });

  function silence(peer) {
    if (!peer.nodes) return;
    peer.nodes.source.disconnect(); peer.nodes.panner.disconnect(); peer.nodes.changer?.stop();
    peer.nodes.element.srcObject = null;
    peer.nodes = null;
  }
  function hangUp(peer) {
    clearTimeout(peer.timer);
    silence(peer);
    const { pc } = peer;
    peer.pc = null;
    if (pc) { pc.onconnectionstatechange = pc.ontrack = null; pc.close(); }
  }
  function forget(other) {
    const peer = peers.get(other);
    if (!peer) return;
    hangUp(peer);
    peers.delete(other);
  }
  function listen(peer, track) {
    silence(peer);
    if (!context) return;
    const stream = new MediaStream([track]);
    // Chrome only lets a remote voice flow into Web Audio while a (muted) audio element also plays it.
    const element = new Audio();
    element.muted = true; element.srcObject = stream;
    element.play().catch(() => {});
    const source = context.createMediaStreamSource(stream), panner = new PannerNode(context, { panningModel: "HRTF", distanceModel: "inverse", ...HEAR });
    const level = context.createGain();
    source.connect(level).connect(panner).connect(out);
    peer.nodes = { element, source, level, panner, changer: null, pitch: 1 };
  }
  // Higher or lower than their real voice: 1 = unchanged.
  function change(nodes, pitch) {
    if (nodes.pitch === pitch) return;
    nodes.pitch = pitch;
    nodes.source.disconnect(); nodes.changer?.stop();
    nodes.changer = pitch === 1 ? null : createPitch(context, pitch);
    if (nodes.changer) { nodes.source.connect(nodes.changer.input); nodes.changer.output.connect(nodes.level); } else nodes.source.connect(nodes.level);
  }
  function retry(other, peer) {
    hangUp(peer);
    report();
    if (peer.tries >= TRIES) return; // these two networks cannot reach each other
    peer.tries++;
    peer.timer = setTimeout(() => greet(other, peer), 800 * peer.tries);
  }
  // Say we are ready, and try again later if nothing comes of it.
  function greet(other, peer) {
    clearTimeout(peer.timer);
    send({ to: other, k: "hi" });
    peer.timer = setTimeout(() => { if (peer.pc?.connectionState !== "connected") retry(other, peer); }, CONNECT_TIME);
  }
  function connection(other, peer) {
    hangUp(peer);
    const pc = new RTCPeerConnection({ iceServers: NET.ICE_SERVERS });
    peer.pc = pc;
    pc.ontrack = (event) => { if (peer.pc === pc) listen(peer, event.track); };
    pc.onconnectionstatechange = () => {
      if (peer.pc !== pc) return;
      if (pc.connectionState === "connected") { clearTimeout(peer.timer); peer.tries = 0; report(); }
      else if (pc.connectionState === "failed") retry(other, peer);
      else if (pc.connectionState === "disconnected") report(); // often comes back by itself; "failed" follows if not
    };
    peer.timer = setTimeout(() => { if (peer.pc === pc && pc.connectionState !== "connected") retry(other, peer); }, CONNECT_TIME);
    return pc;
  }
  const gathered = (pc) => new Promise((done) => {
    if (pc.iceGatheringState === "complete") return done();
    const timer = setTimeout(done, GATHER_TIME);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(timer); done(); } });
  });
  async function call(other, peer) {
    const pc = connection(other, peer), n = ++peer.n;
    peer.called = performance.now();
    const { sender } = pc.addTransceiver("audio", { direction: "sendrecv" });
    if (mic) await sender.replaceTrack(mic);
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    if (peer.pc === pc) send({ to: other, k: "offer", n, s: pc.localDescription.sdp });
  }
  async function answer(other, peer, n, sdp) {
    const pc = connection(other, peer);
    peer.called = performance.now();
    await pc.setRemoteDescription({ type: "offer", sdp });
    const line = pc.getTransceivers()[0];
    if (!line) throw new Error("no sound in the offer");
    line.direction = "sendrecv";
    if (mic) await line.sender.replaceTrack(mic);
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    if (peer.pc === pc) send({ to: other, k: "answer", n, s: pc.localDescription.sdp });
  }
  // Something from another player. Never trust what arrives.
  async function receive(from, message) {
    if (!settings.voice || !message || message.to !== id || !players.includes(from)) return;
    const peer = peers.get(from), { k, n, s } = message;
    if (!peer) return;
    const details = Number.isInteger(n) && typeof s === "string" && s.length < 30000;
    try {
      if (k === "bye") { hangUp(peer); report(); }
      else if (k === "hi") {
        // They have no connection (any more), so whatever we still hold is dead - unless it was only just started.
        if (peer.pc && performance.now() - peer.called < 3000) return;
        if (offers(from)) await call(from, peer);
        else { hangUp(peer); greet(from, peer); }
      }
      else if (k === "offer" && details && !offers(from)) await answer(from, peer, n, s);
      else if (k === "answer" && details && offers(from) && n === peer.n && peer.pc?.signalingState === "have-local-offer") await peer.pc.setRemoteDescription({ type: "answer", sdp: s });
    } catch (error) {
      console.warn("voice:", error);
      if (peers.get(from) === peer) retry(from, peer);
    }
  }
  // Connect to everybody in the room, let go of everybody who left.
  function match() {
    const wanted = settings.voice ? players : [];
    for (const other of [...peers.keys()]) {
      if (wanted.includes(other)) continue;
      if (players.includes(other)) send({ to: other, k: "bye" }); // voice was switched off here
      forget(other);
    }
    for (const other of wanted) {
      if (peers.has(other)) continue;
      const peer = { pc: null, n: 0, tries: 0, timer: 0, called: -Infinity, nodes: null };
      peers.set(other, peer);
      greet(other, peer);
    }
    report();
  }
  // Follow the choices made at the computer.
  function apply() {
    if (mic) mic.enabled = settings.voice && settings.mic;
    if (out) out.gain.value = volume("voices");
    match();
  }
  const place = (node, x, y, z) => {
    if (node.positionX) { node.positionX.value = x; node.positionY.value = y; node.positionZ.value = z; } else node.setPosition(x, y, z);
  };
  return {
    status, receive, apply,
    // Browsers only allow sound after a press, so call this from the Play button.
    unlock() {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        out = context.createGain();
        out.gain.value = volume("voices");
        out.connect(context.destination);
      }
      void context.resume();
      return context;
    },
    // track: the microphone. A copy is sent, so muting it here does not stop the monkey's mouth.
    setMic(track) {
      mic = track.clone();
      mic.enabled = settings.voice && settings.mic;
      for (const { pc } of peers.values()) void pc?.getTransceivers()[0]?.sender.replaceTrack(mic).catch(() => {});
      report();
    },
    setPlayers(list) { players = list; match(); },
    // Once a frame. head, forward and up: our own ears. where(id): { at: that player's head, or null while unknown, pitch, loud }.
    update(head, forward, up, where) {
      if (!context) return; // Rictus is heard with these ears too, also without other players
      const ears = context.listener;
      place(ears, head.x, head.y, head.z);
      if (ears.forwardX) {
        ears.forwardX.value = forward.x; ears.forwardY.value = forward.y; ears.forwardZ.value = forward.z;
        ears.upX.value = up.x; ears.upY.value = up.y; ears.upZ.value = up.z;
      } else ears.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
      out.gain.value = volume("voices");
      for (const [other, peer] of peers) {
        if (!peer.nodes) continue;
        const { at = null, pitch = 1, loud = 1 } = where(other) ?? {};
        change(peer.nodes, pitch);
        peer.nodes.level.gain.value = loud;
        const from = at ?? head;
        place(peer.nodes.panner, from.x, from.y, from.z);
      }
    },
    close() { players = []; match(); mic?.stop(); void context?.close(); context = null; },
    peers
  };
}
