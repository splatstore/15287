import { RULES, TERRAINS, TOWERS, ZONES } from '../core/config.js';
import { cellName, lineCells, zoneOf } from '../core/board.js';
import { actionsFor, buildCells, whyIllegal, whyNoDragon, whyTooPoor } from '../core/actions.js';
import { attackOf, consolidationOf, defenseOf, evolutionsOf, forecastAttack, forecastPush, isMarket, maxHp, newPiece, priceOf, towerAt, towerById } from '../core/stats.js';
import { DOOMED, groundAt, VOID } from '../core/ground.js';
import { dangerFor } from '../core/threat.js';
import { winterDamage } from '../core/engine.js';
import { esc } from './dom.js';
import { coinSvg, shieldSvg, terrainSvg, towerSvg } from './art.js';
import { flameSvg } from './spectacle.js';
import { GROUND_NAMES, groundArt } from './scars.js';
import { abilities, plural, signed } from './texts.js';

/** Panneau latéral : décrit la sélection et propose les actions légales. Rend du HTML, ne modifie rien. */

const breakdown = ({ total, parts }, label) => `<div class="stat"><span>${label}</span><strong>${total}</strong>
  <small>${parts.map((p, i) => (i ? `${signed(p.value)} ${p.label.toLowerCase()}` : `${p.value} de base`)).join('<br>')}</small></div>`;

function placeHtml(state, cell) {
  const terrain = TERRAINS[state.terrain[cell]], zone = ZONES[zoneOf(cell)], cold = winterDamage(state, cell);
  const level = groundAt(state, cell);
  if (!state.modules.terrain && !state.modules.zones && !cold && !level) return '';
  const soil = ['', 'encore un coup et il se fissure.', '−1 en défense ici. Encore un coup et il cédera.', '−1 en défense ici. La case s\'effondre dès que la tour la quitte ou tombe.'][level];
  return `<ul class="place">${level ? `<li><b>${GROUND_NAMES[level][0].toUpperCase()}${GROUND_NAMES[level].slice(1)}</b> : ${soil}</li>` : ''}${state.modules.terrain ? `<li><b>${terrain.name}</b> : ${terrain.text}</li>` : ''}${state.modules.zones ? `<li><b>${zone.name}</b> : ${zone.text}</li>` : ''}
    ${cold ? `<li class="cold"><b>Hiver</b> : −${cold} PV à la fin de cette manche.</li>` : ''}</ul>`;
}

/** Étiquette de prix ; vide quand l'option Or est décochée. */
const tag = (price) => (price ? `<b class="price">${coinSvg(16)}${price}<span class="sr"> or</span></b>` : '');
const gone = (tower) => (isMarket(tower) ? 'Détruit' : 'Détruite');

function heading(state, tower) {
  const type = TOWERS[tower.type], owner = state.players[tower.owner];
  return `<header class="who p-${owner.color}">${towerSvg(tower.type, owner.color, 78)}<div><h2>${type.name}</h2>
    <p>${shieldSvg(owner.color, 15)} ${esc(owner.name)}, en ${cellName(tower.cell)}</p>
    <p>${isMarket(tower) ? 'Commerce' : `Niveau ${type.level}`}${tower.veteran && state.modules.tactics ? ', vétérane' : ''}${tower.momentum ? ', en élan' : ''}</p></div></header>
    <div class="stats"><div class="stat"><span>Vie</span><strong>${tower.hp}<i>/${maxHp(tower)}</i></strong>${state.modules.tactics ? `<small>${plural(tower.rampart, 'rempart')}</small>` : ''}</div>
    ${isMarket(tower) ? `<div class="stat"><span>Rapporte</span><strong>+${type.traits.income}</strong><small>or par tour</small></div>` : breakdown(attackOf(state, tower), 'Attaque')}${breakdown(defenseOf(state, tower), 'Défense')}</div>
    ${abilities(tower.type).length ? `<ul class="traits">${abilities(tower.type).map(([n, d]) => `<li><b>${n}</b> : ${d}</li>`).join('')}</ul>` : ''}`;
}

