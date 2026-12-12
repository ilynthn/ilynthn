// Builds the profile's SVG shots from the GitHub GraphQL API.
//   shot 02: the contribution year as an edit timeline; Chomusuke hops along it as the playhead,
//            lighting each week it passes, and the year ends on a flash and a hue cycle.
//   end card: the signature and the credits, set like the last frame of an edit.
//   chips: one link chip per channel, in the same style.
// Usage: GITHUB_TOKEN=... node .github/scripts/cards.mjs <login> <outDir>
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const login = process.argv[2] || 'ilynthn';
const out = process.argv[3] || join(root, 'dist');
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is not set');

const gql = async (query, variables) => {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards'},
    body: JSON.stringify({query, variables}),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
};

/* ---------- data ----------
   Counts come from the contribution graph the profile itself renders (github.com/users/<login>/contributions).
   The GraphQL calendar leaves out reviews on your own pull requests, which the profile counts once per PR per day,
   so GraphQL alone came out about 100 short. GraphQL is kept for the year list and as a fallback. */
const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const graph = async (range = '') => {
  const res = await fetch(`https://github.com/users/${login}/contributions${range}`, {headers: {'User-Agent': 'profile-cards'}});
  if (!res.ok) throw new Error(`contributions page: HTTP ${res.status}`);
  const html = await res.text();
  const tips = new Map([...html.matchAll(/<tool-tip[^>]*for="(contribution-day-component-[\d-]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]));
  const days = [...html.matchAll(/<td[^>]*data-date="(\d{4}-\d\d-\d\d)"[^>]*>/g)].map((m) => {
    const id = /id="([^"]+)"/.exec(m[0])?.[1];
    const level = Number(/data-level="(\d)"/.exec(m[0])?.[1] ?? 0);
    const n = /^\s*([\d,]+) contribution/.exec(tips.get(id) ?? '');
    return {date: m[1], contributionCount: n ? Number(n[1].replace(/,/g, '')) : 0, contributionLevel: LEVELS[level]};
  }).sort((x, y) => (x.date < y.date ? -1 : 1));
  const total = /id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contribution/.exec(html);
  if (!days.length || !total) throw new Error('contributions page: graph not found');
  return {days, total: Number(total[1].replace(/,/g, ''))};
};
// group days into sunday-first weeks, the shape the GraphQL calendar has
const toWeeks = (days) => {
  const weeks = [];
  const t0 = Date.parse(days[0].date) - new Date(days[0].date).getUTCDay() * 864e5;
  for (const d of days) {
    const w = Math.floor((Date.parse(d.date) - t0) / (7 * 864e5));
    (weeks[w] ??= {contributionDays: []}).contributionDays.push(d);
  }
  return weeks.filter(Boolean);
};

const head = await gql(`query($l:String!){user(login:$l){contributionsCollection{contributionYears restrictedContributionsCount
  contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`, {l: login});
const years = head.user.contributionsCollection.contributionYears;
let cal, yearTotal, source = 'profile graph';
const allDays = new Map();
let extraAllTime = 0;
try {
  const last = await graph();
  cal = {weeks: toWeeks(last.days)};
  yearTotal = last.total;
  for (const y of years) {
    const g = await graph(`?from=${y}-01-01&to=${y}-12-31`);
    for (const d of g.days) allDays.set(d.date, d.contributionCount);
  }
  for (const d of last.days) allDays.set(d.date, d.contributionCount);
} catch (e) {
  console.warn(`${e.message}; falling back to the GraphQL calendar`);
  source = 'graphql';
  cal = head.user.contributionsCollection.contributionCalendar;
  yearTotal = cal.totalContributions + head.user.contributionsCollection.restrictedContributionsCount;
  for (const y of years) {
    const d = await gql(`query($l:String!,$f:DateTime!,$t:DateTime!){user(login:$l){contributionsCollection(from:$f,to:$t){restrictedContributionsCount
      contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
    {l: login, f: `${y}-01-01T00:00:00Z`, t: `${y}-12-31T23:59:59Z`});
    extraAllTime += d.user.contributionsCollection.restrictedContributionsCount;
    for (const w of d.user.contributionsCollection.contributionCalendar.weeks)
      for (const day of w.contributionDays) allDays.set(day.date, day.contributionCount);
  }
  for (const w of cal.weeks) for (const day of w.contributionDays) allDays.set(day.date, day.contributionCount);
}

const today = cal.weeks.at(-1).contributionDays.at(-1).date;
const dates = [...allDays.keys()].filter((d) => d <= today).sort();
let longest = 0, run = 0;
for (const d of dates) { run = allDays.get(d) > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0;
for (let i = dates.length - 1; i >= 0; i--) {
  const c = allDays.get(dates[i]);
  if (c > 0) current++;
  else if (i === dates.length - 1) continue; // today may still be empty
  else break;
}
const allTime = dates.reduce((s, d) => s + allDays.get(d), 0) + extraAllTime;

/* ---------- shared look ---------- */
const font = (name, file, style = 'normal') =>
  `@font-face{font-family:${name};font-style:${style};src:url(data:font/woff2;base64,${readFileSync(join(root, 'assets/fonts', file)).toString('base64')}) format('woff2')}`;
const FONTS = {
  cz: font('CZ', 'cinzel-bold.woff2'),
  mono: font('PM', 'megu-mono-light.woff2'),
};
const THEMES = {
  dark: {bg: '#000000', ink: '#f4f4f2', dim: '#8a8a8a', faint: 'rgba(244,244,242,.16)', cell0: '#151515',
    levels: {FIRST_QUARTILE: '#3b3b3b', SECOND_QUARTILE: '#7c7c7c', THIRD_QUARTILE: '#d9d9d6', FOURTH_QUARTILE: '#c8323c'},
    flash: '#f4f4f2', outline: '#f4f4f2'},
  light: {bg: '#f4f4f2', ink: '#111111', dim: '#6e6e6a', faint: 'rgba(17,17,17,.18)', cell0: '#e2e2dd',
    levels: {FIRST_QUARTILE: '#b8b8b2', SECOND_QUARTILE: '#7a7a74', THIRD_QUARTILE: '#262626', FOURTH_QUARTILE: '#c8323c'},
    flash: '#000000', outline: null},
};
const RED = '#c8323c';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const num = (n) => n.toLocaleString('en-US');
const frame = (W, H, t) => {
  const ticks = [[16, 16, 0], [W - 16, 16, 90], [W - 16, H - 16, 180], [16, H - 16, 270]]
    .map(([x, y, r]) => `<path d="M0 9V0H9" transform="translate(${x} ${y}) rotate(${r})" fill="none" stroke="${t.ink}" stroke-opacity=".6"/>`).join('');
  return `<rect x="16.5" y="16.5" width="${W - 33}" height="${H - 33}" fill="none" stroke="${t.faint}" stroke-dasharray="3 4"/>${ticks}`;
};
const tiny = (x, y, s, fill, anchor = 'start', extra = '') =>
  `<text x="${x}" y="${y}" font-family="PM,ui-monospace,monospace" font-size="10.5" letter-spacing="4.2" fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(s)}</text>`;

/* ---------- chomusuke: official art cutout with a white sticker rim (assets/chomusuke.png) ---------- */
const CHOMU = `data:image/png;base64,${readFileSync(join(root, 'assets/chomusuke.png')).toString('base64')}`;
const CAT_H = 78, CAT_W = Math.round(CAT_H * 155 / 182);

// solid blend of two #rrggbb colours (k = share of b), so held cells never let the green underneath show through
const mix = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

/* ---------- shot 02: the year as a timeline ---------- */
const calendarSvg = (t) => {
  const W = 880, H = 384, CELL = 11, GAP = 3, STEP = CELL + GAP;
  const weeks = cal.weeks;
  const gx = Math.round((W - weeks.length * STEP + GAP) / 2), gy = 176;
  const gBottom = gy + 7 * STEP - GAP;
  const colX = (i) => gx + i * STEP + CELL / 2;

  // hops: one per busy week (slow, high), empty stretches crossed five weeks at a time (fast, low): a speed ramp
  const totals = weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0));
  const peak = Math.max(1, ...totals);
  const heat = (i) => Math.sqrt(totals[i] / peak);
  const hops = [];
  for (let i = 0; i < weeks.length;) {
    if (totals[i] > 0) { hops.push({to: i, dur: 0.3 + 0.16 * heat(i), lift: 22 + 26 * heat(i)}); i++; continue; }
    let j = i;
    while (j < weeks.length && totals[j] === 0 && j - i < 5) j++;
    hops.push({to: j - 1, dur: 0.2, lift: 12});
    i = j;
  }
  const START = 0.7, x0 = gx - 18;
  let clock = START, px = x0;
  const lightAt = new Array(weeks.length).fill(0);
  for (const h of hops) {
    h.from = px; h.t0 = clock; h.t1 = clock + h.dur; h.x = colX(h.to);
    for (let c = 0; c < weeks.length; c++) {
      const cx = colX(c);
      if (cx > h.from && cx <= h.x + 0.1) lightAt[c] = h.t0 + ((cx - h.from) / (h.x - h.from)) * h.dur;
    }
    clock = h.t1; px = h.x;
  }
  const END = clock;
  const BOOM = END + 0.12, T = Math.ceil(BOOM + 1.6);
  // the cut plays once and holds its last frame (no restart, so no blank frames between loops); only the cat keeps breathing
  const ONCE = '1 forwards';
  const p = (s) => `${Math.min(100, Math.max(0, (s / T) * 100)).toFixed(3)}%`;
  const footY = gy - 3;
  const at = (x, y = 0) => `translate(${(x - CAT_W / 2).toFixed(1)}px,${(footY - CAT_H + y).toFixed(1)}px)`;

  // position (outer) and squash / tilt (inner) on the same clock
  let kf = `0%,${p(START)}{transform:${at(x0)};animation-timing-function:ease-out}`;
  let sq = `0%,${p(START)}{transform:none}`;
  for (const h of hops) {
    const mid = (h.t0 + h.t1) / 2;
    kf += `${p(mid)}{transform:${at((h.from + h.x) / 2, -h.lift)};animation-timing-function:ease-in}${p(h.t1)}{transform:${at(h.x)};animation-timing-function:ease-out}`;
    sq += `${p(h.t0 + 0.02)}{transform:scale(.92,1.1)}${p(mid)}{transform:rotate(-9deg) scale(.96,1.05)}${p(h.t1)}{transform:scale(1.2,.78)}${p(h.t1 + Math.min(0.09, h.dur * 0.3))}{transform:none}`;
  }
  kf += `100%{transform:${at(px)}}`;
  sq += `${p(BOOM)}{transform:none}${p(BOOM + 0.05)}{transform:scale(1.25,.75)}${p(BOOM + 0.22)},100%{transform:none}`;

  let ph = `0%,${p(START)}{transform:translateX(${x0}px)}`;
  for (const h of hops) ph += `${p(h.t1)}{transform:translateX(${h.x}px)}`;
  ph += `100%{transform:translateX(${px}px)}`;

  // hold: after the hue cycle the grid stays lit in red, each cell as bright as its contribution level; the busy cells keep a slow glow
  let base = '', lit = '', tint = '', hold = '', holdBusy = '', flashes = '', css = '';
  weeks.forEach((w, i) => {
    const offset = i === 0 ? 7 - w.contributionDays.length : 0;
    const x = gx + i * STEP;
    const L = lightAt[i];
    css += `.c${i}{animation:k${i} ${T}s ${ONCE}}@keyframes k${i}{0%,${p(L - 0.01)}{opacity:0}${p(L + 0.03)},100%{opacity:1}}`;
    if (totals[i] > 0) {
      css += `.f${i}{animation:q${i} ${T}s ${ONCE}}@keyframes q${i}{0%,${p(L - 0.01)}{opacity:0}${p(L)}{opacity:.95}${p(L + 0.25)},100%{opacity:0}}`;
      flashes += `<rect class="f${i}" x="${x - 1}" y="${gy - 1}" width="${CELL + 2}" height="${gBottom - gy + 2}" fill="${t.flash}" opacity="0"/>`;
    }
    let g = '';
    w.contributionDays.forEach((d, r) => {
      const y = gy + (r + offset) * STEP;
      base += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="${t.cell0}"/>`;
      if (d.contributionLevel !== 'NONE') g += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="${t.levels[d.contributionLevel]}"/>`;
      const a = {NONE: .2, FIRST_QUARTILE: .45, SECOND_QUARTILE: .65, THIRD_QUARTILE: .85, FOURTH_QUARTILE: 1}[d.contributionLevel];
      tint += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="#ff00ff" opacity="${a}"/>`;
      const ha = {NONE: .34, FIRST_QUARTILE: .55, SECOND_QUARTILE: .72, THIRD_QUARTILE: .87, FOURTH_QUARTILE: 1}[d.contributionLevel];
      hold += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="${mix(t.bg, RED, ha)}"/>`;
      if (d.contributionLevel !== 'NONE') holdBusy += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="#ff8a8a" opacity="${(ha * .55).toFixed(2)}"/>`;
    });
    if (g) lit += `<g class="c${i}" opacity="0">${g}</g>`;
  });

  // timecode ruler under the grid, month marks as the major ticks
  let ruler = '', lastMonth = '';
  const ry = gBottom + 10;
  weeks.forEach((w, i) => {
    const x = colX(i);
    const m = w.contributionDays[0].date.slice(5, 7);
    const major = m !== lastMonth && i > 0;
    if (major) ruler += tiny(x - 1, ry + 22, ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][+m - 1], t.dim);
    ruler += `<line x1="${x}" x2="${x}" y1="${ry}" y2="${ry + (major ? 9 : 4)}" stroke="${t.ink}" stroke-opacity="${major ? .65 : .22}"/>`;
    lastMonth = m;
  });

  const hueSteps = Array.from({length: 11}, (_, i) => -35 * i).join(';');
  const bx = px, by = footY - CAT_H / 2;
  const rays = Array.from({length: 26}, (_, i) => {
    const a = (i / 26) * Math.PI * 2, r0 = 52, r1 = 90 + (i % 3) * 40;
    return `<line x1="${(bx + Math.cos(a) * r0).toFixed(1)}" y1="${(by + Math.sin(a) * r0).toFixed(1)}" x2="${(bx + Math.cos(a) * r1).toFixed(1)}" y2="${(by + Math.sin(a) * r1).toFixed(1)}" stroke="${i % 4 ? t.ink : RED}" stroke-width="${i % 4 ? 1 : 2}"/>`;
  }).join('');

  const catLayer = (cls, extra = '') =>
    `<g class="cat ${cls}" ${extra}><g class="sq"><image href="${CHOMU}" width="${CAT_W}" height="${CAT_H}"/></g></g>`;

  css += `
  .cat{animation:hop ${T}s ${ONCE}}@keyframes hop{${kf}}
  .sq{transform-box:fill-box;transform-origin:50% 100%;animation:sq ${T}s ${ONCE},idle 2.4s ease-in-out ${T}s infinite}@keyframes sq{${sq}}@keyframes idle{0%,100%{transform:none}50%{transform:scale(1.025,.975)}}
  .ph{animation:ph ${T}s ${ONCE}}@keyframes ph{${ph}}
  .shake{animation:sh ${T}s steps(1) ${ONCE}}
  @keyframes sh{0%,${p(BOOM)}{transform:none}${p(BOOM + .04)}{transform:translate(6px,-4px)}${p(BOOM + .08)}{transform:translate(-5px,3px)}${p(BOOM + .12)}{transform:translate(3px,2px)}${p(BOOM + .16)}{transform:translate(-2px,-1px)}${p(BOOM + .22)},100%{transform:none}}
  .wf{animation:wf ${T}s steps(1) ${ONCE}}@keyframes wf{0%,${p(BOOM)}{opacity:0}${p(BOOM + .001)}{opacity:1}${p(BOOM + .067)},100%{opacity:0}}
  .rf{animation:rf ${T}s steps(1) ${ONCE}}@keyframes rf{0%,${p(BOOM + .067)}{opacity:0}${p(BOOM + .068)}{opacity:1}${p(BOOM + .134)},100%{opacity:0}}
  .tint{animation:tn ${T}s ${ONCE}}@keyframes tn{0%,${p(BOOM + .13)}{opacity:0}${p(BOOM + .14)}{opacity:.9}${p(BOOM + 1.1)}{opacity:.9}${p(BOOM + 1.5)},100%{opacity:0}}
  .hold{animation:hd ${T}s ${ONCE}}@keyframes hd{0%,${p(BOOM + 1.1)}{opacity:0}${p(BOOM + 1.5)},100%{opacity:1}}
  .busy{animation:gl 2.4s ease-in-out ${T}s infinite}@keyframes gl{0%,100%{opacity:0}50%{opacity:1}}
  .ring{transform-box:fill-box;transform-origin:center;animation:rg ${T}s ${ONCE}}
  @keyframes rg{0%,${p(BOOM)}{transform:scale(.05);opacity:0}${p(BOOM + .01)}{transform:scale(.08);opacity:1;animation-timing-function:cubic-bezier(.1,.9,.2,1)}${p(BOOM + 1)}{transform:scale(1);opacity:0}100%{opacity:0}}
  .rays{animation:ry ${T}s steps(1) ${ONCE}}@keyframes ry{0%,${p(BOOM)}{opacity:0}${p(BOOM + .01)}{opacity:1}${p(BOOM + .3)},100%{opacity:0}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}g[class^=c],.hold{opacity:1}.tint,.wf,.rf,.rays,.ring{opacity:0}}`;

  const range = `${weeks[0].contributionDays[0].date.replace(/-/g, '.')} → ${today.replace(/-/g, '.')}`;
  const totalStr = num(yearTotal);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-t="${T}" data-boom="${BOOM.toFixed(2)}" role="img" aria-label="${totalStr} contributions in the past year; Chomusuke hops along the calendar and lights each week">
