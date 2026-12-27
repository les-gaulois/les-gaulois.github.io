<!-- Partie de docs/DIRECTION.md : « Les messages Discord » › « Les mentions du robot ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

### Les mentions du robot

Demande du pilote, 27 décembre 2026 : « à chaque envoi sur Discord, pour tous les types de messages, qui tague le joueur en question ».

- **Qui est mentionné** : le ou les joueurs dont parle le message, s'ils ont un compte validé sur le site. Les messages qui parlent d'un joueur : plus actifs, paliers, bienvenue, « Jouer ensemble », gazette, flammes, achats, marché, duels, « La main de Gaulois », gros gains du casino, loterie, pass, première victoire. À un achat au marché, l'acheteur seul : nommer le vendeur dirait qu'il a vendu.
- **Un pseudo caché le reste** : là où une mention relierait un compte Discord à un joueur OpenFront (parties, duels), il faut un pseudo public.
- **Sans mention, choix du pilote** le même jour (« je veux pas de notif pour les victoires et score utilité ») : l'image de chaque victoire et le score d'utilité. Ne pas les remettre sans sa demande.
- **Sans mention** : les messages qui ne nomment personne (alertes de place, course du soir, records du clan, nouveautés), les commandes, et le suivi des défaites, un salon privé que les joueurs ne voient pas.
- **Le chemin** : `mentions_discord(p_sorte, p_cles)` (migration `20261227000100`, clé de service seule) donne les numéros Discord au moment de l'envoi ; `src/lib/mentions-discord.ts` les ajoute au message avec `allowed_mentions.users`, jamais `@everyone`. Ni dans `data/`, ni dans un journal d'Action. Une panne laisse partir le message sans mention.
- **Le marché** passe par le robot « Le Gaulois » : `code-discord/marche.ts` écrit la mention au-dessus de l'image. Il faut remettre la fonction en ligne.
