import { colOf, rowOf } from '../core/board.js';
import { reducedMotion, svgNode, wait } from './dom.js';
import { play } from './sound.js';

/**
 * Grandes scènes : dragon, orage, séisme, météore. Chacune reçoit la vue du
 * plateau et `impact(cell)`, à appeler quand une case est touchée.
 */
const W = 120, H = 100;
const middle = (cell) => ({ x: colOf(cell) * W + W / 2, y: rowOf(cell) * H + H / 2 });
const rand = (a, b) => a + Math.random() * (b - a);

export const FLAME = '<path d="M0,0C-16,-6 -14,-24 -5,-34C-5,-26 0,-26 1,-46C12,-34 18,-10 0,0Z" fill="#f2541b"/><path d="M0,-1C-9,-6 -8,-16 -2,-22C-1,-16 2,-17 3,-28C9,-18 10,-6 0,-1Z" fill="#ffc93c"/><path d="M0,-2C-4,-5 -3,-10 0,-14C4,-9 4,-5 0,-2Z" fill="#fff6d0"/>';

/** Dragon vu du dessus, tête vers la droite. */
const wing = (side) => `<g transform="scale(1,${side})"><g class="wing"><path d="M26,-8C22,-60 -2,-116 -44,-150C-40,-124 -48,-112 -66,-104C-54,-90 -58,-76 -78,-66C-62,-54 -58,-38 -66,-24C-44,-26 -34,-16 -30,-6Z" fill="#8d1f1a"/><path d="M26,-8C22,-60 -2,-116 -44,-150C-24,-108 -14,-60 -6,-8Z" fill="#c23a2a"/><path d="M8,-8C-8,-50 -34,-86 -66,-104M2,-8C-18,-36 -46,-54 -78,-66M-6,-8C-24,-20 -44,-24 -66,-24" fill="none" stroke="#5d1010" stroke-width="3"/></g></g>`;
const DRAGON = `${wing(1)}${wing(-1)}
  <path d="M-30,-10C-80,-16 -110,14 -160,-4L-182,-18L-176,0L-186,14L-158,6C-110,28 -78,8 -30,12Z" fill="#a62a20"/>
  <path d="M-40,0C-34,-22 16,-24 52,-12C74,-10 84,-14 96,-15C116,-16 134,-6 138,0C134,6 116,16 96,15C84,14 74,10 52,12C16,24 -34,22 -40,0Z" fill="#cf4430"/>
  <path d="M-34,0C-20,-7 40,-7 92,0C40,7 -20,7 -34,0Z" fill="#7d1813"/>
  ${[-20, 0, 20, 40, 58].map((x) => `<path d="M${x},-5L${x + 13},0L${x},5L${x + 3},0Z" fill="#ffcf5c"/>`).join('')}
  <path d="M98,-13L74,-30L90,-9ZM98,13L74,30L90,9Z" fill="#f4e3bd"/><circle cx="116" cy="-7" r="3.500" fill="#ffe867"/><circle cx="116" cy="7" r="3.500" fill="#ffe867"/>`;

/** Assombrit le monde pendant la scène ; renvoie de quoi rallumer. */
function dim(view, strength = 0.55, color = '#080d1c') {
  const veil = cover(view, color);
  veil.fade([0, strength], 350);
  return () => veil.fade([strength, 0], 500).finally(veil.clear);
}

/** Couvre tout l'écran : une nappe fixe derrière le plateau, une autre sur le plateau lui-même. */
function cover(view, color) {
  const back = document.createElement('div');
  back.className = 'veil';
  back.style.background = color;
  view.host.before(back);
  const front = svgNode(`<path d="M-26,-12H626V552Q300,566 -26,552Z" fill="${color}"/>`);
  view.layer.fx.append(front);
  const both = [back, front];
  return {
    fade: (steps, duration) => Promise.all(both.map((n) => n.animate(steps.map((opacity) => ({ opacity })), { duration, fill: 'forwards' }).finished)),
    clear: () => both.forEach((n) => n.remove()),
  };
}

export function shake(view, force, duration) {
  const count = Math.round(duration / 45);
  const frames = Array.from({ length: count }, (_, i) => {
    const k = force * (1 - i / count);
    return { transform: `translate(${rand(-k, k)}px,${rand(-k, k)}px) rotate(${rand(-k, k) * 0.03}deg)` };
  });
  view.svg.animate([...frames, { transform: 'none' }], { duration });
}

