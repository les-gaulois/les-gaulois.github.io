### Qui est en vocal

Demande du pilote, 28 décembre 2026 : voir sur le site « si il y a des membres de connecté dans les salon vocaux ». Tous les
pseudos se montrent, visiteurs compris (« je veux tout les pseudo ») ; qui n'a pas de Gaulois paraît en ombre. Ici, le serveur ;
l'affichage est dans la maquette de la refonte du site.

- **D'où vient la liste** : le widget de Discord est fermé sur le serveur du clan et s'arrête à 100 membres. Le robot « Le Gaulois »
  ouvre donc un instant la passerelle de Discord (`supabase/functions/code-discord/vocaux.ts`), reçoit l'état du serveur, repart.
  Il se présente invisible, ne lit aucun message et n'a besoin d'aucun réglage de plus.
- **La limite à ne jamais dépasser** : au-delà de 1 000 présentations en 24 heures, Discord réinitialise le jeton du robot. La base
  n'accorde donc qu'un relevé toutes les deux minutes (720 par jour, `vocaux_prendre`), et le robot renonce si Discord annonce
  moins de 250 présentations restantes. Ne pas raccourcir les deux minutes.
- **À la demande** : `get_vocaux` rend le dernier relevé et son âge. S'il a plus de deux minutes, elle réveille
  `POST …/code-discord/vocaux/tic` par pg_net et dit `bientot` : la page relit quelques secondes plus tard. Personne ne regarde :
  aucun relevé. Le robot apprend son adresse à la base au premier appel de cette porte.
- **Ce qui se montre** : les salons que @everyone peut voir et rejoindre (`salons-publics.ts`, règle partagée avec le relevé de
  l'Action), jamais un salon privé, jamais un robot. Le salon des absents porte `afk` : il ne compte pas (`nombreEnVocal`).
- **Ce qui se garde** (`internal.vocaux`) : une seule ligne, sans identifiant Discord. Le Gaulois et le familier d'un compte validé
  seulement. Au-delà de dix minutes, plus rien ne se montre : « pas de relevé » n'est pas « personne ».
- **Côté site** : `lireLesVocaux` (`src/lib/compte/api.ts`), puis `lireVocaux` et `nombreEnVocal` (`src/lib/vocaux.ts`).
- **Mise en ligne** : la migration `20261228000100_vocaux_du_clan.sql`, puis la fonction `code-discord`, puis un premier appel de
  `vocaux/tic`. `/etat` dit `vocaux: true` quand les deux sont là.
