# NTHN source, step 1: glyph outlines from a real font (fontTools), flattened to polylines, plus the raster that
# merges glyphs and blades. The font is New Rocker (SIL OFL 1.1, github.com/google/fonts/tree/main/ofl/newrocker):
# put NewRocker-Regular.ttf in ./fonts before running.
import math
import os
import cv2
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen

FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts') + os.sep


def _flatten(ops, steps=16):
    """recording-pen ops -> list of closed polylines (font units, y up)"""
    polys, cur, start = [], [], None
    for op, args in ops:
        if op == 'moveTo':
            cur = [args[0]]
        elif op == 'lineTo':
            cur.append(args[0])
        elif op == 'qCurveTo':
            pts = list(args)
            p0 = cur[-1]
            offs, end = pts[:-1], pts[-1]
            if end is None:  # closed contour of off-curve points only (rare)
                end = offs[0]
            # implied on-curve points between consecutive off-curve points
            segs = []
            for i, c in enumerate(offs):
                e = end if i == len(offs) - 1 else ((c[0] + offs[i + 1][0]) / 2, (c[1] + offs[i + 1][1]) / 2)
                segs.append((c, e))
            for c, e in segs:
                for k in range(1, steps + 1):
                    t = k / steps
                    cur.append(((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * e[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * e[1]))
                p0 = e
        elif op == 'curveTo':
            c1, c2, e = args
            p0 = cur[-1]
            for k in range(1, steps + 1):
                t = k / steps
                mt = 1 - t
                cur.append((mt ** 3 * p0[0] + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t ** 3 * e[0],
                            mt ** 3 * p0[1] + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t ** 3 * e[1]))
        elif op in ('closePath', 'endPath'):
            if len(cur) > 2:
                polys.append(cur)
            cur = []
    return polys


class Face:
    def __init__(self, file, wght=None):
        self.f = TTFont(FONTS + file)
        if wght is not None and 'fvar' in self.f:
            from fontTools.varLib.instancer import instantiateVariableFont
            self.f = instantiateVariableFont(self.f, {'wght': wght})
        self.gs = self.f.getGlyphSet()
        self.cmap = self.f.getBestCmap()
        self.upm = self.f['head'].unitsPerEm

    def glyph(self, ch):
        name = self.cmap[ord(ch)]
        pen = DecomposingRecordingPen(self.gs)
        self.gs[name].draw(pen)
        return _flatten(pen.value), self.gs[name].width


def word(face, text='NTHN', tracking=0, xform=None):
    """polylines for the word; xform(i, poly) may reshape each letter"""
    x, out, boxes = 0, [], []
    for i, ch in enumerate(text):
        polys, adv = face.glyph(ch)
        polys = [[(px + x, py) for px, py in p] for p in polys]
        if xform:
            polys = xform(i, polys)
        out += polys
        xs = [p[0] for q in polys for p in q]
        boxes.append((min(xs), max(xs)))
        x += adv + tracking
    return out, boxes


def blade(a, b, w, at=0.15, bend=0.0, n=24):
    """a tapering blade from a (width w) to a needle point at b; `at` = where it is widest; bend curves it sideways"""
    ax, ay = a; bx, by = b
    L = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / L, (by - ay) / L
    nx, ny = -uy, ux
    left, right = [], []
    for k in range(n + 1):
        t = k / n
        wt = w * (t / at if t < at else (1 - (t - at) / (1 - at)) ** 1.15) if at > 0 else w * (1 - t) ** 1.15
        if t < at and at > 0:
            wt = w * (0.6 + 0.4 * t / at)
        off = bend * L * math.sin(math.pi * t) * 0.5 * t
        cx, cy = ax + ux * L * t + nx * off, ay + uy * L * t + ny * off
        left.append((cx + nx * wt / 2, cy + ny * wt / 2))
        right.append((cx - nx * wt / 2, cy - ny * wt / 2))
    return left + right[::-1]


def raster(polys, px_per_unit, pad=60):
    xs = [p[0] for q in polys for p in q]; ys = [p[1] for q in polys for p in q]
    x0, y0 = min(xs), min(ys)
    W = int((max(xs) - x0) * px_per_unit) + 2 * pad; H = int((max(ys) - y0) * px_per_unit) + 2 * pad
    m = np.zeros((H, W), np.uint8)
    for q in polys:
        pts = np.array([((px - x0) * px_per_unit + pad, H - ((py - y0) * px_per_unit + pad)) for px, py in q], np.float64)
        # each contour filled with XOR so counters stay open, then OR-ed into the union
        layer = np.zeros_like(m)
        cv2.fillPoly(layer, [np.round(pts * 16).astype(np.int32)], 255, lineType=cv2.LINE_AA, shift=4)
        m = np.maximum(m, layer)
    return m


def raster_glyphs(face_polys, extra, px_per_unit, pad=60):
    """glyph contours with even-odd fill (keeps counters), extras OR-ed on top"""
    allp = face_polys + extra
    xs = [p[0] for q in allp for p in q]; ys = [p[1] for q in allp for p in q]
    x0, y0 = min(xs), min(ys)
    W = int((max(xs) - x0) * px_per_unit) + 2 * pad; H = int((max(ys) - y0) * px_per_unit) + 2 * pad
    to = lambda q: np.round(np.array([((px - x0) * px_per_unit + pad, H - ((py - y0) * px_per_unit + pad)) for px, py in q]) * 16).astype(np.int32)
    g = np.zeros((H, W), np.uint8)
    # nonzero-ish: contours wound like the majority are ink (overlaps union), the others are counters
    area = lambda q: sum(q[i][0] * q[(i + 1) % len(q)][1] - q[(i + 1) % len(q)][0] * q[i][1] for i in range(len(q)))
    signs = [area(q) > 0 for q in face_polys]
    ink = sum(signs) >= len(signs) / 2
    for q, sg in zip(face_polys, signs):
        if sg == ink:
            cv2.fillPoly(g, [to(q)], 255, lineType=cv2.LINE_8, shift=4)
    for q, sg in zip(face_polys, signs):
        if sg != ink:
            cv2.fillPoly(g, [to(q)], 0, lineType=cv2.LINE_8, shift=4)
    for q in extra:
        cv2.fillPoly(g, [to(q)], 255, lineType=cv2.LINE_8, shift=4)
    return g, (x0, y0, px_per_unit, pad, H)
