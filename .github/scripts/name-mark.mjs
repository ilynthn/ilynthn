// 魚魚棟 as a metal-band wordmark: the stroke skeletons of the three characters, rebuilt as calligraphic hairlines
// with spikes, hooks, claws, thorns and vines, mirrored ornaments around the centre axis. Lines only (fill none),
// liquid-chrome gradients along each stroke, a red/magenta split in a few bands, a faint red glow.
// markSvg() returns an <svg> string. Two timing modes:
//   - SMIL (t === null): strokes grow in stroke order on load, a highlight runs along the lines, tips glint now and then
//   - frame (t = {grow, flow, glint}): everything placed by hand, for video frames

/* ---------- skeletons, in a 100 x 100 cell (y down). k: h horizontal, v vertical, l left-falling, r right-falling,
   d dot, z folded (corner at index 1) ---------- */
const YU = [
  {k: 'l', p: [[55, 0], [30, 22]]},
  {k: 'z', p: [[42, 10], [72, 10], [58, 28]]},
  {k: 'v', p: [[18, 32], [18, 70]]},
  {k: 'z', p: [[18, 32], [82, 32], [82, 70]]},
  {k: 'h', p: [[18, 51], [82, 51]]},
  {k: 'v', p: [[50, 32], [50, 70]], sp: 1},
  {k: 'h', p: [[18, 70], [82, 70]]},
  {k: 'd', p: [[16, 80], [6, 97]]},
  {k: 'd', p: [[38, 82], [35, 98]]},
  {k: 'd', p: [[62, 82], [65, 98]]},
  {k: 'd', p: [[84, 80], [94, 97]]},
];
const DONG = [
  {k: 'h', p: [[2, 30], [36, 30]]},
  {k: 'v', p: [[19, 2], [19, 98]], sp: 1},
  {k: 'l', p: [[19, 34], [2, 72]]},
  {k: 'd', p: [[21, 40], [36, 58]]},
  {k: 'h', p: [[42, 12], [98, 12]]},
  {k: 'v', p: [[48, 24], [48, 62]]},
  {k: 'z', p: [[48, 24], [92, 24], [92, 62]]},
  {k: 'h', p: [[48, 43], [92, 43]]},
  {k: 'h', p: [[48, 62], [92, 62]]},
  {k: 'v', p: [[70, 0], [70, 100]], sp: 1},
  {k: 'l', p: [[68, 64], [44, 92]]},
  {k: 'r', p: [[72, 64], [98, 92]]},
];

/* ---------- small vector kit ---------- */
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const len = (a) => Math.hypot(a[0], a[1]);
const nrm = (a) => mul(a, 1 / (len(a) || 1));
const rot = (a, deg) => { const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [a[0] * c - a[1] * s, a[0] * s + a[1] * c]; };
const perp = (a) => [-a[1], a[0]];
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const plen = (pts) => pts.slice(1).reduce((s, p, i) => s + len(sub(p, pts[i])), 0);
const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const f1 = (n) => Math.round(n * 10) / 10;

/** point and direction at fraction t of a polyline */
const at = (pts, t) => {
  const L = plen(pts); let want = t * L;
  for (let i = 1; i < pts.length; i++) {
    const seg = len(sub(pts[i], pts[i - 1]));
    if (want <= seg || i === pts.length - 1) return {p: lerp(pts[i - 1], pts[i], Math.min(1, want / (seg || 1))), d: nrm(sub(pts[i], pts[i - 1]))};
    want -= seg;
  }
};

/** a vine: starts along dir, curls harder and harder (sign picks the curl side) */
const vine = (start, dir, length, curl, sign, steps = 14) => {
  const pts = [start]; let p = start, d = nrm(dir);
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    d = rot(d, sign * curl * (0.25 + 2.2 * k * k));
    p = add(p, mul(d, length / steps * (1 - .45 * k)));
    pts.push(p);
  }
  return pts;
};

/* ---------- variants ----------
   cells: where the three units sit (dx, dy px from centre, scale, rotation); up/down: spike length per unit, as a
   share of the cell height, mirrored so the silhouette stays symmetric */
