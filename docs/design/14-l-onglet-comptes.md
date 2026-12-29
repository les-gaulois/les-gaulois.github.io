<!-- Partie de docs/DESIGN.md : « Couleurs » › « Ambiance console de la Direction et du QG » › « L'onglet Comptes ». Sommaire et ordre des parties : docs/DESIGN.md. -->

#### L'onglet Comptes

> **Remplacé pour la Direction le 29 décembre 2026** : voir [La Direction en grandes scènes](54-la-direction-en-grandes-scenes-29-decembre-2026.md). Gardé pour l'histoire.

Le 13 novembre 2026, le pilote a demandé pour « Comptes du site » : « tu peux améliorer la lisibilité », « c'est chiant de descendre la page pour voir les membres », « ajoute des codes couleur, style vert, rouge ». Tout est sous la classe `comptes` (`Members`, `AdminPanels.tsx`), dans `src/styles/feuilles/11-comptes.css`, section « L'onglet Comptes de la Direction » : rien ne change au QG ni dans les autres onglets. Les règles (filtres, recherche, couleurs) sont dans `src/lib/compte/admin-members.ts`, testées.

- **La barre** reste collée sous l'en-tête du site pendant qu'on descend : la recherche, qui filtre à chaque lettre (nom, nom Discord, pseudo, numéro, sans accents), et sept filtres à bascule avec leur nombre. Les titres des colonnes restent collés sous elle. Sur téléphone, les filtres tiennent sur une ligne qui défile dans son cadre.
- **La liste** : une ligne de 36 px par compte (70 px avant), un trait de couleur au bord, le statut en pastille (fond teinté, point et mot), la colonne Liste en point et mot, le rôle en étiquette (Fondateur en plein, Admin et Officier encadrés, Membre discret). Sous 768 px, chaque compte est une petite carte : rien ne défile de côté. Commandes de 28 px à la souris (WCAG 2.5.8), 44 px au doigt et sous 768 px.
- **Les couleurs**, jamais seules, chaque pastille porte son mot : vert `ok` en règle (« Validé », « Oui », « Rétablir »), jaune `warn` à regarder (« En attente », « Demande à traiter », « Plus dans la liste »), rouge `danger` bloqué (« Suspendu »), bleu `ally` joueur allié, gris `muted` rien à faire. Le vert est celui des réussites, pas le vert de terminal, et ne se pose sur aucun `.tnum`.
- **Contrastes** sur le Terminal rouge (page `#13040A`, carte `#1C060C`), en texte, dans une pastille sur la page, puis en texte sombre sur un filtre choisi : `ok` 13,6 / 10,8 / 13,9 ; `warn` 13,0 / 10,3 / 13,3 ; `danger` 7,2 / 6,2 / 7,4 (5,9 dans une pastille sur une carte, le plus bas) ; `ally` 10,5 / 8,7 / 10,8 ; `muted` 12,0 / 9,6 / 12,3.
- Les cases « Membres validés », « Encadrement » et « Suspendus » de la vue d'ensemble ouvrent l'onglet avec leur filtre déjà choisi. L'aide est repliée sous « Comment lire cette liste ».
- **« Suspendre »** est sur presque chaque ligne : il reste gris et ne passe au rouge que sous la souris ou au clavier, pour que le rouge reste aux comptes suspendus.
- **Les noms très longs** (32 lettres chez Discord) passent à la ligne dans leur colonne (`overflow-wrap: anywhere`) ; les pastilles, rôles et boutons gardent leurs mots entiers. Sans cela, la page débordait de côté entre 768 et 1 280 px.
- **À l'ouverture de l'onglet** (menu, case de la vue d'ensemble ou adresse `#comptes`), une fois la liste lue, le menu des parties remonte sous l'en-tête et la liste remplit l'écran : 14 comptes visibles d'emblée sur 1 440 × 900, 4 sur 390 × 844 (aucun avant). La page ne fait que descendre, en glissant, sauf si les animations sont réduites.
- Contrôlé les 13 et 14 novembre 2026 avec un faux serveur : axe sans défaut sur bureau et téléphone (liste, filtre, résultat vide, changement de rôle, aide ouverte) ; aucun débordement de 360 à 1 920 px, avec un pseudo de 24 lettres et un nom Discord de 32.

