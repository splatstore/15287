import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, TOWERS, RULES, WINTER_PACES } from '../src/core/config.js';
import { applyAction, winterDamage } from '../src/core/engine.js';
import { actionsFor, isLegal, legalActions, whyIllegal } from '../src/core/actions.js';
import { attackOf, consolidationOf, defenseOf, forecastAttack, priceOf, towerById } from '../src/core/stats.js';
import { cellAt, zoneOf } from '../src/core/board.js';
import { CRACKED, DOOMED, VOID } from '../src/core/ground.js';
import { dangerFor } from '../src/core/threat.js';
import { createGame } from '../src/core/generator.js';

/** Position écrite à la main : prairie partout, sauf terrains précisés. */
function scene(towers, { terrain = {}, players = 2, ...rest } = {}) {
  const land = Array(25).fill('plain');
  for (const [cell, kind] of Object.entries(terrain)) land[cell] = kind;
  return {
    version: 1, seed: 0, pace: 'normal', density: 'normal', modules: PRESETS.expert.modules, terrain: land,
    towers: towers.map(([owner, row, col, type = 'watch', extra = {}], i) => ({
      id: `t${i}`, owner, cell: cellAt(row, col), type, hp: TOWERS[type].hp, rampart: 0, veteran: false, momentum: false, ...extra,
    })),
    players: Array.from({ length: players }, (_, id) => ({ id, name: `J${id}`, alive: true, rank: null, eliminatedAt: null, damage: 0, kills: 0, gold: 20 })),
    current: 0, round: 1, turn: 1, winner: null, ...rest,
  };
}
const attack = { type: 'attack', tower: 't0', target: 't1' };

test('un assaut simple retire attaque − défense', () => {
  const { state } = applyAction(scene([[0, 1, 1], [1, 1, 2]]), attack);
  assert.equal(towerById(state, 't1').hp, 10 - (5 - 1));
  assert.equal(state.current, 1);
});

test("l'état d'entrée n'est jamais modifié", () => {
  const before = scene([[0, 1, 1], [1, 1, 2]]);
  const copy = structuredClone(before);
  for (const a of legalActions(before)) applyAction(before, a);
  assert.deepEqual(before, copy);
});

test('la portée est respectée, diagonales comprises', () => {
  assert.ok(isLegal(scene([[0, 1, 1], [1, 2, 2]]), attack));
  assert.match(whyIllegal(scene([[0, 1, 1], [1, 1, 3]]), attack), /portée/);
  assert.ok(isLegal(scene([[0, 1, 1, 'archers'], [1, 1, 3]]), attack));
});

test('la forêt protège des tirs à distance, pas du corps à corps', () => {
  const terrain = { [cellAt(1, 3)]: 'forest' };
  assert.match(whyIllegal(scene([[0, 1, 1, 'archers'], [1, 1, 3]], { terrain }), attack), /forêt/);
  assert.ok(isLegal(scene([[0, 1, 2, 'archers'], [1, 1, 3]], { terrain }), attack));
});

test('les remparts absorbent, sauf face aux engins de siège', () => {
  const foe = [1, 1, 2, 'watch', { rampart: 3 }];
  const a = forecastAttack(scene([[0, 1, 1], foe]), ...scene([[0, 1, 1], foe]).towers);
  assert.deepEqual([a.absorbed, a.hpLoss], [3, 1]);
  const s = scene([[0, 1, 1, 'siege'], foe]);
  const b = forecastAttack(s, ...s.towers);
  assert.deepEqual([b.absorbed, b.hpLoss], [0, 7]);
});

test('la riposte ne joue qu’au contact et seulement si la cible survit', () => {
  const near = applyAction(scene([[0, 1, 1], [1, 1, 2, 'fortress']]), attack).state;
  assert.equal(towerById(near, 't0').hp, 10 - TOWERS.fortress.traits.riposte);
  const far = applyAction(scene([[0, 1, 1, 'archers'], [1, 1, 3, 'fortress']]), attack).state;
  assert.equal(towerById(far, 't0').hp, TOWERS.archers.hp);
  const dead = applyAction(scene([[0, 1, 1], [1, 1, 2, 'fortress', { hp: 1 }], [1, 4, 4]]), attack).state;
  assert.equal(towerById(dead, 't0').hp, 10);
});

test('la riposte peut éliminer le dernier attaquant', () => {
  const { state } = applyAction(scene([[0, 1, 1, 'watch', { hp: 1 }], [1, 1, 2, 'keep']]), attack);
  assert.equal(state.winner, 1);
});

