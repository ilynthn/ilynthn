// 魚魚棟 as liquid chrome: spiked outlines (name-glyphs.json, built by build-name-glyphs.py from
// Source Han Serif CN Heavy, OFL, seed 29)
// filled with a horizon-reflection gradient, bevelled with specular light, a red rim, a slow sheen and
// a few glints on the thorn tips. Returns an <svg> string; no fonts needed, so it works inside <img>.
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const GLYPHS = JSON.parse(readFileSync(join(here, 'name-glyphs.json'), 'utf8'));

export const PAD = {x: 150, top: 170, bottom: 110}; // room for thorns, in font units
export const box = (g = GLYPHS) => ({x: -PAD.x, y: -PAD.top, w: g.w + 2 * PAD.x, h: 1000 + PAD.top + PAD.bottom});

const CHROME = {
  dark: [[0, '#eef1f6'], [.1, '#ffffff'], [.26, '#b4b9c3'], [.4, '#5b606b'], [.47, '#1d1f25'], [.5, '#060607'], [.53, '#3a0d13'],
    [.58, '#a32835'], [.615, '#e2c4c8'], [.66, '#f6f6f7'], [.76, '#c6cad2'], [.86, '#7b808b'], [.94, '#d9dce2'], [1, '#ffffff']],
  light: [[0, '#fbfbfb'], [.2, '#b9bdc5'], [.4, '#4a4e57'], [.48, '#15161a'], [.5, '#000000'], [.55, '#6d1c27'],
    [.61, '#a8323e'], [.68, '#d8d9de'], [.82, '#5a5e67'], [.92, '#a7abb3'], [1, '#e9eaee']],
};

/**
 * @param {object} o
 * @param {'dark'|'light'} o.theme
 * @param {string} o.uid      id prefix, unique per document
 * @param {number} [o.height] rendered height in px (width follows)
 * @param {number|null} [o.sheen] 0..1 to place the sheen by hand (video frames); null = slow SMIL loop
 * @param {boolean} [o.glints] twinkling stars on the longest thorns
 * @param {boolean} [o.standalone] wrap as a standalone svg element with x/y
 */
