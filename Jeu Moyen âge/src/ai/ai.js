import { RULES } from '../core/config.js';
import { legalActions } from '../core/actions.js';
import { applyAction, winterDamage } from '../core/engine.js';
import { distance } from '../core/board.js';
import { aimObstacle, attackOf, defenseOf, forecastAttack, forecastPush, isMarket, maxHp, typeOf, whyNoPush } from '../core/stats.js';

/**
 * Adversaire artificiel. Il ne connaît que l'interface publique du moteur
 * (legalActions / applyAction) et suit donc les mêmes règles qu'un humain.
 */

export const AI_LEVELS = {
  squire: { name: 'Écuyer', replies: false, followUp: false, noise: 5, text: 'Joue au coup par coup et se trompe parfois.' },
  knight: { name: 'Chevalier', replies: true, followUp: false, noise: 0.6, text: 'Anticipe votre réponse.' },
  lord:   { name: 'Seigneur', replies: true, followUp: true, noise: 0, text: 'Prépare aussi le coup suivant.' },
};

/** Réglés pour qu'aucun achat (tour, marché, amélioration) ne soit toujours bon ou toujours mauvais. */
const PIECE_WORTH = 1, GOLD_WORTH = 2;

/** Valeur d'une tour : ce qu'elle encaisse, ce qu'elle inflige, ce qu'elle apporte aux autres. */
function towerValue(state, tower) {
  const type = typeOf(tower), traits = type.traits;
  const def = defenseOf(state, tower).total, atk = attackOf(state, tower).total;
  let allies = 0;
  for (const t of state.towers) if (t.owner === tower.owner && distance(t.cell, tower.cell) === 1) allies++;
  // L'hiver qui vient pèse sur l'emplacement, sans masquer les combats en cours.
  const cold = winterDamage(state, tower.cell, state.round + 1) + winterDamage(state, tower.cell, state.round + 3);
  // Quand on peut en racheter, une tour de plus vaut surtout ses PV : on ne joue toujours qu'une action.
  return (state.modules.economy ? PIECE_WORTH : 5)
    + (tower.hp + tower.rampart * 0.8) * (0.62 + 0.09 * def)
    + atk * 1.25 + (type.range - 1) * 2.5
    + (traits.breach ? 0.8 : 0) + (traits.splash ?? 0) * 0.7 + (traits.finisher ?? 0) * 0.6
    + (traits.riposte ?? 0) * 0.8
    + (traits.auraHeal ?? 0) * (0.8 + allies * 0.9) + (traits.auraDef ?? 0) * allies
    + (tower.veteran ? 0.8 : 0)
    - Math.min(cold, tower.hp) * 0.8
    - (state.omen?.cells.includes(tower.cell) ? Math.min(RULES.omen.damage, tower.hp) * 0.7 : 0);
}

/** Un marché vaut ce qu'il rapportera encore, s'il survit. */
const marketValue = (state, t) => 1.5 + t.hp * 0.35
  + typeOf(t).traits.income * Math.min(9, Math.max(0, RULES.gold.until - state.round)) * GOLD_WORTH * 0.7;

/** Un tas d'or ne sert qu'une dépense à la fois : au-delà d'une belle somme, il vaut moins. */
const goldValue = (gold) => Math.min(gold, 10) * GOLD_WORTH + Math.max(0, gold - 10) * 0.3;

/** Note de la position pour chaque joueur : sa force moins celle des autres. */
export function evaluate(state, me) {
  if (state.winner !== null) return state.winner === me ? 1000 : -1000;
  const strength = state.players.map(() => 0);
  for (const t of state.towers) strength[t.owner] += isMarket(t) ? marketValue(state, t) : towerValue(state, t);
  if (state.modules.economy) for (const p of state.players) if (p.alive) strength[p.id] += goldValue(p.gold);
  if (!state.players[me].alive) return -900;

  const foes = strength.filter((_, i) => i !== me && state.players[i].alive);
  // À plusieurs, on surveille surtout le plus fort.
  const rivals = 0.6 * Math.max(...foes) + (0.4 * foes.reduce((a, b) => a + b, 0)) / foes.length;

  // Une menace vaut quelque chose même avant d'être exécutée.
  let threat = 0, approach = 0;
  for (const t of state.towers) {
    if (t.owner !== me || isMarket(t)) continue;
    let near = 9;
    for (const f of state.towers) {
      if (f.owner === me) continue;
      near = Math.min(near, distance(t.cell, f.cell));
      if (aimObstacle(state, t, f)) continue;
      const hit = forecastAttack(state, t, f);
      threat = Math.max(threat, hit.hpLoss + hit.absorbed + (hit.lethal ? 3 : 0));
      if (state.modules.maneuvers && state.modules.scars && !whyNoPush(t, f) && forecastPush(state, t, f).result === 'fall') threat = Math.max(threat, f.hp + 3);
    }
    approach -= Math.max(0, near - typeOf(t).range) * 0.5;
  }
  const eliminated = state.players.filter((p) => !p.alive).length * 6;
  return strength[me] * 1.05 - rivals + approach + (state.players[me].dragon ? 3.5 : 0) + threat * 0.5 + eliminated;
}

/** Meilleur coup immédiat du joueur courant, selon son propre intérêt. */
function greedyStep(state) {
  const me = state.current;
  let best = null, bestScore = -Infinity;
  for (const action of legalActions(state)) {
    const next = applyAction(state, action).state;
    const score = evaluate(next, me);
    if (score > bestScore) { bestScore = score; best = next; }
  }
  return best;
}

export function chooseAction(state, level = 'knight', random = Math.random, allow = null) {
  const { replies, followUp, noise } = AI_LEVELS[level];
  const me = state.current;
  let best = null, bestScore = -Infinity;
  const all = legalActions(state);
  const allowed = allow ? all.filter(allow) : all; // `allow` sert au banc d'essai des doctrines
  for (const action of allowed.length ? allowed : all) {
    let next = applyAction(state, action).state;
    const immediate = evaluate(next, me);
    let score = immediate;
    if (replies) {
      let guard = state.players.length;
      while (next.winner === null && next.current !== me && next.players[me].alive && guard--) next = greedyStep(next);
      if (followUp && next.winner === null && next.current === me) next = greedyStep(next);
      score = evaluate(next, me) + immediate * 0.15;
    }
    score += (random() - 0.5) * 2 * noise;
    if (score > bestScore) { bestScore = score; best = action; }
  }
  return best;
}
