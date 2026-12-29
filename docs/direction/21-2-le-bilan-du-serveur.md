<!-- Partie de docs/DIRECTION.md : « Le bilan du serveur ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Le bilan du serveur

Demande du pilote, 29 décembre 2026 : que le robot regarde le serveur Discord « afin qu'il voie ce qu'il y a à améliorer ». Première maquette, en texte, refusée (« c'est moche ») ; la seconde, en images, validée (« Oui, construis-la »), avec cette règle : « seuls les admins et fondateur ont accès à cette commande ».

- **Qui** : un compte du site validé, admin ou fondateur, reconnu à son Discord (`discord_est_admin`, migration `20261229000300`). Vérifié à la commande et à chaque bouton, avant toute lecture. Discord ne montre la commande qu'à qui peut « Gérer le serveur » : ce droit seul ne l'ouvre pas, et un admin du site qui ne l'a pas sur Discord ne la voit pas.
- **Ce qui est lu** : les salons, leurs réglages, les rôles (`GET /guilds/{serveur}` et `/channels`). Aucune conversation : la date du dernier message se lit dans son numéro, que Discord donne avec le salon. Rien n'est changé ni gardé. Le robot ne nomme aucun membre (un salon ou un rôle garde son nom, même si c'est celui d'un joueur) ; les salons des tickets, qui portent un pseudo, sont écartés des points et seulement comptés dans le relevé.
- **La réponse** : seul le demandeur la voit. Le résumé (quatre huttes, une loupe), un bouton par sujet, puis « Relevé entier », un fichier texte avec chaque salon et chaque rôle. Chaque clic relit le serveur.
- **Les points** (`faireLeBilan`, seuils en tête de `bilan.ts`) :
  - Sécurité : trop de droits pour tout le monde, un rôle qui peut prévenir tout le monde sans modérer, un salon ouvert dans une catégorie privée, des robots administrateurs, plus de deux rôles administrateurs, pas de double authentification exigée, aucune vérification des nouveaux.
  - Salons : sans message depuis plus de 60 jours (sauf ceux où les membres n'écrivent pas), même nom, sans description, catégories vides (sauf celle des tickets) ou de plus de 15 salons.
  - Rôles : même nom, mêmes droits quand ils en donnent plus que tout le monde, nom laissé par Discord.
  - Arrivée : plus de 15 salons visibles d'un coup, règles absentes, fermées ou après la troisième place, nulle part où écrire.
- **Ce qu'il ne sait pas** : si un salon vocal sert encore (Discord ne donne pas cette date), ni si un choix est voulu. Il relève, il ne juge pas.
- **Les images** : le site publie des GIF sans chiffre, `/commandes/bilan-….gif`, avec le tracé des chiffres rangé dans le fichier. La fonction écrit les siens dans la première vue et glisse de petites vues dans l'animation (`bilan-gif.ts`) : la redessiner entière dépasserait le temps que Supabase donne. Sans image, la réponse part en texte.
- **Mise en ligne** : la migration, puis le site (les images), puis la fonction `code-discord`, qui crée elle-même la commande.
- **Essayé sans vrai Discord** : `tests/unit/bilan-discord.test.ts`, `bilan-images.test.ts`, `bilan-serveur.test.ts`.
