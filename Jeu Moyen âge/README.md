# Avant l'hiver

Jeu de stratégie médiéval au tour par tour, de 2 à 4 joueurs, sur un plateau de 5 × 5 cases. Les joueurs humains partagent le même écran ; chaque siège peut aussi être confié à une IA (écuyer, chevalier ou seigneur).

**Jouer :** ouvrez `dist/index.html` dans un navigateur. Rien à installer. Sans connexion, seules les polices changent.

## Les règles

**Découverte**, le mode par défaut : à son tour, on choisit une de ses trois tours et on fait une seule action.

- **Attaquer** une tour ennemie sur l'une des huit cases autour. Dégâts = attaque − défense, sans hasard.
- **Améliorer** : tour de guet, tour fortifiée, puis château.
- **Réparer** : +3 PV, une fois par tour dans la partie.
- **Se déplacer** d'une case, en s'approchant d'un ennemi. On ne recule pas.

**Terre dévastée** (dans tous les modes, peut être décochée) : le sol garde la trace des coups, des tours détruites et des catastrophes. Un coup marque la case, deux la fissurent (−1 en défense), trois la changent en gouffre où plus personne ne peut aller. Une tour posée dessus retient la case jusqu'à son départ. Le plateau n'est jamais coupé en deux et garde au moins dix cases.

Le dernier qui possède une tour gagne. À la manche 30, on compte les tours restantes.

**Manœuvres**, à partir du mode Stratège. Contre une tour voisine, on choisit :

- *Attaquer* : le coup normal.
- *Assaut* : +3 dégâts, mais la tour qui attaque perd 2 PV.
- *Repousser* : −2 PV et la cible recule d'une case. Dans un gouffre, elle disparaît. Bloquée, elle perd 2 PV de plus, la tour heurtée aussi. Impossible contre une tour de niveau supérieur.

**Lecture du danger** : pour chaque tour et chaque déplacement possible, le jeu affiche les PV que les ennemis peuvent retirer avant votre prochain tour. Le souffle de dragon n'est pas compté.

**Or et commerces**, à partir du mode Stratège. Attaquer et se déplacer restent gratuits ; le reste se paie, et prend toujours l'action du tour.

- *Revenus* : 1 or au début de son tour, plus 2 par marché, jusqu'à la manche 10. Ensuite, l'or ne vient plus que du pillage.
- *Bâtir* à côté d'une de ses tours : tour de guet 5 or, marché 5 or. Aucune limite de nombre, mais chaque construction coûte 3 or de plus que la précédente du même genre.
- *Améliorer* : 4 or (niveau 2), 7 or (niveau 3). *Réparer* : 3 or, sans limite.
- *Marché* : 6 PV, aucune attaque. Il ne suffit pas à rester en jeu.
- *Piller* : détruire une tour ou un marché ennemi rapporte 2 or.

**Coups d'éclat et événements**, deux options à cocher :

- *Souffle de dragon* : une fois par partie, dès la manche 3, chacun peut brûler toute une ligne ou une colonne (−4 PV à chaque tour ennemie, sans tenir compte de la défense).
- *Événements* : toutes les trois manches, un orage, un séisme ou un météore est annoncé. Les cases visées sont marquées ; il frappe à la fin de la manche suivante (−3 PV à toute tour restée dessus). Une tour menacée peut fuir dans n'importe quelle direction.

**Partie guidée** : depuis l'accueil, une partie Découverte contre l'IA la plus facile, avec un conseil à la fois au-dessus du plateau.

**Autres options**, combinables librement : terrains spéciaux, entraide, spécialisations (archers, donjon, siège, sanctuaire), angles-bords-centre, tactiques (remparts, élan, butin, vétérans) et hiver. Le mode Stratège réunit terre dévastée, manœuvres, or, dragon et événements ; le mode Expert active tout. Avec l'hiver, on peut reculer et réparer sans limite : c'est la neige qui conclut la partie. Le bouton « Règles » n'affiche que ce qui est coché.

## Choix de conception