const outcome = (f, target) => {
  const main = f.lethal ? gone(target) : `−${f.hpLoss} PV`;
  const extra = [f.absorbed && `${plural(f.absorbed, 'rempart')} brisé${f.absorbed > 1 ? 's' : ''}`, f.riposte && `riposte −${f.riposte}`, f.splash.length && `éclats sur ${plural(f.splash.length, 'autre tour').replace('autre tours', 'autres tours')}`].filter(Boolean);
  return { main, extra: extra.join(', ') };
};

const MODES = { attack: 'Attaquer', assault: 'Assaut', push: 'Repousser' };

/** Résultat d'une façon de frapper, en quelques mots. */
export function modeResult(state, tower, target, mode) {
  if (mode === 'push') {
    const p = forecastPush(state, tower, target);
    return { lethal: p.lethal, short: p.lethal ? 'Abat' : `−${p.hpLoss}`, text: p.result === 'fall' ? 'Chute dans le gouffre' : p.lethal ? 'Détruite' : `−${p.hpLoss} PV, ${p.result === 'crash' ? 'choc' : `recule en ${cellName(p.to)}`}` };
  }
  const h = forecastAttack(state, tower, target, mode === 'assault');
  const text = [h.lethal ? gone(target) : `−${h.hpLoss} PV`, h.cost && `vous −${h.cost}`].filter(Boolean).join(', ');
  return { lethal: h.lethal, short: h.lethal ? 'Abat' : `−${h.hpLoss}`, text };
}

/** Les trois façons de frapper, côte à côte avec leur résultat. */
function modesHtml(state, tower, target, current) {
  return `<div class="modes" role="group" aria-label="Façon de frapper">${Object.entries(MODES).map(([mode, name]) => {
    const why = whyIllegal(state, { type: mode, tower: tower.id, target: target.id }), res = why ? null : modeResult(state, tower, target, mode);
    return `<button data-do="mode" data-mode="${mode}" aria-pressed="${mode === current}" ${why ? 'disabled' : ''} class="${res?.lethal ? 'kill' : ''}"><b>${name}</b><small>${why ?? res.text}</small></button>`;
  }).join('')}</div>`;
}

function pushHtml(state, tower, target) {
  const p = forecastPush(state, tower, target), wall = p.bumped && towerById(state, p.bumped.id);
  const main = {
    fall: 'Derrière elle, c\'est le gouffre : la tour tombe et disparaît, quels que soient ses PV.',
    move: `La tour perd ${p.hpLoss} PV et recule en ${p.to === null ? '' : cellName(p.to)}. Elle ne riposte pas.`,
    crash: `La tour ne peut pas reculer : le choc lui coûte ${p.hpLoss} PV.`,
  }[p.result];
  return `<p class="result">${main}</p>${wall ? `<p class="${wall.owner === tower.owner ? 'warn' : ''}">${wall.owner === tower.owner ? 'Votre' : 'La'} tour en ${cellName(wall.cell)} encaisse aussi le choc : −${p.bumped.damage} PV${p.bumped.lethal ? ', détruite' : ''}.</p>` : ''}`;
}

