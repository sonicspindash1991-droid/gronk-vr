# Makes the map's prop models in models/*.obj. Run from the project folder:
#   python tools/make_models.py          (needs: pip install numpy)
# Every model stands on y = 0, is centred on x/z and faces +z. Sizes are metres.
# "usemtl" names are the material names in scripts/world.js.
# The material "paint" is a placeholder: map.js picks its colour per prop.
import math, os
import numpy as np

V = lambda *a: np.array(a, float)


def rot(axis, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return {"x": np.array([[1, 0, 0], [0, c, -s], [0, s, c]]),
            "y": np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]),
            "z": np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]


class Model:
    def __init__(self):
        self.faces = []            # (material, points, normals, uvs)
        self.stack = []

    # -- transforms: with m.at((x,y,z), R): ... --
    def at(self, move=(0, 0, 0), R=np.eye(3)):
        m = self
        class Ctx:
            def __enter__(s): m.stack.append((V(*move), R))
            def __exit__(s, *a): m.stack.pop()
        return Ctx()

    def poly(self, mat, pts, normals=None, uvs=None):
        pts = [V(*p) for p in pts]
        n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
        if np.linalg.norm(n) < 1e-12 and len(pts) > 3: n = np.cross(pts[2] - pts[0], pts[3] - pts[0])
        l = np.linalg.norm(n)
        if l < 1e-12: return
        n = n / l
        if uvs is None:
            k = int(np.argmax(np.abs(n)))
            uvs = [((p[2], p[1]) if k == 0 else (p[0], p[2]) if k == 1 else (p[0], p[1])) for p in pts]
        normals = [V(*q) for q in normals] if normals is not None else [n] * len(pts)
        for move, R in reversed(self.stack):
            pts = [R @ p + move for p in pts]
            normals = [R @ q for q in normals]
        self.faces.append((mat, pts, normals, uvs))

    def convex(self, mat, faces, centre):
        """Flat faces of a convex solid; winding is fixed automatically."""
        for f in faces:
            f = [V(*p) for p in f]
            n = np.cross(f[1] - f[0], f[2] - f[0])
            if np.dot(n, sum(f) / len(f) - V(*centre)) < 0: f = f[::-1]
            self.poly(mat, f)

    def box(self, mat, c, s, bevel=0.0, taper=(1, 1)):
        """c = centre, s = size, taper = (x, z) scale of the top."""
        c, h = V(*c), V(*s) / 2
        b = min(bevel, *(h * 0.98))
        def corner(sx, sy, sz, inset):
            k = V(taper[0] if sy > 0 else 1, 1, taper[1] if sy > 0 else 1)
            q = V(sx * h[0], sy * h[1], sz * h[2])
            for i in range(3):
                if i != inset and b > 0: q[i] -= math.copysign(b, q[i])
            return c + q * k
        S = (-1, 1); faces = []
        for ax in range(3):
            o = [i for i in range(3) if i != ax]
            for s0 in S:
                quad = []
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    k = [0, 0, 0]; k[ax] = s0; k[o[0]] = u; k[o[1]] = v
                    quad.append(corner(*k, ax))
                faces.append(quad)
        if b > 0:
            for a in range(3):                      # bevelled edges along axis a
                o = [i for i in range(3) if i != a]
                for u in S:
                    for v in S:
                        ks = []
                        for e in S:
                            k = [0, 0, 0]; k[a] = e; k[o[0]] = u; k[o[1]] = v; ks.append(k)
                        faces.append([corner(*ks[0], o[0]), corner(*ks[1], o[0]), corner(*ks[1], o[1]), corner(*ks[0], o[1])])
            for a in S:
                for u in S:
                    for v in S: faces.append([corner(a, u, v, i) for i in range(3)])
        self.convex(mat, faces, c)

    def lathe(self, mat, profile, seg=16, c=(0, 0, 0), axis="y", smooth=True, phase=0.0, cap=True):
        """profile = [(radius, height), ...] from bottom to top, spun around the axis."""
        c = V(*c); R = {"y": np.eye(3), "x": rot("z", -90), "z": rot("x", 90)}[axis]
        ring = [(math.cos(2 * math.pi * (i + phase) / seg), math.sin(2 * math.pi * (i + phase) / seg)) for i in range(seg + 1)]
        rmax = max(p[0] for p in profile); v0 = 0
        with self.at(c, R):
            for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
                dl = math.hypot(r1 - r0, y1 - y0)
                if dl < 1e-9: continue
                nr, ny = (y1 - y0) / dl, -(r1 - r0) / dl
                for i in range(seg):
                    (c0, s0), (c1, s1) = ring[i], ring[i + 1]
                    pts = [(c0 * r0, y0, s0 * r0), (c0 * r1, y1, s0 * r1), (c1 * r1, y1, s1 * r1), (c1 * r0, y0, s1 * r0)]
                    if smooth: ns = [(c0 * nr, ny, s0 * nr)] * 2 + [(c1 * nr, ny, s1 * nr)] * 2
                    else:
                        cm, sm = c0 + c1, s0 + s1; k = math.hypot(cm, sm)
                        ns = [(cm / k * nr, ny, sm / k * nr)] * 4
                    u0, u1 = 2 * math.pi * rmax * i / seg, 2 * math.pi * rmax * (i + 1) / seg
                    uv = [(u0, v0), (u0, v0 + dl), (u1, v0 + dl), (u1, v0)]
                    if r0 < 1e-6: pts, ns, uv = [pts[0], pts[1], pts[2]], [ns[0], ns[1], ns[2]], uv[:3]
                    elif r1 < 1e-6: pts, ns, uv = [pts[0], pts[1], pts[3]], [ns[0], ns[1], ns[3]], [uv[0], uv[1], uv[3]]
                    self.poly(mat, pts, ns, uv)
                v0 += dl
            if cap:
                r, y = profile[0]
                if r > 1e-6: self.poly(mat, [(a * r, y, b * r) for a, b in ring[:-1]])
                r, y = profile[-1]
                if r > 1e-6: self.poly(mat, [(a * r, y, b * r) for a, b in ring[:-1]][::-1])

    def cyl(self, mat, c, r, h, axis="y", seg=16, r2=None, smooth=True, phase=0.0):
        self.lathe(mat, [(r, -h / 2), (r if r2 is None else r2, h / 2)], seg, c, axis, smooth, phase)

    def ball(self, mat, c, r, seg=16, rings=10, squash=(1, 1, 1)):
        prof = [(r * math.sin(math.pi * i / rings), -r * math.cos(math.pi * i / rings)) for i in range(rings + 1)]
        c = V(*c); sq = V(*squash); start = len(self.faces)
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            for i in range(seg):
                a0, a1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
                pts = [V(math.cos(a) * q, y, math.sin(a) * q) for a, q, y in ((a0, r0, y0), (a0, r1, y1), (a1, r1, y1), (a1, r0, y0))]
                if r0 < 1e-6: pts = pts[:3]
                elif r1 < 1e-6: pts = [pts[0], pts[1], pts[3]]
                ns = [(p / r / sq) for p in pts]; ns = [n / np.linalg.norm(n) for n in ns]
                self.poly(mat, [c + p * sq for p in pts], ns)

    def tube(self, mat, path, r, seg=8, closed=False):
        """Round bar following a list of points."""
        P = [V(*p) for p in path]; n = len(P); rings = []; up = V(0, 1, 0)
        for i in range(n):
            a, b = P[(i - 1) % n if closed else max(i - 1, 0)], P[(i + 1) % n if closed else min(i + 1, n - 1)]
            t = (b - a) / np.linalg.norm(b - a)
            u = np.cross(t, up)
            if np.linalg.norm(u) < 1e-3: u = np.cross(t, V(1, 0, 0))
            u /= np.linalg.norm(u); w = np.cross(u, t)
            if rings and np.dot(rings[-1][1], u) < 0 and not closed: u, w = -u, -w
            rings.append((P[i], u, w))
        L = 0
        for i in range(n if closed else n - 1):
            (p, u, w), (q, u2, w2) = rings[i], rings[(i + 1) % n]; d = np.linalg.norm(q - p)
            for k in range(seg):
                a, b = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
                n0, n1 = u * math.cos(a) + w * math.sin(a), u * math.cos(b) + w * math.sin(b)
                m0, m1 = u2 * math.cos(a) + w2 * math.sin(a), u2 * math.cos(b) + w2 * math.sin(b)
                f = [p + n0 * r, q + m0 * r, q + m1 * r, p + n1 * r]; N = [n0, m0, m1, n1]
                uv = [(k * r, L), (k * r, L + d), (k * r + r, L + d), (k * r + r, L)]
                if np.dot(np.cross(f[1] - f[0], f[2] - f[0]), n0 + n1) < 0: f, N, uv = f[::-1], N[::-1], uv[::-1]
                self.poly(mat, f, N, uv)
            L += d

    def extrude(self, mat, outline, z0, z1, side=None):
        """Convex outline [(x, y)...] pushed from z0 to z1."""
        c = V(*(np.mean([p[0] for p in outline]), np.mean([p[1] for p in outline]), (z0 + z1) / 2))
        self.convex(mat, [[(x, y, z1) for x, y in outline], [(x, y, z0) for x, y in outline]], c)
        n = len(outline)
        self.convex(side or mat, [[(*outline[i], z0), (*outline[(i + 1) % n], z0), (*outline[(i + 1) % n], z1), (*outline[i], z1)] for i in range(n)], c)

    def screen(self, mat, c, w, h, R=np.eye(3)):
        """A picture quad facing +z with 0..1 texture coordinates."""
        with self.at(c, R):
            self.poly(mat, [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])

    def save(self, name):
        os.makedirs("models", exist_ok=True)
        vs, ns, ts, out = {}, {}, {}, []
        def idx(table, key): return table.setdefault(key, len(table) + 1)
        fm = lambda a, d: tuple(round(float(x), d) + 0.0 for x in a)
        by = {}
        for f in self.faces: by.setdefault(f[0], []).append(f)
        for mat, fs in by.items():
            out.append(f"usemtl {mat}")
            for _, p, n, t in fs:
                out.append("f " + " ".join(f"{idx(vs, fm(a, 4))}/{idx(ts, fm(c, 3))}/{idx(ns, fm(b, 3))}" for a, b, c in zip(p, n, t)))
        with open(f"models/{name}.obj", "w", newline="\n") as fh:
            fh.write(f"# gronk prop: {name} (made by tools/make_models.py)\no {name}\n")
            for k in vs: fh.write("v %g %g %g\n" % k)
            for k in ts: fh.write("vt %g %g\n" % k)
            for k in ns: fh.write("vn %g %g %g\n" % k)
            fh.write("\n".join(out) + "\n")
        tris = sum(len(f[1]) - 2 for f in self.faces)
        print(f"{name:16s} {tris:6d} triangles")


