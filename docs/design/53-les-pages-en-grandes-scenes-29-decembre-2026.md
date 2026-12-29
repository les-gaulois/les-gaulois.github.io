<!-- Partie de docs/DESIGN.md : « Les pages en grandes scènes (29 décembre 2026) ». Sommaire et ordre des parties : docs/DESIGN.md. -->

## Les pages en grandes scènes (29 décembre 2026)

Suite de l'accueil (`51-…`), sur la maquette entière validée par le pilote le 29 décembre 2026. Un paysage du jeu derrière toute la page, des blocs marine posés dessus, les titres et les grands chiffres en « GAL Pixels ».

**Le socle.** `src/lib/scenes-des-pages.ts` dit quel paysage a chaque page et s'il est toujours de nuit. `Base.astro` pose alors `data-scene` sur `<html>`, le paysage (`FondDeScene.astro`, dessiné une fois par `src/scripts/accueil-jeu.ts`) et `.sur-nuit` sur `<main>` : écriture claire dans les deux thèmes. Une page en scène n'a ni invite, ni ligne tricolore, ni rangée d'onglets, ni lettrine : le menu suffit. Hors scène : la Carte, le guide, la Direction et « Mon Gaulois ».

**Les pièces communes**, en `ps-…` dans `43-pages-scenes.css` : `ps-verre` (bloc marine), `ps-choix` (rangée de boutons), `ps-bouton` et `ps-bouton-sobre`, `ps-tete` (titre et réglages), `ps-graphe` et `ps-bulle`, `ps-gaulois` (un Gaulois en entier, `--k` : pixels par case), `ps-tete-g` (sa tête dans un carré), `ps-sans` (gris : pas de Gaulois créé), `ps-decor`. Puis un préfixe par page.

| Page | Ce qu'on y voit | Préfixe, morceau |
|---|---|---|
| Classement | Le podium de pierre et le tableau, comme dans le jeu | `cl-`, 43 |
| Nos rivaux | La course jour après jour, le face-à-face | `rv-`, 43 |
| Progression | La montagne des victoires, 7 jours, 30 jours ou depuis le début | `pr-`, 43 |
| Records | Les podiums, puis quatre scènes où chaque chiffre est compté (`scenes-des-records.ts`) | `rc-`, 43 |
| Les plus utiles | Les dix premiers, puis la suite | `ut-`, 43 |
| Membres | La troupe, l'escalier des paliers (`src/scripts/escalier.ts`), l'équipe gauloise | `mb-`, 43 |
| La liste | Une carte par membre, tris, prestiges | `ls-`, 43 |
| Revoir une partie, Dernières parties | Le replay en grand, le bilan à droite, les parties dessous | `re-`, 44 |
| Quand jouer | Chaque heure de la semaine | `qj-`, 45 |
| Rejoindre, Mon compte | « Deviens Gaulois », la connexion | `rj-` et `co-`, 46 |
| Nouveautés | Les mises à jour du site | `nv-`, 47 |
| La fiche d'un membre | Son Gaulois, ses chiffres, sa bannière | `fi-`, 48 |

**Règles.** Aucune donnée dessinée au hasard : une foule, une pyramide ou une rangée compte exactement ce que dit le chiffre. Un membre sans Gaulois est une ombre grise, jamais un Gaulois inventé. Tout se lit sans script ; la pause et « réduire les animations » arrêtent tout.

**Le pied de page** (`PiedDePage.astro`, `41-menu.css`) : le camp des Gaulois la nuit, les trois rubriques du menu, puis « Aussi » : les pages que le menu ne montre plus tant qu'elles sont en ligne.

**Le Gaulois compagnon** (14 novembre 2026), qui suivait la souris, et sa cage sont retirés le 29 décembre 2026 à la demande du pilote (« enlève le gaulois qui se déplace sur l'écran ») : ne pas le remettre sans sa demande. Il n'en reste que le héraut des plaques de nouveautés de « Mon Gaulois » (`src/lib/heraut/`).

**Le guerrier en relief** (12 novembre 2026), qui tournait la tête et parlait dans une bulle, est parti avec l'ancien Rejoindre le même jour. Le logo en caractères de la Direction (`LogoMatrice.tsx`) reste.
