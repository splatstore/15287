import { FLAME } from './spectacle.js';

/** Dessin des dégâts : sol abîmé case par case (120 × 100) et tours blessées. */

export const GROUND_NAMES = ['', 'sol marqué', 'sol fissuré', 'sol miné', 'gouffre'];

/** Suite pseudo-aléatoire propre à une case : le dessin ne change pas d'un affichage à l'autre. */
function dice(seed) {
  let n = (seed + 1) * 9301 + 49297;
  return (a, b) => { n = (n * 1103515245 + 12345) % 2147483648; return a + (n / 2147483648) * (b - a); };
}
const f = (n) => n.toFixed(1);

/** Fissure en étoile : branches effilées depuis le point d'impact. */
function cracks(rnd, arms, reach, wide) {
  let dark = '', hot = '';
  for (let i = 0; i < arms; i++) {
    const turn = (i / arms) * Math.PI * 2 + rnd(-0.35, 0.35), far = reach * rnd(0.65, 1);
    const left = [], right = [];
    for (let k = 0; k <= 4; k++) {
      const d = (k / 4) * far, bend = k ? rnd(-6, 6) : 0, w = wide * (1 - k / 4) + 0.4;
      const x = 60 + Math.cos(turn) * d * 1.15 - Math.sin(turn) * bend, y = 58 + Math.sin(turn) * d * 0.8 + Math.cos(turn) * bend;
      left.push(`${f(x - Math.sin(turn) * w)},${f(y + Math.cos(turn) * w)}`);
      right.unshift(`${f(x + Math.sin(turn) * w)},${f(y - Math.cos(turn) * w)}`);
      if (k === 2 && i % 2) {
        const side = turn + rnd(0.6, 1), l = far * 0.35;
        dark += `M${f(x)},${f(y)}l${f(Math.cos(side) * l)},${f(Math.sin(side) * l * 0.8)}l${f(wide * 0.5)},${f(-wide * 0.5)}Z`;
      }
    }
    dark += `M${[...left, ...right].join('L')}Z`;
    hot += `M60,58L${left[1]}L${left[2]}L${right[2]}Z`;
  }
  return { dark, hot };
}

const SOOT = { fire: '#1b1512', storm: '#1d2740', meteor: '#2a1710', quake: '#4a321d', hit: '#4a3a22', ruin: '#4b4438' };

function embers(rnd, count, colors) {
  return Array.from({ length: count }, (_, i) => `<circle class="ember" style="animation-delay:${f(-rnd(0, 3))}s" cx="${f(rnd(14, 106))}" cy="${f(rnd(18, 88))}" r="${f(rnd(1.4, 3))}" fill="${colors[i % colors.length]}"/>`).join('');
}

function rubble(rnd, count) {
  return Array.from({ length: count }, (_, i) => {
    const x = rnd(10, 100), y = rnd(24, 90), s = rnd(4, 9);
    return `<path d="M${f(x)},${f(y)}l${f(s * 0.3)},${f(-s)}h${f(s * 0.8)}l${f(s * 0.6)},${f(s)}Z" fill="${['#c4baa3', '#8f8670', '#a06d43'][i % 3]}"/><path d="M${f(x + s * 1.1)},${f(y - s)}l${f(s * 0.6)},${f(s)}h${f(-s * 0.7)}Z" fill="#5b5546"/>`;
  }).join('');
}

