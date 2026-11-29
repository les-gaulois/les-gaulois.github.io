/**
 * Le cours du marché des Gaulois (maquette du 29 novembre 2026, à faire valider par le pilote) : ce que l'écran « Le marché »
 * lit du serveur et ses mots. Le serveur relirait les ventes dans le journal des statères (`marche_vente`), sans aucun nom de
 * membre et au jour près, jamais à l'heure ; ici, seulement la lecture, les variations en mots et le dessin des courbes en
 * cases. Le cours ne change aucun prix du jeu : la boutique, la revente et les plafonds restent ceux de `contrat.ts`.
 */
import type { Rarete } from "../gaulois";
import type { RefObjet } from "./contrat";

/** Une vente au marché : son jour (`AAAA-MM-JJ`, heure de Paris) et son prix. */
export interface VenteDuCours {
  jour: string;
  prix: number;
}

/** Le cours d'un objet échangé : sa dernière vente, ses médianes sur deux semaines, le meilleur de son carnet. */
export interface CoursDUnObjet extends RefObjet {
  /** Ventes des 30 derniers jours, au jour. */
  ventes: VenteDuCours[];
  /** Le prix médian des 7 derniers jours, puis des 7 d'avant ; `null` : aucune vente dans ces jours-là. */
  prix7: number | null;
  prixAvant: number | null;
  meilleureOffre: number | null;
  offres: number;
  meilleureDemande: number | null;
  demandes: number;
  /** Exemplaires dans le clan, en inventaire ou en vente. */
  exemplaires: number;
  /** En rayon à la boutique cette semaine ; sinon, le jour où il y revient. */
  enRayon: boolean;
  revientLe: string | null;
}

/** Une ligne du carnet d'un objet : un prix, et combien d'offres ou de demandes l'attendent. */
export interface LigneDuCarnet {
  prix: number;
  nombre: number;
}

/** Le détail d'un objet : ses semaines en rayon (pour les bandes de la courbe) et tout son carnet. */
export interface FicheDuCours {
  objet: RefObjet;
  prixBoutique: number;
  /** Ce que rend la revente au jeu d'un exemplaire acheté à la boutique (70 %), puis d'un exemplaire d'une pochette (50 %). */
  revente: { achat: number; pochette: number };
  /** Les semaines où l'objet était en rayon, du premier jour au dernier (`AAAA-MM-JJ`). */
  enRayon: { de: string; a: string }[];
  carnet: { offres: LigneDuCarnet[]; demandes: LigneDuCarnet[] };
  /** Ce que l'appelant en a, et combien peuvent partir au marché (ni le seul porté, ni un venu du marché). */
  aMoi: { possede: number; vendables: number };
}

/** La part payée d'une rareté, jour par jour : en centièmes du prix de la boutique. */
export interface PartDuJour {
  jour: string;
  part: number | null;
  ventes: number;
}

export interface CoursDuMarche {
  luLe: string;
  /** Le premier jour du cours : le premier échange du marché. */
  depuis: string;
  /** Le prix payé en part du prix de la boutique, sur 7 jours puis les 7 d'avant, toutes raretés. */
  indice: { part: number | null; avant: number | null };
  semaine: { ventes: number; stateres: number; ventesAvant: number; stateresAvant: number };
  /** La médiane, en heures, du temps avant qu'une offre ou une demande trouve preneur (30 jours). */
  delaiHeures: number | null;
  parRarete: { rarete: Rarete; jours: PartDuJour[]; part7: number | null; partAvant: number | null }[];
  parJour: { jour: string; ventes: number; stateres: number }[];
  /** Le prix payé en part du prix de la boutique, selon que l'objet était en rayon ou non le jour de la vente (30 jours). */
  cycle: { enRayon: number | null; horsRayon: number | null; ventesEnRayon: number; ventesHorsRayon: number };
  objets: CoursDUnObjet[];
  /** Les dernières ventes, sans nom ni heure. */
  dernieres: (RefObjet & VenteDuCours)[];
}