function strikeHtml(state, tower, target, assault) {
  const h = forecastAttack(state, tower, target, assault), after = Math.min(DOOMED, groundAt(state, target.cell) + RULES.scars.hit + (h.lethal ? RULES.scars.ruin : 0));
  const list = ({ parts }) => parts.map((p) => `<li><span>${p.label}</span><b>${signed(p.value)}</b></li>`).join('');
  return `<div class="versus"><div><h4>Attaque ${h.attack.total}</h4><ul>${list(h.attack)}</ul></div><div><h4>Défense ${h.defense.total}</h4><ul>${list(h.defense)}</ul></div></div>
    <p class="result">${h.damage} dégâts : ${[h.absorbed && `${plural(h.absorbed, 'rempart')} brisé${h.absorbed > 1 ? 's' : ''}`, h.lethal ? (isMarket(target) ? 'le marché est détruit' : 'la tour est détruite') : `${h.hpLoss} PV perdus`].filter(Boolean).join(', ')}.</p>
    ${h.lethal && state.modules.economy ? `<p class="gain">${coinSvg(16)} Vous pillez ${RULES.gold.loot} or.</p>` : ''}
    ${h.cost ? `<p class="warn">Votre tour perd ${h.cost} PV dans l'assaut.</p>` : ''}
    ${h.riposte ? `<p class="warn">Riposte : votre tour perd ${h.riposte} PV${h.riposteLethal ? ' et sera détruite' : ''}.</p>` : ''}
    ${h.splash.map((x) => `<p>Éclats en ${cellName(towerById(state, x.id).cell)} : −${x.damage} PV${x.lethal ? ', tour détruite' : ''}.</p>`).join('')}
    ${state.modules.scars ? `<p class="soil">${after === DOOMED ? (h.lethal ? 'La case va s\'effondrer avec.' : 'La case cédera dès que plus rien ne la retiendra.') : `La case devient : ${GROUND_NAMES[after]}.`}</p>` : ''}`;
}

/** Risque couru avant votre prochain tour, en une phrase. */
function dangerHtml(state, tower) {
  const d = dangerFor(state, tower);
  const dragons = state.modules.powers && state.players.some((p) => p.id !== tower.owner && p.alive && p.dragon);
  const more = dragons ? ` Un souffle de dragon ennemi peut ${d.damage ? 'ajouter' : 'encore lui coûter'} ${RULES.dragon.damage} PV.` : '';
  if (d.fall) return '<p class="danger deadly"><b>Danger de mort</b> : un ennemi peut la pousser dans le gouffre.</p>';
  if (d.lethal) return `<p class="danger deadly"><b>Danger de mort</b> : ${isMarket(tower) ? 'il' : 'elle'} peut perdre ${d.damage} PV avant votre prochain tour.</p>`;
  return d.damage ? `<p class="danger"><b>Danger</b> : jusqu'à −${d.damage} PV avant votre prochain tour.${more}</p>`
    : `<p class="danger safe"><b>Hors de portée</b> : aucune tour ennemie ne peut ${isMarket(tower) ? 'le' : 'la'} frapper au prochain tour.${more}</p>`;
}

/** Prévision détaillée du coup visé, avant confirmation. */
export function aimHtml(state, action) {
  const tower = towerById(state, action.tower);
  if (action.target) {
    const target = towerById(state, action.target);
    return `<div class="aim"><h3>${TOWERS[tower.type].name} contre ${TOWERS[target.type].name.toLowerCase()} (${cellName(target.cell)})</h3>
      ${state.modules.maneuvers ? modesHtml(state, tower, target, action.type) : ''}
      ${action.type === 'push' ? pushHtml(state, tower, target) : strikeHtml(state, tower, target, action.type === 'assault')}
      <div class="row"><button class="primary" data-do="confirm">${MODES[action.type]}</button><button data-do="cancel">Annuler</button></div></div>`;
  }
  // Redéploiement : on compare la tour ici et là-bas.
  const moved = { ...tower, cell: action.cell };
  const after = { ...state, towers: state.towers.map((t) => (t.id === tower.id ? moved : t)) };
  const row = (label, a, b) => `<li><span>${label}</span><b>${a === b ? a : `${a} → ${b}`}</b></li>`;
  return `<div class="aim"><h3>Se déplacer en ${cellName(action.cell)}</h3>
    <ul class="compare">${row('Attaque', attackOf(state, tower).total, attackOf(after, moved).total)}${row('Défense', defenseOf(state, tower).total, defenseOf(after, moved).total)}
    ${row('PV en danger', dangerFor(state, tower).damage, dangerFor(state, tower, action.cell).damage)}
    ${state.modules.winter ? row("Morsure de l'hiver", winterDamage(state, tower.cell), winterDamage(state, action.cell)) : ''}</ul>
    ${state.modules.tactics ? `<p>Élan : +${RULES.momentum} en attaque à votre prochain tour.</p>` : ''}${placeHtml(state, action.cell)}
    <div class="row"><button class="primary" data-do="confirm">Se déplacer</button><button data-do="cancel">Annuler</button></div></div>`;
}

