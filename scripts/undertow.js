// Undertow, the water monster of DON'T SPLASH. For now there is only her statue in the game-mode hall (map.js); the mode does not work yet.
// Her model has the same bones and parts as a gronk, so statue.js can pose her like one. Her textures are inside the model file.
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { prepareModel } from "./monkey.js";
import { retry } from "./retry.js";
import assets from "./assets.js";

export const UNDERTOW_FUR = "#3e5652"; // murky teal

// Returns her model, or null when it could not be loaded: the game can do without it.
export async function loadUndertow() {
  try {
    const manager = new THREE.LoadingManager(), textures = new Promise((done) => { manager.onLoad = manager.onError = done; });
    const model = prepareModel(await retry(() => new FBXLoader(manager).loadAsync(assets["Undertow.fbx"])));
    await textures;
    return model;
  } catch (error) {
    console.warn("Undertow could not be loaded", error);
    return null;
  }
}
