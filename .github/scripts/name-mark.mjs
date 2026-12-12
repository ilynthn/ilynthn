// 魚魚棟 as one cyber-sigil emblem: filled knife blades along smooth centrelines, needle tips at both ends,
// mirrored about the vertical axis. Liquid chrome inside each blade (a horizon gradient, a lit spine, a dark band),
// a sheen that sweeps across, glints on the top tips, a faint red glow. No outline, no colour split.
// markSvg() returns an <svg> string. Two timing modes:
//   - SMIL (t === null): blades grow root to tip on load, then the sheen sweeps and tips glint now and then
//   - frame (t = {grow, flow, glint}): one still, for video frames

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const len = (a) => Math.hypot(a[0], a[1]);
const nrm = (a) => mul(a, 1 / (len(a) || 1));
const f1 = (n) => Math.round(n * 10) / 10;

/* ---------- skeletons. Units: the emblem is about 1000 wide, y down, axis at x = 0.
   A blade: pts from root to tip (Catmull-Rom through them), hw = half width at the widest point,
   pk = where along the blade the widest point sits, ax = lies on the axis (not mirrored), red = red accent. ---------- */
const SIGILS = {
  // wings: a sword on the axis, an eye where 田 sits, swept wings that rise at the tips, 灬 as fangs below
  v4: [
    {pts: [[0, -34], [0, -120], [0, -232]], hw: 15, pk: .14, ax: 1},
    {pts: [[0, 40], [0, 120], [0, 214]], hw: 13, pk: .14, ax: 1},
    {pts: [[0, -30], [0, 0], [0, 30]], hw: 10, pk: .5, ax: 1, red: 1},
    {pts: [[2, -78], [40, -46], [52, 0], [36, 44], [2, 76]], hw: 8, pk: .5},
    {pts: [[44, -26], [150, -62], [290, -46], [410, -98], [486, -196]], hw: 19, pk: .2},
    {pts: [[46, 22], [160, 48], [280, 40], [380, 86], [430, 150]], hw: 13, pk: .2},
    {pts: [[150, -66], [178, -120], [174, -176]], hw: 8, pk: .3},
    {pts: [[268, -52], [302, -100], [304, -146]], hw: 7, pk: .3},
    {pts: [[14, -96], [46, -140], [48, -186]], hw: 7, pk: .3},
    {pts: [[26, 70], [52, 118], [46, 170]], hw: 8, pk: .28},
    {pts: [[110, 44], [136, 92], [128, 132]], hw: 6.5, pk: .28},
  ],
};

/* ---------- geometry ---------- */
const catmull = (P, per = 16) => {
  const Q = [P[0], ...P, P.at(-1)], out = [];
  for (let i = 1; i < Q.length - 2; i++)
    for (let j = 0; j < per; j++) {
      const t = j / per, [p0, p1, p2, p3] = [Q[i - 1], Q[i], Q[i + 1], Q[i + 2]];
      const t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  out.push(P.at(-1));
  return out;
};
const prof = (t, pk) => { const u = t < pk ? .5 * t / pk : .5 + .5 * (t - pk) / (1 - pk); return Math.pow(Math.max(0, Math.sin(Math.PI * u)), .72); };

/** a blade: centreline samples, arc-length fractions, normals, widths */
const blade = (o) => {
  const c = catmull(o.pts, Math.max(10, Math.round(40 / (o.pts.length - 1))));
  const L = [0]; for (let i = 1; i < c.length; i++) L.push(L[i - 1] + len(sub(c[i], c[i - 1])));
  const T = L.at(-1);
  const n = c.map((_, i) => { const d = nrm(sub(c[Math.min(i + 1, c.length - 1)], c[Math.max(i - 1, 0)])); return [-d[1], d[0]]; });
  const w = L.map((l) => o.hw * prof(l / T, o.pk));
  // which side faces the light (straight above); axis blades get a centred spine
  const up = n.reduce((s, v) => s - v[1], 0) / n.length;
  const side = Math.abs(up) < .25 ? 0 : Math.sign(up);
  return {c, n, w, side, T};
};
/** closed outline of a strip: centre shifted by off(i) along the normal, half width hw(i) */
const strip = (b, off, hw) => {
  const A = [], B = [];
  b.c.forEach((p, i) => { const m = add(p, mul(b.n[i], off(i))); A.push(add(m, mul(b.n[i], hw(i)))); B.push(sub(m, mul(b.n[i], hw(i)))); });
  return 'M' + [...A, ...B.reverse()].map((q) => `${f1(q[0])} ${f1(q[1])}`).join('L') + 'Z';
};

export const buildMark = (variant = 'v4') => {
  const out = [];
  for (const o of SIGILS[variant] || SIGILS.v4) {
    out.push(o);
    if (!o.ax) out.push({...o, pts: o.pts.map(([x, y]) => [-x, y])});
  }
  return out;
};

export const markBox = (variant = 'v4') => {
  const pts = buildMark(variant).flatMap((o) => { const b = blade(o); return b.c.flatMap((p, i) => [add(p, mul(b.n[i], b.w[i])), sub(p, mul(b.n[i], b.w[i]))]); });
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), m = 18;
  const x = Math.min(...xs) - m, y = Math.min(...ys) - m;
  return {x, y, w: Math.max(...xs) + m - x, h: Math.max(...ys) + m - y};
};

