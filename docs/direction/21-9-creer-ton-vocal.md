<!-- Partie de docs/DIRECTION.md : « Créer ton vocal ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## Créer ton vocal

Pièce de la maquette « Le Discord rangé », validée le 1er janvier 2027. Un membre ouvre son vocal d'un clic dans `➕│créer-ton-vocal`, le règle depuis le chat de ce vocal, et le robot l'efface quand il est vide.

**Le panneau de créer-ton-vocal**

- Il montre les vocaux ouverts, une image chacun (le Gaulois et le nom du propriétaire, « Ouvert à tous, 3 présents », un cadenas s'il est fermé), et ceux qui cherchent une équipe.
- « Créer mon vocal » ouvre une fenêtre, avec le nom et les places de la dernière fois. Un vocal par joueur, 25 en tout.
- « Je cherche une équipe » met dans la liste pour une heure. « Rejoindre » mène au vocal, demande le code ou envoie la demande.
- Une phrase dit à quelle heure le clan joue le plus ce jour-là (`/heures.json`, calculé par le site sur les parties du clan).

**Le panneau du vocal**, dans son chat : pour son propriétaire, et pour qui peut gérer les salons.

- **Qui entre** : ouvert à tous, sur demande, ou avec un code dit à voix haute (sans accent ni majuscule ; cinq essais par dix minutes). Un refus vaut dix minutes. La ligne sous le nom du vocal le dit dans la liste des salons.
- **Inviter** des joueurs, par la recherche de Discord. **Exclure** : il sort et son invitation tombe ; si le vocal est ouvert, il peut revenir.
- **Couper** le micro, la vidéo et le partage, ou la soundboard, pour quelques joueurs ou pour tous. La fenêtre montre ce qui est déjà coupé.
- **Renommer**, et changer les places. Discord n'accepte que deux changements de nom par dix minutes.
- **Appeler le clan** : le même frein que l'appel du site (un par membre toutes les dix minutes, un pour tous toutes les deux).

**Chaque minute** (`vocalTic`) : un vocal où il n'y a plus personne s'efface au premier relevé, soit deux minutes au plus après le dernier départ. Si personne n'y est jamais entré, il reste deux minutes. Juste avant d'effacer, le robot demande à Discord si le propriétaire, ou ceux qui y étaient au relevé d'avant, n'y sont pas revenus ; sans réponse, il attend le relevé suivant. Une victoire jouée par deux présents au moins se fête dans le chat. Un quart d'heure après l'effacement, la soirée part dans gal-rapport (qui, et combien de parties gagnées), si deux joueurs y ont joué deux parties ensemble. Les parties sont celles que le site note déjà, rapprochées par le compte relié.

**Les droits** se recalculent toujours en entier (`reglagesDe`) : ceux de la catégorie, puis qui est fermé dehors, invité ou coupé. Le robot ne peut donner que les droits qu'il a (`DROITS_DES_VOCAUX`, portés par son rôle).

**Ce que personne ne contourne** : un accord donné à quelqu'un passe, chez Discord, avant le refus d'un de ses rôles. Alors, avant d'en donner un, le robot relit les droits de ses rôles dans la catégorie des vocaux (`peutParler`) : qui n'a pas le droit d'y parler (« Muet ») n'ouvre pas de vocal, n'entre ni par code ni sur demande, et ne peut pas être invité. Le staff (le rôle « Staff », ou un droit de modération) ne se coupe pas et ne s'exclut pas, sauf par qui gère les salons (`duStaff`). Le numéro dans le bouton doit être celui du propriétaire du salon. L'appel au clan garde son frein de dix minutes même si le vocal est rouvert.

**Ce qui est gardé** (migration `20270102000500_vocaux_crees`, clé de service seulement) : le vocal, ses invités et ses joueurs coupés, et qui y a été vu, jusqu'à un quart d'heure après sa fin ; la recherche d'équipe, une heure ; le nom et les places du dernier vocal de chacun, et l'heure de son dernier appel au clan.

**À voir sur le vrai Discord** : une coupure sur un joueur déjà connecté (le robot le replace dans le même vocal pour qu'elle prenne), la ligne sous le nom, les boutons de même largeur.

**Le code** : `supabase/functions/code-discord/vocal.ts`, images `bandeauDeVocal`, `ligneDeVocal`, `cherchentUneEquipe` et `equipe` d'`atelier/images.ts`. Essais : `tests/unit/vocal-discord.test.ts`, sur un faux Discord et un vrai Postgres.