# ======================= Spawn desk =======================
m = Model()                                                     # bulky CRT computer
m.box("plastic", (0, 0.03, 0.02), (0.62, 0.06, 0.46), 0.02)
m.cyl("plastic", (0, 0.075, 0), 0.17, 0.05, seg=20)
W, H, Y = 0.86, 0.66, 0.43
fr = 0.075
for sx in (-1, 1): m.box("plastic", (sx * (W / 2 - fr / 2), Y, 0.16), (fr, H, 0.16), 0.018)
m.box("plastic", (0, Y + H / 2 - fr / 2, 0.16), (W - fr, fr, 0.16), 0.018)
m.box("plastic", (0, Y - H / 2 + 0.055, 0.16), (W - fr, 0.11, 0.16), 0.018)
sw, sh, sy = W - 2 * fr, H - fr - 0.11, Y + 0.0175
m.convex("black", [[(-sw / 2, sy + s * sh / 2, 0.225), (sw / 2, sy + s * sh / 2, 0.225), (sw / 2 - .02, sy + s * (sh / 2 - .02), 0.175), (-sw / 2 + .02, sy + s * (sh / 2 - .02), 0.175)][::1] for s in (-1, 1)], (0, sy + 9, 0))
for s in (-1, 1):
    f = [(s * sw / 2, sy - sh / 2, 0.225), (s * sw / 2, sy + sh / 2, 0.225), (s * (sw / 2 - .02), sy + sh / 2 - .02, 0.175), (s * (sw / 2 - .02), sy - sh / 2 + .02, 0.175)]
    m.poly("black", f if s > 0 else f[::-1])
