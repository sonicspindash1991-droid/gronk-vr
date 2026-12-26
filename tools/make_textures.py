# Makes the seamless map textures in textures/. Run from the project folder:
#   python tools/make_textures.py        (needs: pip install pillow numpy)
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 1024
rng = np.random.default_rng(7)


def noise(scale, stretch=(1, 1), power=1.0, seed=None):
    """Tileable smooth noise, 0..1. scale = feature size in pixels."""
    r = np.random.default_rng(seed) if seed is not None else rng
    f = np.fft.fft2(r.standard_normal((N, N)))
    fy = np.fft.fftfreq(N)[:, None] * stretch[1]
    fx = np.fft.fftfreq(N)[None, :] * stretch[0]
    f *= np.exp(-((fx ** 2 + fy ** 2) * (scale * 2.2) ** 2))
    n = np.real(np.fft.ifft2(f))
    n = (n - n.mean()) / (n.std() + 1e-9)
    return np.clip(0.5 + n * 0.2, 0, 1) ** power


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def load(name):
    return np.asarray(Image.open(name).convert("RGB"), float) / 255


def save(name, a):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f"textures/{name}.jpg", quality=88)


def blur(a, r):
    """Tileable blur."""
    p = int(r * 3) + 2
    im = Image.fromarray((np.clip(np.pad(a, p, mode="wrap"), 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), float)[p:-p, p:-p] / 255


def wrapped(draw_fn, width_scale=1):
    im = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(im)
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            draw_fn(d, ox, oy)
    return np.asarray(im, float) / 255


mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]
grey = lambda a: a.mean(axis=2)

# ---- Plaster / bare concrete wall: pits, chipped patches, hairline cracks ----
base = load("wall_texture.png")
base = 0.80 + (base - base.mean()) * 0.8
base *= (0.945 + 0.11 * noise(70))[..., None]
base *= (0.95 + 0.10 * noise(22))[..., None]
chips = np.zeros((N, N))
for _ in range(17):
    cx, cy, r = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(5, 21)
    n = 13
    pts = [(cx + np.cos(a) * r * k * 0.8, cy + np.sin(a) * r * k * 1.25)
           for a, k in zip(np.linspace(0, 2 * np.pi, n, False), rng.uniform(0.55, 1.15, n))]
    chips = np.maximum(chips, wrapped(lambda d, ox, oy: d.polygon([(x + ox, y + oy) for x, y in pts], fill=255)))
ragged = smooth(blur(chips, 3) + (noise(4) - 0.5) * 0.5, 0.45, 0.6)
h = blur(ragged, 1.4)
edge = (np.roll(h, 2, 0) - np.roll(h, -2, 0)) + 0.6 * (np.roll(h, 2, 1) - np.roll(h, -2, 1))
base *= (1 - 0.10 * ragged)[..., None]
base += (edge * 0.17)[..., None]
cracks = []
for _ in range(6):
    x, y, a = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(0, 2 * np.pi)
    path = [(x, y)]
    for _ in range(int(rng.integers(14, 34))):
        a += rng.normal(0, 0.55)
        x += np.cos(a) * 9
        y += np.sin(a) * 9
        path.append((x, y))
    cracks.append(path)
line = wrapped(lambda d, ox, oy: [d.line([(x + ox, y + oy) for x, y in p], fill=255, width=2) for p in cracks])
base *= (1 - 0.22 * blur(line, 0.8))[..., None]
save("plaster", base)

# ---- Floor slabs for the cold rooms ----
floor = load("concrete_texture.png")
tint = np.ones((N, N))
step = N // 4
for i in range(4):
    for j in range(4):
        tint[i * step:(i + 1) * step, j * step:(j + 1) * step] = rng.uniform(0.93, 1.07)
yy, xx = np.mgrid[0:N, 0:N]
gap = np.minimum(np.minimum(xx % step, step - xx % step), np.minimum(yy % step, step - yy % step))
floor *= (tint * (1 - 0.30 * (1 - smooth(gap, 1.0, 3.5))) * (0.9 + 0.2 * noise(60)))[..., None]
save("floor_slabs", floor * 1.12)

# ---- Rust ----
fine = noise(3)
m = noise(26, (1, 1.8))
r = mix(np.array([0.33, 0.235, 0.195]) * np.ones((N, N, 3)), np.array([0.53, 0.31, 0.20]), smooth(m + (fine - 0.5) * 0.7, 0.46, 0.86))
r = mix(r, np.array([0.20, 0.155, 0.145]), smooth(noise(40) + (fine - 0.5) * 0.4, 0.60, 0.82) * 0.8)
r = mix(r, np.array([0.50, 0.42, 0.38]), smooth(noise(14), 0.70, 0.9) * 0.6)
r *= (0.80 + 0.4 * noise(1.6))[..., None]
save("rust", r)

# ---- Worn paint: near-white so the game can tint it any colour, chipped to bare metal ----
p = np.ones((N, N, 3)) * 0.86 * (0.90 + 0.2 * noise(46))[..., None]
p *= (0.94 + 0.12 * noise(5, (0.25, 3)))[..., None]
chip = smooth(noise(16) + (noise(3) - 0.5) * 0.55, 0.93, 0.97)
rim = np.clip(blur(chip, 2.5) - chip * 0.5, 0, 1)
p *= (1 - 0.35 * rim)[..., None]
p = mix(p, np.array([0.52, 0.45, 0.42]), chip * 0.8)
save("worn_paint", p)

# ---- Crate wood: the project's wood grain, lifted to a dusty mid brown ----
w = grey(load("wood_texture.png"))
w = (w - w.mean()) / w.std()
w = np.clip(0.5 + 0.17 * w, 0, 1)
save("crate_wood", mix(np.array([0.27, 0.185, 0.125]) * np.ones((N, N, 3)), np.array([0.60, 0.435, 0.295]), w))

# ---- Gate panel: blue-grey steel with rust runs ----
g = load("metal_texture.png")
g = g / g.mean() * np.array([0.34, 0.37, 0.42])
runs = smooth(noise(34, (0.4, 1.3)) + (noise(3) - 0.5) * 0.3, 0.42, 0.80)
g = mix(g, np.array([0.37, 0.27, 0.22]), runs * 0.7)
g *= (0.86 + 0.28 * noise(2.5))[..., None]
save("rusty_steel", g)

# ---- Woven mat ----
yy, xx = np.mgrid[0:N, 0:N]
weave = 0.82 + 0.18 * np.sin(xx * 2 * np.pi / 16) * np.sin(yy * 2 * np.pi / 16)
save("weave", (np.ones((N, N, 3)) * (weave * (0.85 + 0.3 * noise(30)))[..., None])[:512, :512])
print("textures written")