function actionsHtml(state, tower) {
  const list = actionsFor(state, tower), color = state.players[tower.owner].color;
  const attacks = list.filter((a) => a.type === 'attack'), moves = list.filter((a) => a.type === 'redeploy');
  const strikes = attacks.map((a) => {
    const target = towerById(state, a.target), o = outcome(forecastAttack(state, tower, target), target);
    return `<button class="strike" data-do="aim" data-target="${a.target}">${shieldSvg(state.players[target.owner].color, 20)}<span>${TOWERS[target.type].name} (${cellName(target.cell)})${o.extra ? `<small>${o.extra}</small>` : ''}</span><b>${o.main}</b></button>`;
  }).join('');

  const repairPrice = tag(priceOf(state, { type: 'consolidate' }));
  const gain = consolidationOf(state, tower), blocked = whyIllegal(state, { type: 'consolidate', tower: tower.id });
  const evolutions = evolutionsOf(state, tower).map((to) => {
    const t = TOWERS[to], why = whyIllegal(state, { type: 'upgrade', tower: tower.id, to });
    return `<button class="evolve" data-do="upgrade" data-to="${to}" ${why ? 'disabled' : ''}>${towerSvg(to, color, 46)}<span><b>${t.name}</b>
      <small>${t.hp} PV, attaque ${t.atk}, défense ${t.def}<br>${why ?? t.pitch}</small></span>${tag(priceOf(state, { type: 'upgrade', to }))}</button>`;
  }).join('');

  const repair = `<button class="wide" data-do="consolidate" ${blocked ? 'disabled' : ''}><b>${state.modules.tactics ? 'Consolider' : 'Réparer'}</b><small>${blocked ?? [gain.heal && `+${gain.heal} PV`, gain.rampart && `+${plural(gain.rampart, 'rempart')}`].filter(Boolean).join(', ')}</small>${repairPrice}</button>`;
  if (isMarket(tower)) return `${dangerHtml(state, tower)}${placeHtml(state, tower.cell)}<section>${repair}<p class="none">Gardez une tour à côté : un marché ne sait pas se défendre.</p></section>`;

  return `${dangerHtml(state, tower)}${placeHtml(state, tower.cell)}<section><h3>Attaquer</h3>${strikes || '<p class="none">Aucune tour ennemie à portée.</p>'}</section>
    <section><h3>Défendre</h3>
      ${repair}
      ${evolutions}
      <p class="none">${moves.length ? 'Pour vous déplacer, touchez une case cerclée de blanc.' : TOWERS[tower.type].traits.immobile ? 'Une forteresse ne se déplace pas.' : 'Cette tour ne peut pas se déplacer pour l’instant.'}</p></section>`;
}

/** Ce qu'on peut bâtir, avec son prix. `cell` : directement sur cette case. */
function buildButtons(state, cell = null) {
  if (!state.modules.economy) return '';
  const color = state.players[state.current].color, room = buildCells(state).length;
  return `<section><h3>${cell === null ? 'Bâtir' : 'Bâtir ici'}</h3>${Object.keys(RULES.gold.build).map((kind) => {
    const t = TOWERS[kind], why = whyTooPoor(state, { type: 'build', kind }) ?? (room ? null : 'Aucune case libre près de vos tours.');
    const text = isMarket({ type: kind }) ? `${t.hp} PV, rapporte ${t.traits.income} or par tour` : `${t.hp} PV, attaque ${t.atk}, défense ${t.def}`;
    return `<button class="evolve" data-do="build" data-kind="${kind}" ${cell === null ? '' : `data-cell="${cell}"`} ${why ? 'disabled' : ''}>${towerSvg(kind, color, 40)}<span><b>${t.name}</b><small>${why ?? text}</small></span>${tag(priceOf(state, { type: 'build', kind }))}</button>`;
  }).join('')}</section>`;
}

