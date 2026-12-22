/**
 * Banc d'équilibrage : fait jouer l'IA contre elle-même, sur plusieurs cœurs.
 *   npm run simulate -- [parties] [tout | sieges | doctrines | niveaux] [discovery | strategist | expert]
 * sieges : équilibre selon l'ordre de jeu ; doctrines : tournoi des quatre
 * branches ; niveaux : les niveaux d'IA s'affrontent.
 */
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { createGame } from '../src/core/generator.js';
import { applyAction } from '../src/core/engine.js';
import { chooseAction } from '../src/ai/ai.js';
import { createRng } from '../src/core/rng.js';
import { PRESETS, TOWERS } from '../src/core/config.js';

/** « discovery+powers+events » : un mode, plus des options. */
const modulesOf = (spec) => {
  const [base, ...extra] = spec.split('+');
  return { ...PRESETS[base].modules, ...Object.fromEntries(extra.map((k) => [k, true])) };
};

/** Joue une partie et renvoie ses statistiques. */
function play({ count, g, levels, doctrines, preset }) {
  const rng = createRng(g * 7919 + 13);
  let state = createGame({ seed: g + 1, modules: modulesOf(preset), players: Array.from({ length: count }, () => ({ kind: 'ai' })) });
  const r = { count, actions: {}, built: {}, evolved: Array.from({ length: count }, () => []), kills: 0, winterKills: 0, falls: 0, markets: 0, bought: 0, thinking: 0, moves: 0 };
  while (state.winner === null) {
    const t = performance.now();
    const p = state.current, doctrine = doctrines?.[p];
    const allow = doctrine && ((a) => a.type !== 'upgrade' || TOWERS[a.to].branch === doctrine);
    const action = chooseAction(state, levels[p], rng.next, allow);
    r.thinking += performance.now() - t; r.moves++;
    r.actions[action.type] = (r.actions[action.type] ?? 0) + 1;
    if (action.type === 'upgrade') {
      r.built[action.to] = (r.built[action.to] ?? 0) + 1;
      if (!r.evolved[state.current].includes(action.to)) r.evolved[state.current].push(action.to);
    }
    if (action.type === 'build') r[action.kind === 'market' ? 'markets' : 'bought']++;
    const out = applyAction(state, action);
    for (const e of out.events) if (e.type === 'destroy') { r.kills++; if (e.cause === 'winter') r.winterKills++; if (e.cause === 'fall') r.falls++; }
    state = out.state;
    if (state.turn > 600) throw new Error(`Partie sans fin (${count} joueurs, graine ${g + 1})`);
  }
  return { ...r, winner: state.winner, byCount: state.byCount, rounds: state.round, gold: state.players[state.winner].gold ?? 0, voids: state.ground?.filter((g) => g === 4).length ?? 0 };
}

function report(count, results) {
  const n = results.length, pct = (a, b) => `${((100 * a) / b).toFixed(0)}%`;
  const sum = (f) => results.reduce((s, r) => s + f(r), 0);
  const tally = (key) => results.reduce((acc, r) => { for (const [k, v] of Object.entries(r[key])) acc[k] = (acc[k] ?? 0) + v; return acc; }, {});
  const rounds = results.map((r) => r.rounds).sort((a, b) => a - b), moves = sum((r) => r.moves);
  console.log(`\n${count} joueurs, ${n} parties`);
  console.log('  victoires par siège :', Array.from({ length: count }, (_, p) => pct(sum((r) => (r.winner === p ? 1 : 0)), n)).join(' / '));
  console.log('  manches (min / médiane / max) :', rounds[0], '/', rounds[n >> 1], '/', rounds.at(-1));
  console.log('  décidées au nombre de tours :', pct(sum((r) => (r.byCount ? 1 : 0)), n));
  console.log('  tours détruites par l’hiver :', pct(sum((r) => r.winterKills), sum((r) => r.kills)));
  console.log('  tours poussées dans un gouffre :', pct(sum((r) => r.falls), sum((r) => r.kills)), '| gouffres en fin de partie :', (sum((r) => r.voids) / n).toFixed(1));
  if (sum((r) => r.markets + r.bought)) console.log('  bâtis par partie : tours', (sum((r) => r.bought) / n).toFixed(1), '| marchés', (sum((r) => r.markets) / n).toFixed(1), '| or restant au vainqueur', (sum((r) => r.gold) / n).toFixed(1));
  console.log('  actions :', Object.entries(tally('actions')).map(([k, v]) => `${k} ${pct(v, moves)}`).join(', '));
  console.log('  évolutions (nombre, victoires de qui la construit) :');
  for (const [k, v] of Object.entries(tally('built')).sort((a, b) => b[1] - a[1])) {
    const who = sum((r) => r.evolved.filter((l) => l.includes(k)).length), won = sum((r) => (r.evolved[r.winner].includes(k) ? 1 : 0));
    console.log(`    ${TOWERS[k].name.padEnd(18)} ${String(v).padStart(4)}   ${pct(won, who)}`);
  }
  console.log('  réflexion moyenne :', (sum((r) => r.thinking) / moves).toFixed(1), 'ms');
}