const CHROME = {
  dark: [[0, '#ffffff'], [.3, '#c9d0db'], [.46, '#7c8596'], [.5, '#2b2f37'], [.53, '#e9edf3'], [.7, '#8e97a6'], [1, '#d7dce4']],
  light: [[0, '#3c414a'], [.3, '#15171b'], [.47, '#050506'], [.5, '#000000'], [.53, '#5b616c'], [.68, '#0e0f12'], [1, '#26292f']],
};
const RED = {dark: [[0, '#ff7a96'], [.5, '#d0283c'], [1, '#7a0f1c']], light: [[0, '#e0475a'], [.5, '#a8182a'], [1, '#5c0912']]};

/**
 * @param {object} o
 * @param {'v4'} o.variant
 * @param {'dark'|'light'} o.theme
 * @param {string} o.uid    id prefix, unique per document
 * @param {number} o.width  rendered width in px
 * @param {null|{grow:number, flow:number, glint:number}} o.t  null = SMIL; else one frame
 */
export const markSvg = ({variant = 'v4', theme = 'dark', uid = 'mk', width = 800, t = null, x = 0, y = 0} = {}) => {
  const S = buildMark(variant), bb = markBox(variant), k = bb.w / width;
  const id = (s) => `${uid}-${s}`, dark = theme === 'dark';
  const N = S.length, GROW = 2.4;
  // grow order: roots nearest the centre first
  const rank = S.map((o, i) => [len(o.pts[0]), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const start = Array(N); rank.forEach((i, r) => { start[i] = (r / N) * .62; });
  const dur = (i) => (S[i].hw >= 10 ? .34 : .2);
  const q = (i) => (t ? Math.max(0, Math.min(1, (t.grow - start[i]) / dur(i))) : 1);
  const ease = (v) => 1 - Math.pow(1 - v, 3);

  let defs = '', masks = '', base = '', spine = '', band = '', union = '';
  const box = `x="${f1(bb.x)}" y="${f1(bb.y)}" width="${f1(bb.w)}" height="${f1(bb.h)}"`;
  defs += `<linearGradient id="${id('ch')}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(bb.y + bb.h * .04)}" x2="0" y2="${f1(bb.y + bb.h * .96)}">${CHROME[theme].map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  defs += `<linearGradient id="${id('rd')}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(bb.y)}" x2="0" y2="${f1(bb.y + bb.h)}">${RED[theme].map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  S.forEach((o, i) => {
    const b = blade(o);
    const shape = strip(b, () => 0, (j) => b.w[j]);
    union += shape;
    // growth mask: a wide stroke along the centreline, revealed root to tip
    const cl = 'M' + b.c.map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L');
    const sw = f1(o.hw * 2.6 + 6);
    if (t) {
      const v = ease(q(i));
      masks += `<mask id="${id('m' + i)}" maskUnits="userSpaceOnUse" ${box}><path d="${cl}" pathLength="1" fill="none" stroke="#fff" stroke-width="${sw}" stroke-dasharray="${v.toFixed(3)} 2"/></mask>`;
    } else {
      const a = (start[i] / 1).toFixed(3), e = Math.min(.999, start[i] + dur(i)).toFixed(3);
      masks += `<mask id="${id('m' + i)}" maskUnits="userSpaceOnUse" ${box}><path d="${cl}" pathLength="1" fill="none" stroke="#fff" stroke-width="${sw}" stroke-dasharray="0 2"><animate attributeName="stroke-dasharray" values="0 2;0 2;1 2;1 2" keyTimes="0;${a};${e};1" keySplines="0 0 1 1;.2 .6 .3 1;0 0 1 1" calcMode="spline" dur="${GROW}s" fill="freeze"/></path></mask>`;
    }
    const m = ` mask="url(#${id('m' + i)})"`;
    if (t && q(i) <= 0) return;
    base += `<path d="${shape}" fill="url(#${id(o.red ? 'rd' : 'ch')})"${m}/>`;
    // lit spine toward the light, dark band on the far side: what makes it read as polished metal
    const s = b.side || 0;
    const lit = dark ? '#ffffff' : '#e8ecf2';
    spine += `<path d="${strip(b, (j) => s * b.w[j] * .4, (j) => b.w[j] * (s ? .26 : .2))}" fill="${o.red ? '#ffd0d8' : lit}" opacity="${o.red ? .55 : dark ? .9 : .78}"${m}/>`;
    if (s) band += `<path d="${strip(b, (j) => -s * b.w[j] * .3, (j) => b.w[j] * .2)}" fill="${dark ? '#1c1f26' : '#000'}" opacity="${dark ? .55 : .9}"${m}/>`;
  });

  // a sheen that sweeps across the whole emblem: a moving gradient over the union of the blades
  const sheenW = bb.w * .14, span = bb.w + sheenW * 4, x0 = bb.x - sheenW * 2;
  const ph = t ? (t.flow * .5) % 1.6 : 0; // frame mode: one pass, then a rest
  const stops = `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${dark ? .85 : .6}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>`;
  const sweep = t ? '' : `<animateTransform attributeName="gradientTransform" type="translate" values="${f1(x0)} 0;${f1(x0 + span)} 0;${f1(x0 + span)} 0" keyTimes="0;.45;1" dur="5.5s" begin="${GROW}s" repeatCount="indefinite"/>`;
  defs += `<linearGradient id="${id('sh')}" gradientUnits="userSpaceOnUse" x1="${f1(-sheenW)}" y1="0" x2="${f1(sheenW)}" y2="${f1(sheenW * .35)}" gradientTransform="translate(${f1(x0 + Math.min(ph, 1) * span)} 0)">${stops}${sweep}</linearGradient>`;
  const sheen = t ? (ph < 1 && t.grow >= 1 ? `<path d="${union}" fill="url(#${id('sh')})"/>` : '')
    : `<path d="${union}" fill="url(#${id('sh')})" opacity="0"><set attributeName="opacity" to="1" begin="${GROW}s"/></path>`;

  // glints on the highest tips
  const tips = S.map((o) => o.pts.at(-1)).sort((a, b) => a[1] - b[1]).filter((p, i, a) => i === 0 || Math.abs(p[1] - a[0][1]) < bb.h * .35).slice(0, 3);
  const glints = tips.map((p, i) => {
    const r = 16 * k, c = dark ? '#fff' : '#c8323c';
    const flare = `<path d="M${f1(-r)} 0L0 ${f1(-r * .12)}L${f1(r)} 0L0 ${f1(r * .12)}ZM0 ${f1(-r)}L${f1(r * .12)} 0L0 ${f1(r)}L${f1(-r * .12)} 0Z" fill="${c}"/>`;
    if (t) {
      const ph = (t.glint + i * .31) % 1, sc = ph < .08 ? Math.sin(ph / .08 * Math.PI) : 0;
      return sc > 0 ? `<g transform="translate(${f1(p[0])} ${f1(p[1])}) scale(${sc.toFixed(3)})">${flare}</g>` : '';
    }
    const beg = (GROW + 1 + i * 1.7).toFixed(1);
    return `<g transform="translate(${f1(p[0])} ${f1(p[1])})"><g transform="scale(0)"><animateTransform attributeName="transform" type="scale" values="0;1;0;0" keyTimes="0;.04;.09;1" dur="7.2s" begin="${beg}s" repeatCount="indefinite"/>${flare}</g></g>`;
  }).join('');

  const on = (from) => (t ? Math.max(0, Math.min(1, (t.grow - from) / .25)) : 1);
  const gOp = dark ? .5 : .2;
  const glow = `<g opacity="${t ? f1(on(.75) * gOp * 100) / 100 : 0}">${t ? '' : `<animate attributeName="opacity" values="0;0;${gOp}" keyTimes="0;.75;1" dur="${GROW}s" fill="freeze"/>`}<path d="${union}" fill="#c8323c" filter="url(#${id('glow')})"/></g>`;
  const height = width * bb.h / bb.w;
  return `<svg xmlns="http://www.w3.org/2000/svg" x="${x}" y="${y}" width="${f1(width)}" height="${f1(height)}" viewBox="${f1(bb.x)} ${f1(bb.y)} ${f1(bb.w)} ${f1(bb.h)}" overflow="visible">
<defs>${defs}${masks}<filter id="${id('glow')}" x="-15%" y="-25%" width="130%" height="150%"><feGaussianBlur stdDeviation="${f1(7 * k)}"/></filter></defs>
${glow}<g>${base}${band}${spine}</g>${sheen}${glints}
</svg>`;
};

/** every blade outline in one colour, for echoes and extrusions in video frames */
export const markOutline = ({variant = 'v4', width = 800, color = '#fff', px = 1.4} = {}) => {
  const S = buildMark(variant), bb = markBox(variant), k = bb.w / width;
  const d = S.map((o) => { const b = blade(o); return strip(b, () => 0, (j) => b.w[j]); }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f1(width)}" height="${f1(width * bb.h / bb.w)}" viewBox="${f1(bb.x)} ${f1(bb.y)} ${f1(bb.w)} ${f1(bb.h)}" overflow="visible"><path d="${d}" fill="none" stroke="${color}" stroke-width="${f1(px * k * 100) / 100}" stroke-linejoin="round"/></svg>`;
};