<style>text{white-space:pre}${FONTS.cz}${FONTS.mono}${css}</style>
<defs><filter id="hue" color-interpolation-filters="sRGB"><feColorMatrix type="hueRotate" values="0"><animate attributeName="values" values="${hueSteps}" dur="1.1s" calcMode="discrete" repeatCount="indefinite"/></feColorMatrix></filter></defs>
<rect width="${W}" height="${H}" rx="6" fill="${t.bg}"/>
<g class="shake">
${frame(W, H, t)}
${tiny(40, 47, 'shot 02', RED)}${tiny(124, 47, 'a year of commits, cut on the beat', t.dim)}
${tiny(W - 40, 47, range, t.dim, 'end')}
<g>${base}</g><g>${lit}</g>
<g class="tint" opacity="0" filter="url(#hue)">${tint}</g>
<g class="hold" opacity="0">${hold}<g class="busy" opacity="0">${holdBusy}</g></g>
<g>${flashes}</g>
${ruler}
<g class="ph"><line x1="0" x2="0" y1="${footY - CAT_H - 10}" y2="${gBottom + 4}" stroke="${RED}" stroke-width="1.5"/></g>
<g class="rays" opacity="0">${rays}</g>
<circle class="ring" cx="${bx}" cy="${by}" r="320" fill="none" stroke="${RED}" stroke-width="3" opacity="0"/>
${catLayer('main')}
${tiny(40, H - 36, `streak ${current}d     longest ${longest}d     all time ${num(allTime)}`, t.dim)}
<text x="${W - 40}" y="${H - 32}" text-anchor="end" font-family="CZ,serif" font-weight="700" font-size="38" letter-spacing="2" fill="${t.ink}">${totalStr}</text>
${tiny(W - 56 - totalStr.length * 26, H - 36, 'past year', t.dim, 'end')}
</g>
<rect class="wf" width="${W}" height="${H}" rx="6" fill="${t.flash}" opacity="0"/>
<rect class="rf" width="${W}" height="${H}" rx="6" fill="${RED}" opacity="0"/>
</svg>`;
};

/* ---------- end card: the signature on the left, the credits on the right ---------- */
const creditsSvg = (t) => {
  const W = 880, H = 340;
  // one role per row; a row too long for the column wraps onto a second line under itself
  const rows = [
    ['code', ['C++  RUST  C#  PYTHON  SQL']],
    ['low-level', ['WIN32 HOOKS  DIRECT2D', 'DIRECTCOMPOSITION  IL2CPP']],
    ['ships on', ['TAURI  LLAMA.CPP', 'CLOUDFLARE WORKERS  SQLITE']],
    ['edit', ['AFTER EFFECTS  BLENDER  PREMIERE']],
    ['showing', ['MEGULIT']],
  ];
  const cx = 470, LINE = 21, ROW = 35;
  const span = rows.reduce((h, [, lines], i) => h + (lines.length - 1) * LINE + (i ? ROW : 0), 0);
  let y = Math.round(177 + 5 - span / 2);
  const body = rows.map(([role, lines], i) => {
    if (i) y += ROW;
    const out = tiny(cx - 22, y, role, t.dim, 'end') + lines.map((names, k) =>
      `<text x="${cx}" y="${y + 1 + k * LINE}" font-family="CZ,serif" font-weight="700" font-size="14.5" letter-spacing="1.4" fill="${i === rows.length - 1 ? RED : t.ink}">${esc(names)}</text>`).join('');
    y += (lines.length - 1) * LINE;
    return out;
  }).join('');
  // the name: a still of the NTHN chrome render (assets/nthn-chrome-*.png, from .github/scripts/nthn), fading in;
  // name and tagline sit centred in the left column, on the middle of the divider (y 177)
  const png = readFileSync(join(root, 'assets', `nthn-chrome-${t.bg === '#f4f4f2' ? 'light' : 'dark'}.png`));
  const nw = 260, nh = Math.round(nw * png.readUInt32BE(20) / png.readUInt32BE(16));
  const top = Math.round(177 - (nh + 30) / 2);
  const name = `<image x="58" y="${top}" width="${nw}" height="${nh}" href="data:image/png;base64,${png.toString('base64')}" opacity="0"><animate attributeName="opacity" values="0;1" dur=".7s" begin=".1s" fill="freeze"/></image>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="End card. NTHN, in chrome. Code: C++, Rust, C#, Python, SQL. Low-level: Win32 hooks, Direct2D, DirectComposition, IL2CPP. Ships on: Tauri, llama.cpp, Cloudflare Workers, SQLite. Edit: After Effects, Blender, Premiere, as meguminily. Showing: MeguLit">
