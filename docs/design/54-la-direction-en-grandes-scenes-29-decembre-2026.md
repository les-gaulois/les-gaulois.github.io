<!-- Partie de docs/DESIGN.md : « La Direction en grandes scènes (29 décembre 2026) ». Sommaire et ordre des parties : docs/DESIGN.md. -->

## La Direction en grandes scènes (29 décembre 2026)

Le pilote : « retravailler entièrement la direction […] en thème avec le reste », « intuitif, facile de navigation, compréhensible pour n'importe quel membre du staff », puis « je t'ai pas dit de copier l'accueil pour la direction, mais travailler les pages ». Maquette validée page par page, puis « Oui, construis-la ». Elle remplace le thème rouge, l'ambiance console et le menu déroulant.

**Où.** `src/components/direction/` : `Direction.tsx` (le cadre, les droits, l'adresse), `pages.ts` (le plan : une page « À faire » et cinq familles, avec le rang de chaque page), `kit.tsx` (toutes les pièces), `donnees.ts` et `lectures.ts` (chaque lecture du serveur une seule fois, gardée d'une page à l'autre), puis un fichier par page. Une seule feuille, `49-scene-direction.css` ; **toutes les classes commencent par `d-`**.

**Les règles.**
- Une page fait une chose. Colonne à gauche sur ordinateur ; sur téléphone, barre du bas à mots courts et sous-pages en haut.
- Le paysage du jeu (`Paysage.tsx`) change selon la famille et suit le thème clair ou sombre. Les blocs restent marine dans les deux thèmes.
- Icônes en couleurs, en pixels, toutes de la même taille, **sans carré derrière** (`public/direction/icones.png`, noms dans `ICONES`). Un état : une couleur et son mot (`Eti`).
- Un seul bouton rouge plein par zone ; un effacement à part, avec une question. « Annuler » seulement là où le serveur sait vraiment revenir en arrière.
- Un bouton grisé dit pourquoi, en clair, à côté de lui. Un chiffre absent s'écrit « — », jamais zéro.
- Les graphiques sont dans le kit (`Courbes`, `Barres`, `Parts`, `Colonnes`) : couleurs `T`, vérifiées pour les daltoniens, toujours avec un tableau à ouvrir. La courbe passe par chaque vrai nombre.
- Écrire un message se fait à côté de son aperçu, comme Discord le montrera.

**Retirés à sa demande :** l'objectif de la semaine, la transmission du rôle de fondateur, les alliés (Comptes et Journal), la gestion des salons à la main, le réglage du vocal. Les fonctions du serveur et l'historique restent : ne pas les remettre à l'écran sans sa demande.