test('encerclement, muraille et auras', () => {
  const s = scene([[0, 1, 1], [1, 1, 2], [0, 2, 1], [0, 2, 3], [0, 0, 1]]);
  assert.equal(attackOf(s, s.towers[0], s.towers[1]).total, 5 + RULES.maxFlank);
  assert.equal(defenseOf(s, s.towers[0]).total, 1 + RULES.wallBonus);
  const diagonal = scene([[0, 1, 1], [0, 2, 2]]);
  assert.equal(defenseOf(diagonal, diagonal.towers[0]).total, 1);
  const aura = scene([[0, 1, 1], [0, 2, 0, 'fortress'], [0, 0, 2, 'circle']]);
  assert.equal(defenseOf(aura, aura.towers[0]).total, 2);
  assert.equal(attackOf(aura, aura.towers[0]).total, 6);
});

test('terrains et zones modifient les caractéristiques', () => {
  assert.deepEqual([zoneOf(0), zoneOf(2), zoneOf(6), zoneOf(12)], ['corner', 'edge', 'inner', 'center']);
  const s = scene([[0, 0, 0], [0, 2, 2], [0, 1, 3]], { terrain: { 0: 'hill', [cellAt(1, 3)]: 'marsh' } });
  assert.deepEqual(s.towers.map((t) => attackOf(s, t).total), [5, 6, 5]);
  assert.deepEqual(s.towers.map((t) => defenseOf(s, t).total), [2, 0, 0]);
});

test('le grand trébuchet éclabousse les tours accolées à la cible', () => {
  const s = scene([[0, 2, 1, 'trebuchet'], [1, 2, 2], [1, 2, 3], [1, 1, 3], [0, 1, 2]]);
  const { state } = applyAction(s, attack);
  assert.equal(towerById(state, 't2').hp, 8);
  assert.equal(towerById(state, 't3').hp, 10, 'une diagonale n’est pas accolée');
  assert.equal(towerById(state, 't4').hp, 10, 'les alliés sont épargnés');
});

test('consolider respecte les plafonds et refuse l’inutile', () => {
  const s = scene([[0, 1, 1, 'watch', { hp: 9, rampart: 2 }], [1, 4, 4]]);
  assert.deepEqual(consolidationOf(s, s.towers[0]), { heal: 1, rampart: 1 });
  const full = scene([[0, 1, 1, 'watch', { rampart: RULES.maxRampart }], [1, 4, 4]]);
  assert.match(whyIllegal(full, { type: 'consolidate', tower: 't0' }), /intacte/);
});

test('évoluer : niveau 3 réservé aux vétérans, PV manquants conservés', () => {
  const s = scene([[0, 1, 1, 'watch', { hp: 6 }], [1, 4, 4]]);
  const { state } = applyAction(s, { type: 'upgrade', tower: 't0', to: 'keep' });
  assert.equal(towerById(state, 't0').hp, 6 + TOWERS.keep.hp - TOWERS.watch.hp);
  const up = { type: 'upgrade', tower: 't0', to: 'fortress' };
  assert.match(whyIllegal(scene([[0, 1, 1, 'keep'], [1, 4, 4]]), up), /combattu/);
  assert.ok(isLegal(scene([[0, 1, 1, 'keep', { veteran: true }], [1, 4, 4]]), up));
  assert.ok(whyIllegal(s, up), 'on ne saute pas de niveau');
});

test('se redéployer : une case libre, élan au tour suivant seulement', () => {
  const s = scene([[0, 1, 1], [1, 4, 4], [0, 1, 2]]);
  const go = (cell) => ({ type: 'redeploy', tower: 't0', cell });
  assert.ok(whyIllegal(s, go(cellAt(1, 2))));
  assert.ok(whyIllegal(s, go(cellAt(1, 3))));
  assert.ok(whyIllegal(s, go(-1)));
  let { state } = applyAction(s, go(cellAt(2, 2)));
  assert.equal(attackOf(state, towerById(state, 't0')).total, 5 + 1 + RULES.momentum);
  state = applyAction(state, { type: 'consolidate', tower: 't1' }).state;
  state = applyAction(state, { type: 'consolidate', tower: 't2' }).state;
  assert.equal(towerById(state, 't0').momentum, false);
  assert.match(whyIllegal(scene([[0, 1, 1, 'fortress'], [1, 4, 4]]), go(cellAt(0, 0))), /massive/);
});

