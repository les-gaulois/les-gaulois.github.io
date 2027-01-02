<!-- Partie de docs/DIRECTION.md : « Le classement sur Discord ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Le classement sur Discord

Maquette « Le Discord rangé » validée le 1er janvier 2027. Demande du pilote : « la totalité des joueurs, aucun de côté ». Le salon « classement » ne porte qu'un message, que le robot tient à jour.

- **Ce qu'on voit** : l'image d'aujourd'hui, un podium aux vrais Gaulois (une ombre « ??? » pour qui n'en a pas) et la liste. Dessous, « Aujourd'hui », « Semaine », « Mois », « Toujours », puis « Précédent », la page et « Suivant ». Onze joueurs sur la première page, vingt-quatre sur les suivantes.
- **Un clic ne change rien pour les autres** : il ouvre une copie que le joueur est seul à voir. Dans sa copie, les boutons la remplacent sur place.
- **Ce qui est compté** : les points rapportés au clan, avec la règle de la fiche du membre (`src/lib/points-du-membre.ts`) : tous les points de chaque partie à chacun de ses Gaulois, sans partage, et une partie perdue ne retire rien. Ce n'est ni un niveau ni un Elo : qui joue beaucoup monte.
- **Les périodes**, à l'heure de Paris : depuis minuit, depuis lundi minuit, depuis le premier du mois, et depuis la première partie lue (la phrase sous l'image donne le jour). Une partie compte au jour où elle a commencé.
- **À égalité de points, la même place pour chacun**, et l'ordre des pseudos : des Gaulois qui gagnent ensemble ont les mêmes points. Deux premiers, puis un troisième.
- **Qui y est** : tout membre au pseudo public qui a rapporté des points. Un anonyme n'est ni nommé ni compté. Un joueur qui arrive dans le clan y entre à la lecture suivante de la liste, une fois par jour.

**D'où viennent les nombres.** La liste des parties d'un membre ne se relit qu'une fois par jour : elle seule, « Aujourd'hui » n'aurait montré que le matin.

- **Le serveur** donne les points récents : les parties de ce mois-ci et du mois d'avant, notées toutes les cinq minutes pour les statères (`internal.stateres_victoires` et `stateres_presences`). `classement_points` ne répond que pour les empreintes qu'on lui demande.
- **Le site** donne le reste dans `/classement.json` (`src/lib/classement-discord.ts`) : les pseudos publics, l'identifiant de leur fiche, et leurs points d'avant une coupure, le premier d'un mois. « Toujours » est la somme des deux, sans trou ni partie comptée deux fois. Le total de la fiche du membre, relu une fois par jour, peut être en retard sur celui-ci.
- S'il reste des parties anciennes à lire pour quelqu'un, la page « Toujours » le dit.
- Sans parties lues, ou avec un mois de sessions illisible, le site publie `null` : le message du salon reste comme il était.

**La mise à jour.** Chaque minute, le robot demande au serveur si quelque chose a changé : une partie notée, un autre jour, un autre fichier du site (`classement_prendre`). Sinon, il ne dessine rien. Un essai toutes les cinq minutes au plus ; un envoi raté se refait. L'heure sous l'image est celle de la dernière relecture des parties.

**Le code** : `supabase/functions/code-discord/classement.ts`, l'image dans `atelier/images.ts` (`classement`), la migration `20270102000200_grades_et_classement.sql`. Essais : `tests/unit/classement-discord.test.ts`, sur un faux Discord et un vrai Postgres. Droits du robot dans le salon : voir le salon, envoyer des messages, joindre des fichiers.
