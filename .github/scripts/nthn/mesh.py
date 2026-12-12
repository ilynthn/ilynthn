# NTHN source, step 3: silhouette -> front surface mesh. With PROFILE=knife each stroke gets a blade section, a sharp
# ridge down its middle with slightly convex faces either side; SMOOTH takes the pixel stairs out of the outline.
# Writes an .npz for chrome.py.
#   PROFILE=knife SMOOTH=2.5 python mesh.py rocker3 nthn.npz 3 12
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from scipy.spatial import Delaunay
from glyphs import raster_glyphs
from design import DESIGNS

name, out = sys.argv[1], sys.argv[2]
ppu = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
grid = float(sys.argv[4]) if len(sys.argv) > 4 else 7.0
K, D = 0.9, 55.0   # slope near the edge, and the distance (font units) over which it flattens

polys, B = DESIGNS[name]()
g, (x0, y0, ppu, pad, H) = raster_glyphs(polys, B, ppu, pad=40)
mask = (g > 127).astype(np.uint8)
dist = cv2.distanceTransform(mask, cv2.DIST_L2, cv2.DIST_MASK_PRECISE) / ppu  # font units

contours, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
bpts = []
for c in contours:
    if len(c) < 8:
        continue
    c = c[:, 0, :].astype(np.float64)
    sg = float(__import__('os').environ.get('SMOOTH', '0'))
    if sg > 0 and len(c) > 12:  # pixel stairs out of the outline, so bevel highlights run as one line
        r = int(3 * sg); k = np.exp(-0.5 * (np.arange(-r, r + 1) / sg) ** 2); k /= k.sum()
        c = np.stack([np.convolve(np.r_[c[-r:, j], c[:, j], c[:r, j]], k, 'valid') for j in (0, 1)], 1)
    a = cv2.approxPolyDP(c.astype(np.float32).reshape(-1, 1, 2), 0.35, True)[:, 0, :].astype(np.float64)
    # resample long edges so the outline and the interior grid meet without slivers
    for i in range(len(a)):
        p, q = a[i], a[(i + 1) % len(a)]
        n = max(1, int(np.hypot(*(q - p)) / grid))
        for k in range(n):
            bpts.append(p + (q - p) * k / n)
bpts = np.array(bpts)
# interior grid, kept away from the outline
ys, xs = np.mgrid[grid / 2:mask.shape[0]:grid, grid / 2:mask.shape[1]:grid]
ip = np.stack([xs.ravel(), ys.ravel()], 1)
dpx = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
keep = dpx[ip[:, 1].astype(int).clip(0, mask.shape[0] - 1), ip[:, 0].astype(int).clip(0, mask.shape[1] - 1)] > grid * 0.45
ip = ip[keep]
# ridge points: local maxima of the distance field, so the crest is a real edge in the mesh
ridge = (dpx > 1.5) & (dpx >= cv2.dilate(dpx, np.ones((3, 3), np.uint8)) - 0.01)
ry, rx = np.nonzero(ridge)
rp = np.stack([rx, ry], 1).astype(np.float64)
if len(rp):
    sel = np.zeros(len(rp), bool)
    cell = {}
    for i, (x, y) in enumerate(rp):  # thin the ridge points to about one per grid/2
        key = (int(x // (grid / 2)), int(y // (grid / 2)))
        if key not in cell:
            cell[key] = i; sel[i] = True
    rp = rp[sel]
pts = np.vstack([bpts, ip, rp])
pts = np.unique(np.round(pts, 2), axis=0)
tri = Delaunay(pts)
T = tri.simplices
cen = pts[T].mean(1)
mids = [(pts[T[:, a]] + pts[T[:, b]]) / 2 for a, b in ((0, 1), (1, 2), (2, 0))]
inside = lambda p: mask[p[:, 1].round().astype(int).clip(0, mask.shape[0] - 1), p[:, 0].round().astype(int).clip(0, mask.shape[1] - 1)] > 0
ok = inside(cen) & inside(mids[0]) & inside(mids[1]) & inside(mids[2])
T = T[ok]
used = np.unique(T)
remap = -np.ones(len(pts), int); remap[used] = np.arange(len(used))
pts, T = pts[used], remap[T]
# distance at each vertex, bilinear; outline vertices sit on the edge (0)
def bil(img, p):
    x, y = p[:, 0], p[:, 1]
    x0_, y0_ = np.floor(x).astype(int).clip(0, img.shape[1] - 2), np.floor(y).astype(int).clip(0, img.shape[0] - 2)
    fx, fy = (x - x0_).clip(0, 1), (y - y0_).clip(0, 1)
    return (img[y0_, x0_] * (1 - fx) * (1 - fy) + img[y0_, x0_ + 1] * fx * (1 - fy) + img[y0_ + 1, x0_] * (1 - fx) * fy + img[y0_ + 1, x0_ + 1] * fx * fy)
d = bil(dist, pts)
nb = len(np.unique(np.round(bpts, 2), axis=0))
# outline vertices: anything within half a pixel of the edge
d[d < 0.6 / ppu] = 0
import os
if os.environ.get('PROFILE') == 'knife':
    # blade section: constant slope from both edges, so every stroke has a sharp central ridge
    # local half-width m from the ridge height nearby; t = d/m runs 0 at the edge to 1 on the ridge.
    # convex faces (steep at the edge, still sloped at the ridge) keep the crest sharp and give each face a gradient
    dsm = cv2.GaussianBlur(dist.astype(np.float32), (0, 0), 1.2 * ppu)
    mloc = cv2.dilate(dsm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(50 * ppu) | 1, int(50 * ppu) | 1)))
    dv, mv = bil(dsm, pts), np.maximum(bil(mloc, pts), 1.0)
    t = np.clip(dv / mv, 0, 1)
    h = 0.62 * mv * (1.6 * t - 0.6 * t * t)
    h[d == 0] = 0
elif os.environ.get('PROFILE') == 'round':
    R = 60.0
    t = np.minimum(d / R, 1.0)
    h = 0.75 * R * np.sqrt(1 - (1 - t) ** 2)
else:
    h = K * D * (1 - np.exp(-d / D))
# back to font units, y up
fx = (pts[:, 0] - pad) / ppu + x0
fy = (H - pts[:, 1] - pad) / ppu + y0
np.savez(out, x=fx, y=fy, h=h, tris=T.astype(np.int32))
print(name, 'verts', len(pts), 'tris', len(T), 'w', fx.max() - fx.min(), 'h', fy.max() - fy.min(), 'hmax', h.max())
