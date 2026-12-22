/**
 * Toutes les données d'équilibrage du jeu.
 * Ajouter une tour, un terrain ou changer un chiffre se fait ici : le moteur,
 * l'IA et l'interface lisent ces tables et n'ont pas de cas particulier.
 */

export const SIZE = 5;
export const CELL_COUNT = SIZE * SIZE;

/**
 * Caractéristiques :
 *   hp / atk / def : valeurs de base   range : portée (distance de Tchebychev)
 *   to             : évolutions possibles
 * Capacités (traits), toutes facultatives :
 *   riposte      dégâts fixes rendus à un attaquant voisin si la tour survit
 *   breach       les remparts de la cible sont ignorés
 *   splash       dégâts fixes aux tours ennemies accolées à la cible
 *   finisher     bonus d'attaque contre une cible déjà blessée
 *   auraDef      bonus de défense donné aux tours alliées voisines
 *   auraAtk      bonus d'attaque donné aux tours alliées voisines
 *   auraHeal     PV rendus aux tours alliées voisines (et à elle-même) au début du tour
 *   immobile     la tour ne peut plus se redéployer
 *   income       or rapporté au début du tour : c'est un commerce, il ne combat pas
 */
export const TOWERS = {
  watch: {
    name: 'Tour de guet', level: 1, branch: 'base',
    hp: 10, atk: 5, def: 1, range: 1, traits: {},
    to: ['archers', 'keep', 'siege', 'sanctum'], simpleTo: ['bastion'],
    pitch: 'Modeste, mais elle peut tout devenir.',
  },
  // Évolution unique, quand les spécialisations sont désactivées.
  bastion: {
    name: 'Tour fortifiée', level: 2, branch: 'simple',
    hp: 12, atk: 7, def: 1, range: 1, traits: {},
    to: ['castle'],
    pitch: 'Plus solide et plus forte.',
  },
  castle: {
    name: 'Château', level: 3, branch: 'simple',
    hp: 14, atk: 9, def: 2, range: 1, traits: {},
    to: [],
    pitch: 'La plus puissante des tours.',
  },
  archers: {
    name: "Tour d'archers", level: 2, branch: 'archers',
    hp: 13, atk: 6, def: 1, range: 2, traits: {},
    to: ['falcons'],
    pitch: 'Frappe à deux cases, hors de portée des ripostes.',
  },
  falcons: {
    name: 'Nid des faucons', level: 3, branch: 'archers',
    hp: 15, atk: 7, def: 1, range: 2, traits: { finisher: 3 },
    to: [],
    pitch: 'Achève de loin les tours déjà blessées.',
  },
  keep: {
    name: 'Donjon', level: 2, branch: 'keep',
    hp: 14, atk: 5, def: 2, range: 1, traits: { riposte: 1 },
    to: ['fortress'],
    pitch: "Encaisse et blesse qui l'approche.",
  },
  fortress: {
    name: 'Forteresse', level: 3, branch: 'keep',
    hp: 18, atk: 6, def: 2, range: 1, traits: { riposte: 2, auraDef: 1, immobile: true },
    to: [],
    pitch: 'Protège ses voisines, mais ne bouge plus.',
  },
  siege: {
    name: 'Tour de siège', level: 2, branch: 'siege',
    hp: 11, atk: 8, def: 1, range: 1, traits: { breach: true },
    to: ['trebuchet'],
    pitch: 'Frappe fort, et les remparts ne comptent pas.',
  },
  trebuchet: {
    name: 'Grand trébuchet', level: 3, branch: 'siege',
    hp: 13, atk: 9, def: 1, range: 1, traits: { breach: true, splash: 2 },
    to: [],
    pitch: 'Ses éclats touchent les tours accolées à la cible.',
  },
  sanctum: {
    name: 'Sanctuaire', level: 2, branch: 'sanctum',
    hp: 12, atk: 5, def: 1, range: 1, traits: { auraHeal: 1 },
    to: ['circle'],
    pitch: 'Soigne ses voisines à chaque tour.',
  },
  circle: {
    name: 'Cercle des mages', level: 3, branch: 'sanctum',
    hp: 15, atk: 6, def: 2, range: 1, traits: { auraHeal: 2, auraAtk: 1 },
    to: [],
    pitch: 'Soigne et renforce toute tour alliée voisine.',
  },
  // Commerce : occupe une case comme une tour, mais ne compte pas pour rester en jeu.
  market: {
    name: 'Marché', level: 1, branch: 'economy',
    hp: 6, atk: 0, def: 0, range: 0, traits: { income: 2, immobile: true },
    to: [],
    pitch: 'Rapporte de l\'or, mais ne sait pas se battre.',
  },
};

