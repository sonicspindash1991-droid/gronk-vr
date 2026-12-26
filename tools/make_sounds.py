# Makes the button, door and keyboard sounds. Run from the project folder:
#   python tools/make_sounds.py          (needs: pip install numpy)
# The metal hits are the game's own recordings (metalstep1/2.wav), slowed down for heavy steel and
# sped up for small parts. The motor, scraping and room echo are calculated.
import wave
import numpy as np

SR = 44100
rng = np.random.default_rng(12)
TRAVEL = 1.1                                    # seconds the door moves: TRAVEL_TIME in scripts/gates.js


def load(name):
    w = wave.open(name)
    a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
    a = a / np.abs(a).max()
    return a, w.getframerate()


def save(name, a, peak=0.9):
    a = a - a.mean()
    a = np.tanh(a / np.abs(a).max() * 1.25)     # gentle squash, like a microphone close to something loud
    a = a / np.abs(a).max() * peak
    fade = int(SR * 0.03)
    a[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(name, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((a * 32767).astype("<i2").tobytes())
    print(f"{name}: {len(a) / SR:.2f} s")


def hit(sample, speed, length=None, fade=0.02):
    """A recording played at another speed. length cuts it short with a quick fade."""
    a, sr = sample
    n = int(len(a) / speed * SR / sr)
    out = np.interp(np.arange(n) * speed * sr / SR, np.arange(len(a)), a)
    if length and int(length * SR) < n:
        out = out[:int(length * SR)] * np.minimum(1, (int(length * SR) - np.arange(int(length * SR))) / (fade * SR))
    return out


def put(track, at, a, gain=1.0):
    i = int(at * SR)
    a = a[:max(0, len(track) - i)]
    track[i:i + len(a)] += a * gain


def shape(a, curve):
    """Filter: curve(frequencies) gives the gain at each frequency."""
    n = 2 ** int(np.ceil(np.log2(len(a) * 2)))
    return np.fft.irfft(np.fft.rfft(a, n) * curve(np.fft.rfftfreq(n, 1 / SR)), n)[:len(a)]


low = lambda hz, p=2: lambda f: 1 / (1 + (f / hz) ** (2 * p)) ** 0.5
high = lambda hz, p=2: lambda f: (f / hz) ** p / (1 + (f / hz) ** (2 * p)) ** 0.5
decay = lambda n, seconds: np.exp(-np.arange(n) / SR / seconds)


def thump(hz, seconds, drop=0.35):
    """A heavy, felt-more-than-heard knock that falls slightly in pitch."""
    n = int(SR * seconds * 6); t = np.arange(n) / SR
    f = hz * (1 + drop * np.exp(-t / 0.018))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * decay(n, seconds) * np.minimum(1, t / 0.002)


def room(a, wet, seconds, bright):
    """Echo of a bare concrete room: a few separate reflections, then a fading wash."""
    n = int(SR * seconds * 1.6); r = np.random.default_rng(3)
    tail = r.standard_normal(n) * decay(n, seconds / 6.9 * 2) * np.minimum(1, np.arange(n) / (SR * 0.02))
    tail = shape(tail, lambda f: low(bright, 1)(f) * high(180, 1)(f)); tail /= np.sqrt(np.sum(tail ** 2))
    for ms, g in ((7, .5), (11.5, .42), (17, .36), (23, .3), (31, .22)): tail[int(SR * ms / 1000)] += g
    m = len(a) + n; k = 2 ** int(np.ceil(np.log2(m)))
    echo = np.fft.irfft(np.fft.rfft(a, k) * np.fft.rfft(tail, k), k)[:len(a)]
    return a + echo * wet


M1, M2, C1 = load("metalstep1.wav"), load("metalstep2.wav"), load("concretestep1.wav")

# ======================= Wall button =======================
# A big industrial push button: the cap goes in and bottoms out, a relay pulls in, the cap springs back.
b = np.zeros(int(SR * 0.62))
put(b, 0.000, shape(hit(C1, 2.4, 0.012, 0.006), high(900)), 0.30)                 # finger meets the cap
put(b, 0.022, shape(hit(M2, 2.1, 0.040), high(500)), 0.75)                        # contacts snap over
put(b, 0.024, hit(C1, 1.25, 0.05), 0.60)                                          # cap hits its housing
put(b, 0.024, thump(185, 0.014), 0.55)
put(b, 0.082, hit(M1, 0.92, 0.075, 0.04), 0.50)                                   # relay in the box behind it
put(b, 0.083, thump(120, 0.020), 0.50)
put(b, 0.091, shape(hit(M2, 2.7, 0.018, 0.008), high(1200)), 0.20)                # relay contacts bounce
put(b, 0.205, shape(hit(M2, 2.5, 0.026, 0.012), high(700)), 0.30)                 # cap springs back
put(b, 0.207, hit(C1, 1.9, 0.02, 0.01), 0.20)
save("doorbutton.wav", room(b, 0.16, 0.55, 4200), 0.85)

# ======================= Sliding door =======================
# Latch lets go, motor winds up, rollers rattle and steel scrapes along the guides, then it slams into the end stop.
d = np.zeros(int(SR * (TRAVEL + 0.95))); T = np.arange(len(d)) / SR
o = np.clip(T / TRAVEL, 0, 1); speed = 6 * o * (1 - o) / 1.5                      # same speed curve as the door you see
grain = lambda hz: shape(rng.standard_normal(len(d)), low(hz, 1))
wander = lambda hz, amount: 1 + amount * (lambda q: q / np.abs(q).max())(grain(hz))

put(d, 0.000, hit(M2, 1.30, 0.06), 0.45)                                          # latch
put(d, 0.028, hit(M1, 0.50), 0.95); put(d, 0.031, hit(M2, 0.68), 0.55); put(d, 0.028, thump(66, 0.055), 0.95)

run = np.clip((T - 0.05) / 0.16, 0, 1) * np.clip((TRAVEL + 0.02 - T) / 0.09, 0, 1)  # motor on / off
hz = (30 + 27 * np.clip((T - 0.05) / 0.30, 0, 1) ** 0.7) * wander(9, 0.025)
turn = 2 * np.pi * np.cumsum(hz) / SR
motor = sum(np.sin(turn * k + k * k) * g for k, g in ((1, .55), (2, 1.0), (3, .5), (4, .62), (6, .34), (8, .22), (11, .16), (15, .10)))
gears = np.sin(turn * 17.3 + 1.6 * np.sin(turn)) * 0.20 + np.sin(turn * 23.6 + 0.9 * np.sin(turn * 2)) * 0.10
brushes = shape(rng.standard_normal(len(d)), lambda f: high(700)(f) * low(3200)(f)) * (0.6 + 0.4 * np.sin(turn * 2)) * 0.30
d += shape((motor + gears + brushes) * wander(25, 0.18), lambda f: high(60, 1)(f) * low(2600, 1)(f)) * run * 0.165

# Scraping: rough noise ringing through the natural notes of a big steel sheet.
modes = ((212, 14, .8), (347, 16, 1), (521, 20, .9), (788, 26, .8), (1130, 34, .6), (1675, 48, .45), (2480, 80, .3), (3720, 140, .16))
sheet = lambda f: sum(g / (1 + ((f - c) / w) ** 2) for c, w, g in modes) + 0.05 * high(1500)(f) * low(6500)(f)
rough = rng.standard_normal(len(d)) * np.clip(wander(38, 0.95), 0.05, None) ** 2
scrape = shape(rough, sheet); scrape /= np.abs(scrape).max()
d += scrape * speed ** 1.3 * 0.55

# Rollers and chain: small knocks that come quicker the faster it moves.
at = 0.09; k = 0
while at < TRAVEL - 0.03:
    v = 6 * (at / TRAVEL) * (1 - at / TRAVEL) / 1.5
    knock = hit((M1, M2)[int(rng.integers(2))], rng.uniform(1.15, 1.9) * (0.8 if k % 4 == 0 else 1), rng.uniform(0.03, 0.07))
    put(d, at, shape(knock, low(5200, 1)), (0.62 if k % 4 == 0 else 0.30) * (0.35 + 0.65 * v) * rng.uniform(0.6, 1.2))
    at += (0.030 + 0.045 * (1 - v)) * rng.uniform(0.75, 1.3); k += 1

end = TRAVEL - 0.012                                                              # end stop
put(d, end, thump(52, 0.085), 1.25); put(d, end, hit(M2, 0.40), 1.05); put(d, end + 0.009, hit(M1, 0.58), 0.75); put(d, end, hit(C1, 0.55), 0.55)
ring = np.zeros(int(SR * 0.8)); q = np.arange(len(ring)) / SR
for c, w, g in modes: ring += np.sin(2 * np.pi * c * q + c) * g * np.exp(-q / (0.16 * (400 / c) ** 0.4))
put(d, end + 0.002, ring, 0.075)
for dt, s, g in ((0.075, 1.0, 0.22), (0.128, 1.25, 0.13), (0.166, 1.4, 0.07)): put(d, end + dt, hit(M1, s, 0.09), g)   # settles
save("dooropen.wav", room(d, 0.19, 1.0, 3400), 0.92)

# ======================= Computer keys =======================
g = np.random.default_rng(1); n = int(SR * .07); t = np.arange(n) / SR
a = g.standard_normal(n) * np.exp(-t * 420) * .55 + np.sin(2 * np.pi * 1750 * t) * np.exp(-t * 170) * .3 + np.sin(2 * np.pi * 240 * t) * np.exp(-t * 95) * .45
e = np.zeros(n); k = int(SR * .028); e[k:] = a[:n - k] * .28
a = a + e; a *= .8 / abs(a).max(); a[-200:] *= np.linspace(1, 0, 200)
with wave.open("keyclick.wav", "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype("<i2").tobytes())