test("on ne joue que ses tours, et rien après la victoire", () => {
  const s = scene([[0, 1, 1], [1, 1, 2]]);
  assert.match(whyIllegal(s, { type: 'consolidate', tower: 't1' }), /votre tour/);
  assert.throws(() => applyAction(s, { type: 'attack', tower: 't1', target: 't0' }));
  assert.throws(() => applyAction(s, { type: 'pass' }), /possible/);
  assert.throws(() => applyAction(s, { type: 'triche', tower: 't0' }));
  const { state } = applyAction(scene([[0, 1, 1], [1, 1, 2, 'watch', { hp: 1 }]]), attack);
  assert.equal(state.winner, 0);
  assert.deepEqual(legalActions(state), []);
});

test('à plusieurs, un joueur éliminé est sauté et classé', () => {
  const s = scene([[0, 1, 1], [1, 1, 2, 'watch', { hp: 1 }], [2, 4, 4]], { players: 3 });
  const { state, events } = applyAction(s, attack);
  assert.equal(state.players[1].rank, 3);
  assert.equal(state.current, 2);
  assert.ok(events.some((e) => e.type === 'eliminate' && e.player === 1));
});

test("l'hiver frappe en fin de manche selon la zone, et laisse toujours un vainqueur", () => {
  const round = WINTER_PACES.normal.starts[0];
  const s = scene([[0, 0, 0], [1, 2, 1]], { round, current: 1 });
  assert.equal(winterDamage(s, 0), 2);
  const { state } = applyAction(s, { type: 'consolidate', tower: 't1' });
  assert.equal(towerById(state, 't0').hp, 8);
  assert.equal(towerById(state, 't1').hp, 10);

  const end = scene([[0, 0, 0, 'watch', { hp: 1 }], [1, 4, 4, 'watch', { hp: 1, rampart: 3 }]], { round: 30, current: 1 });
  const out = applyAction(end, { type: 'redeploy', tower: 't1', cell: cellAt(4, 3) });
  assert.notEqual(out.state.winner, null);
  assert.equal(out.state.towers.length, 1);
});

test('actionsFor ne propose que des coups acceptés par le moteur', () => {
  const s = scene([[0, 2, 2, 'archers', { veteran: true }], [1, 2, 4], [1, 1, 1], [0, 3, 3]]);
  const list = actionsFor(s, s.towers[0]);
  assert.ok(list.some((a) => a.type === 'attack') && list.some((a) => a.to === 'falcons'));
  for (const a of list) assert.doesNotThrow(() => applyAction(s, a));
});

const simple = PRESETS.discovery.modules;

test('mode découverte : ni bonus de place, ni entraide, ni remparts, ni élan', () => {
  const s = scene([[0, 2, 2], [1, 2, 3], [0, 1, 2], [0, 1, 3]], { modules: simple });
  assert.equal(forecastAttack(s, s.towers[0], s.towers[1]).damage, 4);
  assert.equal(defenseOf(s, s.towers[0]).total, 1);
  assert.ok(whyIllegal(s, { type: 'consolidate', tower: 't0' }), 'réparer une tour intacte ne sert à rien');
  const { state } = applyAction(s, { type: 'upgrade', tower: 't0', to: 'bastion' });
  assert.equal(towerById(state, 't0').momentum, false);
});

test('mode découverte : une seule évolution par niveau, sans condition', () => {
  const ups = (type) => { const s = scene([[0, 1, 1, type], [1, 4, 4]], { modules: simple }); return actionsFor(s, s.towers[0]).filter((a) => a.type === 'upgrade').map((a) => a.to); };
  assert.deepEqual([ups('watch'), ups('bastion'), ups('castle')], [['bastion'], ['castle'], []]);
});

test("sans hiver, on ne recule pas et on ne répare qu'une fois", () => {
  const s = scene([[0, 2, 2, 'watch', { hp: 2 }], [1, 2, 4]], { modules: simple });
  const go = (r, c) => whyIllegal(s, { type: 'redeploy', tower: 't0', cell: cellAt(r, c) });
  assert.match(go(2, 1), /recule/);
  assert.equal(go(2, 3), null);
  let { state } = applyAction(s, { type: 'consolidate', tower: 't0' });
  assert.equal(towerById(state, 't0').hp, 2 + RULES.simpleRepair);
  state = applyAction(state, { type: 'upgrade', tower: 't1', to: 'bastion' }).state;
  assert.match(whyIllegal(state, { type: 'consolidate', tower: 't0' }), /déjà/);
});

