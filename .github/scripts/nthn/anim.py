# NTHN source, step 5, the banner frames: 74 transparent PNGs at 24 fps. Static chrome, a light sweep across it on frames 26..51
# (rendered by chrome4.py), and three cross-star glints that flash as the sweep passes them. Frame 0 = frame 73.
# usage: python -I anim.py <sweep dir> <out dir>
import os, sys, numpy as np, cv2
src, out = sys.argv[1], sys.argv[2]
N, S0 = 74, 26
sweep = sorted(n for n in os.listdir(src) if n.endswith('.png'))
load = lambda n: cv2.imread(os.path.join(src, n), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255  # BGRA
static = load(sweep[0])
frames = [static] * S0 + [load(n) for n in sweep] + [static] * (N - S0 - len(sweep))
assert len(frames) == N
prem = lambda im: im[..., :3] * im[..., 3:]
# glints: the strongest bright corner in each third of the word (as in the still), above the floor
lum = cv2.cvtColor(prem(static), cv2.COLOR_BGR2GRAY)
har = cv2.cornerHarris(lum, 3, 3, 0.04)
score = cv2.GaussianBlur(np.clip(har, 0, None) / har.max() * (lum > 0.9), (0, 0), 2)
score[300:] = 0
cols = np.where((lum[:300] > 0.15).any(0))[0]
x0, x1 = cols.min(), cols.max()
picks = []
for q in range(3):
    a, b = int(x0 + (x1 - x0) * q / 3), int(x0 + (x1 - x0) * (q + 1) / 3)
    y, x = np.unravel_index(np.argmax(score[:, a:b]), score[:, a:b].shape)
    picks.append((int(x + a), int(y)))
# when the sweep passes each glint: the frame where the light around it peaks
peaks = []
for x, y in picks:
    win = lambda im: prem(im)[max(0, y - 30):y + 30, max(0, x - 30):x + 30].sum()
    v = [win(f) - win(static) for f in frames]
    peaks.append(int(np.argmax(v)))
print('glints', picks, 'peak frames', peaks)
H, W = lum.shape
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def star(x, y, s):
    dx, dy = np.abs(xx - x), np.abs(yy - y)
    L = 80 * s
    ray = lambda a, b, L, w: np.exp(-a / L * 3.2) * np.exp(-(b / w) ** 2)
    st = ray(dx, dy, L, 0.9) + ray(dy, dx, L * 1.15, 0.9)
    st += 0.35 * ray(np.abs(dx + dy) / 1.414, np.abs(dx - dy) / 1.414, L * 0.35, 0.8)
    st += 0.35 * ray(np.abs(dx - dy) / 1.414, np.abs(dx + dy) / 1.414, L * 0.35, 0.8)
    st += 1.2 * np.exp(-((dx ** 2 + dy ** 2) / (2 * (2.2 * s + 1) ** 2)))
    return st


def env(k, p):  # 2 frames up, 7 frames down, zero elsewhere
    d = k - p
    if -2 <= d < 0: return (d + 3) / 3
    if 0 <= d <= 7: return (1 - d / 8) ** 1.5
    return 0.0


os.makedirs(out, exist_ok=True)
sizes = [1.0, 0.75, 0.6]
for k, im in enumerate(frames):
    g = np.zeros((H, W), np.float32)
    for (x, y), p, s in zip(picks, peaks, sizes):
        e = env(k, p + 1)
        if e > 0:
            g += star(x, y, s * (0.55 + 0.45 * e)) * e
    g = np.clip(g, 0, 1)
    a = im[..., 3]
    pm = 1 - (1 - prem(im)) * (1 - g[..., None])        # screen over the premultiplied colour
    na = 1 - (1 - a) * (1 - g)
    col = np.where(na[..., None] > 1e-4, pm / np.maximum(na[..., None], 1e-4), 0)
    o = np.dstack([np.clip(col, 0, 1), na])
    cv2.imwrite(os.path.join(out, f'f_{k:04d}.png'), (o * 255 + .5).astype(np.uint8))
print('wrote', N)