m.screen("screen_computer", (0, sy, 0.178), sw - 0.03, sh - 0.03)
a = [(-W / 2 + .01, Y - H / 2 + .01, .1), (W / 2 - .01, Y - H / 2 + .01, .1), (W / 2 - .01, Y + H / 2 - .01, .1), (-W / 2 + .01, Y + H / 2 - .01, .1)]
b = [(-.27, Y - .22, -.40), (.27, Y - .22, -.40), (.27, Y + .2, -.40), (-.27, Y + .2, -.40)]
m.convex("plastic", [a, b] + [[a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]] for i in range(4)], (0, Y, -.1))
for i in range(5): m.box("black", (0, Y + .12 - i * .06, -.402), (.36, .02, .01))
for i in range(4): m.cyl("black", (0.12 + i * 0.05, Y - H / 2 + 0.05, 0.247), 0.014, 0.02, "z", 10)
m.cyl("green_light", (0.345, Y - H / 2 + 0.05, 0.245), 0.014, 0.02, "z", 10)
m.save("computer")

m = Model()                                                     # chunky keyboard
with m.at((0, 0.03, 0), rot("x", 6)):
    m.box("black", (0, 0, 0), (1.0, 0.035, 0.40), 0.012)
    def key(x, z, w=0.062): m.box("keycap", (x, 0.042, z), (w, 0.05, 0.062), 0.008, taper=(0.78 if w < .1 else .93, 0.76))
    for row in range(4):
        for col in range(10): key(-0.44 + col * 0.072 + row * 0.012, -0.145 + row * 0.074)
    key(-0.12, 0.151, 0.36); key(-0.40, 0.151, 0.1); key(0.16, 0.151, 0.1)
    for row in range(4):
        for col in range(3): key(0.32 + col * 0.072, -0.145 + row * 0.074)
m.save("keyboard")


# ======================= Lanterns =======================
def lantern_body(m, y, s=1.0, metal="gold", glass="lamp"):
    w = 0.13 * s; h = 0.30 * s
    m.box(metal, (0, y, 0), (2.5 * w, 0.03 * s, 2.5 * w), 0.008 * s)
    m.box(glass, (0, y + h / 2 + .01, 0), (1.72 * w, h - .02, 1.72 * w))
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(metal, (sx * w, y + h / 2, sz * w), (0.026 * s, h, 0.026 * s))
    for k in (0.33, 0.67):
        for s2 in (-1, 1):
            m.box(metal, (0, y + h * k, s2 * w), (2 * w, 0.011 * s, 0.012 * s)); m.box(metal, (s2 * w, y + h * k, 0), (0.012 * s, 0.011 * s, 2 * w))
    for s2 in (-1, 1):
        m.box(metal, (0, y + h / 2, s2 * w), (0.011 * s, h, 0.012 * s)); m.box(metal, (s2 * w, y + h / 2, 0), (0.012 * s, h, 0.011 * s))
    m.box(metal, (0, y + h + .015 * s, 0), (2.7 * w, 0.03 * s, 2.7 * w), 0.008 * s)
    m.box(metal, (0, y + h + .065 * s, 0), (2.5 * w, 0.075 * s, 2.5 * w), taper=(.38, .38))
    m.box(metal, (0, y + h + .12 * s, 0), (0.09 * s, 0.045 * s, 0.09 * s), 0.01 * s)
    return y + h + .14 * s

m = Model()                                                     # wall lantern: hung from a scroll bracket. Wall is z = 0
with m.at((0, 0, 0.24)): top = lantern_body(m, -0.30)
m.box("gold", (0, 0.20, 0.012), (0.11, 0.34, 0.024), 0.01)
for y in (0.08, 0.32): m.ball("gold", (0, y, 0.03), 0.018, 8, 6)
scroll = [(0, 0.12, 0.02), (0, 0.10, 0.09), (0, 0.13, 0.16), (0, 0.20, 0.21), (0, 0.26, 0.24), (0, 0.30, 0.22), (0, 0.30, 0.17), (0, 0.27, 0.15), (0, 0.25, 0.17)]
m.tube("gold", scroll, 0.013, 6)
m.tube("gold", [(0, 0.28, 0.02), (0, 0.26, 0.08), (0, 0.20, 0.10), (0, 0.17, 0.07), (0, 0.19, 0.05)], 0.010, 6)
m.tube("gold", [(0, 0.20, 0.24), (0, top - 0.005, 0.24)], 0.009, 6)
m.save("wall_lantern")

