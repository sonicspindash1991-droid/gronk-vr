// Every picture and piece of writing in the map, drawn on canvases. Change the words here.
import * as THREE from "three";
import { retry } from "./retry.js";
import assets from "./assets.js";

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
  const text = (words, x, y, size, color = "#fff", align = "center", font = "'Courier New', 'Droid Sans Mono', monospace", weight = "bold") => {
    s.clearRect(0, 0, w, h);
    s.font = `${weight} ${size}px ${font}`; s.textAlign = align; s.textBaseline = "middle"; s.fillStyle = color;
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
  wip: () => pixels(170, 72, "#e8b51f", (ctx, text, w, h) => {
    ctx.strokeStyle = "#17150f"; ctx.lineWidth = 3; ctx.strokeRect(4.5, 4.5, w - 9, h - 9);
    text("WIP", w / 2, 28, 34, "#17150f"); text("OPENS LATER", w / 2, 54, 13, "#17150f");
  }),
  canteen: () => pixels(170, 42, "#101113", (ctx, text, w, h) => { dottedFrame(ctx, w, h); text("CANTEEN", w / 2, h / 2 + 1, 26); }),
  menu: () => pixels(250, 120, "#0c0c0d", (ctx, text, w, h) => {
    dottedFrame(ctx, w, h); text("MENU", w / 2, 21, 22, "#ffc93c");
    text("TODAY", 22, 48, 15, "#fff", "left"); text("STEW", w - 22, 48, 15, "#8dff5a", "right"); text("TOMORROW", 22, 68, 15, "#fff", "left"); text("STEW", w - 22, 68, 15, "#8dff5a", "right");
    text("do not ask what is in it", w / 2, 97, 12, "#a5a5a5");
  }),
  upper: () => pixels(170, 42, "#101113", (ctx, text, w, h) => { dottedFrame(ctx, w, h); text("UPPER LEVEL", w / 2, h / 2 + 1, 20); }),
  incident: () => pixels(190, 100, "#101113", (ctx, text, w, h) => {
    dottedFrame(ctx, w, h); text("DAYS SINCE THE", w / 2, 20, 14, "#c9c9c9"); text("LAST INCIDENT", w / 2, 36, 14, "#c9c9c9"); text("0", w / 2, 68, 44, "#ff5a48");
  }),
  lower: () => pixels(170, 42, "#101113", (ctx, text, w, h) => { dottedFrame(ctx, w, h); text("LOWER LEVEL", w / 2, h / 2 + 1, 20); })
};
const cache = new Map();
export function picture(name) {
  if (!cache.has(name)) cache.set(name, PICTURES[name]());
  return cache.get(name);
}
// Glowing podium label, as wide as the words need. outline: a dark edge, so it stands out against something of the same colour.
// The letters come from a file of the game, because a headset does not have the fonts of a PC. Wait for headingFont() before drawing with them.
export const HEAVY = "'Archivo Black', Impact, 'Arial Black', sans-serif";
let font = null;
export const headingFont = () => (font ??= retry(() => new FontFace("Archivo Black", `url("${assets["ArchivoBlack.ttf"]}")`).load()).then((face) => { document.fonts.add(face); }).catch((error) => console.warn("Font:", error))); // without it the game still works, in another font
export function labelTexture(words, outline = 0) {
  const weight = "normal"; // it is heavy enough by itself
  const ruler = document.createElement("canvas").getContext("2d");
  ruler.font = `${weight} 54px ${HEAVY}`;
  return pixels(Math.max(128, Math.ceil(ruler.measureText(words).width) + 8) + outline * 2, 56 + outline * 2, null, (ctx, text, w, h) => {
    for (let i = 0; outline && i < 16; i++) text(words, w / 2 + Math.cos(i * Math.PI / 8) * outline, h / 2 + 2 + Math.sin(i * Math.PI / 8) * outline, 54, "#101408", "center", HEAVY, weight);
    text(words, w / 2, h / 2 + 2, 54, "#fff", "center", HEAVY, weight);
  });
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