function buildHtml(state, action) {
  const { kind, cell } = action, t = TOWERS[kind], market = isMarket({ type: kind }), price = priceOf(state, action);
  let risk = '';
  if (cell !== null) {
    const piece = newPiece(state, kind, cell), after = { ...state, towers: [...state.towers, piece] };
    risk = dangerHtml(after, piece) + placeHtml(state, cell);
  }
  return `<div class="aim"><h3>${market ? 'Bâtir un marché' : 'Bâtir une tour de guet'}${cell === null ? '' : ` en ${cellName(cell)}`}</h3>
    <p>${cell === null ? 'Touchez une case cerclée de blanc, à côté d\'une de vos tours.' : market ? `Il rapportera ${t.traits.income} or au début de chacun de vos tours, jusqu'à la manche ${RULES.gold.until}.` : t.pitch}</p>${risk}
    <p class="soil">${market ? 'Le prochain marché' : 'La prochaine tour'} coûtera ${price + RULES.gold.step} or.</p>
    <div class="row"><button class="primary" data-do="confirm" ${cell === null ? 'disabled' : ''}>Bâtir ${tag(price)}</button><button data-do="cancel">Annuler</button></div></div>`;
}

/** Bouton du dragon, présent tant que le joueur ne l'a pas appelé. */
function dragonButton(state) {
  if (!state.modules.powers || !state.players[state.current].dragon) return '';
  const why = whyNoDragon(state);
  return `<button class="dragon" data-do="dragon" ${why ? 'disabled' : ''}>${flameSvg(26)}<span><b>Souffle de dragon</b><small>${why ?? `Brûle toute une ligne, −${RULES.dragon.damage} PV, une fois par partie`}</small></span></button>`;
}

function dragonHtml(state, action) {
  const cells = lineCells(action.line, action.index);
  const hits = state.towers.filter((t) => t.owner !== state.current && cells.includes(t.cell));
  return `<div class="aim lines"><h3>Où lâcher le dragon ?</h3>
    <div class="pick">${[['row', 'Ligne'], ['col', 'Colonne']].map(([k, label]) => `<button data-do="line" data-line="${k}" aria-pressed="${k === action.line}">${label}</button>`).join('')}</div>
    <p>Touchez une case du plateau pour choisir la ${action.line === 'row' ? 'ligne' : 'colonne'}.</p>
    ${hits.length ? `<ul class="compare">${hits.map((t) => `<li><span>${TOWERS[t.type].name} (${cellName(t.cell)})</span><b>${t.hp <= RULES.dragon.damage ? 'Détruite' : `−${RULES.dragon.damage} PV`}</b></li>`).join('')}</ul>` : '<p class="warn">Aucune tour ennemie ici.</p>'}
    <div class="row"><button class="primary" data-do="confirm" ${hits.length ? '' : 'disabled'}>Lâcher le dragon</button><button data-do="cancel">Annuler</button></div></div>`;
}

export function panelHtml({ state, selected, cell, aim, mine }) {
  if (aim?.type === 'dragon') return dragonHtml(state, aim);
  if (aim?.type === 'build') return buildHtml(state, aim);
  const player = state.players[state.current];
  const tower = selected ? towerById(state, selected) : null;
  if (aim) return aimHtml(state, aim);
  if (tower) return heading(state, tower) + (mine && tower.owner === state.current ? actionsHtml(state, tower) + dragonButton(state) : placeHtml(state, tower.cell));
  if (cell !== null && groundAt(state, cell) === VOID) {
    return `<header class="who"><svg viewBox="0 0 120 100" width="92" height="77" aria-hidden="true">${groundArt(cell, VOID)}</svg><div><h2>Gouffre</h2><p>Case ${cellName(cell)}</p></div></header>
      <p>Aucune tour ne peut s'y poser.${state.modules.maneuvers ? ' Une tour repoussée ici tombe et disparaît.' : ''}</p>`;
  }
  if (cell !== null && !towerAt(state, cell)) {
    return `<header class="who">${terrainSvg(state.terrain[cell], 92)}<div><h2>${TERRAINS[state.terrain[cell]].name}</h2><p>Case ${cellName(cell)}, libre</p></div></header>${placeHtml(state, cell)}${mine && state.modules.economy && buildCells(state).includes(cell) ? buildButtons(state, cell) : ''}`;
  }
  return mine
    ? `<div class="prompt"><h2>À vous, ${esc(player.name)}</h2><p>Choisissez l'une de vos tours sur le plateau, puis une seule action : attaquer${state.modules.economy ? ', défendre ou bâtir' : ' ou défendre'}.</p></div>${buildButtons(state)}${dragonButton(state)}`
    : `<div class="prompt"><h2>${esc(player.name)} réfléchit</h2><p>Vous pouvez examiner n'importe quelle tour en attendant.</p></div>`;
}