m = Model(); top = lantern_body(m, 0.02, 0.85, "dark", "lamp")
m.tube("dark", [(math.cos(a) * .035, top + .02 + math.sin(a) * .035, 0) for a in np.linspace(0, 2 * math.pi, 12, False)], 0.006, 6, True)
m.save("desk_lantern")

# ======================= Game-mode podium =======================
m = Model(); P8 = 0.5
m.lathe("podium", [(1.22, 0), (1.22, 0.10), (1.18, 0.14), (1.18, 0.40), (1.08, 0.50), (0.90, 0.50)], 8, smooth=False, phase=P8, cap=False)
m.lathe("podium", [(0.90, 0.50), (0.90, 0.62), (0.86, 0.66), (0.0, 0.66)], 8, smooth=False, phase=P8)
m.lathe("dark", [(1.185, 0.255), (1.19, 0.26), (1.19, 0.275), (1.185, 0.28)], 8, smooth=False, phase=P8, cap=False)
for i in range(8):                                              # bolt holes round the upper step
    a = 2 * math.pi * i / 8
    with m.at(R=rot("y", math.degrees(a))):
        for k in range(-3, 4): m.cyl("black", (k * 0.09, 0.565, 0.90 * math.cos(math.pi / 8) + 0.001), 0.012, 0.012, "z", 6)
apo = 1.18 * math.cos(math.pi / 8)
m.box("dark", (0, 0.31, apo + 0.012), (0.34, 0.22, 0.05), 0.012)
m.box("black", (0, 0.31, apo + 0.04), (0.28, 0.16, 0.012))
m.lathe("paint", [(0.83, 0.661), (0.83, 0.715), (0.80, 0.725)], 8, smooth=False, phase=P8, cap=False)   # glowing rim
m.lathe("paint", [(0.76, 0.725), (0.76, 0.661)], 8, smooth=False, phase=P8, cap=False)
for i in range(8):
    a0, a1 = [2 * math.pi * (i + P8 + d) / 8 for d in (0, 1)]
    m.poly("paint", [(.80 * math.cos(a0), .725, .80 * math.sin(a0)), (.76 * math.cos(a0), .725, .76 * math.sin(a0)), (.76 * math.cos(a1), .725, .76 * math.sin(a1)), (.80 * math.cos(a1), .725, .80 * math.sin(a1))])
m.save("podium")

m = Model()                                                     # hanging lamp over a podium; origin = underside
m.lathe("podium", [(0.70, 0.0), (0.88, 0.0), (0.92, 0.05), (0.88, 0.16), (0.60, 0.24), (0.0, 0.24)], 8, smooth=False, phase=P8, cap=False)
m.lathe("podium", [(0.68, 0.06), (0.70, 0.0)], 8, smooth=False, phase=P8, cap=False)
m.lathe("paint", [(0.0, 0.05), (0.69, 0.05)][::-1], 8, smooth=False, phase=P8, cap=False)
for f in [f for f in m.faces if f[0] == "paint"]:               # lens faces down
    if f[2][0][1] > 0: f[1].reverse(); f[3].reverse(); f[2][:] = [V(0, -1, 0)] * len(f[2])
for sx in (-1, 1):
    for sz in (-1, 1): m.tube("black", [(sx * 0.22, 0.22, sz * 0.12), (sx * 0.16, 3.6, sz * 0.08)], 0.012, 5)
m.save("podium_lamp")

# ======================= Storage =======================
def rack(name, w, d, decks, post=0.13):
    m = Model(); h = decks[-1] + 0.06
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("steel", (sx * (w / 2 - post / 2), h / 2, sz * (d / 2 - post / 2)), (post, h, post), 0.012)
            m.box("steel", (sx * (w / 2 - post / 2), 0.012, sz * (d / 2 - post / 2)), (post + .07, 0.024, post + .07))
        with m.at((sx * (w / 2 - post / 2), h * 0.5, 0), rot("x", math.degrees(math.atan2(d - post, h * .55)))):
            m.box("steel", (0, 0, 0), (0.03, math.hypot(h * .55, d - post), 0.05))
    for y in decks:
        m.box("steel", (0, y - .02, 0), (w - post, 0.035, d - .06))
        for sz in (-1, 1): m.box("steel", (0, y - .04, sz * (d / 2 - .035)), (w - post, 0.12, 0.05), 0.01)
        for sx in (-1, 1): m.box("steel", (sx * (w / 2 - .05), y - .04, 0), (0.05, 0.10, d - 2 * post))
    m.save(name)
rack("rack", 2.75, 1.0, (0.18, 1.18, 2.18))

m = Model()                                                     # pallet
for x in (-.46, 0, .46):
    m.box("pallet", (x, .015, 0), (.1, .03, 1.1)); m.box("pallet", (x, .105, 0), (.1, .03, 1.1))
    for z in (-.46, 0, .46): m.box("pallet", (x, .06, z), (.1, .06, .13))
for i in range(6): m.box("pallet", (0, .133, -.485 + i * .194), (1.1, .026, .14), 0.004)
m.save("pallet")

