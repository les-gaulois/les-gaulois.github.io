<!-- Partie de docs/DIRECTION.md : « Ranger le serveur ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Ranger le serveur

Demande du pilote : « je voulais surtout que tu me réorganise tout les salons, afin de diminuer la quantité de salon visible ». Maquette « Le Discord rangé » validée le 1er janvier 2027 (« Oui, je valide »). Un seul `/ranger` met tout en place, nouveaux salons compris (« je vais rien /ranger tant que tu a pas fini de coder », 2 janvier 2027).

- **Qui** : un admin ou le fondateur du site, validé, reconnu à son Discord (`ranger_etat`, migration `20270101000100_rangement_du_serveur`). Vérifié à la commande et à chaque bouton, et une seconde fois en SQL avant d'écrire.
- **Rien ne change sans un clic** : `/ranger` montre le plan, que seul le demandeur voit. Il nomme les rôles qui comptent comme membres et comme équipe (`Plan.roles`). « Voir le détail » nomme chaque salon et, pour ceux que les visiteurs ne verront pas, les rôles qui les verront vraiment (`Plan.acces`, calculé sur les réglages d'après, sans les administrateurs ni les robots). « Ranger » relit le serveur, garde comment c'était, puis agit. « Tout remettre » rend le serveur d'origine, même après plusieurs rangements.
- **Aucun salon n'est supprimé.** Un salon qui ne sert plus part dans « Archives », tout en bas, caché aux membres : l'équipe le voit, sauf s'il était déjà privé, car il garde alors ses réglages. « Tout remettre » ne supprime que ce que `/ranger` a créé : ses catégories si elles sont vides, ses salons si personne d'autre que lui n'y a écrit, son rôle.
- **Le plan** (`PLAN` dans `rangement.ts`) :
  - « Le clan » reçoit gal-rapport, tracker-victoire, classement, mon-gaulois (les ouvertures et les achats), boosters (leur panneau) et marché.
  - Nouveaux, mon-gaulois, boosters, marché, média, route-de-l-infini, commandes et le vocal afk ne se montrent qu'aux membres.
  - `➕│créer-ton-vocal` naît en haut de « Vocal » (« Créer ton vocal »). Les vocaux Duo, Trio, Quatuor et l'ancien « Créer ton vocal » partent aux archives. Vocal 1, 2 et 3 restent.
  - Vocal EVENT ne se montre plus à tous que les soirs d'événement (plus bas).
  - La catégorie de l'équipe devient « Panel Staff », avec un salon neuf pour le panneau, `🛎️│panel`. Annonce-staff, commandes-staff, chat-staff, modérateur, dév et admin y restent.
  - « À la demande » est l'ancienne catégorie opl : `💬│opl`, info-site-gal et tracker-défaites y vont, pour que chacun la mette en sourdine et la cache chez lui.
  - Giveaway, duel-gaulois, info-pixel-map, historique, annonce-opl, cmd-bot et le compteur de membres partent aux archives.
- **Le plan peut changer d'avis.** Le premier rangement (2 janvier 2027, 12 h 31) avait mis le panneau de l'équipe dans commandes-staff, celui des boosters dans mon-gaulois, et boosters, modérateur et dév aux archives ; le pilote a demandé l'inverse une demi-heure après. `/ranger` lit donc comment c'était (`ranger_etat`, migration `20270102000900_ranger_change_d_avis`) : un salon qu'il avait renommé se reconnaît à son premier nom et le reprend, un salon qui sort des archives retrouve ses accès d'alors, sauf si le staff a changé ses réglages depuis.
- **Une catégorie renommée se reconnaît encore** : à un de ses anciens noms, sinon aux salons qu'elle contient (`reperes`). Le 2 janvier 2027, « Textuel » s'appelait déjà « Général », et « Village des Gaulois » venait de naître.
- **Le rôle du robot**, « Le Gaulois (outils) » : créé et donné par `/ranger`, sans « Administrateur ». Il porte ce que ses pièces demandent (gérer les salons, les rôles et les webhooks, lire le journal du serveur, les droits d'un vocal). Là où il travaille, le robot a aussi son accès à lui dans le salon.
- **Les webhooks suivent** : les annonces d'opl arrivent dans `💬│opl`, et les demandes d'adhésion dans `🛎️│panel`, sauf si le même lien sert à autre chose ; la réponse dit alors quoi régler dans la Direction. « Tout remettre » les ramène.
- **Les panneaux arrivent seuls** : `/ranger` note où le robot travaille (`internal.salons_lieux`), puis le réveil en pose un par minute (« Les panneaux des salons »). Ce relevé éteint aussi l'ancien salut du salon général.
- **Qui voit quoi** : aucun salon ne s'ouvre à quelqu'un qui ne le voyait pas. Un salon déjà caché garde ses réglages. « Membre » : les rôles qui voient général-gal, sinon le rôle « Membres [GAL] ». Un robot qui voyait un salon le voit toujours, archives comprises et même sans « Administrateur » ; un accès donné en propre à quelqu'un reste aussi.
- **Un rangement arrêté en route se finit en relançant** : la liste des salons du robot se note en dernier, après les webhooks. Tant qu'elle ne correspond pas au serveur, `/ranger` le dit et le bouton « Ranger » reste actif, même si tous les salons sont à leur place.
- **Sans savoir qui est l'équipe** (ni chat-staff, ni rôle « Staff »), rien ne part aux archives ni au Panel Staff : l'équipe y perdrait ses salons. La réponse le dit.
- **Un salon interdit exprès à un rôle** (« Muet », par exemple) ne se cache pas aux visiteurs : Discord fait passer l'accord donné au rôle des membres avant ce refus, et le membre puni le reverrait. Il garde ses réglages, n'est pas archivé, et la réponse le nomme.
- **Ce que le plan ne reconnaît pas ne bouge pas** : un salon inconnu, deux salons du même nom, une catégorie absente. La réponse le dit. Les tickets ouverts et les logs ne sont jamais touchés.
- **« Administrateur », le temps du rangement** : sans ce droit, Discord ne montre pas au robot les salons de l'équipe. À donner au rôle du robot avant, à retirer juste après ; il faut le redonner pour « Tout remettre ».
- **Les refus de Discord** : un salon ne change de nom que deux fois par dix minutes. Le nom part donc à part, un refus est nommé dans la réponse, et relancer reprend là où c'en était.
- **Ce qui est gardé** (`internal.rangements`) : le nom, la catégorie, la place et les réglages des salons touchés, lus par la seule clé de service. Un réglage donné à un membre y porte son numéro Discord. Tout est vidé quand tout est remis. Le journal de l'équipe ne note que qui, quoi et combien de salons.

**Vocal EVENT** (`event.ts`) : il s'ouvre à tous une heure avant un événement prévu dans ce vocal (les événements du serveur Discord), et se referme quand l'événement finit ou est retiré. Regardé toutes les cinq minutes ; seul « Voir le salon » de tout le monde change.

**Mise en ligne** : les migrations, puis la fonction `code-discord`, qui crée elle-même la commande. Essayé sans vrai Discord : `tests/unit/ranger-discord.test.ts`, `ranger-serveur.test.ts` et `panneaux-discord.test.ts`, sur un faux serveur (`ranger-banc.ts`, `robot-banc.ts`).
