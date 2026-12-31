// What a monster knows about the map: where it can stand, the way from A to B, and what it can see. No rendering here.
// It is worked out from the collision boxes in map.js while loading, so it follows every change to the map by itself.
import { GATES, MAP_BOXES } from "./map.js";

const CELL = 0.25;      // the map is cut into squares of this size, in metres
const WIDE = 0.4;       // room needed around the monster's middle
const TALL = 1.55;      // headroom it needs
const STEP = 0.3;       // the highest step it walks over: ramps and pallets, but no crates

// home: { x, y, z }, any spot on the floor it can reach. Everything that cannot be walked to from there is left out.
// forbidden(x, z): places it must never stand.
export function createNav(home, forbidden = () => false) {
  const gateBoxes = new Set(GATES.map((g) => g.box));
  const near = MAP_BOXES.filter((b) => !b.far); // not the pool of DON'T SPLASH: there is nothing to walk to there
  const solid = near.filter((b) => !b.clear && !gateBoxes.has(b)); // clear = glass and gratings: they do not block the view
  const standing = near.filter((b) => !gateBoxes.has(b) && b.kind !== "quiet");
  const x0 = Math.min(...standing.map((b) => b.min.x)), z0 = Math.min(...standing.map((b) => b.min.z));
  const nx = Math.ceil((Math.max(...standing.map((b) => b.max.x)) - x0) / CELL), nz = Math.ceil((Math.max(...standing.map((b) => b.max.z)) - z0) / CELL);
  const cx = (i) => x0 + (i + 0.5) * CELL, cz = (k) => z0 + (k + 0.5) * CELL;

  // ---- Every column of the map as a list of solid stretches [bottom, top] ----
  const columns = Array.from({ length: nx * nz }, () => []);
  for (const b of standing) {
    const tilted = b.cos !== undefined, top = tilted ? b.centre.z + b.half.y * b.sin : 0, reach = tilted ? b.half.z * b.cos : 0;
    const low = tilted ? top - reach : b.min.z, high = tilted ? top + reach : b.max.z;
    const i0 = Math.max(0, Math.ceil((b.min.x - x0) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor((b.max.x - x0) / CELL - 0.5));
    const k0 = Math.max(0, Math.ceil((low - z0) / CELL - 0.5)), k1 = Math.min(nz - 1, Math.floor((high - z0) / CELL - 0.5));
    for (let k = k0; k <= k1; k++) {
      const slope = tilted ? (cz(k) - b.centre.z) * b.sin : 0;
      const stretch = tilted ? [b.centre.y + (-b.half.y - slope) / b.cos, b.centre.y + (b.half.y - slope) / b.cos] : [b.min.y, b.max.y];
      for (let i = i0; i <= i1; i++) columns[i + nx * k].push(stretch);
    }
  }
  const tops = columns.map((list, c) => { // joined where they touch
    const joined = [];
    for (const [lo, hi] of list.sort((a, b) => a[0] - b[0])) {
      const last = joined.at(-1);
      if (last && lo <= last[1] + 0.02) last[1] = Math.max(last[1], hi); else joined.push([lo, hi]);
    }
    columns[c] = joined;
    return joined.filter(([, hi], n) => !joined[n + 1] || joined[n + 1][0] - hi > 0.5).map(([, hi]) => hi);
  });

  // ---- Places to stand ----
  const around = [], r = Math.ceil(WIDE / CELL);
  for (let k = -r; k <= r; k++) for (let i = -r; i <= r; i++) if (Math.hypot(i, k) * CELL <= WIDE) around.push([i, k]);
  const column = (i, k) => (i < 0 || k < 0 || i >= nx || k >= nz ? null : i + nx * k);
  function roomy(i, k, h) {
    for (const [a, b] of around) {
      const c = column(i + a, k + b);
      if (c === null || columns[c].some(([lo, hi]) => hi > h + STEP && lo < h + TALL)) return false;
      if (!tops[c].some((t) => Math.abs(t - h) <= STEP)) return false; // too close to an edge
    }
    return true;
  }
  const at = [], height = [], spots = tops.map(() => null); // at = which column, spots = column -> its places
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (const h of tops[i + nx * k]) {
    if (forbidden(cx(i), cz(k)) || !roomy(i, k, h)) continue;
    (spots[i + nx * k] ??= []).push(at.length);
    at.push(i + nx * k); height.push(h);
  }
  const count = at.length, X = (n) => cx(at[n] % nx), Z = (n) => cz(Math.floor(at[n] / nx));
  const placeIn = (c, h, by = STEP) => (c === null ? undefined : spots[c]?.find((n) => Math.abs(height[n] - h) <= by)) ?? -1;
  const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const next = new Int32Array(count * 8).fill(-1);
  for (let n = 0; n < count; n++) WAYS.forEach(([a, b], way) => { next[n * 8 + way] = placeIn(column((at[n] % nx) + a, Math.floor(at[n] / nx) + b), height[n]); });
  for (let n = 0; n < count; n++) WAYS.forEach(([a, b], way) => { // no cutting corners
    if (way > 3 && (next[n * 8 + (a > 0 ? 0 : 1)] < 0 || next[n * 8 + (b > 0 ? 2 : 3)] < 0)) next[n * 8 + way] = -1;
  });
  const tight = new Uint8Array(count), gateAt = new Int8Array(count).fill(-1), known = new Uint8Array(count);
  for (let n = 0; n < count; n++) {
    for (let way = 0; way < 8; way++) if (next[n * 8 + way] < 0) tight[n] = 1;
    GATES.forEach(({ box, y }, g) => {
      if (Math.abs(X(n) - box.centre.x) < box.half.x + 0.3 && Math.abs(Z(n) - box.centre.z) < box.half.z + 0.3 && Math.abs(height[n] - y) < 0.5) gateAt[n] = g;
    });
  }

  // The place nearest to a spot. rise: how far the floor may be above or below y. all = also places it cannot walk to. allowed(n): leaves places out.
  function nearest(x, y, z, within, rise, all = false, allowed = null) {
    const i = Math.floor((x - x0) / CELL), k = Math.floor((z - z0) / CELL), rings = Math.ceil(within / CELL);
    let best = -1, near = Infinity;
    for (let b = -rings; b <= rings; b++) for (let a = -rings; a <= rings; a++) {
      const c = column(i + a, k + b);
      if (c === null || !spots[c]) continue;
      for (const n of spots[c]) {
        const dy = Math.abs(height[n] - y), flat = Math.hypot(X(n) - x, Z(n) - z);
        if (dy > rise || flat > within || (!all && !known[n]) || (allowed && !allowed(n))) continue;
        const d = flat + dy * 0.6;
        if (d < near) { near = d; best = n; }
      }
    }
    return best;
  }
  const start = nearest(home.x, home.y, home.z, 2, 0.6, true);
  if (start < 0) throw new Error("The monster's home is not a place it can stand");
  known[start] = 1;
  for (const queue = [start]; queue.length;) {
    const n = queue.pop();
    for (let way = 0; way < 8; way++) { const m = next[n * 8 + way]; if (m >= 0 && !known[m]) { known[m] = 1; queue.push(m); } }
  }

  // With every gate closed the map falls apart into areas. Which area each place is in (-1 = under a gate), and what each gate joins.
  const area = new Int16Array(count).fill(-1), joins = GATES.map(() => new Set());
  let areas = 0;
  for (let first = 0; first < count; first++) {
    if (!known[first] || area[first] >= 0 || gateAt[first] >= 0) continue;
    area[first] = areas;
    for (const queue = [first]; queue.length;) {
      const n = queue.pop();
      for (let way = 0; way < 8; way++) {
        const m = next[n * 8 + way];
        if (m < 0) continue;
        if (gateAt[m] >= 0) joins[gateAt[m]].add(areas);
        else if (area[m] < 0) { area[m] = areas; queue.push(m); }
      }
    }
    areas++;
  }
  // Can it get from a to b with the gates as they are now?
  function linked(a, b, gateOpen) {
    if (a < 0 || b < 0) return false;
    const under = area[b] < 0 ? gateAt[b] : -1; // b is right under this gate
    if (under >= 0 && !gateOpen(under)) return false;
    if (area[a] === area[b] || area[a] < 0) return true;
    const reached = new Set([area[a]]);
    for (let grew = true; grew;) {
      grew = false;
      joins.forEach((sides, g) => {
        if (!gateOpen(g) || ![...sides].some((s) => reached.has(s))) return;
        for (const s of sides) if (!reached.has(s)) { reached.add(s); grew = true; }
      });
    }
    return under >= 0 ? [...joins[under]].some((s) => reached.has(s)) : reached.has(area[b]);
  }

  // ---- The way from one place to another (A*) ----
  const cost = new Float32Array(count), score = new Float32Array(count), from = new Int32Array(count), seen = new Int32Array(count), done = new Int32Array(count);
  let turn = 0;
  const heap = [];
  function push(n) {
    let i = heap.length;
    heap.push(n);
    while (i) { const up = (i - 1) >> 1; if (score[heap[up]] <= score[n]) break; heap[i] = heap[up]; i = up; }
    heap[i] = n;
  }
  function pop() {
    const first = heap[0], n = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= heap.length) break;
        if (child + 1 < heap.length && score[heap[child + 1]] < score[heap[child]]) child++;
        if (score[heap[child]] >= score[n]) break;
        heap[i] = heap[child]; i = child;
      }
      heap[i] = n;
    }
    return first;
  }
  // gateOpen(i): may it go under gate i right now? Returns a list of places, or null when there is no way.
  function path(a, b, gateOpen) {
    if (a < 0 || b < 0) return null;
    turn++; heap.length = 0;
    const bx = at[b] % nx, bz = Math.floor(at[b] / nx);
    const guess = (n) => { const dx = Math.abs((at[n] % nx) - bx), dz = Math.abs(Math.floor(at[n] / nx) - bz); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); };
    cost[a] = 0; score[a] = guess(a); from[a] = -1; seen[a] = turn; push(a);
    while (heap.length) {
      const n = pop();
      if (n === b) {
        const list = [];
        for (let m = b; m >= 0; m = from[m]) list.push(m);
        return list.reverse();
      }
      if (done[n] === turn) continue;
      done[n] = turn;
      for (let way = 0; way < 8; way++) {
        const m = next[n * 8 + way];
        if (m < 0 || done[m] === turn || (gateAt[m] >= 0 && !gateOpen(gateAt[m]))) continue;
        const c = cost[n] + (way > 3 ? 1.414 : 1) * (tight[m] ? 1.7 : 1); // rather not along the walls
        if (seen[m] === turn && c >= cost[m]) continue;
        seen[m] = turn; cost[m] = c; score[m] = c + guess(m); from[m] = n; push(m);
      }
    }
    return null;
  }
  // Can it walk in a straight line from (x, z) on floor height y to place b?
  function straight(x, y, z, b, gateOpen) {
    const dx = X(b) - x, dz = Z(b) - z, steps = Math.ceil(Math.hypot(dx, dz) / (CELL * 0.5));
    let h = y;
    for (let i = 1; i <= steps; i++) {
      const n = placeIn(column(Math.floor((x + (dx * i) / steps - x0) / CELL), Math.floor((z + (dz * i) / steps - z0) / CELL)), h);
      if (n < 0 || (gateAt[n] >= 0 && !gateOpen(gateAt[n]))) return false;
      h = height[n];
    }
    return Math.abs(h - height[b]) < 0.1;
  }
  // Height of the floor under (x, z), near height y, or null over a drop. Smooth on ramps.
  function floor(x, y, z, by = 0.45) {
    const u = (x - x0) / CELL - 0.5, v = (z - z0) / CELL - 0.5, i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k;
    let sum = 0, total = 0;
    for (const [di, dk, w] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) {
      const c = column(i + di, k + dk);
      if (c === null) continue;
      let best = null;
      for (const t of tops[c]) if (Math.abs(t - y) <= by && (best === null || Math.abs(t - y) < Math.abs(best - y))) best = t;
      if (best !== null) { sum += best * w; total += w; }
    }
    return total > 0.01 ? sum / total : null;
  }

  // ---- Lines through the map ----
  // Where the line from a towards b first meets one of these boxes: { t: 0-1, box, up: whether it is a floor }, or null.
  function hit(a, b, boxes) {
    let best = null;
    for (const box of boxes) {
      const { centre: c, half: h } = box, tilted = box.cos !== undefined, cs = tilted ? box.cos : 1, sn = tilted ? box.sin : 0;
      const oy = a.y - c.y, dy = b.y - a.y, turn = box.turn;
      let ox = a.x - c.x, oz = a.z - c.z, dx = b.x - a.x, dz = b.z - a.z;
      if (turn) [ox, oz, dx, dz] = [ox * turn.c - oz * turn.s, ox * turn.s + oz * turn.c, dx * turn.c - dz * turn.s, dx * turn.s + dz * turn.c];
      const o = [ox, oy * cs + oz * sn, oz * cs - oy * sn], d = [dx, dy * cs + dz * sn, dz * cs - dy * sn], half = [h.x, h.y, h.z];
      let near = 0, far = best ? best.t : 1, axis = -1, miss = false;
      for (let i = 0; i < 3 && !miss; i++) {
        if (Math.abs(d[i]) < 1e-9) { miss = Math.abs(o[i]) > half[i]; continue; }
        const t = -o[i] / d[i], w = half[i] / Math.abs(d[i]);
        if (t - w > near) { near = t - w; axis = i; }
        far = Math.min(far, t + w);
        miss = near > far;
      }
      if (miss || axis < 0) continue;
      best = { t: near, box, up: axis === 1 && d[1] < 0 };
    }
    return best;
  }
  return {
    count, X, Z, H: (n) => height[n],
    // The place where somebody stands who is at (x, y, z). Not one under a shut gate: from there both sides would seem to be open.
    standing(x, y, z, within, rise, gateOpen) { const n = nearest(x, y, z, within, rise, false, (m) => gateAt[m] < 0 || gateOpen(gateAt[m])); return n >= 0 ? n : nearest(x, y, z, within, rise); },
    nearest, linked, path, straight, floor, hit,
    sees: (a, b) => !hit(a, b, solid),
    gated: (a, b) => Boolean(hit(a, b, gateBoxes)), // is there a closed gate between them? He can look through one, but not reach through
    gateAhead(a, b) { const h = hit(a, b, gateBoxes); return h ? GATES.findIndex((g) => g.box === h.box) : -1; }, // which closed gate that is, or -1
    places: () => { const list = []; for (let n = 0; n < count; n++) if (known[n]) list.push(n); return list; }
  };
}
