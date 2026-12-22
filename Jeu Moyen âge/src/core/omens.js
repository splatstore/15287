import { OMENS, RULES, SIZE } from './config.js';
import { ALL_CELLS, isAdjoining, lineCells } from './board.js';
import { createRng } from './rng.js';

/** Catastrophes annoncées : le tirage dépend du numéro du plateau et de la manche, donc reste reproductible. */

const DRAW = {
  storm: (rng) => rng.shuffle(ALL_CELLS).slice(0, 5).sort((a, b) => a - b),
  quake: (rng) => lineCells(rng.pick(['row', 'col']), rng.int(SIZE)),
  meteor: (rng) => { const c = rng.pick(ALL_CELLS); return [c, ...ALL_CELLS.filter((d) => isAdjoining(c, d))]; },
};

export const isOmenRound = (round) => round >= RULES.omen.first && (round - RULES.omen.first) % RULES.omen.every === 0;

/**
 * Tire une catastrophe. Parmi plusieurs tirages, on retient celui qui menace
 * les joueurs le plus également : l'événement bouscule, il ne désigne pas un perdant.
 */
export function drawOmen(state) {
  const rng = createRng(state.seed * 131 + state.round * 7919);
  const kind = rng.pick(Object.keys(OMENS));
  const alive = state.players.filter((p) => p.alive);
  let best = null;
  for (let i = 0; i < 14; i++) {
    const cells = DRAW[kind](rng);
    const hits = alive.map((p) => state.towers.filter((t) => t.owner === p.id && cells.includes(t.cell)).length);
    const score = (Math.max(...hits) - Math.min(...hits)) * 3 - Math.min(3, hits.reduce((a, b) => a + b, 0));
    if (!best || score < best.score) best = { score, cells };
  }
  return { kind, cells: best.cells, round: state.round + 1 };
}
