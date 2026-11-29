/**
 * Les temps forts écrits dans la page « Mon Gaulois » au build (src/pages/village.astro), pour l'écran du hall : la liste des
 * parties publiée avec les films (`public/films/liste.json`) et leurs journaux « Entre Gaulois » tels qu'ils sont publiés
 * (`public/films/<partie>.journal.json`, noms revérifiés par scripts/publier-films.ts), le nom de la carte en français, et le
 * Gaulois de l'auteur, comme dans le journal de « Revoir une partie » (src/pages/revoir.astro) : un pseudo porté par deux
 * membres ne désigne personne. Écrits dans la page plutôt que lus au chargement : le cache de GitHub Pages pourrait servir un
 * fichier en retard. Sans films (sur un ordinateur, cache perdu) : aucun temps fort, et l'écran ne paraît pas.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadFilms, loadMembers } from "../data";
import { portraitDuGaulois } from "../gaulois-site";
import { mapLabel } from "../map-names";
import { DOSSIER_PUBLIC_FILMS, nomDuJournal } from "./films-index";
import { porteursDesPseudos } from "./insignes";
import { journalALEcran, type JournalALEcran } from "./journal-ecran";
import { tempsForts, type TempsFort } from "./temps-forts";

/** Le journal publié d'une partie, à l'écran ; `null` s'il manque ou ne se lit pas. */
function journalPublie(partie: string): JournalALEcran | null {
  const nom = nomDuJournal(partie);
  const chemin = nom ? join(DOSSIER_PUBLIC_FILMS, nom) : null;
  if (!chemin || !existsSync(chemin)) return null;
  try {
    return journalALEcran(JSON.parse(readFileSync(chemin, "utf8")), partie);
  } catch {
    return null;
  }
}

/** Les temps forts du site, l'adresse des Gaulois précédée de `base` (la base du site). */
export function tempsFortsDuSite(base: string): TempsFort[] {
  const liste = loadFilms();
  if (!liste) return [];
  const porteurs = porteursDesPseudos(loadMembers()?.members ?? []);
  return tempsForts(liste.films, journalPublie).map((t) => {
    const ids = t.membre ? porteurs.get(t.de) : undefined;
    const portrait = ids?.length === 1 ? portraitDuGaulois(ids[0]) : null;
    return { ...t, carte: mapLabel(t.carte), portrait: portrait ? { image: `${base}${portrait.image}`, largeur: portrait.largeur, hauteur: portrait.hauteur } : null };
  });
}
