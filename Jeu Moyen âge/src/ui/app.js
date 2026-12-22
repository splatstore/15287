import { MODULES, OMENS, PLAYER_COLORS, PRESETS, RULES, TERRAIN_DENSITIES, TOWERS, WINTER_PACES, WINTER_PHASES } from '../core/config.js';
import { randomSeed } from '../core/rng.js';
import { createGame } from '../core/generator.js';
import { actionsFor, buildCells, dragonActions, isLegal, legalActions, whyIllegal } from '../core/actions.js';
import { forecastPush, incomeOf, maxHp, newPiece, towerAt, towerById, towersOf } from '../core/stats.js';
import { lineCells, colOf, rowOf } from '../core/board.js';
import { dangerFor } from '../core/threat.js';
import { winterPhase } from '../core/engine.js';
import { AI_LEVELS, chooseAction } from '../ai/ai.js';
import { BoardView } from './boardView.js';
import { Session } from './session.js';
import { modeResult, panelHtml } from './panel.js';
import { GUIDE_SETUP, guideStep } from './guide.js';
import { flameSvg } from './spectacle.js';
import { rulesHtml } from './texts.js';
import { backdrop, coinSvg, shieldSvg, towerSvg } from './art.js';
import { $, $$, esc, reducedMotion, store, wait } from './dom.js';
import { isMuted, play, toggleMuted } from './sound.js';

const SETUP_KEY = 'avant-hiver.reglages.v1';

/* ---------- Réglages avant la partie ---------- */

const setup = Object.assign(
  { count: 2, pace: 'normal', density: 'normal', seed: randomSeed(), modules: { ...PRESETS.discovery.modules },
    seats: PLAYER_COLORS.map((p) => ({ name: p.defaultName, control: 'human' })) },
  store.get(SETUP_KEY) ?? {},
);
// Réglages enregistrés avant la terre dévastée : on propose une fois le mode qui la met en valeur.
if (!('scars' in setup.modules)) setup.modules = { ...PRESETS.strategist.modules };
// Réglages d'avant l'or : un mode tout fait reste ce mode, avec sa nouvelle option.
if (!('economy' in setup.modules)) {
  const old = ['strategist', 'expert'].find((k) => Object.keys(PRESETS[k].modules).every((m) => m === 'economy' || PRESETS[k].modules[m] === setup.modules[m]));
  if (old) setup.modules = { ...PRESETS[old].modules };
}
setup.modules = { ...PRESETS.discovery.modules, ...setup.modules };
const setupConfig = () => ({
  seed: setup.seed, pace: setup.pace, density: setup.density, modules: { ...setup.modules },
  players: setup.seats.slice(0, setup.count).map((s) => (s.control === 'human' ? { name: s.name, kind: 'human' } : { name: s.name, kind: 'ai', level: s.control })),
});
let preview = null, optionsOpen = false;
const presetOf = (modules) => Object.keys(PRESETS).find((k) => Object.keys(MODULES).every((m) => PRESETS[k].modules[m] === modules[m])) ?? '';
const setupHint = () => {
  const on = Object.keys(MODULES).filter((k) => setup.modules[k]).map((k) => MODULES[k].name.toLowerCase());
  return on.length ? `Avec : ${on.join(', ')}.` : 'Le jeu de base : attaquer, améliorer, réparer ou avancer. Idéal pour une première partie.';
};

