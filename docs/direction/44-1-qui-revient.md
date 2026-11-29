<!-- Partie de docs/DIRECTION.md : « Le village des Gaulois » › « Qui revient ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

### Qui revient

Demande du pilote, 28 novembre 2026, après une analyse de « Mon Gaulois » qui notait que rien ne mesurait qui revient dans le jeu : maquette faite des vrais composants de la Direction, avec des chiffres d'exemple (« Oui, la maquette »), puis validée telle quelle (« Oui, construis-le »).

**Où.** En tête de l'onglet Village de la Direction (`DirectionRetours.tsx`), lu à part de l'économie : une panne n'emporte pas le reste de l'onglet, et « Actualiser » relit les deux. Officiers et au-dessus, comme l'économie ; des totaux seulement, sans aucun nom.

**Ce qu'il montre.**

- Quatre chiffres : les Gaulois venus aujourd'hui (et hier), venus ces 7 jours sur le total des Gaulois, les fidèles (venus au moins 6 des 7 derniers jours) et les partis (arrivés il y a 7 jours ou plus, pas venus ces 7 jours).
- Les Gaulois venus par jour, sur les 30 derniers jours notés (les colonnes de l'activité du site, la journée en cours plus pâle).
- Ce qu'ils ont fait ces 7 jours : parmi les Gaulois venus, combien ont acheté un booster, ouvert leur booster de loterie, pris un palier du pass, habillé leur Gaulois, joué un duel, joué au casino, acheté à la boutique, gravé ou fusionné à la forge, vendu, acheté ou demandé au marché.
- Ils reviennent : par semaine d'arrivée (jour de création du Gaulois), combien sont revenus le lendemain, puis 7 et 30 jours après ou plus tard. Chaque part se lit « 6 sur 8 » : parmi les Gaulois dont ce jour est déjà passé. « Trop tôt » : il n'est passé pour aucun. « Pas noté » : le lendemain des arrivées d'avant le premier jour noté.

**D'où viennent les chiffres** (`get_village_retours`, migration `20261129007000_village_retours.sql`, qui ne fait que lire).

- Un Gaulois est venu un jour s'il a ouvert « Mon Gaulois » ce jour-là, à l'heure de Paris : `internal.sentier_visites`, que `get_mon_sentier` coche une fois par jour, et que le jeu appelle dès que le Gaulois existe, quel que soit l'onglet. Seulement pendant une saison du pass : la première date du 17 novembre 2026, et une saison suivante doit toujours s'ajouter avant la fin de la précédente, sinon les jours sans saison seraient comptés comme des absences.
- Seuls comptent les comptes validés qui ont créé leur Gaulois (`internal.retours_gaulois()`), et leurs visites (`internal.retours_venues()`). Un compte supprimé sort des totaux.
- « Ce qu'ils ont fait » ne lit que des traces datées : le journal des statères (boosters payés, boutique, gravures, achats et demandes du marché), les boosters de loterie ouverts par le membre, les paliers du pass pris, la dernière tenue enregistrée, les duels contre un membre ou le boss et les matchs des salles, les coups du casino hors mode GOD, les fusions et les offres du marché. Un booster offert (départ, palier, lot) s'ouvre sans trace datée : il n'est pas compté. « La main de Gaulois », fermée, n'est pas lue : à ajouter par une nouvelle migration à son ouverture.

**Mise en ligne.** Le fichier à coller (`npx tsx scripts/a-coller-village-retours.ts`, puis `.cache/a-coller-village-retours.sql` dans l'éditeur SQL) s'arrête sans rien changer si le village, le pass, le duel, le casino ou le marché manquent ; sa dernière ligne commence par « qui revient : installé » et donne le nombre de Gaulois comptés et le premier jour noté. Le site ne part qu'après. Le contrôle de mise en ligne (`preflight.ts`) vérifie qu'un visiteur n'y lit rien. Essayé sur le banc PGlite de toutes les migrations (`tests/unit/village-retours.test.ts`).