export const VARIANTS = {
  // v1 horns: units on one line, the centre spikes tallest, a crescent blade under the word that climbs into horns
  v1: {cells: [{dx: -250, dy: 0, s: 1, r: 0, up: .26, down: .14}, {dx: 0, dy: -8, s: 1.08, r: 0, up: .5, down: .24}, {dx: 250, dy: 0, s: 1, r: 0, up: .26, down: .14}],
    over: .2, bend: .06, hook: 17, thorn: 62, hw: 5, horns: true, crown: false, wings: false, curls: false, drips: 0},
  // v2 crest: units fanned on an arc, a crown of blades over the centre, vine wings sweeping out underneath
  v2: {cells: [{dx: -232, dy: 16, s: .92, r: -10, up: .22, down: .1}, {dx: 0, dy: -4, s: 1.1, r: 0, up: .2, down: .22}, {dx: 232, dy: 16, s: .92, r: 10, up: .22, down: .1}],
    over: .14, bend: .08, hook: 14, thorn: 66, hw: 5.5, horns: false, crown: true, wings: true, curls: false, drips: 0},
  // v3 thorn vines: thinner ribbons that bow hard, stroke ends curl into tendrils, thorny drips hang off the word
  v3: {cells: [{dx: -248, dy: 0, s: 1, r: 0, up: .3, down: .14}, {dx: 0, dy: 0, s: 1.04, r: 0, up: .42, down: .18}, {dx: 248, dy: 0, s: 1, r: 0, up: .3, down: .14}],
    over: .12, bend: .15, hook: 0, thorn: 48, hw: 4, horns: false, crown: false, wings: false, curls: true, drips: 6},
};
const CELL = {w: 205, h: 225};

