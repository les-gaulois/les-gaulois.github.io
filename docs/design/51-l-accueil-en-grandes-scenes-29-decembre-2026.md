# L'accueil en grandes scènes (29 décembre 2026)

Le pilote trouvait le site « surchargé » et aime landonorris.com et terminal-industries.com. Après dix-neuf versions d'une maquette, il l'a validée en entier (« Oui, commence »). L'accueil est la deuxième page construite, après l'en-tête et le menu.

## Les scènes, dans l'ordre

1. **La charge du clan** (`Charge.astro`, `charge.js`) : voir plus bas.
2. **Les vocaux** (`Vocaux.astro`) : qui est en vocal, en photo de groupe, avec l'âge du relevé.
3. **Les jeux** (`Jeux.astro`) : la bande avance de gauche à droite avec la molette ; les vraies scènes du hall de « Mon Gaulois ».
4. **Les cartes** (`Cartes.astro`) : toutes les cartes du jeu, par `CarteDeCosmetique`, jamais redessinées.
5. **Le classement** (`Course.astro`) : le rang, les trois premiers et les huit premiers clans, tels que l'API les donne.
6. **Les annonces** de l'équipe, quand il y en a. « Ma place dans le clan » et « Depuis votre dernière visite » sont retirées (29 décembre 2026, à sa demande) : ne pas les remettre. La date du relevé suit le classement.
7. **Tout OpenFront, vu par le clan** (`Voyage.astro`, `voyage.js`, `voyage-defile.ts`) : huit scènes que deux Gaulois poussent dehors l'une après l'autre ; « Quand jouer » dure le temps que le Gaulois grimpe les vingt-quatre tours.
8. **Plus on est de Gaulois** (`Venir.astro`) : le drapeau monte à la part de victoires de chaque taille de groupe.

## Les décors repris (29 décembre 2026)

Le pilote trouvait des décors « bâclés » et des images floues. Il a validé la maquette « avant / après » (« Oui, construis tout »).

- **Nos rivaux** (`voyage-rivaux.js`, `tireur.js`) : huit Gaulois articulés tirent avec leurs bras et leurs jambes, sur l'herbe, la terre battue et la boue.
- **Quand jouer** (`voyage-quand.js`) : vingt-quatre maisons différentes, fenêtres allumées la nuit. Un seul soleil, celui de l'heure : le paysage des falaises se monte `sansAstre` et son reflet suit `astre`.
- **Records** (`voyage-records.js`) : terrasse enneigée, socle, vasques et stèle gravée.
- **Chaque victoire** et **Revoir une partie** : le même cadre, 1 600 sur 1 018. La victoire est l'image du robot, sans perte (`victoire-animee.webp`), remplacée par l'image fixe en pause. Les chiffres de la partie filmée viennent des relevés, par son identifiant (`partieDuReplay`).
- **Tes grands moments** (`LesMoments.tsx`, `ToileEnCases.tsx`) : dessinés à la taille de l'écran, plus d'images agrandies. L'écran dit « Exemple ».
- **La forge et le duel** (`src/lib/jeu/scenes/forge.js`, `arene-du-duel.js`) : aussi dans le hall de « Mon Gaulois ». L'objet forgé sort dans la vraie carte du jeu ; le duel se joue sur la terre battue, jamais sur l'eau.

Le pinceau commun (`src/lib/jeu/scenes/pinceau.js`) peint case par case, avec la trame des paysages. Une case fait toujours un nombre entier de points de l'écran : c'est ce qui garde une scène nette.

## Un seul monde (29 décembre 2026, au soir)

Le pilote voulait que l'accueil se suive, « dans le même délire que Mon Gaulois ».