function renderSetup() {
  const pick = (name, options, value) => `<div class="pick" role="group" aria-label="${name}">${options.map(([k, label]) =>
    `<button type="button" data-set="${name}" data-value="${k}" aria-pressed="${String(k) === String(value)}">${label}</button>`).join('')}</div>`;
  $('#setup-form').innerHTML = `
    <fieldset><legend>Joueurs</legend>${pick('count', [[2, '2'], [3, '3'], [4, '4']], setup.count)}
    ${setup.seats.slice(0, setup.count).map((s, i) => `<div class="seat">${shieldSvg(PLAYER_COLORS[i].id, 28)}
      <input id="name-${i}" data-seat="${i}" maxlength="22" value="${esc(s.name)}" aria-label="Nom du joueur ${i + 1}">
      <select id="control-${i}" data-seat="${i}" aria-label="Qui joue ${PLAYER_COLORS[i].name}"><option value="human">Humain</option>
      ${Object.entries(AI_LEVELS).map(([k, l]) => `<option value="${k}" ${s.control === k ? 'selected' : ''}>IA, ${l.name.toLowerCase()}</option>`).join('')}</select></div>`).join('')}
    <p class="hint">Les joueurs humains se passent l'écran. Les IA vont de l'écuyer, facile, au seigneur, redoutable.</p></fieldset>
    <fieldset><legend>Règles</legend>${pick('preset', Object.entries(PRESETS).map(([k, v]) => [k, v.name]), presetOf(setup.modules))}
    <details id="options" ${optionsOpen ? 'open' : ''}><summary>Choisir les options une par une</summary>
    ${Object.entries(MODULES).map(([k, o]) => `<label class="option"><input type="checkbox" id="opt-${k}" data-module="${k}" ${setup.modules[k] ? 'checked' : ''}><span><b>${o.name}</b><small>${o.text}</small></span></label>${
      k === 'terrain' && setup.modules.terrain ? pick('density', Object.entries(TERRAIN_DENSITIES).map(([d, v]) => [d, v.name]), setup.density) : ''}${
      k === 'winter' && setup.modules.winter ? pick('pace', Object.entries(WINTER_PACES).map(([d, v]) => [d, v.name]), setup.pace) : ''}`).join('')}</details>
    <p class="hint">${setupHint()}</p></fieldset>`;
  $('#options').addEventListener('toggle', (e) => { optionsOpen = e.target.open; });
  $('#seed').value = setup.seed;
  store.set(SETUP_KEY, setup);
  $('#resume').hidden = !Session.resume();
  preview?.destroy();
  preview = new BoardView($('#preview'));
  preview.mount(createGame(setupConfig()));
}

function bindSetup() {
  $('#setup-form').addEventListener('click', (e) => {
    const b = e.target.closest('[data-set]');
    if (!b) return;
    const { set, value } = b.dataset;
    if (set === 'preset') setup.modules = { ...PRESETS[value].modules };
    else setup[set] = set === 'count' ? Number(value) : value;
    renderSetup();
    $(`[data-set="${set}"][data-value="${value}"]`).focus();
  });
  $('#setup-form').addEventListener('input', (e) => {
    const { seat, module } = e.target.dataset;
    if (module) { setup.modules[module] = e.target.checked; renderSetup(); $(`#opt-${module}`).focus(); return; }
    if (seat === undefined) return;
    setup.seats[seat][e.target.tagName === 'SELECT' ? 'control' : 'name'] = e.target.value;
    store.set(SETUP_KEY, setup);
  });
  $('#setup-form').addEventListener('submit', (e) => { e.preventDefault(); });
  $('#reroll').addEventListener('click', () => { setup.seed = randomSeed(); play('move'); renderSetup(); });
  $('#seed').addEventListener('change', (e) => {
    const n = Math.floor(Number(e.target.value));
    setup.seed = Number.isFinite(n) ? Math.min(999999, Math.max(0, n)) : randomSeed();
    renderSetup();
  });
  $('#guided').addEventListener('click', () => begin(new Session(GUIDE_SETUP)));
  $('#resume').addEventListener('click', () => { const saved = Session.resume(); if (saved) begin(saved); });
  $('#start').addEventListener('click', () => begin(new Session(setupConfig())));
}

/* ---------- Partie ---------- */

let session = null, view = null;
let ui = { selected: null, cell: null, aim: null, busy: false };
let run = 0; // change à chaque nouvelle partie : les animations de l'ancienne s'arrêtent

const myTurn = () => !session.over && !ui.busy && session.player.kind === 'human';

function show(screen) {
  document.body.dataset.screen = screen;
  $('#setup').hidden = screen !== 'setup';
  $('#game').hidden = screen !== 'game';
}

/** Abandonne l'animation en cours, même au milieu d'une grande scène. */
function leaveBoard() {
  run += 1;
  view?.destroy();
  $$('.veil').forEach((n) => n.remove());
}

function begin(next) {
  leaveBoard();
  session = next;
  ui = { selected: null, cell: null, aim: null, busy: false };
  $('#victory').close();
  show('game');
  view = new BoardView($('#board'), { onCell, onHover });
  view.mount(session.state);
  session.save();
  render();
  scrollTo(0, 0);
  loop();
}

function toSetup() {
  leaveBoard();
  $('#victory').close();
  show('setup');
  renderSetup();
}

