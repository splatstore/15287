import { MODULES, OMENS, RULES, TERRAINS, TOWERS, WINTER_PACES, WINTER_PHASES, ZONES } from '../core/config.js';
import { repairAmount } from '../core/stats.js';
import { cellName } from '../core/board.js';
import { esc } from './dom.js';
import { shieldSvg, terrainSvg, towerSvg } from './art.js';

/** Textes tirés des données : si un chiffre change dans config.js, les règles affichées suivent. */

export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function abilities(type) {
  const t = TOWERS[type].traits, out = [];
  if (TOWERS[type].range > 1) out.push(['Tir lointain', `atteint une cible à ${TOWERS[type].range} cases.`]);
  if (t.finisher) out.push(['Coup de grâce', `+${t.finisher} en attaque contre une tour déjà blessée.`]);
  if (t.riposte) out.push(['Riposte', `inflige ${t.riposte} à tout attaquant voisin, si elle survit.`]);
  if (t.auraDef) out.push(['Protectrice', `+${t.auraDef} en défense aux tours alliées voisines.`]);
  if (t.breach) out.push(['Brèche', 'ignore les remparts de la cible.']);
  if (t.splash) out.push(['Éclats', `inflige ${t.splash} aux tours ennemies accolées à la cible.`]);
  if (t.auraHeal) out.push(['Bénédiction', `rend ${t.auraHeal} PV à cette tour et à ses voisines alliées au début du tour.`]);
  if (t.auraAtk) out.push(['Ferveur', `+${t.auraAtk} en attaque aux tours alliées voisines.`]);
  if (t.income) return [['Commerce', `rapporte ${t.income} or au début de votre tour, jusqu'à la manche ${RULES.gold.until}.`]];
  if (t.immobile) out.push(['Enracinée', 'ne peut pas se redéployer.']);
  return out;
}

