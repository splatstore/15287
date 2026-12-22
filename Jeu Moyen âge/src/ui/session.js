import { PRESETS } from '../core/config.js';
import { applyAction } from '../core/engine.js';
import { createGame } from '../core/generator.js';
import { store } from './dom.js';
import { chronicleLine } from './texts.js';

const KEY = 'avant-hiver.partie.v1';

/** Une partie en cours : état, chronique, annulation et sauvegarde. Aucun affichage ici. */
export class Session {
  constructor(setup, state = createGame(setup), log = []) {
    this.setup = setup;
    this.state = state;
    this.log = log;
    this.past = [];
  }

  static resume() {
    const saved = store.get(KEY);
    if (saved?.state?.version !== 1 || !Array.isArray(saved.state.towers)) return null;
    // Parties enregistrées avant les options : elles suivaient toutes les règles.
    saved.state.modules ??= { ...PRESETS.expert.modules };
    saved.setup.modules ??= { ...PRESETS.expert.modules };
    return new Session(saved.setup, saved.state, saved.log);
  }

  get player() { return this.state.players[this.state.current]; }
  get over() { return this.state.winner !== null; }
  get canUndo() { return this.past.length > 0; }

  commit(action) {
    // On ne revient qu'à une décision humaine : annuler efface aussi les réponses de l'IA.
    if (this.player.kind === 'human') this.past.push({ state: this.state, count: this.log.length });
    const { round } = this.state;
    const { state, events } = applyAction(this.state, action);
    for (const e of events) {
      const line = chronicleLine(e, state);
      if (line) this.log.push({ ...line, round: e.type === 'season' ? round + 1 : round });
    }
    this.state = state;
    this.save();
    return events;
  }

  undo() {
    const last = this.past.pop();
    if (!last) return;
    this.state = last.state;
    this.log.length = last.count;
    this.save();
  }

  save() {
    if (this.over) store.remove(KEY);
    else store.set(KEY, { setup: this.setup, state: this.state, log: this.log });
  }

  static forget() { store.remove(KEY); }
}
