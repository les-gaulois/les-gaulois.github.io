<!-- Partie de docs/DIRECTION.md : « Le village des Gaulois » › « Les paliers de victoires et leur booster » › « Les premiers pas du Gaulois ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

#### Les premiers pas du Gaulois

Demande du pilote, 27 décembre 2026 : « trouve d'autres idées qui a un but d'améliorer la rétention de joueurs », maquette, puis « oui construit ». Mesure du jour : 347 des 862 membres n'ont jamais joué avec le clan, et rien ne récompensait un joueur avant sa dixième victoire.

- **La route**, en haut du hall de « Mon Gaulois » (`PremiersPas.tsx`, feuille `38-jeu-premiers-pas.css`, dessins du pass) : première partie (booster commun), première victoire (peu commun), première partie à plusieurs Gaulois (peu commun), 5 parties (épique), 20 parties (mystique). Chaque booster donne un objet de sa rareté, un que le compte n'a pas d'abord, comme un palier du pass : aucun statère créé, pas de revente au jeu. Une fois les cinq ouverts, la route disparaît.
- **Qui la voit** : un membre vu au moins une fois avec moins de 20 parties en équipe sous le tag depuis l'installation (`nouveau`, gardé ensuite). Ses étapes déjà passées s'ouvrent aussi, sauf « à plusieurs » si la partie est trop ancienne pour que le serveur la connaisse. Un membre au-delà de 20 parties à la première lecture ne voit rien et ne reçoit rien.
- **Le compte des parties** : le plus grand de deux nombres, jamais leur somme. La liste officielle, lue une fois par jour (`noter_premiers_pas`, appelée par `src/lib/compte/roster.ts`), et les parties relues toutes les 5 minutes (statères et pass). Rien n'est du temps réel. Juste après l'installation, le passage horaire suivant relit la liste sans attendre le lendemain.
- **Une fois par joueur** : `internal.premiers_pas_donnes` garde l'empreinte et l'étape même si le compte est effacé puis refait.
- **La mission « Gagner avec un nouveau Gaulois »** du pass : gagner une partie où joue un autre Gaulois à moins de 20 parties. 20 XP, le double des autres (`pasDeLaMission`). Tirée seulement si c'est arrivé au moins 3 des 7 derniers jours.
- **L'affiche de la première victoire** : voir « Les affiches des Gaulois ».
- **Mise en ligne** : `npx tsx scripts/a-coller-premiers-pas.ts` écrit `.cache/a-coller-premiers-pas.sql` (migrations `20261227000100_mentions_discord` et `20261227000200_premiers_pas`), à coller avant le site. Dernière ligne : « premiers pas et mentions : installés ».
- **Essayé** sur PGlite (`tests/unit/premiers-pas-serveur.test.ts`).
