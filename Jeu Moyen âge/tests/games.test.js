import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/core/generator.js';
import { applyAction } from '../src/core/engine.js';
import { legalActions } from '../src/core/actions.js';
import { chooseAction } from '../src/ai/ai.js';
import { createRng } from '../src/core/rng.js';
import { MODULES, PRESETS, RULES, TOWERS } from '../src/core/config.js';
import { VOID } from '../src/core/ground.js';
import { isMarket, maxHp } from '../src/core/stats.js';

const seats = (n) => Array.from({ length: n }, () => ({ kind: 'ai' }));

/** Invariants qui doivent tenir après chaque coup. */
function check(state) {
  const cells = state.towers.map((t) => t.cell);
  assert.equal(new Set(cells).size, cells.length, 'deux tours sur une case');
  for (const t of state.towers) {
    assert.ok(t.hp > 0 && t.hp <= maxHp(t), `PV hors bornes : ${t.hp}`);
    assert.ok(t.rampart >= 0 && t.rampart <= RULES.maxRampart);
    assert.ok(t.cell >= 0 && t.cell < 25);
    if (state.ground) assert.ok(state.ground[t.cell] !== VOID, 'une tour sur un gouffre');
  }
  for (const p of state.players) {
    assert.equal(p.alive, state.towers.some((t) => t.owner === p.id && !isMarket(t)));
    if (state.modules.economy) assert.ok(Number.isInteger(p.gold) && p.gold >= 0, `or invalide : ${p.gold}`);
  }
  if (state.winner === null) assert.ok(state.players[state.current].alive);
}

for (const count of [2, 3, 4]) {
  test(`${count} joueurs : dotations égales et plateau reproductible`, () => {
    for (let seed = 1; seed <= 15; seed++) {
      const game = createGame({ seed, players: seats(count) });
      check(game);
      const kit = (p) => game.towers.filter((t) => t.owner === p).map((t) => t.type).sort().join();
      for (let p = 0; p < count; p++) {
        assert.equal(kit(p), kit(0));
        assert.equal(game.towers.filter((t) => t.owner === p).length, RULES.towersByPlayers[count]);
      }
      assert.deepEqual(game, createGame({ seed, players: seats(count) }));
    }
  });

  test(`${count} joueurs : 120 parties au hasard se terminent sans état invalide`, () => {
    for (let seed = 1; seed <= 120; seed++) {
      const rng = createRng(seed);
      const pace = ['short', 'normal', 'long'][seed % 3], density = ['low', 'normal', 'high'][seed % 3];
      let state = createGame({ seed: seed % 12, players: seats(count), pace, density });
      while (state.winner === null) {
        state = applyAction(state, rng.pick(legalActions(state))).state;
        check(state);
        assert.ok(state.turn < 600, 'partie sans fin');
      }
      assert.deepEqual(state.players.map((p) => p.rank).sort(), Array.from({ length: count }, (_, i) => i + 1));
    }
  });
}

test('à 2 et 4 joueurs, le plateau est parfaitement symétrique', () => {
  const turn = { 2: (c) => 24 - c, 4: (c) => (c % 5) * 5 + 4 - Math.floor(c / 5) };
  for (const count of [2, 4]) {
    for (let seed = 1; seed <= 20; seed++) {
      const g = createGame({ seed, players: seats(count) });
      g.terrain.forEach((t, c) => assert.equal(t, g.terrain[turn[count](c)]));
      for (const t of g.towers) {
        const twin = g.towers.find((x) => x.cell === turn[count](t.cell));
        assert.equal(twin?.type, t.type);
      }
    }
  }
});

test("l'IA joue des coups légaux à tous les niveaux", () => {
  for (const level of ['squire', 'knight', 'lord']) {
    const rng = createRng(4);
    let state = createGame({ seed: 4, players: seats(3) });
    for (let i = 0; i < 12 && state.winner === null; i++) state = applyAction(state, chooseAction(state, level, rng.next)).state;
    check(state);
  }
});

test('les données des tours sont cohérentes', () => {
  for (const type of Object.values(TOWERS)) for (const to of type.to) assert.equal(TOWERS[to].level, type.level + 1);
});

test('toutes les combinaisons d’options donnent des parties valides et finies', () => {
  const keys = Object.keys(MODULES);
  for (let mask = 0; mask < 2 ** keys.length; mask++) {
    const modules = Object.fromEntries(keys.map((k, i) => [k, Boolean(mask & (1 << i))]));
    const rng = createRng(mask);
    let state = createGame({ seed: mask, players: seats(2 + (mask % 3)), modules });
    while (state.winner === null) {
      state = applyAction(state, rng.pick(legalActions(state))).state;
      check(state);
      assert.ok(state.turn < 600, `partie sans fin : ${JSON.stringify(modules)}`);
    }
  }
});
