# NTHN source, step 2, the design. New Rocker's capitals, then: every spike is a curved blade on a cubic Bezier spine (whiplash, glisten / Cyber),
# sharp needle tips; outer blades of the first and last N mirror each other; T and H needles get curved side blades.
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glyphs import Face, word


def cblade(p0, p1, p2, p3, w, at=0.1, tip=1.8, n=72):
    """blade along a cubic Bezier: width w at the root, a slight swell at `at`, then a long taper to a needle"""
    L, R = [], []
    for k in range(n + 1):
        t = k / n; m = 1 - t
        x = m ** 3 * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t ** 3 * p3[0]
        y = m ** 3 * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t ** 3 * p3[1]
        dx = 3 * m * m * (p1[0] - p0[0]) + 6 * m * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0])
        dy = 3 * m * m * (p1[1] - p0[1]) + 6 * m * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1])
        d = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / d, dx / d
        wt = w * (0.75 + 0.25 * t / at) if t < at else w * (1 - (t - at) / (1 - at)) ** tip
        L.append((x + nx * wt / 2, y + ny * wt / 2)); R.append((x - nx * wt / 2, y - ny * wt / 2))
    return L + R[::-1]


def mx(b, cx):
    return [(2 * cx - x, y) for x, y in b][::-1]


def mpts(ps, cx):
    return [(2 * cx - x, y) for x, y in ps]


def rocker3():
    face = Face('NewRocker-Regular.ttf')
    polys, boxes = word(face, tracking=-40)
    B = []
    # first N, top-left: a whip that leaves the serif flat, then hooks up; a short back-barb off its belly
    top = [(130, 715), (-10, 760), (-180, 850), (-250, 1100)]
    barb = [(-60, 790), (-150, 790), (-230, 760), (-300, 690)]
    # last N, top-right: the same pair mirrored about the axis between the two outer stems
    ax = (110 + 2770) / 2
    for spine, w in ((top, 95), (barb, 45)):
        B.append(cblade(*spine, w))
        B.append(cblade(*mpts(spine, ax), w))
    # bottom tails, kept long and made sharper: left one dives down-left, right one whips up at the end
    B.append(cblade((140, -10), (-40, -70), (-250, -110), (-460, -300), 90, at=.08, tip=2.0))
    B.append(cblade((3120, -165), (3380, -190), (3620, -150), (3840, -20), 75, at=.06, tip=2.0))
    # T: crown needle with a pair of small curved side blades; the foot needle stays bare (it sits on the N's swash)
    tc, tf = 1122, 1077
    B.append(cblade((tc, 690), (tc, 850), (tc + 4, 1000), (tc + 6, 1160), 85, at=.08, tip=1.6))
    side = [(tc - 6, 840), (tc - 70, 860), (tc - 120, 920), (tc - 140, 1020)]
    B += [cblade(*side, 42), cblade(*mpts(side, tc), 42)]
    B.append(cblade((tf, 10), (tf, -140), (tf - 2, -300), (tf - 4, -460), 95, at=.06, tip=1.6))
    # H: the feet drip needles, each with an outward curved barb (the pair mirrors about the H's middle)
    hl, hr = 1494, 1914
    B.append(cblade((hl, 30), (hl, -80), (hl - 3, -180), (hl - 6, -290), 75, at=.08, tip=1.6))
    B.append(cblade((hr, 30), (hr, -100), (hr + 3, -220), (hr + 6, -360), 75, at=.08, tip=1.6))
    hb = [(hl - 6, -60), (hl - 60, -80), (hl - 100, -130), (hl - 115, -220)]
    B += [cblade(*hb, 38), cblade(*mpts(hb, (hl + hr) / 2), 38)]
    return polys, B


DESIGNS = {'rocker3': rocker3}