/** strokes in px around (0,0): {pts, sharp:Set, prof:'lens'|'blade'|'thorn', hw, core:[a,b], tip} */
export const buildMark = (variant = 'v1', seed = 29) => {
  if (variant === 'v4') return buildCrest(seed);
  const V = VARIANTS[variant]; const R = rng(seed);
  const out = [];
  const push = (o) => out.push({sharp: new Set(), core: [.2, .8], ...o});
  const thornsOn = (pts, every, hw = 2.2) => {
    const Lt = plen(pts); if (Lt < every * 1.5) return;
    const n = Math.floor(Lt / every);
    for (let i = 0; i < n; i++) {
      const t = (i + .5 + (R() - .5) * .4) / n; if (t < .15 || t > .88) continue;
      const {p, d} = at(pts, t), side = i % 2 ? 1 : -1, tl = 9 + 11 * R();
      push({pts: [p, add(p, mul(rot(d, side * 30), tl * .5)), add(p, mul(rot(d, side * (44 + 14 * R())), tl))], prof: 'thorn', hw});
    }
  };
  const curl = (p, d, n = 7, size = 26) => vine(p, d, size + 14 * R(), 18, R() < .5 ? -1 : 1, n);
  [YU, YU, DONG].forEach((g, gi) => {
    const c = V.cells[gi];
    const map = ([x, y]) => add(rot([(x - 50) / 100 * CELL.w * c.s, (y - 50) / 100 * CELL.h * c.s], c.r), [c.dx, c.dy]);
    for (const s of g) {
      const raw = s.p.map(map);
      // a folded stroke is two strokes that meet in a hard corner
      const parts = s.k === 'z' ? [{k: 'h', p: [raw[0], raw[1]]}, {k: 'f', p: [raw[1], raw[2]]}] : [{k: s.k, p: raw, sp: s.sp}];
      for (const {k, p, sp} of parts) {
        let pts = p.slice(), core = [.18, .82], tip = false, prof = 'lens', hw = V.hw;
        const L0 = plen(pts), d0 = nrm(sub(pts[1], pts[0])), d1 = nrm(sub(pts.at(-1), pts.at(-2)));
        const grow = (a, b) => { pts[0] = add(pts[0], mul(d0, -a)); pts[pts.length - 1] = add(pts.at(-1), mul(d1, b)); const L = plen(pts); core = [a / L, 1 - b / L]; };
        if (k === 'v' && sp) { grow(CELL.h * c.s * c.up * (.85 + .3 * R()), CELL.h * c.s * c.down * (.85 + .3 * R())); tip = true; hw = V.hw * 1.1; }
        else if (k === 'v' || k === 'f') grow(L0 * .12, L0 * .22);
        else if (k === 'h') grow(CELL.w * c.s * V.over * (.4 + .6 * R()), CELL.w * c.s * V.over * (.6 + .6 * R()));
        else if (k === 'l' || k === 'r') { grow(0, L0 * (.6 + .4 * R())); prof = 'blade'; hw = V.hw * 1.25; }
        else if (k === 'd') { // a comma blade, splayed outward
          const a = pts[0], b = pts.at(-1), side = a[0] < c.dx ? -1 : 1;
          const dir = rot(nrm(sub(b, a)), side * 18), L = len(sub(b, a)) * 1.35;
          pts = [a, add(a, mul(rot(dir, -side * 14), L * .5)), add(a, mul(dir, L))];
          prof = 'thorn'; hw = V.hw * .9;
        }
        if (pts.length === 2) { // calligraphic bow
          const Lb = plen(pts), b = k === 'l' ? .13 : k === 'r' ? -.11 : V.bend * (R() < .5 ? -1 : 1);
          pts = [pts[0], add(lerp(pts[0], pts[1], .5), mul(perp(nrm(sub(pts[1], pts[0]))), b * Lb)), pts[1]];
        }
        if (V.curls && (k === 'h' || k === 'r' || k === 'l')) {
          const v = curl(pts.at(-1), sub(pts.at(-1), pts.at(-2)));
          push({pts: v, prof: 'blade', hw: V.hw * .55});
        }
        push({pts, prof, hw, core, tip});
        if (V.hook && k === 'h') { // a barb turned back off the end
          const e = pts.at(-1), dE = nrm(sub(e, pts.at(-2)));
          const hp = add(e, mul(rot(dE, (gi === 2 ? -1 : 1) * 150), V.hook * (.8 + .5 * R())));
          push({pts: [e, lerp(e, hp, .5), hp], prof: 'thorn', hw: 2.6});
        }
        if (k !== 'd') thornsOn(pts, V.thorn);
      }
    }
  });
  // ornaments: built on the right and mirrored to the left
  const xs = out.flatMap((o) => o.pts.map((p) => p[0])), ys = out.flatMap((o) => o.pts.map((p) => p[1]));
  const right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const orn = [];
  if (V.horns) {
    const B = bottom - 40;
    out.push({pts: [[0, B + 30], [0, B + 62], [0, B + 104]], prof: 'thorn', hw: 4.5, sharp: new Set(), core: [0, .5]});
    orn.push({pts: [[8, B + 50], [right * .55, B + 50], [right + 6, B + 14], [right + 46, B - 56], [right + 96, B - 92]], prof: 'blade', hw: 6.5, core: [.1, .7], tip: 'end'});
    orn.push({pts: [[right * .55, B + 50], [right * .62, B + 78], [right * .56, B + 104]], prof: 'thorn', hw: 3});
    orn.push({pts: [[right + 30, B - 26], [right + 62, B - 12], [right + 90, B - 22]], prof: 'thorn', hw: 3});
  }
  if (V.crown) {
    const c = V.cells[1], base = top + 34;
    out.push({pts: [[0, base], [0, base - 50], [0, top - 62]], prof: 'thorn', hw: 5, sharp: new Set(), core: [0, .5], tip: 'end'});
    orn.push({pts: [[22, base + 6], [40, base - 40], [64, top - 36]], prof: 'thorn', hw: 4, tip: 'end'});
    orn.push({pts: [[48, base + 14], [84, base - 14], [118, top - 10]], prof: 'thorn', hw: 3.2});
  }
  if (V.wings) {
    orn.push({pts: vine([12, bottom - 30], [1, .05], 380, 3.4, -1, 22), prof: 'blade', hw: 5, core: [.05, .5]});
  }
  if (V.drips) {
    for (let i = 0; i < V.drips; i++) {
      const x = 40 + i * (right - 30) / V.drips + R() * 16, y0 = 20 + R() * 50;
      const v = vine([x, y0], [R() * .3 - .1, 1], 60 + 90 * R(), 4 + 6 * R(), R() < .5 ? -1 : 1, 12);
      orn.push({pts: v, prof: 'blade', hw: 2.4});
    }
  }
  for (const o of orn) {
    push(o);
    push({...o, pts: o.pts.map(([x, y]) => [-x, y])});
  }
  return out;
};


