import { TOWERS, TERRAINS, ZONES, SIZE } from '../core/config.js';
import { ALL_CELLS, cellName, colOf, rowOf, distance, isAdjoining, zoneOf } from '../core/board.js';
import { isMarket, maxHp, towerAt } from '../core/stats.js';
import { winterPhase, winterDamage } from '../core/engine.js';
import { groundAt, VOID } from '../core/ground.js';
import { coinArt, rampartArt, shieldArt, snowArt, tileArt, towerArt, wallArt } from './art.js';
import { esc, reducedMotion, svgNode, wait } from './dom.js';
import { play } from './sound.js';
import { GROUND_NAMES, groundArt, harmArt, harmStage } from './scars.js';
import { OMEN_ICON, perform, ring, shake } from './spectacle.js';

/** Vue du plateau : dessine l'état et joue les événements du moteur. Ne connaît pas les règles. */

const W = 120, H = 100, GROUND = 65;
const ground = (cell) => ({ x: colOf(cell) * W + W / 2, y: rowOf(cell) * H + GROUND });
const place = (node, { x, y }) => { node.style.transform = `translate(${x}px,${y}px)`; };
const SHOTS = { archers: 'arrows', falcons: 'arrows', watch: 'arrows', bastion: 'arrows', castle: 'arrows', keep: 'arrows', fortress: 'arrows', siege: 'boulder', trebuchet: 'boulder', sanctum: 'bolt', circle: 'bolt' };

export class BoardView {
  constructor(host, { onCell = null, onHover = null } = {}) {
    this.host = host;
    this.onCell = onCell;
    this.onHover = onHover;
    this.towers = new Map();
    this.alive = true;
  }

  /** (Re)construit le plateau pour une partie. */
  mount(state) {
    const n = SIZE - 1, full = SIZE * W, tall = SIZE * H;
    const tiles = ALL_CELLS.map((c) => {
      const x = colOf(c) * W, y = rowOf(c) * H;
      const center = state.modules.zones && zoneOf(c) === 'center' ? '<ellipse cx="60" cy="68" rx="50" ry="22" fill="none" stroke="#f2ead2" stroke-width="3" stroke-dasharray="9 6" opacity=".85"/>' : '';
      return `<svg x="${x}" y="${y}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${tileArt(state.terrain[c], (rowOf(c) + colOf(c)) % 2)}${center}</svg>`;
    }).join('');
    const lines = Array.from({ length: n }, (_, i) => `<path d="M${(i + 1) * W},0V${tall}M0,${(i + 1) * H}H${full}"/>`).join('');
    const labels = Array.from({ length: SIZE }, (_, i) =>
      `<text x="${i * W + W / 2}" y="${tall + 23}">${'ABCDE'[i]}</text><text x="-14" y="${i * H + H / 2 + 5}">${i + 1}</text>`).join('');
    this.host.innerHTML = `<svg class="board" viewBox="-34 -40 668 602" role="group" aria-label="Plateau de 5 cases sur 5">
      <path d="M-26,-12H626V538H-26Z" fill="#4f351f"/><path d="M-26,538H626V552Q300,566 -26,552Z" fill="#2f1f12"/>
      <path d="M-26,-12H626V-4H-26Z" fill="#8a603a"/><path d="M-4,-4H604V508H-4Z" fill="#23160c"/>
      ${tiles}<g class="grid">${lines}</g><g class="ground">${ALL_CELLS.map((c) => `<svg x="${colOf(c) * W}" y="${rowOf(c) * H}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"></svg>`).join('')}</g><g class="snow"></g><g class="omens"></g><g class="coords">${labels}</g>
      <g class="marks"></g><g class="walls"></g><g class="towers"></g><g class="plaques"></g><g class="badges"></g><g class="fx"></g>
      <g class="hits">${ALL_CELLS.map((c) => `<rect data-cell="${c}" x="${colOf(c) * W}" y="${rowOf(c) * H}" width="${W}" height="${H}" ${this.onCell ? 'role="button" tabindex="0"' : ''}/>`).join('')}</g></svg>`;
    this.svg = this.host.firstElementChild;
    this.layer = Object.fromEntries(['ground', 'snow', 'omens', 'marks', 'walls', 'towers', 'plaques', 'badges', 'fx', 'hits'].map((k) => [k, this.svg.querySelector(`.${k}`)]));
    this.towers.clear();
    this.terrain = state.terrain;
    this.ground = ALL_CELLS.map(() => ({ level: 0, by: null }));
    if (this.onCell) this.listen();
    this.sync(state);
  }