- **De la bataille aux vocaux** : la page fait défiler le monde vers la droite. Le boss et l'armée restent derrière ; on arrive au village, le soir, devant le grand feu, où ne paraissent que les Gaulois en vocal. Ne pas y faire suivre l'armée : il n'en veut pas.
- **Revoir une partie, Chaque victoire, Ta carte, Tes grands moments** : un seul village (`village` dans `src/lib/jeu/scenes/monde-de-l-accueil.js`), peint une fois et parcouru vers la droite. Les Gaulois du bas marchent quand la page avance. Les deux Gaulois qui poussent ne servent qu'ensuite, à partir de « Quand jouer ».
- **Les cartes** : « Toutes » et chaque rareté défilent pareil, sur deux rangs qui se tirent à la souris ou au doigt. Les Gaulois des membres (pseudo public) et, une place sur cinq, un familier les portent au bout d'une hampe, sur le rempart et sur la route (`src/lib/jeu/porteurs.ts`). Jamais de bras étirés : « c'est dégueulasse ».
- **Le classement** : des gradins pleins, un podium de pierre, des étendards, et un fanion au bout de chaque barre.
- **Les plus utiles** : la cour du rempart, une plaque de bronze par joueur, et quatre jauges avec l'artillerie, qui ne compte pas dans l'utilité. Une statistique jamais comptée montre un tiret.
- **La loterie et la vitrine** : un théâtre (`theatre-de-la-loterie.js`) et une salle du trésor (`salle-du-tresor.js`), aussi dans le hall du jeu.
- **Le bas de page** suit la dernière scène sans bande blanche.

## Les règles

- **Aucun chiffre écrit à la main.** Chaque nombre vient du calcul de la page que la scène ouvre (`src/lib/accueil-voyage.ts`). Sans données, la scène n'est pas dans la page.
- **Mêmes couleurs dans les deux thèmes** : fond marine, écriture `var(--sur-couleur)`. Un composant du site posé sur une scène de nuit prend la classe `.sur-nuit` (`01-socle.css`), qui lui donne les jetons sombres.
- **Sans script, en pause ou avec « réduire les animations »** : les scènes se lisent à la suite, les vidéos ne jouent pas, tout reste écrit.
- **Le poids** : chaque scène charge ses images et sa vidéo quand on en approche, jamais avant.
- **La hauteur est connue d'avance** (CSS, `--ecrans`) : la page ne s'allonge pas quand un script arrive.

## La charge du clan

Le même jour, le pilote a trouvé la première version du haut de page (une victoire rejouée sur la carte, des fusées) « chiante ». Quatre versions d'une maquette plus tard : « Oui, remplace-le ».

- **La scène** : l'armée du clan devant son village attaque un boss géant fait de blocs. Cinq boss du duel se relaient sans pause (dragon, givre, magma, ovni, squelette) et chacun tombe d'un coup à lui : épée, marteau, hache, lances, carnyx. Le titre est un étendard planté dans la plaine.
- **Qui est là** : à pied, les 52 Gaulois de membres au pseudo public les plus victorieux ; en selle, les membres qui montrent une monture sur leur carte, puis des cavaliers sans nom de joueur, dits « Une monture du jeu ». Survolé, un Gaulois donne son pseudo et ses victoires sous le tag ; cliqué, il part à l'attaque.
- **La fabrique** (`src/lib/armee-accueil.ts`, `armee-du-site.ts`) : une planche et ses mesures, faites à chaque construction avec les dessins du jeu, servies par `/accueil/armee.webp` et `/accueil/armee.json`.
- **Le dessin** : WebGL 2 sans bibliothèque. La caméra ne bouge pas. La scène s'arrête hors de l'écran, avec le bouton pause et avec « réduire les animations » (une seule image). Une machine lente dessine moins de points, puis plus rien ne bouge.
- **Sans carte graphique** (absente, ou scène dessinée par le processeur, qui bloquerait la page) : `public/accueil/charge.webp` et `charge-tel.webp`, deux images prises dans la scène.
- **Refusés** : le boss qui explose en blocs, l'écroulement en pierre, le bouton « Chargez ! ».

## Ce que le pilote ne veut pas

Confettis, mouvements de caméra, écran qui brûle, boutons jaunes, cadres en bois, fonds blancs, cartes redessinées, gazette ou guide sur l'accueil. Le podium de la semaine est mis de côté pour « Mon Gaulois ».
