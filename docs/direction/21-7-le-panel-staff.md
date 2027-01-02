<!-- Partie de docs/DIRECTION.md : « Le Panel Staff ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Le Panel Staff

Pièce de la maquette « Le Discord rangé », validée le 1er janvier 2027 : l'équipe gauloise traite les demandes d'adhésion et voit les tickets sans quitter Discord. Un panneau dans le salon « panel », trois boutons : Demandes, Tickets, opl.

- **Le nombre se lit sans cliquer** : sur l'image (« 5 en attente »), sur les boutons, et à la fin du nom de la catégorie, « 🔒 Panel Staff (5) ». Ce sont les demandes en attente, plus les tickets que personne n'a pris (pastille orange). Un ticket pris se lit encore sous « Tickets », après les autres, mais ne compte plus.
- **À jour en une minute** (`panelTic`) : le panneau n'est redessiné que si un nombre a changé. Discord n'accepte que deux changements de nom par dix minutes : la catégorie change de nom toutes les six minutes au plus, et peut donc avoir un peu de retard. Le robot ne touche qu'au nombre : l'équipe peut renommer la catégorie. Si Discord ne donne pas ses salons, rien ne change plutôt qu'un nombre faux.
- **Qui** : un officier, un admin ou le fondateur du site, validé et non suspendu, reconnu à son compte Discord, à chaque clic et côté serveur. Un rôle Discord n'ouvre rien, un vieux bouton non plus.
- **Demandes** : une à la fois, la plus ancienne d'abord, avec le Gaulois du joueur, depuis quand la demande attend et si le joueur est dans la liste officielle. Ni lien ni identifiant OpenFront, ni mot du joueur : « Voir sur le site » y mène. Le site demande une confirmation pour un joueur absent de la liste ; ici « Absent » est en doré, et le clic suffit, comme sur la maquette.
- **Accepter et refuser, c'est le site** : `panel_decider` pose l'officier comme appelant, pour cet appel seul, et appelle `review_membership`, la fonction de l'onglet Demandes (le même procédé que l'achat au marché depuis Discord). Rangs, suspension, trente actions par minute, un seul compte par joueur, rôle prévu, journal au nom de l'officier : rien n'est recopié, donc rien ne peut diverger.
- **Refuser** demande une des trois raisons toutes prêtes du site. Le joueur la lit dans « Mon compte ».
- **Deux personnes à la fois** : la base verrouille la demande, la première décision compte, l'autre lit « Cette demande est déjà réglée. » et voit la suivante.
- **Tickets** : rien n'est noté en base. Un ticket est un salon qui porte le sujet posé par `tickets.ts` ; « Sans réponse » compte depuis son ouverture, en doré après un jour. La pastille fait foi : une réponse écrite sans « Je m'en occupe » laisse le ticket en attente.
- **opl** : deux liens, le salon et sa dernière annonce (même règle que `opl.ts`). Grisé tant que `/ranger` n'a pas noté ce salon.
- **Droits du robot** : dans la catégorie du panel, « Voir les salons » et « Gérer les salons » (le nom) ; dans le salon, « Envoyer des messages », « Joindre des fichiers » et « Voir les anciens messages » ; voir la catégorie des tickets et opl.
- **Le code** : `supabase/functions/code-discord/panel.ts`, migration `20270102000300_panel_staff.sql`, essais `tests/unit/panel-discord.test.ts` (les vraies fonctions du site sur le banc, un faux Discord).
