/**
 * Le paysage du jeu derrière chaque page en grande scène (refonte validée par le pilote le 29 décembre 2026). La clé est le motif
 * de la route, comme `Astro.routePattern`. Base.astro pose le paysage, la nuit et l'écriture en pixels ; les morceaux de style
 * sont 43-pages-scenes.css et, pour les pages qui en ont, ceux de src/lib/feuilles.ts.
 */
import type { IdDeFond } from "./jeu/fonds-du-jeu";

export interface SceneDePage {
  paysage: IdDeFond;
  /** Toujours de nuit, dans les deux thèmes ; sinon le paysage suit le thème. */
  nuit: boolean;
  /** La page dessine son paysage elle-même : la Direction en change à chaque partie (src/components/direction/Paysage.tsx). */
  propre?: true;
}

const nuit = (paysage: IdDeFond): SceneDePage => ({ paysage, nuit: true });
const jour = (paysage: IdDeFond): SceneDePage => ({ paysage, nuit: false });

export const SCENES_DES_PAGES: Readonly<Record<string, SceneDePage>> = {
  "/classement": nuit("p6-oppidum"),
  "/rivaux": jour("p5-plaine"),
  "/progression": jour("p4-sommets"),
  "/records": nuit("p4-sommets"),
  "/utiles": jour("p6-oppidum"),
  "/membres": jour("p6-oppidum"),
  "/membres/[id]": nuit("p6-oppidum"),
  "/liste": nuit("p2-foret"),
  "/revoir": nuit("p8-lac"),
  "/parties": nuit("p8-lac"),
  "/activite": nuit("p1-camp"),
  "/nouveautes": nuit("p7-nuages"),
  "/rejoindre": jour("p1-camp"),
  "/compte": nuit("p1-camp"),
  "/direction": { ...jour("p4-sommets"), propre: true },
  "/confidentialite": nuit("p7-nuages"),
  "/mentions-legales": nuit("p7-nuages"),
};

export const sceneDeLaPage = (route: string): SceneDePage | null => SCENES_DES_PAGES[route] ?? null;
