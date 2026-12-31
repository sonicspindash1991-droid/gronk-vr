// Turns the room list in map.js into walls, collision and baked light. No rendering here.
//
// The map starts as solid rock. Each room in map.js hollows out a box of air, and each
// "fill" puts a box of rock back (pillars, beams). Walls, floors and ceilings are simply
// wherever air meets rock, so there can never be a gap or a flickering double wall.

const DIRS = [[0, -1], [0, 1], [1, -1], [1, 1], [2, -1], [2, 1]]; // [axis, direction out of the air]

export function carve(ops, pad = 1) {
  const cuts = [0, 1, 2].map((axis) => {
    const all = ops.flatMap((op) => op.box[axis]);
    return [...new Set([Math.min(...all) - pad, ...all, Math.max(...all) + pad])].sort((a, b) => a - b);
  });
  const n = cuts.map((c) => c.length - 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const cells = new Int16Array(n[0] * n[1] * n[2]).fill(-1);
  const position = cuts.map((c) => new Map(c.map((value, index) => [value, index])));
  ops.forEach((op, index) => {
    const [x, y, z] = op.box.map((range, axis) => range.map((value) => position[axis].get(value)));
    for (let k = z[0]; k < z[1]; k++) for (let j = y[0]; j < y[1]; j++) for (let i = x[0]; i < x[1]; i++) cells[at(i, j, k)] = index;
  });
  const cell = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? -1 : cells[at(i, j, k)]);
  const air = (c) => c >= 0 && !ops[c].fill;

  const faces = [];
  const edges = []; // where a wall meets the floor, for skirting boards
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    const here = cell(i, j, k);
    if (!air(here)) continue;
    const room = ops[here];
    const lo = [cuts[0][i], cuts[1][j], cuts[2][k]], hi = [cuts[0][i + 1], cuts[1][j + 1], cuts[2][k + 1]];
    for (const [axis, sign] of DIRS) {
      const step = [0, 0, 0];
      step[axis] = sign;
      const beside = cell(i + step[0], j + step[1], k + step[2]);
      if (air(beside)) continue;
      const rock = beside >= 0 ? ops[beside] : null;
      const kind = axis !== 1 ? "wall" : sign < 0 ? "floor" : "ceiling";
      const plane = sign < 0 ? lo[axis] : hi[axis];
      faces.push({ axis, normal: -sign, plane, lo, hi, material: rock?.[kind] ?? room[kind], room });
      if (kind === "wall" && room.skirting && !air(cell(i, j - 1, k))) {
        const along = axis === 0 ? 2 : 0;
        edges.push({ axis, normal: -sign, plane, y: lo[1], from: lo[along], to: hi[along], room });
      }
    }
  }

  // Collision: rock cells that touch air, joined into as few boxes as possible.
  const open = new Uint8Array(cells.length);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    if (air(cell(i, j, k))) continue;
    search: for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++)
      if (air(cell(i + a, j + b, k + c))) { open[at(i, j, k)] = 1; break search; }
  }
  const boxes = [];
  const clear = (i0, i1, j0, j1, k0, k1) => {
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (!open[at(i, j, k)]) return false;
    return true;
  };
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    if (!open[at(i, j, k)]) continue;
    let i1 = i + 1, j1 = j + 1, k1 = k + 1;
    while (i1 < n[0] && clear(i1, i1 + 1, j, j1, k, k1)) i1++;
    while (k1 < n[2] && clear(i, i1, j, j1, k1, k1 + 1)) k1++;
    while (j1 < n[1] && clear(i, i1, j1, j1 + 1, k, k1)) j1++;
    for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) open[at(a, b, c)] = 0;
    let low = j; // floors go down as deep as there is rock: something heavy that lands on you must not push you out through the bottom of a thin one
    const rock = (b) => { for (let c = k; c < k1; c++) for (let a = i; a < i1; a++) if (air(cell(a, b, c))) return false; return true; };
    while (low > 0 && rock(low - 1)) low--;
    const lo = [cuts[0][i], cuts[1][low], cuts[2][k]], hi = [cuts[0][i1], cuts[1][j1], cuts[2][k1]];
    boxes.push({ centre: lo.map((v, a) => (v + hi[a]) / 2), size: lo.map((v, a) => hi[a] - v) });
  }
  return { faces, edges: joinEdges(edges), boxes };
}