test('sans hiver, la dernière manche donne la victoire à qui a le plus de tours', () => {
  const s = scene([[0, 0, 0], [0, 0, 1], [1, 4, 4]], { modules: simple, round: RULES.roundLimit, current: 1 });
  const { state } = applyAction(s, { type: 'upgrade', tower: 't2', to: 'bastion' });
  assert.equal(state.winner, 0);
  assert.deepEqual(state.players.map((p) => p.rank), [1, 2]);
});

const magic = { ...simple, powers: true, events: true };
const withDragons = (s) => { s.players.forEach((p) => { p.dragon = true; }); return s; };

test('le dragon brûle les ennemis de toute une ligne, une seule fois', () => {
  const s = withDragons(scene([[0, 1, 1], [1, 1, 3], [1, 1, 4, 'watch', { hp: 3 }], [1, 4, 0]], { modules: magic, round: 3 }));
  const burn = { type: 'dragon', line: 'row', index: 1 };
  const { state } = applyAction(s, burn);
  assert.equal(towerById(state, 't0').hp, 10, 'ses propres tours sont épargnées');
  assert.equal(towerById(state, 't1').hp, 10 - RULES.dragon.damage);
  assert.equal(towerById(state, 't2'), null);
  assert.equal(state.players[0].dragon, false);
  assert.match(whyIllegal({ ...state, current: 0 }, burn), /déjà/);
  assert.match(whyIllegal(s, { ...burn, index: 0 }), /Aucune/);
  assert.ok(whyIllegal(s, { ...burn, index: 9 }) && whyIllegal(s, { ...burn, line: 'x' }));
  assert.match(whyIllegal({ ...s, round: 2 }, burn), /manche 3/);
  assert.ok(whyIllegal({ ...s, modules: simple }, burn));
});

test('une catastrophe est annoncée, laisse fuir, puis frappe tout le monde', () => {
  let s = scene([[0, 0, 0], [1, 4, 4]], { modules: magic, round: RULES.omen.first - 1, current: 1 });
  s = applyAction(s, { type: 'upgrade', tower: 't1', to: 'bastion' }).state;
  assert.equal(s.omen.round, RULES.omen.first + 1);
  const threatened = { ...s, round: s.omen.round, current: 1, omen: { kind: 'storm', cells: [0, 24], round: s.omen.round } };
  assert.ok(isLegal(threatened, { type: 'redeploy', tower: 't1', cell: cellAt(4, 3) }), 'on peut fuir de côté');
  const stay = applyAction(threatened, { type: 'upgrade', tower: 't1', to: 'castle' }).state;
  assert.equal(towerById(stay, 't0').hp, 10 - RULES.omen.damage);
  assert.equal(towerById(stay, 't1').hp, TOWERS.castle.hp - RULES.omen.damage);
  assert.equal(stay.omen, null);
  const flee = applyAction(threatened, { type: 'redeploy', tower: 't1', cell: cellAt(3, 3) }).state;
  assert.equal(towerById(flee, 't1').hp, TOWERS.bastion.hp);
});

/* ---------- Terre dévastée et manœuvres ---------- */

const wild = { ...simple, scars: true, maneuvers: true };
/** Position avec un sol abîmé : `ground` associe une case à son cran. */
const scarred = (towers, ground = {}, more = {}) => scene(towers, {
  modules: wild, ground: Array.from({ length: 25 }, (_, c) => ground[c] ?? 0), groundBy: Array(25).fill(null), ...more,
});
const push = { type: 'push', tower: 't0', target: 't1' }, assault = { type: 'assault', tower: 't0', target: 't1' };

test('chaque coup abîme le sol, qui s’effondre quand sa tour le quitte', () => {
  const c = cellAt(1, 2), base = [[0, 1, 1], [1, 1, 2], [1, 4, 4]];
  assert.equal(applyAction(scarred(base), attack).state.ground[c], 1);
  const doomed = applyAction(scarred(base, { [c]: 2 }), attack);
  assert.equal(doomed.state.ground[c], DOOMED, 'la tour retient encore la case');
  const falls = applyAction(scarred([[0, 1, 1], [1, 1, 2, 'watch', { hp: 1 }], [1, 4, 4]], { [c]: 1 }), attack);
  assert.equal(falls.state.ground[c], VOID);
  assert.ok(falls.events.some((e) => e.type === 'ground' && e.cells.some((x) => x.cell === c && x.level === VOID)));
  assert.match(whyIllegal({ ...falls.state, current: 0 }, { type: 'redeploy', tower: 't0', cell: c }), /gouffre/);
});