/* ---------- v4 crest: the v2 direction made strictly symmetric ----------
   The outer units sit mirrored (same box, mirrored tilt); every spike, fan, wing and drip is built on the right and
   reflected, axis pieces sit on x = 0. Inside the units, horizontals are staggered in length and the outermost ones
   run out into blades and hooks; box sides bow outward so the units read as shields, not grids. */
const crestCells = [{dx: -300, dy: 12, s: 1, r: -8, side: -1}, {dx: 0, dy: -4, s: 1.08, r: 0, side: 0}, {dx: 300, dy: 12, s: 1, r: 8, side: 1}];
const CW = 236, CH = 180;
const buildCrest = (seed = 29) => {
  const R = rng(seed);
  const out = [];
  const push = (o) => out.push({sharp: new Set(), core: [.2, .8], ...o});
  ;[YU, YU, DONG].forEach((g, gi) => {
    const c = crestCells[gi];
    const map = ([x, y]) => add(rot([(x - 50) / 100 * CW * c.s, (y - 50) / 100 * CH * c.s], c.r), [c.dx, c.dy]);
    const ucx = c.dx;
    const strokes = [];
    for (const s of g) {
      const raw = s.p.map(map);
      if (s.k === 'z') { strokes.push({k: 'h', p: [raw[0], raw[1]]}); strokes.push({k: 'f', p: [raw[1], raw[2]]}); }
      else strokes.push({k: s.k, p: raw, sp: s.sp});
    }
    // horizontals, top to bottom, get a staggered rhythm: long blade, short, hooked, short ...
    const hs = strokes.filter((s) => s.k === 'h').sort((a, b) => a.p[0][1] - b.p[0][1]);
    const RHYTHM = [[.42, true], [-.12, false], [.26, true], [-.04, false], [.34, true]];
    hs.forEach((s, i) => { s.rh = RHYTHM[i % RHYTHM.length]; s.ri = i; });
    for (const s of strokes) {
      let pts = s.p.slice(), prof = 'lens', hw = 6.4, core = [.18, .82];
      const L0 = plen(pts), d0 = nrm(sub(pts[1], pts[0])), d1 = nrm(sub(pts.at(-1), pts.at(-2)));
      const grow = (a, b) => { pts[0] = add(pts[0], mul(d0, -a)); pts[pts.length - 1] = add(pts.at(-1), mul(d1, b)); const L = plen(pts); core = [Math.max(0, a / L), Math.min(1, 1 - b / L)]; };
      let hookEnd = null;
      if (s.k === 'h') {
        const [ext, hook] = s.rh;
        // which end points away from the axis
        const outSide = c.side || (s.ri % 2 ? 1 : -1);
        const outAtEnd = outSide > 0; // strokes run left to right
        const long = CW * c.s * ext, inner = CW * c.s * -.06;
        if (c.side === 0) grow(long * .8, long * .8); // centre unit: symmetric stagger
        else if (outAtEnd) grow(inner, long); else grow(long, inner);
        // a slight tilt, alternating, so the bars are not parallel
        const mid = lerp(pts[0], pts.at(-1), .5), tilt = (s.ri % 2 ? 1 : -1) * (2.5 + 2 * R()) * (c.side || 1);
        pts = pts.map((p) => add(mid, rot(sub(p, mid), tilt)));
        if (ext > .2) { prof = 'blade'; hw = 7; if (!outAtEnd && c.side) pts = pts.reverse(); }
        if (hook) hookEnd = c.side === 0 ? 'both' : 'end';
      } else if (s.k === 'v' || s.k === 'f') {
        if (s.sp && c.side === 0) grow(CH * c.s * .32, CH * c.s * .1);
        else grow(L0 * .06, L0 * .16);
        // box sides bow away from the unit's centre line
        if (pts.length === 2) {
          const m = lerp(pts[0], pts[1], .5), away = Math.sign(m[0] - ucx) || 0;
          if (Math.abs(m[0] - ucx) > 12) pts = [pts[0], add(m, [away * L0 * .2, 0]), pts[1]];
        }
      } else if (s.k === 'l' || s.k === 'r') { grow(0, L0 * (c.side ? .12 : .3)); prof = 'blade'; hw = 7; }
      else if (s.k === 'd') {
        const a = pts[0], b = pts.at(-1), side = a[0] < ucx ? -1 : 1;
        const dir = rot(nrm(sub(b, a)), side * 18), L = len(sub(b, a)) * 1.3;
        pts = [a, add(a, mul(rot(dir, -side * 14), L * .5)), add(a, mul(dir, L))];
        prof = 'thorn'; hw = 5.5;
      }
      if (pts.length === 2) { const Lb = plen(pts), b = s.k === 'l' ? .13 : s.k === 'r' ? -.11 : .05 * (R() < .5 ? -1 : 1); pts = [pts[0], add(lerp(pts[0], pts[1], .5), mul(perp(nrm(sub(pts[1], pts[0]))), b * Lb)), pts[1]]; }
      push({pts, prof, hw, core, tip: s.sp && c.side === 0});
      const barb = (e, prev, sgn) => {
        const dE = nrm(sub(e, prev)), hp = add(e, mul(rot(dE, sgn * 150), 16));
        push({pts: [e, lerp(e, hp, .5), hp], prof: 'thorn', hw: 2.8});
      };
      if (hookEnd === 'end') barb(pts.at(-1), pts.at(-2), c.side > 0 ? -1 : 1);
      if (hookEnd === 'both') { barb(pts.at(-1), pts.at(-2), -1); barb(pts[0], pts[1], 1); }
    }
  });
  // symmetric ornaments
  const ys = out.flatMap((o) => o.pts.map((p) => p[1]));
  const topC = -4 - CH * 1.08 / 2, B = 12 + CH / 2 + 4;
  const orn = [];
  // crown: one axis blade with the star, two tight pairs
  out.push({pts: [[0, topC + 4], [0, topC - 26], [0, topC - 52]], prof: 'thorn', hw: 5.4, sharp: new Set(), core: [0, .5], tip: 'end'});
  orn.push({pts: [[12, topC + 6], [20, topC - 20], [30, topC - 40]], prof: 'thorn', hw: 3.8});
  orn.push({pts: [[26, topC + 14], [42, topC - 6], [58, topC - 22]], prof: 'thorn', hw: 3});
  // radial fans: up and out over the outer units, down and out between the units
  const fan = (cx, cy, angles, lens, hw) => angles.forEach((a, i) => {
    const d = rot([1, 0], a), p0 = add([cx, cy], mul(d, 14)), p1 = add(p0, mul(d, lens[i]));
    orn.push({pts: [p0, lerp(p0, p1, .5), p1], prof: 'thorn', hw});
  });
  fan(300 + CW / 2 - 30, 12 - CH / 2 + 18, [-96, -72, -48, -24], [44, 60, 46, 30], 3.4);
  fan(300 + CW / 2 - 4, 20, [4, 22, 40], [34, 26, 18], 3);
  // wings: from under the centre out to the edges, turning up into hooks
  orn.push({pts: [[14, B + 14], [140, B + 24], [320, B + 14], [430, B - 6], [476, B - 44], [462, B - 74]], prof: 'blade', hw: 7, core: [.08, .66]});
  // the axis spike under the wings
  out.push({pts: [[0, B + 8], [0, B + 36], [0, B + 66]], prof: 'thorn', hw: 5.4, sharp: new Set(), core: [0, .5]});
  // red drips hanging off the wings
  [[70, 96], [200, 74], [330, 50]].forEach(([x, L], i) => {
    const y0 = B + 22 - i * 4;
    const d = nrm([.05 + i * .1, 1]); orn.push({pts: [[x, y0], add([x, y0], mul(d, L * .5)), add([x, y0], mul(d, L))], prof: 'thorn', hw: 6 - i * .8, red: true});
  });
  for (const o of orn) { push(o); push({...o, pts: o.pts.map(([x, y]) => [-x, y])}); }
  return out;
};