function joinEdges(edges) {
  const lines = new Map();
  for (const e of edges) {
    const key = `${e.axis},${e.normal},${e.plane},${e.y}`;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push(e);
  }
  const joined = [];
  for (const line of lines.values()) {
    line.sort((a, b) => a.from - b.from);
    let current = null;
    for (const e of line) {
      if (current && Math.abs(current.to - e.from) < 1e-6) current.to = e.to;
      else joined.push(current = { ...e });
    }
  }
  return joined;
}

// ---- Baked light ----
// A coarse 25 cm picture of what is solid, used to cast shadows while the map loads.
const VOXEL = 0.25;
const ROCK = 1, PROP = 2, MESH = 3; // MESH = see-through grating: lets half the light through

export class LightBaker {
  constructor(ops, lights) {
    const all = [0, 1, 2].map((axis) => ops.flatMap((op) => op.box[axis]));
    this.min = all.map((v) => Math.min(...v) - 0.5);
    this.n = all.map((v, axis) => Math.ceil((Math.max(...v) + 0.5 - this.min[axis]) / VOXEL));
    this.grid = new Uint8Array(this.n[0] * this.n[1] * this.n[2]).fill(ROCK);
    this.rooms = ops.filter((op) => !op.fill && op.ambient);
    this.lights = lights;
    this.probes = null;
    for (const op of ops) this.fill(op.box, op.fill ? ROCK : 0);
  }
  // Mark every voxel whose centre is inside the box. test(x, y, z) can narrow it down (ramps).
  fill(box, value, onlyAir = false, test = null) {
    const range = box.map(([a, b], axis) => [
      Math.max(0, Math.ceil((a - this.min[axis]) / VOXEL - 0.5 - 1e-6)),
      Math.min(this.n[axis] - 1, Math.floor((b - this.min[axis]) / VOXEL - 0.5 - 1e-6))
    ]);
    for (let k = range[2][0]; k <= range[2][1]; k++) for (let j = range[1][0]; j <= range[1][1]; j++) for (let i = range[0][0]; i <= range[0][1]; i++) {
      const index = i + this.n[0] * (j + this.n[1] * k);
      if (onlyAir && this.grid[index] !== 0) continue;
      if (test && !test(this.min[0] + (i + 0.5) * VOXEL, this.min[1] + (j + 0.5) * VOXEL, this.min[2] + (k + 0.5) * VOXEL)) continue;
      this.grid[index] = value;
    }
  }
  addProp(box) { this.fill(box, PROP, true); }
  addMesh(box) { this.fill(box, MESH, true); }
  // How much light gets from a to b: 1 = clear, 0 = blocked. seeProps false = only walls cast shadows.
  clear(ax, ay, az, bx, by, bz, seeProps) {
    const { min, n, grid } = this;
    let x = (ax - min[0]) / VOXEL, y = (ay - min[1]) / VOXEL, z = (az - min[2]) / VOXEL;
    const dx = (bx - ax) / VOXEL, dy = (by - ay) / VOXEL, dz = (bz - az) / VOXEL;
    let i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const ei = Math.floor(x + dx), ej = Math.floor(y + dy), ek = Math.floor(z + dz);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const di = Math.abs(1 / dx), dj = Math.abs(1 / dy), dk = Math.abs(1 / dz); // Infinity when parallel
    let ti = dx ? (dx > 0 ? i + 1 - x : x - i) * di : Infinity;
    let tj = dy ? (dy > 0 ? j + 1 - y : y - j) * dj : Infinity;
    let tk = dz ? (dz > 0 ? k + 1 - z : z - k) * dk : Infinity;
    let light = 1;
    for (let guard = 0; guard < 400; guard++) {
      if (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2]) return light;
      const v = grid[i + n[0] * (j + n[1] * k)];
      if (v === ROCK || (v === PROP && seeProps)) return 0;
      if (v === MESH) light *= 0.72;
      if (i === ei && j === ej && k === ek) return light;
      if (ti < tj && ti < tk) { if (ti > 1) return light; i += si; ti += di; }
      else if (tj < tk) { if (tj > 1) return light; j += sj; tj += dj; }
      else { if (tk > 1) return light; k += sk; tk += dk; }
    }
    return light;
  }
  ambient(x, y, z, out) {
    let total = 1e-6, r = 0, g = 0, b = 0;
    for (const room of this.rooms) {
      const [bx, by, bz] = room.box;
      const d = Math.max(bx[0] - x, x - bx[1], 0) + Math.max(by[0] - y, y - by[1], 0) + Math.max(bz[0] - z, z - bz[1], 0);
      if (d > 2.5) continue;
      const w = Math.exp(-d * 3.5);
      total += w; r += room.ambient[0] * w; g += room.ambient[1] * w; b += room.ambient[2] * w;
    }
    out[0] = r / total; out[1] = g / total; out[2] = b / total;
  }
  // ---- Light that comes back from walls and floors ----
  // patches: pieces of wall, floor and ceiling, { x, y, z, n: [nx, ny, nz], area, light: [r, g, b] }, light = what the lamps throw on it.
  // In every room hangs a coarse grid of spots that know how much light reaches them from each of the six sides. bounce() mixes the ones around a point.
  collect(patches) {
    const n = this.min.map((lo, axis) => Math.ceil((this.n[axis] * VOXEL) / PROBE[axis]) + 1), values = new Float32Array(n[0] * n[1] * n[2] * 18), used = new Uint8Array(n[0] * n[1] * n[2]);
    const near = new Map(), key = (x, z) => `${Math.floor(x / REACH)},${Math.floor(z / REACH)}`;
    for (const p of patches) { const k = key(p.x, p.z); if (!near.has(k)) near.set(k, []); near.get(k).push(p); }
    for (let k = 0; k < n[2]; k++) for (let i = 0; i < n[0]; i++) {
      const x = this.min[0] + i * PROBE[0], z = this.min[2] + k * PROBE[2], around = [];
      for (const a of [-REACH, 0, REACH]) for (const b of [-REACH, 0, REACH]) around.push(...near.get(key(x + a, z + b)) ?? []);
      if (!around.length) continue;
      for (let j = 0; j < n[1]; j++) {
        const y = this.min[1] + j * PROBE[1], [a, b, c] = [x, y, z].map((v, axis) => Math.floor((v - this.min[axis]) / VOXEL));
        if (a >= this.n[0] || b >= this.n[1] || c >= this.n[2] || this.grid[a + this.n[0] * (b + this.n[1] * c)] === ROCK) continue;
        const at = i + n[0] * (j + n[1] * k);
        used[at] = 1;
        for (const p of around) {
          const dx = p.x - x, dy = p.y - y, dz = p.z - z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > REACH * REACH || d2 < 0.01) continue;
          const d = Math.sqrt(d2), facing = -(dx * p.n[0] + dy * p.n[1] + dz * p.n[2]) / d;
          if (facing <= 0.02 || !this.clear(x, y, z, p.x, p.y, p.z, false)) continue;
          const share = (BOUNCE * facing * p.area) / (Math.PI * d2 + p.area);
          for (const [axis, v] of [dx / d, dy / d, dz / d].entries()) {
            const o = at * 18 + (axis * 2 + (v > 0 ? 1 : 0)) * 3, s = share * Math.abs(v);
            values[o] += p.light[0] * s; values[o + 1] += p.light[1] * s; values[o + 2] += p.light[2] * s;
          }
        }
      }
    }
    this.probes = { n, values, used };
  }
  // Adds the light that comes back from the room to out, for a surface at a point that faces (nx, ny, nz).
  bounce(x, y, z, nx, ny, nz, amount, out) {
    if (!this.probes) return;
    const { n, values, used } = this.probes, f = [(x - this.min[0]) / PROBE[0], (y - this.min[1]) / PROBE[1], (z - this.min[2]) / PROBE[2]], [i, j, k] = f.map(Math.floor);
    if (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2]) return;
    const sides = [nx * nx, ny * ny, nz * nz], away = [nx > 0 ? 1 : 0, ny > 0 ? 1 : 0, nz > 0 ? 1 : 0];
    let total = 1e-4, r = 0, g = 0, b = 0;
    for (let c = 0; c < 8; c++) {
      const a0 = i + (c & 1), a1 = j + ((c >> 1) & 1), a2 = k + (c >> 2);
      if (a0 >= n[0] || a1 >= n[1] || a2 >= n[2]) continue;
      const at = a0 + n[0] * (a1 + n[1] * a2);
      if (!used[at]) continue;
      let w = 0.02 + (1 - Math.abs(f[0] - a0)) * (1 - Math.abs(f[1] - a1)) * (1 - Math.abs(f[2] - a2));
      if (!this.clear(x, y, z, this.min[0] + a0 * PROBE[0], this.min[1] + a1 * PROBE[1], this.min[2] + a2 * PROBE[2], false)) w *= 0.002; // on the other side of a wall
      total += w;
      for (let axis = 0; axis < 3; axis++) {
        const o = at * 18 + (axis * 2 + away[axis]) * 3, s = w * sides[axis];
        r += values[o] * s; g += values[o + 1] * s; b += values[o + 2] * s;
      }
    }
    out[0] += (r / total) * amount; out[1] += (g / total) * amount; out[2] += (b / total) * amount;
  }
  // Corner darkening: how open the space around a surface is, 0..1.
  openness(x, y, z, nx, ny, nz) {
    let sum = 0, total = 0;
    for (const [a, b, c] of RAYS) {
      let facing = a * nx + b * ny + c * nz, dx = a, dy = b, dz = c;
      if (facing < 0) { dx = -a; dy = -b; dz = -c; facing = -facing; }
      if (facing < 0.12) continue;
      total += facing;
      if (this.clear(x, y, z, x + dx * 0.5, y + dy * 0.5, z + dz * 0.5, true) > 0) {
        sum += facing * 0.55;
        if (this.clear(x, y, z, x + dx * 1.5, y + dy * 1.5, z + dz * 1.5, true) > 0) sum += facing * 0.45;
      }
    }
    return total ? sum / total : 1;
  }
  // Light arriving at a point on a surface, before tone(). soft = area shadows + corner darkening.
  sample(x, y, z, nx, ny, nz, soft, out) { this.glow(x, y, z, nx, ny, nz, soft, out); return this.lamps(x, y, z, nx, ny, nz, soft, out); }
  soft(x, y, z, nx, ny, nz, out) { return this.glow(x, y, z, nx, ny, nz, true, out); }
  // Everything but the lamps themselves: the light of the room.
  glow(x, y, z, nx, ny, nz, soft, out) {
    this.ambient(x, y, z, out);
    if (this.probes && x < this.min[0] + this.n[0] * VOXEL) for (let c = 0; c < 3; c++) out[c] *= BASE;
    const px = x + nx * 0.13, py = y + ny * 0.13, pz = z + nz * 0.13;
    const open = soft ? 0.35 + 0.65 * this.openness(px, py, pz, nx, ny, nz) : 1;
    const lean = soft ? 1 : 2.4; // light leans to one side a little, which gives plain shapes some form
    const fill = open * (0.92 + 0.16 * ny + lean * (0.1 * nx + 0.07 * nz));
    out[0] *= fill; out[1] *= fill; out[2] *= fill;
    this.bounce(px, py, pz, nx, ny, nz, open, out);
    return out;
  }
  // Only what comes straight from the lamps, added to out.
  lamps(x, y, z, nx, ny, nz, soft, out) {
    const px = x + nx * 0.13, py = y + ny * 0.13, pz = z + nz * 0.13;
    for (const light of this.lights) {
      const dx = light.x - x, dy = light.y - y, dz = light.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > light.range * light.range) continue;
      const d = Math.sqrt(d2);
      const facing = (dx * nx + dy * ny + dz * nz) / (d + 1e-6);
      const lambert = soft ? facing : facing * 0.75 + 0.25;
      if (lambert <= 0) continue;
      let seen = 0;
      if (soft && light.size) {
        for (const [a, b] of AREA) seen += this.clear(px, py, pz, light.x + a * light.size[0], light.y, light.z + b * light.size[1], true) / AREA.length;
      } else seen = this.clear(px, py, pz, light.x, light.y, light.z, soft);
      if (!seen) continue;
      const edge = 1 - (d / light.range) ** 4;
      const down = light.down ? 1 - light.down + light.down * Math.max(0, dy / (d + 1e-6)) ** 3 : 1; // a lamp with a hood shines down
      const power = (light.power * lambert * seen * edge * edge * down) / (d2 + 0.12);
      out[0] += light.color[0] * power; out[1] += light.color[1] * power; out[2] += light.color[2] * power;
    }
    return out;
  }
}
const PROBE = [2, 1.5, 2]; // metres between two of those spots
const REACH = 9;           // how far light that comes back is followed
const BOUNCE = 0.8;        // how much of it comes back; more than one wall really gives, for the light that goes on to the next one
const BASE = 0.3;          // the share of a room's `ambient` that is still there, whatever the lamps do
const AREA = [[-0.4, -0.4], [0.4, -0.3], [-0.3, 0.4], [0.4, 0.4]];
const RAYS = [];
for (let i = 0; i < 13; i++) { // even spread of directions over half a sphere; openness() flips them to face out
  const up = (i + 0.5) / 13, turn = i * 2.39996, flat = Math.sqrt(1 - up * up);
  RAYS.push([Math.cos(turn) * flat, up, Math.sin(turn) * flat]);
}
// Rolls bright light off smoothly instead of clipping it, and keeps dark corners dark.
export const tone = (v) => { const k = Math.max(0, v) ** 1.3; return (1.62 * k) / (k + 0.72); };