const the = { watch: 'la', bastion: 'la', castle: 'le', archers: 'la', falcons: 'le', keep: 'le', fortress: 'la', siege: 'la', trebuchet: 'le', sanctum: 'le', circle: 'le', market: 'le' };
const towerLabel = (type) => TOWERS[type].name[0].toLowerCase() + TOWERS[type].name.slice(1);
const named = (type, cell) => `${the[type]} ${towerLabel(type)} (${cellName(cell)})`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** Ligne de chronique pour un événement, ou null s'il n'y figure pas. */
export function chronicleLine(e, state) {
  const who = (id) => state.players[id].name;
  switch (e.type) {
    case 'attack': {
      const loss = [e.hpLoss && `−${e.hpLoss} PV`, e.absorbed && `${plural(e.absorbed, 'rempart')} brisé${e.absorbed > 1 ? 's' : ''}`].filter(Boolean).join(', ');
      return { owner: e.owner, text: `${cap(named(e.kind, e.from))} ${e.assault ? 'donne l\'assaut contre' : 'frappe'} ${named(e.targetKind, e.to)} : ${loss}.${e.cost ? ` Elle y laisse ${e.cost} PV.` : ''}` };
    }
    case 'push': return e.result === 'fall' ? null
      : { owner: e.owner, text: `${cap(named(e.kind, e.from))} repousse ${named(e.targetKind, e.at)}${e.to === null ? ', qui se fracasse' : ` jusqu'en ${cellName(e.to)}`} : −${e.hpLoss} PV.` };
    case 'ground': {
      const gone = e.cells.filter((c) => c.level === 4).map((c) => cellName(c.cell));
      return gone.length ? { owner: null, strong: true, text: gone.length > 1 ? `Les cases ${gone.join(', ')} s'effondrent.` : `La case ${gone[0]} s'effondre.` } : null;
    }
    case 'splash': return { owner: null, text: `Les éclats touchent ${named(e.kind, e.cell)} : −${e.damage} PV.` };
    case 'riposte': return { owner: e.by, text: `Riposte contre ${named(e.kind, e.cell)} : −${e.damage} PV.` };
    case 'destroy': return e.cause === 'abandon' ? { owner: e.owner, text: `${cap(named(e.kind, e.cell))} de ${who(e.owner)} ferme.` } : { owner: e.owner, strong: true, text: e.cause === 'fall' ? `${who(e.by)} précipite ${the[e.kind]} ${towerLabel(e.kind)} de ${who(e.owner)} dans le gouffre en ${cellName(e.cell)} !` : `${cap(named(e.kind, e.cell))} de ${who(e.owner)} s'effondre${e.cause === 'winter' ? ' sous la neige' : ''}.` };
    case 'build': return { owner: e.owner, text: `${who(e.owner)} bâtit ${e.kind === 'market' ? 'un' : 'une'} ${towerLabel(e.kind)} en ${cellName(e.cell)} pour ${e.price} or.` };
    case 'loot': return { owner: e.owner, text: `${who(e.owner)} pille ${e.amount} or en ${cellName(e.cell)}.` };
    case 'dry': return { owner: null, strong: true, text: 'Les caisses sont vides : plus aucun revenu. L\'or ne vient plus que du pillage.' };
    case 'plunder': return { owner: e.owner, text: `Butin : +${e.amount} PV en ${cellName(e.cell)}.` };
    case 'consolidate': return { owner: e.owner, text: `${cap(named(e.kind, e.cell))} est ${state.modules.tactics ? 'consolidé' : 'réparé'}${the[e.kind] === 'la' ? 'e' : ''} : ${[e.heal && `+${e.heal} PV`, e.rampart && `+${plural(e.rampart, 'rempart')}`].filter(Boolean).join(', ')}.` };
    case 'upgrade': return { owner: e.owner, text: `En ${cellName(e.cell)}, ${the[e.from]} ${towerLabel(e.from)} devient ${towerLabel(e.to)}.` };
    case 'redeploy': return { owner: e.owner, text: `${cap(the[e.kind])} ${towerLabel(e.kind)} passe de ${cellName(e.from)} à ${cellName(e.to)}.` };
    case 'pass': return { owner: e.owner, text: `${who(e.owner)} ne peut rien faire.` };
    case 'dragon': return { owner: e.owner, strong: true, text: `Le dragon de ${who(e.owner)} brûle ${e.line === 'row' ? `la ligne ${e.index + 1}` : `la colonne ${'ABCDE'[e.index]}`} : ${plural(e.hits.length, 'tour')} touchée${e.hits.length > 1 ? 's' : ''}.` };
    case 'omen': return { owner: null, strong: true, text: `${OMENS[e.kind].warn}, à la fin de la manche ${e.round}.` };
    case 'strike': return { owner: null, strong: true, text: `${OMENS[e.kind].name} : ${e.hits.length ? `${plural(e.hits.length, 'tour')} touchée${e.hits.length > 1 ? 's' : ''}` : 'aucune tour touchée'}.` };
    case 'season': return { owner: null, strong: true, text: `${WINTER_PHASES[e.phase].name} : l'hiver se durcit.` };
    case 'winter': return { owner: null, text: `L'hiver mord ${plural(e.hits.length, 'tour')}.` };
    case 'eliminate': return { owner: e.player, strong: true, text: `${who(e.player)} est hors de combat.` };
    case 'limit': return { owner: null, strong: true, text: `Dernière manche : on compte les tours restantes.` };
    case 'victory': return { owner: e.player, strong: true, text: `${who(e.player)} l'emporte !` };
    default: return null;
  }
}

const card = (k, tactics) => {
  const list = abilities(k).filter(([n]) => tactics || n !== 'Brèche');
  return `<div class="kind">${towerSvg(k, 'azure', 74)}<div><h4>${TOWERS[k].name} <small>niveau ${TOWERS[k].level}</small></h4>
    <p class="nums">${TOWERS[k].hp} PV, attaque ${TOWERS[k].atk}, défense ${TOWERS[k].def}</p>
    <ul>${list.map(([n, d]) => `<li><b>${n}</b> : ${d}</li>`).join('') || `<li>${TOWERS[k].pitch}</li>`}</ul></div></div>`;
};
const row = (keys, tactics) => `<div class="branch">${keys.map((k) => card(k, tactics)).join('')}</div>`;

/** Règles de la partie choisie : une option décochée n'y apparaît pas. */
export function rulesHtml({ modules: m, pace }) {
  const w = WINTER_PACES[pace].starts;
  const place = (d) => `${d.corner} sur les bords et angles, ${d.inner} à l'intérieur, ${d.center} au centre`;
  const section = (title, body, on = true) => (on ? `<section><h3>${title}</h3>${body}</section>` : '');
  return section('Le but', `<p>Détruisez toutes les tours adverses. À votre tour, choisissez une de vos tours et faites <b>une seule action</b>.${m.economy ? ' Vous pouvez aussi bâtir.' : ''}</p>`)
  + section('Les actions', `<ul>
    <li><b>Attaquer</b> une tour ennemie sur l'une des huit cases autour. Elle perd votre attaque moins sa défense, et le résultat exact s'affiche avant de confirmer.</li>
    <li><b>Améliorer</b> : la tour passe au niveau suivant, plus solide et plus forte.${m.tactics ? ' Le niveau 3 est réservé aux tours vétéranes, qui ont déjà combattu.' : ''}</li>
    <li>${m.tactics ? `<b>Consolider</b> : +${RULES.consolidate.heal} PV et +${RULES.consolidate.rampart} remparts` : `<b>Réparer</b> : +${repairAmount(m)} PV`}${m.winter || m.economy ? '' : '. Chaque tour ne peut être réparée qu’une fois dans la partie'}.</li>
    <li><b>Se déplacer</b> d'une case${m.winter ? '' : ", toujours en s'approchant d'un ennemi : on ne recule pas"}.</li></ul>
    ${m.winter ? '' : `<p>Si personne n'a gagné à la manche ${RULES.roundLimit}, le plus de tours l'emporte, puis le plus de PV.</p>`}`)
  + section('Les tours', `<p>Toutes les maisons ont accès aux mêmes tours : la couleur indique seulement à qui elles sont.</p>${m.branches
    ? `<p>La tour de guet (${TOWERS.watch.hp} PV, attaque ${TOWERS.watch.atk}, défense ${TOWERS.watch.def}) choisit l'une de ces quatre voies.</p>${TOWERS.watch.to.map((k) => row([k, ...TOWERS[k].to], m.tactics)).join('')}`
    : row(['watch', 'bastion', 'castle'], m.tactics)}`)
  + section(MODULES.scars.name, `<p>Le sol garde la trace de chaque coup, de chaque tour détruite${m.powers || m.events ? ' et de chaque catastrophe' : ''}.</p>
    <ul><li><b>Un coup</b> : la case est marquée, sans effet.</li><li><b>Deux coups</b> : le sol est fissuré, −1 en défense pour la tour posée dessus.</li>
    <li><b>Trois coups</b> : la case s'effondre et plus personne ne peut y aller. Si une tour s'y trouve, elle la retient jusqu'à son départ ou sa chute.</li></ul>
    <p>Le plateau n'est jamais coupé en deux : une case indispensable reste fissurée.</p>`, m.scars)
  + section(MODULES.maneuvers.name, `<p>Contre une tour voisine, choisissez comment frapper :</p>
    <ul><li><b>Attaquer</b> : le coup normal, sans risque.</li>
    <li><b>Assaut</b> : +${RULES.assault.bonus} dégâts, mais votre tour perd ${RULES.assault.cost} PV. Parfait pour achever, dangereux si vous êtes blessé.</li>
    <li><b>Repousser</b> : −${RULES.push.damage} PV et la cible recule d'une case, droit devant vous.${m.scars ? ' S\'il y a un gouffre derrière, elle tombe et disparaît.' : ''} Si le bord ou une tour la bloque, elle perd ${RULES.push.crash} PV de plus, et la tour heurtée ${RULES.push.crash} aussi. On ne repousse pas une tour de niveau supérieur.</li></ul>
    <p>Avant d'agir, regardez ce qui se trouve derrière vos tours : c'est là que l'ennemi voudra les envoyer.</p>`, m.maneuvers)
  + section(MODULES.economy.name, `<p>Attaquer et se déplacer sont gratuits. Tout le reste se paie, et prend votre action comme avant.</p>
    <div class="kind">${towerSvg('market', 'azure', 74)}<div><h4>${TOWERS.market.name}</h4><p class="nums">${TOWERS.market.hp} PV, défense ${TOWERS.market.def}, ne combat pas</p><p>Rapporte ${TOWERS.market.traits.income} or à chaque tour. Il ne suffit pas à rester en jeu : sans tour, vous êtes éliminé et vos marchés ferment.</p></div></div>
    <ul><li><b>Revenus</b> : ${RULES.gold.base} or au début de votre tour, plus ${TOWERS.market.traits.income} par marché, jusqu'à la manche ${RULES.gold.until}. Ensuite les caisses sont vides : il faut conclure.</li>
    <li><b>Bâtir</b>, sur une case libre à côté d'une de vos tours : tour de guet ${RULES.gold.build.watch} or, marché ${RULES.gold.build.market} or. Pas de limite de nombre, mais chaque construction coûte ${RULES.gold.step} or de plus que la précédente du même genre.</li>
    <li><b>Améliorer</b> : ${RULES.gold.upgrade[2]} or pour le niveau 2, ${RULES.gold.upgrade[3]} pour le niveau 3. <b>${m.tactics ? 'Consolider' : 'Réparer'}</b> : ${RULES.gold.repair} or, autant de fois que vous voulez.</li>
    <li><b>Piller</b> : détruire une tour ou un marché ennemi rapporte ${RULES.gold.loot} or, même quand les caisses sont vides.</li></ul>`, m.economy)
  + section(MODULES.powers.name, `<p>Une fois par partie, dès la manche ${RULES.dragon.from}, appelez votre dragon au lieu de jouer une tour. Choisissez une ligne ou une colonne : chaque tour ennemie qui s'y trouve perd ${RULES.dragon.damage} PV, quelle que soit sa défense. Vos tours sont épargnées.</p>`, m.powers)
  + section(MODULES.events.name, `<p>Toutes les ${RULES.omen.every} manches, une catastrophe s'annonce : les cases visées sont marquées en violet. Elle frappe à la fin de la manche suivante, et chaque tour restée dessus perd ${RULES.omen.damage} PV, à qui qu'elle soit. Une tour menacée peut fuir sur n'importe quelle case voisine.</p>
    <ul><li><b>${OMENS.storm.name}</b> : la foudre sur cinq cases dispersées.</li><li><b>${OMENS.quake.name}</b> : toute une ligne ou une colonne.</li><li><b>${OMENS.meteor.name}</b> : une case et celles qui la touchent.</li></ul>`, m.events)
  + section(MODULES.allies.name, `<ul><li><b>Encerclement</b> : +${RULES.flankBonus} en attaque par autre tour à vous voisine de la cible (+${RULES.maxFlank} au plus).</li>
    <li><b>Muraille</b> : deux de vos tours côte à côte sont reliées et gagnent +${RULES.wallBonus} en défense.</li></ul>`, m.allies)
  + section(MODULES.terrain.name, `<div class="lands">${Object.entries(TERRAINS).filter(([k]) => k !== 'plain' && (m.tactics || k !== 'quarry')).map(([k, t]) => `<div>${terrainSvg(k, 72)}<p><b>${t.name}</b><br>${t.text}</p></div>`).join('')}</div>`, m.terrain)
  + section(MODULES.zones.name, `<ul>${Object.values(ZONES).filter((z) => Object.keys(z.effects).length).map((z) => `<li><b>${z.name}</b> : ${z.text}</li>`).join('')}</ul>`, m.zones)
  + section(MODULES.tactics.name, `<ul><li><b>Remparts</b> : ils encaissent les dégâts avant les PV (${RULES.maxRampart} au plus par tour).</li>
    <li><b>Élan</b> : une tour qui se déplace gagne +${RULES.momentum} en attaque à votre prochain tour.</li>
    <li><b>Butin</b> : détruire une tour rend ${RULES.plunderHeal} PV à l'attaquante.</li></ul>`, m.tactics)
  + section(MODULES.winter.name, `<p>À la fin de chaque manche, la neige retire des PV aux tours exposées, sans tenir compte de leur défense.</p>
    <ul>${WINTER_PHASES.map((ph, i) => `<li><b>${ph.name}</b>, dès la manche ${w[i]} : ${place(ph.damage)}.${ph.noRegen ? ' Les soins de début de tour cessent.' : ''}</li>`).join('')}</ul>`, m.winter);
}

export { shieldSvg };
