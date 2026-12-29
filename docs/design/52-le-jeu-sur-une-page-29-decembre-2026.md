# Le jeu sur une page (29 décembre 2026)

Maquette validée par le pilote le 29 décembre 2026 (« Mets en ligne »). Sur un ordinateur (dès 64 rem sur 40 rem), chaque partie tient sur un seul écran ; sur un téléphone, elle défile. Feuille : `43-jeu-une-page.css`.

- **Le pass** : la route traverse cinq pays (`paysages-de-la-route.ts`), une torche s'allume à chaque palier ; missions, calendrier, défi et étal dans un bandeau au pied de la route ; la route et ses chemins en onglets.
- **La semaine du guerrier** (`RouteDeLaSemaine.tsx`) : la même route, sept bornes ; le pays change à chaque jour gagné, les cinq créatures attendent devant la porte et sortent de l'ombre. Le soir même (le pilote : « la semaine du guerrier est toujours plus gros que le pass ») : les trois onglets du pass ont la même scène, à la même taille et à la même place, avec le jour au pied ; changer d'onglet ne déplace rien.
- **Les premiers pas** (`RouteDesPremiersPas.tsx`) : la même route, cinq bornes jusqu'à la porte, à la place de l'ancienne piste.
- **Le marché** : des salons à gauche, un fil de ventes au milieu, les vendeurs à droite ; ni logo, ni marque, ni couleurs de Discord.
- **Les boosters** : le contenu et les chances au survol du booster, au clavier ou d'un appui. Pas de bouton « Chances » (retiré à sa demande). La fiche est marine dans les deux thèmes : ses mots prennent les couleurs du thème sombre. Ce qui manque pour ouvrir se montre en jauge (`RaisonDuBooster`). L'album est un « popover » : la fiche, décalée, l'emportait hors de l'écran.
- **La forge** : un clic sur une carte la pose, même de côté ; pas de bouton « Poser dans le creuset » (retiré à sa demande). Les raretés en plaques de couleur.
- **Les suggestions** : le parchemin toujours ouvert, le tableau en quatre colonnes, tri et recherche. L'équipe gauloise déplace une idée et pose, modifie ou retire son message à tout moment (migration `20261229000200`).
- **Les paris** : le billet et le coffre à gauche, la file des parieurs en bas, trois colonnes. Un pronostic ne se montre qu'après la clôture.
- **Le casino** : chaque jeu dans la vraie salle (`SalleDePoker.tsx`) ; en grand écran, la grande table emporte la salle (`ToileDeLaSalle`).
- **Une page restée ouverte pendant une mise en ligne** ne trouve plus les fichiers de ses écrans : `EcranALaDemande.tsx` la recharge une fois à la même adresse, sinon dit la panne avec un bouton. Le casino et les deux duels passent par lui ; les salles et le tableau du duel, s'ils ne viennent pas, ramènent encore à l'accueil du duel.

## Le deuxième tour, le même jour

Validé sur maquette par le pilote (« Oui, vas-y »).

- **La semaine du guerrier** : la même taille que la route, avec les missions, la présence, le défi du clan et l'étal au pied.
- **Le marché** : un petit logo devant chaque salon. **Le casino** : chaque jeu se choisit par son logo et son nom. **La vitrine** : une page.
- **La forge** : un atelier de pierre peint (`decor-de-la-forge.ts`). **La loterie** : une page, les règles en quatre scènes ; la part de tous reste montrée.
- **Les paris** : la salle du trésor (`decor-des-paris.ts`), une alcôve par parieur, le coffre et le sanglier d'or, qui laisse sa place quand la file est longue ; jetons en or au cheval du statère (`jetons-d-or.ts`) ; les cotes affichées sur le billet.
- **Les suggestions** : « Ton idée » s'écrit sur une carte comme celles du tableau, dans un panneau de nuit et d'or ; une icône en cases par bouton (`icones-du-conseil.ts`), toujours à côté de son mot. Pas de messages tout prêts (retirés à sa demande).

## Les fonds de l'accueil à l'intérieur des parties, le même soir

Le pilote : « pourquoi j'ai encore les anciens décors », puis « les décors sont déjà faits, ne refait pas ce qui a été validé ». Les écrans appellent donc les mêmes fonctions que l'accueil et les cases du hall, sans dessin nouveau : la loterie `theatre` (`theatre-de-la-loterie.js`), la vitrine `salleDuTresor` (`salle-du-tresor.js`), l'appel la clairière de `village` (`monde-de-l-accueil.js`, quatrième écran, sans la troupe). Un décor retouché dans `src/lib/jeu/scenes/` change donc aux deux endroits.
