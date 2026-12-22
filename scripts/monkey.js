import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD_FIX = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
const GRIP_FIX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

// ---- Feel values you can tune ----
// 1 = the body hangs rigidly under the head (tilts with it), 0 = body always upright.
export const BODY_FOLLOW = 1;
// Arms resize to reach the hand and keep this gentle bend (1 = perfectly straight).
const ARM_STRAIGHTNESS = 0.94;
// Arms never shrink below this share of their modelled length; closer than that, the elbow bends more.
const ARM_MIN_SCALE = 0.5;
// How much of the wrist's twist the forearm takes up (keeps the wrist from pinching).
const FOREARM_TWIST = 0.5;
// Full curl of each finger joint, in radians (knuckle, middle, tip).
const FINGER_CURL = { index: [1.35, 1.5, 1.0], pinkie: [1.35, 1.5, 1.0] };
// 1 = curled fingers come straight down side by side, 0 = they keep the open hand's spread.
const FINGER_STRAIGHTEN = 1;
// Mouth, in head units: how far below the eyes its top edge sits, its half width, and its height when wide open.
const MOUTH_DROP = 0.048, MOUTH_HALF_WIDTH = 0.024, MOUTH_MAX_HEIGHT = 0.04;
// Where each thumb joint points in a fist: [toward fingertips, toward thumb side, toward palm].
const THUMB_FIST = [[0.45, 0.3, 0.85], [0.55, -0.55, 0.6], [0.3, -0.9, 0.25]];

// FBXLoader makes one same-name bone per mesh skin cluster. All meshes must
// follow the OUTERMOST, animated bone, not an arbitrary nested duplicate.
export function prepareModel(model) {
  const bones = new Map();
  model.traverse(node => {
    if (node.isBone && node.parent?.name !== node.name) bones.set(node.name, node);
  });
  for (const name of ["spine", "head", "upperarm_L", "lowerarm_L", "hand_L", "upperarm_R", "lowerarm_R", "hand_R"]) {
    if (!bones.has(name)) throw new Error(`Missing rig bone: ${name}`);
  }
  model.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const old = mesh.skeleton;
    mesh.skeleton = new THREE.Skeleton(old.bones.map(bone => bones.get(bone.name) ?? bone), old.boneInverses.map(m => m.clone()));
    // Keep original bind matrices and weights. Never bind again in a posed frame.
    // FBX can retain thousands of material groups although only one material
    // is used. Collapse those groups to one draw without changing geometry.
    if (Array.isArray(mesh.material) && mesh.material.length === 1) mesh.material = mesh.material[0];
    if (!Array.isArray(mesh.material)) mesh.geometry.clearGroups();
    else {
      // Keep fur/skin materials but collect scattered triangles into one group
      // per material. Only the index order changes; vertex weights stay intact.
      const geometry = mesh.geometry;
      const oldIndex = geometry.index;
      const byMaterial = new Map();
      for (const group of geometry.groups) {
        if (!byMaterial.has(group.materialIndex)) byMaterial.set(group.materialIndex, []);
        const indices = byMaterial.get(group.materialIndex);
        for (let i = group.start; i < group.start + group.count; i++) indices.push(oldIndex ? oldIndex.getX(i) : i);
      }
      const indices = []; geometry.clearGroups();
      for (const [materialIndex, batch] of byMaterial) {
        geometry.addGroup(indices.length, batch.length, materialIndex);
        indices.push(...batch);
      }
      geometry.setIndex(indices);
    }
    mesh.frustumCulled = false;
    mesh.normalizeSkinWeights();
  });
  model.updateMatrixWorld(true);
  return model;
}
export async function loadMonkey(assets) {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(url => {
    const filename = decodeURIComponent(url).split(/[\\/]/).pop();
    return assets[filename] ?? url;
  });
  const model = await new FBXLoader(manager).loadAsync(assets["Gronk_PlayerModel.fbx"]);
  prepareModel(model);
  // Explicit texture loading makes errors block the start button rather than
  // starting with a peach, untextured model while background requests fail.
  const loader = new THREE.TextureLoader();
  const maps = await Promise.all(["Fur_Color.png", "Skin.png", "Eyes.png"].map(name => loader.loadAsync(assets[name])));
  maps.forEach(map => { map.colorSpace = THREE.SRGBColorSpace; });
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const index = mat.name === "Fur_ChangeColor" ? 0 : mat.name === "Skin" ? 1 : 2;
      mat.map = maps[index]; mat.color.set("#ffffff"); mat.needsUpdate = true;
    }
  });
  return model;
}

