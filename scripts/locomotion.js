var TUNING = {
  GRAVITY: 9.8,
  HAND_RADIUS: 0.06,
  HEAD_RADIUS: 0.2,
  // Body ball: its bottom (DROP + RADIUS = 0.56 m below the eyes) is the
  // bottom of the monkey model, so the body rests on the floor with no gap.
  TORSO_RADIUS: 0.2,
  TORSO_DROP: 0.36,
  JUMP_MULTIPLIER: 1.15,
  MAX_JUMP_SPEED: 7,
  MAX_ARM_LENGTH: 1.1,
  VELOCITY_HISTORY: 6,
  GROUND_FRICTION: 6,
  SWEEP_STEP: 0.03,
  HAND_TELEPORT: 1.5,
  FALL_LIMIT: -15
};
// In water (state.sea = how high its surface is; undefined = no water here).
var WATER = {
  FLOAT: 0.34,       // how deep the bottom of a body hangs in the water when it floats
  DRAG: 2.2,         // how fast the water slows you down
  STROKE: 9,         // VR: how much a hand that sweeps through the water pushes you the other way
  UP: 5.4,           // the fastest you can shoot up out of the water that way, in metres per second
  ALONG: 3.6         // and the fastest you can swim
};
var v = (x = 0, y = 0, z = 0) => ({ x, y, z });
var add = (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z);
var sub = (a, b) => v(a.x - b.x, a.y - b.y, a.z - b.z);
var scale = (a, s) => v(a.x * s, a.y * s, a.z * s);
var dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
var len = (a) => Math.sqrt(dot(a, a));
var clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
function createPlayer(spawn) {
  const hand = () => ({ pos: v(), touching: false, init: false });
  return {
    pos: { ...spawn },
    vel: v(),
    hands: [hand(), hand()],
    history: [],
    wasTouching: false,
    grounded: false,
    arms: 2,   // how many it still has: Rictus can pull them off (pvp.js)
    size: 1,   // how big the body is: 1 = a gronk, more for Rictus (rictus.js)
    fast: 1,   // how fast it runs on a PC. In VR a bigger body has longer arms, which makes it faster by itself
    sea: undefined // how high the water is where it is, see WATER
  };
}
// The spot of a drum nearest to a point: something round, turned any way (a barrel, objects.js). drum: { u: the direction it points in, r: radius, h: half its length }.
function onDrum(p, { centre: c, drum: { u, r, h } }) {
  const d = sub(p, c), along = dot(d, u), out = sub(d, scale(u, along)), far = len(out);
  return add(c, add(scale(u, clamp(along, -h, h)), far > r ? scale(out, r / far) : out));
}
function closestOnBox(p, b) {
  if (b.drum) return onDrum(p, b);
  const c = b.centre, h = b.half;
  const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
  if (b.turn) { // a level box turned around the Y axis (the platforms of DON'T SPLASH). turn: { c, s }, the cosine and sine of the angle
    const { c: tc, s: ts } = b.turn, tx = clamp(dx * tc - dz * ts, -h.x, h.x), tz = clamp(dx * ts + dz * tc, -h.z, h.z);
    return v(c.x + tx * tc + tz * ts, c.y + clamp(dy, -h.y, h.y), c.z - tx * ts + tz * tc);
  }
  if (b.cos === undefined)
    return v(c.x + clamp(dx, -h.x, h.x), c.y + clamp(dy, -h.y, h.y), c.z + clamp(dz, -h.z, h.z));
  // Work in the slab's own frame (a box turned around the X axis by pitch).
  const cs = b.cos, sn = b.sin;
  const lx = dx, ly = dy * cs + dz * sn, lz = -dy * sn + dz * cs;
  const qx = clamp(lx, -h.x, h.x), qy = clamp(ly, -h.y, h.y), qz = clamp(lz, -h.z, h.z);
  return v(c.x + qx, c.y + qy * cs - qz * sn, c.z + qy * sn + qz * cs);
}
function overlaps(p, r, boxes) {
  for (const b of boxes) {
    const d = sub(p, closestOnBox(p, b));
    if (dot(d, d) < r * r)
      return true;
  }
  return false;
}
function depenetrate(p, r, boxes) {
  let pos = p, drummed = false; // drummed: a barrel pushed it
  const normals = [];
  for (let iter = 0; iter < 4; iter++) {
    let moved = false;
    for (const b of boxes) {
      if (b.drum) {
        const away = sub(pos, onDrum(pos, b)), far = len(away);
        if (far >= r) continue;
        let n, push = r - far + 0.00001;
        if (far > 0.001) n = scale(away, 1 / far);
        else { // its middle is inside: out through the side or the lid, whichever is closer
          const { u, r: wide, h: high } = b.drum, d = sub(pos, b.centre), along = dot(d, u), out = sub(d, scale(u, along)), gap = len(out);
          if (gap > 0.001 && wide - gap < high - Math.abs(along)) { n = scale(out, 1 / gap); push += wide - gap; } else { n = scale(u, along < 0 ? -1 : 1); push += high - Math.abs(along); }
        }
        pos = add(pos, scale(n, push));
        normals.push(n);
        moved = drummed = true;
        continue;
      }
      const c = b.centre, h = b.half;
      let dx = pos.x - c.x, dy = pos.y - c.y, dz = pos.z - c.z;
      const turn = b.turn;
      if (turn) [dx, dz] = [dx * turn.c - dz * turn.s, dx * turn.s + dz * turn.c];
      const rotated = b.cos !== undefined;
      const cs = rotated ? b.cos : 1, sn = rotated ? b.sin : 0;
      const lx = dx;
      const ly = rotated ? dy * cs + dz * sn : dy;
      const lz = rotated ? -dy * sn + dz * cs : dz;
      const qx = clamp(lx, -h.x, h.x), qy = clamp(ly, -h.y, h.y), qz = clamp(lz, -h.z, h.z);
      const ex = lx - qx, ey = ly - qy, ez = lz - qz;
      const distSq = ex * ex + ey * ey + ez * ez;
      if (distSq >= r * r)
        continue;
      let nx, ny, nz, push;
      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq);
        nx = ex / dist; ny = ey / dist; nz = ez / dist;
        push = r - dist + 0.00001;
      } else {
        // Centre is inside the box: leave through the nearest face.
        const exits = [
          [h.x - lx, 1, 0, 0], [lx + h.x, -1, 0, 0],
          [h.y - ly, 0, 1, 0], [ly + h.y, 0, -1, 0],
          [h.z - lz, 0, 0, 1], [lz + h.z, 0, 0, -1]
        ];
        let best = exits[0];
        for (const e of exits)
          if (e[0] < best[0])
            best = e;
        nx = best[1]; ny = best[2]; nz = best[3];
        push = best[0] + r + 0.00001;
      }
      // Turn the local normal and push back into world space.
      const tz = ny * sn + nz * cs, wnx = turn ? nx * turn.c + tz * turn.s : nx, wny = ny * cs - nz * sn, wnz = turn ? tz * turn.c - nx * turn.s : tz;
      pos = add(pos, scale(v(wnx, wny, wnz), push));
      normals.push(v(wnx, wny, wnz));
      moved = true;
    }
    if (!moved)
      break;
  }
  if (drummed) { // squeezed between a barrel and the map: the map wins, so a barrel can never press anybody into the floor
    const out = depenetrate(pos, r, boxes.filter((b) => !b.drum));
    return { pos: out.pos, normals: [...normals, ...out.normals] };
  }
  return { pos, normals };
}
function sweep(from, to, r, boxes) {
  const start = depenetrate(from, r, boxes).pos;
  const d = sub(to, start);
  const dist = len(d);
  if (dist < 0.0000001)
    return { pos: start, hit: false };
  const steps = Math.min(64, Math.max(1, Math.ceil(dist / TUNING.SWEEP_STEP)));
  let prev = start;
  for (let i = 1;i <= steps; i++) {
    const p = add(start, scale(d, i / steps));
    if (overlaps(p, r, boxes)) {
      let lo = prev;
      let hi = p;
      for (let k = 0;k < 7; k++) {
        const mid = scale(add(lo, hi), 0.5);
        if (overlaps(mid, r, boxes))
          hi = mid;
        else
          lo = mid;
      }
      return { pos: lo, hit: true };
    }
    prev = p;
  }
  return { pos: to, hit: false };
}
function clampArm(hand, head, longest) {
  const d = sub(hand, head);
  const dist = len(d);
  if (dist <= longest)
    return hand;
  return add(head, scale(d, longest / dist));
}
function average(list) {
  if (list.length === 0)
    return v();
  let sum = v();
  for (const item of list)
    sum = add(sum, item);
  return scale(sum, 1 / list.length);
}
function respawn(state, spawn) {
  state.pos = { ...spawn };
  state.vel = v();
  state.history = [];
  state.wasTouching = false;
  for (const hand of state.hands) {
    hand.init = false;
    hand.touching = false;
  }
}
function resetHands(state) {
  for (const hand of state.hands) {
    hand.init = false;
    hand.touching = false;
  }
}
// How deep the bottom of the body is in the water; 0 or less = dry.
const depthOf = (state, headY) => (state.sea === undefined ? -Infinity : state.sea - (state.pos.y + headY - (TUNING.TORSO_DROP + TUNING.TORSO_RADIUS) * (state.size ?? 1)));
// VR: the water carries you, slows you down, and hands that sweep through it push you along. Pushing down hard throws you out of it.
function paddle(state, input, dt) {
  const deep = depthOf(state, input.head.y), wet = deep > 0.02;
  if (wet) {
    state.vel.y += TUNING.GRAVITY * Math.min(2, deep / WATER.FLOAT) * dt;
    state.vel = scale(state.vel, Math.exp(-WATER.DRAG * dt));
  }
  for (let i = 0; i < 2; i++) {
    const hand = state.hands[i], local = input.hands[i] ?? null, before = hand.local;
    hand.local = local && { ...local };
    if (!wet || !local || !before || !hand.init || hand.touching || state.pos.y + local.y > state.sea + 0.03) continue;
    const move = scale(sub(local, before), 1 / dt);
    if (len(move) > 12) continue; // the controller jumped
    const push = scale(v(-move.x * 0.7, move.y < 0 ? -move.y : -move.y * 0.15, -move.z * 0.7), 0.5 * WATER.STROKE * dt), { x, y, z } = add(state.vel, push);
    const flat = Math.hypot(x, z), most = Math.max(WATER.ALONG, Math.hypot(state.vel.x, state.vel.z)), k = flat > most ? most / flat : 1;
    state.vel = v(x * k, push.y > 0 ? Math.min(y, Math.max(WATER.UP, state.vel.y)) : y, z * k);
  }
}
function stepPlayer(state, input, boxes, rawDt, spawn) {
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
  const start = state.pos, size = state.size ?? 1;
  state.vel.y -= TUNING.GRAVITY * dt;
  paddle(state, input, dt);
  const tentative = add(start, scale(state.vel, dt));
  let offset = v();
  let hits = 0;
  for (let i = 0;i < 2; i++) {
    const hand = state.hands[i];
    const local = input.hands[i] ?? null;
    if (!local) {
      hand.init = false;
      hand.touching = false;
      continue;
    }
    const target = add(tentative, clampArm(local, input.head, TUNING.MAX_ARM_LENGTH * size));
    if (!hand.init || len(sub(target, hand.pos)) > TUNING.HAND_TELEPORT * size) {
      hand.pos = depenetrate(target, TUNING.HAND_RADIUS, boxes).pos;
      hand.init = true;
      hand.touching = false;
      continue;
    }
    const res = sweep(hand.pos, target, TUNING.HAND_RADIUS, boxes);
    hand.pos = res.pos;
    hand.touching = res.hit;
    if (res.hit) {
      offset = add(offset, sub(res.pos, target));
      hits++;
    }
  }
  let next = hits > 0 ? add(tentative, scale(offset, 1 / hits)) : tentative;
  state.grounded = false;
  const spheres = [
    [input.head, TUNING.HEAD_RADIUS * size],
    [sub(input.head, v(0, TUNING.TORSO_DROP * size, 0)), TUNING.TORSO_RADIUS * size]
  ];
  for (const [local, radius] of spheres) {
    const centre = add(next, local);
    const res = depenetrate(centre, radius, boxes);
    next = add(next, sub(res.pos, centre));
    for (const n of res.normals) {
      const into = dot(state.vel, n);
      if (into < 0)
        state.vel = sub(state.vel, scale(n, into));
      if (n.y > 0.5)
        state.grounded = true;
    }
  }
  if (hits > 0) {
    state.history.push(scale(sub(next, start), 1 / dt));
    if (state.history.length > TUNING.VELOCITY_HISTORY)
      state.history.shift();
    state.vel = average(state.history);
    state.wasTouching = true;
  } else {
    if (state.wasTouching) {
      let launch = scale(average(state.history), TUNING.JUMP_MULTIPLIER);
      const speed = len(launch);
      if (speed > TUNING.MAX_JUMP_SPEED)
        launch = scale(launch, TUNING.MAX_JUMP_SPEED / speed);
      if (speed > 0.4)
        state.vel = launch;
      state.history = [];
      state.wasTouching = false;
    }
    if (state.grounded) {
      const keep = Math.max(0, 1 - TUNING.GROUND_FRICTION * dt);
      state.vel.x *= keep;
      state.vel.z *= keep;
    }
  }
  state.pos = next;
  if (state.pos.y < TUNING.FALL_LIMIT)
    respawn(state, spawn);
}


export { TUNING, WATER, closestOnBox, createPlayer, depenetrate, overlaps, respawn, resetHands, stepPlayer, sweep };
