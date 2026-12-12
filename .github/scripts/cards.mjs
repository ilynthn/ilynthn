// Builds the profile's SVG shots from the GitHub GraphQL API.
//   shot 02: the contribution year as an edit timeline; chomusuke hops along it as the playhead,
//            lighting each week it lands on, and the year ends on an explosion.
//   end card: credits, set like the last frame of an edit.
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

/* ---------- data ---------- */
const head = await gql(`query($l:String!){user(login:$l){createdAt contributionsCollection{contributionYears restrictedContributionsCount
  contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`, {l: login});
const user = head.user;
const cal = user.contributionsCollection.contributionCalendar;
const years = user.contributionsCollection.contributionYears;

const allDays = new Map();
let restrictedAllTime = 0;
for (const y of years) {
  const d = await gql(`query($l:String!,$f:DateTime!,$t:DateTime!){user(login:$l){contributionsCollection(from:$f,to:$t){restrictedContributionsCount
    contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
  {l: login, f: `${y}-01-01T00:00:00Z`, t: `${y}-12-31T23:59:59Z`});
  restrictedAllTime += d.user.contributionsCollection.restrictedContributionsCount;
  for (const w of d.user.contributionsCollection.contributionCalendar.weeks)
    for (const day of w.contributionDays) allDays.set(day.date, day.contributionCount);
}
for (const w of cal.weeks) for (const day of w.contributionDays) allDays.set(day.date, day.contributionCount);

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
// private contributions are only visible as counts to a GITHUB_TOKEN; add them so the totals match the profile
const yearTotal = cal.totalContributions + user.contributionsCollection.restrictedContributionsCount;
const allTime = dates.reduce((s, d) => s + allDays.get(d), 0) + restrictedAllTime;

/* ---------- shared look ---------- */
const font = (name, file, style = 'normal') =>
  `@font-face{font-family:${name};font-style:${style};src:url(data:font/woff2;base64,${readFileSync(join(root, 'assets/fonts', file)).toString('base64')}) format('woff2')}`;
const FONTS = {
  it: font('CI', 'cormorant-italic.woff2', 'italic'),
  mono: font('PM', 'megu-mono-light.woff2'),
  jp: font('JM', 'noto-serif-jp-sub.woff2'),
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

/* ---------- chomusuke, pixel sprite, facing right ---------- */
// k body, r forehead cross, e eye, w bat wing. Two frames: wings up / wings down.
const SPRITE_UP = [
  '...w.w.......k...k.',
  '..wwwww......kk.kk.',
  '...wwww.....kkkkkkk',
  '....ww......kkkrkkk',
  '......w.....kkrrrkk',
  '.......w....kkkrkkk',
  '.k......w...kekkkek',
  '.k.....kkkkkkkkkkk.',
  '..k.kkkkkkkkkkkkk..',
  '...kkkkkkkkkkkkk...',
  '...kkkkkkkkkkkkk...',
  '...kk..kk...kk..kk.',
];
const SPRITE_DOWN = [
  '.............k...k.',
  '.............kk.kk.',
  '............kkkkkkk',
  '............kkkrkkk',
  '............kkrrrkk',
  '..wwww......kkkrkkk',
  '.kwwwwww....kekkkek',
  '.k..wwwwkkkkkkkkkk.',
  '..k.kkkkkkkkkkkkk..',
  '...kkkkkkkkkkkkk...',
  '...kkkkkkkkkkkkk...',
  '....kk.kk..kk.kk...',
];
const PX = 3;
const SPR_W = SPRITE_UP[0].length * PX, SPR_H = SPRITE_UP.length * PX;
const sprite = (rows) => {
  const col = {k: '#0a0a0a', r: RED, e: '#f2c94c', w: '#262626'};
  let s = '';
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c !== '.') s += `<rect x="${x * PX}" y="${y * PX}" width="${PX}" height="${PX}" fill="${col[c]}"/>`;
  }));
  return s;
};

/* ---------- shot 02: the year as a timeline ---------- */
const calendarSvg = (t) => {
  const W = 880, H = 330, CELL = 11, GAP = 3, STEP = CELL + GAP;
  const weeks = cal.weeks;
  const gx = Math.round((W - weeks.length * STEP + GAP) / 2), gy = 132;
  const gBottom = gy + 7 * STEP - GAP;

  // velo: the cat sprints through empty weeks and slows to a crawl over busy ones (smoothed, like a speed curve)
  const totals = weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0));
  const peak = Math.max(1, ...totals);
  const heat = totals.map((v) => Math.sqrt(v / peak));
  const smooth = heat.map((_, i) => Math.max(...[-2, -1, 0, 1, 2].map((k) => (heat[i + k] ?? 0) * (1 - Math.abs(k) * 0.3))));
  const hops = smooth.map((h) => 0.055 + 0.42 * h);
  const START = 0.9;
  const lands = [];
  hops.reduce((acc, d) => { lands.push(acc + d); return acc + d; }, START);
  const END = lands.at(-1);
  const BOOM = END + 0.1, T = Math.ceil(BOOM + 5.2), CUT = T - 0.6;
  const p = (s) => `${Math.min(100, Math.max(0, (s / T) * 100)).toFixed(3)}%`;

  const footY = gy - 4;
  const catAt = (cx) => [cx - SPR_W * 0.62, footY - SPR_H];
  const startX = gx - 2;
  const start = catAt(startX);
  const colX = (i) => gx + i * STEP + CELL / 2;

  let kf = `0%,${p(START)}{transform:translate(${start[0]}px,${start[1]}px);animation-timing-function:ease-out}`;
  let prevX = start[0];
  weeks.forEach((_, i) => {
    const [x, y] = catAt(colX(i));
    const t0 = lands[i] - hops[i];
    const lift = 3 + 30 * heat[i];
    kf += `${p(t0 + hops[i] * 0.5)}{transform:translate(${((prevX + x) / 2).toFixed(1)}px,${(y - lift).toFixed(1)}px);animation-timing-function:ease-in}`;
    kf += `${p(lands[i])}{transform:translate(${x.toFixed(1)}px,${y}px);animation-timing-function:ease-out}`;
    prevX = x;
  });
  kf += `${p(CUT)}{transform:translate(${prevX.toFixed(1)}px,${start[1]}px)}${p(CUT + 0.02)},100%{transform:translate(${start[0]}px,${start[1]}px)}`;

  let ph = `0%,${p(START)}{transform:translateX(${startX}px)}`;
  weeks.forEach((_, i) => { ph += `${p(lands[i])}{transform:translateX(${colX(i)}px)}`; });
  ph += `${p(CUT)}{transform:translateX(${colX(weeks.length - 1)}px)}${p(CUT + 0.02)},100%{transform:translateX(${startX}px)}`;

  let base = '', lit = '', tint = '', flashes = '', css = '';
  weeks.forEach((w, i) => {
    const offset = i === 0 ? 7 - w.contributionDays.length : 0;
    const x = gx + i * STEP;
    const L = lands[i];
    css += `.c${i}{animation:k${i} ${T}s infinite}@keyframes k${i}{0%,${p(L - 0.01)}{opacity:0}${p(L + 0.03)}{opacity:1}${p(CUT)}{opacity:1}${p(CUT + 0.02)},100%{opacity:0}}`;
    if (totals[i] > 0) {
      css += `.f${i}{animation:q${i} ${T}s infinite}@keyframes q${i}{0%,${p(L - 0.01)}{opacity:0}${p(L)}{opacity:.95}${p(L + 0.25)},100%{opacity:0}}`;
      flashes += `<rect class="f${i}" x="${x - 1}" y="${gy - 1}" width="${CELL + 2}" height="${gBottom - gy + 2}" fill="${t.flash}" opacity="0"/>`;
    }
    let g = '';
    w.contributionDays.forEach((d, r) => {
      const y = gy + (r + offset) * STEP;
      base += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="${t.cell0}"/>`;
      if (d.contributionLevel !== 'NONE') g += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="${t.levels[d.contributionLevel]}"/>`;
      const a = {NONE: .2, FIRST_QUARTILE: .45, SECOND_QUARTILE: .65, THIRD_QUARTILE: .85, FOURTH_QUARTILE: 1}[d.contributionLevel];
      tint += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="1.5" fill="#ff00ff" opacity="${a}"/>`;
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
  const bx = colX(weeks.length - 1), by = footY - SPR_H / 2;
  const rays = Array.from({length: 24}, (_, i) => {
    const a = (i / 24) * Math.PI * 2, r0 = 34, r1 = 70 + (i % 3) * 34;
    return `<line x1="${(bx + Math.cos(a) * r0).toFixed(1)}" y1="${(by + Math.sin(a) * r0).toFixed(1)}" x2="${(bx + Math.cos(a) * r1).toFixed(1)}" y2="${(by + Math.sin(a) * r1).toFixed(1)}" stroke="${i % 4 ? t.ink : RED}" stroke-width="${i % 4 ? 1 : 2}"/>`;
  }).join('');
  const word = 'エクスプロージョン！';
  const wordW = 520, wordX = W / 2 - wordW / 2, wordY = gy + 62;
  const typeEnd = BOOM + 0.25 + word.length / 24;

  css += `
  .cat{animation:hop ${T}s infinite}@keyframes hop{${kf}}
  .ph{animation:ph ${T}s infinite}@keyframes ph{${ph}}
  .wa{animation:wa .26s steps(1) infinite}.wb{animation:wb .26s steps(1) infinite}
  @keyframes wa{0%{opacity:1}50%{opacity:0}}@keyframes wb{0%{opacity:0}50%{opacity:1}}
  .shake{animation:sh ${T}s steps(1) infinite}
  @keyframes sh{0%,${p(BOOM)}{transform:none}${p(BOOM + .04)}{transform:translate(6px,-4px)}${p(BOOM + .08)}{transform:translate(-5px,3px)}${p(BOOM + .12)}{transform:translate(3px,2px)}${p(BOOM + .16)}{transform:translate(-2px,-1px)}${p(BOOM + .22)},100%{transform:none}}
  .wf{animation:wf ${T}s steps(1) infinite}@keyframes wf{0%,${p(BOOM)}{opacity:0}${p(BOOM + .001)}{opacity:1}${p(BOOM + .067)},100%{opacity:0}}
  .rf{animation:rf ${T}s steps(1) infinite}@keyframes rf{0%,${p(BOOM + .067)}{opacity:0}${p(BOOM + .068)}{opacity:1}${p(BOOM + .134)},100%{opacity:0}}
  .tint{animation:tn ${T}s infinite}@keyframes tn{0%,${p(BOOM + .13)}{opacity:0}${p(BOOM + .14)}{opacity:.92}${p(BOOM + 1.2)}{opacity:.92}${p(BOOM + 1.6)},100%{opacity:0}}
  .ring{transform-box:fill-box;transform-origin:center;animation:rg ${T}s infinite}
  @keyframes rg{0%,${p(BOOM)}{transform:scale(.05);opacity:0}${p(BOOM + .01)}{transform:scale(.08);opacity:1;animation-timing-function:cubic-bezier(.1,.9,.2,1)}${p(BOOM + 1)}{transform:scale(1);opacity:0}100%{opacity:0}}
  .rays{animation:ry ${T}s steps(1) infinite}@keyframes ry{0%,${p(BOOM)}{opacity:0}${p(BOOM + .01)}{opacity:1}${p(BOOM + .3)},100%{opacity:0}}
  .word{animation:wd ${T}s infinite}@keyframes wd{0%,${p(BOOM + .25)}{opacity:0}${p(BOOM + .26)}{opacity:1}${p(CUT - 1.4)}{opacity:1}${p(CUT - 1)},100%{opacity:0}}
  .type{transform-origin:${wordX}px 0;animation:tp ${T}s steps(${word.length}) infinite}@keyframes tp{0%,${p(BOOM + .25)}{transform:scaleX(0)}${p(typeEnd)},100%{transform:scaleX(1)}}
  .cut{animation:ct ${T}s steps(1) infinite}@keyframes ct{0%,${p(CUT)}{opacity:0}${p(CUT + .01)}{opacity:1}${p(T - .1)},100%{opacity:0}}
  .blink{animation:bl 1s steps(1) infinite}@keyframes bl{50%{opacity:0}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}g[class^=c]{opacity:1}.tint,.word,.cut,.wf,.rf,.rays,.ring{opacity:0}}`;

  const range = `${weeks[0].contributionDays[0].date.replace(/-/g, '.')} → ${today.replace(/-/g, '.')}`;
  const totalStr = num(yearTotal);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-t="${T}" data-boom="${BOOM.toFixed(2)}" role="img" aria-label="${totalStr} contributions in the last year; chomusuke hops along the calendar">
<style>text{white-space:pre}${FONTS.it}${FONTS.mono}${FONTS.jp}${css}</style>
<defs><filter id="hue" color-interpolation-filters="sRGB"><feColorMatrix type="hueRotate" values="0"><animate attributeName="values" values="${hueSteps}" dur="1.1s" calcMode="discrete" repeatCount="indefinite"/></feColorMatrix></filter>
<filter id="glow" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="rim" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="d"/><feFlood flood-color="${t.outline || t.bg}"/><feComposite in2="d" operator="in" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<clipPath id="tc"><rect class="type" x="${wordX}" y="${wordY - 50}" width="${wordW}" height="70"/></clipPath></defs>
<rect width="${W}" height="${H}" rx="6" fill="${t.bg}"/>
<g class="shake">
${frame(W, H, t)}
${tiny(40, 47, 'shot 02', RED)}${tiny(124, 47, 'a year of commits, cut on the beat', t.dim)}
${tiny(W - 40, 47, range, t.dim, 'end')}
<g>${base}</g><g>${lit}</g>
<g class="tint" opacity="0" filter="url(#hue)">${tint}</g>
<g>${flashes}</g>
${ruler}
<g class="ph"><line x1="0" x2="0" y1="${footY - SPR_H - 6}" y2="${gBottom + 4}" stroke="${RED}" stroke-width="1.5"/></g>
<g class="rays" opacity="0">${rays}</g>
<circle class="ring" cx="${bx}" cy="${by}" r="300" fill="none" stroke="${RED}" stroke-width="3" opacity="0"/>
<g class="cat" filter="url(#rim)" shape-rendering="crispEdges"><g class="wa">${sprite(SPRITE_UP)}</g><g class="wb" opacity="0">${sprite(SPRITE_DOWN)}</g></g>
<g class="word" opacity="0" clip-path="url(#tc)"><text x="${W / 2}" y="${wordY}" text-anchor="middle" font-family="JM,'Yu Mincho','Hiragino Mincho ProN',serif" font-weight="700" font-size="40" letter-spacing="6" fill="${t.bg}" stroke="${RED}" stroke-width="6" paint-order="stroke" filter="url(#glow)">${word}</text></g>
${tiny(40, H - 40, `streak ${current}d     longest ${longest}d     all time ${num(allTime)}`, t.dim)}
<text x="${W - 40}" y="${H - 36}" text-anchor="end" font-family="CI,Georgia,serif" font-style="italic" font-size="44" fill="${t.ink}">${totalStr}</text>
${tiny(W - 52 - totalStr.length * 19, H - 40, 'past year', t.dim, 'end')}
</g>
<rect class="wf" width="${W}" height="${H}" rx="6" fill="${t.flash}" opacity="0"/>
<rect class="rf" width="${W}" height="${H}" rx="6" fill="${RED}" opacity="0"/>
<g class="cut" opacity="0"><rect width="${W}" height="${H}" rx="6" fill="${t.bg}"/>${tiny(40, 47, 'shot 02', RED)}<rect class="blink" x="124" y="38" width="7" height="11" fill="${t.ink}"/></g>
</svg>`;
};

/* ---------- end card: credits ---------- */
const creditsSvg = (t) => {
  const W = 880, H = 300;
  const rows = [
    ['cut by', 'meguminily', '魚魚棟'],
    ['code', 'javascript  rust  c#  c++  powershell', ''],
    ['runs on', 'node  tauri  webview2', ''],
    ['edit', 'after effects  premiere  remotion', ''],
    ['now showing', 'megulit', ''],
  ];
  const mid = 330;
  const body = rows.map(([role, name, jp], i) => {
    const y = 96 + i * 34;
    return tiny(mid - 24, y, role, t.dim, 'end') +
      `<text x="${mid}" y="${y + 1}" font-family="CI,Georgia,serif" font-style="italic" font-size="24" word-spacing="6" fill="${i === 4 ? RED : t.ink}">${esc(name)}</text>` +
      (jp ? `<text x="${mid + 138}" y="${y}" font-family="JM,'Yu Mincho',serif" font-size="15" letter-spacing="5" fill="${t.dim}">${jp}</text>` : '');
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="credits: cut by meguminily; code in javascript, rust, c#, c++, powershell; edit in after effects, premiere, remotion">
<style>text{white-space:pre}${FONTS.it}${FONTS.mono}${FONTS.jp}.blink{animation:bl 1.1s steps(1) infinite}@keyframes bl{50%{opacity:0}}@media (prefers-reduced-motion:reduce){.blink{animation:none}}</style>
<rect width="${W}" height="${H}" rx="6" fill="${t.bg}"/>
${frame(W, H, t)}
${tiny(40, 47, 'end card', RED)}
${body}
<text x="${W - 40}" y="${H - 34}" text-anchor="end" font-family="CI,Georgia,serif" font-style="italic" font-size="30" fill="${t.ink}">fin.</text>
<rect class="blink" x="${W - 30}" y="${H - 54}" width="8" height="20" fill="${RED}"/>
${tiny(40, H - 38, 'thanks for watching', t.dim)}
</svg>`;
};

mkdirSync(out, {recursive: true});
for (const [name, t] of Object.entries(THEMES)) {
  writeFileSync(join(out, `timeline-${name}.svg`), calendarSvg(t));
  writeFileSync(join(out, `credits-${name}.svg`), creditsSvg(t));
}
console.log(`ok: ${yearTotal} past year, streak ${current}/${longest}, all time ${allTime} -> ${out}`);
