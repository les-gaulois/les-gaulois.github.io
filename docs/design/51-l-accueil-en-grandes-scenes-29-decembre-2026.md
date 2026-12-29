# L'accueil en grandes scènes (29 décembre 2026)

Le pilote trouvait le site « surchargé » et aime landonorris.com et terminal-industries.com. Après dix-neuf versions d'une maquette, il l'a validée en entier (« Oui, commence »). L'accueil est la deuxième page construite, après l'en-tête et le menu.

## Les scènes, dans l'ordre

1. **La conquête** (`Conquete.astro`, `conquete.js`) : une vraie victoire du clan rejouée au fil de la molette, le titre forgé, six Gaulois du clan (les plus hautes raretés, puis le plus de victoires).
2. **Les vocaux** (`Vocaux.astro`) : qui est en vocal, en photo de groupe, avec l'âge du relevé.
3. **Les jeux** (`Jeux.astro`) : la bande avance de gauche à droite avec la molette ; les vraies scènes du hall de « Mon Gaulois ».
4. **Les cartes** (`Cartes.astro`) : toutes les cartes du jeu, par `CarteDeCosmetique`, jamais redessinées.
5. **Le classement** (`Course.astro`) : le rang, les trois premiers et les huit premiers clans, tels que l'API les donne.
6. **Ce qui est à chacun** : depuis la dernière visite, les annonces, « Ma place ». Remonte avant le classement pour qui a dit « C'est moi ».
7. **Tout OpenFront, vu par le clan** (`Voyage.astro`, `voyage.js`, `voyage-defile.ts`) : huit scènes que deux Gaulois poussent dehors l'une après l'autre ; « Quand jouer » dure le temps que le Gaulois grimpe les vingt-quatre tours.
8. **Plus on est de Gaulois** (`Venir.astro`) : le drapeau monte à la part de victoires de chaque taille de groupe.

## Les règles

- **Aucun chiffre écrit à la main.** Chaque nombre vient du calcul de la page que la scène ouvre (`src/lib/accueil-voyage.ts`). Sans données, la scène n'est pas dans la page.
- **Mêmes couleurs dans les deux thèmes** : fond marine, écriture `var(--sur-couleur)`. Un composant du site posé sur une scène de nuit prend la classe `.sur-nuit` (`01-socle.css`), qui lui donne les jetons sombres.
- **Sans script, en pause ou avec « réduire les animations »** : les scènes se lisent à la suite, les vidéos ne jouent pas, tout reste écrit.
- **Le poids** : chaque scène charge ses images et sa vidéo quand on en approche, jamais avant.
- **La hauteur est connue d'avance** (CSS, `--ecrans`, `--gaulois`) : la page ne s'allonge pas quand un script arrive.

## Ce que le pilote ne veut pas

Confettis, mouvements de caméra, écran qui brûle, boutons jaunes, cadres en bois, fonds blancs, cartes redessinées, gazette ou guide sur l'accueil. Le podium de la semaine est mis de côté pour « Mon Gaulois ».
