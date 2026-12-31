// What Rictus thinks: wander, notice a gronk, hunt it, catch it, or give up. No rendering here. Splinter thinks the same way, with other numbers (splinter.js), and he can break doors.
// The numbers in RICTUS are the ones to tune. Distances in metres, times in seconds.
export const RICTUS = {
  HOME: { x: -45.5, y: -3, z: 17.5 }, // where he starts (y = the floor)
  SAFE_AREAS: [                       // he never goes in here, and leaves everybody in here alone
    { x: [-11.75, 11], z: [-14, 12.75] },   // the lobby with the computer, and the hall behind it
    { x: [-24.5, -11.75], z: [-0.5, 8.75] } // the room with the mirror: he stops at the top of the ramp
  ],
  ROAM: 24,            // while nobody is in sight he stays within this distance of home
  WALK: 1.1, RUN: 4.4, // metres per second
  SEE: 16,             // how far he sees
  CONE: 62,            // how far to each side of straight ahead he sees, in degrees
  EYES: 1.3,           // height he looks from
  NOTICE: 1.05,        // how long he perks up before he runs
  REACH_UP: 1.5,       // a gronk whose head is higher than this above his floor is out of reach
  HIGH: 4,             // he keeps trying this long while you are out of reach
  LOST: 7,             // he keeps hunting this long without seeing you
  CATCH: 1.0,          // this close, he grabs you
  SAFE: 4              // after eating somebody he leaves them alone this long
};
// The catch, in seconds from the start. The pictures in rictus.js, the sounds and the player's own view all follow these.
export const KILL = { GRAB: 0.22, LIFT: 0.65, LOOK: 1.75, OPEN: 2.05, BITE: 2.2, END: 3.2 };
export const STATES = ["idle", "walk", "notice", "run", "kill", "smash"]; // smash: breaking a door, only Splinter

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// Is (x, z) in a safe area?
export const isSafe = (x, z) => RICTUS.SAFE_AREAS.some((a) => x > a.x[0] && x < a.x[1] && z > a.z[0] && z < a.z[1]);

