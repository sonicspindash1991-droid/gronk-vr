// What an explosion looks like: a flash, a fireball that turns to smoke, flying pieces of barrel, and a black mark on the floor.
// Everything moves on the graphics card, so a chain of explosions costs a headset very little.
import * as THREE from "three";

const PUFFS = 34, LIFE = 1.9;        // how many balls of fire and smoke, and how long they last in seconds
const SHARDS = 16, FLY = 2.6;        // pieces of barrel, and how long they stay
const MARKS = 6, MARK_STAYS = 30;    // black marks on the floor: how many at once, and for how many seconds

function puffs(material) {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), way = [], kind = [];
  g.setAttribute("position", quad.getAttribute("position")); g.setIndex(quad.index);
  for (let i = 0; i < PUFFS; i++) {
    const a = Math.random() * 6.283, up = Math.random() ** 0.7, flat = Math.sqrt(1 - up * up * 0.8), smoke = i > PUFFS * 0.55 ? 1 : 0, speed = smoke ? 0.6 + Math.random() * 0.8 : 1 + Math.random() * 1.1;
    way.push(Math.cos(a) * flat * speed, up * speed * (smoke ? 1.15 : 0.9), Math.sin(a) * flat * speed);
    kind.push(smoke, Math.random(), 0.75 + Math.random() * 0.6, i < 3 ? 1 : 0); // smoke?, random, size, one of the first bright ones?
  }
  g.setAttribute("way", new THREE.InstancedBufferAttribute(new Float32Array(way), 3));
  g.setAttribute("kind", new THREE.InstancedBufferAttribute(new Float32Array(kind), 4));
  g.instanceCount = PUFFS;
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  return mesh;
}
const puffMaterial = () => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // fire adds light, smoke covers
  vertexShader: `
    uniform float time; attribute vec3 way; attribute vec4 kind; varying vec2 vAt; varying vec4 vKind; varying float vAge;
    void main() {
      float late = kind.x * 0.07 + kind.y * 0.05, t = max(0.0, time - late), life = mix(0.55, ${LIFE.toFixed(1)}, kind.x) * (0.75 + 0.25 * kind.y);
      vAge = t / life; vAt = position.xy * 2.0; vKind = kind;
      vec3 at = way * (1.0 - exp(-t * 5.0)) * 0.95 + vec3(0.0, kind.x * t * 0.55, 0.0);
      float size = kind.z * mix(0.5, 1.0, kind.x) * (0.35 + 1.9 * (1.0 - exp(-t * 6.0))) + kind.w * 1.6 * smoothstep(0.0, 0.05, time) * (1.0 - smoothstep(0.1, 0.2, time));
      if (vAge >= 1.0 || time < late) size = 0.0;
      float turn = kind.y * 6.3 + t * (kind.y - 0.5); mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
      vec4 mv = modelViewMatrix * vec4(at, 1.0); mv.xy += spin * position.xy * size; mv.z += 0.15;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float time; varying vec2 vAt; varying vec4 vKind; varying float vAge;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float r = length(vAt); if (r > 1.0) discard;
      vec2 p = vAt * 2.3 + vKind.y * 40.0; float n = noise(p) * 0.6 + noise(p * 2.3 + 7.0) * 0.4;
      float body = (1.0 - smoothstep(0.25, 1.0, r + (n - 0.5) * 0.9)) * (1.0 - smoothstep(0.55, 0.98, r)), old = clamp(vAge, 0.0, 1.0);
      float heat = (1.0 - vKind.x) * (1.0 - old) + vKind.x * max(0.0, 0.55 - old * 3.2);
      vec3 fire = mix(vec3(0.75, 0.07, 0.01), mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.88, 0.55), smoothstep(0.55, 0.95, heat * 0.8 + n * 0.4)), smoothstep(0.1, 0.6, heat * 0.7 + n * 0.4));
      float glow = smoothstep(0.0, 0.35, heat) * body, dark = body * mix(0.35, 0.62, vKind.x) * (1.0 - smoothstep(0.35, 1.0, old)) * smoothstep(0.0, 0.12, old);
      vec3 smoke = mix(vec3(0.010, 0.009, 0.009), vec3(0.075, 0.070, 0.066), smoothstep(0.25, 0.8, n) * 0.75 + old * 0.25);
      gl_FragColor = vec4(fire * glow * 1.25 + smoke * dark, clamp(dark + glow * 0.45, 0.0, 1.0));
      #include <colorspace_fragment>
    }`
});

