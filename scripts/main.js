import { MONKEY_COLORS } from "./colors.js";
import { createGame, isVRSupported } from "./game.js";
import { change, settings } from "./settings.js";
var container = document.getElementById("game");
var menu = document.getElementById("menu");
var swatches = document.getElementById("swatches");
var notice = document.getElementById("no-vr");
var startButton = document.getElementById("activate-vr");
var color = settings.color ?? MONKEY_COLORS[Math.floor(Math.random() * MONKEY_COLORS.length)].hex;
var game;
try {
 game = await createGame(container, {
  color,
  onColorChange(hex) { color = hex; drawSwatches(); },
  onSessionChange(active) {
    menu.style.display = active ? "none" : "";
  }
});
 startButton.disabled = false;
 startButton.textContent = "Activate VR Mode";
 document.getElementById("loading").hidden = true;
} catch (error) {
 console.error(error);
 document.getElementById("loading").textContent = "The monkey could not load. Refresh to retry; check that all assets were uploaded.";
}
function drawSwatches() {
  swatches.innerHTML = "";
  for (const option of MONKEY_COLORS) {
    const button = document.createElement("button");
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
    };
    swatches.appendChild(button);
  }
}
drawSwatches();
isVRSupported().then((ok) => {
  notice.hidden = ok;
});
var vrSupported = false;
isVRSupported().then((ok) => { vrSupported = ok; });
startButton.onclick = async () => {
  startButton.disabled = true;
  // The microphone only opens the monkey's mouth. If the browser has to ask
  // first, entering VR may need a second press once you have answered.
  const asked = await game.micNeedsPrompt();
  await game.enableMic();
  try {
    await game.enterVR();
    startButton.textContent = "Activate VR Mode";
  } catch {
    if (asked && vrSupported) startButton.textContent = "Press again to enter VR";
    else notice.hidden = false;
  } finally {
    startButton.disabled = false;
  }
};