/** Effets : atk, def, heal (début de tour), rampart (en consolidant), cover (tir à distance impossible). */
export const TERRAINS = {
  plain:  { name: 'Prairie', effects: {}, text: 'Aucun effet.' },
  hill:   { name: 'Colline', effects: { atk: 1 }, text: "+1 en attaque : on frappe mieux d'en haut." },
  forest: { name: 'Forêt', effects: { cover: true }, text: 'La tour ne peut être visée que depuis une case voisine.' },
  marsh:  { name: 'Marais', effects: { def: -1 }, text: "−1 en défense : les fondations s'enfoncent." },
  spring: { name: 'Source sacrée', effects: { heal: 1 }, text: 'Rend 1 PV au début de votre tour.' },
  quarry: { name: 'Carrière', effects: { rampart: 2 }, text: '+2 remparts supplémentaires en consolidant.' },
};

/** Zones du plateau : l'emplacement compte autant que le terrain. */
export const ZONES = {
  corner: { name: 'Angle', effects: { atk: -1, def: 1 }, text: "+1 en défense, −1 en attaque. Trois cases voisines seulement." },
  edge:   { name: 'Bord', effects: { rampart: 1 }, text: "+1 rempart en consolidant (avec l'option Tactiques). Cinq cases voisines." },
  inner:  { name: 'Intérieur', effects: {}, text: "Aucun effet." },
  center: { name: 'Centre', effects: { atk: 1, def: -1 }, text: "+1 en attaque, −1 en défense. Exposé de toutes parts." },
};

/** Couches de règles facultatives, à cocher avant la partie. Sans aucune, il reste le jeu de base. */
export const MODULES = {
  scars:     { name: 'Terre dévastée', text: 'Chaque coup abîme le sol. Au troisième, la case devient un gouffre.' },
  maneuvers: { name: 'Manœuvres', text: 'Au contact : donner l\'assaut ou repousser l\'ennemi, jusque dans un gouffre.' },
  economy:   { name: 'Or et commerces', text: 'Bâtir, améliorer et réparer coûtent de l\'or. Les marchés en rapportent. Attaquer est gratuit.' },
  powers:   { name: 'Souffle de dragon', text: 'Une fois par partie, chacun peut brûler toute une ligne du plateau.' },
  events:   { name: 'Événements', text: 'Orage, séisme ou météore : les cases visées sont annoncées à l\'avance.' },
  terrain:  { name: 'Terrains spéciaux', text: 'Collines, forêts, marais et sources donnent un bonus ou un malus.' },
  allies:   { name: 'Entraide', text: 'Vos tours proches les unes des autres se renforcent.' },
  branches: { name: 'Spécialisations', text: "Chaque tour choisit sa voie : archers, donjon, siège ou sanctuaire." },
  zones:    { name: 'Angles, bords et centre', text: "L'emplacement sur le plateau change la force d'une tour." },
  tactics:  { name: 'Tactiques', text: 'Ajoute les remparts, l\'élan, le butin et les tours vétéranes.' },
  winter:   { name: 'Hiver', text: 'La neige avance depuis les bords et abîme les tours.' },
};
const only = (...on) => Object.fromEntries(Object.keys(MODULES).map((k) => [k, on.includes(k)]));
export const PRESETS = {
  discovery: { name: 'Découverte', modules: only('scars') },
  strategist: { name: 'Stratège', modules: only('scars', 'maneuvers', 'economy', 'powers', 'events') },
  expert: { name: 'Expert', modules: only(...Object.keys(MODULES)) },
};