/* ---------- geometry to path text ---------- */
/** straight segments between the points, sampled densely so the width profile can vary along them */
const sample = (pts, per = 8) => {
  const res = [{p: pts[0], v: 0}];
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 1; j <= per; j++) res.push({p: lerp(pts[i], pts[i + 1], j / per), v: j === per && i + 1 < pts.length - 1 ? i + 1 : -1});
  return res;
};
// width profiles, piecewise linear so the edges stay straight and the tips come to points
const PROF = {
  lens: (t) => Math.min(1, t / .28, (1 - t) / .28),
  blade: (t) => Math.min(t / .12, (1 - t) / .88),
  thorn: (t) => Math.min(.6 + t * 10, 1 - t),
};
/** the two edges of a knife-edged ribbon around the centreline; corners get a mitred offset */
const ribbon = (o) => {
  const c = sample(o.pts);
  const L = [0]; for (let i = 1; i < c.length; i++) L.push(L[i - 1] + len(sub(c[i].p, c[i - 1].p)));
  const T = L.at(-1) || 1;
  const segN = (i) => perp(nrm(sub(o.pts[i + 1], o.pts[i])));
  const A = [], B = [];
  let seg = 0;
  c.forEach(({p, v}, i) => {
    let n;
    if (v > 0) { // a corner: mitre between the two segment normals
      const n1 = segN(v - 1), n2 = segN(v), m = nrm(add(n1, n2)), cos = Math.max(.35, m[0] * n1[0] + m[1] * n1[1]);
      n = mul(m, 1 / cos); seg = v;
    } else n = segN(Math.min(seg, o.pts.length - 2));
    const w = Math.max(0, o.hw * PROF[o.prof](L[i] / T));
    A.push(add(p, mul(n, w))); B.push(sub(p, mul(n, w)));
  });
  const line = (P) => 'M' + P.map((q) => `${f1(q[0])} ${f1(q[1])}`).join('L');
  return {a: line(A), b: line(B), mid: line(c.map((x) => x.p))};
};