m = Model()                                                     # oil drum
r = 0.31
m.lathe("paint", [(r - .02, .0), (r + .012, .0), (r + .012, .03), (r, .04), (r, .28), (r + .018, .30), (r, .32), (r, .57), (r + .018, .59), (r, .61), (r, .86), (r + .012, .87), (r + .012, .90), (r - .012, .90), (r - .02, .875)], 22, cap=False)
m.lathe("paint", [(r - .02, .875), (0, .875)], 22, cap=False)
m.cyl("dark", (.17, .885, 0), .045, .025, seg=10); m.cyl("dark", (-.18, .883, .06), .025, .02, seg=8)
m.save("barrel")

m = Model()                                                     # ribbed steel storage chest
m.box("chest", (0, .33, 0), (1.35, .56, .72), .02); m.box("chest", (0, .66, 0), (1.42, .12, .80), .025)
m.box("black", (0, .03, 0), (1.25, .06, .64))
for i in range(6): m.box("chest", (-.55 + i * .22, .33, .37), (.09, .50, .04), .01)
for x in (-.4, .4): m.box("steel", (x, .60, .40), (.10, .14, .03), .008)
m.save("chest")

m = Model()                                                     # big blue steel cabinet
m.box("paint", (0, 1.05, -.02), (1.5, 2.1, .7), .015); m.box("black", (0, .04, 0), (1.42, .08, .68))
for s in (-1, 1):
    m.box("paint", (s * .37, 1.09, .345), (.70, 1.92, .04), .012)
    for i in range(3): m.box("paint", (s * .37 + (i - 1) * .2, 1.09, .372), (.05, 1.72, .025), .008)
    m.tube("steel", [(s * .07, .5, .40), (s * .07, 1.7, .40)], .012, 6)
    for y in (.35, 1.8): m.box("dark", (s * .715, y, .36), (.04, .14, .05), .006)
    m.box("dark", (s * .07, 1.05, .41), (.05, .16, .03), .006)
m.save("cabinet")

m = Model()                                                     # green generator / dumpster box in the lobby alcove
m.box("paint", (0, .98, 0), (1.5, 1.72, .95), .03); m.box("dark", (0, .06, 0), (1.55, .12, 1.0), .015); m.box("paint", (0, 1.9, 0), (1.58, .13, 1.03), .03)
for i in range(7): m.box("dark", (-.38, 1.22 + i * .075, .478), (.52, .035, .02))
m.box("paint", (.36, 1.02, .485), (.60, 1.35, .03), .01); m.tube("steel", [(.14, .92, .50), (.14, .92, .54), (.14, 1.16, .54), (.14, 1.16, .50)], .012, 6)
m.box("hazard", (0, .20, .482), (1.44, .13, .012)); m.box("yellow", (-.70, .24, .47), (.12, .24, .06), .01); m.box("yellow", (.70, .24, .47), (.12, .24, .06), .01)
m.box("black", (.44, 1.44, .503), (.24, .16, .012)); m.cyl("green_light", (.38, 1.44, .51), .022, .02, "z", 10); m.cyl("red_light", (.48, 1.44, .51), .022, .02, "z", 10)
m.save("generator")

# ======================= Statue with a straw hat =======================
m = Model()
m.lathe("stone_dark", [(.50, 0), (.50, .06), (.45, .09)], 24, cap=True)
m.lathe("stone_dark", [(.42, .09), (.42, .60)], 24, cap=False)
for i in range(12):
    with m.at(R=rot("y", i * 30)): m.box("black", (0, .34, .415), (.085, .46, .03))
m.lathe("stone_dark", [(.42, .60), (.50, .63), (.50, .67), (.0, .67)], 24, cap=False)
m.lathe("wood", [(.47, .67), (.49, .69), (.49, .72), (.46, .74), (0, .74)], 24, cap=False)
by = .74
m.lathe("stone", [(.24, by), (.26, by + .10), (.27, by + .22), (.23, by + .33), (.13, by + .39), (.11, by + .44)], 18, cap=False)
m.ball("stone", (0, by + .20, .06), .22, 16, 10, (1.0, .8, .75))
for s in (-1, 1):
    m.ball("stone", (s * .27, by + .27, 0), .12, 14, 9, (1, 1, .95))
    with m.at((s * .31, by + .11, 0), rot("z", s * 6)): m.lathe("stone", [(.085, -.11), (.10, .02), (.10, .14)], 14)
hy = by + .57
m.ball("stone", (0, hy, 0), .165, 18, 12, (.95, 1.05, .95))
m.ball("stone", (0, hy - .045, .10), .115, 16, 10, (1.05, .78, .85))
m.ball("stone", (0, hy + .055, .11), .085, 14, 8, (1.55, .38, .7))
for s in (-1, 1):
    m.ball("stone", (s * .165, hy + .01, -.01), .048, 10, 8, (.5, 1, .9)); m.ball("black", (s * .055, hy + .02, .148), .019, 10, 6)
    m.ball("black", (s * .022, hy - .02, .193), .010, 8, 5)
m.tube("black", [(-.07, hy - .072, .172), (-.03, hy - .08, .193), (.03, hy - .08, .193), (.07, hy - .072, .172)], .005, 5)
m.lathe("straw", [(.375, hy + .085), (.38, hy + .10), (.20, hy + .20), (.03, hy + .29), (0, hy + .295)], 28, cap=False)
m.lathe("straw", [(0, hy + .23), (.375, hy + .085)], 28, cap=False)
for rr, yy in ((.372, .098), (.29, .15), (.20, .202), (.11, .25)):
    m.tube("straw", [(rr * math.cos(t), hy + yy, rr * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 28, False)], .007, 5, True)
m.save("statue")

