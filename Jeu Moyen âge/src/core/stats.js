import { RULES, SIZE, TERRAINS, TOWERS, ZONES } from './config.js';
import { cellAt, colOf, distance, isAdjoining, rowOf, zoneOf } from './board.js';
import { CRACKED, groundAt, isVoid } from './ground.js';

/**
 * Calcul des caractéristiques effectives.
 * Chaque fonction renvoie un total ET le détail des modificateurs, pour que
 * l'interface affiche exactement ce que le moteur applique.
 */

export const typeOf = (tower) => TOWERS[tower.type];
/** Évolutions ouvertes à une tour, selon les options de la partie. */
export const evolutionsOf = (state, tower) =>
  (state.modules.branches ? TOWERS[tower.type].to : TOWERS[tower.type].simpleTo ?? TOWERS[tower.type].to);
/** Un commerce rapporte de l'or mais ne combat pas : il ne suffit pas à rester en jeu. */
export const isMarket = (tower) => Boolean(TOWERS[tower.type].traits.income);
export const maxHp = (tower) => TOWERS[tower.type].hp;
export const towerAt = (state, cell) => state.towers.find((t) => t.cell === cell) ?? null;
export const towerById = (state, id) => state.towers.find((t) => t.id === id) ?? null;
export const towersOf = (state, owner) => state.towers.filter((t) => t.owner === owner);
export const terrainOf = (state, cell) => TERRAINS[state.terrain[cell]];

const NONE = [];
function alliesNear(state, tower) {
  let list = NONE;
  for (const t of state.towers) {
    if (t.owner === tower.owner && distance(t.cell, tower.cell) === 1) {
      if (list === NONE) list = [];
      list.push(t);
    }
  }
  return list;
}

const bestAura = (allies, trait) =>
  allies.reduce((best, t) => Math.max(best, typeOf(t).traits[trait] ?? 0), 0);

function total(parts) {
  let sum = 0;
  for (const p of parts) sum += p.value;
  return sum;
}
const withPlace = (parts, state, cell, key) => {
  const terrain = terrainOf(state, cell), zone = ZONES[zoneOf(cell)];
  if (terrain.effects[key]) parts.push({ label: terrain.name, value: terrain.effects[key] });
  if (state.modules.zones && zone.effects[key]) parts.push({ label: zone.name, value: zone.effects[key] });
  return parts;
};

/** Attaque d'une tour. Avec `target`, ajoute les bonus propres à cette cible. */
export function attackOf(state, tower, target = null) {
  const type = typeOf(tower);
  const parts = withPlace([{ label: type.name, value: type.atk }], state, tower.cell, 'atk');
  const aura = bestAura(alliesNear(state, tower), 'auraAtk');
  if (aura) parts.push({ label: 'Cercle des mages allié', value: aura });
  if (tower.momentum) parts.push({ label: 'Élan', value: RULES.momentum });
  if (target) {
    let flankers = 0;
    if (state.modules.allies) for (const t of state.towers) {
      if (t.owner === tower.owner && t.id !== tower.id && !isMarket(t) && distance(t.cell, target.cell) === 1) flankers++;
    }
    const flank = Math.min(RULES.maxFlank, flankers * RULES.flankBonus);
    if (flank) parts.push({ label: 'Encerclement', value: flank });
    if (type.traits.finisher && target.hp < maxHp(target)) {
      parts.push({ label: 'Cible blessée', value: type.traits.finisher });
    }
  }
  return { total: Math.max(0, total(parts)), parts };
}

export function defenseOf(state, tower) {
  const type = typeOf(tower);
  const parts = withPlace([{ label: type.name, value: type.def }], state, tower.cell, 'def');
  if (groundAt(state, tower.cell) >= CRACKED) parts.push({ label: 'Sol fissuré', value: -1 });
  const allies = alliesNear(state, tower);
  if (state.modules.allies && !isMarket(tower) && allies.some((t) => !isMarket(t) && isAdjoining(t.cell, tower.cell))) {
    parts.push({ label: 'Muraille commune', value: RULES.wallBonus });
  }
  const aura = bestAura(allies, 'auraDef');
  if (aura) parts.push({ label: 'Forteresse alliée', value: aura });
  return { total: Math.max(0, total(parts)), parts };
}

/** PV rendus au début du tour de son propriétaire. */
export function regenOf(state, tower) {
  const own = typeOf(tower).traits.auraHeal ?? 0;
  const aura = Math.max(own, bestAura(alliesNear(state, tower), 'auraHeal'));
  return aura + (terrainOf(state, tower.cell).effects.heal ?? 0);
}

/** Avec l'hiver, on répare à volonté : il faut donc rendre moins que ce que la neige finit par prendre. */
export const repairAmount = (modules) => (modules.winter ? RULES.consolidate.heal : RULES.simpleRepair);

