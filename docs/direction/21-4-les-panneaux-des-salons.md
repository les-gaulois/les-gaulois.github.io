<!-- Partie de docs/DIRECTION.md : « Les panneaux des salons ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Les panneaux des salons

Maquette « Le Discord rangé » validée le 1er janvier 2027. Un salon qui sert à faire quelque chose ne porte qu'un message du robot : une image et des boutons. Sept panneaux : rôles, tickets, boosters, opl, classement, créer-ton-vocal et panel.

- **Ils se posent seuls** : `/ranger` note où chacun habite (`internal.salons_lieux`). Le réveil en pose ou en remet un par minute, à tour de rôle (`poserUnPanneau`). Un panneau effacé à la main ne revient pas de lui-même : `/panneau` le remet, ou un clic sur « Ranger » (`oublierLesEffaces`, migration `20270102001000_panneau_efface_a_la_main`). Seul le classement revient de lui-même, dès qu'il change.
- **`/panneau`** en pose un dans le salon où on la tape, et il y habite désormais. Elle remplace `/roles` et `/boosters` ; `/tickets` reste, pour choisir la catégorie, le journal et le rôle prévenu. Il faut « Gérer le serveur ».
- **Jamais deux** : la base note où est chaque panneau (`internal.salons_panneaux`). Il se modifie sur place, et l'ancien s'efface s'il change de salon. À chaque pose (rôles, boosters, opl, classement, panel), le robot retire aussi du salon ses autres panneaux du même genre, et aucun autre message.
- **Toujours en bas** : sous opl arrivent les annonces, sous le panel les demandes. Toutes les dix minutes, le robot regarde si un message a caché l'un d'eux, ou celui des boosters ; si oui, il le reposte tout en bas sans notifier, puis efface l'ancien (`redescendreUnPanneau`), seulement dans le salon que `/ranger` a noté. Après un message écrit par quelqu'un, il attend dix minutes de calme.
- **Des boutons de la même largeur** : des espaces invisibles des deux côtés (`memeLargeur`). Discord ne dit pas ses largeurs : la table des lettres est calée sur des boutons mesurés sur une capture.
- **Les anciens panneaux** encore affichés marchent toujours.
- **L'image** est un GIF de 1 200 points que la fonction dessine elle-même (`atelier/`) : un des huit paysages du jeu, de vrais Gaulois, un titre sur le ruban. Elle n'écrit jamais ce que dit un bouton. Si le dessin échoue, le message part sans elle.
- **Une réponse à un clic** n'est vue que par qui a cliqué, avec son image et son Gaulois. Les refus sont en texte seul.

**Le réveil** : pg_cron (`gal-salons`) appelle la fonction chaque minute, à `POST …/code-discord/salons/tic`, avec une adresse que la base n'accepte que sous une forme fixe, et un jeton qu'elle a tiré elle-même. Un appel sans ce jeton ne fait rien avancer, et deux appels dans la même minute n'en font qu'un. Chaque tâche de `TACHES` (`panneaux.ts`) a sa minute, pour ne jamais en dessiner deux à la fois : Supabase ne laisse que 2 secondes de calcul par appel. Après la toute première mise en ligne, un appel à la main (`curl -X POST`, sans jeton) donne son adresse à la base : sans lui, rien ne se réveille.

**Les tournois OPL** (`opl.ts`), dans annonce-opl, posé seulement avec `/panneau` : « Dernière annonce » mène au dernier message d'un webhook, ou qui mentionne un rôle ou tout le monde. « Me prévenir » envoie un message privé à chaque nouvelle annonce, même si le salon est caché ; des messages privés fermés l'arrêtent. La base ne garde que le numéro Discord de qui l'a demandé.

**Le code** : `reponses.ts` (ce que tous partagent), `panneaux.ts`, `roles.ts`, `tickets.ts`, `boosters.ts`, `opl.ts`, `classement.ts`, `vocal.ts`, `panel.ts`, et les images dans `atelier/`. Les paysages, lettres et objets sont fabriqués par `scripts/fabriquer-paysages-discord.ts`, `fabriquer-encre-discord.ts` et `fabriquer-objets-discord.ts`. Migrations `20270102000150_salons_socle` et `20270102000600_opl`. Essais : `reponses-discord`, `panneaux-discord`, `opl-discord`, `roles-panneau`, `tickets-discord`, `boosters-discord` et `atelier-images` dans `tests/unit/`.

**Restent du site d'avant**, parce que d'anciens messages les montrent encore : `/commandes/roles.gif`, `/commandes/boosters.gif`, les émojis et les vignettes (`src/lib/roles-gif.ts`, `boosters-gif.ts`, `emojis-discord.ts`, `icones-roles.ts`, `guichet-image.ts`).