const RED_STOPS = {
  dark: [[0, '#ff4d7a'], [.45, '#c8323c'], [1, '#ff8aa2']],
  light: [[0, '#c8323c'], [.5, '#8e1424'], [1, '#e0475a']],
};
const CHROME_STOPS = {
  dark: [[0, '#ffffff'], [.16, '#8f98a8'], [.32, '#f6f8fc'], [.5, '#5d6472'], [.66, '#ffffff'], [.82, '#a3abb8'], [1, '#eef1f6']],
  light: [[0, '#000000'], [.3, '#3a3a40'], [.5, '#000000'], [.72, '#2c2c31'], [1, '#000000']],
};

export const markBox = (variant = 'v1', seed = 29) => {
  const S = buildMark(variant, seed);
  const xs = S.flatMap((o) => o.pts.map((p) => p[0])), ys = S.flatMap((o) => o.pts.map((p) => p[1]));
  const m = 26, x = Math.min(...xs) - m, y = Math.min(...ys) - m;
  return {x, y, w: Math.max(...xs) + m - x, h: Math.max(...ys) + m - y};
};

/**
 * @param {object} o
 * @param {'v1'|'v2'|'v3'} o.variant
 * @param {'dark'|'light'} o.theme
 * @param {string} o.uid    id prefix, unique per document
 * @param {number} o.width  rendered width in px; line widths are given in px
 * @param {null|{grow:number, flow:number, glint:number}} o.t  null = SMIL (grows on load, then loops); else one frame
 * @param {number} [o.line] scale on line widths (small renders may want a little more)
 */