/** Fait jouer les IA tant que c'est à elles. */
async function loop() {
  const id = run;
  while (id === run && !session.over && session.player.kind === 'ai') {
    ui.busy = true;
    render();
    await wait(reducedMotion() ? 250 : 550);
    if (id !== run) return;
    await perform(chooseAction(session.state, session.player.level));
  }
  if (id !== run) return;
  if (!session.over && legalActions(session.state)[0].type === 'pass') { await perform({ type: 'pass' }); return loop(); }
  ui.busy = false;
  render();
  if (session.over) celebrate();
}

async function perform(action) {
  const id = run;
  ui = { selected: null, cell: null, aim: null, busy: true };
  const events = session.commit(action);
  view.mark();
  $('#undo').disabled = true;
  $('#status').textContent = '';
  $('#panel').classList.add('waiting');
  await view.animate(events, session.state);
  if (id !== run) return;
  render();
  if (!session.over) $('#live').textContent = `Au tour de ${session.player.name}`;
}

async function playHuman(action) {
  if (!myTurn() || !isLegal(session.state, action)) return;
  await perform(action);
  loop();
}

/* ---------- Interaction avec le plateau ---------- */

const same = (a, b) => a && b && a.type === b.type && a.tower === b.tower && a.target === b.target && a.cell === b.cell;

function onCell(cell) {
  const { state } = session, there = towerAt(state, cell);
  if (ui.aim?.type === 'dragon') {
    const next = { ...ui.aim, index: ui.aim.line === 'row' ? rowOf(cell) : colOf(cell) };
    if (next.index === ui.aim.index && isLegal(state, next)) { playHuman(next); return; }
    ui.aim = next;
    play('select');
    render();
    return;
  }
  if (ui.aim?.type === 'build') {
    const next = { ...ui.aim, cell }, why = whyIllegal(state, next);
    if (!why && ui.aim.cell === cell) { playHuman(next); return; }
    if (!why) ui.aim = next;
    play('select');
    render(why ?? '');
    return;
  }
  const active = ui.selected && myTurn() ? towerById(state, ui.selected) : null;
  let note = '';

  if (active && active.owner === state.current && cell !== active.cell && there?.owner !== state.current) {
    const action = there ? { type: 'attack', tower: active.id, target: there.id } : { type: 'redeploy', tower: active.id, cell };
    if (there && ui.aim?.target === there.id && isLegal(state, ui.aim)) { playHuman(ui.aim); return; }
    note = whyIllegal(state, action) ?? '';
    if (!note) {
      if (same(ui.aim, action)) { playHuman(action); return; }
      ui.aim = action;
      play('select');
      render();
      return;
    }
  }
  const again = there && there.id === ui.selected && !ui.aim;
  ui.selected = there && !again ? there.id : null;
  ui.cell = there ? null : ui.cell === cell ? null : cell;
  ui.aim = null;
  play('select');
  render(note);
}

function onHover(cell) {
  if (cell === null) { $('#status').textContent = defaultStatus(); return; }
  $('#status').textContent = view.describe(session.state, cell);
}

const defaultStatus = () => {
  if (session.over) return '';
  if (!myTurn()) return ui.busy ? 'Les autres maisons jouent.' : '';
  if (ui.aim?.type === 'build' && ui.aim.cell === null) return 'Choisissez où bâtir.';
  if (ui.aim) return ui.aim.type === 'dragon' ? 'Touchez de nouveau la ligne choisie pour confirmer.' : 'Touchez de nouveau la case pour confirmer.';
  return ui.selected && towerById(session.state, ui.selected)?.owner === session.state.current
    ? 'Case cerclée de blanc : se déplacer. Tour cerclée de rouge : attaquer.'
    : 'Choisissez une de vos tours.';
};

/** Ligne proposée d'emblée : celle qui touche le plus de tours ennemies. */
function bestDragon() {
  const { state } = session;
  const count = (a) => state.towers.filter((t) => t.owner !== state.current && lineCells(a.line, a.index).includes(t.cell)).length;
  return dragonActions(state).sort((a, b) => count(b) - count(a))[0];
}

/* ---------- Rendu ---------- */

function renderGuide(mine) {
  const step = session.setup.guided && !session.over ? guideStep({ state: session.state, selected: ui.selected, mine }) : null;
  $('#guide').hidden = !step;
  if (step) $('#guide-text').innerHTML = `<b>${step.title}</b>${step.text}`;
}


