/**
 * Les Gaulois que l'accueil montre, choisis parmi ceux que la construction a relevés (les mêmes que la vitrine des visiteurs de
 * « Mon Gaulois », src/lib/village/vitrine-publique.ts) : aucun Gaulois ni aucune rareté n'est inventé.
 */
import type { PortraitDeGaulois } from "./gaulois-site";

/** Les raretés qu'un Gaulois peut porter, de la plus simple à la plus haute (le légendaire de saison compte pour légendaire). */
export const RARETES_DE_L_ECHELLE = ["commun", "peu-commun", "epique", "mystique", "legendaire", "divin"] as const;
export type RareteDeLEchelle = (typeof RARETES_DE_L_ECHELLE)[number];

/** Les noms des raretés, comme le jeu les écrit. */
export const NOMS_DES_RARETES: Readonly<Record<RareteDeLEchelle, string>> = {
  commun: "Commun",
  "peu-commun": "Peu commun",
  epique: "Épique",
  mystique: "Mystique",
  legendaire: "Légendaire",
  divin: "Divin",
};

/** Un Gaulois montré sur l'accueil : celui d'un membre au pseudo public, tel que la construction l'a relevé. */
export interface GauloisDeLAccueil {
  id: string;
  pseudo: string;
  /** Les victoires sous le tag, de la liste officielle ; `null` : pas de données. */
  victoires: number | null;
  /** La rareté la plus haute qu'il porte (`rareteDuCadre`), ou `null` s'il n'en porte aucune (aucun objet à rareté). */
  rarete: string | null;
}

/** Un Gaulois tel que l'accueil le pose : son image relevée (src/lib/gaulois-site.ts) et la bannière choisie par le membre. */
export interface GauloisMontre extends GauloisDeLAccueil {
  banniere: string | null;
  portrait: PortraitDeGaulois;
}

/** Le rang d'une rareté dans l'échelle, ou -1 pour une rareté inconnue ou absente. */
export const rangDeRarete = (rarete: string | null): number => (rarete === null ? -1 : RARETES_DE_L_ECHELLE.indexOf(rarete as RareteDeLEchelle));

/**
 * Les Gaulois mis en avant : les plus hautes raretés portées d'abord, puis le plus de victoires,
 * jamais deux fois le même membre. Un Gaulois sans rareté (aucun objet à rareté porté) n'y paraît pas.
 */
export function gauloisEnVedette<G extends GauloisDeLAccueil>(gaulois: readonly G[], combien = 2): G[] {
  return gaulois
    .map((g, ordre) => ({ g, ordre }))
    .filter(({ g }) => rangDeRarete(g.rarete) >= 0)
    .sort((a, b) => rangDeRarete(b.g.rarete) - rangDeRarete(a.g.rarete) || (b.g.victoires ?? -1) - (a.g.victoires ?? -1) || a.ordre - b.ordre)
    .slice(0, combien)
    .map(({ g }) => g);
}
