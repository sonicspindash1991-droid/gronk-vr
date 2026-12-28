// The rules of a round of DON'T SPLASH. No drawing, no network and no moving here.
// One player's game decides (the leader, see splash.js); the others copy what it says and let the clock run on by themselves in between.
//
// idle   nobody in the lobby
// count  the timer in the lobby runs down from 15; whoever is in the lobby at 0 plays
// play   get across before the time is over
// flood  time is over: the water comes up, only the room on the other side is safe
// clear  everybody who is left has made it: a moment later the next level starts
export const ROUND = {
  COUNT: 15,             // seconds in the lobby
  FIRST: 240, LESS: 30, LEAST: 30, // seconds for level 1, how much less each level gets, and the least there is
  FLOOD: 8, CLEAR: 4,
  SETTLE: 4,             // after a level starts, everybody gets this long to appear in the hall before they count as gone
  GONE: 1.5              // somebody who is out of the hall for this long is no longer part of the round
};
export const PHASES = ["idle", "count", "play", "flood", "clear"];
export const timeFor = (level) => Math.max(ROUND.LEAST, ROUND.FIRST - ROUND.LESS * (level - 1));
export const clockWords = (seconds) => { const s = Math.max(0, Math.ceil(seconds - 0.001)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function createRound() {
  const now = { phase: "idle", level: 1, left: ROUND.COUNT, seed: 1, alive: [], rev: 0, age: 0 };
  const away = new Map(); // id -> seconds they have been out of the hall
  function enter(phase, left, more = {}) { Object.assign(now, { phase, left, age: 0, rev: now.rev + 1 }, more); away.clear(); }
  function start(level, alive) { enter("play", timeFor(level), { level, alive, seed: 1 + Math.floor(Math.random() * 1e9) }); }
  const running = () => ["play", "flood", "clear"].includes(now.phase);
  return {
    now, running,
    // Which level is this exactly? Changes with every new one.
    get key() { return running() ? `${now.seed}:${now.level}` : ""; },
    // Undertow has somebody.
    out(id) { if (now.alive.includes(id)) now.alive = now.alive.filter((x) => x !== id); },
    // people: everybody on this map, [{ id, part: "lobby", "hall" or "goal" }]. lead: do I decide? busy: is Undertow still at work? Then the round is not over yet. Returns true when something changed.
    step(dt, people, lead, busy = false) {
      const before = now.rev;
      now.age += dt;
      if (now.phase !== "idle") now.left = Math.max(0, now.left - dt);
      if (!lead) return false;
      const waiting = people.filter((p) => p.part === "lobby").map((p) => p.id), part = new Map(people.map((p) => [p.id, p.part]));
      if (now.phase === "idle") { if (waiting.length) enter("count", ROUND.COUNT, { level: 1, alive: [] }); }
      else if (now.phase === "count") {
        if (!waiting.length) enter("idle", ROUND.COUNT);
        else if (now.left <= 0) start(1, waiting);
      } else {
        if (now.age > ROUND.SETTLE) for (const id of now.alive) {
          const gone = part.get(id) === "hall" || part.get(id) === "goal" ? 0 : (away.get(id) ?? 0) + dt;
          away.set(id, gone);
          if (gone > ROUND.GONE) this.out(id);
        }
        const across = now.age > 1 && now.alive.every((id) => part.get(id) === "goal");
        if (!now.alive.length) { if (!busy) enter("idle", ROUND.COUNT); }
        else if (now.phase === "clear") { if (now.left <= 0) start(now.level + 1, now.alive); }
        else if (across) enter("clear", ROUND.CLEAR);
        else if (now.left <= 0) {
          if (now.phase === "play") enter("flood", ROUND.FLOOD);
          else { now.alive = now.alive.filter((id) => part.get(id) === "goal"); if (now.alive.length) enter("clear", ROUND.CLEAR); }
        }
      }
      return now.rev !== before;
    },
    // ---- Online ----
    pack: () => ({ p: PHASES.indexOf(now.phase), l: now.level, t: Math.round(now.left * 100) / 100, s: now.seed, a: now.alive, r: now.rev, g: Math.round(now.age * 10) / 10 }),
    // Never trust what arrives. fromLeader: did it come from whoever decides? Returns true when it was taken over.
    copy(data, fromLeader) {
      const fine = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
      if (!data || !PHASES[data.p] || !fine(data.l, 1, 999) || !fine(data.t, 0, 600) || !fine(data.s, 1, 1e9) || !fine(data.r, 0, 1e9) || !fine(data.g, 0, 1e5) || !Array.isArray(data.a) || data.a.length > 16 || !data.a.every((id) => typeof id === "string" && id.length < 40)) return false;
      if (data.r < now.rev || (data.r === now.rev && !fromLeader)) return false;
      const fresh = data.r !== now.rev;
      Object.assign(now, { phase: PHASES[data.p], level: Math.floor(data.l), seed: Math.floor(data.s), rev: data.r, alive: fresh ? data.a : now.alive.filter((id) => data.a.includes(id)), age: data.g });
      if (fresh || Math.abs(now.left - data.t) > 0.4) now.left = data.t; // no jumping back and forth over a small difference
      if (fresh) away.clear();
      return true;
    },
    reset() { Object.assign(now, { phase: "idle", level: 1, left: ROUND.COUNT, alive: [], rev: 0, age: 0 }); away.clear(); }
  };
}