export class Monkey {
  constructor(template, color) {
    this.group = new THREE.Group();
    this.model = clone(template); // independent skeleton per player and reflection
    this.group.add(this.model);
    this.group.scale.setScalar(1.3); // uniform normalization, once, above the whole rig
    this.bones = new Map(); this.rest = new Map(); this.meshes = []; this.armStretch = new Map();
    this.model.traverse(node => {
      if (node.isBone && node.parent?.name !== node.name) {
        this.bones.set(node.name, node);
        this.rest.set(node.name, { pos: node.position.clone(), quat: node.quaternion.clone() });
      }
      if (node.isMesh) {
        this.meshes.push(node);
        node.material = Array.isArray(node.material) ? node.material.map(m => m.clone()) : node.material.clone();
      }
    });
    // Extend only the original arm vertices along each bind-pose bone axis.
    // This preserves thickness and blended weights without shearing the hands.
    for (const mesh of this.meshes.filter(m => m.name.startsWith("Arm_"))) {
      const count = mesh.skeleton.bones.length;
      const stretches = Array(count).fill(1);
      const origins = [], directions = [];
      for (const inverse of mesh.skeleton.boneInverses) {
        const bind = inverse.clone().invert();
        origins.push(new THREE.Vector3().setFromMatrixPosition(bind));
        directions.push(new THREE.Vector3(0, 1, 0).transformDirection(bind));
      }
      this.armStretch.set(mesh.name, stretches);
      mesh.material.onBeforeCompile = shader => {
        shader.uniforms.armStretch = { value: stretches };
        shader.uniforms.armOrigins = { value: origins };
        shader.uniforms.armDirections = { value: directions };
        shader.vertexShader = `uniform float armStretch[${count}];
uniform vec3 armOrigins[${count}];
uniform vec3 armDirections[${count}];
vec4 extendArm(vec4 p, float index) {
 int i = int(index); vec3 axis = armDirections[i];
 return vec4(p.xyz + axis * dot(p.xyz - armOrigins[i], axis) * (armStretch[i] - 1.0), p.w);
}
` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace("#include <skinning_vertex>", `
          vec4 skinVertex = bindMatrix * vec4(transformed, 1.0);
          vec4 skinned = boneMatX * extendArm(skinVertex, skinIndex.x) * skinWeight.x;
          skinned += boneMatY * extendArm(skinVertex, skinIndex.y) * skinWeight.y;
          skinned += boneMatZ * extendArm(skinVertex, skinIndex.z) * skinWeight.z;
          skinned += boneMatW * extendArm(skinVertex, skinIndex.w) * skinWeight.w;
          transformed = (bindMatrixInverse * skinned).xyz;
        `);
      };
      mesh.material.customProgramCacheKey = () => `gronk-arm-extension-${count}`;
    }
    this.setColor(color);
    this.group.updateMatrixWorld(true);
    const head = this.bones.get("head");
    // The headset sits between the eyes, not at the neck joint.
    const eyes = ["eye_L", "eye_R"].map(name => this.bones.get(name)).filter(Boolean);
    const eyeWorld = new THREE.Vector3();
    if (eyes.length === 2) eyes.forEach(eye => eyeWorld.addScaledVector(eye.getWorldPosition(new THREE.Vector3()), 0.5));
    else head.getWorldPosition(eyeWorld);
    this.eyeLocal = head.worldToLocal(eyeWorld.clone());
    // Distance from the eyes down to the bottom of the body, for the collision ball.
    const torso = this.meshes.find(m => m.name === "Torso");
    this.bodyBottom = torso ? eyeWorld.y - new THREE.Box3().setFromObject(torso).min.y : 0.56;
    // Mouth: a dark shape lying on the face that opens downward with the voice.
    // Its place is measured on the head's surface, so it is never buried inside.
    const faceMeshes = this.meshes.filter(m => ["Head", "Nose"].includes(m.name));
    faceMeshes.forEach(m => m.skeleton?.update());
    const ray = new THREE.Raycaster();
    const back = new THREE.Vector3(0, 0, -1).transformDirection(head.matrixWorld);
    const onFace = drop => {
      const y = this.eyeLocal.y - drop;
      ray.set(head.localToWorld(new THREE.Vector3(0, y, this.eyeLocal.z + 0.3)), back);
      const hit = ray.intersectObjects(faceMeshes, false)[0];
      return hit ? head.worldToLocal(hit.point.clone()) : new THREE.Vector3(0, y, this.eyeLocal.z + 0.03);
    };
    const lip = onFace(MOUTH_DROP), chin = onFace(MOUTH_DROP + MOUTH_MAX_HEIGHT);
    const down = chin.clone().sub(lip).normalize();
    const side = new THREE.Vector3(1, 0, 0);
    const out = side.clone().cross(down).normalize(); if (out.z < 0) out.negate();
    this.mouthPivot = new THREE.Group();
    this.mouthPivot.position.copy(lip);
    this.mouthPivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, down.clone().negate(), out));
    this.mouth = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: "#130609", depthTest: false, depthWrite: false }));
    this.mouth.renderOrder = 5;
    this.mouthPivot.add(this.mouth);
    head.add(this.mouthPivot);
    // Cut the opening out of the face itself. A moving dark oval alone was
    // still hidden by the opaque skin in front of it.
    this.mouthUniforms = {
      mouthFrame: { value: new THREE.Matrix4() },
      mouthHeight: { value: 0 },
      mouthWidth: { value: MOUTH_HALF_WIDTH }
    };
    for (const mesh of faceMeshes) {
      if (mesh.name !== "Head") continue;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        material.onBeforeCompile = shader => {
          Object.assign(shader.uniforms, this.mouthUniforms);
          shader.vertexShader = "varying vec3 mouthWorld;\n" + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>",
            "#include <project_vertex>\nmouthWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
          shader.fragmentShader = "varying vec3 mouthWorld;\nuniform mat4 mouthFrame;\nuniform float mouthHeight;\nuniform float mouthWidth;\n" + shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", `
            #include <clipping_planes_fragment>
            if (mouthHeight > 0.0) {
              vec3 face = (mouthFrame * vec4(mouthWorld, 1.0)).xyz;
              vec2 oval = vec2(face.x / mouthWidth, (face.y + mouthHeight * 0.5) / (mouthHeight * 0.5));
              if (face.z > -0.03 && dot(oval, oval) < 1.0) discard;
            }
          `);
        };
        material.customProgramCacheKey = () => "gronk-mouth-opening-v1";
      }
    }
    this.setMouth(0);
    // Finger motion, worked out once from the hand's own shape so both hands
    // match: fingers all curl around one shared axis (so they never cross),
    // and the thumb folds over them.
    const worldQuat = bone => bone.getWorldQuaternion(new THREE.Quaternion());
    this.fingers = [0, 1].map(i => {
      const suffix = i === 0 ? "L" : "R";
      const handQuat = worldQuat(this.bones.get(`hand_${suffix}`));
      const tips = new THREE.Vector3(0, 1, 0).applyQuaternion(handQuat);
      const thumbSide = new THREE.Vector3(0, 0, 1).applyQuaternion(handQuat);
      const palm = new THREE.Vector3(i === 0 ? 1 : -1, 0, 0).applyQuaternion(handQuat);
      const curlAxis = tips.clone().cross(palm).normalize();
      // Each finger joint: its modelled direction, and the turn that lines
      // it up with the other fingers so they curl straight down, not outward.
      const joints = [];
      for (const finger of ["index", "pinkie"]) for (let joint = 1; joint <= 3; joint++) {
        const bone = this.bones.get(`${finger}${joint}_${suffix}`);
        if (!bone) continue;
        const rest = worldQuat(bone);
        const along = new THREE.Vector3(0, 1, 0).applyQuaternion(rest);
        const straight = along.clone().addScaledVector(curlAxis, -along.dot(curlAxis)).normalize();
        joints.push({ bone, joint, finger: finger === "index" ? 1 : 2, angle: FINGER_CURL[finger][joint - 1], rest,
          restInverse: rest.clone().invert(), straighten: new THREE.Quaternion().setFromUnitVectors(along, straight) });
      }
      const thumb = [];
      const applied = new THREE.Quaternion(); // rotation of the joints before this one
      for (let joint = 1; joint <= 3; joint++) {
        const bone = this.bones.get(`thumb${joint}_${suffix}`);
        if (!bone) continue;
        const [t, s, p] = THUMB_FIST[joint - 1];
        const target = tips.clone().multiplyScalar(t).addScaledVector(thumbSide, s).addScaledVector(palm, p).normalize();
        const boneQuat = worldQuat(bone);
        const along = new THREE.Vector3(0, 1, 0).applyQuaternion(boneQuat);
        const turn = new THREE.Quaternion().setFromUnitVectors(along, target.applyQuaternion(applied.clone().invert()));
        thumb.push({ bone, fist: boneQuat.clone().invert().multiply(turn).multiply(boneQuat) });
        applied.multiply(turn);
      }
      return { joints, thumb, curlAxis };
    });
    this.headVisible = true;
  }
  setColor(color) {
    for (const mesh of this.meshes) for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (mat.name === "Fur_ChangeColor") mat.color.set(color);
    }
  }
  setHeadVisible(visible) { this.headVisible = visible; }
  // 0 = closed, 1 = wide open
  setMouth(open) {
    const amount = Math.max(0, Math.min(1, open));
    const height = MOUTH_MAX_HEIGHT * (0.04 + 0.96 * amount);
    const width = MOUTH_HALF_WIDTH * (0.75 + 0.25 * amount);
    this.mouth.scale.set(width, height / 2, 1);
    this.mouth.position.set(0, -height / 2, 0.002);
    this.mouthUniforms.mouthHeight.value = amount > 0.02 ? height : 0;
    this.mouthUniforms.mouthWidth.value = width;
    this.mouthShown = amount > 0.02;
  }
  setWorldPosition(bone, position) {
    bone.position.copy(bone.parent.worldToLocal(position.clone()));
    bone.updateWorldMatrix(false, true);
  }
  setWorldQuaternion(bone, quat) {
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(quat));
    bone.updateWorldMatrix(false, true);
  }
  // Swing a bone from wherever its parent leaves it to point at the target.
  // Starting from the modelled pose (not from "straight up") keeps the arm
  // from twisting around itself, which is what pinched it flat before.
  aim(bone, target) {
    const direction = target.clone().sub(bone.getWorldPosition(new THREE.Vector3()));
    if (direction.lengthSq() < 1e-8) return;
    direction.normalize();
    const current = bone.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(this.rest.get(bone.name).quat);
    const along = new THREE.Vector3(0, 1, 0).applyQuaternion(current);
    this.setWorldQuaternion(bone, new THREE.Quaternion().setFromUnitVectors(along, direction).multiply(current));
  }
  setPose(pose) {
    // Restore only the canonical joints; no mesh transforms, negative scales,
    // rebinding, or accumulated rotations are applied to skinned geometry.
    for (const [name, bone] of this.bones) {
      const rest = this.rest.get(name); bone.position.copy(rest.pos); bone.quaternion.copy(rest.quat);
    }
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(pose.headQuat);
    const yaw = Math.atan2(-forward.x, -forward.z);
    // The body hangs under the head and tilts with it.
    const body = new THREE.Quaternion().setFromAxisAngle(UP, yaw).slerp(pose.headQuat, BODY_FOLLOW);
    this.group.quaternion.copy(body).multiply(FORWARD_FIX);
    this.group.position.set(0, 0, 0);
    this.group.updateMatrixWorld(true);
    const head = this.bones.get("head");
    this.setWorldQuaternion(head, pose.headQuat.clone().multiply(FORWARD_FIX));
    // Put the eyes, not the neck, exactly where the headset is.
    const eyesNow = head.localToWorld(this.eyeLocal.clone()); // measured before the body is moved
    this.group.position.copy(pose.headPos).sub(eyesNow);
    this.group.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const suffix = i === 0 ? "L" : "R";
      const handPose = pose.hands[i];
      for (const mesh of this.meshes) {
        if ([`Hand_${suffix}`, `Arm_${suffix}`].includes(mesh.name)) mesh.visible = !!handPose;
      }
      if (!handPose) continue;
      const upper = this.bones.get(`upperarm_${suffix}`);
      const lower = this.bones.get(`lowerarm_${suffix}`);
      const hand = this.bones.get(`hand_${suffix}`);
      const shoulder = upper.getWorldPosition(new THREE.Vector3());
      const offset = handPose.pos.clone().sub(shoulder);
      const distance = Math.max(0.001, offset.length());
      const dir = offset.divideScalar(distance);
      // Two-link arm that resizes to reach the hand with a constant gentle
      // bend, so it stays a full tube instead of folding at the elbow.
      const a0 = this.rest.get(`lowerarm_${suffix}`).pos.length() * 1.3;
      const b0 = this.rest.get(`hand_${suffix}`).pos.length() * 1.3;
      const size = Math.max(ARM_MIN_SCALE, distance / ((a0 + b0) * ARM_STRAIGHTNESS));
      const a = a0 * size, b = b0 * size;
      const d = Math.max(Math.abs(a-b) + 0.001, Math.min(distance, a+b-0.001));
      const along = (a*a - b*b + d*d) / (2*d);
      const bend = Math.sqrt(Math.max(0, a*a - along*along));
      const pole = new THREE.Vector3(i === 0 ? -0.5 : 0.5, -1, 0.3).applyQuaternion(body);
      pole.addScaledVector(dir, -pole.dot(dir));
      if (pole.lengthSq() < 0.001) pole.set(0, 0, 1).addScaledVector(dir, -dir.z);
      pole.normalize();
      const elbow = shoulder.clone().addScaledVector(dir, along).addScaledVector(pole, bend);
      const armMesh = this.meshes.find(m => m.name === `Arm_${suffix}`);
      const stretchValues = this.armStretch.get(`Arm_${suffix}`);
      armMesh.skeleton.bones.forEach((bone, index) => {
        stretchValues[index] = bone.name === `upperarm_${suffix}` ? shoulder.distanceTo(elbow) / a0
          : bone.name === `lowerarm_${suffix}` ? elbow.distanceTo(handPose.pos) / b0 : 1;
      });
      this.aim(upper, elbow);
      this.setWorldPosition(lower, elbow);
      this.aim(lower, handPose.pos);
      // Share the wrist's twist with the forearm so the wrist does not pinch.
      const handQuat = handPose.quat.clone().multiply(GRIP_FIX);
      const relative = lower.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(handQuat);
      if (relative.w < 0) relative.set(-relative.x, -relative.y, -relative.z, -relative.w);
      const twist = 2 * Math.atan2(relative.y, relative.w) * FOREARM_TWIST;
      lower.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, twist));
      lower.updateWorldMatrix(false, true);
      this.setWorldPosition(hand, handPose.pos);
      this.setWorldQuaternion(hand, handQuat);
      const curl = handPose.curls.map(value => Math.max(0, Math.min(1, value ?? 0)));
      const { joints, thumb, curlAxis } = this.fingers[i];
      let angle = 0;
      const parentTurn = new THREE.Quaternion(); // how far the joint before this one has turned
      for (const joint of joints) {
        const amount = curl[joint.finger];
        if (joint.joint === 1) { angle = 0; parentTurn.identity(); }
        angle += joint.angle * amount;
        const turn = new THREE.Quaternion().setFromAxisAngle(curlAxis, angle)
          .multiply(new THREE.Quaternion().slerp(joint.straighten, amount * FINGER_STRAIGHTEN));
        joint.bone.quaternion.multiply(joint.restInverse.clone().multiply(parentTurn.clone().invert()).multiply(turn).multiply(joint.rest));
        parentTurn.copy(turn);
      }
      for (const joint of thumb) joint.bone.quaternion.multiply(new THREE.Quaternion().slerp(joint.fist, curl[0]));
    }
    for (const mesh of this.meshes) {
      if (["Head", "Nose", "Eye_L", "Eye_R", "Ear_L", "Ear_R"].includes(mesh.name)) mesh.visible = this.headVisible;
    }
    this.mouthPivot.visible = this.headVisible && this.mouthShown;
    this.group.updateMatrixWorld(true);
    this.mouthUniforms.mouthFrame.value.copy(this.mouthPivot.matrixWorld).invert();
    for (const mesh of this.meshes) if (mesh.isSkinnedMesh) mesh.skeleton.update();
  }
}
