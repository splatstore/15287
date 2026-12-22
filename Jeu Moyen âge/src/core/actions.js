import { RULES, SIZE, TOWERS } from './config.js';
import { ALL_CELLS, NEIGHBORS, distance, lineCells } from './board.js';
import { isVoid, marchToFoe } from './ground.js';
import { aimObstacle, consolidationOf, evolutionsOf, isMarket, priceOf, towerAt, towerById, towersOf, typeOf, whyNoPush } from './stats.js';

/**
 * Une action est un simple objet sérialisable :
 *   { type: 'attack', tower, target }        attaquer
 *   { type: 'assault', tower, target }       attaquer plus fort, au contact, en y laissant des PV
 *   { type: 'push', tower, target }          repousser une tour voisine d'une case
 *   { type: 'consolidate', tower }           défendre : réparer et élever des remparts
 *   { type: 'upgrade', tower, to }           défendre : faire évoluer
 *   { type: 'redeploy', tower, cell }        défendre : rebâtir sur une case voisine
 *   { type: 'dragon', line, index }          souffle de dragon sur une ligne ('row') ou une colonne ('col')
 *   { type: 'build', kind, cell }            bâtir une tour ('watch') ou un marché ('market') près d'une de ses tours
 *   { type: 'pass' }                         uniquement si rien d'autre n'est possible
 */

const nearestFoe = (state, tower, cell) => (state.modules.scars && state.ground
  ? marchToFoe(state, tower.owner, cell)
  : state.towers.reduce((near, t) => (t.owner === tower.owner ? near : Math.min(near, distance(t.cell, cell))), Infinity));

/** Pourquoi le joueur courant ne peut pas appeler le dragon (null s'il le peut). */
export function whyNoDragon(state) {
  if (!state.modules.powers) return 'Option désactivée.';
  if (!state.players[state.current].dragon) return 'Vous avez déjà appelé le dragon.';
  if (state.round < RULES.dragon.from) return `Le dragon s'éveille à la manche ${RULES.dragon.from}.`;
  return null;
}

function whyNoTarget(state, { line, index }) {
  if (!['row', 'col'].includes(line) || !Number.isInteger(index) || index < 0 || index >= SIZE) return 'Ligne inconnue.';
  const cells = lineCells(line, index);
  return state.towers.some((t) => t.owner !== state.current && cells.includes(t.cell)) ? null : 'Aucune tour ennemie sur cette ligne.';
}

/** Lignes et colonnes où le dragon toucherait quelqu'un. */
export const dragonActions = (state) => (whyNoDragon(state) ? [] : ['row', 'col']
  .flatMap((line) => Array.from({ length: SIZE }, (_, index) => ({ type: 'dragon', line, index })))
  .filter((a) => whyNoTarget(state, a) === null));

/** Cases où le joueur courant peut bâtir : libres, et voisines d'une de ses tours. */
export function buildCells(state) {
  const cells = new Set();
  for (const t of towersOf(state, state.current)) if (!isMarket(t)) for (const c of NEIGHBORS[t.cell]) cells.add(c);
  return [...cells].filter((c) => !isVoid(state, c) && !towerAt(state, c)).sort((a, b) => a - b);
}

function whyNoBuild(state, { kind, cell }) {
  if (!state.modules.economy) return 'Option désactivée.';
  if (!Object.hasOwn(RULES.gold.build, kind)) return 'Construction inconnue.';
  if (whyTooPoor(state, { type: 'build', kind })) return whyTooPoor(state, { type: 'build', kind });
  if (!ALL_CELLS.includes(cell)) return 'Case inconnue.';
  if (isVoid(state, cell)) return 'Cette case est un gouffre.';
  if (towerAt(state, cell)) return 'Cette case est occupée.';
  return buildCells(state).includes(cell) ? null : 'On ne bâtit qu\'à côté d\'une de ses tours.';
}

/** Le joueur courant peut-il payer ? Renvoie le manque, en clair, ou null. */
export function whyTooPoor(state, action) {
  const missing = priceOf(state, action) - (state.players[state.current].gold ?? 0);
  return priceOf(state, action) && missing > 0 ? `Il vous manque ${missing} or.` : null;
}

