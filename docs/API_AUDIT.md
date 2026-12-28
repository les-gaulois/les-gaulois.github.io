# Audit de l'API OpenFront pour le clan [GAL]

- **Date des tests :** 5 novembre 2026, vers 10 h UTC.
- **Base testée :** `https://api.openfront.io`.
- **Documentation lue :** [`docs/API.md`](https://github.com/openfrontio/OpenFrontIO/blob/main/docs/API.md).
- **Code du jeu lu :** branche `main`, commit `5b75bd3` (`packages/shared/src/ClanApiSchemas.ts`, `src/client/ClanApi.ts`, `packages/engine/src/configuration/EngineConfig.ts`, `packages/engine/src/execution/AttackExecution.ts`).

Toutes les réponses citées sont réelles. Elles sont raccourcies avec `…`, et les identifiants de joueurs sont masqués, car ce document sera public.

## 1. Ce qu'il faut retenir

| Sujet | Résultat |
|---|---|
| Classement officiel | Disponible et mis en cache 1 h. Il couvre 90 jours glissants. GAL est **2ᵉ** au moment du test. |
| Stats du clan | Disponibles, par fenêtre de **24 h maximum**. `start` et `end` sont obligatoires. |
| Sessions du clan | Disponibles, par 50 maximum, jusqu'au 12 novembre 2025. |
| **Liste officielle des membres** | **Elle existe** : `/public/clan/GAL/members`, **non documentée**. 759 membres, dont 475 sans pseudo. |
| Fiche du clan (nom, description, ouverture) | `/clans/GAL` répond sans authentification, mais hors `/public` et hors documentation. |
| Historique du rang | **Impossible à reconstruire** : l'API ne donne que le classement actuel. |
| Appels depuis le navigateur | **Bloqués par le CORS**, ce qui confirme le choix de la GitHub Action. |
| Limites de requêtes | Aucune documentée, et aucune atteinte pendant les tests. Le seuil réel reste inconnu. |
| Détail d'une partie | Disponible pour toutes les parties testées, par `/public/game/:id`. Il donne la carte, mais ni l'équipe des perdants, ni tous les joueurs de l'équipe gagnante. Voir « Détail d'une partie ». |
| Carte officielle des clans | Rejouable depuis le premier pixel par la route documentée `/public/clanmap/history`, en ligne depuis le 6 novembre 2026 au plus tard. Voir la section 8. |

### Points à trancher

1. **Plusieurs liens Discord, un seul serveur.** Le lien retenu est `discord.gg/cjUc42T7Y2`, fourni pendant le projet. La fiche du clan dans le jeu donne `discord.gg/VdCHEUMWzb` et le brief initial `discord.gg/GHDVgtuHxw`. Vérifiés auprès de Discord, les trois sont valides, sans expiration, et mènent au même serveur « [GAL] OpenFront 🇫🇷 ».
2. **Le nom dans le jeu** est « Les Gaulois Rejoignez Discord », pas « Les Gaulois ».
3. **Le clan n'est pas ouvert** (`isOpen: false`) : il faut demander une invitation, et la page Rejoindre doit le dire. Relevé du 5 novembre 2026 ; ouvert à tous, sans validation, depuis le 28 décembre 2026.
4. **La description dans le jeu indique une condition d'entrée** : un vocal obligatoire sur Discord pour jouer en équipe avec le tag.
5. **Le tag est plus ancien que le clan.** Des parties existent dès le 12 novembre 2025, alors que le clan a été créé le 10 avril 2026 et que le premier `joinedAt` date du 3 mai 2026.

## 2. Endpoints testés

### `GET /public/clans/leaderboard` — statut 200

Aucun paramètre n'est pris en compte : `start`, `end`, `limit` et `page` sont ignorés.

```json
{
  "start": "2026-08-07T09:26:45.415Z",
  "end": "2026-11-05T09:26:45.415Z",
  "clans": [
    {"clanTag":"UN","games":148579,"wins":48866,"losses":99713,"playerSessions":361053,"weightedWins":10617.53,"weightedLosses":6203.93,"weightedWLRatio":1.71,"elo":1463},
    {"clanTag":"GAL","games":5898,"wins":2464,"losses":3434,"playerSessions":15420,"weightedWins":2079.31,"weightedLosses":310.85,"weightedWLRatio":6.69,"elo":1470},
    {"clanTag":"ITA","games":29018,"wins":8265,"losses":20753,"playerSessions":41370,"weightedWins":2009.74,"weightedLosses":890.94,"weightedWLRatio":2.26,"elo":1477}
  ]
}
```

Constats :

- **Il n'y a pas de champ `rank`.** Le rang est la position dans le tableau. Le tri par `weightedWins` décroissant a été vérifié sur toute la liste, donc on ne recalcule rien.
- **Le « score » est `weightedWins`**, avec une demi-vie de 30 jours.
- **La fenêtre est de 90 jours glissants.** Les totaux ne sont donc pas des totaux depuis la création du clan.
- **`end` date la donnée.** Pendant le test, `end` valait 09:26 pour un appel à 10:01. Le site doit afficher ce `end` en plus de l'heure de récupération.
- **`Cache-Control: public, max-age=3600` :** interroger plus d'une fois par heure ne sert à rien.
- **Le tableau contient 102 clans**, alors que la documentation annonce un top 100. Le site ne doit pas supposer une longueur fixe.
- **`elo` est une note de guerre de clans classée** (`null` pour 94 clans sur 102). Elle reste séparée des stats de clan, conformément à la règle 6 : le schéma la retire, et un test y veille. Mesuré le 7 novembre 2026 : `/public/games?rankedType=clanwars` ne donne que 14 parties dans tout le jeu, du 13 au 16 octobre 2026, à 2 ou 3 joueurs par camp, et aucune depuis. GAL en a joué 2. Le site ne relève donc pas cette note et n'affiche rien des guerres de clans : à revoir si ces parties reprennent, dans un bloc et un fichier à part. `eloContributed`, par membre, n'est pas `stats.team` : il ne sera pas publié.
- **Si GAL sort de la liste**, il faudra afficher « hors classement », jamais `0`.

### `GET /public/clan/GAL` — statut 400 sans paramètres, 200 avec

`start` et `end` sont obligatoires, et les parties classées et Humains contre Nations sont exclues.

```json
{
  "start": "2026-11-04T00:00:00.000Z",
  "end": "2026-11-04T23:59:59.000Z",
  "clan": {
    "clanTag": "GAL", "games": 78, "playerSessions": 293, "wins": 42, "losses": 36,
    "weightedWins": 70.11, "weightedLosses": 9.5, "weightedWLRatio": 7.38,
    "teamTypeWL": {"2": {"wl": [8,3], "weightedWL": [4.71,0.11]}, "Trios": {"wl": [3,8], "weightedWL": [15.71,1.64]}, "…": {}},
    "teamCountWL": {"2": {"wl": [9,3], "weightedWL": [5.21,0.11]}, "39": {"wl": [1,1], "weightedWL": [6.27,0.16]}, "…": {}},
    "softBalance": "37685", "hardBalance": "1178"
  }
}
```

| Test | Résultat |
|---|---|
| Fenêtre d'exactement 24 h | 200 |
| Fenêtre de 24 h + 1 s | 400, `Time range cannot exceed 1 day` |
| Tag en minuscules (`gal`) | 200, résultat identique |
| Tag inexistant (`ZZZZZ`) | **200 avec des zéros et `weightedWLRatio: 1`** |
| Date future | **200 avec des zéros** |

Conséquences pour la règle « pas de données ≠ zéro » :

- Un `200` avec `games: 0` ne prouve pas que le clan existe. `/public/clan/GAL/exists` répond `{"exists":true}` et permet de le vérifier.
- Un ratio de `1` sur 0 partie n'a pas de sens : il ne doit jamais être affiché.
- On n'interroge jamais de date future, et on affiche « pas de données » pour les jours antérieurs à la première partie.

### `GET /public/clan/GAL/sessions` — statut 200

```json
{
  "results": [
    {"gameId":"dX3XnVEzub","clanTag":"GAL","clanPlayerCount":3,"hasWon":false,"numTeams":16,"playerTeams":"Trios","totalPlayerCount":47,"gameStart":"2026-11-04T23:57:16.183Z","score":-0.26}
  ],
  "total": 78, "page": 1, "limit": 50
}
```

- **`limit` maximum : 50.** À 51, la réponse est un 400.
- **Une page au-delà de la fin** renvoie `results: []` avec le bon `total`.
- **L'ordre est du plus récent au plus ancien.** Une nouvelle partie peut décaler les pages pendant la lecture, donc il faut dédupliquer par `gameId` et vérifier `total`.
- **`gameId` est unique** : 78 lignes et 78 identifiants distincts sur la journée testée.
- **Seule l'heure de début est fournie**, pas la fin ni la carte.
- **Il n'y a que des parties d'équipe publiques.** La heatmap ne couvre donc ni le FFA, ni le classé, ni Humains contre Nations, et le site doit l'indiquer.

### `GET /public/clan/GAL/members` — statut 200, non documenté

Accessible sans authentification. Le chemin `/clans/GAL/members` répond 401.

```json
{
  "results": [
    {
      "role": "officer",
      "joinedAt": "2026-05-03T20:17:40.935Z",
      "publicId": "<masqué>",
      "username": "<masqué>",
      "stats": {
        "total": {"wins":80,"losses":88}, "team": {"wins":69,"losses":43}, "ffa": {"wins":2,"losses":45},
        "hvn": {"wins":0,"losses":0}, "ranked": {"wins":9,"losses":0}, "1v1": {"wins":6,"losses":0},
        "duos": {"wins":1,"losses":3}, "trios": {"wins":5,"losses":9}, "quads": {"wins":10,"losses":8},
        "2": {"wins":6,"losses":3}, "…": {}
      },
      "eloContributed": null, "level": 24, "prestige": 1, "legend": false
    }
  ],
  "total": 759, "page": 1, "limit": 10
}
```

Mesures sur l'ensemble du roster (16 pages de 50 membres) :

| Mesure | Valeur |
|---|---|
| Membres récupérés / distincts | 759 / 759 |
| Rôles | 1 chef, 8 officiers, 750 membres |
| `username: null` | 475 (affichés « Membre anonyme ») |
| Avec un pseudo | 284 |
| 0 victoire et 0 défaite | 281 (191 anonymes, 90 avec pseudo) |
| `level` absent | 233 |
| `eloContributed` renseigné | 4 |
| Premier / dernier `joinedAt` | 3 mai 2026 / 4 novembre 2026 |

**Ce que mesurent ces stats.** J'ai comparé trois membres à leurs sessions individuelles (`/public/player/:id/sessions`) :

| Membre | Stats `/members` | Sessions de ce joueur portant le tag GAL | Toutes ses parties publiques depuis son arrivée |
|---|---|---|---|
| A | équipe 69-43, FFA 2-45, classé 9-0 | équipe 69-43, FFA 2-45, classé 6-0 + 3-0 | FFA 3-56 |
| B | équipe 11-2, H. c. Nations 1-1 | 12-3 en mode équipe | 12-3 |
| C | tout à 0 | **aucune** | équipe 22-121, FFA 3-135 |

- **Les stats comptent les parties jouées avec le tag GAL.** Sur les trois membres testés, elles ne comptent pas les parties jouées sans le tag. C'est un recoupement sur 3 joueurs, pas une garantie officielle.
- **Un `0` est donc un vrai zéro « avec le tag »**, pas une donnée masquée, et il concerne aussi bien des membres anonymes que des membres avec pseudo. Le membre C a joué, mais pas sous le tag : il faut écrire « aucune partie sous le tag », pas « inactif ».
- **`total` inclut le classé** : `total = ffa + team + hvn + ranked` est vrai pour les 759 membres. Le site ne doit **pas** l'utiliser comme stat de clan (règle 6). Le champ adapté est `team`, le seul de même nature que le classement des clans.
- **`stats` reste optionnel dans le schéma du jeu.** S'il manque, il faudra afficher « pas de données », pas 0.
- **Le niveau du compte, seule exception à `stats.team` (13 novembre 2026).** `level` (1 à 100), `prestige` (0 à 10) et `legend` (niveau 100 du dernier prestige) donnent la progression du compte, tout le jeu confondu : parties seul, privées et FFA comprises, pas seulement sous le tag. Après explication de la règle, le pilote a voulu les montrer « en plus des données du clan » : la liste des membres et les fiches les affichent à part des stats du clan, avec un emblème dessiné pour le site (`src/components/NiveauEmblem.tsx`, `src/lib/niveau.ts`), sans rien calculer d'autre que l'ordre du tri. Les trois champs sont absents ensemble quand le joueur cache son niveau (réglage « Montrer mon niveau aux autres joueurs » de son compte) ou n'a pas encore de progression ; `/public/player/:id/progress`, que lit le profil du jeu, répond alors 404 « player not found » (vérifié le 13 novembre 2026 sur deux membres très actifs) : le site écrit « non visible », sans pouvoir dire lequel des deux cas s'applique. Mesuré le 13 novembre 2026, 546 membres sur 782 le montrent, dont 249 des 310 avec pseudo. Un niveau sans son prestige n'est pas gardé, une valeur abîmée compte comme absente et ne fait pas échouer la liste. Une liste relevée avant ce champ se relit au passage suivant, une seule fois. Le rating FFA, l'Elo et la place au classé restent exclus.

### `GET /clans/GAL` — statut 200, hors `/public` et non documenté

```json
{
  "name": "Les Gaulois Rejoignez Discord",
  "tag": "GAL",
  "description": "Les gaulois 🇫🇷⚔️  | Clan francophone actif, vocal obligatoire pour jouer avec notre TAG en équipe, sur Discord ! Rejoignez nous : https://discord.gg/VdCHEUMWzb",
  "isOpen": false,
  "createdAt": "2026-04-10T23:34:46.720Z",
  "memberCount": 759,
  "discordUrl": "https://discord.gg/VdCHEUMWzb",
  "softBalance": "37685", "hardBalance": "1178",
  "troops": 6411424,
  "boostEndsAt": null
}
```

C'est une route de l'application du jeu, pas de l'API publique : elle peut changer sans préavis.

### `GET /public/player/:id` et `/sessions` — statut 200

- `/public/player/:id` renvoie les stats complètes, tous modes confondus, y compris pour un membre sans pseudo (`username: null`).
- `/public/player/:id/sessions` renvoie 100 lignes par page avec un curseur, et indique le `clanTag` utilisé dans chaque partie.
- **`/public/player/:id` ne sert qu'à une vérification.** Le roster suffit pour la liste. Les fiches des membres passent par `/public/player/:id/games` : voir « Fiches des membres ». Depuis le 11 novembre 2026, le message de chaque victoire lit cette fiche pour un porteur du tag que la liste relue ne reconnaît pas (membre sans pseudo, ou arrivé depuis), afin de vérifier qu'il est membre avant de le nommer : seuls les tags de ses clans (`clans[].tag`) sont lus, rien n'est écrit. Un appel par joueur et par passage, environ un par victoire.
- **`ffaRating`, dans la même réponse, n'est pas lu.** Depuis novembre 2026, `/public/player/:id` donne aussi le rating FFA calculé par OFstats (`rating`, `uncertainty`, `tier` comme « Gold III », `games`, `wins`, `peak`), et le jeu le dessine avec les emblèmes d'OFstats de `resources/images/ffa-tiers/` (CC BY-SA 4.0, voir `CREDITS.md` d'OpenFront). Il vient des parties FFA, où le tag est caché : hors de `stats.team`, il n'est ni lu ni affiché (demande du pilote du 13 novembre 2026, refusée pour cette raison ; le bouton « Son profil sur OpenFront » de chaque fiche y mène).
- **`/sessions` sert aux podiums des joueurs depuis le 10 novembre 2026,** pour les membres avec pseudo seulement : voir « Podiums des joueurs ».

### `GET /public/leaderboard/ranked` — statut 200, documenté

Testé le 7 novembre 2026. Paramètre `page`, 1 ou 2. Chaque page donne 50 joueurs par mode, donc les places 1 à 100 de `1v1`, `2v2` et `ffa`. `Cache-Control: public, max-age=900`.

```json
{
  "1v1": [{"rank":1,"elo":"…","peakElo":"…","wins":"…","losses":"…","total":"…","public_id":"<masqué>","accountUsername":null,"username":"<masqué>","level":"…","prestige":"…","legend":false}],
  "2v2": ["…"],
  "ffa": ["…"]
}
```

- **Ce classement est individuel.** Il ne dit pas sous quel tag les parties ont été jouées, et ne se mélange pas aux stats de clan.
- **La collecte n'écrit que des décomptes par mode** : places lues, membres avec pseudo sur ces places, et combien dans les 10 premières. Les membres sont reconnus par `public_id` dans la liste stockée, qui n'a pas l'identifiant des anonymes : ces nombres sont donc des minimums.
- **Pourquoi aucun nom ni Elo.** Le site limite les stats publiées d'un membre à `stats.team`. Une place, un Elo ou un bilan au classé n'en font pas partie, et peuvent venir de parties jouées hors du tag.
- **Un mode vide est traité comme une panne**, comme une liste de membres incomplète : le dernier relevé valide reste.
- **Les deux pages sont lues l'une après l'autre.** Un joueur qui change de place entre-temps peut figurer sur les deux : il n'est compté qu'une fois, à sa meilleure place.

### Détail d'une partie : `GET /public/game/:id?turns=false` — statut 200, documenté

Lu par la collecte depuis le 7 novembre 2026, pour le face-à-face du comparateur de la page Nos rivaux et pour Dernières parties. Il servait aussi aux résultats par carte de jeu de la page Records et au bloc des face-à-face, retirés le 10 novembre 2026 à la demande du pilote. Mesuré ce jour-là sur 300 parties réparties du 10 avril au 6 novembre 2026 : aucune erreur. Sur 53 d'entre elles, environ 25 Ko et 270 ms par réponse.

- **Ce que la réponse donne :** la carte (`info.config.gameMap`), la durée en secondes (`info.duration`), le vainqueur (`info.winner`), et pour chaque joueur son tag, son pseudo, ses identifiants et ses stats détaillées.
- **Ce que la collecte lit :** le schéma ne laisse passer d'un joueur que son `clanTag`, son `clientID`, son `team` et le fait d'avoir des stats. Le fichier écrit ne contient aucun joueur : il n'y a donc rien à retirer quand un compte est supprimé (`/public/players/recently-deleted`).
- **Ce que lit le message de chaque victoire** (depuis le 11 novembre 2026, `src/lib/victoires.ts`, schéma `ApiVictoryGame`) : l'envoi relit le détail de chaque victoire à annoncer, une fois, pour la carte, la durée et les Gaulois de la partie. D'un joueur, il ne lit que son `clanTag`, son nom dans la partie (`username`), son `publicID`, son identifiant de partie (`clientID`), son équipe (`team`, quand l'API la donne) et le fait d'avoir des stats. À la demande du pilote, le message cite chaque membre du clan qui a des stats sous le nom qu'il portait dans la partie, anonymes compris, comme le robot OpenFront BotAPP qu'il remplace. Le `publicID` sert à reconnaître un membre avec pseudo dans `data/members.json`, pour le relier à sa fiche, déjà publique, dans le texte de secours (depuis le 12 novembre 2026, le message est une image sans texte, donc sans lien vers les fiches), ou, à défaut, à vérifier sur sa fiche publique d'OpenFront qu'il est membre (voir `/public/player/:id` plus haut). Ni nom ni identifiant ne sont écrits dans `data/`. Mesuré le 11 novembre 2026 sur les 20 dernières victoires : les 92 Gaulois des listes de vainqueurs étaient tous membres du clan (relus dans la liste complète, anonymes compris), dont 17 sans pseudo public ; aucun nom vide ni précédé d'un tag, 20 signes au plus ; le nom en partie diffère parfois du pseudo de la liste. La liste des vainqueurs (`info.winner`) ne sert pas à nommer les Gaulois : dans une partie à 5 Gaulois, seuls 2 y étaient, les 3 autres éliminés ou partis avant la fin, et le pilote veut voir tout le monde. Depuis le 13 novembre 2026, elle sert, avec les identifiants de partie et les équipes, au calcul des équipes du journal des parties (`digestGame`) : le message écrit en rouge les clans de la liste officielle qui avaient au moins un joueur avec des stats dans une autre équipe, à la demande du pilote (« des cases rouges avec le nom des clans rencontrés »). Un joueur seul compte, lu comme « chaque clan croisé » (le journal et les face-à-face en demandent deux) : un tag du classement ne peut pas être une injure, mais il n'est pas forcément enregistré comme clan, et un joueur seul peut le porter sans en être ; le message ne le vérifie pas. Aucun clan n'est écrit si les équipes ne concordent pas avec les vainqueurs, si `winner` ou `clientID` arrivent dans un format inattendu (la victoire part quand même), ou si les face-à-face sont suspendus (plus de 5 % de parties écartées parmi les 200 dernières). Essayé le 13 novembre 2026 sur les 10 victoires de 15 h 30 à 18 h 36, heure de Paris : 7 avec au moins un clan en face (6 en demandant deux joueurs), jusqu'à 4 clans ; sur la partie de Quatre Îles de 19 h 08, [UN] et [AST], un joueur chacun. Ni identifiant ni équipe ne sont écrits.
- **Qui peut porter le tag [GAL] dans une partie.** Lu dans le code du jeu (branche `main`, commit `3a85cef`, `src/server/Worker.ts` et `decideClanTag` de `src/server/Privilege.ts`) : à l'entrée dans une partie, le serveur garde le tag d'un joueur s'il est membre du clan, laisse passer un tag que personne n'a enregistré, et retire le tag d'un clan enregistré à qui n'en est pas membre. Exception : quand le serveur n'a pas chargé la liste des tags enregistrés (service indisponible), il laisse passer tous les tags. D'où la vérification, sur sa fiche publique, de tout porteur du tag que la liste du clan ne reconnaît pas. Le nom d'un joueur est aussi filtré par le jeu à l'entrée (`censorPlayer`, et l'appel `join_verify`).
- **Les sessions des dernières heures** : pour partir quelques minutes après la partie, l'envoi des victoires lit aussi `/public/clan/GAL/sessions` sur les six dernières heures, à chaque passage (toutes les 5 minutes), soit une ou deux pages : environ 300 appels par jour, plus un détail par victoire.
- **La liste des vainqueurs n'est pas toute l'équipe.** `info.winner` vaut `["team", "Red", …clientID]`, et le jeu n'y met que les joueurs éligibles (`isEligibleForTeamWin`, dans `packages/engine/src/game/GameImpl.ts`) : ni ceux qui n'ont jamais apparu, ni ceux partis tôt. Dans une partie à 2 équipes et 30 joueurs, 12 vainqueurs sont listés pour une équipe de 15. **Un clan absent de cette liste n'a donc pas forcément perdu.**
- **L'équipe des perdants n'est pas encore écrite.** Le jeu ajoute un champ `team` à la fiche de chaque joueur depuis son commit `a3d8787` du 3 novembre 2026, mais aucune des 117 fiches relues le 7 novembre ne l'avait. La collecte le lit et le préfère au calcul dès qu'il apparaît, et écarte une partie où il couperait un clan en deux ; ce format n'a donc pas pu être essayé sur une vraie réponse. Quand il apparaîtra, il faudra comparer ce champ au calcul : ce sera sa première vraie preuve sur les perdants. D'ici là, l'équipe se déduit de la règle du jeu (`assignTeams`, dans `packages/engine-lib/src/game/TeamAssignment.ts`, commit `31a2119`) : tout un clan dans une seule équipe, le plus gros clan d'abord, dans l'équipe la moins remplie, le premier arrivé à taille égale. Cette partie du code était déjà la même dans le commit `592dadf`, celui d'une partie du 10 avril 2026, premier jour de l'archive. **Une version précédente de cet audit parlait d'une partie avec GAL des deux côtés : c'était une erreur de lecture, un coéquipier absent de la liste des vainqueurs.**
- **Vérification sur les 300 parties.** Parmi les 567 clans ayant au moins un vainqueur listé, le calcul retrouve l'équipe gagnante pour 566, soit 99,8 %. 294 parties concordent entièrement, avec les vainqueurs et avec `hasWon` : 147 sur 148 quand GAL a au moins 2 joueurs. Sans ce calcul, 11 clans d'au moins 2 joueurs auraient été comptés comme perdants alors que, d'après lui, ils étaient dans l'équipe gagnante. Une relecture séparée a simulé 400 000 salons contre une copie de cette étape du jeu, sans aucune divergence.
- **Le nombre d'équipes.** En Duos, Trios et Quads, `numTeams` et `totalPlayerCount` de la session ne comptent que les joueurs avec stats, alors que le jeu forme ses équipes sur tous les joueurs de la fiche. Le calcul reprend donc le compte du jeu. Le repère de hasard des résultats par format, retirés de la page Records le 10 novembre 2026, gardait `numTeams` : il était un peu trop haut sur ces formats. Sur 3 000 parties lues avant cette correction, 2 943 concordaient, et 1 873 sur 1 893 quand GAL avait au moins 2 joueurs.
- **Ce contrôle ne prouve pas tout.** Il porte sur les équipes qui ont gagné, seules écrites dans la réponse. L'équipe d'un clan battu reste un calcul, et il suppose qu'OpenFront garde sa règle. Si une partie ne concorde pas, elle est écartée ; le bloc des face-à-face, retiré le 10 novembre 2026, en donnait le nombre. Au-delà de 5 % de parties écartées parmi les 200 dernières, et à partir de 50 parties lues, le site suspend les face-à-face.
- **Une équipe n'est pas un clan.** Le bloc écrit « L'équipe de [X] gagne » : le clan peut n'en être qu'une partie, et ses joueurs peuvent avoir quitté la partie avant la fin.
- **Un joueur sans `stats`** n'a rien d'enregistré à son nom : parti tôt ou jamais apparu. Il compte pour former les équipes, puisque le calcul ne concorde qu'ainsi (79 % de concordance sans eux), mais pas comme joueur du clan. Pour GAL, ce décompte égale `clanPlayerCount` dans 292 parties sur 300, et dans les 2 943 parties concordantes de l'autre mesure.
- **Pourquoi 400 parties par passage.** L'archive compte plus de 13 000 parties. Une partie prend 0,5 à 0,6 s, appel et délai compris : ces 400 parties ajoutent donc moins de 4 minutes à chaque passage. L'archive se lit en un ou deux jours, des plus récentes aux plus anciennes, puis il ne reste que les nouvelles parties, 2 ou 3 par heure en moyenne.
- **Si une partie ne répond pas.** Elle reste simplement à lire, même en 404 : la collecte n'écrit rien de définitif, donc une panne ne peut rien fausser. Les autres parties continuent d'être lues, et le journal de l'Action note l'échec. La lecture s'arrête pour ce passage après 25 échecs. La page signale une panne dans ce cas, ou à partir de 5 échecs sans aucune partie lue. Sans aucune partie lue, la date de mise à jour ne bouge pas non plus. Sur les 3 360 parties lues le 7 novembre 2026, aucune n'a répondu 404. Si certaines répondaient toujours 404, elles seraient retentées à chaque passage, pour un appel chacune. Au-delà de 20, le calcul des face-à-face ne donnerait plus de totaux depuis le début, aujourd'hui affichés nulle part (les résultats par carte de jeu, retirés le 10 novembre 2026, annonçaient alors une lecture en cours) ; à partir de 5, le site annoncerait une panne aux heures sans nouvelle partie ; à partir de 25, les plus anciennes ne seraient plus lues. Il faudrait alors décider quoi en faire : ce cas ne s'est pas présenté.
- **Pourquoi aucun classement des cartes.** Mesuré le 7 novembre 2026 sur les premières parties lues. Comparer une carte au hasard ne dit rien : avec les cartes tirées au sort, sans aucun effet possible, les écarts vont de +46 à −6 points, contre +42 à +4 pour les vraies. Le format dépend de la carte : 77 % de parties à 2 équipes sur Baïkal (Guerres Nucléaires), 0 % sur Cinq Feuilles, et le jeu force un format sur certaines cartes dans 75 % des cas (`SPECIAL_TEAM_FORCE_CHANCE`, `src/server/MapPlaylist.ts`). La taille du salon aussi : 21 joueurs par partie en moyenne sur Quatre Îles et Japon, 86 sur La boite. Et elle compte : en Trios avec 3 Gaulois, le clan gagne 64 % de ses parties jusqu'à 20 joueurs, 33 % au-delà de 80. Le taux habituel tient donc compte du format, du nombre de Gaulois et de la taille du salon. La somme des carrés des écarts réduits passe alors de 73,6 pour 41 cartes, sans ces précautions, à 44,0 pour 43 cartes, soit ce que le seul hasard produit (43 ± 9). Aucune carte n'atteint 3 dans un sens ou dans l'autre : les plus éloignées sont Quatre Îles à −2,5 (34,6 % sur 211 parties, contre 41,9 % d'habitude) et Carte du monde géante à +2,5 (49,3 % sur 69 parties, contre 37,1 %). Le taux habituel compte aussi les parties de la carte elle-même : c'est prudent, l'écart affiché est un peu réduit. Remesuré le 9 novembre 2026 avec `mapResults`, sur les 90 jours du 12 août au 9 novembre : 40 cartes, 3 259 parties, somme des carrés 36,8 (hasard seul : 40 ± 9), aucune carte à 3 ; les plus éloignées sont Carte du monde géante à +2,5 et Golfe de Guinée à −2,3. Le pilote demandait ce jour-là une carte conseillée au clan : il n'y en a pas.
- **Ce qui compte à la place : le format selon le nombre de Gaulois.** Mesure ponctuelle du 9 novembre 2026, pas sur le site : points de classement par partie (`max(score, 0)` des sessions, ce qui s'ajoute à `weightedWins` au moment de la partie), sur les mêmes 90 jours, 6 017 parties, sans celles seul contre des robots. À 2 Gaulois, Duos rapporte 1,37 point par partie (33 % de victoires, hasard 7 %), loin devant 7 équipes (0,62 ; z = 5,3). À 3, Trios 1,53 (41 %, hasard 8 %), devant 7 équipes (1,17 ; z = 2,3) et Quads (1,15). À 4 et plus, Quads 2,20 (64 %, hasard 10 %), devant 7 équipes (1,59 ; z = 4,6). Seul, de 0,03 à 0,17 quel que soit le format : 3 Gaulois ensemble en Trios rapportent 1,53 par partie, contre 0,21 pour les mêmes joués chacun de son côté (3 × 0,071). Un gros salon se gagne moins souvent mais rapporte autant : en Trios à 3, 67 % de victoires jusqu'à 20 joueurs et 29 % au-delà de 80, pour 1,4 à 1,6 point par partie dans les deux cas. Avant toute publication, ce classement des formats doit passer un test contre le hasard, comme les cartes.
- **Pourquoi le seuil de 4.** La page Records recalculait une quarantaine de cartes chaque jour, jusqu'au retrait de ce bloc le 10 novembre 2026. Simulation sur l'archive de 13 285 parties, avec une carte tirée au sort selon le format, donc sans aucun effet possible, sur 90 jours glissants et 150 historiques de 123 jours : une fausse carte apparaît 2,7 % des jours au seuil de 3,3, et dans 33 % des historiques ; 0,03 % des jours au seuil de 4, et dans 1 % des historiques. Un calcul exact, sur plusieurs compositions de parties, donne au plus 0,31 ‰ pour une carte donnée à ce seuil. Le seuil de 50 parties ne fait qu'écarter les cartes trop rares : sur 50 parties, le hasard fait encore varier un taux d'environ 14 points.

- **Le journal des parties : ce qu'il ne reprend pas.** Mesuré le 7 novembre 2026 sur 2 537 parties de 30 jours, dont 2 000 avec leur détail. Elles citent 1 122 tags d'au moins 2 joueurs, dont 76 seulement dans la liste officielle. Les autres se choisissent librement : on y trouve des injures et des codes haineux, et à 2 joueurs ce peut être un prénom. La page ne cite donc que la liste officielle. Ces tags restent dans `data/games/`, résumé de chaque partie, pour le jour où un clan entre dans la liste : ils sont donc publics dans Git, sans être affichés nulle part.
- **Le journal des parties : pourquoi aucun taux sous un filtre.** « Contre [UN] » donnerait 34,4 % sur 793 parties, mais 19,4 % sur les 366 parties à un seul Gaulois et 47,3 % sur les 427 à 2 Gaulois ou plus : ce taux dit surtout combien de Gaulois jouaient. Sur une carte, il retombe dans le piège décrit plus haut, et sur un format, il faudrait un repère de hasard, comme celui des résultats par format de la page Records, retirés le 10 novembre 2026. Sous un filtre, la page ne donne donc que les décomptes.
- **Le lien vers le jeu.** `https://openfront.io/game/:id` n'est pas documenté : c'est l'adresse que le jeu utilise pour partager une partie (`ClientEnv.gamePath`). Essayé à la main le 7 novembre 2026 sur 6 parties. Celles du commit de jeu actuel, `09aa423`, se rejouent, après une redirection vers `/w12/game/:id?live`. Celles d'un autre commit partent vers `replay.openfront.io/:id`, le site qui garde les anciennes versions : il s'arrête sur l'écran « Rejoindre un salon privé », car son appel à `https://api.openfront.io/game/:id` est bloqué par le CORS, qui n'autorise que `https://openfront.io`. `#replay-viewer=:id` mène au même endroit. Le problème vient du jeu : voir le message de la section 10. Le replay montre les pseudos de la partie, y compris ceux de Gaulois sans pseudo public sur ce site. Ce n'est pas une fuite du site : les identifiants de partie sont publics, et ce sont les données d'OpenFront.

### La carte de fin des victoires : `GET /public/game/:id?turns=true` et le moteur du jeu

Lue depuis le 15 novembre 2026, à la demande du pilote (« l'image de la map en fin game », sur le modèle d'OFStats Replay), pour dessiner sur l'image de chaque victoire qui tenait quoi à la fin de la partie. Une seule lecture par victoire annoncée, environ quarante par jour.

- **Ce que la réponse donne en plus :** toutes les étapes de la partie (`turns`), avec les ordres de chaque joueur, et, toutes les 10 étapes (une seconde de jeu), l'empreinte de l'état de la partie sur laquelle les joueurs se sont mis d'accord pendant la partie (`hash`), et la version du jeu qui l'a jouée (`gitCommit`). Mesuré le 15 novembre 2026 : 455 Ko, 14 341 étapes et 1 434 empreintes pour une partie de 24 minutes à 24 joueurs sur Quatre Îles ; 0,73 Mo pour 38 minutes.
- **Comment le site s'en sert :** un job sans secret du workflow des victoires (`rejouer`, `scripts/rejouer-victoires.ts`) lit la fiche, prend sur GitHub le code du moteur du jeu au commit de la partie (seulement `packages/` et les fichiers JSON de `resources/`, ni le client, ni `proprietary/`), installe ses bibliothèques d'après le verrou du jeu (`npm ci`, qui vérifie l'empreinte de chacune, dépendances indirectes comprises), sans leurs scripts d'installation, et lit les fichiers de la carte au même commit (`raw.githubusercontent.com`). Rien de ce code ne tourne sur la machine du job : la partie est rejouée dans un conteneur Docker (Node 22, image fixée par son empreinte), sans réseau, sans droits, en lecture seule, qui ne voit que le moteur, la fiche et la carte. Sans cela, du code piégé dans le dépôt du jeu ou dans une bibliothèque aurait pu lire le jeton du runner qui écrit le cache du workflow, et empoisonner un cache que relisent des jobs qui ont des secrets. Le rejeu se fait comme le lecteur de replays du jeu (son `docs/Replays.md` : le jeu n'est déterministe qu'avec la même version), et vérifie chaque empreinte. Il s'arrête à la dernière, d'ordinaire moins d'une seconde avant la fin de la fiche (jamais plus de 5), et ne garde que l'état de la carte à ce moment (les tours qui restent, sans empreinte, ne sont joués que pour le compte des bombes de l'Artilleur, gardé seulement s'il concorde avec la fiche) : le propriétaire et le terrain de chaque case, les retombées nucléaires, et, de chaque joueur, son numéro dans la partie, son identifiant de partie, son équipe et son type (humain, nation, robot). Ni pseudo, ni identifiant public. L'état passe au job d'envoi comme artefact du workflow, gardé un jour : le dépôt étant public, ses artefacts le sont aussi, mais tout y vient déjà de la fiche publique de la partie. Le terrain y est celui des cartes du jeu, sous CC BY-SA : l'artefact porte sa notice (`LISEZ-MOI.txt`, `noticeDesCartes`). Le journal de l'Action ne reçoit du moteur que des raisons écrites par le site, jamais le message d'une erreur du moteur, qui pourrait reprendre une donnée de la fiche. Le job d'envoi le relit comme une donnée venue de l'extérieur (`lireEtatFinal`, `src/lib/carte-finale.ts`) et dessine la carte ; les territoires des Gaulois de la victoire sont reconnus par leur identifiant de partie, jamais écrit sur l'image.
- **Mesuré le 15 novembre 2026** sur quatre victoires de la version `8b5d071` (Quatre Îles deux fois, Monde, Détroit de Gibraltar en compact) : toutes les empreintes retrouvées, sans exception (1 434, 2 288, 297 et 212), en 2 à 35 secondes sur un ordinateur de bureau ; construire le moteur d'une nouvelle version prend une dizaine de secondes. Les 17 victoires du 14 novembre, de 13 h à minuit, étaient toutes de la même version : le moteur n'est construit qu'une fois par version, et gardé dans le cache du workflow.
- **Ce que les empreintes prouvent, et ce qu'elles ne prouvent pas.** Une empreinte additionne, pour chaque joueur, ses troupes, son nombre de cases et la position de ses unités, et le réseau ferré (`hash()` de `GameImpl.ts` et `PlayerImpl.ts`) : un rejeu qui diverge les manque presque à coup sûr, mais une case échangée sans rien changer d'autre ne se verrait pas. C'est le contrôle du lecteur de replays du jeu lui-même. Elles viennent de la même fiche : elles disent que le rejeu retrouve ce que les joueurs ont calculé, pas que la fiche est authentique ; elle vient de l'API d'OpenFront, comme le reste du site.
- **Ce qui empêche la carte :** une empreinte qui ne concorde pas (partie jouée sur une autre version), une fiche sans empreinte à moins de 5 secondes de sa fin, un moteur qui ne se construit plus (le jeu a changé son code), des fichiers de carte introuvables, un rejeu de plus de 4 minutes. La victoire part alors avec la vignette de la carte, comme avant, et le journal du workflow le dit. Une victoire que le rejeu n'a pas encore vue (apparue entre la lecture du rejeu et celle de l'envoi) attend le passage suivant, au plus 10 minutes après la fin de la partie, le délai que demande le pilote. Si le rejeu s'arrête en route, rien n'attend.
- **Conditions d'OpenFront :** la route est publique et documentée, sans compte de joueur ; le moteur est le code libre du jeu (AGPL-3.0), exécuté hors du jeu, sans rien envoyer à ses serveurs. Voir `NOTICE.md`.

### Fiches des membres : `GET /public/player/:id/games` et `/public/players/recently-deleted` — statut 200, documentés

Lus par la collecte depuis le 7 novembre 2026, pour les pages `/membres/:id`.

- **Ce que la route donne :** avec `filter=team&type=public`, 10 parties par page, de la plus récente à la plus ancienne, avec leur carte, leur format, leur résultat et le tag porté ce jour-là. Le schéma ne garde ni le pseudo ni l'identifiant de la partie. Sont gardées les parties publiques, en équipe, hors classé, avec le tag, gagnées ou perdues : une partie sans vainqueur n'entre pas dans `stats.team`.
- **Comment cela se lit avec la règle « stats des membres : `stats.team` uniquement ».** Ces lignes sont le détail de `stats.team`, pas une autre mesure. Mesuré le 7 novembre 2026 sur les 181 membres avec pseudo et au moins une partie sous le tag. 71 ont 10 parties ou moins : pour 43 d'entre eux, toutes ont été retrouvées, et leurs victoires et défaites égalent exactement `stats.team`, 43 sur 43, sans aucune ligne en trop. Pour les 28 autres, ces parties sont au-delà des 30 parties en équipe parcourues : rien ne les contredit, rien ne les confirme. Une première mesure, sur 10 joueurs relus jusqu'au bout de leur historique, donnait déjà ce résultat. Le site n'en tire aucune statistique, et il ne garde ni n'affiche rien de ce que le joueur fait hors du tag, pas même le nombre de parties parcourues. C'est une lecture de la règle, signalée au pilote du projet : si elle ne convient pas, seule la liste des parties est à retirer.
- **Ce qui protège les joueurs, et ses limites.** Pas de fiche pour un anonyme : son identifiant n'est écrit nulle part. Un membre parti, ou qui retire son pseudo, perd sa fiche et ses parties à la relecture quotidienne de la liste, même si une route est en panne. Les fiches sont en `noindex`, ce qui n'écarte que les moteurs de recherche : tout le monde peut les ouvrir, et `data/members.json` reste public. La fiche n'affiche que le jour, mais ce n'est pas un secret : jour, carte et format, croisés avec `data/sessions/` et `data/games/`, retrouvent le plus souvent une seule partie et son heure de début, et l'API donne cette heure à quiconque connaît le `publicId`. Depuis le 7 novembre 2026, la page Dernières parties rend ce croisement facile : 84,5 % de ses 2 000 lignes avec détail sont les seules à porter leur jour, leur carte, leur format et leur résultat. Rien de nouveau n'est publié, mais une ligne de fiche et trois filtres donnent souvent l'heure de la partie et son lien : la fiche le dit, et c'est une limite à connaître.
- **Hors de Git.** Les parties de chaque joueur sont dans `.cache/member-games/players.json`, conservé d'un passage à l'autre par le cache de l'Action, comme l'historique de la carte, et lu par le job `build`. L'historique public de Git les garderait pour toujours, alors qu'OpenFront demande de retirer les comptes supprimés de ce qui est collecté. Si le cache est perdu, les fiches écrivent « Pas de données » et se remplissent à nouveau en quelques passages.
- **Comptes supprimés.** `/public/players/recently-deleted` est lue à chaque passage : 126 comptes sur 7 jours le 7 novembre 2026, aucun chez nous. Un compte listé sort de `data/members.json` et du cache au passage suivant, donc en une heure environ, plus la publication. Un anonyme supprimé n'a pas d'identifiant dans ces fichiers : sa ligne sans nom part à la relecture de la liste. **Limites.** Tant que la route ne répond pas, aucune fiche n'est lue, la page le signale, et un compte supprimé reste publié ; si la liste des membres le contient encore, sa relecture quotidienne le republie. Si la panne dépasse la fenêtre de 7 jours et que la liste des membres garde ce compte, plus rien ne le retire : OpenFront propose alors de vérifier chaque joueur par `/public/player/:id`, ce que le site ne fait pas. **Les anciennes versions de `data/members.json` restent dans l'historique public de Git :** les en retirer demanderait de réécrire cet historique. `relire-membres` garde aussi l'empreinte et le pseudo, dans une table non publique, jusqu'à sa relecture suivante.
- **Combien d'appels.** 291 membres ont un pseudo, 181 ont au moins une partie sous le tag. Un joueur n'est relu que si son nombre de parties selon `stats.team` a bougé, donc au plus une fois par jour. La lecture s'arrête dès qu'elle a 10 parties sous le tag, ou toutes celles que `stats.team` annonce. Il faut 1 à 3 appels par joueur, et environ 150 par passage, espacés comme les autres : le premier remplissage prend quelques passages.
- **La limite de 3 pages.** La lecture s'arrête aussi après 3 pages. Sans partie trouvée, la fiche écrit « Pas de données » : un joueur pas encore lu, un joueur qui ne répond pas et cette limite s'affichent de la même façon, car en donner la raison dirait ce que le joueur fait hors du tag. Une fiche à quelques lignes à côté d'un total plus élevé en dit un peu : ces lignes restent, car elles sont vraies et sous le tag.
- **Si un joueur ne répond pas.** Il reste à relire, comme une partie : voir « Si une partie ne répond pas ». Le message d'erreur, public dans `meta.json` et le journal de l'Action, n'écrit pas son identifiant. Une réponse qui contredit `stats.team`, par exemple vide pour un joueur qui a des parties, compte comme un échec : la liste déjà gardée reste.

### Joueurs de la semaine : deux relevés de `stats.team`

Depuis le 7 novembre 2026, le premier passage du lundi relit la liste des membres et note les victoires de chaque membre avec pseudo, dans `data/member-weeks.json`. La différence avec le lundi d'avant donne les joueurs de la semaine (`src/lib/week-players.ts`). C'est bien `stats.team` et rien d'autre : aucun appel de plus par joueur, et les parties des fiches n'y servent pas. Mesuré sur deux relevés réels, du 5 au 7 novembre 2026 : 284 membres avec pseudo comparés, 7 sans relevé de départ, 29 ayant joué, aucune baisse de `stats.team`. **Cette mesure compte d'abord le temps de jeu.** Sur cette même fenêtre de deux jours, la corrélation entre victoires et parties vaut 0,989, et le même trio sort dans 100 % de 20 000 tirages où chacun aurait le même taux de victoire. Le site n'en tire donc aucun classement de niveau, et le dit dans le message comme sur la page. Le fichier reste dans `data/` : un échec de restauration du cache l'effacerait pour de bon, et ces victoires sont déjà dans l'historique de `data/members.json`. Les anciennes versions de `data/members.json` ne servent de départ que si le relevé du lundi d'avant manque : le plus ancien relevé de la semaine, lu dans l'historique Git par l'API de GitHub (`GET /repos/:repo/commits?path=data/members.json` puis `GET /repos/:repo/contents/data/members.json?ref=:sha`, avec le jeton de l'Action, qui peut écrire, mais dont la collecte ne se sert que pour lire). Une panne de GitHub laisse un avertissement dans l'Action, et le passage suivant du même lundi réessaie. Leur heure de relevé glisse : la période est alors écrite avec ses dates. Essayé le 8 novembre 2026, sans jeton : 4 versions de la liste pour la semaine du 2 au 8 novembre, dont la plus ancienne date du 5 novembre à 10 h 39 UTC, la première de toutes. Ces versions sont publiques et ont été écrites par la collecte : rien de nouveau n'est publié.

Depuis le 9 novembre 2026, le même relevé garde aussi les parties jouées, victoires et défaites de `stats.team`, pour nommer ceux qui ont le plus joué, et la différence des victoires donne les paliers franchis dans la semaine. C'est toujours `stats.team`, sans aucun appel de plus. Le relevé du lundi 9 novembre n'avait pas encore les parties : pour la semaine du 9 au 15, elles viennent du même relevé, relu dans l'historique Git, et seulement pour les membres encore dans le repère. Si GitHub ne répond pas à ce passage-là, cette semaine n'aura pas « les plus actifs » : son podium part quand même, et rien ne la refait.

### Podiums des joueurs : la liste officielle des parties de chaque membre

Le 10 novembre 2026, le pilote a demandé sur la page Records trois podiums des joueurs de [GAL], 5 joueurs chacun : les plus longues séries de victoires, le plus de victoires en une journée et le plus d'éliminations dans une partie.

- **Les éliminations ne sont reprises que dans le bilan d'une partie.** Le détail d'une partie les donne pour chaque joueur (`stats.kills`, la liste des joueurs qu'il a éliminés, et `stats.conquests`), mais la règle du site limite les stats publiées d'un membre à `stats.team`, ses victoires et défaites sous le tag. Rien de ces champs n'est lu par la collecte ni par les fiches. Depuis le 17 novembre 2026, par une exception voulue par le pilote, le robot des films lit `stats` des joueurs au tag du clan pour le bilan des Gaulois de « Revoir une partie » (`src/lib/rejeu/bilan.ts`) : `gold` (cases 0, 2, 4 et 5 : l'or du travail, du commerce et des trains), `attacks` (case 0 : les troupes envoyées), `units` (cases 1 et 2 de chaque type : unités ennemies détruites ou prises) et `conquests` (joueurs éliminés, humains, nations et robots). `kills`, qui nomme les victimes par leur identifiant, n'est pas lu.
- **Premier essai, écarté : le détail des parties.** Dans `/public/game/:id`, un Gaulois de la liste des vainqueurs a gagné, les autres ont perdu, même quand leur équipe gagne : vérifié sur 40 membres et leurs 183 parties sous le tag, relues une à une dans `/public/player/:id/games`. Mais 9 de ces parties (4,9 %) n'ont aucune session du clan : à chaque fois, le joueur n'avait pas de stats, comme tous les Gaulois de la partie, il n'est jamais apparu sur la carte. Le bilan officiel les compte comme des défaites, et le détail des parties, lu par session, ne les voit pas. Une série tirée de ce détail pouvait donc passer par-dessus une défaite : 20 victoires d'affilée pour un membre, quand sa liste officielle en compte 11, puis une de ces défaites, puis 9. Lire toute l'archive pour cela demandait aussi 13 500 appels.
- **La source retenue : `/public/player/:id/sessions`.** 100 lignes par page, avec un curseur, de la plus récente à la plus ancienne, tous modes confondus : `gameId`, `gameStart`, `gameEnd`, `gameType`, `gameMode`, `gameRankedType`, `clientId`, `username`, `clanTag` et `hasWon`. Comparée à `/public/player/:id/games` sur 3 membres, du 7 au 10 novembre 2026 : les 181 parties publiques en équipe, hors classé, avec le tag, sont les mêmes des deux côtés, avec le même résultat, la défaite invisible comprise. Le pseudo de la ligne peut être un autre nom du joueur, dans un autre mode : il n'est jamais lu, pas plus que `clientId`. Seules sont gardées, hors de Git, les parties qui comptent dans `stats.team` : identifiant, heure de début et résultat.
- **Humains contre Nations.** Cette route le range avec les parties en équipe, sans dire le format (voir plus haut : 12-3 en équipe pour 11-2 dans `stats.team` et 1-1 en H. c. Nations). Le site ne compte donc une victoire que si le clan a une session pour cette partie : c'est toujours le cas quand un Gaulois y gagne, puisqu'il a alors des stats. Une défaite coupe la série dans tous les cas. Un chiffre peut ainsi être un peu plus bas que le bilan officiel, jamais plus haut. Aucune partie Humains contre Nations sous le tag dans l'échantillon du 7 au 10 novembre.
- **Une partie arrive à sa fin.** Un joueur éliminé en rejoint souvent une autre avant la fin de la première, qui n'apparaît dans sa liste qu'une fois finie, à la place de son heure de début : vu le 10 novembre 2026, une partie commencée à 16 h 30 UTC et finie à 16 h 49, alors que la suivante du même joueur avait commencé à 16 h 44. Chaque relecture remonte donc jusqu'à six heures avant la lecture précédente, sans doublon. Le repère est l'heure de cette lecture, pas celle d'une partie : rien de ce que le joueur fait hors du tag n'est gardé.
- **Combien d'appels.** 185 membres avec pseudo ont au moins une partie sous le tag, 20 823 en tout. Chacun est lu une première fois en remontant sa liste jusqu'au 10 avril 2026, début de l'archive, puis seulement quand ses parties selon `stats.team` bougent, donc au plus une fois par jour. Au plus 150 pages par passage.
- **Mesuré le 10 novembre 2026, sur tout l'historique.** 1 079 pages lues en 9 min 39 s pour les 185 membres, sans un échec : 18 561 parties gardées, du 10 avril au 10 novembre. Pour 127 membres, c'est exactement `stats.team` de la liste relue la veille au soir, et 41 ont joué depuis. Les 17 autres ont joué sous le tag avant le 10 avril, ce que le site ne compte pas : par exemple 103 parties de novembre 2025 à mars 2026 pour un membre arrivé le 21 septembre. Les cinq premiers de chaque podium ont la même valeur que dans leur liste brute, sans les deux précautions : elles n'ont rien retiré ce jour-là. Dans ces listes, les défaites sans session du clan ne sont pas rares : jusqu'à 84 pour un même joueur.
- **Contre le hasard.** En mélangeant 1 000 fois les résultats de chaque joueur entre ses propres parties, le vrai podium des séries ne revient qu'à 36 % en moyenne, et son premier dans 5 % des tirages ; celui des journées à 55 %, et son premier dans 6 %. Un record ne s'explique donc pas par le seul nombre de parties : il tient aussi à des soirées où un groupe enchaîne les victoires. Le site n'en tire pas de classement de niveau, et le dit : une série se gagne en équipe, et une grosse journée demande d'abord beaucoup de parties.

### `/public/games` — statut 200, documenté, pas utilisé

Testé le 7 novembre 2026, à la main. Donne les métadonnées de toutes les parties, sur 2 jours au plus par appel.

### Parties seules dans le salon

Sur 13 272 sessions du 10 avril au 6 novembre 2026, 11 ont un `totalPlayerCount` de 1, et toutes sont gagnées. Le détail de l'une d'elles confirme un seul joueur humain, dans une partie publique avec 400 robots. Ces parties ont les meilleurs scores de toute l'archive : le site ne publie donc pas de record de score, et les écarte de ses autres records.

### Salons en attente : ni pseudo ni tag lisible ; le lien partagé par le joueur, au QG

Le 9 novembre 2026, le pilote a demandé un pop-up sur l'accueil quand un joueur au tag GAL attend dans un salon d'OpenFront, avec un bouton pour le rejoindre, puis, à défaut du pseudo, le seul tag. Lu dans le code du jeu (branche `main`, commit `ac60675`) : c'est impossible dans les deux cas, pour trois raisons.

- **La liste publique des salons ne nomme personne.** Le jeu la diffuse par une connexion permanente (`/wN/lobbies`), dans un format binaire qui suit chaque version du jeu. Pour chaque salon : l'identifiant, la configuration, l'heure de départ et le **nombre** de joueurs, ni pseudo ni tag (`PublicGameInfoSchema`, `packages/shared/src/WireSchemas.ts`).
- **Pseudos et tags d'un salon restent dans le jeu.** Ils ne vont qu'aux joueurs déjà dans le salon, et à `GET /wN/api/game/:id`, dont le CORS n'autorise que `openfront.io`, son site de replays et l'application de bureau (`src/server/GameApiCors.ts`). Essayé à la main le 9 novembre 2026, deux appels avec un identifiant inventé : 403 et `cf-mitigated: challenge`, la barrière anti-robot de Cloudflare, que l'origine annoncée soit la nôtre ou `openfront.io`. En chacun pour soi, le jeu retire même les tags pour les joueurs du salon (`disableClanTags` dans `src/server/MapPlaylist.ts`, appliqué par `NameVisibility.lobbyClients`). Un salon public part deux minutes après être passé en tête de sa file (`MasterLobbyService.ts`, `ServerEnv.gameCreationRate`) : la collecte horaire ne peut pas le suivre.
- **Les conditions l'interdisent.** Section 5 : aucun moyen automatisé que le jeu ne fournit pas. Section 6.5 : aucun logiciel tiers, extension ou script, qui lit le trafic du jeu. Section 6.2 : en chacun pour soi, toute entente arrangée hors de la partie avec un autre joueur de la même partie est interdite ; un bouton pour rejoindre un autre Gaulois y pousserait.

En équipes, le jeu place tous les joueurs d'un même tag dans une seule équipe, « Clans are strict » (`assignTeams`, `packages/engine-lib/src/game/TeamAssignment.ts`), et le serveur passe en spectateurs ceux qui dépassent la taille d'une équipe (`convertClanOverflowToSpectators`, `src/server/GameServer.ts`). En Duos, Trios et Quads, cette taille est de 2, 3 et 4 (`resolveTeamsList`) ; ailleurs, elle dépend du nombre de joueurs.

OpenFront montre lui-même la file d'attente : sur son accueil, « À venir » ouvre la liste des salons, avec pour chaque type celui qui part et la file derrière lui (6 places, `QUEUED_LOBBIES_PER_TYPE`), leur carte, leur format, leur place dans la file et des filtres. Un salon de la file se rejoint d'un clic (`src/client/components/DetailedGameViewModal.ts`) : un groupe peut en viser un plus loin pour avoir le temps de se réunir. Le site n'a donc pas à recopier cette file, ce que les conditions lui interdiraient de toute façon (section 5).

Recherche du même jour : aucun site ni outil de la communauté trouvé qui montre les tags d'un salon en attente. « OpenFront Game Notifier », un script de Greasy Fork, tourne sur openfront.io même et trie les salons par mode, carte et taille ; un script de ce genre est interdit par la section 6.5, sauf accord écrit d'OpenFront.

**Le partage par le joueur, lui, est prévu par le jeu.** L'écran d'un salon public en équipes ou d'un salon privé porte, en haut, un bouton qui copie son lien ; le jeu le retire en chacun pour soi public, parce que ce mode « encourage le teaming » (`src/client/JoinLobbyModal.ts`). Ce lien vaut `https://openfront.io/w<n>/game/<id>` (`ClientEnv.shareOrigin` et `ClientEnv.gamePath`, `src/client/components/CopyButton.ts`), suivi de `?lobby&s=<5 caractères>` pour celui que donne l'hôte d'un salon privé (`src/client/HostLobbyModal.ts`). Dès qu'on est dans un salon, la barre d'adresse montre `/w<n>/game/<id>`, l'adresse que les joueurs copient pour inviter quelqu'un (`src/client/Main.ts`). Pour rejoindre, openfront.io ne lit que l'identifiant dans `/(v/<commit>/)?(w<n>/)?game/<id>`, vérifié par `GAME_ID_REGEX`, `/^[A-Za-z0-9]{8,10}$/` (`packages/engine-api/src/Schemas.ts`) ; un identifiant est une lettre suivie de neuf caractères (`generateGameID`, `packages/shared/src/SharedUtil.ts`). Le numéro de serveur et la fin `?lobby&s=…` ne servent donc pas à rejoindre. Un salon privé ne compte pas au classement des clans : une session de clan ne naît que d'une partie publique en équipes (`docs/API.md`, « Clan Sessions »).

**Fait le 9 novembre 2026 : « Rejoindre un Gaulois », au QG** (voir `docs/DIRECTION.md`). Le membre colle ce lien (le format, d'abord demandé, ne l'est plus depuis le 10 novembre 2026) ; le site n'en garde que l'identifiant et refait `https://openfront.io/game/<id>`. Les membres connectés voient un pop-up, avec un son, sur les pages du site depuis le 10 novembre 2026. Le site ne lit toujours rien chez OpenFront. Aucun lien de salon réel n'a encore été ouvert depuis le site : à essayer au premier appel, d'un salon public en équipes et d'un salon privé. L'autre voie, qu'OpenFront ouvre une liste publique des tags par salon en équipes, est une question ajoutée au message de la section 10.

### Routes essayées qui n'existent pas (404)

`/public/clan/GAL/players`, `/public/clans`, `/public/clan/GAL/info`, `/stats`, `/profile`, `/elo`, `/history`, `/requests`, `/bans`, `/wars`, `/public/clans/GAL`.

`/clans/GAL/games` existe mais répond 401.

## 3. Fenêtres, CORS, limites et cohérence

### Fenêtres `start` / `end`

- **Limite stricte de 24 h**, confirmée ci-dessus.
- **Piège du changement d'heure :** une journée de Paris dure 25 h fin octobre, ce qui dépasse la limite. Il faut donc récupérer les sessions par jours UTC, puis les regrouper localement par jour de Paris.

### CORS

Avec `Origin: https://les-gaulois.github.io`, la réponse reste `Access-Control-Allow-Origin: https://openfront.io`. Un navigateur bloquera donc tout appel depuis notre domaine.

### Limites de requêtes

- Aucune documentation ni aucun en-tête `RateLimit-*` / `Retry-After`.
- **60 requêtes d'affilée sans pause** (14 s) : aucun 429.
- **400 requêtes espacées de 200 ms** (141 s) : aucune erreur.
- Ce n'est pas la preuve qu'il n'y a pas de limite. L'Action espacera ses appels d'au moins 300 ms, et s'arrêtera avec un délai croissant sur 429 ou 5xx.

### Cohérence des données

| Vérification | Résultat |
|---|---|
| Sessions du 4 nov. comparées à `/clan/GAL` | 78 parties, 42 victoires, 293 sessions joueurs : **identique** |
| Somme des `score` positifs / négatifs comparée à `weightedWins` / `weightedLosses` | 70,10 / 9,49 contre 70,11 / 9,5 : écart d'arrondi |
| Formule documentée appliquée à une session | -0,2637 contre `score: -0.26` : **conforme** |
| Somme quotidienne du 8 août au 4 nov. comparée au classement | 5 856 contre 5 898 parties ; l'écart de 42 s'explique plausiblement par les bords de fenêtre (7 août : 42 parties sur la journée entière ; 5 nov. : 2 parties) |
| La règle du score, refaite à partir des sessions (11 nov. 2026, pour le simulateur du QG) | Somme des `max(score, 0)` des sessions dont le début est dans les 90 jours avant `end`, chacune multipliée par 2^(−âge / 30 jours) : sur 130 classements distincts relevés du 5 au 11 nov., écart moyen 0,03 %, au plus 0,26 % (une partie déjà dans les sessions, pas encore comptée par OpenFront). Sans fenêtre, l'écart est de 5,7 % ; sans demi-vie, de 97 % ; avec e^(−âge / 30 jours), de 20 % : la demi-vie est bien en base 2, sur l'âge du début de la partie. |
| Points gagnés comparés à la hausse du score du classement (11 nov. 2026, pour la course du soir) | Du 9 nov. à 20 h au 10 nov. à 20 h, heure de Paris : 57 parties, +60,13 en scores positifs. Le score de GAL n'est passé que de 2 286,88 à 2 289,13 entre les classements lus aux passages de 21 h 53, le 9 puis le 10 nov. : la demi-vie de 30 jours lui retire environ 2,3 % par jour, et les parties de plus de 90 jours en sortent. Les points gagnés ne sont donc jamais présentés comme la hausse du score. |

### Profondeur de l'historique

J'ai interrogé `/public/clan/GAL` jour par jour, du 4 novembre 2026 au 1ᵉʳ octobre 2025 (400 appels) :

- **Première partie :** 12 novembre 2025.
- **Total :** 17 551 parties et 5 553 victoires, avec 24 jours à zéro depuis la première partie.
- **Par mois :**

| Mois | Parties | Victoires | | Mois | Parties | Victoires |
|---|---:|---:|---|---|---:|---:|
| 2025-11 | 33 | 8 | | 2026-05 | 1 668 | 367 |
| 2025-12 | 100 | 14 | | 2026-06 | 2 083 | 646 |
| 2026-01 | 659 | 110 | | 2026-07 | 1 997 | 734 |
| 2026-02 | 1 468 | 318 | | 2026-08 | 1 473 | 557 |
| 2026-03 | 1 720 | 399 | | 2026-09 | 1 764 | 765 |
| 2026-04 | 1 565 | 361 | | 2026-10 | 2 745 | 1 131 |
| | | | | 2026-11 (au 4) | 276 | 143 |

Ces parties antérieures à la création du clan sont liées au **tag**, pas forcément au clan actuel. L'API publique ne permet pas de savoir qui les a jouées.

## 4. Faisable ou non

| Fonction prévue | Verdict | Source et limite |
|---|---|---|
| Rang, score, parties, victoires, taux | ✅ | Classement. Taux = `wins / games` sur 90 jours, à présenter comme tel. |
| Classement, écarts avec les voisins, recherche | ✅ | Classement. Écart = différence de `weightedWins`. Limité à la centaine de clans renvoyée. |
| Courbes de parties et de victoires | ✅ | Reconstruites jour par jour depuis les sessions, dès le premier déploiement. |
| Courbes de rang et de score | ⚠️ | **Pas de passé disponible** : la courbe commence au premier instantané. |
| Liste des membres, anonymes compris | ✅⚠️ | Route non documentée, donc susceptible de changer. Garder le dernier fichier valide en cas de panne. |
| Tri par victoires, parties, taux, arrivée | ✅ | Parties = `team.wins + team.losses`. Taux affiché « — » s'il n'y a aucune partie. |
| Heatmap jour × heure, heure de Paris | ✅ | Sessions. Uniquement les parties publiques en équipe avec le tag. |
| Résultats par carte de jeu, durée des parties | ✅ | `/public/game/:id`, croisé avec les sessions. Lecture étalée sur un ou deux jours. Retirés de la page Records le 10 novembre 2026, à la demande du pilote. |
| Face-à-face avec les autres clans | ✅⚠️ | `/public/game/:id`. L'équipe des perdants est calculée avec la règle du jeu, et contrôlée sur les vainqueurs. Seulement dans le comparateur depuis le 10 novembre 2026. |
| Podiums des joueurs : plus longues séries, plus de victoires en une journée | ✅ | `/public/player/:id/sessions`, croisé avec les sessions du clan. Voir « Podiums des joueurs ». |
| Carte de fin de chaque victoire, sur son image Discord | ✅ | `/public/game/:id?turns=true`, rejouée avec le moteur du jeu au commit de la partie, chaque empreinte vérifiée. Voir « La carte de fin des victoires ». |
| Plus d'éliminations d'un joueur dans une partie | ❌ | Donné par `/public/game/:id`, mais hors de `stats.team` : la règle du site ne publie que ses victoires et défaites sous le tag. |
| Journal des parties et lien vers le jeu | ✅⚠️ | Sessions et `/public/game/:id`. L'équipe des perdants est calculée, comme pour les face-à-face. Le lien `https://openfront.io/game/:id` n'est pas documenté, et ne rejoue que la version actuelle du jeu : voir « Détail d'une partie ». |
| Joueurs connectés en direct | ❌ | Aucune source. Non proposé. |
| Pop-up « un Gaulois attend dans un salon », détecté par le site, même par le seul tag | ❌ | La liste des salons ne donne que le nombre de joueurs ; pseudos et tags sont réservés au jeu, les tags cachés à tous en chacun pour soi, et les conditions interdisent de les lire autrement. Voir « Salons en attente ». |
| Pop-up sur les pages du site quand un membre partage lui-même au QG le lien de son salon | ✅ | Rien n'est lu chez OpenFront : le lien vient du bouton de copie du jeu, retiré en chacun pour soi. « Rejoindre un Gaulois », 9 novembre 2026. |
| Revoir une partie terminée du clan, sur le site | ✅ | `/public/game/:id?turns=true`, rejouée par le moteur du jeu au commit de la partie, chaque empreinte vérifiée, comme la carte de fin des victoires ; le robot n'en garde qu'un film (qui tient chaque case d'une grille réduite, une image toutes les quelques secondes de jeu ; depuis la version 2, les constructions, navires et bombes de chaque image, avec les icônes du jeu, et les noms publiables : pseudo des membres de la liste du clan, tag des clans officiels, jamais un pseudo libre), publié avec le site pour les dernières parties (7 jours au plus, dans un budget de 40 Mo, soit environ trois jours). Le navigateur n'appelle jamais OpenFront. Page « Revoir une partie », 15 novembre 2026. |
| Le vrai lecteur de replay du jeu, sur un site du clan à part | ✅ | Le client du jeu, code libre (AGPL), construit par le site à la version de chaque partie (`src/client/replay/`, `#replay-viewer=<partie>`), servi avec la fiche publique de la partie (sans identifiant public ni cosmétiques sauf le drapeau, des tribus seulement le nom) sur une autre adresse que celle du clan (`REPLAY_SITE`, choix du pilote : le code du jeu ne tourne jamais là où les membres ont leur connexion) ; fichiers du jeu lus sur GitHub (raw.githubusercontent.com) depuis le 17 novembre 2026 : jsDelivr, utilisé jusque-là, refusait une partie des cartes (dépôt de plus de 50 Mo), dont le replay ne s'ouvrait pas. Sans publicité ni mesure, règle de sécurité qui n'autorise que son adresse et le dépôt du jeu sur GitHub, bandeau « non officiel » et « © OpenFront and Contributors ». Tous les pseudos de la partie, comme le jeu : choix du pilote, 15 novembre 2026 ; les tags de clan aussi, même libres (choix du pilote, 16 novembre 2026), seule exception à la liste officielle, limitée à ce lecteur à part et non indexé. En service depuis le 16 novembre 2026 sur `https://gal-revoir.github.io/` (organisation GitHub à part), vu marcher depuis le bouton du site ; le même jour, montré dans la page /revoir, dans un cadre isolé (`sandbox` sans navigation de la page ni formulaires, lien pour l'ouvrir en grand) : aucune requête hors de ce site et de jsDelivr (remplacé par GitHub le 17 novembre 2026), le script publicitaire du code du jeu (introjava.com) bloqué par la règle de sécurité. Le paragraphe « About replays » du message de la section 10 peut partir. Voir `src/lib/rejeu/lecteur-jeu.ts`. |
| Le jeu ouvert dans une page du site (cadre `iframe`) | ❌ | OpenFront choisit les sites qui peuvent l'afficher, par la règle `frame-ancestors` de ses pages, accueil et `/game/:id` compris : son domaine, des portails de jeux (CrazyGames, itch.io, Poki, Viverse) et deux sites tiers. Essayé le 15 novembre 2026 depuis `les-gaulois.github.io` : Chrome refuse et laisse le cadre vide. Un relais du jeu, ou une copie pour y jouer depuis le site, contourneraient ce choix : exclu. Le lecteur de replay est autre chose : construit par le clan à partir du code libre du jeu, servi par son site à part, il ne montre que des parties finies ; le site du clan encadre ce lecteur-là, jamais openfront.io (ligne précédente). Demande d'ajout dans le message de la section 10. |
| Liste ou profil des anciens membres | ❌ | Le roster ne donne que les membres actuels. |
| Nombre de joueurs du clan dans le temps | ⚠️ | Seulement via nos instantanés, sur la page Progression depuis le 7 novembre 2026. Reconstruire par `joinedAt` oublierait ceux qui sont partis. |
| Description, ouverture, nom officiel | ⚠️ | Route hors `/public`. À valider (voir la proposition). |

## 5. Calculateur de troupes contre un bot

> Le calculateur a été retiré du site le 12 novembre 2026, à la demande du pilote, avec son code (`src/lib/calculator.ts`). Cette section reste comme trace de la lecture de la formule d'attaque dans le code du jeu.

Formule lue dans `EngineConfig.attackLogic` (commit `5b75bd3`). Pour un humain attaquant un bot, **sur chaque case conquise** :

```text
pertes attaquant = M × 0,7 × borne(troupes_bot / troupes_attaque ; 0,6 ; 2)
                   × (0,463 × bonusAttaquant × bonusDéfenseur + 0,0039 × troupes_bot / cases_bot)
pertes bot       = troupes_bot / cases_bot
M = 80 en plaine, 100 en colline, 120 en montagne
```

`bonusAttaquant` et `bonusDéfenseur` valent presque 1 pour des territoires modestes, et ne baissent nettement qu'autour de 300 000 cases.

**Un point corrige le brief : la frontière ne change pas les pertes.** Dans le code, `borderSize` n'intervient que sur la **vitesse** de conquête. Les pertes dépendent du terrain, des troupes du bot et surtout de son **nombre de cases**. Le calculateur affichera donc une durée estimée selon la frontière, et les troupes nécessaires selon le reste.

Prototype exécuté, avec un attaquant de 20 000 cases :

| Bot (troupes / cases) | Plaine | Colline | Montagne | Durée sur frontière 20 → 200 (plaine, avec 1,5 × le minimum) |
|---|---:|---:|---:|---|
| 10 000 / 1 000 | 16 857 | 21 070 | 25 284 | 7,9 s → 0,8 s |
| 10 000 / 4 000 | 63 489 | 79 361 | 95 233 | 31,6 s → 3,2 s |
| 30 000 / 4 000 | 66 110 | 82 637 | 99 164 | 31,6 s → 3,2 s |
| 100 000 / 20 000 | 323 885 | 404 856 | 485 827 | 158,1 s → 15,8 s |

Limites à afficher avec la mention « repère indicatif » :

- Le calcul suppose un terrain uniforme et ignore la régénération du bot pendant l'attaque.
- **Il n'a pas été vérifié en partie réelle.** Ces chiffres viennent du code, pas d'une mesure.
- Il faudra que le joueur connaisse la taille du bot en cases. Je n'ai pas vérifié que le jeu l'affiche sous cette forme : **à confirmer par un joueur du clan.**
- Les constantes peuvent changer à chaque mise à jour du jeu. Le site indiquera le commit de référence.
- Le jeu est sous licence AGPL-3.0. Le calculateur réécrit le calcul sans copier de fichier et cite sa source. Le site est lui-même sous AGPL-3.0-only : voir `NOTICE.md`.

## 6. Parcours pour rejoindre le clan

Constaté dans `ClanDetailView.ts`, `ClanApi.ts` et `resources/lang/fr.json` :

- Il faut un compte : « Créez un compte pour rejoindre un clan ».
- Depuis le 28 décembre 2026, le clan est ouvert à tous (dit par le pilote) : le bouton est « Rejoindre le clan », sans validation. Les deux lignes suivantes valaient avant.
- Le clan étant fermé, le bouton affiché est « Demander une invitation », puis « Demande en attente d'une réponse ».
- Un chef ou un officier approuve ou refuse la demande.

Le parcours détaillé dans l'interface (où trouver le menu Clans) n'a pas été testé, car il demande un compte. Le texte final devra être relu par un membre du clan.

## 7. Données personnelles

- La documentation demande de retirer les joueurs supprimés (`/public/players/recently-deleted`). La collecte lit cette liste à chaque passage et les retire de ses fichiers : voir « Fiches des membres ». Le roster est aussi réécrit chaque jour, et les instantanés ne contiennent aucune donnée individuelle. L'historique de Git garde en revanche les anciennes versions du roster.
- Les 475 membres sans pseudo n'en ont jamais défini (`null` signifie « jamais défini » dans le schéma du jeu). Par prudence, le site n'écrira pas leur `publicId` dans ses fichiers JSON, même si l'API l'expose.
- **Le lien entre `publicId` et pseudo** sera conservé pour les membres avec pseudo, ce qui permet un lien vers leur profil officiel.
- **Le nom en partie des Gaulois**, depuis le 11 novembre 2026 : le message de chaque victoire, sur le Discord du clan, cite chaque Gaulois de la partie sous le nom qu'il y portait, membres sans pseudo compris, à la demande du pilote. Ce nom est public dans le jeu et dans ses replays ; il n'est écrit ni dans `data/` ni sur le site, et la page Confidentialité le dit. Comme tout message du robot, un message déjà posté reste sur Discord, où les modérateurs du serveur peuvent le supprimer.
- **La carte de fin des victoires**, depuis le 15 novembre 2026 : ses territoires sont ceux de joueurs, reconnus par leur identifiant de partie, public dans la fiche de la partie. L'image ne nomme personne sur la carte : les Gaulois y sont en bleu, les autres par équipe. Les identifiants ne sont écrits que dans l'artefact du workflow, gardé un jour, avec ce que la fiche publique donne déjà. Voir « La carte de fin des victoires ».

## 8. Carte officielle des clans

Tests du 5 novembre 2026, entre 14 h 30 et 15 h 10 UTC, sauf mention contraire. La carte est visible sur `clanmap.openfront.io` sans compte. Les clans y peignent un territoire de 4 108 × 1 948 pixels. Ce n'est pas le classement des clans.

### Route lue par la collecte

Depuis le 6 novembre 2026, la collecte lit `GET /public/clanmap/history`, documentée dans `docs/API.md` « pour construire des timelapses ». Elle répondait 404 le 5 novembre à 14 h 38 UTC, et 200 le 6 novembre à 12 h 13 UTC.

- Le film se refait une fois par jour. Depuis le 13 novembre 2026, l'historique, lui, se complète à chaque passage du robot pour la carte de l'alliance : quelques pages nouvelles par heure (environ 150 000 événements par jour au 13 novembre 2026, soit 30 pages de 5 000), toujours à partir de la dernière page complète.
- Chaque événement vaut `[seq, x, y, clanId, previousClanId, createdAt]`.
- La collecte suit `next` et garde la taille de page par défaut : la documentation indique que seules ces pages tombent dans le cache d'OpenFront. Après une interruption, elle reprend donc à la dernière page complète.
- `previousClanId` sert de contrôle à chaque mise à jour : si le rejeu ne retombe pas sur l'ancien propriétaire annoncé, le film n'est pas remplacé.
- `createdAt` est conservé depuis le 7 novembre 2026, à la seconde près, avec chaque événement du cache. Une date impossible arrête la collecte, comme un événement hors de la carte : le dernier film reste. Le 7 novembre, 77 événements sur 1 977 088 avaient une date un peu plus ancienne que le précédent, de 7 secondes au plus : le temps du film ne recule donc jamais. L'historique commence le 29 octobre 2026 à 19 h 25, heure de Paris.
- Le film ne reprend ces dates qu'image par image, et les journées de GAL se comptent en jours de Paris : pixels pris, pixels perdus, territoire et place à la fin du jour (`src/lib/clanmap/replay.ts` et `days.ts`). Une image se ferme aussi à chaque minuit de Paris : le film s'arrête donc sur la fin exacte d'une journée, avec les chiffres du tableau. Ces journées vérifient les totaux du film : leur somme redonne les pixels pris et perdus.
- Limite connue : la lecture de l'historique local s'arrête à 2 Gio, soit environ 107 millions d'événements, ou 17 mois au rythme de novembre 2026.
- La route passe depuis GitHub : premier passage le 6 novembre 2026 à 13 h 01 UTC, en un peu plus de 3 minutes, avec 1 788 073 événements et 0 écart.

La route ne donne pas les troupes des clans : le site n'affiche donc plus le coût exact d'un pixel ennemi. Elle ne donne pas le terrain non plus, mais il est public : voir « Licences ».

### Routes de la page de la carte, plus lues par la collecte

Elles répondent sans authentification, hors `/public` et sans documentation. Elles ont été trouvées dans le code de la page et peuvent changer sans préavis.

**Le 6 novembre 2026 à 11 h 53 UTC, `/clanmap/ownership` a répondu 403 à la collecte sur GitHub.** Vingt minutes plus tard, la même route répondait 200 depuis une connexion personnelle, avec le même nom de client, et les routes `/public` passaient sur GitHub dans la même exécution. Le refus semble donc viser les machines de GitHub sur cette route. C'est une déduction : OpenFront n'a rien expliqué.

La collecte ne cherche pas à contourner ce refus. La section 5 des [conditions d'utilisation](https://openfront.io/terms-of-service.html) interdit d'accéder au service par un moyen ou une interface automatisés qu'il ne fournit pas. C'est une lecture de ces conditions, pas un avis juridique. Le message de la section 10 demande à OpenFront une version publique de ces données.

| Route | Réponse | Cache annoncé |
|---|---|---|
| `GET /clanmap/ownership` | `seq`, `width`, `height`, `clans[]`, `rle` : l'état complet, en paires (clan, longueur) sur 16 bits, encodées en base 64 | 5 min |
| `GET /clanmap/changes?since=N` | `seq`, `changes[]` : 5 000 événements `[seq, x, y, clanId]` au plus, et `clans` | Non relevé |
| `GET /clanmap/terrain` | Une case par pixel, en gzip : bit 7 = terre, bits 0 à 4 = relief | 1 h |
| `GET /clanmap/ships` | Les navires en cours | 10 s (non utilisée) |

- `/clanmap/changes` sans `since` répond 400.
- Les numéros d'événements ont des trous : 106 sur 1 641 811 événements.
- Quatre réponses 500 passagères sur environ 330 appels. La même requête réussit au nouvel essai.
- `/clanmap/changes` ne donne ni la date ni l'ancien propriétaire. Le rejeu retrouve l'ancien propriétaire, mais pas la date.

### Vérification du rejeu

L'historique rejoué depuis le début a été comparé pixel par pixel à l'instantané officiel :

| Route de l'historique | Instantané | Événements lus | Pixels comparés | Écart |
|---|---|---:|---:|---:|
| `/clanmap/changes` | n° 1 649 074 | 1 641 811 | 8 002 384 | **0** |
| `/clanmap/changes` | n° 1 654 095 | 1 646 033 | 8 002 384 | **0** |
| `/public/clanmap/history` | n° 1 785 861 (6 novembre) | 1 776 855 | 8 002 384 | **0** |

Le décompte de GAL (90 908 pixels à l'instantané n° 1 649 074) est identique à celui affiché par la carte du jeu. L'ordre des clans de tête aussi.

Le 6 novembre 2026, à 12 h 38 UTC, `/public/clanmap/history` a livré 1 781 713 événements :

- Les 1 656 206 événements déjà lus par `/clanmap/changes` la veille sont identiques.
- `previousClanId` ne contredit le rejeu sur aucun événement.
- Les 331 images complètes du film déjà publié n'ont pas changé.

Ces comparaisons à l'instantané ont été faites à la main. La collecte ne lit plus l'instantané : à chaque mise à jour, elle contrôle seulement `previousClanId`. Ce contrôle repère un événement manquant ou dans le désordre dès que son pixel rechange de main. Il ne verrait pas un événement manquant sur un pixel qui n'a plus bougé depuis.

### Qui peut quoi sur la carte

Lu dans le code de la page de la carte (`clanmap.openfront.io`) et du jeu, le 5 novembre 2026. Rien n'a été essayé avec un compte.

| Sujet | Constat |
|---|---|
| Peindre | Réservé au chef et aux officiers (`Only … leaders and officers can paint`). Il faut un pixel au contact du territoire, ou un navire. 100 pixels au plus par envoi, 3 navires en mer au plus. |
| Troupes | Achetées avec les capsules du trésor : `1 capsule = 100 troupes`. |
| Coût d'un pixel | Neutre : 1 000 troupes. Ennemi : `2 000 + ⌈troupes du clan ÷ pixels du clan⌉`. |
| Donner au trésor | Réservé aux membres (`POST /clans/:tag/donate`). Permanent et non remboursable. Le Plutonium est une monnaie payante : le site n'en parle pas et ne calcule rien avec. |
| Alimenter le trésor | Le schéma du jeu cite aussi une « part des victoires » du clan. **Son montant n'est écrit nulle part dans le dépôt public.** |

### Ce qui est public, et ce qui ne l'est pas

| Donnée | Route | Sans compte |
|---|---|---|
| Capsules, troupes et membres du clan | `GET /clans/GAL` | **Oui.** Le schéma du jeu précise que le trésor est une information publique. |
| Troupes de chaque clan | `GET /clanmap/ownership` | **Oui** |
| Dons au clan | `GET /clans/GAL/donations` | **Non : 401** |
| Top donateurs | `GET /clans/GAL/donations/leaderboard` | **Non : 401** |
| Mêmes routes sous `/public/clan/GAL/` | | **Non : 404** |
| Qui a peint quel pixel | Aucune route connue | **Rien ne le donne**, ni `/clanmap/changes`, ni `/clanmap/ships`, ni la route documentée |

**`/clans/GAL` n'a pas répondu à la collecte sur GitHub** le 6 novembre 2026, vers 13 h 04 UTC, alors qu'elle répondait une demi-heure plus tôt depuis une connexion personnelle. Le code d'erreur n'a pas été relevé : c'est peut-être le même refus que `/clanmap/ownership`. La collecte la réessaie une fois par jour, et la page écrit « Pas de données » pour les réserves.

**Conséquences pour le site :**

- **Le « joueur qui a le plus participé » à la carte n'est pas mesurable.** La page n'affiche donc aucun classement de peinture.
- **Le top donateurs ne peut pas être collecté.** Il faudrait le compte d'un membre, ce qui est exclu pour ce site. De plus, le jeu indique : « Les dons sont uniquement visibles aux yeux des membres du clan ». Le site n'affiche donc aucun donateur. La liste que le clan pouvait remplir à la main pour la page Carte (`content/carte-heros.json`) a été retirée le 9 novembre 2026, avec « Faire grandir GAL ».
- **Le top des victoires reste public.** Il vient de `stats.team`, déjà affiché dans la liste des membres.

### Licences

Le dépôt du jeu place le code sous AGPL-3.0 et le dossier `/resources` sous CC BY-SA 4.0, avec l'attribution « OpenFront ». `LICENSE-ASSETS` y inclut les données de carte.

**Le terrain de la carte des clans est la carte publique `resources/maps/giantworldmap/map.bin`.** Une version précédente de cet audit disait le contraire. Comparaison du 6 novembre 2026, au commit `641e462` du jeu, avec le terrain relevé la veille sur `/clanmap/terrain` :

- La terre est au même endroit sur les 8 002 384 cases, et le relief est identique sur toute la terre. Les deux fichiers ne sont pas identiques octet par octet : l'écart ne touche que des cases sans terre.
- Le manifeste de la carte annonce aussi 4 108 × 1 948 cases, dont 2 335 403 de terre.

La collecte lit donc ce fichier public pour compter la terre neutre au contact de GAL. Le fond du film en est une version réduite, à la terre assombrie et à la mer redessinée aux couleurs du jeu ; deux calques en sont tirés au build, publiés avec lui : `vagues.webp`, où le film dessine ses vagues, et `relief.webp`, le relief lu dans la clarté de sa terre, qui nuance les couleurs des clans : la page Carte porte la mention « © OpenFront and Contributors · CC BY-SA 4.0 », qui mène à la section « Crédits » des mentions légales, où le fond est identifié comme tel, avec sa source et sa licence. C'est ma lecture de ces licences : je ne peux pas trancher ce point juridiquement.

La page `/carte-monde/` copie de la même façon `resources/maps/world/manifest.json` et `map4x.bin` (commit `a0abccc`, 6 novembre 2026) : 1 000 × 500 cases, dont 158 068 de terre, le compte annoncé par le manifeste. Elle les dessine avec le code des couleurs et du dessin des territoires du client du jeu, repris sous AGPL-3.0 et modifié le 6 novembre 2026 (fichiers d'origine en tête de la page, ligne dans `NOTICE.md`), et affiche la source, les licences, la mention « © OpenFront and Contributors » et la non-affiliation.

Le dépôt ne contient ni les réserves des clans, ni leurs troupes : ces chiffres vivent sur les serveurs d'OpenFront. Le serveur de la carte des clans n'y est pas non plus : le code du jeu décrit sa page comme « served by infra ».

### Données personnelles

Le film ne contient que des tags, des couleurs, des troupes et des dates de changement de clans, aucun joueur. Les noms complets des clans et le Plutonium ne sont pas conservés. Le film est toutefois fait de dessins peints par les joueurs, que le site ne filtre pas.

## 9. Vérifier les joueurs et lire les dons

Pour la connexion au site : voir [DIRECTION.md](DIRECTION.md). Testé le 5 novembre 2026. Le navigateur n'appelle aucune de ces routes. Les dons ne servaient qu'à la Conquête des Gaulois, retirée du site le 6 novembre 2026 : ces notes restent pour mémoire.

| Besoin | Route | État |
|---|---|---|
| Prouver qu'on possède un compte | `POST /public/identity_token/validate`, avec `token` et `audience` | **Documentée, mais réservée aux sites de la liste d'OpenFront** : `ofstats.io` et `trackerfront.io` à la lecture de `docs/API.md`. Il faut demander à son équipe d'ajouter le site. **Pas encore utilisée.** |
| Savoir qui est membre | `GET /public/clan/GAL/members?page=N&limit=50` | La route déjà utilisée par la collecte, non documentée. Lue sans erreur par la relecture quotidienne : 763 membres. |
| Lire les dons au clan | `GET /clans/GAL/donations`, `/donations/leaderboard` | **401 sans compte.** Aucune route de dons dans `docs/API.md`. Les mêmes routes sous `/public/clan/GAL/` répondent 404. |
| Total du trésor | `GET /clans/GAL`, champ `softBalance` | Public, mais global : il ne dit pas qui a donné. |

Le code du jeu (`packages/shared/src/ClanApiSchemas.ts`) confirme que ces listes séparent les capsules (`soft`) du Plutonium (`hard`), et qu'elles excluent la part des victoires. La somme des dons n'est donc pas le trésor.

**Conséquence : les dons ne peuvent pas être synchronisés** sans le compte d'un membre, ce que le projet exclut. Le site n'en lit aucun et n'en affiche aucun : la liste fournie à la main par le clan pour la page Carte a été retirée le 9 novembre 2026.

**Vérifié de plus le 6 novembre 2026, quand la question du temps réel s'est posée :**

- **Depuis un navigateur :** la réponse CORS de `/clans/GAL/donations` n'autorise que `https://openfront.io`. Notre site ne peut pas l'appeler, même avec un compte.
- **Avec un compte, depuis un serveur :** la session d'un joueur repose sur un jeton court et un cookie de renouvellement (`src/client/Auth.ts`). Techniquement possible, mais [les conditions d'utilisation](https://openfront.io/terms-of-service.html) l'interdisent : la section 5 vise tout moyen automatisé que le service ne fournit pas.
- **Avec un script chez un officier :** la section 6.5 interdit tout script ou extension qui lit le client du jeu ou son trafic, quel que soit le but, sauf accord écrit d'OpenFront.

Le site ne fait donc ni l'un ni l'autre. Le trésor public (`softBalance` de `/clans/GAL`) ne permet pas d'attribuer un don : il bouge aussi avec les parts de victoire et les dépenses.

**Conséquence pour la vérification : la liste des membres ne prouve rien.** Elle est publique, donc n'importe qui peut y trouver le pseudo d'un membre. Le site s'en sert comme d'un contrôle, et un officier confirme.

D'après la documentation du jeu, un jeton d'identité dure 10 minutes, n'est valable que pour le site choisi, ne contient que le `publicId` et ne permet pas de se connecter à OpenFront.

**Ménager l'API :** la relecture de `scripts/relire-membres.ts` lit la liste au plus une fois par jour, en 16 appels espacés de 300 ms. Une liste incomplète ne remplace jamais la dernière liste valide. Le `publicId` est aussitôt remplacé par son empreinte : il n'entre jamais dans la base, ce qui respecte la règle de la section 7.

## 10. Message à envoyer à l'équipe d'OpenFront

À envoyer par vos soins, sur le canal que vous utilisez avec elle. Il est écrit en anglais, langue de la documentation du jeu. Si une version précédente est déjà partie, envoyez celle-ci en entier : l'ancienne citait une adresse du site qui n'existe plus, et un jeton d'identité n'est valable que pour le site choisi.

> Hello OpenFront team,
>
> I run the community site of the clan [GAL] Les Gaulois: https://les-gaulois.github.io/ (unofficial, not affiliated with OpenFront).
>
> Clan members can sign in on our site with Discord. Could you add our site to the identity token list (Account settings → Link to a third-party site), so that members can prove they own their account?
>
> Requested audience: `les-gaulois.github.io`
>
> How we would use it: our server validates the token once with `POST /public/identity_token/validate`, checks the public ID against `/public/clan/GAL/members`, then discards the token. We store neither the token nor the public ID, only a hash, and members without a public username stay anonymous.
>
> A question about the clan map. Our site builds its timelapse from your documented `/public/clanmap/history` and your Giant World Map, credited under CC BY-SA 4.0, thank you for both. Two things are not in the public API: each clan's troops (`/clanmap/ownership`) and a clan's treasury (`/clans/GAL`). `/clanmap/ownership` answered 403 from GitHub Actions, so we stopped reading it, and we will not try to get around that. Our reading of `/clans/GAL` fails from GitHub Actions too, so the site shows "no data" for the treasury; we still try once a day, and we will stop if you prefer. Would you consider public versions of these, or tell us if we may read them once a day?
>
> A question about lobbies. Our members would love a notice on our site when a [GAL] player is waiting in a public Team lobby, with a link to join. Your lobby feed only gives player counts and the rosters stay in the game, so our members now share their own lobby link on our site, the one your copy button gives, and we will not read rosters any other way. Would you consider a public, documented way for community sites to see the clan tags waiting in Team lobbies? Never in FFA, where you hide tags on purpose.
>
> A request about embedding. Our members would like to play OpenFront from a page of our site, in an iframe, the way your game already runs on itch.io or CrazyGames. Your `frame-ancestors` policy blocks it for now, which we respect. Would you add `https://les-gaulois.github.io` to that list? We would only frame the game as it is, with a visible link to openfront.io, nothing read from it and nothing added to it.
>
> About replays. Our replay page shows your AGPL replay viewer for our recent games, in a frame, built from your repository at each game's commit and hosted by the clan on a separate GitHub Pages site (https://gal-revoir.github.io/), with your free files read from GitHub (raw.githubusercontent.com). It has no ads and no analytics, says it is unofficial, shows "© OpenFront and Contributors", does not use the OpenFront name as its title, and links to its source. To run framed, our build makes `isOnCrazyGames()` return false: framed by any site it does not recognise, the client assumes CrazyGames and shows a connection error. It also keeps the replay camera inside the map (no zooming out past it), so the map always fills the frame. Tell us if you would like anything changed.
>
> A small bug report, in case it helps: links to archived games from older builds do not replay for us. `https://openfront.io/game/cA4qqR72uf` goes to `https://replay.openfront.io/cA4qqR72uf`, then stops on the "join private lobby" screen, because the fetch to `https://api.openfront.io/game/cA4qqR72uf` is blocked by CORS: the allowed origin is `https://openfront.io`, not `https://replay.openfront.io`. Games from the current build replay fine.
>
> Thanks a lot for the game and for the public API!
