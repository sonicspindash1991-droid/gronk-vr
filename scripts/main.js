// The home page: Play, Spectate (computers only) and the fur colours.
import { MONKEY_COLORS } from "./colors.js";
import { createGame, isVRSupported } from "./game.js";
import { change, settings } from "./settings.js";

const menu = document.getElementById("menu");
const play = document.getElementById("play");
const spectate = document.getElementById("spectate");
const note = document.getElementById("note");
const swatches = document.getElementById("swatches");

// A headset's browser can pretend to be a desktop one, so look for its name as well as for a real mouse.
function isComputer() {
  const agent = navigator.userAgent;
  if (/OculusBrowser|Quest|Pico|Wolvic|VR|Android|iPhone|iPad|Mobile/i.test(agent)) return false;
  if (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) return false; // an iPad asking for desktop pages
  return matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
}
const computer = isComputer();
spectate.hidden = !computer;

function say(words, loud = false) {
  note.textContent = words;
  note.classList.toggle("loud", loud);
  note.hidden = !words;
}
const NO_VR = computer
  ? "Playing needs a VR headset. On a computer, you can look around with Spectate."
  : "Playing needs a VR headset. Open this page in the Meta Quest Browser and press Play.";

let color = settings.color ?? MONKEY_COLORS[Math.floor(Math.random() * MONKEY_COLORS.length)].hex;
let game;
function drawSwatches() {
  swatches.replaceChildren(...MONKEY_COLORS.map((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch";
    button.title = option.name;
    button.setAttribute("aria-label", option.name);
    button.setAttribute("aria-pressed", String(option.hex === color));
    button.style.backgroundColor = option.hex;
    button.onclick = () => {
      color = option.hex;
      change("color", color);
      game?.setColor(color);
      drawSwatches();
      swatches.querySelector('[aria-pressed="true"]')?.focus();
    };
    return button;
  }));
}
drawSwatches();

const vrReady = isVRSupported();
vrReady.then((ok) => { if (!ok) say(NO_VR); });

play.onclick = async () => {
  play.disabled = true;
  const supported = await vrReady;
  try {
    if (!supported) throw new Error("no-webxr");
    // The microphone is for voice chat and the monkey's mouth. If the browser has to ask
    // first, entering VR may need a second press once you have answered.
    const asked = await game.micNeedsPrompt();
    await game.enableMic();
    try {
      await game.enterVR();
      say("");
    } catch (error) {
      if (!asked) throw error;
      say("Press Play once more to go in.", true);
    }
  } catch {
    say(supported ? "VR did not start. Press Play to try again." : NO_VR, true);
  } finally {
    play.disabled = false;
  }
};

try {
  game = await createGame(document.getElementById("game"), {
    color,
    onColorChange(hex) { color = hex; drawSwatches(); },
    onSessionChange(active) { menu.hidden = active; }
  });
  play.disabled = false;
  play.textContent = "Play";
} catch (error) {
  console.error(error);
  play.textContent = "Can't load";
  say("The game could not load. Refresh to try again, and check that all the files were uploaded.", true);
}
