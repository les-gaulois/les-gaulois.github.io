# L'accueil de « Mon Gaulois » en écran de jeu (1er janvier 2027)

Maquette en sept séries, validée par le pilote le 1er janvier 2027 (« Mets-le en ligne »). Sa demande : « quelque chose plus jeux vidéo que des grosses cases de partout ». Aucune migration.

- **L'écran** (`LobbyDuJeu.tsx`, feuille `50-jeu-lobby.css`) : le Gaulois au centre, « Mes quêtes » et les chiffres à gauche, quatre rubans en biais à droite (duel, loterie, boosters, pass : les plus demandées, à droite à sa demande), les sept autres parties en petits rubans en bas. Sur ordinateur, tout tient sans défiler.
- **Les rubans** : la scène de chaque partie (`SceneVivante`), sous sa couleur (`--hv-teinte`). Pas d'icône posée dessus (« pas nécessaire, pas joli »). Leur ombre est une forme (`::before`), jamais un `filter`, qui divise par deux les images par seconde.
- **Les quêtes** : ce qui attend vraiment le joueur (cadeaux du pass, boosters à ouvrir, pari à poser, suggestion à voter), la première en or. Rien n'attend : rien ne s'affiche.
- **Le héros** : la vraie carte du joueur, sa bannière pendue à une hampe (`peindreLaHampe`), l'estrade (`peindreLEstrade`), le cartouche du pseudo en frappée. Un pseudo trop long, ou avec un signe que la frappée n'a pas, garde l'écriture du site.
- **La clairière** (`src/lib/jeu/decor-du-lobby.ts`) : herbe, chemin, chênes, pierres levées, torches, deux Gaulois du clan quand la place y est ; feuilles le jour, lucioles la nuit. Elle se pose devant les huit paysages, qui restent. Ses mesures se prennent par `offsetLeft` et `offsetTop` : l'animation d'arrivée fausserait `getBoundingClientRect`. Le bouton pause l'arrête.