/** Tableau « ligne contre colonne » : chaque duel se joue sur les deux sièges. */
function reportDuels(names, results) {
  const key = (r, p) => r.doctrines?.[p] ?? r.levels[p];
  console.log('\nVictoires de la ligne contre la colonne');
  console.log(' '.repeat(10) + names.map((n) => n.padStart(9)).join('') + '    total');
  for (const a of names) {
    const cells = names.map((b) => {
      const met = results.filter((r) => (key(r, 0) === a && key(r, 1) === b) || (key(r, 0) === b && key(r, 1) === a));
      return a === b ? null : [met.filter((r) => key(r, r.winner) === a).length, met.length];
    });
    const [w, n] = cells.filter(Boolean).reduce(([x, y], [i, j]) => [x + i, y + j], [0, 0]);
    console.log(a.padEnd(10) + cells.map((c) => (c ? `${Math.round((100 * c[0]) / c[1])}%` : '-').padStart(9)).join('') + `${Math.round((100 * w) / n)}%`.padStart(9));
  }
}

/** Répartit les parties à la demande : un cœur libre reçoit aussitôt la suite. */
function runAll(jobs) {
  const queue = [...jobs], results = [];
  const count = Math.max(1, availableParallelism() - 2);
  return Promise.all(Array.from({ length: count }, () => new Promise((ok, ko) => {
    const worker = new Worker(new URL(import.meta.url));
    const feed = () => (queue.length ? worker.postMessage(queue.splice(0, 4)) : worker.terminate().then(ok));
    worker.on('message', (batch) => { results.push(...batch); feed(); });
    worker.on('error', ko);
    feed();
  }))).then(() => results);
}

const DOCTRINES = ['archers', 'keep', 'siege', 'sanctum'], LEVELS = ['squire', 'knight', 'lord'];
const pairs = (list) => list.flatMap((a) => list.filter((b) => b !== a).map((b) => [a, b]));

if (isMainThread) {
  const games = Number(process.argv[2] ?? 100), mode = process.argv[3] ?? 'tout', preset = process.argv[4] ?? 'expert';
  const seeds = (n) => Array.from({ length: n }, (_, g) => g);
  const suites = {
    // Le premier siège se joue à peu de chose : on double les parties à deux pour le mesurer.
    sieges: () => [2, 2, 3, 4].flatMap((count, i) => seeds(games).map((g) => ({ suite: 'sieges', count, g: i ? g : g + 5000, levels: Array(count).fill('knight') }))),
    doctrines: () => pairs(DOCTRINES).flatMap((d) => seeds(Math.ceil(games / 3)).map((g) => ({ suite: 'doctrines', count: 2, g, levels: ['knight', 'knight'], doctrines: d }))),
    niveaux: () => pairs(LEVELS).flatMap((l) => seeds(Math.ceil(games / 5)).map((g) => ({ suite: 'niveaux', count: 2, g, levels: l }))),
  };
  const chosen = mode === 'tout' ? Object.keys(suites) : [mode];
  // Toutes les mesures partagent la même file : la machine n'est jamais surchargée.
  const results = await runAll(chosen.flatMap((name) => suites[name]().map((job) => ({ ...job, preset }))));
  const of = (name) => results.filter((r) => r.suite === name);
  if (chosen.includes('sieges')) for (const count of [2, 3, 4]) report(count, of('sieges').filter((r) => r.count === count));
  if (chosen.includes('doctrines')) reportDuels(DOCTRINES, of('doctrines'));
  if (chosen.includes('niveaux')) reportDuels(LEVELS, of('niveaux'));
} else {
  parentPort.on('message', (batch) => parentPort.postMessage(batch.map((job) => ({ ...job, ...play(job) }))));
}
