import { RULES } from './config.js';
import { aimObstacle, forecastAttack, forecastPush, whyNoPush } from './stats.js';
import { distance } from './board.js';

/**
 * Ce qu'une tour risque avant le prochain tour de son propriétaire, si chaque
 * adversaire la choisit pour cible. `cell` permet d'essayer un autre emplacement.
 * Le souffle de dragon, toujours possible, n'est pas compté.
 */
export function dangerFor(state, tower, cell = tower.cell) {
  const here = cell === tower.cell ? tower : { ...tower, cell };
  const seen = here === tower ? state : { ...state, towers: state.towers.map((t) => (t.id === tower.id ? here : t)) };
  let damage = 0, fall = false;
  for (const p of state.players) {
    if (!p.alive || p.id === tower.owner) continue;
    let worst = 0;
    for (const foe of seen.towers) {
      if (foe.owner !== p.id || aimObstacle(seen, foe, here)) continue;
      worst = Math.max(worst, forecastAttack(seen, foe, here).hpLoss);
      if (!state.modules.maneuvers || distance(foe.cell, cell) !== 1) continue;
      if (foe.hp > RULES.assault.cost) worst = Math.max(worst, forecastAttack(seen, foe, here, true).hpLoss);
      if (!whyNoPush(foe, here)) {
        const push = forecastPush(seen, foe, here);
        if (push.result === 'fall') fall = true;
        worst = Math.max(worst, push.hpLoss);
      }
    }
    damage += worst;
  }
  const omen = state.omen && state.omen.round === state.round && state.omen.cells.includes(cell) ? RULES.omen.damage : 0;
  damage += omen;
  return { damage, fall, omen, lethal: fall || damage >= tower.hp };
}