function renderBar() {
  const { state } = session;
  document.body.dataset.player = state.players[session.over ? state.winner : state.current].color;
  const phase = winterPhase(state), { starts } = WINTER_PACES[state.pace], next = starts.find((s) => s > state.round);
  document.body.dataset.winter = phase + 1;
  if (!state.modules.winter) {
    $('#season').innerHTML = `<p><b>Manche ${state.round}</b> sur ${RULES.roundLimit} au plus</p>`;
  }
  const end = starts[2] + 2, at = (n) => `${Math.min(100, ((n - 1) / (end - 1)) * 100)}%`;
  if (state.modules.winter) $('#season').innerHTML = `<p><b>Manche ${state.round}</b> ${[phase >= 0 && WINTER_PHASES[phase].name, next && `${phase < 0 ? WINTER_PHASES[0].name : WINTER_PHASES[phase + 1].name.toLowerCase()} dans ${next - state.round} manche${next - state.round > 1 ? 's' : ''}`].filter(Boolean).join(', ')}</p>
    <div class="track" aria-hidden="true"><i style="width:${at(state.round)}"></i>${starts.map((s, i) => `<span class="${state.round >= s ? 'past' : ''}" style="left:${at(s)}">${'<svg viewBox="-8 -8 16 16" width="14" height="14"><path d="M0,-7V7M-6,-3.500L6,3.500M6,-3.500L-6,3.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'.repeat(i + 1)}</span>`).join('')}</div>`;
  if (state.omen) {
    const left = state.omen.round - state.round;
    $('#season').innerHTML += `<p class="omen">${OMENS[state.omen.kind].name} ${left ? 'à la fin de la prochaine manche' : 'à la fin de cette manche'}</p>`;
  }
  if (state.modules.economy) {
    const left = RULES.gold.until - state.round;
    $('#season').innerHTML += `<p class="purse">${coinSvg(15)} ${left < 0 ? 'Caisses vides, plus de revenus' : left ? `Revenus jusqu'à la manche ${RULES.gold.until}` : 'Dernière manche avec des revenus'}</p>`;
  }
  // Avec l'or, on bâtit sans limite : il n'y a plus d'effectif de départ à compléter.
  const kit = state.modules.economy ? 0 : state.modules.winter ? RULES.towersByPlayers[state.players.length] : RULES.towersWithoutWinter;
  $('#players').innerHTML = state.players.map((p) => {
    const list = towersOf(state, p.id), life = list.reduce((sum, t) => sum + t.hp, 0), most = list.reduce((sum, t) => sum + maxHp(t), 0);
    const slots = Array.from({ length: Math.max(kit, list.length) }, (_, i) => {
      const t = list[i], share = t ? t.hp / maxHp(t) : 0;
      return `<li class="${t ? (share > 0.6 ? '' : share > 0.3 ? 'hurt' : 'dying') : 'lost'}">${towerSvg(t?.type ?? 'watch', p.color, 32)}<b>${t ? t.hp : '×'}</b><i style="--life:${share}"></i></li>`;
    }).join('');
    const label = p.alive ? `${list.length} ${kit ? 'tour' : 'construction'}${list.length > 1 ? 's' : ''}${kit ? ` sur ${kit}` : ''}, ${life} PV` : 'Hors de combat';
    return `<li class="p-${p.color}${p.id === state.current && !session.over ? ' active' : ''}${p.alive ? '' : ' out'}" ${p.id === state.current ? 'aria-current="true"' : ''}>
      <div class="name">${shieldSvg(p.color, 22)}<b>${esc(p.name).replace(/^Maison /, '<span class="house">Maison </span>')}</b>${p.kind === 'ai' ? '<small>IA</small>' : ''}${p.dragon && p.alive ? `<span class="fire" title="Dragon disponible">${flameSvg(15)}</span>` : ''}${p.alive && state.modules.economy ? `<span class="gold" title="Or, et revenu par tour">${coinSvg(17)}<b>${p.gold}</b><span class="sr"> or</span><em>+${incomeOf(state, p.id)}</em></span>` : ''}</div>
      <div class="force"><ul class="slots${list.length > 4 ? ' many' : ''}" aria-hidden="true">${slots}</ul><p class="life"><span class="sr">${label}</span><strong aria-hidden="true">${life}</strong><small aria-hidden="true">${p.alive ? `/${most} PV` : 'éliminé'}</small></p></div></li>`;
  }).join('');
  renderLog();
  $('#undo').disabled = !session.canUndo || ui.busy;
}

