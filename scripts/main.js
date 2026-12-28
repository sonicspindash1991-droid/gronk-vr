// The home page. On a computer: Play (mouse and keyboard), Play in VR when a headset is connected, and Spectate.
// In a headset's own browser: Play, which starts VR.
import { createGame, isVRSupported } from "./game.js";
import { settings } from "./settings.js";

const menu = document.getElementById("menu");
const play = document.getElementById("play");
const vr = document.getElementById("vr");
const note = document.getElementById("note");

// A headset's browser can pretend to be a desktop one, so look for its name as well as for a real mouse.
function isComputer() {
  const agent = navigator.userAgent;
  if (/OculusBrowser|Quest|Pico|Wolvic|VR|Android|iPhone|iPad|Mobile/i.test(agent)) return false;
  if (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) return false; // an iPad asking for desktop pages
  return matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
}
const computer = isComputer();
document.getElementById("spectate").hidden = document.getElementById("pc-keys").hidden = !computer;

function say(words, loud = false) {
  note.textContent = words;
  note.classList.toggle("loud", loud);
  note.hidden = !words;
}
const NO_VR = "Playing needs a VR headset or a computer. Open this page in the Meta Quest Browser or on a PC, and press Play.";

let game;
const vrReady = isVRSupported();
vrReady.then((ok) => { if (!computer && !ok) say(NO_VR); });

const busy = (on) => { play.disabled = vr.disabled = on; };

// The microphone is for voice chat and the monkey's mouth. You can play without it.
async function playPC() {
  game.unlockSound(); // first of all: the browser only allows it right after a press
  busy(true);
  try {
    if (await game.micNeedsPrompt()) say("Your browser is asking about the microphone. Allow it to talk to friends, or block it to play without.", true);
    await game.enableMic();
    say("");
    game.enterPC();
  } finally {
    busy(false);
  }
}
async function playVR() {
  game.unlockSound();
  busy(true);
  const supported = await vrReady;
  try {
    if (!supported) throw new Error("no-webxr");
    // If the browser has to ask about the microphone first, entering VR may need a second press once you have answered.
    const asked = await game.micNeedsPrompt();
    await game.enableMic();
    try {
      await game.enterVR();
      say("");
    } catch (error) {
      if (!asked) throw error;
      say(`Press ${computer ? "Play in VR" : "Play"} once more to go in.`, true);
    }
  } catch {
    say(supported || computer ? `VR did not start. Press ${computer ? "Play in VR" : "Play"} to try again.` : NO_VR, true);
  } finally {
    busy(false);
  }
}
play.onclick = computer ? playPC : playVR;
vr.onclick = playVR;

try {
  game = await createGame(document.getElementById("game"), {
    color: settings.color, // the last one mixed at the computer
    onSessionChange(active) { menu.hidden = active; }
  });
  play.disabled = false;
  play.textContent = "Play";
  vr.hidden = !(computer && await vrReady);
} catch (error) {
  console.error(error);
  play.textContent = "Can't load";
  say("The game could not load. Refresh to try again, and check that all the files were uploaded.", true);
}
