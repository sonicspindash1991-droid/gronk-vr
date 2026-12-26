// Every picture and piece of writing in the map, drawn on canvases. Change the words here.
import * as THREE from "three";

function makeRandom(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
// A small canvas shown with hard pixel edges, like an old monitor.
function pixels(w, h, background, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, w, h); }
  const scratch = document.createElement("canvas");
  scratch.width = w; scratch.height = h;
  const s = scratch.getContext("2d", { willReadFrequently: true });
  // Text without smoothing: every pixel is either on or off.
  const text = (words, x, y, size, color = "#fff", align = "center", font = "'Courier New', 'Droid Sans Mono', monospace") => {
    s.clearRect(0, 0, w, h);
    s.font = `bold ${size}px ${font}`; s.textAlign = align; s.textBaseline = "middle"; s.fillStyle = color;
    s.fillText(words, x, y);
    const image = s.getImageData(0, 0, w, h);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] > 105 ? 255 : 0;
    s.putImageData(image, 0, 0);
    ctx.drawImage(scratch, 0, 0);
  };
  draw(ctx, text, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  return finish(texture);
}
function smooth(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  return finish(new THREE.CanvasTexture(canvas));
}
function finish(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function dottedFrame(ctx, w, h, inset = 5) {
  ctx.fillStyle = "#c9c9c9";
  for (let x = inset; x < w - inset; x += 4) { ctx.fillRect(x, inset, 2, 1); ctx.fillRect(x, h - inset - 1, 2, 1); }
  for (let y = inset; y < h - inset; y += 4) { ctx.fillRect(inset, y, 1, 2); ctx.fillRect(w - inset - 1, y, 1, 2); }
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.fill();
}

const PICTURES = {
  computer: () => pixels(256, 192, "#050607", (ctx, text) => {
    text("GronkOS", 128, 18, 20);
    ctx.fillStyle = "#777"; ctx.fillRect(84, 38, 1, 76);
    ["WELCOME", "MODES", "SHOP", "MAP"].forEach((line, i) => text((i ? " " : ">") + line, 12, 46 + i * 15, 11, i ? "#8d8d8d" : "#fff", "left"));
    text("WELCOME", 170, 48, 17); text("MONKEY", 170, 68, 17, "#ffb347");
    text("GAME MODES: WIP", 170, 90, 11, "#ff9a3c"); text("SHOP: CLOSED", 170, 105, 11, "#ff9a3c");
    ["push off the ground to move", "swing down fast to jump", "touch green buttons for gates"].forEach((line, i) => text(line, 128, 136 + i * 14, 11, i === 1 ? "#ffb347" : "#5dff7a"));
    text("_", 128, 178, 12, "#fff");
  }),
  leaderboard: () => pixels(320, 200, "#0b0e14", (ctx, text) => {
    text("Leaderboard", 20, 22, 20, "#fff", "left");
    ctx.strokeStyle = "#4a5468"; ctx.strokeRect(16.5, 38.5, 287, 142);
    for (let i = 0; i < 8; i++) { text(String(i + 1), 34, 52 + i * 16, 11, "#7f8aa3"); ctx.fillStyle = "#1a2130"; ctx.fillRect(48, 60 + i * 16, 246, 1); }
    text("no scores yet", 170, 110, 14, "#9fb0d0");
  }),
  poll: () => pixels(280, 145, "#101113", (ctx, text, w, h) => {
    dottedFrame(ctx, w, h); text("GRONK POLL", w / 2, 24, 22);
    ctx.fillStyle = "#c9c9c9"; for (let x = 20; x < w - 20; x += 4) ctx.fillRect(x, 40, 2, 1);
    text("NO POLL RIGHT NOW", w / 2, 80, 16); text("check back later", w / 2, 102, 12, "#a5a5a5");
  }),
  rate: () => pixels(220, 168, "#0c0c0d", (ctx, text, w, h) => {
    dottedFrame(ctx, w, h); text("Enjoying GRONK?", w / 2, 26, 19);
    ctx.fillStyle = "#ffc93c"; for (let i = 0; i < 5; i++) star(ctx, 38 + i * 36, 64, 15);
    text("TELL A FRIEND", w / 2, 104, 18); text("IT REALLY HELPS US OUT", w / 2, 122, 11, "#c4c4c4");
    text("more monkeys = more fun", w / 2, 146, 11, "#ff9a3c");
  }),
  closed: () => pixels(170, 72, "#e8b51f", (ctx, text, w, h) => {
    ctx.strokeStyle = "#17150f"; ctx.lineWidth = 3; ctx.strokeRect(4.5, 4.5, w - 9, h - 9);
    text("CLOSED", w / 2, 28, 32, "#17150f"); text("SHOP OPENS LATER", w / 2, 54, 13, "#17150f");
  }),
  yourart: () => pixels(150, 22, "#0c0c0d", (ctx, text, w, h) => text("YOUR ART HERE", w / 2, h / 2 + 1, 15)),
  matrix: () => {
    const random = makeRandom(11);
    const texture = pixels(232, 152, "#000", (ctx, text, w, h) => {
      ctx.font = "bold 7px monospace";
      for (let x = 2; x < w; x += 6) {
        let bright = 0;
        for (let y = 0; y < h; y += 7) {
          if (random() < 0.09) bright = 1; else bright *= 0.86;
          if (bright < 0.12 || random() < 0.2) continue;
          ctx.fillStyle = `rgb(${bright > 0.9 ? 150 : 10},${Math.round(60 + bright * 190)},${bright > 0.9 ? 150 : 50})`;
          ctx.fillRect(x + Math.floor(random() * 2), y, 1 + Math.floor(random() * 3), 1); ctx.fillRect(x + Math.floor(random() * 3), y + 2, 2, 1 + Math.floor(random() * 3));
        }
      }
    });
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  },
  fanart: () => smooth(1536, 564, fanArt)
};
const card = (background, title) => () => pixels(52, 84, background, (ctx, text, w) => {
  text(title, w / 2, 13, 13); ctx.fillStyle = "rgba(255,255,255,.75)";
  for (let y = 28; y < 74; y += 7) ctx.fillRect(8, y, 22 + ((y * 13) % 15), 2);
});
Object.assign(PICTURES, { card_green: card("#1f8a43", "HI!"), card_grey: card("#3a4048", "MAP"), card_pink: card("#b8285f", "TIPS"), card_dark: card("#23262d", "NEWS") });

const cache = new Map();
export function picture(name) {
  if (!cache.has(name)) cache.set(name, PICTURES[name]());
  return cache.get(name);
}
// Glowing podium label.
export function labelTexture(words) {
  return pixels(128, 56, null, (ctx, text, w, h) => text(words, w / 2, h / 2 + 2, 54, "#fff", "center", "Impact, 'Arial Black', 'Roboto Condensed', sans-serif"));
}
// Podium hologram: rows of dots that shrink towards the top.
export function dotTexture() {
  const rows = 10, cell = 16;
  const texture = smooth(cell * 2, cell * rows, (ctx, w, h) => {
    ctx.fillStyle = "#fff";
    for (let row = 0; row < rows; row++) {
      const r = cell * (0.64 - 0.5 * (row / rows)), y = h - (row + 0.5) * cell;
      for (let i = -1; i <= 2; i++) { ctx.beginPath(); ctx.arc((i + (row % 2 ? 0.5 : 0)) * cell + cell / 2, y, r, 0, 7); ctx.fill(); }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

// ---- Fan art: a wall of polaroids with little doodles ----
function monkey(ctx, x, y, s, fur) {
  const dot = (dx, dy, rx, ry, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x + dx * s, y + dy * s, rx * s, ry * s, 0, 0, 7); ctx.fill(); };
  dot(-0.95, 0, 0.3, 0.36, "#c08c6a"); dot(0.95, 0, 0.3, 0.36, "#c08c6a");
  dot(0, 0, 0.95, 1, fur); dot(0, -0.12, 0.66, 0.34, "#d9a883"); dot(0, 0.42, 0.62, 0.42, "#d9a883");
  for (const e of [-0.3, 0.3]) { dot(e, -0.12, 0.17, 0.21, "#fff"); dot(e, -0.09, 0.08, 0.1, "#111"); }
  dot(-0.12, 0.26, 0.05, 0.05, "#333"); dot(0.12, 0.26, 0.05, 0.05, "#333");
  ctx.strokeStyle = "#50231a"; ctx.lineWidth = Math.max(1.5, s * 0.08); ctx.beginPath(); ctx.arc(x, y + s * 0.38, s * 0.3, 0.3, 2.84); ctx.stroke();
}
function fanArt(ctx, w, h) {
  const random = makeRandom(42), furs = ["#2f7cf6", "#ff8a1f", "#e53935", "#35b34a", "#8a56d8", "#6b4a33"];
  ctx.fillStyle = "#3c3f42"; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) { ctx.fillStyle = `rgba(${random() < 0.5 ? "0,0,0" : "255,255,255"},${random() * 0.05})`; ctx.fillRect(random() * w, random() * h, random() * 60, 1 + random() * 3); }
  const scenes = [
    (W, H, f) => { sky("#8fd3ff", "#e8f7ff", W, H); ground("#58b051", W, H); monkey(ctx, W / 2, H * 0.6, H * 0.27, f); },
    (W, H) => { sky("#1b1640", "#ff7a4d", W, H); ctx.fillStyle = "#ffd76a"; ctx.beginPath(); ctx.arc(W * 0.5, H * 0.66, H * 0.2, 0, 7); ctx.fill(); ground("#1a1124", W, H); for (const x of [0.15, 0.32, 0.8]) tree(W * x, H * 0.78, H * 0.45, "#0d0a14"); },
    (W, H, f) => { sky("#0c0d10", "#2a2d33", W, H); ctx.fillStyle = "#e9e9e9"; ctx.font = `bold ${H * 0.3}px Impact, sans-serif`; ctx.textAlign = "center"; ctx.fillText("GRONK", W / 2, H * 0.42); monkey(ctx, W / 2, H * 0.74, H * 0.18, f); },
    (W, H, f, g) => { sky("#ffe08a", "#ffb0a0", W, H); monkey(ctx, W * 0.3, H * 0.56, H * 0.2, f); monkey(ctx, W * 0.7, H * 0.56, H * 0.2, g); ctx.fillStyle = "#e53935"; ctx.font = `${H * 0.22}px sans-serif`; ctx.textAlign = "center"; ctx.fillText("♥", W / 2, H * 0.32); },
    (W, H) => { sky("#6d6a63", "#4d4a45", W, H); for (const [x, y, s] of [[0.2, 0.55, 0.3], [0.52, 0.55, 0.3], [0.36, 0.25, 0.3]]) { const X = W * x, Y = H * y, S = H * s; ctx.fillStyle = "#9c6b3c"; ctx.fillRect(X, Y, S, S); ctx.strokeStyle = "#5e3c1e"; ctx.lineWidth = 4; ctx.strokeRect(X + 2, Y + 2, S - 4, S - 4); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + S, Y + S); ctx.stroke(); } },
    (W, H) => { sky("#f6e6b4", "#f2d37b", W, H); ctx.strokeStyle = "#e7b416"; ctx.lineCap = "round"; ctx.lineWidth = H * 0.17; ctx.beginPath(); ctx.arc(W / 2, H * 0.2, H * 0.44, 0.45, 2.6); ctx.stroke(); ctx.lineCap = "butt"; },
    (W, H, f) => { sky("#12331f", "#2e6b3c", W, H); for (const x of [0.1, 0.35, 0.68, 0.92]) tree(W * x, H * 0.95, H * 0.85, "#0f2417"); monkey(ctx, W * 0.52, H * 0.42, H * 0.17, f); }
  ];
  const sky = (a, b, W, H) => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  const ground = (color, W, H) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(W / 2, H * 1.15, W * 0.8, H * 0.42, 0, 0, 7); ctx.fill(); };
  const tree = (x, y, s, color) => { ctx.fillStyle = color; ctx.fillRect(x - s * 0.04, y - s * 0.5, s * 0.08, s * 0.6); ctx.beginPath(); ctx.arc(x, y - s * 0.6, s * 0.24, 0, 7); ctx.fill(); };
  let index = 0;
  for (let row = 0; row < 3; row++) for (let col = 0; col < 7; col++) {
    const wide = (row * 7 + col * 3) % 5 < 3, W = wide ? 150 : 100, H = 112;
    ctx.save();
    ctx.translate(118 + col * 217 + (random() - 0.5) * 16, 100 + row * 182 + (random() - 0.5) * 10); ctx.rotate((random() - 0.5) * 0.06);
    ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.fillRect(-W / 2 - 7, -H / 2 - 5, W + 22, H + 40);
    ctx.fillStyle = "#ece7dc"; ctx.fillRect(-W / 2 - 10, -H / 2 - 10, W + 20, H + 38);
    ctx.fillStyle = "#555"; ctx.font = "italic 15px 'Comic Neue', cursive"; ctx.textAlign = "center"; ctx.fillText(`gronk #${index + 1}`, 0, H / 2 + 19);
    ctx.beginPath(); ctx.rect(-W / 2, -H / 2, W, H); ctx.clip(); ctx.translate(-W / 2, -H / 2);
    scenes[(index * 3 + row) % scenes.length](W, H, furs[index % 6], furs[(index + 2) % 6]);
    ctx.restore();
    index++;
  }
}