  listen() {
    const cellOf = (e) => (e.target.dataset?.cell === undefined ? null : Number(e.target.dataset.cell));
    const hits = this.layer.hits;
    hits.addEventListener('click', (e) => { const c = cellOf(e); if (c !== null) this.onCell(c); });
    for (const type of ['pointerover', 'focusin']) hits.addEventListener(type, (e) => { const c = cellOf(e); if (c !== null) this.onHover?.(c); });
    hits.addEventListener('pointerleave', () => this.onHover?.(null));
    hits.addEventListener('keydown', (e) => {
      const c = cellOf(e);
      if (c === null) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.onCell(c); return; }
      const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
      if (!step) return;
      e.preventDefault();
      const r = rowOf(c) + step[0], k = colOf(c) + step[1];
      if (r >= 0 && r < SIZE && k >= 0 && k < SIZE) hits.children[r * SIZE + k].focus();
    });
  }

  destroy() { this.alive = false; }

  /** Aligne l'affichage sur l'état, sans animation. */
  sync(state) {
    this.players = state.players;
    this.modules = state.modules;
    const seen = new Set();
    for (const t of state.towers) { seen.add(t.id); this.drawTower({ ...t }); }
    for (const [id, view] of this.towers) if (!seen.has(id)) { view.node.remove(); view.plaque.remove(); this.towers.delete(id); }
    this.setGround(ALL_CELLS.map((c) => ({ cell: c, level: groundAt(state, c), by: state.groundBy?.[c] })));
    this.sortTowers();
    this.drawWalls();
    this.drawSnow(state);
    this.drawOmen(state.omen);
    ALL_CELLS.forEach((c) => this.layer.hits.children[c].setAttribute('aria-label', this.describe(state, c)));
  }

  /** Met à jour le sol ; les gouffres voisins se rejoignent, donc on redessine aussi leurs bords. */
  setGround(changes) {
    const dirty = new Set();
    for (const { cell, level, by } of changes) {
      if (this.ground[cell].level === level && this.ground[cell].by === by) continue;
      if (level === VOID || this.ground[cell].level === VOID) ALL_CELLS.forEach((c) => { if (isAdjoining(c, cell)) dirty.add(c); });
      this.ground[cell] = { level, by };
      dirty.add(cell);
    }
    const open = (c, dr, dk) => {
      const r = rowOf(c) + dr, k = colOf(c) + dk;
      return r >= 0 && r < SIZE && k >= 0 && k < SIZE && this.ground[r * SIZE + k].level === VOID;
    };
    for (const c of dirty) {
      const { level, by } = this.ground[c];
      this.layer.ground.children[c].innerHTML = groundArt(c, level, by, { n: open(c, -1, 0), s: open(c, 1, 0), w: open(c, 0, -1), e: open(c, 0, 1) });
    }
  }

  describe(state, cell) {
    const t = towerAt(state, cell), level = groundAt(state, cell);
    if (level === VOID) return `${cellName(cell)} : gouffre, infranchissable`;
    const place = `${cellName(cell)}, ${TERRAINS[state.terrain[cell]].name}${state.modules.zones ? `, ${ZONES[zoneOf(cell)].name}` : ''}${level ? `, ${GROUND_NAMES[level]}` : ''}`;
    return t ? `${place} : ${TOWERS[t.type].name} de ${state.players[t.owner].name}, ${t.hp} PV sur ${maxHp(t)}${state.modules.tactics ? `, ${t.rampart} remparts` : ''}` : `${place} : case libre`;
  }

  drawTower(t) {
    let view = this.towers.get(t.id);
    if (!view) {
      const node = svgNode('<g class="body"></g><g class="stones"></g>', `tower p-${this.players[t.owner].color}`);
      // La plaque vit sur un calque à part : une tour du premier plan ne cache jamais les PV du fond.
      view = { node, body: node.children[0], stones: node.children[1], plaque: svgNode(''), type: null };
      this.layer.plaques.append(view.plaque);
      this.towers.set(t.id, view);
      this.layer.towers.append(node);
    }
    const stage = harmStage(t.hp / TOWERS[t.type].hp);
    if (view.type !== t.type || view.stage !== stage) {
      view.body.innerHTML = `<g class="lean${stage}">${towerArt(t.type)}${harmArt(stage)}</g>`;
      view.type = t.type;
      view.stage = stage;
    }
    if (view.data?.rampart !== t.rampart) view.stones.innerHTML = rampartArt(t.rampart);
    view.data = t;
    place(view.node, ground(t.cell));
    place(view.plaque, ground(t.cell));
    this.drawPlaque(view);
  }

  drawPlaque(view) {
    const t = view.data, max = TOWERS[t.type].hp, share = Math.max(0, t.hp / max), level = TOWERS[t.type].level;
    const tone = share > 0.6 ? '#8fd07a' : share > 0.3 ? '#f0b63c' : '#ef6a4c';
    const pips = isMarket(t) ? `<g transform="translate(49,8) scale(.85)">${coinArt}</g>` : Array.from({ length: level }, (_, i) => `<path transform="translate(${49 - i * 11},8)" d="M0,-6L5,0L0,6L-5,0Z" fill="#fff4cf" stroke="#0b1f1b" stroke-width="1.500"/>`).join('');
    view.plaque.innerHTML = `<rect x="-46" y="9" width="102" height="23" rx="11.500" fill="#0b1f1b"/>
      <rect x="-30" y="12" width="${83 * share}" height="17" rx="${Math.min(8.5, 41.5 * share)}" fill="${tone}"/>
      <text x="13" y="26.500" class="hp">${t.hp}/${max}</text>
      <g transform="translate(-41,19)">${shieldArt(this.players[t.owner].color, 1.15)}</g>${pips}
      ${t.veteran && level < 3 && this.modules.tactics ? '<path transform="translate(-41,-6) scale(1.15)" d="M0,-8L2.200,-2.700L8,-2.400L3.500,1.300L5,7L0,3.800L-5,7L-3.500,1.300L-8,-2.400L-2.200,-2.700Z" fill="#ffe08a" stroke="#0b1f1b" stroke-width="1.200"/>' : ''}
      ${t.momentum ? '<path transform="translate(46,-26) scale(1.3)" d="M-7,6L0,-1L7,6V0L0,-7L-7,0Z" fill="#fff" stroke="#0b1f1b" stroke-width="1.200"/>' : ''}`;
  }

  /** Les tours du premier plan recouvrent celles du fond. */
  sortTowers() {
    [...this.towers.values()].sort((a, b) => rowOf(a.data.cell) - rowOf(b.data.cell) || colOf(a.data.cell) - colOf(b.data.cell))
      .forEach((v) => this.layer.towers.append(v.node));
  }

  drawWalls() {
    const list = [...this.towers.values()].map((v) => v.data).filter((t) => !isMarket(t));
    let html = '';
    if (this.modules.allies) list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
      if (a.owner !== b.owner || !isAdjoining(a.cell, b.cell)) return;
      const ga = ground(a.cell), gb = ground(b.cell), flat = ga.y === gb.y;
      html += `<g class="p-${this.players[a.owner].color}" transform="translate(${(ga.x + gb.x) / 2},${(ga.y + gb.y) / 2})">${wallArt(flat)}</g>`;
    }));
    this.layer.walls.innerHTML = html;
  }

  drawSnow(state) {
    const phase = winterPhase(state);
    const depth = (c) => (phase < 0 ? 0 : { corner: phase + 1, edge: phase + 1, inner: phase, center: Math.max(0, phase - 1) }[zoneOf(c)]);
    this.layer.snow.innerHTML = ALL_CELLS.map((c) => {
      const d = depth(c), bite = winterDamage(state, c);
      return d || bite ? `<svg x="${colOf(c) * W}" y="${rowOf(c) * H}" width="${W}" height="${H}" viewBox="0 0 120 100">${snowArt(Math.max(1, d))}
        ${bite ? `<g transform="translate(17,15)"><circle r="12" fill="#134e63"/><text class="bite" y="4.500">−${bite}</text></g>` : ''}</svg>` : '';
    }).join('');
  }

  /** Cases visées par la catastrophe annoncée. */
  drawOmen(omen) {
    this.layer.omens.innerHTML = omen ? omen.cells.map((c) => `<g transform="translate(${colOf(c) * W},${rowOf(c) * H})"><rect class="doom" x="4" y="4" width="112" height="92" rx="7"/>
      <g transform="translate(100,20)"><circle r="17" fill="#5a1a8a" stroke="#fff" stroke-width="2"/><g transform="scale(.72)">${OMEN_ICON[omen.kind]}</g></g></g>`).join('') : '';
  }

  /**
   * marks.ghost : { cell, kind, color } montre la construction prévue ;
   * marks.push : { from, to, fall } dessine la poussée ; marks.risks : { case: { damage, lethal } } ;
   * marks.alarm : cases de vos tours en danger de mort.
   * marks : { fire: [cell], selected, moves: [cell], targets: [{cell, label, lethal}], aim } */
  mark({ selected = null, moves = [], targets = [], aim = null, movable = [], fire = [], push = null, risks = {}, alarm = [], ghost = null } = {}) {
    const box = (c, cls, inset = 3) => `<rect class="${cls}" x="${colOf(c) * W + inset}" y="${rowOf(c) * H + inset}" width="${W - inset * 2}" height="${H - inset * 2}" rx="7"/>`;
    this.layer.marks.innerHTML = fire.map((c) => box(c, 'm-fire', 2)).join('') + movable.map((c) => box(c, 'm-ready')).join('')
      + moves.map((c) => box(c, `m-move${c === aim ? ' aimed' : ''}`, 5)).join('')
      + targets.map((t) => box(t.cell, `m-target${t.cell === aim ? ' aimed' : ''}`)).join('')
      + (selected === null ? '' : box(selected, 'm-selected', 2)) + (push ? this.pushArrow(push) : '')
      + (ghost ? `<g class="ghost p-${ghost.color}" transform="translate(${ground(ghost.cell).x},${ground(ghost.cell).y})">${towerArt(ghost.kind)}</g>` : '');
    this.layer.badges.innerHTML = targets.map((t) => {
      const g = ground(t.cell);
      return `<g transform="translate(${g.x},${g.y - 46})"><g class="badge${t.lethal ? ' lethal' : ''}"><rect x="-27" y="-15" width="54" height="30" rx="15"/><text y="7">${esc(t.label)}</text></g></g>`;
    }).join('') + Object.entries(risks).map(([c, r]) => {
      const text = r.lethal ? 'Mortel' : r.damage ? `−${r.damage}` : 'Sûr', w = r.lethal ? 74 : 52;
      return `<g class="risk ${r.lethal ? 'deadly' : r.damage ? 'risky' : 'safe'}" transform="translate(${colOf(c) * W + 60},${rowOf(c) * H + 52})"><rect x="${-w / 2}" y="-14" width="${w}" height="28" rx="14"/><text y="6.500">${text}</text></g>`;
    }).join('') + alarm.map((c) => {
      const g = ground(c);
      return `<g transform="translate(${g.x + 40},${g.y - 34})"><g class="badge alarm"><path d="M0,-17L17,13H-17Z"/><text y="9">!</text></g></g>`;
    }).join('');
  }

  pushArrow({ from, at, to, fall }) {
    const dx = (colOf(at) - colOf(from)) * W, dy = (rowOf(at) - rowOf(from)) * H, a = { x: colOf(at) * W + 60, y: rowOf(at) * H + 50 };
    const reach = to === null ? 0.42 : 0.85, turn = Math.atan2(dy, dx) * (180 / Math.PI), far = Math.hypot(dx, dy) * reach;
    return `<g class="m-push${fall ? ' fall' : ''}" transform="translate(${a.x},${a.y}) rotate(${turn})"><path d="M20,-9H${far - 18}V-22L${far + 8},0L${far - 18},22V9H20Z"/>${to === null ? `<path d="M${far + 13},-26V26" fill="none"/>` : ''}</g>`;
  }

  /* ---------- Animations ---------- */

  float(cell, text, cls = '') {
    const g = ground(cell);
    const node = svgNode(`<text class="float-text ${cls}">${esc(text)}</text>`);
    this.layer.fx.append(node);
    node.animate([
      { transform: `translate(${g.x}px,${g.y - 50}px)`, opacity: 0 },
      { transform: `translate(${g.x}px,${g.y - 74}px)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${g.x}px,${g.y - 88}px)`, opacity: 1, offset: 0.7 },
      { transform: `translate(${g.x}px,${g.y - 104}px)`, opacity: 0 },
    ], { duration: 1300, easing: 'ease-out' }).finished.finally(() => node.remove());
  }

  burst(cell, count, colors, { spread = 60, size = 6, lift = 40, time = 700 } = {}) {
    if (reducedMotion()) return;
    const g = ground(cell);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, far = spread * (0.4 + Math.random() * 0.6), s = size * (0.5 + Math.random());
      const node = svgNode(`<rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" fill="${colors[i % colors.length]}"/>`);
      this.layer.fx.append(node);
      const x = g.x + Math.cos(angle) * far, y = g.y - 25 + Math.sin(angle) * far * 0.5;
      node.animate([
        { transform: `translate(${g.x}px,${g.y - 30}px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${(g.x + x) / 2}px,${y - lift}px) rotate(140deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x}px,${y + 26}px) rotate(300deg)`, opacity: 0 },
      ], { duration: time * (0.7 + Math.random() * 0.5), easing: 'ease-in-out' }).finished.finally(() => node.remove());
    }
  }

  async shoot(from, to, kind) {
    if (reducedMotion()) return;
    const a = ground(from), b = ground(to), start = { x: a.x, y: a.y - 58 }, end = { x: b.x, y: b.y - 28 };
    const far = Math.hypot(end.x - start.x, end.y - start.y);
    const shape = {
      arrows: '<path d="M-14,0H10" stroke="#5a3a20" stroke-width="2.500"/><path d="M16,0L7,-4V4Z" fill="#eef1ee"/><path d="M-16,-4L-9,0L-16,4Z" fill="#fff"/>',
      boulder: '<circle r="9" fill="#7c796f"/><circle cx="-2.500" cy="-3" r="5" fill="#b9b5a8"/>',
      bolt: '<circle r="13" fill="#5fd6d0" opacity=".4"/><circle r="7" fill="#d3fffa"/>',
    }[kind];
    const arc = { arrows: 40, boulder: 110, bolt: 12 }[kind], time = { arrows: 330, boulder: 620, bolt: 380 }[kind] + far * 0.5;
    const flights = Array.from({ length: kind === 'arrows' ? 3 : 1 }, (_, i) => {
      const dx = (i - 1) * 9, frames = [];
      const at = (t) => ({ x: start.x + (end.x + (kind === 'arrows' ? dx : 0) - start.x) * t, y: start.y + (end.y - start.y) * t - Math.sin(Math.PI * t) * arc });
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, here = at(t), next = at(Math.min(1, t + 0.02)), prev = at(Math.max(0, t - 0.02));
        const turn = kind === 'arrows' ? Math.atan2(next.y - prev.y, next.x - prev.x) * (180 / Math.PI) : 0;
        frames.push({ transform: `translate(${here.x}px,${here.y}px) rotate(${turn}deg)` });
      }
      const node = svgNode(shape);
      node.style.opacity = 0;
      this.layer.fx.append(node);
      return node.animate(frames.map((f) => ({ ...f, opacity: 1 })), { duration: time, delay: i * 70 }).finished.finally(() => node.remove());
    });
    await Promise.all(flights);
  }

  jolt(id, strength = 7) {
    this.towers.get(id)?.body.animate(
      [0, -1, 1, -0.6, 0.6, 0].map((k) => ({ transform: `translateX(${k * strength}px)` })), { duration: 320 });
  }

  change(id, patch) {
    const view = this.towers.get(id);
    if (view) this.drawTower({ ...view.data, ...patch });
    return view;
  }

  /** Joue les événements d'une action dans l'ordre. `after` est l'état final. */
  async animate(events, after) {
    for (const [i, e] of events.entries()) {
      if (!this.alive) return;
      this.wounds = events.slice(i).find((x) => x.type === 'ground')?.cells ?? [];
      const step = this[`on_${e.type}`];
      if (step) await step.call(this, e, after);
    }
    if (this.alive) this.sync(after);
  }

  /** Abîme une case au moment de l'impact ; l'effondrement, lui, vient à la fin de l'action. */
  scar(cell) {
    const w = this.wounds.find((x) => x.cell === cell);
    if (w) this.setGround([{ ...w, level: Math.min(w.level, VOID - 1) }]);
  }

  /** Penche une tour vers une case puis la ramène. */
  async lunge(id, to, share) {
    const view = this.towers.get(id);
    if (!view || reducedMotion()) return;
    const a = ground(view.data.cell), b = ground(to), x = (b.x - a.x) * share, y = (b.y - a.y) * share;
    this.layer.towers.append(view.node);
    const go = view.body.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-x * 0.3}px,${-y * 0.3}px)`, offset: 0.35 }, { transform: `translate(${x}px,${y - 8}px)` }], { duration: 380, easing: 'ease-in' });
    await go.finished;
    view.body.animate([{ transform: `translate(${x}px,${y - 8}px)` }, { transform: 'translate(0,0)' }], { duration: 300, easing: 'ease-out' }).finished.then(() => this.sortTowers());
  }

  async on_push(e) {
    await this.lunge(e.tower, e.at, 0.42);
    play('shove');
    const view = this.towers.get(e.target), a = ground(e.at);
    const dx = (colOf(e.at) - colOf(e.from)) * W, dy = (rowOf(e.at) - rowOf(e.from)) * H, both = [view.node, view.plaque];
    const at = (k, up = 0) => `translate(${a.x + dx * k}px,${a.y + dy * k - up}px)`;
    this.burst(e.at, 12, ['#d6bb72', '#e6dfcd', '#8f8670'], { spread: 60, lift: 20 });
    if (!reducedMotion()) ring(this, a.x, a.y, '#fff3c4', 1.6, 500);
    if (e.result === 'fall') {
      if (!reducedMotion()) {
        await Promise.all(both.map((n) => n.animate([{ transform: at(0) }, { transform: at(1, 14) }], { duration: 420, easing: 'ease-out', fill: 'forwards' }).finished));
        play('fall');
        view.plaque.remove();
        this.float(e.to, 'Précipitée !', 'hurt');
        await view.node.animate([
          { transform: `${at(1, 14)} rotate(0) scale(1)`, opacity: 1 },
          { transform: `${at(1, -6)} rotate(35deg) scale(.7)`, opacity: 1, offset: 0.45 },
          { transform: `${at(1, -26)} rotate(110deg) scale(.08)`, opacity: 0.2 },
        ], { duration: 900, easing: 'ease-in', fill: 'forwards' }).finished;
        play('boom');
        shake(this, 9, 450);
        this.burst(e.to, 22, ['#ffb13c', '#f2541b', '#ffe08a', '#4d3328'], { spread: 70, size: 8, lift: 95, time: 900 });
      }
      view.plaque.remove();
      view.node.remove();
      this.towers.delete(e.target);
      this.drawWalls();
      await wait(500);
      return;
    }
    const stop = e.result === 'crash' ? 0.3 : 1;
    if (!reducedMotion()) {
      const path = stop === 1 ? [{ transform: at(0) }, { transform: at(1.06, 6), offset: 0.75 }, { transform: at(1) }] : [{ transform: at(0) }, { transform: at(stop), offset: 0.45 }, { transform: at(0) }];
      await Promise.all(both.map((n) => n.animate(path, { duration: 460, easing: 'ease-out' }).finished));
    }
    if (e.result === 'crash') { play('hit'); if (!reducedMotion()) shake(this, 7, 260); }
    view.data = { ...view.data, cell: e.to ?? e.at };
    this.change(e.target, { hp: view.data.hp - e.hpLoss, veteran: true });
    this.jolt(e.target);
    this.float(e.to ?? e.at, `−${e.hpLoss}`, 'hurt');
    if (e.bumped) {
      const wall = this.towers.get(e.bumped.id);
      this.change(e.bumped.id, { hp: wall.data.hp - e.bumped.damage });
      this.jolt(e.bumped.id, 10);
      this.float(wall.data.cell, `−${e.bumped.damage}`, 'hurt');
    }
    this.sortTowers();
    this.drawWalls();
    await wait(480);
  }

  /** Le sol cède : la case se brise en neuf morceaux qui tombent. */
  async on_ground(e) {
    const falling = e.cells.filter((c) => c.level === VOID), rest = e.cells.filter((c) => c.level !== VOID);
    this.setGround(rest);
    if (!falling.length) return;
    play('crumble');
    if (reducedMotion()) { this.setGround(falling); await wait(400); return; }
    shake(this, 6, 700);
    const drops = falling.flatMap(({ cell, by }) => {
      const x = colOf(cell) * W, y = rowOf(cell) * H, art = tileArt(this.terrain[cell], (rowOf(cell) + colOf(cell)) % 2) + groundArt(cell, VOID - 1, by);
      return Array.from({ length: 9 }, (_, i) => {
        const cx = (i % 3) * 40, cy = Math.floor(i / 3) * 33.4, px = x + cx + 20, py = y + cy + 16.7;
        const node = svgNode(`<svg x="-20" y="-16.700" width="40" height="33.400" viewBox="${cx} ${cy} 40 33.400">${art}</svg>`);
        this.layer.ground.after(node);
        const turn = (Math.random() - 0.5) * 160;
        return node.animate([
          { transform: `translate(${px}px,${py}px)` },
          { transform: `translate(${px}px,${py + 5}px) rotate(${turn * 0.08}deg)`, offset: 0.25 },
          { transform: `translate(${(px + x + 60) / 2}px,${py + 26}px) rotate(${turn}deg) scale(.12)`, opacity: 0.6 },
        ], { duration: 850, delay: Math.random() * 380, easing: 'ease-in', fill: 'both' }).finished.finally(() => node.remove());
      });
    });
    this.setGround(falling);
    falling.forEach((c) => this.burst(c.cell, 14, ['#8a603a', '#5b4026', '#c4a06a'], { spread: 76, size: 8, lift: 40, time: 1100 }));
    await Promise.all(drops);
    await wait(150);
  }

  async on_attack(e) {
    const attacker = this.towers.get(e.tower), target = this.towers.get(e.target);
    const kind = SHOTS[e.kind];
    if (kind === 'boulder') attacker.node.classList.add('loose');
    if (e.assault) await this.lunge(e.tower, e.to, 0.5);
    else { play('shoot'); await this.shoot(e.from, e.to, kind); }
    attacker.node.classList.remove('loose');
    play(e.assault ? 'crash' : 'hit');
    this.jolt(e.target, e.assault ? 14 : 7);
    this.scar(e.to);
    if (e.assault) {
      if (!reducedMotion()) { shake(this, 8, 380); ring(this, ground(e.to).x, ground(e.to).y - 20, '#ffcf5c', 1.4, 450); }
      this.burst(e.to, 16, ['#ffc93c', '#f2541b', '#e6dfcd'], { spread: 70, size: 8 });
      this.change(e.tower, { hp: attacker.data.hp - e.cost });
      this.float(e.from, `−${e.cost}`, 'hurt');
    }
    this.burst(e.to, 9, ['#e6dfcd', '#8f8670', '#fff'], { spread: 42 });
    this.change(e.target, { hp: target.data.hp - e.hpLoss, rampart: target.data.rampart - e.absorbed, veteran: true });
    this.change(e.tower, { veteran: true, momentum: false });
    this.float(e.to, e.hpLoss ? `−${e.hpLoss}` : 'Paré', 'hurt');
    await wait(420);
  }

  async on_splash(e) {
    this.jolt(e.tower, 5);
    this.burst(e.cell, 6, ['#b9b5a8', '#7c796f'], { spread: 34 });
    this.change(e.tower, { hp: this.towers.get(e.tower).data.hp - e.damage, veteran: true });
    this.float(e.cell, `−${e.damage}`, 'hurt');
    await wait(260);
  }

  async on_riposte(e) {
    await wait(120);
    play('shoot');
    await this.shoot(e.from, e.cell, 'arrows');
    play('hit');
    this.jolt(e.tower, 5);
    this.change(e.tower, { hp: this.towers.get(e.tower).data.hp - e.damage });
    this.float(e.cell, `−${e.damage}`, 'hurt');
    await wait(380);
  }

  async on_destroy(e) {
    const view = this.towers.get(e.tower);
    if (!view) return;
    play('crash');
    this.burst(e.cell, 26, ['#e6dfcd', '#c4baa3', '#8f8670', '#5b5546', '#a06d43'], { spread: 74, size: 10, lift: 62, time: 950 });
    view.plaque.remove();
    this.towers.delete(e.tower);
    this.drawWalls();
    if (!reducedMotion()) {
      this.svg.animate([0, 5, -5, 3, 0].map((y) => ({ transform: `translateY(${y}px)` })), { duration: 340 });
      await view.node.firstElementChild.animate([
        { transform: 'translateY(0) rotate(0)', opacity: 1 },
        { transform: 'translateY(26px) rotate(-5deg)', opacity: 1, offset: 0.5 },
        { transform: 'translateY(74px) rotate(9deg)', opacity: 0 },
      ], { duration: 620, easing: 'ease-in', fill: 'forwards' }).finished;
    }
    view.node.remove();
    await wait(160);
  }

  async on_upgrade(e) {
    play('evolve');
    const g = ground(e.cell), view = this.towers.get(e.tower);
    if (!reducedMotion()) {
      const ring = svgNode('<ellipse rx="44" ry="17" fill="none" stroke="var(--cl)" stroke-width="6"/>', view.node.getAttribute('class'));
      this.layer.fx.append(ring);
      ring.animate([0, 1].map((k) => ({ transform: `translate(${g.x}px,${g.y - k * 115}px) scale(${1.15 - k * 0.6})`, opacity: 1 - k * 0.9 })), { duration: 850 }).finished.finally(() => ring.remove());
      await view.body.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.12,.15)' }], { duration: 230, easing: 'ease-in' }).finished;
    }
    this.change(e.tower, { type: e.to, hp: view.data.hp + TOWERS[e.to].hp - TOWERS[e.from].hp });
    if (!reducedMotion()) {
      await view.body.animate([{ transform: 'scale(1.1,.15)' }, { transform: 'scale(.95,1.14)', offset: 0.6 }, { transform: 'scale(1,1)' }], { duration: 430, easing: 'ease-out' }).finished;
    }
    this.float(e.cell, `Niveau ${TOWERS[e.to].level}`, 'good');
    await wait(320);
  }

  /** La construction sort de terre dans un nuage de poussière. */
  async on_build(e) {
    play('build');
    this.drawTower({ id: e.tower, owner: e.owner, cell: e.cell, type: e.kind, hp: e.hp, rampart: 0, veteran: false, momentum: false });
    this.sortTowers();
    this.drawWalls();
    const view = this.towers.get(e.tower);
    if (!reducedMotion()) {
      this.burst(e.cell, 18, ['#d6bb72', '#e6dfcd', '#a06d43', '#8f8670'], { spread: 70, size: 8, lift: 34, time: 900 });
      view.plaque.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: 760 });
      await view.body.animate([{ transform: 'scale(1.15,.05)' }, { transform: 'scale(.92,1.16)', offset: 0.6 }, { transform: 'scale(1.05,.95)', offset: 0.8 }, { transform: 'scale(1,1)' }], { duration: 760, easing: 'ease-out' }).finished;
    }
    this.float(e.cell, `−${e.price} or`, 'gold small');
    await wait(420);
  }

  /** Les marchés crachent leurs pièces ; le revenu de base, lui, ne se voit que dans la barre des joueurs. */
  async on_income(e) {
    if (!e.cells.length) return;
    play('coin');
    for (const c of e.cells) { this.coins(c, 5); this.float(c, `+${TOWERS.market.traits.income} or`, 'gold small'); }
    await wait(480);
  }

  async on_loot(e) {
    play('coin');
    this.coins(e.cell, 8);
    this.float(e.cell, `Butin +${e.amount} or`, 'gold small');
    await wait(480);
  }

  coins(cell, count) {
    if (reducedMotion()) return;
    const g = ground(cell);
    for (let i = 0; i < count; i++) {
      const node = svgNode(coinArt), x = (Math.random() - 0.5) * 90, up = 60 + Math.random() * 50;
      this.layer.fx.append(node);
      node.animate([
        { transform: `translate(${g.x}px,${g.y - 25}px) scale(.4,.8)` },
        { transform: `translate(${g.x + x * 0.6}px,${g.y - up}px) scale(-.8,.8)`, offset: 0.45 },
        { transform: `translate(${g.x + x}px,${g.y + 8}px) scale(.8,.8)`, opacity: 1, offset: 0.9 },
        { transform: `translate(${g.x + x}px,${g.y + 8}px) scale(.8,.8)`, opacity: 0 },
      ], { duration: 800, delay: i * 45, easing: 'ease-in-out', fill: 'backwards' }).finished.finally(() => node.remove());
    }
  }

  async on_consolidate(e) {
    play('build');
    const { data } = this.towers.get(e.tower);
    this.change(e.tower, { hp: data.hp + e.heal, rampart: data.rampart + e.rampart });
    this.burst(e.cell, 6, ['#e6dfcd', '#c4baa3'], { spread: 40, lift: 20 });
    this.float(e.cell, [e.heal && `+${e.heal} PV`, e.rampart && `+${e.rampart} rempart${e.rampart > 1 ? 's' : ''}`].filter(Boolean).join('  '), 'good small');
    await wait(560);
  }

  async on_redeploy(e) {
    play('move');
    const view = this.towers.get(e.tower);
    this.layer.walls.innerHTML = '';
    this.layer.towers.append(view.node);
    view.data = { ...view.data, cell: e.to, momentum: true };
    if (!reducedMotion()) {
      const a = ground(e.from), b = ground(e.to), far = distance(e.from, e.to);
      this.burst(e.from, 8, ['#d6bb72', '#e6dfcd'], { spread: 44, lift: 12 });
      const path = [
        { transform: `translate(${a.x}px,${a.y}px)` },
        { transform: `translate(${(a.x + b.x) / 2}px,${(a.y + b.y) / 2 - 16}px)` },
        { transform: `translate(${b.x}px,${b.y}px)` },
      ];
      await Promise.all([view.node, view.plaque].map((n) => n.animate(path, { duration: 460 * far, easing: 'ease-in-out' }).finished));
    }
    this.drawTower(view.data);
    this.sortTowers();
    this.drawWalls();
    await wait(140);
  }

  async on_regen(e) {
    this.change(e.tower, { hp: this.towers.get(e.tower).data.hp + e.amount });
    this.float(e.cell, `+${e.amount}`, 'good');
    await wait(160);
  }

  async on_plunder(e) {
    this.change(e.tower, { hp: this.towers.get(e.tower).data.hp + e.amount });
    this.float(e.cell, `Butin +${e.amount}`, 'good small');
    await wait(420);
  }

  async on_winter(e) {
    play('winter');
    for (const hit of e.hits) {
      this.change(hit.tower, { hp: this.towers.get(hit.tower).data.hp - hit.damage });
      this.float(hit.cell, `−${hit.damage}`, 'frost');
      this.burst(hit.cell, 7, ['#f3f8f6', '#bfe3ea'], { spread: 46, size: 5 });
    }
    await wait(900);
  }

  /** Montre les dégâts d'une case au moment où la scène la touche. */
  impact(hits) {
    return (cell) => {
      this.scar(cell);
      const hit = hits.find((h) => h.cell === cell), view = hit && this.towers.get(hit.tower);
      if (!view) return;
      this.change(hit.tower, { hp: view.data.hp - hit.damage });
      this.jolt(hit.tower, 10);
      this.float(cell, `−${hit.damage}`, 'hurt');
    };
  }

  async on_dragon(e) { await perform('dragon', this, e, this.impact(e.hits)); }

  async on_strike(e) {
    this.drawOmen(null);
    await perform(e.kind, this, e, this.impact(e.hits));
  }

  async on_omen(e) {
    play('omen');
    this.drawOmen(e);
    await wait(700);
  }

  async on_season(_e, after) { this.drawSnow(after); await wait(300); }
}
