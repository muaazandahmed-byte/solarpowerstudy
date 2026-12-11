# Soundtrack synthesized from arithmetic (no samples): drone, whooshes, pulses, heartbeat, applause.
# python3 -I audio.py out/audio.wav
import sys, json, subprocess, wave, numpy as np
TM = json.load(open('timing.json'))
SR, DUR = 48000, TM['duration']
def M(f):  # film time -> output time (timing.json)
    s = next((x for x in TM['seg'] if f < x[1]), TM['seg'][-1]); return s[2] + (f - s[0]) * (s[3] - s[2]) / (s[1] - s[0])
N = int(SR * DUR); L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(3)
t = np.arange(N) / SR

def band(x, lo, hi):  # FFT band-pass
    f = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR); f[(fr < lo) | (fr > hi)] = 0
    return np.fft.irfft(f, len(x))
def put(sig, at, gain=1.0, pan=0.0):
    i = int(M(at) * SR); sig = sig[: max(0, N - i)]
    L[i:i + len(sig)] += sig * gain * (1 - max(pan, 0)); R[i:i + len(sig)] += sig * gain * (1 + min(pan, 0))
def env(n, a, d):  # attack/decay seconds
    e = np.ones(n); na, nd = int(a * SR), int(d * SR)
    if na: e[:na] = np.linspace(0, 1, na)
    if nd: e[-nd:] *= np.linspace(1, 0, nd) ** 2
    return e

# drone pad: chord per section, crossfaded
chords = [(0, [110, 164.8, 220, 261.6]), (7, [98, 146.8, 196, 233.1]), (17, [110, 164.8, 220, 277.2]), (26, [87.3, 130.8, 174.6, 220]),
          (35, [82.4, 123.5, 164.8, 196]), (44, [110, 164.8, 220, 277.2]), (55, [98, 146.8, 196, 246.9]), (65.5, [110, 164.8, 220, 329.6])]
pad = np.zeros(N)
for k, (a, fs) in enumerate(chords):
    b = M(chords[k + 1][0]) if k + 1 < len(chords) else DUR; a = M(a)
    w = np.clip((t - a + 1) / 1, 0, 1) * np.clip((b + 1 - t) / 1, 0, 1)
    s = sum(np.sin(2 * np.pi * f * d * t + d) for f in fs for d in (0.997, 1.0, 1.004)) / 12
    s += 0.25 * sum(np.sin(2 * np.pi * f * 2 * t) for f in fs) / 4
    pad += s * w
pad *= (0.75 + 0.25 * np.sin(2 * np.pi * 0.11 * t)) * np.clip(t / 2.5, 0, 1) * np.clip((DUR - t) / 2, 0, 1)
L += pad * 0.16; R += pad * 0.16
# pulse under everything (subtle documentary tick, 100 bpm)
for b in np.arange(1.0, 64.0, 0.6):
    n = int(0.12 * SR); x = np.arange(n) / SR
    put(np.sin(2 * np.pi * 52 * x) * np.exp(-x * 30), b, 0.12)

def boom(at, g=0.9):
    n = int(1.6 * SR); x = np.arange(n) / SR
    s = np.sin(2 * np.pi * (38 + 60 * np.exp(-x * 9)) * x) * np.exp(-x * 2.6) + band(rng.standard_normal(n), 60, 2500) * np.exp(-x * 14) * 0.25
    put(s, at, g)
def whoosh(c, g=0.35):
    n = int(0.9 * SR); x = np.arange(n) / SR; s = rng.standard_normal(n)
    lo = band(s, 300, 1500); hi = band(s, 1500, 6000); k = x / x[-1]
    s = (lo * (1 - k) + hi * k) * np.sin(np.pi * k) ** 2
    put(s, c - 0.6, g, pan=0.4); put(s[::-1].copy(), c - 0.6, g * 0.5, pan=-0.4)
def chime(at, f=880, g=0.2, pan=0.0):
    n = int(1.4 * SR); x = np.arange(n) / SR
    put((np.sin(2 * np.pi * f * x) + 0.4 * np.sin(2 * np.pi * f * 2.01 * x) + 0.2 * np.sin(2 * np.pi * f * 3 * x)) * np.exp(-x * 4) * env(n, 0.005, 0), at, g, pan)
