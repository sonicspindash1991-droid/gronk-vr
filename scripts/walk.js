// How a player on a PC moves: run, jump, bounce off walls. VR players move with their hands instead (locomotion.js).
// Both have the same body and bump into the same boxes. No rendering or browser code here.
import { TUNING, WATER, closestOnBox, depenetrate, overlaps, respawn, sweep } from "./locomotion.js";

// ---- Feel values you can tune. Metres and seconds. ----
export const WALK = {
  EYES: 0.56,        // eye height above the floor
  SPEED: 4.6,        // running speed (Rictus runs 4.4)
  ACCEL: 48,         // how fast you reach that speed
  STOP: 34,          // how fast you stop when you let go of the keys
  SLOW: 9,           // how fast extra speed from a bounce wears off while you keep running
  AIR: 11,           // how much you can steer in the air
  GRAVITY: 12,
  JUMP: 5.4,         // take-off speed: about 1.2 m high
  BOUNCE: 6.7,       // speed off a wall, split evenly between up and away from the wall. Looking up: all of it goes up
  CLIMBS: 3,         // this many straight-up bounces, then you have to land first, so nobody climbs a wall forever
  TIRED: 0.75,       // and each one is this much weaker than the one before
  AGAIN: 0.25,       // seconds between two straight-up bounces
  WALL_REACH: 0.17,  // this close to a wall counts as "against" it
  NUMB: 0.22,        // after a bounce, steering is weak for this long, so you really leave the wall
  EARLY: 0.13,       // Space pressed this much too early still counts
  LATE: 0.1,         // and this much too late, after running off an edge
  SWIM: 2.2,         // how fast you swim
  SPLASH: 5.2,       // take-off speed when you jump out of the water
  STEP: 0.24,        // ledges up to this high are walked over without jumping
  ARMS: { SPEED: [0.28, 0.8, 1], JUMP: [0.45, 0.85, 1] } // how much of the running speed and of a jump is left with 0, 1 and 2 arms. No arms: no bouncing either
};
const FLOOR = 0.6;   // how flat something must be to stand on it (1 = level, 0 = a wall)
// The two balls a body bumps into things with, for its size: head and chest, each [height, radius].
const bodies = new Map();
export function bodyOf(size) {
  if (!bodies.has(size)) bodies.set(size, [[WALK.EYES * size, TUNING.HEAD_RADIUS * size], [(WALK.EYES - TUNING.TORSO_DROP) * size, TUNING.TORSO_RADIUS * size]]);
  return bodies.get(size);
}

export const createWalk = () => ({ climbs: 0, rest: 0, early: 0, late: 0, numb: 0, normal: { x: 0, y: 1, z: 0 } });

const ball = (pos, [height]) => ({ x: pos.x, y: pos.y + height, z: pos.z });
const blocked = (pos, boxes, balls) => balls.some((b) => overlaps(ball(pos, b), b[1], boxes));

// Push the body out of anything it is in.
export function settle(pos, boxes, balls) {
  const normals = [];
  for (const b of balls) {
    const before = ball(pos, b), out = depenetrate(before, b[1], boxes);
    pos = { x: pos.x + out.pos.x - before.x, y: pos.y + out.pos.y - before.y, z: pos.z + out.pos.z - before.z };
    normals.push(...out.normals);
  }
  return { pos, normals };
}
// The floor at most `down` below: { y, normal }, or null.
function floorBelow(pos, down, boxes, balls) {
  const FEET = balls[1];
  const from = ball(pos, FEET), hit = sweep(from, { x: from.x, y: from.y - down, z: from.z }, FEET[1], boxes);
  if (!hit.hit) return null;
  let normal = null;
  for (const n of depenetrate(hit.pos, FEET[1] + 0.012, boxes).normals) if (n.y > FLOOR && n.y > (normal?.y ?? 0)) normal = n;
  return normal && { y: hit.pos.y - FEET[0], normal };
}
// The nearest wall the body is up against: { n: away from the wall, at: the spot on it }, or null.
export function wallBeside(pos, boxes, balls = bodyOf(1)) {
  let best = null, near = Infinity;
  for (const b of balls) {
    const p = ball(pos, b);
    for (const box of boxes) {
      const at = closestOnBox(p, box), dx = p.x - at.x, dy = p.y - at.y, dz = p.z - at.z, far = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz);
      if (far - b[1] > WALK.WALL_REACH || far - b[1] >= near || flat < 0.001 || Math.abs(dy) > far * 0.4) continue;
      near = far - b[1]; best = { n: { x: dx / flat, z: dz / flat }, at };
    }
  }
  return best;
}
// Walk over a small ledge. Returns the new position, or null.
function stepUp(from, dir, want, boxes, balls) {
  const reach = Math.max(want, 0.07), up = { x: from.x, y: from.y + WALK.STEP, z: from.z }, over = { x: from.x + dir.x * reach, y: up.y, z: from.z + dir.z * reach };
  if (blocked(up, boxes, balls) || blocked(over, boxes, balls)) return null;
  const floor = floorBelow(over, WALK.STEP, boxes, balls);
  return floor && floor.y > from.y + 0.004 ? { pos: { x: over.x, y: floor.y, z: over.z }, normal: floor.normal } : null;
}