/** La médiane d'une liste de nombres ; `null` pour une liste vide. Arrondie à l'entier. */
export function mediane(valeurs: readonly number[]): number | null {
  if (valeurs.length === 0) return null;
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return Math.round(tri.length % 2 ? tri[milieu]! : (tri[milieu - 1]! + tri[milieu]!) / 2);
}

export type Sens = "hausse" | "baisse" | "stable";

/**
 * La variation entre deux prix, en mots : « 12 % plus cher », « 8 % moins cher », « Sans changement ». `null` : un des deux
 * manque, et rien ne se compare (l'écran dit alors pourquoi, jamais « 0 % »).
 */
export function variation(avant: number | null, apres: number | null): { sens: Sens; mots: string; ecart: number } | null {
  if (avant === null || apres === null || avant <= 0) return null;
  const ecart = Math.round(((apres - avant) / avant) * 100);
  if (ecart === 0) return { sens: "stable", mots: "Sans changement", ecart };
  return ecart > 0 ? { sens: "hausse", mots: `${ecart} % plus cher`, ecart } : { sens: "baisse", mots: `${-ecart} % moins cher`, ecart };
}

/** La variation d'une part du prix de la boutique, en points : « 4 points de plus ». */
export function variationEnPoints(avant: number | null, apres: number | null): { sens: Sens; mots: string } | null {
  if (avant === null || apres === null) return null;
  const ecart = apres - avant;
  if (ecart === 0) return { sens: "stable", mots: "Sans changement" };
  const n = Math.abs(ecart);
  return { sens: ecart > 0 ? "hausse" : "baisse", mots: `${n} ${n > 1 ? "points" : "point"} de ${ecart > 0 ? "plus" : "moins"}` };
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Un jour en mots courts : « aujourd'hui », « hier », « le 24 nov. ». `aujourdHui` : `AAAA-MM-JJ`. */
export function jourEnMots(jour: string, aujourdHui: string): string {
  if (jour === aujourdHui) return "aujourd'hui";
  const veille = new Date(`${aujourdHui}T12:00:00Z`);
  veille.setUTCDate(veille.getUTCDate() - 1);
  if (jour === veille.toISOString().slice(0, 10)) return "hier";
  const [, m, j] = jour.split("-").map(Number);
  return `le ${j} ${MOIS[(m ?? 1) - 1]}`;
}

/** Le nombre de jours entre deux jours `AAAA-MM-JJ` (positif si `b` est après `a`). */
export function joursEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Les jours de `de` à `a` compris, `AAAA-MM-JJ`. */
export function joursDe(de: string, a: string): string[] {
  const sortie: string[] = [];
  const d = new Date(`${de}T12:00:00Z`);
  for (let i = 0; i <= joursEntre(de, a); i++) {
    sortie.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return sortie;
}

/** Une case d'une courbe : sa colonne, sa rangée (0 en haut). */
export type CaseDeCourbe = readonly [number, number];

/** Les cases d'un trait droit d'une case à l'autre (Bresenham) : la courbe reste en pixels nets, comme le reste du kit. */
export function trait(x0: number, y0: number, x1: number, y1: number): CaseDeCourbe[] {
  const cases: CaseDeCourbe[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    cases.push([x, y]);
    if (x === x1 && y === y1) return cases;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/**
 * La rangée d'une valeur dans une courbe de `hauteur` cases, de 0 (en bas) à `max` (en haut), avec `marge` cases libres en
 * haut et en bas. Une valeur hors de l'échelle reste au bord.
 */
export function rangee(valeur: number, max: number, hauteur: number, marge = 2): number {
  const utile = hauteur - 1 - 2 * marge;
  const part = max > 0 ? Math.min(1, Math.max(0, valeur / max)) : 0;
  return Math.round(marge + utile * (1 - part));
}

/** La colonne d'un jour dans une courbe de `largeur` cases qui va de `de` à `a`, avec `marge` cases libres de chaque côté. */
export function colonne(jour: string, de: string, a: string, largeur: number, marge = 2): number {
  const total = Math.max(1, joursEntre(de, a));
  return Math.round(marge + ((largeur - 1 - 2 * marge) * joursEntre(de, jour)) / total);
}
