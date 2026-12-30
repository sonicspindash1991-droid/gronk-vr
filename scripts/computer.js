// The spawn computer: the picture on its screen, its keys, and what each key does.
// Up/down pick a page, ENTER picks the next line, left/right change it. Choices are kept by settings.js.
import * as THREE from "three";
import { PLACES } from "./map.js";
import { change, resetSettings, settings, step } from "./settings.js";

const VERSION = "GRONK V2";
const LEFT = "\u2190", UP = "\u2191", RIGHT = "\u2192", DOWN = "\u2193";

// ================= Pixel letters: 7 rows of 5 dots, as hex =================
const FONT = {};
for (const entry of `A0E11111F111111 B1E11111E11111E C0E11101010110E D1E11111111111E E1F10101E10101F F1F10101E101010 G0E11101711110F H1111111F111111
I0E04040404040E J0702020202120C K11121418141211 L1010101010101F M111B1515111111 N11111915131111 O0E11111111110E P1E11111E101010 Q0E11111115120D R1E11111E141211
S0F10100E01011E T1F040404040404 U1111111111110E V11111111110A04 W1111111515150A X11110A040A1111 Y1111110A040404 Z1F01020408101F
00E11131519110E 1040C040404040E 20E11010204081F 31F02040201110E 402060A121F0202 51F101E0101110E 60608101E11110E 71F010204080808 80E11110E11110E 90E11110F01020C
:000C0C000C0C00 .00000000000C0C ,000000000C0408 -0000001F000000 +0004041F040400 %18190204081303 /00010204081000 (02040808080402 )08040202020408 =00001F001F0000
_0000000000001F '0C040800000000 !04040404000004 ?0E110102040004 >08040201020408 <02040810080402 ${LEFT}0004081F080400 ${RIGHT}0004021F020400 ${UP}040E1504040404 ${DOWN}04040404150E04`.split(/\s+/)) {
  FONT[entry[0]] = Array.from({ length: 7 }, (_, i) => parseInt(entry.slice(1 + i * 2, 3 + i * 2), 16));
}
const wide = (words, size) => (words.length * 6 - 1) * size;
function write(ctx, words, x, y, color, size = 1, align = "left") {
  words = String(words).toUpperCase();
  let at = Math.round(align === "center" ? x - wide(words, size) / 2 : align === "right" ? x - wide(words, size) : x);
  ctx.fillStyle = color;
  for (const letter of words) {
    const rows = FONT[letter];
    if (rows) rows.forEach((bits, row) => {
      for (let c = 0; c < 5; c++) {
        let run = 0;
        while (c + run < 5 && bits & (16 >> (c + run))) run++;
        if (run) { ctx.fillRect(at + c * size, y + row * size, run * size, size); c += run; }
      }
    });
    at += 6 * size;
  }
}

// ================= Screen =================
const W = 306, H = 200;
const canvas = document.createElement("canvas");
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext("2d");
export const screenTexture = new THREE.CanvasTexture(canvas);
screenTexture.colorSpace = THREE.SRGBColorSpace;
screenTexture.magFilter = THREE.NearestFilter;
screenTexture.anisotropy = 8;

// ================= Keys =================
// Positions on the keyboard base, in metres. x = right, z = towards the player.
const PITCH = 0.088, SIZE = 0.078, TOP = 0.074, BASE = 0.03;
export const KEYS = [];
const key = (id, label, x, row, w = SIZE) => KEYS.push({ id, label, x, z: -0.143 + row * 0.095, w, d: SIZE + 0.004 });
["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].forEach((line, row) => [...line].forEach((letter, i) => key(letter, letter, -0.7 + i * PITCH + row * 0.018, row)));
key("BACK", "<", -0.7 + 10 * PITCH, 0);
key("ENTER", "ENTER", 0.172, 2, 0.166);
key("UP", UP, 0.42, 2); key("LEFT", LEFT, 0.332, 3); key("DOWN", DOWN, 0.42, 3); key("RIGHT", RIGHT, 0.508, 3);
[1, 2, 3].forEach((n) => key(`OPTION${n}`, `OPTION ${n}`, 0.652, n - 1, 0.19));

const placed = ({ pos, yaw, tilt }) => new THREE.Matrix4().compose(new THREE.Vector3(...pos),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt)), new THREE.Vector3(1, 1, 1));
// The computers on the different maps are one and the same: whatever you do on one shows on all of them.
const boards = Object.fromEntries(Object.entries(PLACES).filter(([, { keyboard }]) => keyboard).map(([name, { keyboard }]) => { const m = placed(keyboard); return [name, { place: m, unplace: m.clone().invert() }]; }));