# ======================= Lobby fittings =======================
m = Model(); rng = np.random.default_rng(3)                     # square concrete planter with a leafy plant
def ringbox(mat, w0, w1, y0, y1): m.box(mat, (0, (y0 + y1) / 2, 0), (w0, y1 - y0, w0), .012, taper=(w1 / w0, w1 / w0))
ringbox("planter", .56, .66, 0, .58); ringbox("planter", .74, .74, .56, .64); m.box("soil", (0, .642, 0), (.62, .012, .62))
for i in range(34):
    yaw, lean, L = rng.uniform(0, 360), rng.uniform(8, 62), rng.uniform(.34, .72); w = rng.uniform(.035, .06)
    with m.at((rng.uniform(-.12, .12), .64, rng.uniform(-.12, .12)), rot("y", yaw)):
        prev = V(0, 0, 0); a = math.radians(lean * .4); pts = [prev]
        for k in range(4):
            a += math.radians(lean * .28); prev = prev + V(0, math.cos(a), math.sin(a)) * L / 4; pts.append(prev)
        ws = [w * .25, w * .9, w, w * .7, 0.002]
        for k in range(4):
            q = [pts[k] + V(-ws[k], 0, 0), pts[k + 1] + V(-ws[k + 1], 0, 0), pts[k + 1] + V(ws[k + 1], 0, 0), pts[k] + V(ws[k], 0, 0)]
            mat = "leaf" if i % 3 else "leaf_light"; m.poly(mat, q); m.poly(mat, q[::-1])
m.save("planter")

m = Model()                                                     # ribbed display counter
m.box("counter", (0, .32, 0), (2.5, .56, .62), .02); m.box("black", (0, .03, 0), (2.4, .06, .56)); m.box("counter", (0, .63, 0), (2.62, .08, .74), .02)
for i in range(12): m.cyl("counter", (-1.13 + i * .2055, .32, .31), .075, .54, seg=12)
for s in (-1, 1): m.cyl("counter", (s * 1.25, .32, 0), .075, .54, seg=12)
m.save("counter")

def easel(name, w, h):                                          # a card leaning back on a little stand; "paint" picks its picture
    m = Model()
    with m.at((0, .02, 0), rot("x", -14)):
        m.box("dark", (0, h / 2, -.012), (w + .03, h + .03, .018), .004); m.screen("paint", (0, h / 2, .0), w, h)
        m.box("dark", (0, -.005, .015), (w + .03, .02, .05))
    with m.at((0, .0, -.12), rot("x", 14)): m.box("dark", (0, h * .35, 0), (.03, h * .7, .012))
    m.save(name)
easel("display_card", .26, .42)

m = Model()                                                     # staff door in its frame. Wall is z = 0
m.box("steel", (-.53, 1.06, .04), (.10, 2.12, .10), .01); m.box("steel", (.53, 1.06, .04), (.10, 2.12, .10), .01); m.box("steel", (0, 2.14, .04), (1.16, .10, .10), .01)
m.box("paint", (0, 1.045, .02), (.96, 2.09, .05), .006)
for y, h in ((1.52, .78), (.52, .72)):
    for s in (-1, 1): m.box("paint", (s * .33, y, .05), (.03, h, .015)); m.box("paint", (0, y + s * h / 2, .05), (.69, .03, .015))
m.box("dark", (.38, 1.02, .05), (.07, .20, .02), .005); m.tube("steel", [(.38, 1.05, .05), (.38, 1.05, .11), (.25, 1.05, .11)], .013, 7)
m.box("black", (0, 1.68, .055), (.22, .09, .012))
m.save("door")

m = Model()                                                     # ceiling light panel; origin on the ceiling
m.box("black", (0, -.02, 0), (1.2, .04, .8))
for s in (-1, 1): m.box("black", (s * .625, -.045, 0), (.07, .09, .86), .008); m.box("black", (0, -.045, s * .425), (1.32, .09, .07), .008)
m.box("paint", (0, -.048, 0), (1.18, .02, .78))
m.save("ceiling_light")

m = Model()                                                     # square wall light. Wall is z = 0
m.box("black", (0, 0, .025), (.50, .50, .05), .01); m.box("light", (0, 0, .05), (.41, .41, .025), .008)
m.save("wall_light")

m = Model()                                                     # spotlight above the shop sign; aims down. Wall is z = 0
m.box("dark", (0, .10, .02), (.14, .14, .04), .01); m.tube("dark", [(0, .10, .03), (0, .14, .25), (0, .08, .42)], .016, 7)
with m.at((0, .02, .45), rot("x", 18)):
    m.lathe("dark", [(.10, -.14), (.09, -.02), (.055, .08), (0, .09)], 14, cap=False); m.lathe("lamp", [(0, -.12), (.092, -.12)][::-1], 14, cap=False)
    for f in [f for f in m.faces if f[0] == "lamp"]: f[1].reverse(); f[3].reverse(); f[2][:] = [-n for n in f[2]]
m.save("spotlight")

# ======================= Shop front =======================
m = Model()                                                     # rolled-down shutter, planks and barrier: 4 m wide, 3.25 m tall. Faces +z
W, H = 4.0, 3.25
n = 26
for i in range(n):
    y0, y1 = H * i / n, H * (i + 1) / n; ym = (y0 + y1) / 2
    m.convex("shutter", [[(-W / 2, y0, 0), (W / 2, y0, 0), (W / 2, ym, .045), (-W / 2, ym, .045)], [(-W / 2, ym, .045), (W / 2, ym, .045), (W / 2, y1, 0), (-W / 2, y1, 0)]], (0, ym, -.5))