Le cahier des charges laissait des points ouverts. Voici ce qui a été décidé, et pourquoi.

| Point | Décision | Raison |
|---|---|---|
| Déplacements | Le redéploiement est une forme de défense, d'une case | Garde deux actions seulement, tout en permettant de se rapprocher |
| Attente passive | L'élan récompense le mouvement, les remparts sont plafonnés, l'hiver chasse des bords | Les premières simulations montraient des parties où personne n'attaquait |
| Niveau 3 | Réservé aux tours qui ont combattu | Empêche de monter tranquillement au maximum avant le premier contact |
| Fin des revenus à la manche 10 | Remplace un plafond de constructions | Avec un revenu permanent, on rebâtissait plus vite qu'on ne détruisait : toutes les parties simulées allaient au bout des 30 manches |
| Équité du plateau | Symétrie parfaite à 2 et 4 joueurs ; à 3, le plus équitable de 1 200 tirages | Un carré n'a pas de symétrie d'ordre 3 |
| Ordre de jeu | Quelques remparts de départ selon le rang | Réglés par simulation |

## Équilibre mesuré

IA « chevalier » contre elle-même ; la marge d'erreur est de quelques points.

| Mode | 2 joueurs | 3 joueurs | 4 joueurs |
|---|---|---|---|
| Découverte | 50 / 50 % (300 parties) | 30 / 33 / 37 % (150) | 29 / 19 / 23 / 29 % (150) |
| Stratège | 48 / 52 % (120) | 30 / 27 / 43 % (60) | 25 / 25 / 23 / 27 % (60) |
| Expert | 50 / 50 % (240) | 39 / 32 / 29 % (100) | 24 / 32 / 24 / 20 % (100) |

- En Stratège : 22 à 25 manches (médiane), 2 à 10 % de parties décidées au nombre de tours, 11 à 16 % des destructions par chute dans un gouffre.
- Un joueur qui s'interdit un achat, à 2 (50 parties) : sans marché 28 % de victoires, sans amélioration 40 %, sans nouvelle tour 64 %. L'IA tire donc encore mal parti des tours achetées.
- Tournoi des branches en Expert, à 2 : archers 60 %, donjon 55 %, sanctuaire 51 %, siège 35 %. Le siège est la branche la plus faible.

Ces chiffres décrivent le jeu de l'IA. Des joueurs humains peuvent révéler d'autres déséquilibres.

## Développer

Node 20 ou plus, aucune dépendance.

```
npm test                          tests du moteur et parties complètes
npm run dev                       http://localhost:4173, reconstruit à chaque chargement
npm run build                     produit dist/index.html
npm run simulate -- 100 tout      mode Expert (ajouter discovery ou strategist) : équilibre des sièges, des branches et des IA (environ une minute)
```

```
src/core/     règles pures, sans affichage ni hasard
  config.js     tours, terrains, zones, hiver : tous les chiffres
  board.js      géométrie du plateau
  stats.js      caractéristiques effectives et prévision de combat
  actions.js    actions légales et motif des refus
  ground.js     usure du sol, gouffres, chemins qui les contournent
  threat.js     danger couru par une tour avant son prochain tour
  engine.js     applyAction(état, action) -> { état, événements }
  generator.js  plateaux équilibrés, reproductibles par leur numéro
  omens.js      tirage des événements annoncés
src/ai/       adversaire, qui n'utilise que l'interface publique du moteur
src/ui/       écrans, illustrations SVG, animations, sons, sauvegarde (scars.js : sol et tours abîmés)
tests/        règles une à une, puis parties entières au hasard
tools/        build, serveur local, banc d'équilibrage
```

**Ajouter une tour ou un terrain :** une entrée dans `config.js` et un dessin dans `src/ui/art.js`. Les règles affichées suivent. Une tour demande aussi un article (`the`) dans `texts.js` et un type de tir (`SHOTS`) dans `boardView.js`.

**Vers le jeu en ligne :** l'état et les actions sont du JSON, et le moteur refuse toute action invalide. Un serveur peut donc exécuter `src/core` tel quel et diffuser les actions.