test('un sol fissuré coûte un point de défense', () => {
  const s = scarred([[0, 1, 1], [1, 1, 2]], { [cellAt(1, 2)]: 2 });
  assert.equal(defenseOf(s, s.towers[1]).total, TOWERS.watch.def - 1);
});

test('l’assaut frappe plus fort et coûte des PV', () => {
  const s = scarred([[0, 1, 1], [1, 1, 2]]);
  const { state } = applyAction(s, assault);
  assert.equal(towerById(state, 't1').hp, 10 - 4 - RULES.assault.bonus);
  assert.equal(towerById(state, 't0').hp, 10 - RULES.assault.cost);
  assert.match(whyIllegal(scarred([[0, 1, 1, 'watch', { hp: RULES.assault.cost }], [1, 1, 2]]), assault), /Trop peu/);
  assert.ok(whyIllegal(scarred([[0, 1, 1, 'archers'], [1, 1, 3]]), assault));
  assert.ok(whyIllegal({ ...s, modules: simple }, assault));
});

test('repousser : recul, choc contre un obstacle ou chute', () => {
  const moved = applyAction(scarred([[0, 1, 1], [1, 1, 2]]), push).state;
  assert.equal(towerById(moved, 't1').cell, cellAt(1, 3));
  assert.equal(towerById(moved, 't1').hp, 10 - RULES.push.damage);

  const edge = applyAction(scarred([[0, 1, 1], [1, 0, 1]]), push).state;
  assert.equal(towerById(edge, 't1').cell, cellAt(0, 1));
  assert.equal(towerById(edge, 't1').hp, 10 - RULES.push.damage - RULES.push.crash);

  const domino = applyAction(scarred([[0, 1, 1], [1, 1, 2], [1, 1, 3]]), push).state;
  assert.equal(towerById(domino, 't2').hp, 10 - RULES.push.crash);

  const fall = applyAction(scarred([[0, 1, 1], [1, 2, 2], [1, 0, 0]], { [cellAt(3, 3)]: VOID }), push);
  assert.equal(towerById(fall.state, 't1'), null);
  assert.equal(fall.state.players[0].kills, 1);
  assert.equal(fall.events.find((e) => e.type === 'destroy').cause, 'fall');

  assert.match(whyIllegal(scarred([[0, 1, 1], [1, 1, 2, 'bastion']]), push), /lourde/);
});

test('le plateau n’est jamais coupé en deux', () => {
  const wall = Object.fromEntries([0, 1, 2, 3].map((r) => [cellAt(r, 2), VOID]));
  const s = scarred([[0, 4, 1], [1, 4, 2, 'watch', { hp: 1 }], [1, 0, 4]], { ...wall, [cellAt(4, 2)]: 2 });
  assert.equal(applyAction(s, attack).state.ground[cellAt(4, 2)], CRACKED);
});

test('le météore creuse un gouffre en son cœur', () => {
  const heart = cellAt(3, 1), omen = { kind: 'meteor', cells: [heart, cellAt(2, 1), cellAt(4, 1), cellAt(3, 0), cellAt(3, 2)], round: 4 };
  const s = scarred([[0, 0, 0], [1, 0, 4]], {}, { round: 4, current: 1, omen });
  const { state } = applyAction(s, { type: 'upgrade', tower: 't1', to: 'bastion' });
  assert.equal(state.ground[heart], VOID);
  assert.equal(state.ground[cellAt(2, 1)], 1);
});

test('le danger annoncé tient compte des chutes et de chaque adversaire', () => {
  const s = scarred([[0, 2, 2], [1, 2, 1], [2, 2, 3]], {}, { players: 3 });
  assert.equal(dangerFor(s, s.towers[0]).damage, 2 * (4 + RULES.assault.bonus));
  assert.ok(dangerFor(s, s.towers[0]).lethal);
  assert.equal(dangerFor(s, s.towers[0], cellAt(4, 4)).damage, 0);
  const brink = scarred([[0, 2, 2], [1, 2, 1]], { [cellAt(2, 3)]: VOID });
  assert.ok(dangerFor(brink, brink.towers[0]).fall);
});