/** Catastrophes annoncées. `draw` choisit les cases visées ; toutes les tours y perdent RULES.omen.damage PV. */
export const OMENS = {
  storm:  { name: 'Orage', warn: 'La foudre va frapper les cases marquées' },
  quake:  { name: 'Séisme', warn: 'La terre va s\'ouvrir sur la ligne marquée' },
  meteor: { name: 'Météore', warn: 'Un météore va tomber sur les cases marquées' },
};

export const RULES = {
  scars: { hit: 1, ruin: 1, dragon: 1, omen: 1, crater: 3, minLand: 10 }, // crans de dégâts au sol ; `crater` : cœur du météore
  /*
   * Or. `base` : revenu à chaque tour, jusqu'à la manche `until` ; `loot` : pris en détruisant une construction.
   * `step` : hausse du prix à chaque construction du même genre.
   * Sans la fin des revenus et cette hausse, on rebâtit plus vite qu'on ne détruit et rien ne finit.
   */
  gold: { start: { 2: [6, 5], 3: [6, 5, 5], 4: [8, 7, 6, 5] }, base: 1, until: 10, loot: 2, repair: 3, upgrade: { 2: 4, 3: 7 }, build: { watch: 5, market: 5 }, step: 3 },
  assault: { bonus: 3, cost: 2 },              // dégâts en plus, PV perdus par l'assaillante
  push: { damage: 2, crash: 2 },               // `crash` : en plus si la tour poussée est bloquée
  dragon: { damage: 4, from: 3 },              // ignore défense et remparts ; disponible dès la manche `from`
  omen: { damage: 3, first: 3, every: 3 },     // annonce aux manches 3, 6, 9… ; frappe à la fin de la manche suivante
  roundLimit: 30,     // sans hiver : garde-fou, la partie se décide alors aux tours restantes
  simpleRepair: 3,    // PV rendus par une réparation, sans les remparts
  minDamage: 1,
  consolidate: { heal: 2, rampart: 2 },
  maxRampart: 3,
  flankBonus: 1,      // par autre tour alliée voisine de la cible
  maxFlank: 2,
  wallBonus: 1,       // défense si une tour alliée est accolée (côté commun)
  momentum: 2,        // attaque en plus au tour qui suit un redéploiement
  plunderHeal: 3,     // PV repris par la tour qui en détruit une autre
  towersWithoutWinter: 3,
  towersByPlayers: { 2: 4, 3: 3, 4: 3 },
  // Remparts de départ selon l'ordre de jeu, réglés par simulation (npm run simulate).
  startRampart: { 2: [0, 1], 3: [0, 0, 1], 4: [3, 1, 3, 0] },
};

/**
 * L'hiver garantit la fin des parties. À la fin de chaque manche, les tours
 * perdent des PV selon leur zone (les remparts n'y font rien). La dernière
 * phase coupe aussi les soins de début de tour (noRegen) et inflige partout
 * plus que ce qu'une consolidation répare : aucune partie ne peut s'éterniser.
 */
export const WINTER_PHASES = [
  { name: 'Premières neiges', damage: { corner: 2, edge: 2, inner: 0, center: 0 }, noRegen: false },
  { name: 'Grands froids',    damage: { corner: 3, edge: 3, inner: 1, center: 0 }, noRegen: false },
  { name: 'Nuit blanche',     damage: { corner: 4, edge: 4, inner: 3, center: 3 }, noRegen: true },
];

export const WINTER_PACES = {
  short:  { name: 'Précoce', starts: [5, 9, 13] },
  normal: { name: 'Normal',  starts: [7, 12, 17] },
  long:   { name: 'Tardif',  starts: [11, 17, 23] },
};

export const TERRAIN_DENSITIES = {
  low:    { name: 'Rares', ratio: 0.25 },
  normal: { name: 'Variés', ratio: 0.45 },
  high:   { name: 'Partout', ratio: 0.7 },
};

export const PLAYER_COLORS = [
  { id: 'gules',  name: 'Rouge',  defaultName: 'Maison Corvane' },
  { id: 'azure',  name: 'Bleu',   defaultName: 'Maison Aubrac' },
  { id: 'or',     name: 'Or',     defaultName: 'Maison Lormel' },
  { id: 'purple', name: 'Pourpre', defaultName: 'Maison Ysende' },
];
