/**
 * Où se tient chacun dans la photo de groupe des Gaulois en vocal (accueil, 29 décembre 2026) : devant et en grand ceux qui ont
 * leur Gaulois, au deuxième rang entre leurs épaules à partir de cinq, au fond les ombres de ceux qui n'en ont pas. Chaque
 * case du dessin fait un nombre entier de pixels : rien n'est flou.
 */
import { GAULOIS_HAUTEUR, GAULOIS_LARGEUR } from "./gaulois";

export interface PlaceDansLaPhoto<M = unknown> {
  membre: M;
  rang: "devant" | "milieu" | "fond";
  /** Le bord gauche du dessin, le sol, les pixels par case, en pixels. */
  x: number;
  sol: number;
  e: number;
  /** Le nom : son milieu, sa hauteur, sa largeur au plus. */
  milieu: number;
  nom: number;
  large: number;
}

/** La colonne où passe l'axe du corps dans la grille d'un Gaulois. */
const AXE = GAULOIS_LARGEUR / 2;
/** La place des noms du premier rang, sous les pieds. */
const BASE = 44;

export function photoDeGroupe<M extends { tenue: unknown; familier: string | null }>(membres: readonly M[], largeur: number): { hauteur: number; places: PlaceDansLaPhoto<M>[] } {
  if (largeur < 200 || membres.length === 0) return { hauteur: 0, places: [] };
  const auPlus = largeur < 560 ? 5 : 9;
  // Un familier se voit au premier rang.
  const avec = membres.filter((m) => m.tenue !== null).sort((a, b) => Number(b.familier !== null) - Number(a.familier !== null)).slice(0, auPlus);
  const sans = membres.filter((m) => m.tenue === null).slice(0, auPlus);
  const nd = avec.length > 4 || (largeur < 560 && avec.length > 2) ? Math.ceil(avec.length / 2) : avec.length;
  const devant = avec.slice(0, nd);
  const milieu = avec.slice(nd);
  const deuxRangs = milieu.length > 0;
  const place = largeur / Math.max(1, devant.length + (deuxRangs ? 0.5 : 0));
  const e = Math.max(2, Math.min(deuxRangs ? 4 : 5, Math.floor(place / (GAULOIS_LARGEUR + 4))));
  const recul = deuxRangs ? 30 * e : 0;
  const poser = (membre: M, rang: PlaceDansLaPhoto["rang"], milieuX: number, sol: number, ech: number, large: number): PlaceDansLaPhoto<M> => ({
    membre,
    rang,
    x: Math.round(milieuX - AXE * ech),
    sol,
    e: ech,
    milieu: Math.round(milieuX),
    nom: rang === "devant" ? sol - 36 : sol + (GAULOIS_HAUTEUR - 4) * ech,
    large: Math.round(large - 8),
  });
  const em = Math.max(2, e - 1);
  const ef = Math.max(1, e - 2);
  const solFond = BASE + recul + (avec.length > 0 ? 30 * em : 0);
  const places = [
    ...sans.map((m, i) => poser(m, "fond", ((i + 0.5) * largeur) / sans.length, solFond, ef, 0)),
    ...milieu.map((m, i) => poser(m, "milieu", place * (i + 1), BASE + recul, em, place)),
    ...devant.map((m, i) => poser(m, "devant", place * (i + 0.5), BASE, e, place)),
  ];
  const hauts = [sans.length > 0 ? solFond + GAULOIS_HAUTEUR * ef : 0, deuxRangs ? BASE + recul + GAULOIS_HAUTEUR * em + 34 : 0, devant.length > 0 ? BASE + GAULOIS_HAUTEUR * e : 0];
  return { hauteur: Math.max(...hauts), places };
}
