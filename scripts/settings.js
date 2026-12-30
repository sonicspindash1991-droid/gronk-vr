// Everything the player can change at the computer. Kept in the browser between visits.
const KEY = "gronk-settings";

export const DEFAULTS = {
  color: "#555555",     // the last colour mixed at the computer. This one is R3 G3 B3
  code: "",             // last room code typed
  turning: "SNAP",      // SNAP, SMOOTH or OFF
  snapAngle: 30,        // degrees per flick
  turnSpeed: 5,         // 1-9, smooth turning only
  deadzone: 25,         // % the stick must move before smooth turning starts
  mouse: 5,             // 1-9, how fast the mouse looks around (PC only)
  stick: 5,             // 1-9, how fast the right stick of a controller looks around (PC only)
  fov: 80,              // how wide the view is, in degrees from top to bottom (PC only)
  vibration: true,
  mouth: true,          // microphone opens the monkey's mouth
  mirror: true,
  voice: true,          // voice chat in online rooms (talking and hearing)
  mic: true,            // false = others cannot hear you
  master: 100, steps: 70, doors: 85, glass: 90, monster: 100, keys: 60, boot: 100, voices: 100   // volumes, %
};
export const CHOICES = { turning: ["SNAP", "SMOOTH", "OFF"], snapAngle: [15, 30, 45, 60, 90] };
const RANGES = { mouse: [1, 9], stick: [1, 9], fov: [60, 100], turnSpeed: [1, 9], deadzone: [5, 60], master: [0, 100], steps: [0, 100], doors: [0, 100], glass: [0, 100], monster: [0, 100], keys: [0, 100], boot: [0, 100], voices: [0, 100] };

// Ignore anything saved that is not a sensible value.
function valid(name, value) {
  // Only colours the computer can mix (0-9 for each of R, G and B). Older versions could save others.
  if (name === "color") return /^#[0-9a-f]{6}$/i.test(value) && [1, 3, 5].every((i) => { const c = parseInt(value.slice(i, i + 2), 16); return c === Math.round((Math.round((c / 255) * 9) / 9) * 255); });
  if (name === "code") return typeof value === "string" && /^[A-Z0-9]{0,10}$/.test(value);
  if (CHOICES[name]) return CHOICES[name].includes(value);
  if (RANGES[name]) return Number.isFinite(value) && value >= RANGES[name][0] && value <= RANGES[name][1];
  return typeof value === typeof DEFAULTS[name];
}
function load() {
  const result = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    for (const name of Object.keys(DEFAULTS)) if (name in saved && valid(name, saved[name])) result[name] = saved[name];
  } catch { /* nothing saved, or storage is blocked */ }
  return result;
}
export const settings = load();

export function change(name, value) {
  if (!valid(name, value)) return;
  settings[name] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* still works until the page closes */ }
}
// Next choice in a list, or a step up or down within the allowed range.
export function step(name, direction, size = 1) {
  if (CHOICES[name]) {
    const list = CHOICES[name], next = list.indexOf(settings[name]) + direction;
    change(name, list[(next + list.length) % list.length]);
  } else if (typeof DEFAULTS[name] === "boolean") change(name, !settings[name]);
  else change(name, Math.min(RANGES[name][1], Math.max(RANGES[name][0], settings[name] + direction * size)));
}
// Back to normal, but keep the colour, the code and the voice choices (nobody should be unmuted by surprise).
const KEPT = ["color", "code", "voice", "mic"];
export function resetSettings() {
  for (const name of Object.keys(DEFAULTS)) if (!KEPT.includes(name)) change(name, DEFAULTS[name]);
}
// A sound's volume, 0-1.
export const volume = (name) => (settings.master / 100) * (settings[name] / 100);