for s in (-1, 1): m.box("steel", (s * (W / 2 - .07), H / 2, .05), (.14, H, .16), .012)
m.box("steel", (0, H - .14, .10), (W, .28, .28), .03); m.box("steel", (0, .06, .05), (W - .28, .12, .12), .015)
m.box("hazard", (0, .06, .114), (W - .3, .09, .006))
for (x, y, a, L) in ((-.05, 1.02, 9, 3.75), (.05, 2.12, -8, 3.75), (0, 1.58, 3, 3.8)):
    with m.at((x, y, .19 + .001 * L), rot("z", a)):
        m.box("plank", (0, 0, 0), (L, .24, .05), .008)
        for s in (-1, 1):
            for d in (-.06, .06): m.cyl("steel", (s * (L / 2 - .10), d, .028), .016, .014, "z", 7)
m.save("shop_front")

m = Model()                                                     # sawhorse barrier with a flashing-light style lamp
for s in (-1, 1):
    for z in (-1, 1):
        with m.at((s * .72, .40, z * .14), rot("x", -z * 18)): m.box("steel", (0, 0, 0), (.05, .84, .05), .006)
m.box("hazard", (0, .70, .03), (1.75, .20, .04), .006); m.box("hazard", (0, .40, .10), (1.75, .16, .04), .006)
for s in (-1, 1): m.box("dark", (s * .72, .83, .03), (.10, .05, .08), .006); m.cyl("amber_light", (s * .72, .91, .03), .055, .11, seg=12)
m.save("barrier")

# ---- Chunky raised letters ----
def stroke(m, mat, pts, t, z0, z1):
    P = [V(*p) for p in pts]
    for a, b in zip(P, P[1:]):
        d = (b - a) / np.linalg.norm(b - a); q = V(-d[1], d[0]) * t / 2; e = d * t * .207
        c = t * .207
        o = [a - e * 1 + q * .414, a + d * 0 + q, b + q, b + e + q * .414, b + e - q * .414, b - q, a - q, a - e - q * .414]
        m.extrude(mat, [tuple(p) for p in o], z0, z1)
LET = {"S": [[(.86, .84), (.68, 1), (.32, 1), (.12, .84), (.12, .64), (.3, .5), (.7, .5), (.88, .36), (.88, .16), (.68, 0), (.32, 0), (.12, .16)]],
       "H": [[(.12, 0), (.12, 1)], [(.88, 0), (.88, 1)], [(.12, .5), (.88, .5)]],
       "O": [[(.3, 0), (.12, .18), (.12, .82), (.3, 1), (.7, 1), (.88, .82), (.88, .18), (.7, 0), (.3, 0)]],
       "P": [[(.12, 0), (.12, 1), (.7, 1), (.88, .86), (.88, .6), (.7, .45), (.12, .45)]],
       "F": [[(.12, 0), (.12, 1), (.86, 1)], [(.12, .52), (.7, .52)]], "A": [[(.1, 0), (.1, .75), (.35, 1), (.65, 1), (.9, .75), (.9, 0)], [(.1, .42), (.9, .42)]],
       "N": [[(.12, 0), (.12, 1), (.88, 0), (.88, 1)]], "R": [[(.12, 0), (.12, 1), (.7, 1), (.88, .86), (.88, .6), (.7, .45), (.12, .45)], [(.5, .45), (.88, 0)]],
       "T": [[(.05, 1), (.95, 1)], [(.5, 1), (.5, 0)]]}
def word(name, text, h, mat, depth):
    m = Model(); adv = h * .98; w = adv * (len(text) - 1) + h * .8
    for i, ch in enumerate(text):
        for k, st in enumerate(LET.get(ch, [])):
            stroke(m, mat, [(-w / 2 + i * adv + x * h * .8, (y - .5) * h * .8) for x, y in st], h * .2, .01, depth + k * .002)
    m.save(name)
word("shop_letters", "SHOP", .72, "letters", .13); word("fanart_letters", "FAN ART", .34, "letters", .06)

# ======================= Industrial halls =======================
m = Model()                                                     # sliding gate, 3 m x 2.75 m, solid below, lattice window above. Centred on z = 0
W, H = 3.0, 2.75
for s in (-1, 1):
    m.box("steel", (s * (W / 2 - .06), H / 2, 0), (.12, H, .12), .01)
m.box("steel", (0, H - .06, 0), (W, .12, .12), .01)
m.box("rusty_steel", (0, .69, 0), (W - .2, 1.38, .08)); m.box("rusty_steel", (0, 2.52, 0), (W - .2, .3, .08)); m.box("rusty_steel", (1.22, 1.88, 0), (.34, 1.05, .08))
m.box("hazard", (0, .20, 0), (W - .22, .34, .10))
y0, y1, x0, x1 = 1.38, 2.38, -1.4, 1.06
for z, d in ((-.012, 1), (.012, -1)):
    for k in range(-6, 22):
        a = [(x0 + k * .2, y0), (x0 + k * .2 + (y1 - y0), y1)] if d > 0 else [(x0 + k * .2, y1), (x0 + k * .2 + (y1 - y0), y0)]
        (ax, ay), (bx, by) = a; sl = (by - ay) / (bx - ax)
        if ax < x0: ay += sl * (x0 - ax); ax = x0
        if bx > x1: by -= sl * (bx - x1); bx = x1
        if bx - ax < .04: continue
        with m.at(((ax + bx) / 2, (ay + by) / 2, z), rot("z", math.degrees(math.atan2(by - ay, bx - ax)))): m.box("dark", (0, 0, 0), (math.hypot(bx - ax, by - ay), .036, .022))
