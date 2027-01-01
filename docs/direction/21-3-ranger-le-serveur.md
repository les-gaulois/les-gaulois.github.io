<!-- Partie de docs/DIRECTION.md : « Ranger le serveur ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Ranger le serveur

Demande du pilote : « je voulais surtout que tu me réorganise tout les salons, afin de diminuer la quantité de salon visible ». Maquette « Le Discord rangé » validée le 1er janvier 2027 (« Oui, je valide »). `/ranger` en est la première pièce.

- **Qui** : un admin ou le fondateur du site, validé, reconnu à son Discord (`ranger_etat`, migration `20270101000100`). Vérifié à la commande et à chaque bouton, et une seconde fois en SQL avant d'écrire.
- **Rien ne change sans un clic** : `/ranger` montre le plan, que seul le demandeur voit. « Voir le détail » nomme chaque salon. « Ranger » relit le serveur, garde comment c'était, puis agit. « Tout remettre » rend le serveur d'origine, même après plusieurs rangements.
- **Aucun salon n'est supprimé.** Un salon qui ne sert plus part dans « Archives », tout en bas, que seule l'équipe voit. « Tout remettre » ne supprime que les catégories créées par `/ranger`, et seulement si elles sont vides.
- **Le plan** (`PLAN` dans `rangement.ts`) : « Le clan » reçoit gal-rapport, tracker-victoire, classement, mon-gaulois et marché ; nouveaux, mon-gaulois, marché, média, route-de-l-infini, commandes et le vocal afk ne se montrent qu'aux membres ; giveaway, boosters, duel-gaulois, info-pixel-map, modérateur, dév, historique et le compteur de membres partent aux archives.
- **Pas encore rangé**, parce que ce qui doit les remplacer n'existe pas : les vocaux Duo, Trio et Quatuor, « Créer ton vocal », Vocal EVENT, opl, et la catégorie de l'équipe. Chaque pièce ajoutera ses lignes au plan en arrivant.
- **Qui voit quoi** : aucun salon ne s'ouvre à quelqu'un qui ne le voyait pas. Un salon déjà caché garde ses réglages. « Membre » : les rôles qui voient général-gal, sinon le rôle « Membres [GAL] ». Un robot qui voyait un salon le voit toujours, archives comprises et même sans « Administrateur » ; un accès donné en propre à quelqu'un reste aussi.
- **Un salon interdit exprès à un rôle** (« Muet », par exemple) ne se cache pas aux visiteurs : Discord fait passer l'accord donné au rôle des membres avant ce refus, et le membre puni le reverrait. Il garde ses réglages, n'est pas archivé, et la réponse le nomme.
- **Ce que le plan ne reconnaît pas ne bouge pas** : un salon inconnu, deux salons du même nom, une catégorie absente. La réponse le dit. Les tickets ouverts et les logs ne sont jamais touchés.
- **« Administrateur », le temps du rangement** : sans ce droit, Discord ne montre pas au robot les salons de l'équipe. À donner au rôle du robot avant, à retirer juste après ; il faut le redonner pour « Tout remettre ».
- **Les refus de Discord** : un salon ne change de nom que deux fois par dix minutes. Le nom part donc à part, un refus est nommé dans la réponse, et relancer reprend là où c'en était.
- **Ce qui est gardé** (`internal.rangements`) : le nom, la catégorie, la place et les réglages des salons touchés, lus par la seule clé de service. Un réglage donné à un membre y porte son numéro Discord. Tout est vidé quand tout est remis. Le journal de l'équipe ne note que qui, quoi et combien de salons.
- **À la main, après** : taper `/boosters` dans mon-gaulois, pour y poser le panneau. Un robot invité sans aucune permission n'a pas de rôle à lui : `/ranger` ne peut pas le reconnaître, et il perd les salons qui se cachent. Lui redonner l'accès à la main si cela arrive.
- **Mise en ligne** : la migration, puis la fonction `code-discord`, qui crée elle-même la commande. Essayé sans vrai Discord : `tests/unit/ranger-discord.test.ts` et `ranger-serveur.test.ts`, sur un faux serveur (`ranger-banc.ts`).