// One frame. state is the player from createPlayer(); its pos is the spot on the floor under the eyes.
// wish: where the keys point, { x, z } in the world, length 0 to 1. jump: Space was just pressed.
// up: 0 = bounce off walls half up and half away, 1 = straight up.
// Returns what happened: { jumped, bounced: null or the wall, landed: how hard (0 = no landing), climbed: metres stepped up or down }.
export function stepWalk(state, walk, wish, jump, boxes, rawDt, spawn, up = 0) {
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.05), vel = state.vel, balls = bodyOf(state.size ?? 1), arms = state.arms ?? 2, SPEED = WALK.SPEED * (state.fast ?? 1) * WALK.ARMS.SPEED[arms], going = Math.hypot(wish.x, wish.z) > 0.01;
  const news = { jumped: false, bounced: null, landed: 0, climbed: 0 };
  walk.early = jump ? WALK.EARLY : walk.early - dt;
  walk.late = state.grounded ? WALK.LATE : walk.late - dt;
  walk.numb = Math.max(0, walk.numb - dt);
  walk.rest = Math.max(0, walk.rest - dt);
  if (state.grounded) walk.climbs = 0;
  const speed = Math.hypot(vel.x, vel.z);
  // Swimming: once the water is deep enough to carry you. What sinks under your feet is let go of then.
  const deep = state.sea === undefined ? -Infinity : state.sea - state.pos.y, swims = deep > (state.grounded ? WATER.FLOAT : 0.05) * (state.size ?? 1);
  if (swims) {
    const slow = 1 - Math.exp(-3.5 * dt), lift = Math.min(2.4, Math.max(-1.6, (deep - WATER.FLOAT * (state.size ?? 1)) * 5));
    state.grounded = false;
    vel.x += (wish.x * WALK.SWIM - vel.x) * slow; vel.z += (wish.z * WALK.SWIM - vel.z) * slow; vel.y += (lift - vel.y) * (1 - Math.exp(-6 * dt));
    if (walk.early > 0 && deep < 0.8) { // out of the water
      vel.x = wish.x * SPEED * 0.85; vel.z = wish.z * SPEED * 0.85; vel.y = WALK.SPLASH * WALK.ARMS.JUMP[arms];
      walk.early = walk.late = 0;
      news.jumped = true;
    }
  } else if (state.grounded) {
    const dx = wish.x * SPEED - vel.x, dz = wish.z * SPEED - vel.z, away = Math.hypot(dx, dz);
    const change = (going ? (speed > SPEED * 1.03 && dx * vel.x + dz * vel.z < 0 && wish.x * vel.x + wish.z * vel.z > speed * 0.7 ? WALK.SLOW : WALK.ACCEL) : WALK.STOP) * dt;
    const k = away > change ? change / away : 1;
    vel.x += dx * k; vel.z += dz * k; vel.y = 0;
  } else {
    if (going) { // steer, but never lose or gain speed by it beyond running speed
      const push = Math.min(WALK.AIR * (walk.numb > 0 ? 0.2 : 1) * dt, SPEED - (vel.x * wish.x + vel.z * wish.z));
      if (push > 0) {
        vel.x += wish.x * push; vel.z += wish.z * push;
        const now = Math.hypot(vel.x, vel.z), most = Math.max(speed, SPEED);
        if (now > most) { vel.x *= most / now; vel.z *= most / now; }
      }
    }
    vel.y -= WALK.GRAVITY * dt;
  }
  if (walk.early > 0 && !swims) {
    if (walk.late > 0) {
      vel.y = WALK.JUMP * WALK.ARMS.JUMP[arms];
      news.jumped = true;
    } else {
      const wall = arms ? wallBeside(state.pos, boxes, balls) : null, into = wall ? vel.x * wall.n.x + vel.z * wall.n.z : 0;
      const climbing = up > 0.3, able = !climbing || (walk.climbs < WALK.CLIMBS && !walk.rest);
      if (wall && able && into < 1.2) { // 1.2: not already flying away from it
        const angle = Math.PI / 4 * (1 + up), power = WALK.BOUNCE * (1 + (WALK.TIRED ** walk.climbs - 1) * up), away = Math.cos(angle) * power, keep = 1 - up;
        vel.x = (vel.x - wall.n.x * into) * keep + wall.n.x * away; // speed along the wall is kept, unless you go straight up
        vel.z = (vel.z - wall.n.z * into) * keep + wall.n.z * away;
        const flat = Math.hypot(vel.x, vel.z), most = TUNING.MAX_JUMP_SPEED; // bouncing from wall to wall cannot build up endless speed
        if (flat > most) { vel.x *= most / flat; vel.z *= most / flat; }
        vel.y = Math.max(Math.sin(angle) * power, vel.y * up);
        walk.numb = WALK.NUMB * keep;
        if (climbing) { walk.climbs++; walk.rest = WALK.AGAIN; }
        news.bounced = wall;
      }
    }
    if (news.jumped || news.bounced) { walk.early = walk.late = 0; state.grounded = false; }
  }

  // Move in small steps, so nothing thin is jumped over.
  const was = state.grounded, steps = Math.max(1, Math.ceil(Math.hypot(vel.x, vel.y, vel.z) * dt / 0.08)), h = dt / steps;
  let pos = state.pos, floor = null, fall = 0;
  for (let i = 0; i < steps; i++) {
    const want = Math.hypot(vel.x, vel.z) * h, n = walk.normal;
    const rise = was ? -(n.x * vel.x + n.z * vel.z) / n.y * h : vel.y * h; // on a slope: along it
    let out = settle({ x: pos.x + vel.x * h, y: pos.y + rise, z: pos.z + vel.z * h }, boxes, balls);
    if (was && want > 0.0001) {
      const dir = { x: vel.x * h / want, z: vel.z * h / want };
      if ((out.pos.x - pos.x) * dir.x + (out.pos.z - pos.z) * dir.z < want * 0.6) {
        const over = stepUp(pos, dir, want, boxes, balls);
        if (over) { news.climbed += over.pos.y - pos.y; walk.normal = over.normal; out = { pos: over.pos, normals: [] }; }
      }
    }
    for (const n of out.normals) {
      if (n.y > FLOOR) {
        floor = n;
        if (!was) fall = Math.max(fall, -vel.y);
      }
      let { x, y, z } = n;
      if (was && y <= FLOOR) { const flat = Math.hypot(x, z); if (flat < 0.05) continue; x /= flat; z /= flat; y = 0; } // walking into it: only stops you sideways
      else if (was) continue;
      const into = vel.x * x + vel.y * y + vel.z * z;
      if (into < 0) { vel.x -= x * into; vel.y -= y * into; vel.z -= z * into; }
    }
    pos = out.pos;
  }
  // Stay on the floor when it drops away a little: down ramps and small ledges.
  if (was || (floor && vel.y < 0.5)) {
    const below = floorBelow({ x: pos.x, y: pos.y + 0.005, z: pos.z }, was ? WALK.STEP : 0.05, boxes, balls);
    if (below) {
      if (was && pos.y - below.y > 0.03) news.climbed += below.y - pos.y;
      pos = { x: pos.x, y: below.y, z: pos.z };
      walk.normal = below.normal;
      vel.y = 0;
    }
    state.grounded = Boolean(below);
  } else state.grounded = false;
  if (state.grounded && !was) news.landed = Math.max(fall, 0.01);
  state.pos = pos;
  if (pos.y < TUNING.FALL_LIMIT) { respawn(state, spawn); state.grounded = false; }
  return news;
}