/** Effet exact d'une consolidation sur cette tour, plafonds compris. */
export function consolidationOf(state, tower) {
  if (!state.modules.tactics) return { heal: Math.min(repairAmount(state.modules), maxHp(tower) - tower.hp), rampart: 0 };
  const extra = (terrainOf(state, tower.cell).effects.rampart ?? 0) + (state.modules.zones ? ZONES[zoneOf(tower.cell)].effects.rampart ?? 0 : 0);
  return {
    heal: Math.min(RULES.consolidate.heal, maxHp(tower) - tower.hp),
    rampart: Math.min(RULES.consolidate.rampart + extra, RULES.maxRampart - tower.rampart),
  };
}

/** Or versé au joueur au début de son tour. */
export const incomeOf = (state, owner, round = state.round) => (!state.modules.economy || round > RULES.gold.until ? 0
  : RULES.gold.base + towersOf(state, owner).reduce((sum, t) => sum + (typeOf(t).traits.income ?? 0), 0));

/** Prix d'une action, en or. Attaquer, se déplacer et appeler le dragon sont gratuits. */
export function priceOf(state, action) {
  if (!state.modules.economy) return 0;
  if (action.type === 'consolidate') return RULES.gold.repair;
  if (action.type === 'upgrade') return RULES.gold.upgrade[TOWERS[action.to]?.level] ?? 0;
  if (action.type !== 'build' || !(action.kind in RULES.gold.build)) return 0;
  return RULES.gold.build[action.kind] + RULES.gold.step * (state.players[state.current].built?.[action.kind] ?? 0);
}

/** Construction neuve, telle qu'elle sortirait de terre. */
export const newPiece = (state, kind, cell) => ({
  id: `${state.current}-n${state.turn}`, owner: state.current, cell, type: kind, hp: TOWERS[kind].hp,
  rampart: 0, veteran: false, momentum: false, repaired: false,
});

/** Pourquoi la tour ne peut pas viser cette cible (null si elle le peut). */
export function aimObstacle(state, tower, target) {
  const d = distance(tower.cell, target.cell);
  if (d > typeOf(tower).range) return 'Cette tour est hors de portée.';
  if (d > 1 && terrainOf(state, target.cell).effects.cover) return 'La forêt cache cette tour : il faut être sur une case voisine.';
  return null;
}

/** Prévision exacte d'une attaque. Le combat ne comporte aucun hasard. `assault` : version risquée, au contact. */
export function forecastAttack(state, attacker, target, assault = false) {
  const attack = attackOf(state, attacker, target);
  if (assault) { attack.parts.push({ label: 'Assaut', value: RULES.assault.bonus }); attack.total += RULES.assault.bonus; }
  const cost = assault ? RULES.assault.cost : 0;
  const defense = defenseOf(state, target);
  const traits = typeOf(attacker).traits;
  const damage = Math.max(RULES.minDamage, attack.total - defense.total);
  const absorbed = traits.breach ? 0 : Math.min(target.rampart, damage);
  const hpLoss = Math.min(target.hp, damage - absorbed);
  const lethal = hpLoss >= target.hp;
  const near = distance(attacker.cell, target.cell) === 1;
  const riposte = !lethal && near ? typeOf(target).traits.riposte ?? 0 : 0;
  const splash = traits.splash
    ? state.towers
        .filter((t) => t.owner !== attacker.owner && t.id !== target.id && isAdjoining(t.cell, target.cell))
        .map((t) => ({ id: t.id, damage: Math.min(t.hp, traits.splash), lethal: t.hp <= traits.splash }))
    : [];
  return { attack, defense, damage, absorbed, hpLoss, lethal, riposte, cost, riposteLethal: riposte > 0 && riposte >= attacker.hp - cost, splash };
}

/** Pourquoi une tour voisine ne peut pas être repoussée (null si elle peut l'être). */
export function whyNoPush(attacker, target) {
  if (distance(attacker.cell, target.cell) !== 1) return 'Il faut être au contact.';
  if (typeOf(target).traits.immobile) return isMarket(target) ? 'On ne déplace pas un marché.' : 'Cette tour est enracinée.';
  return typeOf(target).level > typeOf(attacker).level ? 'Elle est d\'un niveau supérieur : trop lourde pour vous.' : null;
}

/**
 * Prévision d'une poussée, droit devant l'attaquante. `result` :
 *   move  la tour recule    fall  elle tombe dans un gouffre    crash  bord ou tour derrière elle
 */
export function forecastPush(state, attacker, target) {
  const row = 2 * rowOf(target.cell) - rowOf(attacker.cell), col = 2 * colOf(target.cell) - colOf(attacker.cell);
  const to = row < 0 || col < 0 || row >= SIZE || col >= SIZE ? null : cellAt(row, col);
  if (to !== null && isVoid(state, to)) return { to, result: 'fall', hpLoss: target.hp, lethal: true, bumped: null };
  const wall = to === null ? null : towerAt(state, to), crash = to === null || wall !== null;
  const hpLoss = Math.min(target.hp, RULES.push.damage + (crash ? RULES.push.crash : 0));
  const bumped = wall && { id: wall.id, damage: Math.min(wall.hp, RULES.push.crash), lethal: wall.hp <= RULES.push.crash };
  return { to: crash ? null : to, result: crash ? 'crash' : 'move', hpLoss, lethal: hpLoss >= target.hp, bumped };
}
