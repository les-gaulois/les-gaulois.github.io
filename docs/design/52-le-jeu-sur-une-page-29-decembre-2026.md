# Le jeu sur une page (29 décembre 2026)

Maquette validée par le pilote le 29 décembre 2026 (« Mets en ligne »). Sur un ordinateur (dès 64 rem sur 40 rem), chaque partie tient sur un seul écran ; sur un téléphone, elle défile. Feuille : `43-jeu-une-page.css`.

- **Le pass** : la route traverse cinq pays (`paysages-de-la-route.ts`), une torche s'allume à chaque palier ; missions, calendrier, défi et étal dans un bandeau au pied de la route ; la route et ses chemins en onglets.
- **La semaine du guerrier** (`RouteDeLaSemaine.tsx`) : la même route, sept bornes ; le pays change à chaque jour gagné, les cinq créatures attendent devant la porte et sortent de l'ombre.
- **Le marché** : des salons à gauche, un fil de ventes au milieu, les vendeurs à droite ; ni logo, ni marque, ni couleurs de Discord.
- **Les boosters** : le contenu et les chances au survol du booster, au clavier ou d'un appui. Pas de bouton « Chances » (retiré à sa demande).
- **La forge** : un clic sur une carte la pose, même de côté ; pas de bouton « Poser dans le creuset » (retiré à sa demande). Les raretés en plaques de couleur.
- **Les suggestions** : le parchemin toujours ouvert, le tableau en quatre colonnes, tri et recherche. L'équipe gauloise déplace une idée et pose, modifie ou retire son message à tout moment (migration `20261229000200`).
- **Les paris** : le billet et le coffre à gauche, la file des parieurs en bas, trois colonnes. Un pronostic ne se montre qu'après la clôture.
- **Le casino** : chaque jeu dans la vraie salle (`SalleDePoker.tsx`) ; en grand écran, la grande table emporte la salle (`ToileDeLaSalle`).
