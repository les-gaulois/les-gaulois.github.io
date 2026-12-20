<!-- Partie de docs/DIRECTION.md : « Le village des Gaulois » › « Les affiches des Gaulois ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

### Les affiches des Gaulois

Demande du pilote, 20 décembre 2026 : « des idées pour mettre en valeur les Gaulois sur Discord, comme pour le tracker des victoires ». Trois idées retenues sur six, maquettes validées en deux temps (« que ça pète davantage aux yeux », puis « en GIF »), « Oui, construis ».

- **La flamme de série** (GIF, salon des victoires) : quand un membre au pseudo public atteint 5 victoires d'affilée en équipe sous le tag (sa flamme s'allume), puis chaque dizaine (10, 20, 30…). Le chiffre écrit est sa série du moment, lue dans les données de l'API (`src/lib/serie-en-cours.ts`) ; une série encore incertaine (« au moins ») attend. Le premier passage note où en est chacun, sans rien annoncer. Trois affiches au plus par passage. `scripts/envoyer-flammes.ts`, après la collecte (`site.yml`), état dans `data/flammes-envoi.json`. La flamme ne compte pas des jours joués de suite : ce compte n'existe pas sur le site.
- **Le podium de la loterie** (GIF, salon des achats du village) : après le tirage du mardi, les trois gagnants devant leur bannière, l'or au milieu ; ils arrivent un par un, le bronze d'abord. Le lot en statères et le nombre de boosters offerts viennent du serveur.
- **Le bout du pass** (image, même salon) : le membre qui prend le dernier palier, son Gaulois coiffé de l'objet de saison. Un compte en essai (mode GOD) n'annonce rien.

La loterie et le pass se lisent au serveur avec la clé de service (`affiches_a_envoyer`, migration `20261220000200_affiches_loterie_et_pass`), qui ne remonte qu'à 48 heures et note chaque envoi (`noter_affiches`, table `internal.affiches_notees`). `scripts/envoyer-affiches.ts`, toutes les 5 minutes (`victoires.yml`), avec une copie des envois dans le cache du workflow. Tant que la migration n'est pas collée, rien ne part et rien n'échoue.

Le dessin est dans `src/lib/affiches-image.ts`, les règles dans `src/lib/affiches-discord.ts`. Les GIF se font vue par vue, sans navigateur ; si un GIF échoue, l'image fixe part, et si l'image échoue, les mêmes mots partent en texte. Aucun statère créé ni pris, aucun solde, aucune mention. `npm run images:apercu` en dessine un exemple (« 19 », « 20 », « 21 »).

Non retenu ce jour-là, à ne pas tenir pour refusé : l'anniversaire au clan, les plus utiles de la semaine, un rôle Discord qui se gagne.
