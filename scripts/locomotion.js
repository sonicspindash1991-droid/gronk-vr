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
    grounded: false
  };
}
function closestOnBox(p, b) {
  return v(clamp(p.x, b.min.x, b.max.x), clamp(p.y, b.min.y, b.max.y), clamp(p.z, b.min.z, b.max.z));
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
  let pos = p;
  const normals = [];
  for (let iter = 0;iter < 4; iter++) {
    let moved = false;
    for (const b of boxes) {
      const c = closestOnBox(pos, b);
      const d = sub(pos, c);
      const dist = len(d);
      if (dist >= r)
        continue;
      let n;
      let push;
      if (dist > 0.000001) {
        n = scale(d, 1 / dist);
        push = r - dist;
      } else {
        const exits = [
          [pos.x - b.min.x, v(-1, 0, 0)],
          [b.max.x - pos.x, v(1, 0, 0)],
          [pos.y - b.min.y, v(0, -1, 0)],
          [b.max.y - pos.y, v(0, 1, 0)],
          [pos.z - b.min.z, v(0, 0, -1)],
          [b.max.z - pos.z, v(0, 0, 1)]
        ];
        let best = exits[0];
        for (const e of exits)
          if (e[0] < best[0])
            best = e;
        n = best[1];
        push = best[0] + r;
      }
      pos = add(pos, scale(n, push + 0.00001));
      normals.push(n);
      moved = true;
    }
    if (!moved)
      break;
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
function clampArm(hand, head) {
  const d = sub(hand, head);
  const dist = len(d);
  if (dist <= TUNING.MAX_ARM_LENGTH)
    return hand;
  return add(head, scale(d, TUNING.MAX_ARM_LENGTH / dist));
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
function stepPlayer(state, input, boxes, rawDt, spawn) {
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
  const start = state.pos;
  state.vel.y -= TUNING.GRAVITY * dt;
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
    const target = add(tentative, clampArm(local, input.head));
    if (!hand.init || len(sub(target, hand.pos)) > TUNING.HAND_TELEPORT) {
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
    [input.head, TUNING.HEAD_RADIUS],
    [sub(input.head, v(0, TUNING.TORSO_DROP, 0)), TUNING.TORSO_RADIUS]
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


export { TUNING, createPlayer, respawn, resetHands, stepPlayer };