/** Raison pour laquelle l'action est interdite, ou null si elle est légale. */
export function whyIllegal(state, action) {
  if (state.winner !== null) return 'La partie est terminée.';
  if (action.type === 'pass') {
    return playableActions(state).length ? 'Une action est encore possible.' : null;
  }
  if (action.type === 'dragon') return whyNoDragon(state) ?? whyNoTarget(state, action);
  if (action.type === 'build') return whyNoBuild(state, action);
  const tower = towerById(state, action.tower);
  if (!tower) return "Cette tour n'existe plus.";
  if (tower.owner !== state.current) return "Ce n'est pas votre tour.";
  const type = typeOf(tower);
  if (isMarket(tower) && action.type !== 'consolidate') return 'Un marché ne combat pas et ne bouge pas.';

  switch (action.type) {
    case 'attack': case 'assault': case 'push': {
      const target = towerById(state, action.target);
      if (!target) return 'Aucune cible à cet endroit.';
      if (target.owner === tower.owner) return 'On ne tire pas sur ses propres tours.';
      if (action.type === 'attack') return aimObstacle(state, tower, target);
      if (!state.modules.maneuvers) return 'Option désactivée.';
      if (action.type === 'push') return whyNoPush(tower, target);
      if (distance(tower.cell, target.cell) !== 1) return 'Il faut être au contact.';
      return tower.hp > RULES.assault.cost ? null : 'Trop peu de PV pour donner l\'assaut.';
    }
    case 'consolidate': {
      // Avec l'or, c'est le prix qui limite les réparations.
      if (!state.modules.winter && !state.modules.economy && tower.repaired) return 'Cette tour a déjà été réparée une fois.';
      const gain = consolidationOf(state, tower);
      return gain.heal + gain.rampart > 0 ? whyTooPoor(state, action) : state.modules.tactics ? 'Cette tour est intacte et ses remparts sont au maximum.' : isMarket(tower) ? 'Ce marché est intact.' : 'Cette tour est intacte.';
    }
    case 'upgrade':
      if (!evolutionsOf(state, tower).length) return 'Cette tour a atteint son plus haut niveau.';
      if (!evolutionsOf(state, tower).includes(action.to)) return 'Cette évolution est impossible.';
      if (state.modules.tactics && TOWERS[action.to].level === 3 && !tower.veteran) return 'Le niveau 3 est réservé aux tours qui ont déjà combattu.';
      return whyTooPoor(state, action);
    case 'redeploy':
      if (type.traits.immobile) return 'Cette tour est trop massive pour être déplacée.';
      if (!Number.isInteger(action.cell) || action.cell < 0 || action.cell >= ALL_CELLS.length) return 'Case inconnue.';
      if (distance(tower.cell, action.cell) !== 1) return "On ne se redéploie que d'une case.";
      if (isVoid(state, action.cell)) return 'Cette case est un gouffre.';
      if (towerAt(state, action.cell)) return 'Cette case est occupée.';
      // Sans hiver, on ne recule pas : c'est ce qui force la rencontre et conclut la partie.
      const fleeing = state.omen?.cells.includes(tower.cell); // une catastrophe annoncée autorise la fuite
      if (!state.modules.winter && !fleeing && nearestFoe(state, tower, action.cell) >= nearestFoe(state, tower, tower.cell)) {
        return "On ne recule pas : une tour ne se déplace que pour s'approcher d'un ennemi.";
      }
      return null;
    default:
      return 'Action inconnue.';
  }
}

export const isLegal = (state, action) => whyIllegal(state, action) === null;

/** Toutes les actions légales d'une tour. */
export function actionsFor(state, tower) {
  const id = tower.id;
  return [
    ...state.towers.filter((t) => t.owner !== tower.owner)
      .flatMap((t) => (state.modules.maneuvers ? ['attack', 'assault', 'push'] : ['attack']).map((type) => ({ type, tower: id, target: t.id }))),
    ...evolutionsOf(state, tower).map((to) => ({ type: 'upgrade', tower: id, to })),
    { type: 'consolidate', tower: id },
    ...NEIGHBORS[tower.cell].map((cell) => ({ type: 'redeploy', tower: id, cell })),
  ].filter((a) => isLegal(state, a));
}

const buildActions = (state) => (!state.modules.economy ? [] : Object.keys(RULES.gold.build)
  .filter((kind) => !whyTooPoor(state, { type: 'build', kind }))
  .flatMap((kind) => buildCells(state).map((cell) => ({ type: 'build', kind, cell }))));

const playableActions = (state) => [...towersOf(state, state.current).flatMap((t) => actionsFor(state, t)), ...buildActions(state), ...dragonActions(state)];

/** Actions légales du joueur courant ; se réduit à « passer » quand rien n'est possible. */
export function legalActions(state) {
  if (state.winner !== null) return [];
  const list = playableActions(state);
  return list.length ? list : [{ type: 'pass' }];
}
