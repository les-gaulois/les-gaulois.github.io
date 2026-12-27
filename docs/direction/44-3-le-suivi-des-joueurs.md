<!-- Partie de docs/DIRECTION.md : « Le suivi des joueurs ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Le suivi des joueurs

Demandé par le pilote le 27 décembre 2026, pour remplacer les alertes « 3 défaites en solo » d'un ancien robot, dont 21 sur 31 avaient été closes sans rien faire : en solo, trois défaites de suite sont courantes. Dans un salon privé de l'équipe gauloise, le robot « Le Gaulois » ouvre un dossier sur un joueur ; l'équipe décide. Le robot ne juge pas, n'exclut personne et n'agit jamais dans OpenFront.

**Quand un dossier s'ouvre** (`src/lib/suivi-joueurs.ts`) : quelques minutes après une partie, sur les 30 derniers jours du joueur, avec dix parties au moins sous le tag (publiques, en équipe, hors classé).

- **Orange**, qui mentionne le rôle « Staff » : 0,50 point au plus au total, ET nettement moins de victoires que le clan sur les mêmes formats (5 chances sur 100 au plus d'en avoir si peu par hasard).
- **Vert**, sans mention : trois parties sur quatre en solo ou plus, et il gagne comme les autres. À inviter en team.

Essai du 27 décembre 2026 sur les 1 233 parties du clan des 30 jours d'avant : 112 joueurs, dont 51 avec dix parties ; aucun orange, six verts. Le hasard seul en aurait mis moins de deux sous la barre des 5 %. Avec le total seul, cinq joueurs auraient été signalés, dont des joueurs solo qui gagnent normalement.

**L'image** (`src/lib/suivi-image.ts`) : les points gagnés, perdus et au total, en solo et en team, puis la courbe du total, une colonne par partie, 40 au plus. Dessous : le nombre d'avertissements déjà reçus, avec leur date et leur auteur, et son Discord.

**Les boutons** (`supabase/functions/code-discord/suivi.ts`), pour le rôle « Staff » de Discord, un administrateur du serveur, ou un officier du site ; jamais sur son propre dossier, si le Discord du joueur est connu (sinon, la base ne peut pas le deviner) :

- « Relier son Discord », ou « Changer son Discord » quand il est déjà connu : l'équipe choisit le membre, et peut corriger une erreur avant d'avertir.
- « Inviter à jouer » (vert) : un message privé.
- « Avertir » (orange) : une petite fenêtre pour la raison et un mot, puis un message privé. Sans Discord connu, ou s'il refuse les messages, l'avertissement est noté et le robot donne le texte à copier.
- « Exclure » (orange) : le message demande si l'exclusion est bien faite sur OpenFront. « C'est fait sur OpenFront » la note pour de bon ; « Annuler l'exclusion » revient en arrière. Pas de fenêtre, pas de ban, pas de retour après validation : le joueur refait une demande dans le jeu.
- « Rien à faire » : le dossier se ferme.

Un seul dossier ouvert par joueur, suivi par son identifiant OpenFront : changer de pseudo n'efface rien. Après une décision, 30 jours de calme ; 30 jours après une invitation ou un avertissement, le message gagne une ligne : ses parties en team depuis, et leurs points. Un exclu revenu repart de zéro, et son dossier dit « Déjà exclu ». Un dossier laissé ouvert 30 jours, ou effacé à la main dans Discord, laisse la place à un plus récent au bout de ces 30 jours.

**Mettre en route** : coller la migration `20261227000900` (`npx tsx scripts/a-coller-suivi-des-joueurs.ts`), remettre en ligne `code-discord` (`/etat` dit alors `"suivi":true`), puis régler le salon dans Direction > Discord. Le lien ne sert qu'à connaître le salon : « Le Gaulois » y poste lui-même, et doit pouvoir voir le salon, écrire, joindre des fichiers et voir les anciens messages. Pour que « Staff » soit vraiment prévenu, il lui faut aussi « Mentionner @everyone, @here et tous les rôles », sauf si ce rôle est mentionnable par tous. Le premier passage ne fait que noter les parties du moment.

**Ce qui est gardé** : les tables `internal.suivi_dossiers` et `internal.suivi_discord`, fermées à tous sauf au serveur, absentes de la sauvegarde. L'identifiant d'un joueur, même anonyme, y est écrit et se voit dans le salon privé ; jamais sur le site, dans le dépôt ni dans le journal public de l'Action.
