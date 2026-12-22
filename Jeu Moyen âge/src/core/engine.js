import { RULES, TOWERS, WINTER_PACES, WINTER_PHASES } from './config.js';
import { isAdjoining, lineCells, zoneOf } from './board.js';
import { collapse, wear } from './ground.js';
import { drawOmen, isOmenRound } from './omens.js';
import { whyIllegal } from './actions.js';
import { consolidationOf, forecastAttack, forecastPush, incomeOf, isMarket, maxHp, newPiece, priceOf, regenOf, towerById, towersOf } from './stats.js';

/**
 * Cœur du jeu : applyAction(état, action) -> { state, events }.
 * L'état d'entrée n'est jamais modifié. `events` décrit dans l'ordre ce qui
 * s'est passé ; l'interface s'en sert pour les animations et la chronique.
 */

const cloneState = (s) => ({
  ...s,
  towers: s.towers.map((t) => ({ ...t })),
  players: s.players.map((p) => (p.built ? { ...p, built: { ...p.built } } : { ...p })),
  ...(s.ground ? { ground: [...s.ground], groundBy: [...s.groundBy] } : {}),
});

/** Phase d'hiver active à la manche donnée (-1 : pas encore commencé). */
export function winterPhase(state, round = state.round) {
  if (!state.modules.winter) return -1;
  const { starts } = WINTER_PACES[state.pace];
  let phase = -1;
  starts.forEach((from, i) => { if (round >= from) phase = i; });
  return phase;
}

export function winterDamage(state, cell, round = state.round) {
  const phase = winterPhase(state, round);
  return phase < 0 ? 0 : WINTER_PHASES[phase].damage[zoneOf(cell)];
}

const heal = (tower, amount) => {
  const gained = Math.min(amount, maxHp(tower) - tower.hp);
  tower.hp += gained;
  return gained;
};

function destroy(state, events, tower, by, cause) {
  state.towers = state.towers.filter((t) => t.id !== tower.id);
  const taken = by !== null && by !== tower.owner;
  if (taken && !isMarket(tower)) state.players[by].kills += 1;
  wear(state, tower.cell, RULES.scars.ruin, cause === 'dragon' || cause === 'omen' ? state.groundBy?.[tower.cell] : 'ruin');
  events.push({ type: 'destroy', tower: tower.id, cell: tower.cell, owner: tower.owner, kind: tower.type, by, cause });
  if (taken && state.modules.economy) {
    state.players[by].gold += RULES.gold.loot;
    events.push({ type: 'loot', owner: by, cell: tower.cell, amount: RULES.gold.loot });
  }
}

/** Élimine les joueurs sans tour et désigne le vainqueur s'il n'en reste qu'un. */
function settle(state, events) {
  for (const p of state.players) {
    if (p.alive && !state.towers.some((t) => t.owner === p.id && !isMarket(t))) {
      p.alive = false;
      p.eliminatedAt = state.round;
      p.rank = state.players.filter((q) => q.alive).length + 1;
      events.push({ type: 'eliminate', player: p.id, rank: p.rank });
      // Sans tour pour les défendre, ses marchés ferment.
      for (const t of towersOf(state, p.id)) events.push({ type: 'destroy', tower: t.id, cell: t.cell, owner: t.owner, kind: t.type, by: null, cause: 'abandon' });
      state.towers = state.towers.filter((t) => t.owner !== p.id);
    }
  }
  const alive = state.players.filter((p) => p.alive);
  if (alive.length === 1) {
    alive[0].rank = 1;
    state.winner = alive[0].id;
    events.push({ type: 'victory', player: alive[0].id });
  }
}

function plunder(state, tower, events) {
  if (!state.modules.tactics) return;
  const amount = heal(tower, RULES.plunderHeal);
  if (amount) events.push({ type: 'plunder', tower: tower.id, cell: tower.cell, owner: tower.owner, amount });
}

/** Attaque simple ou assaut : dégâts, éclats, destructions, puis riposte. */
function strike(state, action, events, assault) {
  const attacker = towerById(state, action.tower);
  const target = towerById(state, action.target);
  const f = forecastAttack(state, attacker, target, assault);
  const me = state.players[attacker.owner];

  target.rampart -= f.absorbed;
  target.hp -= f.hpLoss;
  attacker.hp -= f.cost;
  attacker.veteran = target.veteran = true;
  me.damage += f.hpLoss + f.absorbed;
  wear(state, target.cell, RULES.scars.hit, 'hit');
  events.push({
    type: 'attack', assault, cost: f.cost, tower: attacker.id, target: target.id, from: attacker.cell, to: target.cell,
    kind: attacker.type, targetKind: target.type, owner: attacker.owner, targetOwner: target.owner,
    damage: f.damage, absorbed: f.absorbed, hpLoss: f.hpLoss,
  });

  for (const s of f.splash) {
    const hit = towerById(state, s.id);
    hit.hp -= s.damage;
    hit.veteran = true;
    me.damage += s.damage;
    events.push({ type: 'splash', tower: hit.id, cell: hit.cell, owner: hit.owner, kind: hit.type, damage: s.damage });
  }

  let kills = 0;
  for (const id of [target.id, ...f.splash.map((s) => s.id)]) {
    const t = towerById(state, id);
    if (t.hp <= 0) { destroy(state, events, t, attacker.owner, 'attack'); kills += 1; }
  }
  if (kills) plunder(state, attacker, events);

  if (f.riposte) {
    const dealt = Math.min(attacker.hp, f.riposte);
    attacker.hp -= dealt;
    state.players[target.owner].damage += dealt;
    events.push({ type: 'riposte', tower: attacker.id, cell: attacker.cell, from: target.cell, owner: attacker.owner, kind: attacker.type, by: target.owner, damage: dealt });
    if (attacker.hp <= 0) destroy(state, events, attacker, target.owner, 'riposte');
  }
}

