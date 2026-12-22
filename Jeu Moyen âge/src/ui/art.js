/**
 * Illustrations SVG. La lumière vient de la gauche. Les tours sont dessinées
 * au-dessus de l'origine (0,0 = point au sol) et prennent les couleurs du
 * joueur par les variables CSS --c (couleur), --cd (ombre), --cl (lumière).
 */
const S = { light: '#e6dfcd', mid: '#c4baa3', dark: '#8f8670', deep: '#5b5546', wood: '#a06d43', woodD: '#6d4629', woodL: '#c48f5f', hole: '#2a2a28' };

const r = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const c = (x, y, rad, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" ${more}/>`;
const line = (x1, y1, x2, y2, stroke, w = 2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`;

/** Corps de pierre, centré en x, de y=base à y=base-h. */
function shaft(x, w, h, base = 0, tint = S) {
  const a = w / 2, b = a - Math.min(3, w * 0.07), top = base - h;
  return p(`M${x - a},${base}L${x - b},${top}H${x + b}L${x + a},${base}Q${x},${base + 5} ${x - a},${base}Z`, tint.mid)
    + p(`M${x - a},${base}L${x - b},${top}H${x - b * 0.35}L${x - a * 0.4},${base + 2}Q${x - a * 0.7},${base + 2} ${x - a},${base}Z`, tint.light)
    + p(`M${x + a * 0.35},${base + 2.4}L${x + b * 0.35},${top}H${x + b}L${x + a},${base}Q${x + a * 0.7},${base + 2} ${x + a * 0.35},${base + 2.4}Z`, tint.dark);
}
/** Couronne crénelée posée à la hauteur y. */
function crown(x, y, w, n, h = 7) {
  const step = w / (n * 2 - 1);
  let out = r(x - w / 2, y - 5, w, 7, S.mid) + r(x - w / 2, y + 1, w, 2.5, S.dark) + r(x + w * 0.2, y - 5, w * 0.3, 7, S.dark);
  for (let i = 0; i < n; i++) out += r(x - w / 2 + i * step * 2, y - 5 - h, step, h + 0.5, i < n / 2 ? S.light : i === n - 1 ? S.dark : S.mid);
  return out;
}
const cone = (x, y, w, h) =>
  p(`M${x - w / 2},${y}L${x},${y - h}L${x + w / 2},${y}Q${x},${y + 6} ${x - w / 2},${y}Z`, 'var(--c)')
  + p(`M${x},${y - h}L${x + w / 2},${y}Q${x + w * 0.3},${y + 3} ${x + w * 0.12},${y + 2.8}Z`, 'var(--cd)')
  + p(`M${x},${y - h}L${x - w / 2},${y}L${x - w * 0.3},${y + 2}Z`, 'var(--cl)');
const flag = (x, y, s = 1) =>
  `<g transform="translate(${x},${y}) scale(${s})">${line(0, 0, 0, -24, S.deep, 2)}<g class="flag">${p('M1,-24Q9,-28 14,-23T25,-22L20,-16.500L25,-10Q18,-8 13,-11T1,-10Z', 'var(--c)')}${p('M1,-13Q8,-17 13,-14T23,-13L25,-10Q18,-8 13,-11T1,-10Z', 'var(--cd)')}</g></g>`;
const slit = (x, y, h = 9) => r(x - 1.5, y, 3, h, S.hole, 'rx="1.5"');
const door = (x, w = 11, h = 15) => p(`M${x - w / 2},2V${2 - h + w / 2}A${w / 2},${w / 2} 0 0 1 ${x + w / 2},${2 - h + w / 2}V2Z`, S.hole);
const cloth = (x, y, w, h) => p(`M${x - w / 2},${y}H${x + w / 2}V${y + h}L${x},${y + h - 5}L${x - w / 2},${y + h}Z`, 'var(--c)') + p(`M${x},${y}H${x + w / 2}V${y + h}L${x},${y + h - 5}Z`, 'var(--cd)');
const wheel = (x, y, rad) => c(x, y, rad, S.woodD) + c(x, y, rad - 2.5, S.wood) + c(x, y, 2, S.woodD);
const crystal = (x, y, s) => `<g class="float"><g transform="translate(${x},${y}) scale(${s})">${p('M0,-16L8,-3L0,14L-8,-3Z', '#5fd6d0')}${p('M0,-16L8,-3L0,14Z', '#2a9aa3')}${p('M0,-16L-8,-3L-2,-3Z', '#d3fffa')}</g></g>`;

const TOWER_ART = {
  watch: () => flag(0, -56, 0.9) + shaft(0, 34, 50) + crown(0, -50, 40, 4) + slit(-6, -36) + slit(7, -28) + door(0) + cloth(0, -44, 9, 12),

  bastion: () => shaft(0, 44, 58) + crown(0, -58, 50, 5, 8) + cloth(0, -50, 13, 18) + shaft(23, 15, 40, 1) + cone(23, -38, 21, 18) + flag(-6, -64, 0.95) + slit(-13, -34) + slit(11, -26) + door(-2, 13, 18),

  castle: () => TOWER_ART.fortress(),

  archers: () => shaft(0, 30, 56) + r(-21, -76, 42, 22, S.wood) + r(6, -76, 15, 22, S.woodD) + r(-21, -76, 5, 22, S.woodL)
    + [-12, -1, 11].map((x) => slit(x, -71, 11)).join('') + r(-23, -56, 46, 4, S.woodD)
    + line(-14, -44, -20, -54, S.woodD, 3) + line(14, -44, 20, -54, S.woodD, 3)
    + cone(0, -75, 52, 30) + slit(-3, -34) + door(0, 10, 14),

  falcons: () => shaft(-20, 18, 40) + cone(-20, -39, 25, 22) + shaft(4, 30, 72) + r(-17, -92, 42, 22, S.wood) + r(10, -92, 15, 22, S.woodD) + r(-17, -92, 5, 22, S.woodL)
    + [-8, 3, 15].map((x) => slit(x, -87, 12)).join('') + r(-20, -72, 48, 4, S.woodD)
    + cone(4, -91, 54, 32) + flag(4, -120, 0.62) + slit(0, -52) + slit(9, -34) + door(4, 10, 14) + cloth(4, -67, 10, 14)
    + `<g class="birds">${p('M-34,-98q5,-6 9,0q4,-6 9,0q-5,-2 -9,3q-4,-5 -9,-3Z', '#f4efe2')}${p('M32,-112q4,-5 7,0q3,-5 7,0q-4,-2 -7,2.500q-3,-4 -7,-2.500Z', '#f4efe2')}</g>`,

  keep: () => shaft(0, 52, 46) + crown(0, -46, 56, 5, 7) + shaft(-24, 17, 58) + crown(-24, -58, 21, 3, 6) + shaft(24, 17, 58) + crown(24, -58, 21, 3, 6)
    + flag(0, -50, 0.95) + door(0, 15, 21) + slit(-10, -36) + slit(10, -36) + slit(-24, -42) + slit(24, -42),

  fortress: () => shaft(0, 40, 72, -6) + crown(0, -78, 46, 4, 8) + cloth(0, -68, 15, 22) + flag(0, -82, 1)
    + r(-44, -34, 88, 36, S.mid) + r(16, -34, 28, 36, S.dark) + crown(0, -34, 88, 8, 6)
    + shaft(-40, 25, 54, 3) + cone(-40, -50, 33, 27) + shaft(40, 25, 54, 3) + cone(40, -50, 33, 27)
    + door(0, 19, 25) + [-5, 0, 5].map((x) => line(x, -18, x, 1, S.dark, 1.4)).join('') + line(-9, -7, 9, -7, S.dark, 1.4)
    + slit(-40, -34, 11) + slit(40, -34, 11) + slit(-20, -20) + slit(20, -20),

  siege: () => p('M-24,-4L-18,-66H18L24,-4Z', S.wood) + p('M8,-4L6,-66H18L24,-4Z', S.woodD) + p('M-24,-4L-18,-66H-13L-18,-4Z', S.woodL)
    + [-20, -38, -54].map((y) => line(-21, y, 21, y, S.woodD, 2)).join('') + p('M-19,-60H19L20,-48H-20Z', 'var(--c)') + p('M6,-60H19L20,-48H7Z', 'var(--cd)')
    + r(-22, -72, 44, 7, S.woodL) + r(6, -72, 16, 7, S.wood) + [-22, -9, 4, 16].map((x) => r(x, -79, 7, 8, S.wood)).join('')
    + line(-30, -30, 30, -30, S.deep, 6) + p('M30,-36L41,-30L30,-24Z', S.deep) + flag(-14, -76, 0.7) + slit(0, -44, 8)
    + r(-28, -8, 56, 6, S.woodD) + wheel(-18, 0, 8) + wheel(18, 0, 8),

  trebuchet: () => shaft(0, 64, 24, 3) + crown(0, -21, 68, 6, 6) + cloth(0, -17, 14, 15)
    + line(-20, -24, 0, -72, S.woodD, 5) + line(20, -24, 0, -72, S.woodD, 5) + line(-13, -42, 13, -42, S.woodD, 3)
    + `<g class="arm">${line(-34, -104, 14, -56, S.woodL, 5.5)}${line(-34, -104, -38, -88, S.deep, 1.6)}${c(-38, -84, 5, S.dark)}${p('M4,-54L25,-54L21,-34H8Z', 'var(--c)')}${p('M15,-54L25,-54L21,-34H15Z', 'var(--cd)')}</g>`
    + c(0, -72, 4.5, S.deep) + flag(27, -24, 0.8),

  sanctum: () => r(-23, -32, 46, 33, S.mid) + r(8, -32, 15, 33, S.dark) + r(-23, -32, 9, 33, S.light)
    + p('M-28,-30L-15,-50H15L28,-30Z', 'var(--c)') + p('M6,-30L8,-50H15L28,-30Z', 'var(--cd)') + p('M-28,-30L-15,-50H-9L-19,-30Z', 'var(--cl)')
    + shaft(0, 17, 26, -40) + cone(0, -64, 24, 24)
    + p('M-5,-46V-54A5,5 0 0 1 5,-54V-46Z', '#8ff0e6') + p('M-6,-10V-20A6,6 0 0 1 6,-20V-10Z', '#8ff0e6') + slit(-16, -20) + slit(16, -20) + crystal(0, -96, 0.5),

  circle: () => [[-38, 24, -8], [38, 24, -8]].map(([x, h, b]) => shaft(x, 11, h, b)).join('')
    + shaft(0, 34, 42, -4) + crown(0, -46, 40, 4, 6) + p('M-7,-14V-28A7,7 0 0 1 7,-28V-14Z', '#8ff0e6') + cloth(0, -44, 9, 9)
    + `<ellipse cx="0" cy="-74" rx="31" ry="8" fill="none" stroke="var(--cl)" stroke-width="3" class="halo"/>` + crystal(0, -76, 1.15)
    + [[-27, 27, 3], [27, 27, 3]].map(([x, h, b]) => shaft(x, 13, h, b) + r(x - 3, b - h + 7, 6, 3, 'var(--c)')).join(''),
};

/** Marché : un étal rayé aux couleurs du joueur, ses caisses et sa balance d'or. */
TOWER_ART.market = () => r(-34, -14, 68, 16, S.wood) + r(8, -14, 26, 16, S.woodD) + r(-34, -14, 68, 4, S.woodL)
  + line(-32, -14, -32, -44, S.woodD, 4) + line(32, -14, 32, -44, S.woodD, 4) + r(-30, -40, 60, 26, '#3a2b20')
  + [-20, -8, 4].map((x, i) => c(x, -18, 5.5, ['#d9562b', '#e9b23a', '#8fae4a'][i])).join('') + c(16, -18, 5.5, '#ffd257', 'stroke="#a86f0c" stroke-width="1.500"') + c(24, -18, 5.5, '#ffd257', 'stroke="#a86f0c" stroke-width="1.500"') + c(20, -26, 5.5, '#ffe08a', 'stroke="#a86f0c" stroke-width="1.500"')
  + Array.from({ length: 6 }, (_, i) => p(`M${-42 + i * 14},-40L${-33 + i * 11},-62H${-22 + i * 11}L${-28 + i * 14},-40Q${-35 + i * 14},-31 ${-42 + i * 14},-40Z`, i % 2 ? '#f4efe2' : i > 3 ? 'var(--cd)' : 'var(--c)')).join('')
  + r(-34, -65, 68, 5, S.woodD) + flag(0, -64, 0.8)
  + r(-46, -10, 15, 13, S.woodL) + r(-46, -5, 15, 3, S.woodD) + p('M34,3Q30,-12 41,-13Q52,-12 48,3Z', '#c9a66b') + p('M41,-13Q52,-12 48,3H41Z', '#9c7a45') + line(36, -13, 46, -13, S.woodD, 2.5);

const COIN = `${c(0, 0, 9, '#ffc93c', 'stroke="#8a5a08" stroke-width="1.800"')}${c(0, 0, 5.6, '#ffe08a')}${p('M0,-4L3,0L0,4L-3,0Z', '#b97f0e')}`;
export const coinArt = COIN;
export const coinSvg = (size = 18) => `<svg class="coin" viewBox="-10 -10 20 20" width="${size}" height="${size}" aria-hidden="true">${COIN}</svg>`;

export const towerArt = (type) => `<ellipse cx="5" cy="2" rx="38" ry="9" fill="#0b1f1b" opacity=".32"/>${TOWER_ART[type]()}`;

/** Remparts : une palissade de pierre devant la tour, un pan par point. */
export function rampartArt(n) {
  if (!n) return '';
  const w = 31, x0 = -(n * w) / 2 + 3, ink = 'stroke="#23322c" stroke-width="1.600" stroke-linejoin="round"';
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w;
    out += p(`M${x},7V-20h9v7h12v-7h9V7Z`, S.light, ink) + p(`M${x + 21},-13v-7h9V7h-9Z`, S.dark) + r(x + 1, 2, w - 3, 4, S.mid)
      + line(x + 3, -6, x + 27, -6, S.dark, 1.2) + line(x + 10, -6, x + 10, 1, S.dark, 1.2) + line(x + 19, -12, x + 19, -6, S.dark, 1.2);
  }
  return out;
}

/** Muraille entre deux tours alliées accolées. (0,0) = milieu des deux points au sol. */
export function wallArt(horizontal) {
  if (horizontal) {
    let out = r(-42, -15, 84, 17, S.mid) + r(-42, -1, 84, 4, S.dark) + r(-42, -9, 84, 3, 'var(--c)');
    for (let x = -41; x < 40; x += 14) out += r(x, -21, 8, 7, S.light);
    return out;
  }
  let out = r(-6, -52, 12, 74, S.mid) + r(2, -52, 4, 74, S.dark) + r(-2, -52, 3, 74, 'var(--c)');
  for (let y = -50; y < 18; y += 14) out += r(-8, y, 5, 8, S.light) + r(4, y, 5, 8, S.dark);
  return out;
}

const EMBLEMS = {
  gules: 'M-1.700,-7H1.700V-2.500H6V0.900H1.700V7H-1.700V0.900H-6V-2.500H-1.700Z',
  azure: 'M0,-5L7,2V6.500L0,-0.500L-7,6.500V2Z',
  or: 'M3,-6.500A6.500,6.500 0 1 0 3,6A7.500,7.500 0 0 1 3,-6.500Z',
  purple: 'M0,-7.500L5.500,0L0,7.500L-5.500,0Z',
};
/** Écu du joueur : la couleur est toujours doublée d'un emblème. */
export const shieldArt = (color, s = 1) =>
  `<g class="p-${color}" transform="scale(${s})">${p('M-11,-12H11V1C11,8 5,12 0,15C-5,12 -11,8 -11,1Z', 'var(--c)', 'stroke="#0b1f1b" stroke-width="1.500"')}${p('M0,-12H11V1C11,8 5,12 0,15Z', 'var(--cd)')}${p(EMBLEMS[color], 'var(--on)')}</g>`;
export const shieldSvg = (color, size = 26) => `<svg viewBox="-13 -14 26 31" width="${size}" height="${size * 1.19}" aria-hidden="true">${shieldArt(color)}</svg>`;
export const towerSvg = (type, color, size = 64) => `<svg class="p-${color}" viewBox="-60 -132 120 148" width="${size}" height="${size * 1.23}" aria-hidden="true">${towerArt(type)}</svg>`;

/* ---------- Terrains : tuile de 120 × 100, origine au coin haut gauche ---------- */

const pine = (x, y, s, a = '#2f6a4f', b = '#1e4a39') =>
  `<g transform="translate(${x},${y}) scale(${s})">${r(-2, -5, 4, 7, '#5c4029')}${p('M0,-38L10,-20H-10Z', a)}${p('M0,-28L13,-10H-13Z', a)}${p('M0,-18L16,-3H-16Z', a)}${p('M0,-38L10,-20H4L13,-10H6L16,-3H0Z', b)}</g>`;
const oak = (x, y, s, a, b) => `<g transform="translate(${x},${y}) scale(${s})">${r(-2.500, -10, 5, 12, '#5c4029')}${c(0, -20, 13, a)}${p('M4,-32A13,13 0 0 1 4,-7.600A17,17 0 0 0 4,-32Z', b)}</g>`;
const tuft = (x, y, f) => p(`M${x},${y}l2,-7l2,7l3,-5l0,5Z`, f);
const rock = (x, y, w, h) => p(`M${x},${y}L${x + w * 0.15},${y - h}H${x + w * 0.7}L${x + w},${y}Z`, '#b9b5a8') + p(`M${x + w * 0.55},${y}L${x + w * 0.7},${y - h}L${x + w},${y}Z`, '#7c796f');
const reed = (x, y) => line(x, y, x + 1, y - 17, '#77803f', 1.8) + r(x - 1, y - 21, 4, 9, '#6b4328', 'rx="2"');

const TILE = {
  plain:  { ground: ['#a3ad62', '#99a45b'], art: () => tuft(16, 26, '#7d8a45') + tuft(94, 20, '#7d8a45') + tuft(100, 84, '#7d8a45') + tuft(14, 80, '#7d8a45') },
  hill:   { ground: ['#c0a35a', '#b89a52'], art: () => p('M4,92Q12,40 60,34T116,92Z', '#d6bb72') + p('M62,34Q104,38 116,92H84Q92,54 62,34Z', '#a8873f') + p('M22,70q14,-20 34,-23', 'none', 'stroke="#efdc9f" stroke-width="3" stroke-linecap="round"') + tuft(98, 24, '#8d7838') },
  forest: { ground: ['#6c8a52', '#64824c'], art: () => oak(18, 40, 1, '#d4702c', '#a04a1a') + pine(38, 34, 0.85) + pine(100, 40, 1.08) + pine(80, 28, 0.7) + pine(12, 88, 0.95) + oak(108, 90, 0.85, '#c95f27', '#97431a') },
  marsh:  { ground: ['#6f7a55', '#69744f'], art: () => p('M8,30Q22,14 50,22T98,20Q118,32 104,46T112,80Q90,96 58,90T10,80Q18,58 8,30Z', '#3f5f5a') + p('M20,34Q40,26 60,31T96,32', 'none', 'stroke="#7fa39a" stroke-width="2.500" stroke-linecap="round"') + p('M22,78q14,5 26,2M78,82q12,2 20,-4', 'none', 'stroke="#7fa39a" stroke-width="2.500" stroke-linecap="round"') + reed(16, 50) + reed(22, 56) + reed(102, 66) + reed(108, 58) },
  spring: { ground: ['#93b073', '#8ba86b'], art: () => p('M12,50Q14,18 58,16T108,48Q110,84 60,86T12,50Z', '#dcd5c0') + p('M20,50Q22,24 58,23T100,48Q102,78 60,79T20,50Z', '#3fb9b4') + p('M28,46Q32,30 58,29T90,42Q66,34 28,46Z', '#a9f3e8') + `<g class="glint">${c(26, 60, 2.500, '#e8fffb')}${c(94, 56, 2, '#e8fffb')}${c(84, 34, 2, '#e8fffb')}</g>` },
  quarry: { ground: ['#a9a48f', '#a29d88'], art: () => rock(6, 38, 32, 18) + rock(80, 34, 34, 20) + rock(4, 90, 26, 15) + rock(90, 90, 26, 18) + rock(34, 26, 20, 10) + line(62, 20, 74, 32, S.wood, 3) + p('M66,15q8,2 10,10q-6,-6 -10,-10Z', S.deep) },
};

export const tileArt = (terrain, odd) => r(0, 0, 120, 100, TILE[terrain].ground[odd ? 1 : 0]) + TILE[terrain].art();
export const terrainSvg = (terrain, size = 72) => `<svg viewBox="0 0 120 100" width="${size}" height="${(size * 100) / 120}" aria-hidden="true">${tileArt(terrain, 0)}</svg>`;

/** Manteau de neige, plus épais à chaque phase. */
export const snowArt = (depth) => [
  p('M0,0H120V12Q104,24 86,13T48,15T16,14T0,26Z M0,100V84Q16,74 34,85T76,86T120,80V100Z', '#f3f8f6'),
  p('M0,0H120V26Q100,40 80,24T40,28T0,40Z M0,100V70Q20,62 40,76T84,78T120,66V100Z M20,50q12,-9 26,0q-12,7 -26,0Z M78,54q10,-7 24,0q-12,7 -24,0Z', '#f3f8f6'),
  r(0, 0, 120, 100, '#f3f8f6', 'opacity=".9"') + p('M8,40q24,-12 50,0T112,36M10,74q20,-9 44,0T108,72', 'none', 'stroke="#c3d8d6" stroke-width="3" stroke-linecap="round"'),
][depth - 1] ?? '';

/** Décor : ciel de fin d'automne, crêtes, sapins. */
export function backdrop() {
  const ridge = (d, f) => p(d, f);
  const woods = (y, n, s, a, b, off) => Array.from({ length: n }, (_, i) => pine(off + (i * 1640) / n, y + ((i * 37) % 23), s * (0.8 + ((i * 53) % 40) / 100), a, b)).join('');
  return `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4a45"/><stop offset=".45" stop-color="#5f8f7d"/><stop offset=".72" stop-color="#edc592"/></linearGradient></defs>
    <rect width="1600" height="1000" fill="url(#dusk)"/>${c(1240, 520, 62, '#fbe3b4')}
    ${ridge('M0,640Q120,560 210,600T420,470T620,590T860,500T1080,600T1300,520T1600,620V1000H0Z', '#86a893')}
    ${ridge('M420,470Q470,500 500,540Q450,520 430,560Q400,520 372,535ZM860,500Q900,520 930,556Q880,540 862,570Q840,540 815,545Z', '#dfe7da')}
    ${ridge('M0,730Q180,640 340,700T700,660T1040,710T1340,650T1600,720V1000H0Z', '#4f7c6b')}
    ${p('M300,692h70v-46h-8v-8h-8v8h-6v-8h-8v8h-6v-34l-14,-26l-14,26v80Z', '#3f6b5c')}
    ${woods(800, 34, 1.5, '#2f5f50', '#285345', 0)}
    ${ridge('M0,800Q300,760 700,800T1600,790V1000H0Z', '#24493f')}
    ${woods(890, 24, 2.7, '#1c4038', '#16352f', 20)}
    ${ridge('M0,880Q400,850 900,890T1600,870V1000H0Z', '#16352f')}</svg>`;
}
