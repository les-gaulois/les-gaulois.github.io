<!-- Partie de docs/DESIGN.md : « L'en-tête et le menu en trois portes ». Sommaire et ordre des parties : docs/DESIGN.md. -->

## L'en-tête et le menu en trois portes (29 décembre 2026)

Premier morceau de la refonte « grandes scènes », d'après la maquette validée par le pilote le 29 décembre 2026 (« Oui, commence »). Les autres pages suivent une à une ; d'ici là, elles gardent leur style sous le nouvel en-tête.

- **L'en-tête** (`EnTete.astro`, `41-menu.css`, `src/scripts/menu.ts`) : une barre marine posée sur la page, la même dans les deux thèmes. Liens écrits dès 80 rem (Classement, Revoir une partie, Membres, Discord), la connexion, la pause, le thème, le bouton rouge « Mon Gaulois » et « Menu ». La classe `barre` reste : la Direction et les sommaires mesurent sa hauteur.
- **Le menu** est un `<dialog>` plein écran en trois portes, « Le clan », « OpenFront » et « Nous rejoindre » (`src/lib/menu.ts`), chacune avec son décor et trois vrais Gaulois du clan : ceux des membres au pseudo public qui ont le plus de victoires. Fermé, il ne charge ni décor ni Gaulois.
- **Retirés du menu à la demande du pilote :** la carte des clans, la gazette, le guide du clan et « Dernières parties » (réunie à « Revoir une partie »). Leurs pages existent toujours, dans les onglets et le pied de page. « Mon Gaulois » n'est que dans le bouton rouge.
- **Les nouveautés** n'ont plus leur panneau dans l'en-tête : un point rouge sur « Menu », à toutes les largeurs, puis sur leur lien.
- **Sur téléphone :** le logo, la pause, « Mon Gaulois » et l'icône du menu ; le thème et la connexion sont dans le menu. Quand l'équipe gauloise ou une inscription à finir ajoute un lien, le bouton rouge ne garde que la tête du Gaulois.
- **L'écriture** « GAL Pixels » : Pixelify Sans (OFL-1.1), choisie par le pilote, avec les chiffres et les C, G, [ et ] de Jersey 10, qui se confondaient en petit.