/* ---------- Or et commerces ---------- */

const trade = { ...simple, scars: false, economy: true };
const rich = (towers, gold, more = {}) => {
  const s = scene(towers, { modules: trade, ...more });
  s.players.forEach((p) => { p.gold = gold; });
  return s;
};

test('bâtir se paie, à côté de ses tours, et coûte de plus en plus cher', () => {
  const s = rich([[0, 1, 1], [1, 4, 4]], 20), G = RULES.gold;
  const build = (cell, kind = 'watch') => ({ type: 'build', kind, cell });
  assert.match(whyIllegal(s, build(cellAt(3, 3))), /à côté/);
  assert.match(whyIllegal(s, build(cellAt(1, 1))), /occupée/);
  const { state } = applyAction(s, build(cellAt(1, 2)));
  assert.equal(state.players[0].gold, 20 - G.build.watch);
  const born = state.towers.find((t) => t.cell === cellAt(1, 2));
  assert.deepEqual([born.owner, born.type, born.hp], [0, 'watch', TOWERS.watch.hp]);
  assert.equal(priceOf({ ...state, current: 0 }, build(0)), G.build.watch + G.step);
  assert.equal(priceOf({ ...state, current: 0 }, build(0, 'market')), G.build.market);
  assert.equal(priceOf({ ...state, current: 1 }, build(0)), G.build.watch, 'la hausse est propre à chaque joueur');
});

test('sans assez d’or, on ne peut qu’attaquer et se déplacer', () => {
  const s = rich([[0, 1, 1, 'watch', { hp: 4 }], [1, 1, 2], [1, 4, 4]], 0);
  assert.deepEqual([...new Set(legalActions(s).map((a) => a.type))].sort(), ['attack', 'redeploy'].filter((t) => legalActions(s).some((a) => a.type === t)));
  assert.match(whyIllegal(s, { type: 'consolidate', tower: 't0' }), /manque/);
  assert.match(whyIllegal(s, { type: 'upgrade', tower: 't0', to: 'bastion' }), /manque/);
  assert.equal(applyAction(s, attack).state.players[0].gold, 0);
});

test('réparer et améliorer se paient, sans limite de nombre', () => {
  const s = rich([[0, 1, 1, 'watch', { hp: 2, repaired: true }], [1, 4, 4]], 10);
  assert.equal(applyAction(s, { type: 'consolidate', tower: 't0' }).state.players[0].gold, 10 - RULES.gold.repair);
  assert.equal(applyAction(s, { type: 'upgrade', tower: 't0', to: 'bastion' }).state.players[0].gold, 10 - RULES.gold.upgrade[2]);
});

test('les marchés rapportent jusqu’à la fin des revenus', () => {
  const towers = [[0, 0, 0], [1, 4, 4], [1, 4, 3, 'market'], [1, 3, 4, 'market']];
  const step = (round) => applyAction(rich(towers, 0, { round }), { type: 'redeploy', tower: 't0', cell: cellAt(1, 1) }).state.players[1].gold;
  assert.equal(step(2), RULES.gold.base + 2 * TOWERS.market.traits.income);
  assert.equal(step(RULES.gold.until + 1), 0);
});

test('un marché ne combat pas et ne sauve pas son propriétaire', () => {
  const s = rich([[0, 1, 1], [1, 1, 2, 'watch', { hp: 1 }], [1, 4, 4, 'market']], 0);
  assert.deepEqual(actionsFor({ ...s, current: 1 }, s.towers[2]), []);
  const { state, events } = applyAction(s, attack);
  assert.equal(state.winner, 0);
  assert.equal(state.towers.length, 1);
  assert.ok(events.some((e) => e.type === 'loot' && e.amount === RULES.gold.loot));
});

test('détruire un marché rapporte de l’or mais ne compte pas comme une tour abattue', () => {
  const s = rich([[0, 1, 1], [1, 1, 2, 'market', { hp: 2 }], [1, 4, 4]], 0);
  const { state } = applyAction(s, attack);
  assert.deepEqual([state.players[0].gold, state.players[0].kills, state.winner], [RULES.gold.loot, 0, null]);
});

test('sans l’option, il n’est pas question d’or', () => {
  const s = createGame({ seed: 3, modules: simple, players: [{}, {}] });
  assert.equal(s.players[0].gold, undefined);
  assert.ok(whyIllegal(s, { type: 'build', kind: 'watch', cell: 12 }));
});