// All keycaps are one mesh and all their labels another; a pressed key moves its own corners.
export function buildKeys(scene, lit, capMaterial) {
  const COLS = 8, CELL = [128, 64], atlas = document.createElement("canvas");
  atlas.width = COLS * CELL[0]; atlas.height = Math.ceil(KEYS.length / COLS) * CELL[1];
  const pen = atlas.getContext("2d");
  const caps = { position: [], normal: [], uv: [] }, labels = { position: [], uv: [] };
  const quad = (list, [a, b, c, d]) => list.push(...a, ...b, ...c, ...a, ...c, ...d);
  KEYS.forEach(({ label, x, z, w, d }, i) => {
    const slope = 0.011, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    const low = [[x0, BASE, z1], [x1, BASE, z1], [x1, BASE, z0], [x0, BASE, z0]];
    const high = [[x0 + slope, TOP, z1 - slope], [x1 - slope, TOP, z1 - slope], [x1 - slope, TOP, z0 + slope], [x0 + slope, TOP, z0 + slope]];
    const faces = [[high, [0, 1, 0]], ...[[0, 0.25, 0.97], [0.97, 0.25, 0], [0, 0.25, -0.97], [-0.97, 0.25, 0]].map((n, k) => [[low[k], low[(k + 1) % 4], high[(k + 1) % 4], high[k]], n])];
    for (const [corners, n] of faces) {
      quad(caps.position, corners);
      for (let k = 0; k < 6; k++) caps.normal.push(...n);
      quad(caps.uv, corners.map(([px, py, pz]) => [px + i * 0.13, pz + py]));
    }
    // label, drawn in its own cell of one shared picture
    const size = label.length === 1 ? 6 : label.length < 6 ? 4 : 2, cx = (i % COLS) * CELL[0], cy = Math.floor(i / COLS) * CELL[1];
    write(pen, label, cx + CELL[0] / 2, cy + Math.round((CELL[1] - 7 * size) / 2), "#ffffff", size, "center");
    const part = label.length === 1 ? 0.5 : 1, lw = Math.min(w - 0.012, 0.066 * part * 2), lh = (lw * CELL[1]) / (CELL[0] * part), y = TOP + 0.0015;
    quad(labels.position, [[x - lw / 2, y, z + lh / 2], [x + lw / 2, y, z + lh / 2], [x + lw / 2, y, z - lh / 2], [x - lw / 2, y, z - lh / 2]]);
    const u0 = (cx + (CELL[0] * (1 - part)) / 2) / atlas.width, u1 = u0 + (CELL[0] * part) / atlas.width, v1 = 1 - cy / atlas.height, v0 = v1 - CELL[1] / atlas.height;
    quad(labels.uv, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  });
  const geometry = ({ position, normal, uv }, place) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    if (normal) g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g.applyMatrix4(place);
  };
  const map = new THREE.CanvasTexture(atlas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const labelMaterial = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const parts = Object.values(boards).flatMap(({ place }) => {
    const capMesh = new THREE.Mesh(lit(geometry(caps, place)), capMaterial), labelMesh = new THREE.Mesh(geometry(labels, place), labelMaterial);
    capMesh.name = "computer-keys"; labelMesh.name = "computer-key-labels";
    scene.add(capMesh, labelMesh);
    const down = new THREE.Vector3(0, -1, 0).transformDirection(place);
    return [[capMesh, 30], [labelMesh, 6]].map(([mesh, count]) => ({ attribute: mesh.geometry.getAttribute("position"), rest: mesh.geometry.getAttribute("position").array.slice(), count, down }));
  });
  // depth: how far key i is pushed in, in metres
  return (i, depth) => {
    for (const { attribute, rest, count, down } of parts) {
      for (let k = i * count; k < (i + 1) * count; k++)
        attribute.setXYZ(k, rest[k * 3] + down.x * depth, rest[k * 3 + 1] + down.y * depth, rest[k * 3 + 2] + down.z * depth);
      attribute.needsUpdate = true;
    }
  };
}

// ================= What the computer does =================
const PAGES = ["CODE", "COLOR", "SETTINGS", "PARTY", "VOICE", "AUDIO"];
const yes = (v) => (v ? "ON" : "OFF");
const percent = (name, size = 10) => ({ value: () => `${settings[name]}%`, change: (d) => step(name, d, size) });
const toggle = (name) => ({ value: () => yes(settings[name]), change: (d) => step(name, d) });
const VR_ROWS = [
  { label: "TURNING", value: () => settings.turning, change: (d) => step("turning", d) },
  { label: () => (settings.turning === "SNAP" ? "SNAP ANGLE" : "TURN SPEED"), value: () => (settings.turning === "SNAP" ? settings.snapAngle : settings.turnSpeed), change: (d) => step(settings.turning === "SNAP" ? "snapAngle" : "turnSpeed", d) },
  { label: "STICK DEADZONE", ...percent("deadzone", 5) },
  { label: "VIBRATION", ...toggle("vibration") }
];
const PC_ROWS = [
  { label: "MOUSE SPEED", value: () => settings.mouse, change: (d) => step("mouse", d) },
  { label: "STICK SPEED", value: () => settings.stick, change: (d) => step("stick", d) },
  { label: "FIELD OF VIEW", value: () => settings.fov, change: (d) => step("fov", d, 5) }
];
const BOTH_ROWS = [
  { label: "MIC MOVES MOUTH", ...toggle("mouth") },
  { label: "MIRROR", ...toggle("mirror") },
  { label: "RESET SETTINGS", value: () => "PRESS", change: resetSettings }
];
let SETTINGS_ROWS = [...VR_ROWS, ...BOTH_ROWS];
const AUDIO_ROWS = [{ label: "ALL SOUND", ...percent("master") }, { label: "HAND STEPS", ...percent("steps") }, { label: "DOORS", ...percent("doors", 5) }, { label: "BREAKING GLASS", ...percent("glass") }, { label: "MONSTER", ...percent("monster") }, { label: "KEY CLICKS", ...percent("keys") }, { label: "START-UP SOUND", ...percent("boot") }];
const VOICE_ROWS = [{ label: "VOICE CHAT", ...toggle("voice") }, { label: "MY MIC", value: () => (settings.mic ? "ON" : "MUTED"), change: (d) => step("mic", d) }, { label: "VOICES", ...percent("voices") }];
const CHANNELS = [["R", "#ff6a4a"], ["G", "#4dff5a"], ["B", "#6a6cff"]];
const ORANGE = "#ffab45", GREEN = "#5dff7a", DIM = "#8d8d8d";

// events: onColor(hex), onChange(), onPress(hand), onJoin(code), onPublic(), onLeave(), voice() -> { mic, connected }
export function createComputer(setKey, events = {}) {
  let page = 0, row = 0, message = "", cursor = true, clock = 0, color = "#ffffff";
  let net = { room: null, state: "SOLO", players: 1 }; // from net.js; stays SOLO where there is no online play (test.html)
  const NET_WORDS = { JOINING: "JOINING...", ONLINE: "YOU ARE IN!", FULL: "THAT ROOM IS FULL", ERROR: "CAN'T CONNECT. TRY AGAIN" };
  let here = "main"; // the map the player is on
  const depth = KEYS.map(() => 0), typed = KEYS.map(() => 0), held = [null, null], ready = [false, false], local = new THREE.Vector3();
  const digits = () => [1, 3, 5].map((i) => Math.round((parseInt(color.slice(i, i + 2), 16) / 255) * 9));

  function rowsPage(rows) {
    rows.forEach((item, i) => {
      const y = 58 + i * 11, on = i === row, label = typeof item.label === "function" ? item.label() : item.label;
      if (on) { ctx.fillStyle = "#3a3a3e"; ctx.fillRect(88, y - 2, 208, 11); write(ctx, ">", 91, y, "#fff"); }
      write(ctx, label, 100, y, ORANGE);
      write(ctx, on ? `${LEFT} ${item.value()} ${RIGHT}` : item.value(), 258, y, "#fff", 1, "center");
    });
    return [`ENTER: NEXT   ${LEFT}${RIGHT}: CHANGE`];
  }
  const draw = {
    CODE() {
      write(ctx, "CURRENT ROOM:", 192, 58, ORANGE, 1, "center"); write(ctx, net.room ?? "SOLO", 192, 68, "#fff", 2, "center");
      write(ctx, "CUSTOM ROOM:", 192, 90, ORANGE, 1, "center");
      write(ctx, settings.code, 192, 101, "#fff", 2, "center");
      if (cursor && settings.code.length < 10) { ctx.fillStyle = "#b5b5b5"; ctx.fillRect(Math.round(192 + (settings.code ? wide(settings.code, 2) / 2 + 3 : -4)), 101, 8, 14); }
      write(ctx, message || NET_WORDS[net.state] || "TYPE A CODE YOUR FRIENDS KNOW", 192, 124, message || NET_WORDS[net.state] ? GREEN : DIM, 1, "center");
      return ["ENTER: JOIN   <: BACKSPACE", "OPTION 1: CLEAR  2: PUBLIC  3: LEAVE"];
    },
    COLOR() {
      digits().forEach((value, i) => {
        const y = 60 + i * 21;
        if (i === row) write(ctx, ">", 118, y, "#fff", 2);
        write(ctx, `${CHANNELS[i][0]}:`, 138, y, CHANNELS[i][1], 2); write(ctx, value, 182, y, "#fff", 2);
      });
      ctx.fillStyle = "#777"; ctx.fillRect(219, 62, 48, 48); ctx.fillStyle = color; ctx.fillRect(221, 64, 44, 44);
      return ["OPTION 1-3: R G B   0-9: VALUE", "ENTER: NEXT COLOR"];
    },
    SETTINGS: () => rowsPage(SETTINGS_ROWS),
    PARTY() {
      write(ctx, "WIP", 192, 66, ORANGE, 3, "center"); write(ctx, "PARTIES NEED ONLINE PLAY.", 192, 98, "#fff", 1, "center"); write(ctx, "COMING LATER!", 192, 110, "#fff", 1, "center");
      return [`${UP}${DOWN}: CHANGE PAGE`];
    },
    VOICE() {
      const hints = rowsPage(VOICE_ROWS), voice = events.voice?.(), others = net.state === "ONLINE" ? net.players - 1 : 0;
      const words = !settings.voice ? "VOICE CHAT IS OFF" : !voice || net.state !== "ONLINE" ? "JOIN A ROOM TO TALK" : !others ? "NOBODY ELSE IS HERE YET" : `CONNECTED TO ${voice.connected} OF ${others}`;
      write(ctx, words, 192, 104, GREEN, 1, "center");
      write(ctx, voice && !voice.mic ? "NO MICROPHONE: YOU CAN ONLY LISTEN" : "VOICES GET QUIETER FAR AWAY", 192, 118, DIM, 1, "center");
      return hints;
    },
    AUDIO: () => rowsPage(AUDIO_ROWS)
  };
  function refresh() {
    ctx.fillStyle = "#050608"; ctx.fillRect(0, 0, W, H);
    write(ctx, "GRONKOS", 154, 10, "#6b6b6b", 3, "center"); write(ctx, "GRONKOS", 152, 8, "#f4f4f4", 3, "center");
    PAGES.forEach((name, i) => write(ctx, (i === page ? ">" : " ") + name, 14, 42 + i * 15, i === page ? "#fff" : DIM));
    ctx.fillStyle = "#777"; ctx.fillRect(80, 38, 2, 98);
    write(ctx, PAGES[page], 192, 38, "#fff", 2, "center");
    const hints = draw[PAGES[page]]();
    const online = net.state === "ONLINE";
    write(ctx, `LOBBY: ${!online ? "SOLO" : /^PUBLIC\d+$/.test(net.room) ? "PUBLIC" : "PRIVATE"}   ROOM: ${online ? "ONLINE" : "OFFLINE"}`, 153, 143, GREEN, 1, "center");
    hints.forEach((line, i) => write(ctx, line, 153, 156 + i * 10, ORANGE, 1, "center"));
    write(ctx, `PLAYERS IN ROOM: ${online ? net.players : 1}`, 153, 178, GREEN, 1, "center"); write(ctx, VERSION, 153, 189, "#fff", 1, "center");
    screenTexture.needsUpdate = true;
  }
  function setChannel(value) {
    const next = digits();
    next[row] = value;
    color = `#${next.map((v) => Math.round((v / 9) * 255).toString(16).padStart(2, "0")).join("")}`;
    change("color", color);
    events.onColor?.(color);
  }
  function press(id) {
    const name = PAGES[page], rows = { SETTINGS: SETTINGS_ROWS, VOICE: VOICE_ROWS, AUDIO: AUDIO_ROWS }[name];
    const side = id === "LEFT" ? -1 : id === "RIGHT" ? 1 : 0;
    message = "";
    if (id === "UP" || id === "DOWN") { page = (page + (id === "UP" ? PAGES.length - 1 : 1)) % PAGES.length; row = 0; }
    else if (rows) {
      if (id === "ENTER") row = (row + 1) % rows.length;
      else if (side) { rows[row].change(side); events.onChange?.(); }
    } else if (name === "COLOR") {
      if (id.startsWith("OPTION")) row = Number(id.at(-1)) - 1;
      else if (id === "ENTER") row = (row + 1) % 3;
      else if (side) setChannel(Math.min(9, Math.max(0, digits()[row] + side)));
      else if (/^\d$/.test(id)) setChannel(Number(id));
    } else if (name === "CODE") {
      if (id === "BACK") change("code", settings.code.slice(0, -1));
      else if (id === "OPTION1") change("code", "");
      else if (id === "OPTION2") events.onPublic?.();
      else if (id === "OPTION3") events.onLeave?.();
      else if (id === "ENTER") {
        if (!settings.code) message = "TYPE A CODE FIRST";
        else if (events.onJoin) events.onJoin(settings.code);
        else message = "NO ONLINE PLAY HERE";
      }
      else if (id.length === 1) change("code", (settings.code + id).slice(0, 10));
    }
    cursor = true;
    refresh();
  }
  // ---- Playing on a PC: the real keyboard presses the keys ----
  function tap(id) {
    const i = KEYS.findIndex((k) => k.id === id);
    if (i < 0) return;
    typed[i] = 0.11; // stays down this long
    press(id);
    events.onPress?.(id === "BACK" || KEYS[i].x > 0 ? 1 : 0);
  }
  // Where a key is in the world; up = how far above it.
  function keySpot(id, target, up = 0) {
    const k = KEYS.find((key) => key.id === id);
    return target.set(k.x, TOP + up, k.z).applyMatrix4(boards[here].place);
  }
  function setPC(on) { SETTINGS_ROWS = [...(on ? PC_ROWS : VR_ROWS), ...BOTH_ROWS]; row = 0; refresh(); }
  // tips: the two fingertips in world space (null when a hand is not tracked).
  function update(dt, tips) {
    tips.forEach((tip, hand) => {
      held[hand] = null;
      if (!tip) { ready[hand] = false; return; }
      local.copy(tip).applyMatrix4(boards[here].unplace);
      if (Math.abs(local.x) > 0.85 || Math.abs(local.z) > 0.3 || local.y > TOP + 0.018) { ready[hand] = true; return; } // lifted: may press again
      if (local.y > TOP + 0.004 || local.y < -0.09) return;
      const i = KEYS.findIndex((k) => Math.abs(local.x - k.x) < k.w / 2 + 0.004 && Math.abs(local.z - k.z) < k.d / 2 + 0.004);
      if (i < 0) return;
      held[hand] = i;
      if (!ready[hand]) return; // one press per tap, even when the finger slides
      ready[hand] = false;
      press(KEYS[i].id);
      events.onPress?.(hand);
    });
    for (let i = 0; i < depth.length; i++) {
      const want = held.includes(i) || typed[i] > 0 ? 0.022 : 0;
      typed[i] -= dt;
      if (depth[i] === want) continue;
      depth[i] = Math.abs(want - depth[i]) < 0.001 ? want : depth[i] + (want - depth[i]) * Math.min(1, dt * 28);
      setKey(i, depth[i]);
    }
    clock += dt;
    if (clock > 0.55) { clock = 0; if (PAGES[page] === "CODE") { cursor = !cursor; refresh(); } }
  }
  return { update, press, refresh, tap, keySpot, setPC, keySide: (id) => (KEYS.find((k) => k.id === id).x < -0.12 ? 0 : 1), setPlace(name) { if (boards[name]) here = name; }, get desk() { return PLACES[here]; }, setColor(hex) { color = hex; refresh(); },
    // Called by the game whenever the room changes: { room, state, players }.
    setNet(status) { net = status; message = ""; refresh(); }, get page() { return PAGES[page]; } };
}
