import { CELL_COUNT, PLAYER_COLORS, PRESETS, RULES, SIZE, TERRAINS, TERRAIN_DENSITIES, TOWERS } from './config.js';
import { ALL_CELLS, cellAt, colOf, distance, rowOf, zoneOf } from './board.js';
import { createRng } from './rng.js';

/**
 * Génération équilibrée du plateau.
 *  - 2 joueurs : symétrie par demi-tour ; 4 joueurs : par quart de tour.
 *    Tout le monde a exactement la même position, vue de son côté.
 *  - 3 joueurs : un carré n'a pas de symétrie d'ordre 3. On tire beaucoup de
 *    plateaux et on garde celui où les trois positions se valent le plus.
 * Dans tous les cas, chaque joueur reçoit la même dotation de départ.
 */

const halfTurn = (c) => CELL_COUNT - 1 - c;
const quarterTurn = (c) => cellAt(colOf(c), SIZE - 1 - rowOf(c));
const SYMMETRY = { 2: halfTurn, 4: quarterTurn };
const SPECIALS = Object.keys(TERRAINS).filter((t) => t !== 'plain');

/** Valeur approximative d'une case, pour comparer les positions à trois joueurs. */
const TERRAIN_WORTH = { plain: 0, hill: 1.2, forest: 0.6, marsh: -1.2, spring: 1.2, quarry: 0.6 };
const ZONE_WORTH = { corner: -0.3, edge: -0.2, inner: 0.4, center: 0.5 };

function orbitsOf(symmetry) {
  if (!symmetry) return ALL_CELLS.map((c) => [c]);
  const seen = new Set(), orbits = [];
  for (const start of ALL_CELLS) {
    if (seen.has(start)) continue;
    const orbit = [];
    for (let c = start; !seen.has(c); c = symmetry(c)) { seen.add(c); orbit.push(c); }
    orbits.push(orbit);
  }
  return orbits;
}

function drawTerrain(rng, orbits, ratio, specials) {
  const terrain = Array(CELL_COUNT).fill('plain');
  const goal = Math.round(CELL_COUNT * ratio);
  // On épuise la liste des types avant d'en répéter un : les plateaux restent variés.
  let bag = [], placed = 0;
  for (const orbit of rng.shuffle(orbits)) {
    if (placed >= goal) break;
    if (!bag.length) bag = rng.shuffle(specials);
    const kind = bag.pop();
    for (const c of orbit) terrain[c] = kind;
    placed += orbit.length;
  }
  return terrain;
}

function drawPositions(rng, count, perPlayer, orbits, symmetry) {
  const camps = Array.from({ length: count }, () => []);
  if (symmetry) {
    const full = rng.shuffle(orbits.filter((o) => o.length === count)).slice(0, perPlayer);
    for (const orbit of full) {
      let c = rng.pick(orbit);
      for (let p = 0; p < count; p++) { camps[p].push(c); c = symmetry(c); }
    }
  } else {
    const cells = rng.shuffle(ALL_CELLS.filter((c) => zoneOf(c) !== 'center'));
    for (let i = 0; i < count * perPlayer; i++) camps[i % count].push(cells[i]);
  }
  return camps;
}

/** Plus la note est basse, meilleur est le plateau. */
function judge(camps, terrain, symmetric) {
  const profile = camps.map((mine, p) => {
    const foes = camps.flatMap((camp, q) => (q === p ? [] : camp));
    return {
      worth: mine.reduce((s, c) => s + TERRAIN_WORTH[terrain[c]] + ZONE_WORTH[zoneOf(c)], 0),
      contacts: mine.reduce((s, c) => s + foes.filter((f) => distance(c, f) === 1).length, 0),
      reach: mine.reduce((s, c) => s + Math.min(...foes.map((f) => distance(c, f))), 0),
      spread: mine.reduce((s, c) => s + mine.reduce((m, d) => m + distance(c, d), 0), 0) / mine.length,
    };
  });
  const gap = (key) => {
    const v = profile.map((x) => x[key]);
    return Math.max(...v) - Math.min(...v);
  };
  const contacts = profile.reduce((s, x) => s + x.contacts, 0) / camps.length;
  let score = Math.max(0, contacts - 1) * 1.5;
  if (!symmetric) score += gap('worth') * 2 + gap('contacts') * 2 + gap('reach') * 1.5 + gap('spread') * 0.8;
  return score;
}

export function generateBoard({ playerCount, seed, density = 'normal', modules }) {
  const rng = createRng(seed);
  const symmetry = SYMMETRY[playerCount] ?? null;
  const orbits = orbitsOf(symmetry);
  const perPlayer = modules.winter ? RULES.towersByPlayers[playerCount] : RULES.towersWithoutWinter;
  const ratio = modules.terrain ? TERRAIN_DENSITIES[density].ratio : 0;
  // La carrière ne donne que des remparts : sans eux, elle n'aurait aucun effet.
  const specials = SPECIALS.filter((t) => modules.tactics || t !== 'quarry');

  let best = null;
  for (let i = 0; i < (symmetry ? 40 : 1200); i++) {
    const terrain = drawTerrain(rng, orbits, ratio, specials);
    const camps = drawPositions(rng, playerCount, perPlayer, orbits, symmetry);
    const score = judge(camps, terrain, Boolean(symmetry)) + rng.next() * (symmetry ? 1.5 : 0.3);
    if (!best || score < best.score) best = { score, terrain, camps };
  }
  const veteranType = rng.pick(TOWERS.watch.to);
  return { terrain: best.terrain, camps: best.camps, gift: veteranType };
}

export function createGame({ players, seed, pace = 'normal', density = 'normal', modules = PRESETS.expert.modules }) {
  if (players.length < 2 || players.length > 4) throw new Error('Il faut de 2 à 4 joueurs.');
  const board = generateBoard({ playerCount: players.length, seed, density, modules });
  const towers = [];
  board.camps.forEach((cells, owner) => {
    cells.forEach((cell, i) => {
      const type = i === 0 && modules.branches ? board.gift : 'watch';
      towers.push({ id: `${owner}-${i}`, owner, cell, type, hp: TOWERS[type].hp, rampart: 0, veteran: false, momentum: false, repaired: false });
    });
    // Compensation : certains rangs dans la manche sont un peu moins favorables.
    const bonus = modules.tactics ? RULES.startRampart[players.length][owner] : 0;
    for (let i = 0; i < bonus; i++) towers[towers.length - cells.length + (i % cells.length)].rampart += 1;
  });
  return {
    version: 1, seed, pace, density, modules: { ...modules },
    terrain: board.terrain,
    towers,
    players: players.map((p, id) => ({
      id, name: p.name?.trim() || PLAYER_COLORS[id].defaultName, color: PLAYER_COLORS[id].id,
      kind: p.kind ?? 'human', level: p.level ?? 'knight',
      alive: true, rank: null, eliminatedAt: null, damage: 0, kills: 0, dragon: Boolean(modules.powers),
      ...(modules.economy ? { gold: RULES.gold.start[players.length][id] } : {}),
    })),
    current: 0, round: 1, turn: 1, winner: null, omen: null,
    ...(modules.scars ? { ground: Array(board.terrain.length).fill(0), groundBy: Array(board.terrain.length).fill(null) } : {}),
  };
}