<style>text{white-space:pre}${FONTS.cz}${FONTS.mono}.blink{animation:bl 1.1s steps(1) infinite}@keyframes bl{50%{opacity:0}}@media (prefers-reduced-motion:reduce){.blink{animation:none}}</style>
<rect width="${W}" height="${H}" rx="6" fill="${t.bg}"/>
${frame(W, H, t)}
${tiny(40, 47, 'end card', RED)}
${name}
${tiny(188, top + nh + 26, 'edits as meguminily', t.dim, 'middle')}
<line x1="340" x2="340" y1="74" y2="280" stroke="${t.faint}" stroke-dasharray="3 4"/>
${body}
${tiny(40, H - 36, 'thanks for watching', t.dim)}
<text x="${W - 58}" y="${H - 32}" text-anchor="end" font-family="CZ,serif" font-weight="700" font-size="22" letter-spacing="6" fill="${t.ink}">FIN</text>
<rect class="blink" x="${W - 50}" y="${H - 52}" width="9" height="20" fill="${RED}"/>
</svg>`;
};

/* ---------- link chips: one style for every channel, and for the MeguLit links ---------- */
// bilibili / youtube / tiktok / github: simple-icons paths, CC0. download and globe are drawn here (globe as a stroke).
const ICONS = JSON.parse(readFileSync(join(here, 'icons.json'), 'utf8'));
const CHIPS = [
  ['bilibili', 'bilibili', 'bilibili'],
  ['youtube', 'youtube', 'youtube'],
  ['douyin', 'tiktok', 'douyin'],
  ['tiktok', 'tiktok', 'tiktok'],
];
const LINKS = [
  ['download', 'download', 'download'],
  ['megulit.com', 'globe', 'site'],
  ['source', 'github', 'source'],
];
const chipSvg = (label, icon, t) => {
  const ic = ICONS[icon], d = typeof ic === 'string' ? ic : ic.d;
  const paint = typeof ic === 'string' ? `fill="${t.ink}"` : `fill="none" stroke="${t.ink}" stroke-width="${ic.stroke}" stroke-linecap="round"`;
  const W = 200, H = 48;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
<style>text{white-space:pre}${FONTS.mono}</style>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="6" fill="${t.bg}" stroke="${t.faint}"/>
<rect x="0" y="14" width="3" height="20" fill="${RED}"/>
<g transform="translate(20 14) scale(.8333)"><path d="${d}" ${paint}/></g>
${tiny(54, 29, label, t.ink)}
</svg>`;
};
mkdirSync(out, {recursive: true});
for (const [name, t] of Object.entries(THEMES)) {
  writeFileSync(join(out, `timeline-${name}.svg`), calendarSvg(t));
  writeFileSync(join(out, `credits-${name}.svg`), creditsSvg(t));
  for (const [label, icon, file] of [...CHIPS, ...LINKS]) writeFileSync(join(out, `chip-${file}-${name}.svg`), chipSvg(label, icon, t));
}
console.log(`ok (${source}): ${yearTotal} past year, streak ${current}/${longest}, all time ${allTime} -> ${out}`);