function renderLog() {
  let round = null, html = '';
  for (const line of [...session.log].reverse()) {
    if (line.round !== round) { round = line.round; html += `<li class="round">Manche ${round}</li>`; }
    html += `<li class="${line.strong ? 'strong' : ''}">${line.owner === null ? '<i class="flake"></i>' : shieldSvg(session.state.players[line.owner].color, 14)}<span>${esc(line.text)}</span></li>`;
  }
  $('#log').innerHTML = html || '<li class="empty">Rien à signaler pour l’instant.</li>';
}

function render(note = '') {
  const { state } = session, mine = myTurn();
  renderBar();
  $('#panel').classList.remove('waiting');
  $('#panel').innerHTML = session.over
    ? `<div class="prompt"><h2>${esc(state.players[state.winner].name)} l'emporte</h2><p>La partie s'achève à la manche ${state.round}.</p><button class="primary" data-do="results">Voir le classement</button></div>`
    : panelHtml({ state, selected: ui.selected, cell: ui.cell, aim: ui.aim, mine });

  renderGuide(mine);
  const tower = ui.selected ? towerById(state, ui.selected) : null;
  if (ui.aim?.type === 'dragon') {
    const cells = lineCells(ui.aim.line, ui.aim.index);
    view.mark({
      fire: cells,
      targets: state.towers.filter((t) => t.owner !== state.current && cells.includes(t.cell))
        .map((t) => ({ cell: t.cell, lethal: t.hp <= RULES.dragon.damage, label: t.hp <= RULES.dragon.damage ? 'Abat' : `−${RULES.dragon.damage}` })),
    });
  } else if (ui.aim?.type === 'build') {
    const { kind, cell } = ui.aim, cells = buildCells(state);
    const risk = (c) => { const piece = newPiece(state, kind, c); return dangerFor({ ...state, towers: [...state.towers, piece] }, piece); };
    view.mark({
      moves: cells, aim: cell, ghost: cell === null ? null : { cell, kind, color: state.players[state.current].color },
      risks: Object.fromEntries(cells.filter((c) => c !== cell).map((c) => [c, risk(c)])),
    });
  } else if (tower && mine && tower.owner === state.current) {
    const list = actionsFor(state, tower), moves = list.filter((a) => a.type === 'redeploy').map((a) => a.cell);
    const pushed = ui.aim?.type === 'push' ? towerById(state, ui.aim.target) : null, shove = pushed && forecastPush(state, tower, pushed);
    view.mark({
      push: shove && { from: tower.cell, at: pushed.cell, to: shove.result === 'crash' ? null : shove.to, fall: shove.result === 'fall' },
      risks: ui.aim?.target ? {} : Object.fromEntries(moves.map((c) => [c, dangerFor(state, tower, c)])),
      selected: tower.cell,
      moves,
      targets: list.filter((a) => a.type === 'attack').map((a) => {
        const target = towerById(state, a.target), r = modeResult(state, tower, target, ui.aim?.target === a.target ? ui.aim.type : 'attack');
        return { cell: target.cell, lethal: r.lethal, label: r.short };
      }),
      aim: ui.aim ? ui.aim.cell ?? towerById(state, ui.aim.target).cell : null,
    });
  } else {
    const own = mine ? towersOf(state, state.current) : [];
    view.mark({ selected: tower?.cell ?? ui.cell, alarm: own.filter((t) => dangerFor(state, t).lethal).map((t) => t.cell), movable: mine ? towersOf(state, state.current).map((t) => t.cell) : [] });
  }
  $('#status').textContent = note || defaultStatus();
  $('#status').classList.toggle('note', Boolean(note));
  keepInSight();
}