// A soft black star for the floor.
function markTexture() {
  const size = 128, canvas = document.createElement("canvas"); canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * 6.283, far = size * (0.18 + Math.random() * 0.3), x = size / 2 + Math.cos(a) * far * 0.6, y = size / 2 + Math.sin(a) * far * 0.6, r = size * (0.05 + Math.random() * 0.12);
    const soft = ctx.createRadialGradient(x, y, 0, x, y, r); soft.addColorStop(0, "rgba(0,0,0,.35)"); soft.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = soft; ctx.fillRect(0, 0, size, size);
  }
  const middle = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.34); middle.addColorStop(0, "rgba(0,0,0,.85)"); middle.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = middle; ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createExplosions(scene) {
  const going = [], marks = [], shard = new THREE.BoxGeometry(1, 1, 0.12), metal = new THREE.MeshLambertMaterial({ color: "#6a251f" }), map = markTexture(), flat = new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const markMaterial = () => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  function build() {
    const cloud = puffs(puffMaterial()), pieces = new THREE.InstancedMesh(shard, metal, SHARDS);
    pieces.frustumCulled = false;
    return { cloud, pieces, age: 0 };
  }
  // One is kept ready and drawn, too small to see, while the game loads. Otherwise the first explosion would stutter.
  const spare = build(), warm = new THREE.Mesh(flat, markMaterial());
  spare.pieces.count = 1; spare.pieces.setMatrixAt(0, m.makeScale(0, 0, 0)); warm.scale.setScalar(0); warm.frustumCulled = false;
  scene.add(spare.cloud, spare.pieces, warm);
  let warmed = 0;
  return {
    // at: the middle of it. ground: height of the floor below, or null.
    add(at, ground) {
      const boom = build();
      boom.cloud.position.copy(at);
      boom.ground = ground ?? -Infinity; boom.at = new THREE.Vector3().copy(at);
      boom.shards = Array.from({ length: SHARDS }, () => ({ v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(3 + Math.random() * 6), axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 6 + Math.random() * 18, size: 0.03 + Math.random() * 0.07, p: new THREE.Vector3().copy(at), turn: 0 }));
      scene.add(boom.cloud, boom.pieces);
      going.push(boom);
      if (ground !== null && at.y - ground < 1.2) {
        const mark = new THREE.Mesh(flat, markMaterial());
        mark.position.set(at.x, ground + 0.006 + Math.random() * 0.003, at.z); mark.rotation.y = Math.random() * 6.283;
        scene.add(mark); marks.push({ mark, age: 0 });
        if (marks.length > MARKS) { const old = marks.shift(); scene.remove(old.mark); old.mark.material.dispose(); }
      }
    },
    update(dt, here) {
      if (warmed < 2 && ++warmed === 2) scene.remove(spare.cloud, spare.pieces, warm);
      for (const boom of [...going]) {
        boom.age += dt;
        boom.cloud.material.uniforms.time.value = boom.age;
        boom.cloud.visible = here && boom.age < LIFE + 0.1; boom.pieces.visible = here;
        boom.shards.forEach((x, i) => {
          x.v.y -= 9.8 * dt; x.p.addScaledVector(x.v, dt);
          if (x.p.y < boom.ground + 0.012) { x.p.y = boom.ground + 0.012; x.v.set(x.v.x * 0.5, Math.abs(x.v.y) > 1 ? -x.v.y * 0.3 : 0, x.v.z * 0.5); x.spin *= 0.5; }
          x.turn += x.spin * dt;
          const size = x.size * Math.min(1, Math.max(0, (FLY - boom.age) / 0.4));
          boom.pieces.setMatrixAt(i, m.compose(p.copy(x.p), q.setFromAxisAngle(x.axis, x.turn), s.set(size, size * 0.7, size)));
        });
        boom.pieces.instanceMatrix.needsUpdate = true;
        if (boom.age > FLY) { going.splice(going.indexOf(boom), 1); scene.remove(boom.cloud, boom.pieces); boom.cloud.geometry.dispose(); boom.cloud.material.dispose(); boom.pieces.dispose(); }
      }
      for (const x of [...marks]) {
        x.age += dt; x.mark.visible = here; x.mark.material.opacity = Math.min(1, Math.max(0, MARK_STAYS - x.age) / 3);
        if (x.age > MARK_STAYS) { marks.splice(marks.indexOf(x), 1); scene.remove(x.mark); x.mark.material.dispose(); }
      }
    }
  };
}
