<!-- Partie de docs/DIRECTION.md : « Le village des Gaulois » › « Les paliers de victoires et leur booster » › « Les boosters sur Discord ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

#### Les boosters sur Discord

Demande du pilote, 26 décembre 2026, pour faire revenir les joueurs sur le site : « Un panneau fixe avec un bouton « Ouvrir mon booster » », « Un message privé, une fois par semaine au plus […] Il ne part qu'à ceux qui l'acceptent et qui ont vraiment quelque chose à prendre ». Maquette validée le même jour (« Oui, construis-les »).

- **Le panneau** : `/boosters`, tapée dans un salon par qui peut « Gérer le serveur », y pose une image et deux boutons. Chacun reçoit une réponse que lui seul voit.
  - « Ouvrir mon booster » ouvre le plus ancien booster de loterie pas encore ouvert (`discord_boosters`), avec les règles, les chances et les verrous de `ouvrir_booster_loterie`. La réponse montre les billets jour par jour, « Ouvrir le suivant » s'il en reste, et « Voir mon pass » vers `/village#sentier`.
  - « Me prévenir en privé » note la demande (`discord_rappel`). « Ne plus me prévenir » l'efface, même pour un compte qui n'est plus validé.
- **Le message privé** : le lundi à partir de 19 h, heure de Paris, veille du tirage. Il dit combien de boosters et de paliers du pass attendent. Rien ne part à qui n'a rien à ouvrir. Un booster pas ouvert compte quand même au tirage : le message ne dit jamais qu'il se perd.
- **Une fois par tirage** : `rappels_a_envoyer` note le tirage avant l'envoi. Si Discord refuse, deux autres essais le même soir ; s'il ne répond pas ou tombe en panne, le message est tenu pour parti. Des messages privés fermés arrêtent le rappel (`rappel_rendu`). Qui s'inscrit un lundi après 19 h est prévenu la semaine d'après.
- **Qui l'envoie** : la fonction `code-discord` (`boosters.ts`), avec le jeton du robot « Le Gaulois » : les boutons d'un message d'un autre robot n'arriveraient pas à elle. La tâche pg_cron `gal-rappels` la réveille chaque minute du lundi soir tant qu'il reste quelqu'un, par la porte `POST …/code-discord/rappels/tic` ; quatre messages par réveil. Cette porte n'a pas de secret : elle ne fait que ce que la base a décidé. L'adresse est notée au premier « Me prévenir en privé ».
- **Les images** : le site dessine le panneau et les fonds à chaque construction (`src/lib/boosters-discord.ts`, publiés dans `/commandes.json`) ; la fonction pose le Gaulois du joueur sur le fond. Sans image, le message part en texte.
- **Un clic ne compte pas dans « Qui revient »** : seule l'ouverture du pass sur le site y entre.
- **Mise en ligne** : coller `.cache/a-coller-boosters-discord.sql` (`npx tsx scripts/a-coller-boosters-discord.ts`), mettre en ligne la fonction, puis taper `/boosters` dans le salon choisi. `/etat` dit `"boosters":true` quand la migration est là.
- **Essayé sans vrai Discord** : la migration sur PGlite (`tests/unit/boosters-discord-serveur.test.ts`), le robot avec un faux Discord (`tests/unit/boosters-discord.test.ts`).