function burn(view, cell, time = 1500) {
  const m = middle(cell);
  for (let i = 0; i < 7; i++) {
    const node = svgNode(FLAME), x = m.x + rand(-48, 48), y = m.y + rand(-14, 44), s = rand(0.8, 1.7);
    view.layer.fx.append(node);
    node.animate([
      { transform: `translate(${x}px,${y}px) scale(0,0)` },
      { transform: `translate(${x}px,${y}px) scale(${s},${s * 1.2})`, offset: 0.12 },
      { transform: `translate(${x + 4}px,${y}px) scale(${s * 0.8},${s * 0.9})`, offset: 0.35 },
      { transform: `translate(${x - 4}px,${y}px) scale(${s},${s * 1.15})`, offset: 0.6 },
      { transform: `translate(${x}px,${y - 16}px) scale(${s * 0.3},${s * 0.5})`, opacity: 0.2 },
    ], { duration: time * rand(0.7, 1), delay: rand(0, 120), fill: 'backwards' }).finished.finally(() => node.remove());
  }
}

export function ring(view, x, y, color, size, time = 650) {
  const node = svgNode(`<ellipse rx="60" ry="42" fill="none" stroke="${color}" stroke-width="12"/>`);
  view.layer.fx.append(node);
  node.animate([{ transform: `translate(${x}px,${y}px) scale(.1)`, opacity: 1 }, { transform: `translate(${x}px,${y}px) scale(${size})`, opacity: 0 }], { duration: time, easing: 'ease-out' }).finished.finally(() => node.remove());
}

function flash(view, color = '#fff', strength = 0.8) {
  const veil = cover(view, color);
  veil.fade([strength, 0], 260).finally(veil.clear);
}