/** Bord déchiqueté d'un gouffre. Un côté ouvert (`open`) rejoint le gouffre voisin. */
function pit(rnd, open) {
  const edge = 7, L = open.w ? -1 : edge, R = open.e ? 121 : 120 - edge, T = open.n ? -1 : edge + 1, B = open.s ? 101 : 100 - edge + 1;
  const pts = [];
  const side = (x0, y0, x1, y1, soft) => {
    for (let i = 0; i < 5; i++) {
      const k = i / 5, j = soft || !i ? 0 : rnd(-5, 5), flat = y0 === y1;
      pts.push([x0 + (x1 - x0) * k + (flat ? 0 : j), y0 + (y1 - y0) * k + (flat ? j : 0)]);
    }
  };
  side(L, T, R, T, open.n); side(R, T, R, B, open.e); side(R, B, L, B, open.s); side(L, B, L, T, open.w);
  const d = `M${pts.map((q) => q.map(f).join(',')).join('L')}Z`;
  const top = pts.slice(0, 6);
  // Paroi du fond, seule visible : trois couches de terre, puis l'ombre.
  const wall = open.n ? '' : [['#7a5634', 13], ['#583a22', 25], ['#38231a', 37]].map(([color, deep], i) =>
    `<path d="M${top.map(([x, y]) => `${f(x)},${f(y - 1)}`).join('L')}L${[...top].reverse().map(([x, y], k) => `${f(x)},${f(y + deep + (k % 2 ? 4 : -2) * (i + 1) * 0.7)}`).join('L')}Z" fill="${color}"/>`).reverse().join('');
  const rim = (list) => `M${list.map((q) => q.map(f).join(',')).join('L')}`;
  const rims = [!open.n && [top, '#c9a06a'], !open.e && [pts.slice(5, 11), '#6d4a2c'], !open.s && [pts.slice(10, 16), '#2a1a10'], !open.w && [[...pts.slice(15), pts[0]], '#6d4a2c']]
    .filter(Boolean).map(([list, color]) => `<path d="${rim(list)}" fill="none" stroke="${color}" stroke-width="3.500" stroke-linejoin="round"/>`).join('');
  const y = 74, x0 = open.w ? 0 : 24, x1 = open.e ? 120 : 96;
  const lava = `<g class="lava"><path d="M${x0},${y}Q${(x0 + 60) / 2},${y - 9} 60,${y - 2}T${x1},${y - 1}V${y + 6}Q${(x1 + 60) / 2},${y + 12} 60,${y + 7}T${x0},${y + 7}Z" fill="#b8321a"/>
    <path d="M${x0 + 5},${y + 2}Q${(x0 + 60) / 2},${y - 5} 60,${y + 1}T${x1 - 5},${y + 2}Q80,${y + 7} 60,${y + 4}T${x0 + 5},${y + 2}Z" fill="#ffb13c"/></g>`;
  return `<path d="${d}" fill="#120b0b"/>${wall}${lava}${rims}${embers(rnd, 5, ['#ffb13c', '#f2541b'])}`;
}

/** Sol d'une case. `open` : côtés où la case voisine est aussi un gouffre. */
export function groundArt(cell, level, by, open = {}) {
  if (!level) return '';
  const rnd = dice(cell * 7);
  if (level === 4) return pit(rnd, open);
  const soot = SOOT[by] ?? SOOT.hit, { dark, hot } = cracks(rnd, 3 + level * 2, 16 + level * 15, 0.8 + level * 1.7);
  const stain = [1, 0.6].map((k, i) => `<ellipse cx="${f(60 + rnd(-6, 6))}" cy="${f(59 + rnd(-4, 4))}" rx="${f((24 + level * 10) * k)}" ry="${f((15 + level * 8) * k)}" fill="${soot}" opacity="${0.22 + i * 0.14}"/>`).join('');
  const glow = level === 3 || by === 'fire' || by === 'meteor' ? '#ff7a1f' : by === 'storm' ? '#8fc7ff' : null;
  return `${stain}<path d="${dark}" fill="#1c120c"/>${glow ? `<path class="${level === 3 ? 'lava' : 'ember'}" d="${hot}" fill="${glow}"/>` : ''}
    ${by === 'ruin' || level > 1 ? rubble(rnd, by === 'ruin' ? 7 : level * 2) : ''}${glow ? embers(rnd, 3 + level, [glow, '#ffd27a']) : ''}`;
}

/** État d'une tour selon ses PV : 0 intacte, 1 entamée, 2 en ruine. */
export const harmStage = (share) => (share > 0.66 ? 0 : share > 0.34 ? 1 : 2);

/** Plaies posées sur le dessin de la tour, dont le pied est en (0,0). */
export function harmArt(stage) {
  if (!stage) return '';
  const smoke = (n, big) => Array.from({ length: n }, (_, i) => `<circle class="smoke" style="animation-delay:${-i * (2.6 / n)}s" cx="${i % 2 ? 7 : -5}" cy="-62" r="${big}" fill="#2b2f2e"/>`).join('');
  const holes = '<path d="M-9,-40L-4,-46L2,-41L-1,-34L-7,-33Z" fill="#231d18"/><path d="M-9,-40L-13,-49M2,-41L8,-48L6,-55M-1,-34L4,-24L1,-15M-7,-33L-12,-25" stroke="#231d18" stroke-width="2.200" fill="none" stroke-linejoin="round"/>';
  const stones = '<path d="M-31,3l3,-8h7l4,8ZM19,5l2,-6h6l4,6Z" fill="#c4baa3"/><path d="M-22,-5l5,8h-6ZM27,-1l4,6h-5Z" fill="#5b5546"/>';
  if (stage === 1) return `${holes}${stones}${smoke(2, 5)}`;
  return `${holes}<path d="M4,-22L10,-27L14,-20L9,-14Z" fill="#231d18"/>${stones}<path d="M-12,7l3,-7h6l4,7Z" fill="#8f8670"/>
    ${smoke(4, 8)}<g class="blaze"><g transform="translate(-7,-34) scale(.62)">${FLAME}</g><g transform="translate(9,-17) scale(.5)">${FLAME}</g><g transform="translate(2,-56) scale(.55)">${FLAME}</g></g>`;
}
