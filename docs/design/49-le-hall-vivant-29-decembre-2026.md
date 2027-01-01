# Le hall vivant de « Mon Gaulois » (29 décembre 2026)

Maquette en cinq séries, validée par le pilote le 29 décembre 2026 (« Oui, mets en ligne »). Aucune migration : seuls les écrans changent.

Depuis le 1er janvier 2027, l'écran d'accueil du jeu n'est plus en tuiles : voir `55-l-accueil-du-jeu-1er-janvier-2027.md`. Les scènes et l'intérieur des parties restent.

- **Le hall** (`HallVivant.tsx`) : chaque partie est une scène en cases. Au repos, une image ; elle joue sous le curseur ou au clavier (« ça fait une surcharge d'animations »), ou au milieu de l'écran sur un téléphone. Au centre, le Gaulois devant sa bannière mène au vestiaire. La case du duel dit « En développement » et ne s'ouvre pas ; l'adresse `#duel` ouvre encore le duel, pour les liens de Discord et les missions.
- **Les dessins** : `src/lib/jeu/scenes/` (`scenes-du-hall.js`, `salle-du-casino.js`, leurs types dans `types.ts`), chargés à part par `chargerLesScenes`. Ils ne se servent que des dessins du jeu et de trois paysages (`public/paysages/scenes/`, tirés des nôtres). Une scène est un décor : elle n'affiche aucune donnée ; ce qui se lit est du vrai texte par-dessus.
- **Une partie en grande scène** : `Theatre.tsx` (titre, scène, panneau à droite dès 900 px). Forge, vitrine, boosters, appel, pari, suggestions s'en servent ; le pass a sa route (`RouteDuPass.tsx`), la loterie son théâtre (`TheatreDeLaLoterie.tsx`).
- **Les boosters** : un manège des huit ; « Ouvrir » passe par le bouton de la fiche, dessous. L'ouverture du paquet n'a pas changé.
- **L'appel** : les vocaux du clan (`get_vocaux`, relevé toutes les deux minutes environ, l'heure du relevé est écrite), présentés en liste de salons, sans logo ni marque de Discord. Toucher un salon le choisit pour son appel ; sans relevé récent, l'écran ne dit pas « personne ». « Ce soir je joue » est retiré de l'écran.
- **Le casino** : une seule salle que la molette parcourt (`CasinoUnique.tsx`), collée dès le haut de la page ; la grande table se joue dans cette salle (`SalleDePoker.tsx`).
- **La forge** : la fusion seule. « Graver » est retiré de l'écran ; le serveur garde ses fonctions et les plaques déjà gravées restent sur leurs objets.
- **Mes statères** : la salle du trésor (`TresorEnScene.tsx`, feuille `36-jeu-releve.css`), refaite le même jour à la demande du pilote. Le tas du coffre grandit avec le vrai solde ; à droite, chaque famille ; dessous, un jour par carte.

La feuille `40-jeu-hall-vivant.css` porte tout cela. Les scènes sont de nuit dans les deux thèmes ; le bouton pause et « réduire les animations » les arrêtent sur une image.