/** Exécute `change`, fait tomber le sol miné, puis annonce en un seul événement les cases qui ont changé. */
function withGround(state, events, change) {
  const before = state.ground && [...state.ground];
  change();
  if (!before) return;
  collapse(state);
  const cells = state.ground.flatMap((level, cell) => (level === before[cell] ? [] : [{ cell, level, by: state.groundBy[cell] }]));
  if (cells.length) events.push({ type: 'ground', cells });
}

const RESOLVE = {
  attack: (state, action, events) => strike(state, action, events, false),
  assault: (state, action, events) => strike(state, action, events, true),

  push(state, action, events) {
    const pusher = towerById(state, action.tower), target = towerById(state, action.target);
    const f = forecastPush(state, pusher, target), me = state.players[pusher.owner];
    pusher.veteran = target.veteran = true;
    me.damage += f.hpLoss;
    events.push({
      type: 'push', tower: pusher.id, target: target.id, from: pusher.cell, at: target.cell, to: f.to, result: f.result,
      kind: pusher.type, targetKind: target.type, owner: pusher.owner, hpLoss: f.hpLoss, bumped: f.bumped,
    });
    target.hp -= f.hpLoss;
    if (f.to !== null) target.cell = f.to;
    const fallen = target.hp <= 0 ? [target] : [];
    if (f.bumped) {
      const wall = towerById(state, f.bumped.id);
      wall.hp -= f.bumped.damage;
      if (wall.owner !== pusher.owner) me.damage += f.bumped.damage;
      if (wall.hp <= 0) fallen.push(wall);
    }
    for (const t of fallen) destroy(state, events, t, pusher.owner, f.result === 'fall' ? 'fall' : 'push');
    if (fallen.some((t) => t.owner !== pusher.owner)) plunder(state, pusher, events);
  },

  consolidate(state, action, events) {
    const tower = towerById(state, action.tower);
    const gain = consolidationOf(state, tower);
    tower.hp += gain.heal;
    tower.rampart += gain.rampart;
    tower.repaired = true;
    events.push({ type: 'consolidate', tower: tower.id, cell: tower.cell, owner: tower.owner, kind: tower.type, ...gain });
  },

  upgrade(state, action, events) {
    const tower = towerById(state, action.tower);
    const from = tower.type;
    tower.type = action.to;
    tower.hp += TOWERS[action.to].hp - TOWERS[from].hp;
    events.push({ type: 'upgrade', tower: tower.id, cell: tower.cell, owner: tower.owner, from, to: action.to });
  },

  redeploy(state, action, events) {
    const tower = towerById(state, action.tower);
    const from = tower.cell;
    tower.cell = action.cell;
    tower.momentum = state.modules.tactics;
    events.push({ type: 'redeploy', tower: tower.id, from, to: action.cell, owner: tower.owner, kind: tower.type });
  },

  dragon(state, action, events) {
    const cells = lineCells(action.line, action.index), owner = state.current, me = state.players[owner];
    me.dragon = false;
    const targets = state.towers.filter((t) => t.owner !== owner && cells.includes(t.cell));
    const hits = targets.map((t) => ({ tower: t.id, cell: t.cell, damage: Math.min(t.hp, RULES.dragon.damage) }));
    events.push({ type: 'dragon', owner, line: action.line, index: action.index, cells, hits });
    for (const c of cells) wear(state, c, RULES.scars.dragon, 'fire');
    targets.forEach((t, i) => { t.hp -= hits[i].damage; t.veteran = true; me.damage += hits[i].damage; });
    for (const t of targets) if (t.hp <= 0) destroy(state, events, t, owner, 'dragon');
  },

  build(state, action, events) {
    const piece = newPiece(state, action.kind, action.cell), price = priceOf(state, action), me = state.players[piece.owner];
    state.towers.push(piece);
    me.built = { ...me.built, [action.kind]: (me.built?.[action.kind] ?? 0) + 1 };
    events.push({ type: 'build', tower: piece.id, cell: piece.cell, owner: piece.owner, kind: piece.type, hp: piece.hp, price });
  },

  pass(state, _action, events) {
    events.push({ type: 'pass', owner: state.current });
  },
};

/**
 * Dégâts simultanés sur tout le plateau. S'ils devaient tout raser, la tour la plus solide reste debout.
 * `announce(touches)` fabrique l'événement placé avant les destructions.
 */