def tick(at, g=0.12):
    n = int(0.05 * SR); x = np.arange(n) / SR; put(np.sin(2 * np.pi * 1900 * x) * np.exp(-x * 90), at, g)
def clap(at, g, pan):
    n = int(0.09 * SR); x = np.arange(n) / SR; put(band(rng.standard_normal(n), 700, 4200) * np.exp(-x * 60), at, g, pan)
def heart(at, g=0.6):
    for d, a in ((0, 1), (0.17, 0.7)):
        n = int(0.25 * SR); x = np.arange(n) / SR; put(np.sin(2 * np.pi * 48 * x) * np.exp(-x * 16) * a, at + d, g)

boom(4.15); boom(41.2, 0.7); boom(65.8, 1.0)
for c in (7, 17, 26, 35, 44, 49, 55): whoosh(c)
for a in (7.3, 17.3, 26.3, 35.3, 44.3, 49.3, 55.3): tick(a)
for i, a in enumerate(np.arange(2.6, 3.7, 0.13)): chime(a, 660 * 2 ** (i / 12 * 2), 0.06, pan=np.sin(i))
chime(11.0, 990, 0.12)
for a in rng.uniform(12.8, 14.6, 40): chime(a, rng.uniform(1500, 3200), 0.025, pan=rng.uniform(-0.6, 0.6))  # neural sparkle
chime(15.2, 660, 0.12)
for i, a in enumerate((17.5, 19.3, 20.3, 21.3, 22.1)): chime(a, [523, 587, 659, 784, 880][i], 0.13, pan=[0, -0.3, 0.3, -0.6, 0.6][i])
# scratching texture
for a0, a1, g in ((26.6, 30.6, 0.10), (30.7, 35, 0.05), (32.7, 35, 0.05)):
    n = int((a1 - a0) * SR); x = np.arange(n) / SR
    put(band(rng.standard_normal(n), 2000, 7000) * (0.5 + 0.5 * np.sin(2 * np.pi * 2.7 * x)) ** 3 * env(n, 0.2, 0.3), a0, g)
# fear: sudden sting, then heartbeat speeding up
n = int(1.2 * SR); x = np.arange(n) / SR; put(band(rng.standard_normal(n), 2500, 9000) * np.exp(-x * 5), 35.8, 0.25)
b = 36.2
while b < 43.8: heart(b); b += max(0.45, 0.85 - (b - 36) * 0.05)
chime(44.4, 784, 0.12); chime(46.5, 988, 0.14)
# applause: one person, then the hall joins
for a in np.arange(49.5, 54.9, 0.393): clap(a, 0.35, 0.0)
for a in np.sort(rng.uniform(50.3, 54.9, 900)):
    if rng.random() < np.clip((a - 50.3) / 2.4, 0, 1): clap(a, 0.16 * rng.uniform(0.5, 1), rng.uniform(-0.8, 0.8))
chime(56.4, 698, 0.12, -0.3); chime(58.3, 698, 0.12, 0.3)
n = int(0.25 * SR); x = np.arange(n) / SR; put(band(rng.standard_normal(n), 1000, 8000) * np.exp(-x * 25), 59.6, 0.5)  # freeze "shutter"
n = int(1.3 * SR); x = np.arange(n) / SR; put(band(rng.standard_normal(n), 400, 6000) * (x / x[-1]) ** 3, 64.5, 0.35)  # riser into the end card
for i, a in enumerate(np.arange(62.2, 63.6, 0.1)): chime(a, 523 * 2 ** ((i % 5) * 2 / 12), 0.04, pan=np.sin(i * 1.7))

m = np.stack([L, R], 1); m = np.tanh(m * 1.2); m *= 0.89 / np.abs(m).max()
# narration: the user's ElevenLabs voice, with the music and effects ducked underneath it
v = np.zeros(N)
for f, at in TM['voice']:
    x = np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', f, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-']), '<i2') / 32768
    i = int(at * SR); x = x[: N - i]; v[i:i + len(x)] += x
k = int(0.25 * SR); env = np.convolve(np.abs(v), np.ones(k) / k, 'same'); env = np.clip(env / (env.max() * 0.35), 0, 1)
m *= (1 - 0.6 * env)[:, None] * 0.55
v *= 0.92 / np.abs(v).max(); m += v[:, None]; m *= 0.95 / np.abs(m).max()
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((m * 32767).astype('<i2').tobytes())
print('ok', sys.argv[1])
