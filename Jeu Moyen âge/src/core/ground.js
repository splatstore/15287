import { ALL_CELLS, NEIGHBORS } from './board.js';
import { RULES } from './config.js';

/**
 * Terre dévastée : chaque case retient les coups reçus.
 *   0 intacte   1 marquée   2 fissurée   3 minée (ne tient que par la tour posée dessus)   4 gouffre
 * Règle de sûreté : une case ne s'effondre jamais si cela coupait le plateau en deux.
 */
const INTACT = 0;
export const CRACKED = 2;
export const DOOMED = 3;
export const VOID = 4;

export const groundAt = (state, cell) => (state.modules.scars && state.ground ? state.ground[cell] : INTACT);
export const isVoid = (state, cell) => groundAt(state, cell) === VOID;

/** Abîme une case de `steps` crans. `cause` ne sert qu'au dessin. */
export function wear(state, cell, steps, cause) {
  if (!state.modules.scars || !state.ground || isVoid(state, cell)) return;
  state.ground[cell] = Math.min(DOOMED, state.ground[cell] + steps);
  state.groundBy[cell] = cause;
}

function staysWhole(state, without) {
  const land = ALL_CELLS.filter((c) => c !== without && !isVoid(state, c));
  if (land.length < RULES.scars.minLand) return false;
  const seen = new Set([land[0]]), queue = [land[0]];
  while (queue.length) for (const n of NEIGHBORS[queue.pop()]) {
    if (n !== without && !seen.has(n) && !isVoid(state, n)) { seen.add(n); queue.push(n); }
  }
  return seen.size === land.length;
}

/** Fait tomber les cases minées que plus aucune tour ne retient. */
export function collapse(state) {
  if (!state.modules.scars || !state.ground) return;
  for (const c of ALL_CELLS) {
    if (state.ground[c] !== DOOMED || state.towers.some((t) => t.cell === c)) continue;
    state.ground[c] = staysWhole(state, c) ? VOID : CRACKED;
  }
}

/** Distance de marche jusqu'à la tour ennemie la plus proche, en contournant les gouffres. */
export function marchToFoe(state, owner, from) {
  const goals = new Set(state.towers.filter((t) => t.owner !== owner).map((t) => t.cell));
  const seen = new Set([from]);
  let ring = [from], steps = 0;
  while (ring.length) {
    if (ring.some((c) => goals.has(c))) return steps;
    ring = ring.flatMap((c) => NEIGHBORS[c]).filter((c) => !seen.has(c) && !isVoid(state, c) && seen.add(c));
    steps += 1;
  }
  return Infinity;
}