// cfg: whose numbers. Besides the ones of RICTUS: END: when the kill is over, ROOM: { x, y, z } he strolls around in there instead of within ROAM,
// BREAKS: shut doors do not stop him while he hunts or wants to go home, SMASH: { END } how long breaking one takes. The gate he is breaking is self.variant.
// gateOpen(i): is gate i open? onState(self): called whenever he starts something new.
export function createBrain(nav, { cfg = { ...RICTUS, END: KILL.END }, gateOpen = () => false, onState = () => {} } = {}) {
  const { HOME } = cfg;
  const self = { state: "idle", time: 0, x: HOME.x, y: HOME.y, z: HOME.z, yaw: 0, speed: 0, gone: 0, target: null, variant: 0 }; // gone = metres walked so far
  const within = (v, [a, b]) => v > a && v < b, everywhere = nav.places(), roam = everywhere.filter((n) => (cfg.ROOM ? within(nav.X(n), cfg.ROOM.x) && within(nav.H(n), cfg.ROOM.y) && within(nav.Z(n), cfg.ROOM.z) : Math.hypot(nav.X(n) - HOME.x, nav.Z(n) - HOME.z) < cfg.ROAM));
  let wait = 3, way = null, goal = -1, aim = null, think = 0, look = 0, unseen = 0, high = 0, lost = false, spot = -1, news = null, homing = false; // homing: a shut door is between him and his room
  const may = (i) => gateOpen(i) || Boolean(cfg.BREAKS && (homing || self.state === "run")); // can he get through there?
  const ignored = new Set();   // gave up on them; forgotten once they come within reach again
  const eaten = new Map();     // id -> seconds they are still left alone

  function enter(state, target = null, more = {}) {
    Object.assign(self, { state, time: 0, target }, more);
    way = aim = null; goal = -1; think = 0;
    onState(self);
  }
  const rest = (seconds) => { wait = seconds; enter("idle"); };

  // Where to go to get at a gronk, and whether that is close enough to grab it.
  const here = () => nav.standing(self.x, self.y, self.z, 1, 0.5, gateOpen);
  function footing(g) {
    const me = here(), can = (n) => nav.linked(me, n, may);
    const near = isSafe(g.x, g.z) ? -1 : nav.nearest(g.x, g.y - 0.56, g.z, 0.95, cfg.REACH_UP, false, can);
    if (near >= 0 && !nav.gated({ x: nav.X(near), y: g.y, z: nav.Z(near) }, g) && g.y - nav.H(near) <= cfg.REACH_UP && g.y - nav.H(near) > -0.2) return { place: near, reach: true };
    return { place: nav.nearest(g.x, g.y - 0.56, g.z, 6, 9, false, can), reach: false }; // the best he can do is stand under it, or at the edge of the safe area
  }
  const flat = (g) => Math.hypot(g.x - self.x, g.z - self.z);
  const eyes = () => ({ x: self.x, y: self.y + cfg.EYES, z: self.z });
  function sees(g, cone) {
    const d = flat(g);
    if (d > cfg.SEE) return false;
    if (d > 0.6 && Math.abs(wrap(Math.atan2(g.x - self.x, g.z - self.z) - self.yaw)) > cone) return false;
    return nav.sees(eyes(), g) || nav.sees(eyes(), { x: g.x, y: g.y - 0.36, z: g.z }); // head or chest
  }
  const face = (want, rate, dt) => { const turn = wrap(want - self.yaw); self.yaw = wrap(self.yaw + clamp(turn, -rate * dt, rate * dt)); return turn; };

  // One step along the way to a place. Returns true on arrival, null when there is no way.
  function go(place, speed, turnRate, dt) {
    think -= dt;
    if ((place !== goal || !way) && think <= 0) {
      goal = place;
      way = nav.straight(self.x, self.y, self.z, place, may) ? [place] : nav.path(here(), place, may);
      think = 0.3; aim = null;
    }
    if (!way) return null;
    look -= dt;
    if (!aim || look <= 0) { // head for the furthest part of the route he can walk straight to
      look = 0.1;
      let i = 0;
      while (i + 1 < way.length && i < 60 && nav.straight(self.x, self.y, self.z, way[i + 1], may)) i++;
      if (i) way.splice(0, i);
      aim = way[0];
    }
    const dx = nav.X(aim) - self.x, dz = nav.Z(aim) - self.z, d = Math.hypot(dx, dz);
    if (d < 0.12) {
      if (way.length === 1) {
        if (place !== goal) { way = null; think = 0; return false; } // it has moved on since
        self.speed = 0;
        return true;
      }
      way.shift(); aim = way[0];
      return false;
    }
    if (cfg.BREAKS) { // a shut door right in front of him?
      const near = Math.min(d, 1.15) / d, y = self.y + 0.9, door = nav.gateAhead({ x: self.x, y, z: self.z }, { x: self.x + dx * near, y, z: self.z + dz * near });
      if (door >= 0 && !gateOpen(door)) { self.speed = 0; enter("smash", self.target, { variant: door, yaw: Math.atan2(dx, dz) }); return false; }
    }
    const off = Math.abs(face(Math.atan2(dx, dz), turnRate, dt));
    const want = speed * clamp(Math.cos(off) * 1.3, 0, 1); // turns first when it is behind him
    self.speed += clamp(want - self.speed, -14 * dt, 7 * dt);
    const step = Math.min(d, self.speed * dt);
    self.x += (dx / d) * step; self.z += (dz / d) * step; self.gone += step;
    self.y = nav.floor(self.x, self.y, self.z) ?? self.y;
    return false;
  }

  function hunt(g, dt, gronks) {
    if (!g) return rest(1.5);                                    // left the game, or somebody ate it
    const { place, reach } = footing(g);
    high = reach && !lost ? 0 : high + dt;
    unseen = sees(g, Math.PI) ? 0 : unseen + dt;                 // while hunting he also looks behind him
    if (high >= cfg.HIGH) { ignored.add(g.id); return rest(2.5); }
    if (unseen >= cfg.LOST) return rest(3);
    // Somebody else is much closer: take that one.
    const other = gronks.find((o) => o !== g && !eaten.has(o.id) && !ignored.has(o.id) && flat(o) < flat(g) * 0.5 && sees(o, 1.2) && footing(o).reach);
    if (other) { self.target = other.id; high = unseen = 0; way = null; return; }
    if (reach && flat(g) < cfg.CATCH && g.y - self.y < cfg.REACH_UP + 0.1 && g.y > self.y - 0.2 && nav.sees(eyes(), g) && !nav.gated(eyes(), g)) {
      self.speed = 0;
      return enter("kill", g.id, { yaw: Math.atan2(g.x - self.x, g.z - self.z), variant: Math.floor(Math.random() * 3) });
    }
    if (place >= 0) spot = place;                                // too far into the safe area: on to where he last could follow
    const arrived = spot < 0 ? true : go(spot, cfg.RUN, 7.5, dt);
    if (arrived !== false) { // as close as he can get
      self.speed = 0;
      if (flat(g) > 0.2) face(Math.atan2(g.x - self.x, g.z - self.z), 6, dt);
    }
    lost = arrived === null;                                     // no way there at all
  }

  // gronks: [{ id, x, y, z }], the heads of everybody he can hunt.
  function update(dt, gronks) {
    self.time += dt;
    for (const [id, left] of eaten) left > dt ? eaten.set(id, left - dt) : eaten.delete(id);
    const prey = gronks.find((g) => g.id === self.target);
    if (self.state === "kill") { if (self.time >= cfg.END) { eaten.set(self.target, cfg.SAFE); rest(1.5); } return; }
    if (self.state === "notice") {
      self.speed = 0;
      if (!prey) return rest(1);
      face(Math.atan2(prey.x - self.x, prey.z - self.z), 7, dt);
      if (self.time >= cfg.NOTICE) { high = unseen = 0; lost = false; spot = -1; enter("run", prey.id); }
      return;
    }
    if (self.state === "smash") { if (self.time >= cfg.SMASH.END) enter(self.target === null ? "walk" : "run", self.target); return; }
    if (self.state === "run") return hunt(prey, dt, gronks);
    // Nobody hunted: is anybody in front of him?
    for (const id of ignored) { const g = gronks.find((o) => o.id === id); if (!g || footing(g).reach) ignored.delete(id); }
    const spotted = gronks.filter((g) => !ignored.has(g.id) && !eaten.has(g.id) && !isSafe(g.x, g.z) && sees(g, (cfg.CONE * Math.PI) / 180)).sort((a, b) => flat(a) - flat(b))[0];
    if (spotted) { self.speed = 0; return enter("notice", spotted.id); }
    if (self.state === "idle") {
      self.speed = 0;
      if (self.time < wait || !roam.length) return;
      enter("walk");
      return;
    }
    if (goal < 0) { // pick somewhere to stroll to
      let place = -1;
      const me = here(), shut = !nav.linked(me, roam[0], gateOpen), from = shut && !cfg.BREAKS ? everywhere : roam; // shut in behind a gate: stroll around in there, or break it
      homing = shut && Boolean(cfg.BREAKS);
      for (let i = 0; i < 40 && place < 0; i++) { const n = from[Math.floor(Math.random() * from.length)], d = Math.hypot(nav.X(n) - self.x, nav.Z(n) - self.z); if (d > 3 && nav.linked(me, n, may)) place = n; }
      if (place < 0) return rest(2);
      if (go(place, cfg.WALK, 2.2, dt) === null) rest(2);
      return;
    }
    if (go(goal, cfg.WALK, 2.2, dt) !== false) rest(2 + Math.random() * 4);
  }

  // ---- Online: one player's game does the thinking, the others copy what it says ----
  const r3 = (n) => Math.round(n * 1000) / 1000;
  function pack() { return { s: STATES.indexOf(self.state), p: [self.x, self.y, self.z, self.yaw, self.speed, self.time].map(r3), v: self.variant, t: self.target }; }
  function copy(data) { // never trust what arrives
    if (!data || !STATES[data.s] || !Array.isArray(data.p) || data.p.length !== 6 || !data.p.every((v) => Number.isFinite(v) && Math.abs(v) < 500)) return;
    const [x, y, z, yaw, speed, time] = data.p, state = STATES[data.s], target = typeof data.t === "string" ? data.t.slice(0, 40) : null;
    if (Math.hypot(x - self.x, z - self.z) > 3 || Math.abs(y - self.y) > 1.5) Object.assign(self, { x, y, z, yaw });
    if (state !== self.state || target !== self.target || time < self.time - 0.7) {
      enter(state, target, { variant: Number.isInteger(data.v) && data.v >= 0 && data.v < (state === "smash" ? 64 : 3) ? data.v : 0 });
      self.time = time;
    }
    news = { x, y, z, yaw, speed: clamp(speed, 0, 9), age: 0 };
  }
  function follow(dt) {
    self.time += dt;
    if (!news) return;
    news.age += dt;
    const ahead = news.age < 0.4 ? news.speed * dt : 0; // carry on between two messages
    news.x += Math.sin(news.yaw) * ahead; news.z += Math.cos(news.yaw) * ahead;
    const blend = 1 - Math.exp(-dt * 12), dx = (news.x - self.x) * blend, dz = (news.z - self.z) * blend;
    self.x += dx; self.z += dz; self.gone += Math.hypot(dx, dz);
    self.y = nav.floor(self.x, self.y + (news.y - self.y) * blend, self.z) ?? news.y;
    self.yaw = wrap(self.yaw + wrap(news.yaw - self.yaw) * blend);
    self.speed += (news.speed - self.speed) * blend;
  }
  // Start again at home.
  function reset() {
    ignored.clear(); eaten.clear(); news = null; homing = false;
    Object.assign(self, { x: HOME.x, y: HOME.y, z: HOME.z, yaw: Math.random() * 6.28, speed: 0 });
    self.y = nav.floor(HOME.x, HOME.y, HOME.z) ?? HOME.y;
    rest(3);
  }
  reset();
  return { self, update, follow, pack, copy, reset, get way() { return way; } };
}
