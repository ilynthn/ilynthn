# usage: python build-name-glyphs.py SourceHanSerifCN-Heavy.otf s29 29  -> name-s29.json, committed as name-glyphs.json
# Build the spiked outline of 魚魚棟 from a font: stroke ends sharpen into thorns,
# sharp tips stretch, a few barbs sprout off long edges. Writes name-<tag>.json.
import json, math, random, sys
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

FONT, TAG = sys.argv[1], sys.argv[2]
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 7
TEXT = '魚魚棟'
TRACK = 90  # extra advance, font units
EPS = float(sys.argv[4]) if len(sys.argv) > 4 else 9
SHARP = 1.75; DOT = 32000; TIP = (50, 120); THORN = (1.1, 1.5); BARB = .45; SKEW = -0.10


class Flat(BasePen):
    def __init__(self, gs):
        super().__init__(gs); self.cs = []; self.cur = None
    def _moveTo(self, p):
        self.cur = [p]; self.cs.append(self.cur)
    def _lineTo(self, p):
        self.cur.append(p)
    def _qCurveToOne(self, a, b):
        p0 = self.cur[-1]
        for i in range(1, 7):
            t = i / 6; u = 1 - t
            self.cur.append((u*u*p0[0] + 2*u*t*a[0] + t*t*b[0], u*u*p0[1] + 2*u*t*a[1] + t*t*b[1]))
    def _curveToOne(self, a, b, c):
        p0 = self.cur[-1]
        for i in range(1, 8):
            t = i / 7; u = 1 - t
            self.cur.append(tuple(u**3*p0[k] + 3*u*u*t*a[k] + 3*u*t*t*b[k] + t**3*c[k] for k in (0, 1)))
    def _closePath(self):
        if len(self.cur) > 1 and self.cur[0] == self.cur[-1]: self.cur.pop()
    _endPath = _closePath


def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1e-9
    dmax, idx = 0, 0
    for i in range(1, len(pts)-1):
        d = abs(dy*pts[i][0] - dx*pts[i][1] + b[0]*a[1] - b[1]*a[0]) / L
        if d > dmax: dmax, idx = d, i
    if dmax > eps:
        return rdp(pts[:idx+1], eps)[:-1] + rdp(pts[idx:], eps)
    return [a, b]


def simplify(c, eps):
    # split the ring at its two farthest points, simplify each half
    i0 = 0; j0 = max(range(len(c)), key=lambda j: math.dist(c[0], c[j]))
    r = c[j0:] + c[:j0+1]
    h1 = c[:j0+1]; h2 = c[j0:] + [c[0]]
    return rdp(h1, eps)[:-1] + rdp(h2, eps)[:-1]


def area(c):
    return sum(c[i][0]*c[(i+1) % len(c)][1] - c[(i+1) % len(c)][0]*c[i][1] for i in range(len(c))) / 2


def dedupe(c):
    out = []
    for p in c:
        if not out or math.dist(out[-1], p) > 2: out.append(p)
    if len(out) > 2 and math.dist(out[0], out[-1]) <= 2: out.pop()
    return out


def turn(a, b, c):
    """signed turn at b, radians; with ink on the right (y-up), negative = convex"""
    a1 = math.atan2(b[1]-a[1], b[0]-a[0]); a2 = math.atan2(c[1]-b[1], c[0]-b[0])
    d = a2 - a1
    while d > math.pi: d -= 2*math.pi
    while d < -math.pi: d += 2*math.pi
    return d