function strikeAll(state, events, damageAt, cause, announce) {
  const hits = state.towers.map((t) => ({ tower: t, damage: damageAt(t.cell) })).filter((h) => h.damage > 0);
  const fighters = state.towers.filter((t) => !isMarket(t));
  if (fighters.every((t) => damageAt(t.cell) >= t.hp)) {
    const margin = (t) => t.hp - damageAt(t.cell);
    // À égalité, l'avantage va au joueur qui joue le plus tard dans la manche.
    const last = [...fighters].sort((a, b) => margin(b) - margin(a) || b.hp - a.hp || b.owner - a.owner)[0];
    const hit = hits.find((h) => h.tower.id === last.id);
    if (hit) hit.damage = last.hp - 1;
  }
  events.push(announce(hits.map((h) => ({ tower: h.tower.id, cell: h.tower.cell, damage: Math.min(h.damage, h.tower.hp) }))));
  for (const h of hits) h.tower.hp -= h.damage;
  for (const h of hits) if (h.tower.hp <= 0) destroy(state, events, h.tower, null, cause);
  settle(state, events);
}

function applyWinter(state, events) {
  const phase = winterPhase(state);
  if (phase < 0 || !state.towers.some((t) => winterDamage(state, t.cell))) return;
  strikeAll(state, events, (c) => winterDamage(state, c), 'winter', (hits) => ({ type: 'winter', phase, hits }));
}

function applyOmen(state, events) {
  const { omen } = state;
  if (!omen || state.round < omen.round) return;
  state.omen = null;
  // Le cœur du météore est la case voisine de toutes les autres.
  const heart = omen.kind === 'meteor' ? omen.cells.find((c) => omen.cells.every((d) => d === c || isAdjoining(c, d))) : null;
  for (const c of omen.cells) wear(state, c, c === heart ? RULES.scars.crater : RULES.scars.omen, omen.kind);
  strikeAll(state, events, (c) => (omen.cells.includes(c) ? RULES.omen.damage : 0), 'omen', (hits) => ({ type: 'strike', kind: omen.kind, cells: omen.cells, hits }));
}

/** Sans hiver, après la dernière manche : le plus de tours gagne, puis le plus de PV, puis le dernier à jouer. */
function settleByCount(state, events) {
  const score = (p) => {
    const mine = towersOf(state, p.id).filter((t) => !isMarket(t));
    return mine.length * 1000 + mine.reduce((sum, t) => sum + t.hp, 0);
  };
  const order = state.players.filter((p) => p.alive).sort((a, b) => score(b) - score(a) || b.id - a.id);
  order.forEach((p, i) => { p.rank = i + 1; });
  state.winner = order[0].id;
  state.byCount = true;
  events.push({ type: 'limit' }, { type: 'victory', player: state.winner });
}

function startTurn(state, events) {
  events.push({ type: 'turn', player: state.current, round: state.round });
  if (WINTER_PHASES[winterPhase(state)]?.noRegen) return; // ni soins ni commerce : la partie doit se conclure
  const income = incomeOf(state, state.current);
  if (income) {
    state.players[state.current].gold += income;
    events.push({ type: 'income', owner: state.current, amount: income, cells: towersOf(state, state.current).filter(isMarket).map((t) => t.cell) });
  }
  const gains = towersOf(state, state.current).map((t) => [t, regenOf(state, t)]);
  for (const [tower, amount] of gains) {
    const gained = heal(tower, amount);
    if (gained) events.push({ type: 'regen', tower: tower.id, cell: tower.cell, owner: tower.owner, amount: gained });
  }
}

function advance(state, events) {
  state.turn += 1;
  do {
    state.current += 1;
    if (state.current === state.players.length) {
      state.current = 0;
      withGround(state, events, () => applyOmen(state, events));
      if (state.winner !== null) return;
      withGround(state, events, () => applyWinter(state, events));
      if (state.winner !== null) return;
      if (!state.modules.winter && state.round >= RULES.roundLimit) { settleByCount(state, events); return; }
      const before = winterPhase(state);
      state.round += 1;
      const phase = winterPhase(state);
      if (phase !== before) events.push({ type: 'season', phase });
      if (state.modules.economy && state.round === RULES.gold.until + 1) events.push({ type: 'dry' });
      if (state.modules.events && isOmenRound(state.round)) {
        state.omen = drawOmen(state);
        events.push({ type: 'omen', ...state.omen });
      }
    }
  } while (!state.players[state.current].alive);
  startTurn(state, events);
}

export function applyAction(state, action) {
  const reason = whyIllegal(state, action);
  if (reason) throw new Error(`Action refusée : ${reason}`);
  const next = cloneState(state);
  const events = [];
  const player = state.current;
  const price = priceOf(state, action);
  if (price) next.players[player].gold -= price;
  withGround(next, events, () => RESOLVE[action.type](next, action, events));
  // L'élan ne vaut que pour le tour qui suit le redéploiement.
  for (const t of next.towers) {
    if (t.owner === player && !(action.type === 'redeploy' && t.id === action.tower)) t.momentum = false;
  }
  settle(next, events);
  if (next.winner === null) advance(next, events);
  return { state: next, events };
}