/** Sur mobile, le panneau recouvre le bas de l'écran : la case concernée doit rester visible au-dessus. */
function keepInSight() {
  if (innerWidth >= 820 || !myTurn()) return;
  const { state } = session, target = ui.aim?.target && towerById(state, ui.aim.target), tower = ui.selected && towerById(state, ui.selected);
  const shove = ui.aim?.type === 'push' ? forecastPush(state, tower, target) : null;
  const cells = [target?.cell ?? ui.aim?.cell ?? tower?.cell ?? ui.cell, shove?.to, shove?.bumped && towerById(state, shove.bumped.id).cell];
  const bottoms = cells.filter(Number.isInteger).map((c) => $(`#board [data-cell="${c}"]`).getBoundingClientRect().bottom);
  if (!bottoms.length) return;
  const hidden = Math.max(...bottoms) + 12 - $('#panel').getBoundingClientRect().top;
  if (hidden > 0) scrollBy({ top: hidden, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

function celebrate() {
  const { state } = session, rank = [...state.players].sort((a, b) => a.rank - b.rank), best = rank[0];
  play('victory');
  $('#victory').innerHTML = `<div class="crest p-${best.color}">${shieldSvg(best.color, 92)}</div><h2>${esc(best.name)} l'emporte</h2>
    <p>${state.byCount ? 'Le plus de tours debout' : 'Dernière maison debout'}, à la manche ${state.round}.</p>
    <table><thead><tr><th>Rang</th><th>Maison</th><th>Dégâts</th><th>Tours abattues</th></tr></thead><tbody>${rank.map((p) =>
      `<tr><td>${p.rank}</td><td>${shieldSvg(p.color, 15)} ${esc(p.name)}</td><td>${p.damage}</td><td>${p.kills}</td></tr>`).join('')}</tbody></table>
    <div class="row"><button class="primary" data-again="new">Rejouer, autre plateau</button><button data-again="same">Même plateau</button><button data-again="setup">Changer les réglages</button></div>`;
  $('#victory').showModal();
}

/* ---------- Câblage ---------- */

function again(mode) {
  if (mode === 'setup') { Session.forget(); toSetup(); return; }
  const seed = mode === 'new' ? randomSeed() : session.setup.seed;
  begin(new Session({ ...session.setup, seed, guided: false }));
}

function bindGame() {
  $('#panel').addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const tower = ui.selected;
    switch (b.dataset.do) {
      case 'confirm': playHuman(ui.aim); break;
      case 'cancel': ui.aim = null; render(); break;
      case 'aim': ui.aim = { type: 'attack', tower, target: b.dataset.target }; play('select'); render(); $('[data-do=confirm]')?.focus(); break;
      case 'mode': ui.aim = { ...ui.aim, type: b.dataset.mode }; play('select'); render(); $(`[data-mode=${b.dataset.mode}]`)?.focus(); break;
      case 'build': ui.aim = { type: 'build', kind: b.dataset.kind, cell: b.dataset.cell === undefined ? null : Number(b.dataset.cell) }; play('select'); render(); break;
      case 'dragon': ui.aim = bestDragon(); play('select'); render(); break;
      case 'line': ui.aim = { ...ui.aim, line: b.dataset.line }; render(); break;
      case 'consolidate': playHuman({ type: 'consolidate', tower }); break;
      case 'upgrade': playHuman({ type: 'upgrade', tower, to: b.dataset.to }); break;
      case 'results': $('#victory').showModal(); break;
    }
  });
  $('#home').addEventListener('click', toSetup);
  $('#guide-close').addEventListener('click', () => { session.setup = { ...session.setup, guided: false }; session.save(); if (!ui.busy) render(); else $('#guide').hidden = true; });
  $('#undo').addEventListener('click', () => {
    if (ui.busy || !session.canUndo) return;
    session.undo();
    ui = { selected: null, cell: null, aim: null, busy: false };
    view.sync(session.state);
    render('Dernier coup annulé.');
  });
  $('#victory').addEventListener('click', (e) => { const b = e.target.closest('[data-again]'); if (b) again(b.dataset.again); });
  $('#restart').addEventListener('click', () => (session.over || !session.log.length ? again('new') : $('#confirm').showModal()));
  $('#confirm').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $('#confirm').close();
    if (b.dataset.again) again(b.dataset.again);
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !session || $('dialog[open]') || $('#game').hidden) return;
    if (ui.aim) ui.aim = null; else { ui.selected = null; ui.cell = null; }
    if (!ui.busy) render();
  });
}

function bindCommon() {
  $$('[data-rules]').forEach((b) => b.addEventListener('click', () => { $('#rules-body').innerHTML = rulesHtml($('#game').hidden ? setup : session.state); $('#rules').showModal(); $('#rules-body').scrollTop = 0; }));
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }));
  const label = () => { $('#sound').textContent = isMuted() ? 'Muet' : 'Son'; $('#sound').setAttribute('aria-pressed', String(!isMuted())); };
  $('#sound').addEventListener('click', () => { toggleMuted(); label(); play('select'); });
  label();
  $('#sky').innerHTML = backdrop() + `<div class="flakes">${Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--d:${7 + (i % 7)}s;--w:${-(i * 1.7) % 13}s;--s:${3 + (i % 4)}px"></i>`).join('')}</div>`;
}

bindCommon();
bindSetup();
bindGame();
const saved = Session.resume();
if (saved) begin(saved); else toSetup();
