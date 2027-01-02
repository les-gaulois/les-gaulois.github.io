<!-- Partie de docs/DIRECTION.md : « Les grades sur Discord ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Les grades sur Discord

Maquette « Le Discord rangé » validée le 1er janvier 2027. Un joueur prend son grade en tapant `/register` dans le salon « grades » : un autre robot lui donne le rôle. Le nôtre le fête dans gal-rapport, avec une image et sa mention : « @Jod passe **Sergent** ! Bravo ! ».

- **Les grades**, du plus bas au plus haut : Soldat, Caporal, Sergent, Adjudant, Major, Lieutenant, Capitaine, Commandant, Colonel, Général, Légende. Le robot reconnaît le rôle à son nom, sans les emojis, tirets et espaces du début, avec ou sans « d'OpenFront » à la fin. Un rôle renommé autrement n'est plus un grade pour lui : changer alors `GRADES` dans `grades.ts`.
- **Comment il le sait** : le journal d'audit du serveur Discord, toutes les cinq minutes. Il ne retient que les rôles de grade donnés ou retirés. Le premier passage pose seulement le point de départ : aucun grade d'avant ne s'annonce.
- **Seulement une montée** : le grade doit être le plus haut que le robot connaisse au joueur, et le plus haut qu'il porte au moment de l'annonce. Une descente, un rôle retiré puis redonné ou un grade déjà porté ne s'annoncent pas.
- **Une seule fois** par joueur et par grade, pour toujours. De plusieurs grades donnés d'un coup, seul le plus haut se fête.
- **Deux annonces par passage** au plus ; les autres attendent le suivant. Une image ou un envoi raté se refait, après avoir regardé si le message n'était pas déjà parti. Au bout d'une journée, l'annonce est abandonnée.
- **Le droit qu'il lui faut** : « Voir les logs du serveur ». Sans lui, rien ne s'annonce, et le journal de la fonction le dit à chaque passage. Dans gal-rapport : voir le salon, envoyer des messages, joindre des fichiers et voir l'historique.
- **Ce qui est gardé** (`internal.grades_vus`) : le numéro Discord du joueur, le grade, l'heure, et si c'est annoncé. Lu par la seule clé de service.

**Le code** : `supabase/functions/code-discord/grades.ts`, l'image dans `atelier/images.ts` (`grade`), les fonctions `grades_prendre`, `grades_noter` et `grades_regler` de la migration `20270102000200_grades_et_classement.sql`. Essais : `tests/unit/grades-discord.test.ts`, sur un faux Discord et un vrai Postgres.