export const metalSvg = ({theme = 'dark', uid = 'm', height = 100, sheen = null, glints = true, x = 0, y = 0, g = GLYPHS} = {}) => {
  const b = box(g);
  const width = height * b.w / b.h;
  const d = g.paths.join('');
  const id = (s) => `${uid}-${s}`;
  const stops = CHROME[theme].map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
  const outline = theme === 'dark' ? '#000' : '#0a0a0b';
  const sweepX = sheen === null ? 0 : -1.1 * g.w + sheen * 2.6 * g.w;
  const sheenAnim = sheen === null
    ? `<animateTransform attributeName="gradientTransform" type="translate" values="${-1.2 * g.w} 0;${1.6 * g.w} 0;${1.6 * g.w} 0" keyTimes="0;.45;1" dur="5s" repeatCount="indefinite"/>`
    : '';
  // a glint fires when the sheen band crosses its thorn tip
  const v2 = (g.w * .5) ** 2 + 1000 ** 2;
  const crossX = (tx, ty) => tx - (.5 * v2 - ty * 1000) / (g.w * .5); // sweepX that puts the band on (tx, ty)
  const tips = glints ? g.tips.slice(0, 3) : [];
  const star = (tx, ty, i) => {
    const s = 80 - i * 14, q = s * .09;
    const p = `M0 ${-s}C${q} ${-q} ${q} ${-q} ${s} 0C${q} ${q} ${q} ${q} 0 ${s}C${-q} ${q} ${-q} ${q} ${-s} 0C${-q} ${-q} ${-q} ${-q} 0 ${-s}Z`;
    const cx = crossX(tx, ty);
    let anim = '', sc = 0;
    if (sheen === null) {
      const t = Math.min(.9, Math.max(.05, .45 * (cx + 1.2 * g.w) / (2.8 * g.w)));
      anim = `<animateTransform attributeName="transform" type="scale" values="0;0;1;0;0" keyTimes="0;${(t - .03).toFixed(3)};${t.toFixed(3)};${(t + .07).toFixed(3)};1" dur="5s" repeatCount="indefinite"/>`;
    } else if (sheen >= 0) {
      const si = (cx + 1.1 * g.w) / (2.6 * g.w);
      sc = Math.max(0, 1 - Math.abs(sheen - si) * 12);
    }
    return `<g transform="translate(${tx} ${ty})"><g transform="scale(${sc.toFixed(3)})">${anim}<path d="${p}" fill="#fff"/><circle r="${s * .16}" fill="#fff"/></g></g>`;
  };
  // the horizon in the chrome rises and settles while the light passes: reads as liquid
  const hy = sheen === null ? 0 : sheen < 0 ? 0 : -110 * Math.sin(Math.PI * Math.min(1, sheen));
  const horizonAnim = sheen === null
    ? `<animateTransform attributeName="gradientTransform" type="translate" values="0 0;0 -110;0 0;0 0" keyTimes="0;.22;.5;1" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1;0 0 1 1" dur="5s" repeatCount="indefinite"/>`
    : '';
  const rim = theme === 'dark'
    ? `<path d="${d}" fill="none" stroke="#c8323c" stroke-width="46" stroke-linejoin="miter" stroke-miterlimit="8" opacity=".5" filter="url(#${id('soft')})"/>`
    : `<path d="${d}" fill="#c8323c" transform="translate(34 30)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" x="${x}" y="${y}" width="${width.toFixed(1)}" height="${height}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" overflow="visible">
<defs>
<linearGradient id="${id('chrome')}" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="1000" gradientTransform="translate(0 ${hy.toFixed(1)})">${stops}${horizonAnim}</linearGradient>
<linearGradient id="${id('sheen')}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${g.w * .5}" y2="1000" gradientTransform="translate(${sweepX} 0)">
<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".4" stop-color="#16161a" stop-opacity="0"/><stop offset=".44" stop-color="#16161a" stop-opacity=".6"/><stop offset=".47" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset=".56" stop-color="#ffd6da" stop-opacity=".35"/><stop offset=".64" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>${sheenAnim}</linearGradient>
<filter id="${id('bevel')}" x="-5%" y="-10%" width="110%" height="120%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="16" result="b"/>
<feSpecularLighting in="b" surfaceScale="7" specularConstant="1.05" specularExponent="26" lighting-color="#fff" result="s"><feDistantLight azimuth="235" elevation="48"/></feSpecularLighting>
<feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/>
<feTurbulence type="fractalNoise" baseFrequency="0.0015 0.06" numOctaves="2" seed="4" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${theme === 'dark' ? '.5 -.18' : '.3 -.12'}" result="n2"/>
<feComposite in="n2" in2="SourceAlpha" operator="in" result="n3"/>
<feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k2="1" k3=".95" result="lit"/>
<feComposite in="n3" in2="lit" operator="over"/>
</filter>
<filter id="${id('soft')}" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="22"/></filter>
<clipPath id="${id('clip')}"><path d="${d}"/></clipPath>
</defs>
${rim}
<path d="${d}" fill="${outline}" stroke="${outline}" stroke-width="${theme === 'dark' ? 30 : 26}" stroke-linejoin="miter" stroke-miterlimit="8"/>
<path d="${d}" fill="url(#${id('chrome')})" filter="url(#${id('bevel')})"/>
<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="url(#${id('sheen')})" clip-path="url(#${id('clip')})"/>
${tips.map(([tx, ty], i) => star(tx, ty, i)).join('')}
</svg>`;
};

/** the bare silhouette, for echoes, plates and extrusions in video frames */
export const silhouetteSvg = ({height = 100, fill = 'none', stroke = 'none', strokeWidth = 0, g = GLYPHS} = {}) => {
  const b = box(g);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${(height * b.w / b.h).toFixed(1)}" height="${height}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" overflow="visible"><path d="${g.paths.join('')}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="miter" stroke-miterlimit="8"/></svg>`;
};