def spike(c, rnd, ink_right, tips):
    n = len(c)
    s = -1 if ink_right else 1  # convex sign
    conv = [s * turn(c[i-1], c[i], c[(i+1) % n]) for i in range(n)]
    # outward normal of edge i->i+1 (ink on the right means outside is the left)
    def outn(i):
        a, b = c[i], c[(i+1) % n]; dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1
        return (-dy/L, dx/L) if ink_right else (dy/L, -dx/L)
    out = []
    i = 0
    used = set()
    for i in range(n):
        a, b = c[i], c[(i+1) % n]
        if conv[i] > SHARP and i not in used:
            p = c[i-1]
            ui = ((a[0]-p[0]), (a[1]-p[1])); li = math.hypot(*ui) or 1
            uo = ((b[0]-a[0]), (b[1]-a[1])); lo = math.hypot(*uo) or 1
            bx, by = ui[0]/li - uo[0]/lo, ui[1]/li - uo[1]/lo; bl = math.hypot(bx, by) or 1
            ext = TIP[0] + rnd.random() * TIP[1]
            a = (a[0] + bx/bl*ext, a[1] + by/bl*ext)
            tips.append(((a[0], a[1]), ext, len(paths)))
        out.append(a)
        L = math.dist(a, b)
        j = (i+1) % n
        if i in used: continue
        # stroke end: a short edge between two convex corners -> a thorn
        if 40 < L < 175 and conv[i] > .7 and conv[j] > .7:
            nx, ny = outn(i)
            k = THORN[0] + rnd.random() * THORN[1]
            off = (rnd.random() - .5) * .7 * L
            ex, ey = (b[0]-a[0])/L, (b[1]-a[1])/L
            m = ((a[0]+b[0])/2 + ex*off + nx*L*k, (a[1]+b[1])/2 + ey*off + ny*L*k)
            out.append(m); tips.append(((m[0], m[1]), L*k, len(paths)))
            used.add(j)
            continue
        # long edge: maybe a barb, raked along the travel direction
        if L > 240 and rnd.random() < BARB:
            nx, ny = outn(i)
            ex, ey = (b[0]-a[0])/L, (b[1]-a[1])/L
            t0 = .3 + rnd.random() * .4
            w = 34 + rnd.random() * 26
            h = 70 + rnd.random() * 100
            p1 = (a[0]+ex*(t0*L - w), a[1]+ey*(t0*L - w))
            p2 = (a[0]+ex*(t0*L + w*1.6) + nx*h, a[1]+ey*(t0*L + w*1.6) + ny*h)
            p3 = (a[0]+ex*(t0*L + w*.4), a[1]+ey*(t0*L + w*.4))
            out += [p1, p2, p3]
    return out


font = TTFont(FONT)
cmap = font.getBestCmap(); gs = font.getGlyphSet()
asc = 880  # baseline offset (y-down), font units
rnd = random.Random(SEED)
paths = []; tips = []; x0 = 0
for ch in TEXT:
    g = gs[cmap[ord(ch)]]
    pen = Flat(gs); g.draw(pen)
    cs = [simplify(dedupe(c), EPS) for c in pen.cs]
    cs = [c for c in cs if len(c) > 2]
    # the biggest contour tells which winding is ink
    big = max(cs, key=lambda c: abs(area(c)))
    ink_right_outer = area(big) < 0  # clockwise in y-up -> ink on the right
    d = []
    for c in cs:
        ink_right = ink_right_outer  # TrueType/CFF: same rule for holes (ink stays on one side)
        hole = (area(c) < 0) != (area(big) < 0)
        sp = c if hole else spike(c, rnd, ink_right, tips)
        if not hole and abs(area(c)) < DOT:  # dots (the four of 灬) become claws: drag the lowest point down and out
            k = max(range(len(sp)), key=lambda q: -sp[q][1] - .35 * sp[q][0])
            px, py = sp[k]; ext = 70 + rnd.random() * 50
            sp[k] = (px - ext * .45, py - ext)
            tips.append(((sp[k][0], sp[k][1]), ext * .6, len(paths)))
        d.append('M' + 'L'.join(f'{x0+p[0]+SKEW*(p[1]-380):.0f} {asc-p[1]:.0f}' for p in sp) + 'Z')
    paths.append(''.join(d))
    x0 += g.width + TRACK
W = x0 - TRACK
tips = sorted(tips, key=lambda t: -t[1])
json.dump({'w': W, 'h': 1000, 'paths': paths,
           'tips': [[round(x + gi*(1000+TRACK) + SKEW*(y-380)), round(asc - y), round(L)] for (x, y), L, gi in tips]}, open(f'name-{TAG}.json', 'w'))
print(TAG, 'width', W, 'thorns', len(tips))
