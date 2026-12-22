import { PRESETS } from '../core/config.js';
import { actionsFor } from '../core/actions.js';
import { towerById, towersOf } from '../core/stats.js';

/** Première partie guidée : mode Découverte contre l'IA la plus facile, avec un conseil à la fois. */

export const GUIDE_SETUP = {
  guided: true, seed: 2024, pace: 'normal', density: 'normal', modules: { ...PRESETS.discovery.modules },
  players: [{ name: 'Maison Corvane', kind: 'human' }, { name: 'Écuyer Aubrac', kind: 'ai', level: 'squire' }],
};

/** Conseil du moment, déduit de la partie elle-même : il suit donc aussi une annulation ou une reprise. */
export function guideStep({ state, selected, mine }) {
  const me = state.players[0];
  const tower = selected ? towerById(state, selected) : null, own = tower?.owner === 0 ? tower : null;
  if (!mine) return { title: "C'est au tour de l'adversaire", text: 'Regardez ce qu\'il fait : il joue avec les mêmes règles que vous.' };

  if (state.round === 1) {
    return own
      ? { title: 'Améliorez-la', text: 'Touchez « Tour fortifiée » : votre tour gagne des PV et frappera plus fort. Une action, et votre tour de jeu est fini.' }
      : { title: 'Vos tours sont cerclées de rouge', text: 'Touchez-en une pour voir ce qu\'elle peut faire.' };
  }
  const mineTowers = towersOf(state, 0);
  const canHit = (t) => actionsFor(state, t).some((a) => a.type === 'attack');
  const strikers = mineTowers.filter(canHit);
  if (me.damage === 0) {
    if (own && canHit(own)) return { title: 'Attaquez !', text: 'La tour ennemie cerclée de rouge affiche les PV qu\'elle va perdre. Touchez-la, puis confirmez.' };
    if (strikers.length) return { title: 'Un ennemi est à portée', text: 'Choisissez votre tour voisine de la sienne.' };
    return own
      ? { title: 'Approchez-vous', text: 'Touchez une case cerclée de blanc pour avancer, ou améliorez encore votre tour avant le combat.' }
      : { title: 'Allez à sa rencontre', text: 'On n\'attaque que sur les huit cases autour de soi. Choisissez une tour à faire avancer.' };
  }
  if (me.kills === 0) return { title: 'Bien visé !', text: 'Concentrez vos coups sur la même tour pour la détruire. Le sol s\'abîme aussi : au troisième coup, la case s\'effondre.' };
  return { title: 'Première tour abattue', text: 'Vous savez tout. Détruisez les autres pour gagner, puis essayez les options à l\'accueil.' };
}