m.save("gate")

m = Model(); m.box("black", (0, 0, .025), (.20, .26, .05), .012); m.box("paint", (0, 0, .055), (.13, .17, .03), .01); m.save("gate_button")
m = Model(); m.box("black", (0, 0, .03), (.20, .40, .06), .012)
for y in (-.085, .085): m.box("red_light", (0, y, .062), (.12, .13, .02), .008)
m.save("door_signal")

m = Model()                                                     # forklift, forks point to +z
m.box("yellow", (0, .52, -.25), (1.12, .46, 1.35), .05); m.box("yellow", (0, .62, -1.02), (1.10, .72, .38), .09); m.box("dark", (0, .30, -.2), (1.0, .2, 1.3), .02)
m.box("yellow", (0, .82, -.62), (.86, .22, .62), .04); m.box("black", (0, .84, -.12), (.52, .12, .48), .03)
with m.at((0, 1.12, -.36), rot("x", -10)): m.box("black", (0, 0, 0), (.50, .56, .10), .035)
m.tube("dark", [(0, .7, .32), (0, 1.08, .17)], .022, 7)
with m.at((0, 1.09, .165), rot("x", 60)): m.tube("black", [(.15 * math.cos(t), 0, .15 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 14, False)], .016, 6, True)
for s in (-1, 1):
    m.tube("dark", [(s * .50, .72, .32), (s * .47, 1.98, .12), (s * .47, 1.98, -.72), (s * .50, .9, -.86)], .032, 8)
    for z, r in ((.26, .29), (-.82, .25)):
        m.lathe("black", [(r * .62, -.10), (r * .93, -.10), (r, -.06), (r, .06), (r * .93, .10), (r * .62, .10)], 18, (s * .52, r, z), "x"); m.cyl("yellow", (s * .575, r, z), r * .55, .11, "x", 14)
    m.box("dark", (s * .33, 1.12, .60), (.09, 2.16, .12), .01); m.box("steel", (s * .22, 1.02, .64), (.06, 1.9, .08), .008)
    m.box("steel", (s * .24, .07, 1.22), (.12, .045, 1.10), .01, ); m.box("steel", (s * .24, .33, .70), (.12, .56, .05), .008)
    m.box("dark", (0, .30 + (s + 1) * .16, .71), (.90, .08, .05), .008)
for k in range(5): m.box("dark", (0, 1.98, -.60 + k * .15), (.94, .03, .045))
for y in (2.16, 1.2): m.box("dark", (0, y, .60), (.72, .09, .10), .01)
m.cyl("amber_light", (.30, 2.05, -.55), .055, .12, seg=12)
m.save("forklift")

m = Model()                                                     # shipping container, long side on z, doors on +z
W, H, L = 2.4, 2.45, 5.0
for x in (-1, 1):
    for z in (-1, 1): m.box("paint", (x * (W / 2 - .07), H / 2, z * (L / 2 - .07)), (.14, H, .14), .01)
    for y in (.08, H - .08): m.box("paint", (x * (W / 2 - .06), y, 0), (.12, .16, L - .2), .01)
    n = 17; zz = np.linspace(-L / 2 + .14, L / 2 - .14, n * 4 + 1); prof = [.05, .05, .0, .0]
    for i in range(n * 4):
        a, b = W / 2 - .03 - prof[i % 4], W / 2 - .03 - prof[(i + 1) % 4]
        q = [(x * a, .1, zz[i]), (x * a, H - .1, zz[i]), (x * b, H - .1, zz[i + 1]), (x * b, .1, zz[i + 1])]
        m.convex("paint", [q], (0, H / 2, (zz[i] + zz[i + 1]) / 2))
m.box("paint", (0, H - .05, 0), (W - .1, .06, L - .1)); m.box("paint", (0, H / 2, -L / 2 + .06), (W - .2, H - .1, .05))
for z in (-1, 1):
    for y in (.08, H - .08): m.box("paint", (0, y, z * (L / 2 - .06)), (W - .2, .16, .12), .01)
for s in (-1, 1):
    m.box("paint", (s * .53, H / 2, L / 2 - .05), (1.03, H - .34, .05), .008)
    for y in (.6, 1.22, 1.85): m.box("paint", (s * .53, y, L / 2 - .018), (.86, .32, .02), .006)
    for x in (.22, .80): m.tube("steel", [(s * x, .1, L / 2 + .03), (s * x, H - .1, L / 2 + .03)], .02, 7); m.box("dark", (s * x, 1.0, L / 2 + .04), (.05, .10, .05), .006)
    m.box("steel", (s * .33, 1.0, L / 2 + .06), (.28, .04, .02), .004)
m.save("container")

m = Model()                                                     # round pipe flange with bolts: radius 1 around the x axis, scaled to each pipe
m.lathe("paint", [(.98, -.12), (1.26, -.12), (1.30, -.09), (1.30, -.02), (1.26, 0), (1.26, 0), (1.30, .02), (1.30, .09), (1.26, .12), (.98, .12)], 20, axis="x", cap=False)
for i in range(10):
    t = 2 * math.pi * i / 10; m.cyl("dark", (0, 1.15 * math.cos(t), 1.15 * math.sin(t)), .055, .32, "x", 6)
m.save("pipe_flange")

m = Model()                                                     # pipe strap and wall bracket: pipe radius 1 along x, wall at -z
m.lathe("black", [(1.0, -.12), (1.05, -.12), (1.05, .12), (1.0, .12)], 18, axis="x", cap=False)
m.save("pipe_strap")