export const markSvg = ({variant = 'v1', theme = 'dark', uid = 'mk', width = 800, t = null, x = 0, y = 0, seed = 29, line = 1} = {}) => {
  const S = buildMark(variant, seed);
  const bb = markBox(variant, seed);
  const k = bb.w / width; // user units per px
  const W = (px) => f1(px * k * line * 100) / 100;
  const id = (s) => `${uid}-${s}`;
  const dark = theme === 'dark';
  const N = S.length, GROW = 2.6;
  const start = (i) => (i / N) * .74, dur = (i) => (S[i].prof === 'thorn' ? .1 : .26);
  const q = (i) => (t ? Math.max(0, Math.min(1, (t.grow - start(i)) / dur(i))) : 1);
  const dash = (a, b, p) => { const v = Math.max(0, Math.min(b, p) - a); return `0 ${a.toFixed(3)} ${v.toFixed(3)} 2`; };
  const growAnim = (i, a, b) => {
    const tA = Math.min(.998, start(i) + a * dur(i)), tB = Math.min(1, start(i) + b * dur(i));
    return `<animate attributeName="stroke-dasharray" values="${dash(a, b, 0)};${dash(a, b, 0)};${dash(a, b, 1)};${dash(a, b, 1)}" keyTimes="0;${tA.toFixed(3)};${Math.min(.999, Math.max(tA + .001, tB)).toFixed(3)};1" dur="${GROW}s" fill="freeze"/>`;
  };
  const layer = (d, i, w, a, b, paint, extra = '') =>
    `<path d="${d}" pathLength="1" stroke="${paint}" stroke-width="${W(w)}" stroke-dasharray="${t ? dash(a, b, q(i)) : dash(a, b, 0)}"${extra}>${t ? '' : growAnim(i, a, b)}</path>`;

  let defs = '', body = '', flows = '', all = '';
  S.forEach((o, i) => {
    const r = ribbon(o);
    all += r.a + r.b;
    const p0 = o.pts[0], p1 = o.pts.at(-1);
    defs += `<linearGradient id="${id('g' + i)}" gradientUnits="userSpaceOnUse" x1="${f1(p0[0])}" y1="${f1(p0[1])}" x2="${f1(p1[0])}" y2="${f1(p1[1])}">${(o.red ? RED_STOPS : CHROME_STOPS)[theme].map(([off, c]) => `<stop offset="${off}" stop-color="${c}"/>`).join('')}</linearGradient>`;
    const g = `url(#${id('g' + i)})`;
    const thorn = o.prof === 'thorn';
    body += layer(r.a, i, thorn ? 1.6 : 2.4, 0, 1, g) + layer(r.b, i, 1.2, 0, 1, g);
    if (!thorn && o.hw >= 4) body += layer(r.mid, i, 1, o.core[0], o.core[1], g, ' opacity=".75"');
    if (!thorn && o.hw >= 4) { // the running highlight, on the lit edge
      const hl = dark ? '#ffffff' : '#c8323c';
      if (t) {
        const ph = (t.flow * 1.7 + i * .137) % 1.7;
        if (ph < 1 && q(i) >= 1) flows += `<path d="${r.a}" pathLength="1" stroke="${hl}" stroke-width="${W(1.3)}" stroke-dasharray="0 ${ph.toFixed(3)} .06 2"/>`;
      } else {
        const delay = (GROW + (i * .41) % 4.6).toFixed(2);
        flows += `<path d="${r.a}" pathLength="1" stroke="${hl}" stroke-width="${W(1.3)}" stroke-dasharray=".06 2" stroke-dashoffset=".06" opacity="0"><set attributeName="opacity" to="1" begin="${delay}s"/><animate attributeName="stroke-dashoffset" values=".06;-1;-1" keyTimes="0;.3;1" dur="6s" begin="${delay}s" repeatCount="indefinite"/></path>`;
      }
    }
  });
  // glints on spike and horn tips
  const tips = S.filter((o) => o.tip).map((o) => (o.tip === 'end' ? o.pts.at(-1) : o.pts[0])).sort((a, b) => a[1] - b[1]).slice(0, 4);
  const glints = tips.map((p, i) => {
    const r = 14 * k, c = dark ? '#fff' : '#c8323c';
    const flare = `<path d="M${f1(-r)} 0H${f1(r)}M0 ${f1(-r)}V${f1(r)}M${f1(-r * .32)} ${f1(-r * .32)}L${f1(r * .32)} ${f1(r * .32)}M${f1(r * .32)} ${f1(-r * .32)}L${f1(-r * .32)} ${f1(r * .32)}" stroke="${c}" stroke-width="${W(1.1)}" stroke-linecap="butt"/>`;
    if (t) {
      const ph = (t.glint + i * .29) % 1, s = ph < .08 ? Math.sin(ph / .08 * Math.PI) : 0;
      return s > 0 ? `<g transform="translate(${f1(p[0])} ${f1(p[1])}) scale(${s.toFixed(3)})">${flare}</g>` : '';
    }
    const beg = (GROW + 1.2 + i * 1.9).toFixed(1);
    return `<g transform="translate(${f1(p[0])} ${f1(p[1])})"><g transform="scale(0)"><animateTransform attributeName="transform" type="scale" values="0;1;0;0" keyTimes="0;.04;.09;1" dur="7.6s" begin="${beg}s" repeatCount="indefinite"/>${flare}</g></g>`;
  }).join('');
  // red / magenta split inside a few horizontal bands
  const R = rng(seed + 7);
  const bands = Array.from({length: 3}, () => `<rect x="${f1(bb.x)}" y="${f1(bb.y + R() * bb.h * .85)}" width="${f1(bb.w)}" height="${f1(bb.h * (.05 + R() * .1))}"/>`).join('');
  const on = (from) => (t ? Math.max(0, Math.min(1, (t.grow - from) / .2)) : 1);
  const fadeIn = (to) => (t ? '' : `<animate attributeName="opacity" values="0;0;${to}" keyTimes="0;.8;1" dur="${GROW}s" fill="freeze"/>`);
  const sOp = dark ? 1 : 1;
  const split = `<g clip-path="url(#${id('bands')})" fill="none" opacity="${t ? on(.8) * sOp : 0}">${fadeIn(sOp)}
<path d="${all}" stroke="${dark ? '#e6e9ef' : '#111114'}" stroke-width="${W(1.2)}" opacity="${dark ? .42 : .38}" transform="translate(${f1(3.2 * k)} 0)"/>
<path d="${all}" stroke="${dark ? '#e6e9ef' : '#111114'}" stroke-width="${W(1)}" opacity="${dark ? .22 : .2}" transform="translate(${f1(-2.4 * k)} ${f1(2.4 * k)})"/></g>`;
  const gOp = dark ? .38 : .16;
  const glow = `<g opacity="${t ? f1(on(.85) * gOp * 100) / 100 : 0}">${fadeIn(gOp)}<path d="${all}" fill="none" stroke="#c8323c" stroke-width="${W(4)}" filter="url(#${id('glow')})"/></g>`;
  const height = width * bb.h / bb.w;
  return `<svg xmlns="http://www.w3.org/2000/svg" x="${x}" y="${y}" width="${f1(width)}" height="${f1(height)}" viewBox="${f1(bb.x)} ${f1(bb.y)} ${f1(bb.w)} ${f1(bb.h)}" overflow="visible">
<defs>${defs}<clipPath id="${id('bands')}">${bands}</clipPath><filter id="${id('glow')}" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="${f1(5 * k)}"/></filter></defs>
${glow}${split}<g fill="none" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="6">${body}${flows}</g>${glints}
</svg>`;
};

/** every ribbon edge in one colour, for echoes and extrusions in video frames */
export const markOutline = ({variant = 'v1', width = 800, color = '#fff', px = 1.4, seed = 29} = {}) => {
  const S = buildMark(variant, seed), bb = markBox(variant, seed), k = bb.w / width;
  const d = S.map((o) => { const r = ribbon(o); return r.a + r.b; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f1(width)}" height="${f1(width * bb.h / bb.w)}" viewBox="${f1(bb.x)} ${f1(bb.y)} ${f1(bb.w)} ${f1(bb.h)}" overflow="visible"><path d="${d}" fill="none" stroke="${color}" stroke-width="${f1(px * k * 100) / 100}" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="6"/></svg>`;
};