const SCENES = {
  async dragon(view, e, impact) {
    const light = dim(view, 0.5), row = e.line === 'row', at = (row ? H : W) * (e.index + 0.5);
    play('roar');
    await wait(350);
    const time = 2300, from = -420, to = (row ? 600 : 500) + 420, turn = row ? 0 : 90;
    const spot = (d, off = 0) => (row ? `translate(${d + off}px,${at + off}px)` : `translate(${at + off}px,${d + off}px)`);
    const fly = (markup, cls, off, scale) => {
      const node = svgNode(markup, cls);
      view.layer.fx.append(node);
      return node.animate([{ transform: `${spot(from, off)} rotate(${turn}deg) scale(${scale})` }, { transform: `${spot(to, off)} rotate(${turn}deg) scale(${scale})` }], { duration: time }).finished.finally(() => node.remove());
    };
    fly('<path d="M-160,0C-60,-20 -60,-130 -40,-140C10,-90 20,-20 130,0C20,20 10,90 -40,140C-60,130 -60,20 -160,0Z" fill="#050a08" opacity=".45"/>', '', 46, 0.95);
    const flight = fly(DRAGON, 'dragon-fly', 0, 1.15);
    e.cells.forEach((c) => {
      const d = row ? middle(c).x : middle(c).y;
      setTimeout(() => {
        if (!view.alive) return;
        play('fire');
        burn(view, c);
        shake(view, 5, 260);
        impact(c);
      }, Math.max(0, ((d - 170 - from) / (to - from)) * time));
    });
    await flight;
    await light();
  },

  async storm(view, e, impact) {
    const light = dim(view, 0.62);
    await wait(500);
    for (const c of e.cells) {
      if (!view.alive) return;
      const m = middle(c);
      let x = m.x + rand(-70, 70), d = `M${x},-260`;
      for (let y = -210; y < m.y - 20; y += 46) { x += (m.x - x) * 0.3 + rand(-32, 32); d += `L${x},${y}`; }
      d += `L${m.x},${m.y}`;
      const bolt = svgNode(`<path d="${d}" fill="none" stroke="#7fb8ff" stroke-width="16" stroke-linejoin="round" opacity=".5"/><path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>`);
      view.layer.fx.append(bolt);
      play('thunder');
      flash(view, '#dceaff', 0.75);
      bolt.animate([{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }, { opacity: 0 }], { duration: 420 }).finished.finally(() => bolt.remove());
      ring(view, m.x, m.y, '#bcd9ff', 1.5);
      view.burst(c, 10, ['#fff', '#9cc7ff', '#4f7fd0'], { spread: 66 });
      shake(view, 9, 300);
      impact(c);
      await wait(400);
    }
    await light();
  },

  async quake(view, e, impact) {
    const row = rowOf(e.cells[0]) === rowOf(e.cells[1]), a = middle(e.cells[0]), b = middle(e.cells.at(-1));
    play('quake');
    shake(view, 16, 2100);
    const n = 16, top = [], low = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = row ? k * 600 : a.x + rand(-13, 13), y = row ? a.y + 12 + rand(-13, 13) : k * 500, wide = Math.sin(Math.PI * k) * 13 + 3;
      top.push(row ? [x, y - wide] : [x - wide, y]);
      low.unshift(row ? [x, y + wide] : [x + wide, y]);
    }
    const shape = [...top, ...low].map((q) => q.join(',')).join('L');
    const mid = `translate(${(a.x + b.x) / 2}px,${(a.y + b.y) / 2}px)`, back = `translate(${-(a.x + b.x) / 2}px,${-(a.y + b.y) / 2}px)`;
    const crack = svgNode(`<path d="M${shape}Z" fill="#1c0f08" stroke="#f0742a" stroke-width="4"/>`);
    view.layer.marks.append(crack);
    const thin = row ? 'scale(1,.02)' : 'scale(.02,1)', open = row ? 'scale(1,1.7)' : 'scale(1.7,1)';
    crack.animate([{ transform: `${mid} ${thin} ${back}` }, { transform: `${mid} ${open} ${back}`, offset: 0.35 }, { transform: `${mid} ${open} ${back}`, offset: 0.75 }, { transform: `${mid} ${thin} ${back}` }], { duration: 2300, easing: 'ease-in-out' }).finished.finally(() => crack.remove());
    await wait(500);
    for (const c of e.cells) {
      if (!view.alive) return;
      view.burst(c, 16, ['#8a603a', '#5b4026', '#c4a06a', '#f0742a'], { spread: 80, size: 11, lift: 95, time: 1000 });
      impact(c);
      await wait(170);
    }
    await wait(900);
  },

  async meteor(view, e, impact) {
    // Le centre est la case voisine de toutes les autres.
    const near = (p, q) => Math.abs(rowOf(p) - rowOf(q)) + Math.abs(colOf(p) - colOf(q)) <= 1;
    const heart = e.cells.find((c) => e.cells.every((d) => near(c, d))), m = middle(heart);
    const light = dim(view, 0.5, '#1c0a08');
    await wait(350);
    play('fall');
    const rock = svgNode(`<g transform="rotate(-52)"><path d="M0,-34C90,-30 190,-14 330,0C190,14 90,30 0,34Z" fill="#f2541b" opacity=".85"/><path d="M0,-22C70,-18 130,-8 220,0C130,8 70,18 0,22Z" fill="#ffc93c"/></g><circle r="36" fill="#ff8a2a"/><path d="M-26,-14L-4,-30L22,-20L30,6L12,28L-16,24L-30,6Z" fill="#4d3328"/><path d="M-26,-14L-4,-30L4,-8L-10,8L-30,6Z" fill="#8b6048"/>`);
    view.layer.fx.append(rock);
    await rock.animate([{ transform: `translate(${m.x + 520}px,${m.y - 665}px) scale(.5)` }, { transform: `translate(${m.x}px,${m.y}px) scale(1.5)` }], { duration: 950, easing: 'cubic-bezier(.5,0,1,.7)' }).finished;
    rock.remove();
    if (!view.alive) return;
    play('boom');
    flash(view, '#ffe9b8', 1);
    shake(view, 22, 1000);
    [2.4, 4, 5.6].forEach((size, i) => setTimeout(() => ring(view, m.x, m.y, ['#fff3c4', '#ffb13c', '#f2541b'][i], size, 850), i * 110));
    view.burst(heart, 44, ['#ffc93c', '#f2541b', '#4d3328', '#8b6048'], { spread: 230, size: 15, lift: 130, time: 1200 });
    burn(view, heart, 1900);
    impact(heart);
    await wait(170);
    for (const c of e.cells) if (c !== heart) { burn(view, c, 1500); impact(c); }
    await wait(1200);
    await light();
  },
};

/** Joue la scène ; en mouvement réduit, seuls les effets sur les tours sont montrés. */
export async function perform(name, view, event, impact) {
  if (reducedMotion()) { event.cells.forEach(impact); await wait(700); return; }
  document.body.classList.add('scene');
  try { await SCENES[name](view, event, impact); } finally { document.body.classList.remove('scene'); }
}

/** Pictogrammes des cases menacées, dessinés autour de (0,0). */
export const OMEN_ICON = {
  storm: '<path d="M4,-15L-10,3H-1L-5,15L10,-4H1Z" fill="#fff"/>',
  quake: '<path d="M-14,-4L-6,3L-2,-6L4,5L8,-3L14,4" fill="none" stroke="#fff" stroke-width="4.500" stroke-linejoin="round" stroke-linecap="round"/>',
  meteor: '<circle cx="-4" cy="5" r="7.500" fill="#fff"/><path d="M0,-3L12,-14M5,4L15,-5M-7,-4L2,-14" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
};
export const flameSvg = (size = 18) => `<svg viewBox="-20 -48 40 50" width="${size}" height="${size * 1.25}" aria-hidden="true">${FLAME}</svg>`;
