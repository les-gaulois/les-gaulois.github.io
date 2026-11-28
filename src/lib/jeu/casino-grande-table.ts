/**
 * La peinture de « La grande table » du casino (maquette du 28 novembre 2026) : la salle (le mur du palais, son tapis de
 * sol, la lumière de la lampe) et la table de poker vue en relief, son bord de cuir bordé d'or, son épaisseur, son feutre
 * vert (« feutre vert de casino », choix du pilote) et la ligne des mises. Des toiles en points, posées à 2 pixels par point
 * comme les autres peintures du casino (`casino-toile.ts`) ; la table est seule sur sa toile (le reste transparent), pour
 * que les Gaulois s'assoient derrière elle. En hauteur (`etroit`) sur un téléphone.
 *
 * Les jetons empilés devant chaque joueur et au pot sont peints ici aussi (`pilesDeJetons`).
 */
import { BORDEAUX, EMERAUDE, IVOIRE, JOUR, NOIR, OR, RUBIS, SAPHIR, Toile, borne, grain, mur, pile, ton, type Rampe } from "./casino-toile";

/** La forme de la table, en part de la salle (largeur `W`, hauteur `H`) : son centre, ses demi-axes, son épaisseur. */
export interface FormeDeLaTable {
  cx: number;
  cy: number;
  /** Demi-largeur, en part de W. */
  a: number;
  /** Demi-profondeur vue en relief, en part de H. */
  b: number;
  /** L'épaisseur du bord de devant, en part de H. */
  e: number;
}
/** L'exposant de la forme : entre l'ovale (2) et le rectangle arrondi. */
const N = 2.5;

export const formeDeLaTable = (etroit: boolean): FormeDeLaTable => (etroit ? { cx: 0.5, cy: 0.62, a: 0.4, b: 0.25, e: 0.025 } : { cx: 0.5, cy: 0.63, a: 0.41, b: 0.27, e: 0.04 });

/** Le point du bord extérieur de la table à l'angle `deg` (0 : à droite, 90 : au fond, 180 : à gauche), en pour cent de la salle. */
export function pointDuBord(f: FormeDeLaTable, deg: number): { x: number; y: number } {
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return {
    x: (f.cx + f.a * Math.sign(c) * Math.abs(c) ** (2 / N)) * 100,
    y: (f.cy - f.b * Math.sign(s) * Math.abs(s) ** (2 / N)) * 100,
  };
}

const norme = (dx: number, dy: number): number => (Math.abs(dx) ** N + Math.abs(dy) ** N) ** (1 / N);

/** La salle derrière la table : le mur du palais en haut, le tapis de sol, la lumière de la lampe sur la table, l'ombre de la table. */
export function peindreLaSalle(w: number, h: number, jour: boolean, etroit: boolean): Toile {
  const Tl = new Toile(w, h);
  mur(Tl, jour, 0.5, 0.2);
  const f = formeDeLaTable(etroit);
  const horizon = Math.round(h * (f.cy - f.b - 0.08));
  const cx = w * f.cx;
  const cy = h * f.cy;
  Tl.f(0, horizon, w, h, (x, y) => {
    const fond = (y - horizon) / (h - horizon);
    // la lumière de la lampe, en flaque sur le sol autour de la table
    const lumiere = Math.max(0, 1 - Math.hypot((x - cx) / (w * 0.6), (y - cy) / (h * 0.55)));
    // l'ombre de la table, un peu plus bas qu'elle
    const ombre = norme((x - cx) / (w * f.a * 1.03), (y - cy - h * (f.e + 0.03)) / (h * f.b * 1.05)) < 1 ? 0.12 : 0;
    // les losanges du tapis, serrés au loin, larges devant
    const pas = 6 + fond * 10;
    const los = Math.abs((((x - cx) / pas + 400) % 2) - 1) + Math.abs((((y - horizon) / (pas * 0.6) + 400) % 2) - 1) < 0.12 ? 1 : 0;
    if (y === horizon) return ton(OR, 3);
    if (jour) return JOUR.t(0.34 + lumiere * 0.36 - ombre * 1.6 - los * 0.08 + fond * 0.05, x, y, 0.8);
    return BORDEAUX.t(0.12 + lumiere * 0.28 - ombre + los * 0.05, x, y, 0.8);
  });
  return Tl;
}

/** La table seule, vue en relief, sur une toile transparente : son bord de cuir et d'or, son épaisseur devant, son feutre vert éclairé. */
export function peindreLaGrandeTable(w: number, h: number, jour: boolean, etroit: boolean): Toile {
  const Tl = new Toile(w, h);
  const f = formeDeLaTable(etroit);
  const cx = w * f.cx;
  const cy = h * f.cy;
  const A = w * f.a;
  const B = h * f.b;
  const E = Math.max(3, Math.round(h * f.e));
  const bord = 0.12;
  const ligne = 0.7;
  Tl.f(Math.floor(cx - A - 2), Math.floor(cy - B - 2), Math.ceil(cx + A + 2), Math.ceil(cy + B + E + 2), (x, y) => {
    const dx = (x - cx) / A;
    const dy = (y - cy) / B;
    const r = norme(dx, dy);
    if (r > 1) {
      // l'épaisseur de la table, devant : le cuir dans l'ombre, un filet d'or en haut
      if (dy <= 0 || norme(dx, (y - E - cy) / B) > 1) return null;
      const p = (y - cy - B * Math.abs(1 - Math.abs(dx) ** N) ** (1 / N)) / E;
      if (p < 0.18) return ton(OR, 4);
      return (jour ? BORDEAUX : NOIR).t(0.22 - p * 0.14 + 0.04 * grain(x >> 1, y >> 1), x, y, 0.8);
    }
    const t = 1 - r;
    // le liseré d'or dehors, le cuir rembourré, le jonc d'or dedans
    if (t < 0.012) return ton(OR, 3);
    if (t < bord - 0.014) {
      const u = (t - 0.012) / (bord - 0.026);
      const rond = Math.sin(Math.PI * u);
      const reflet = dy < 0 ? 0.08 * (1 - Math.abs(dx)) : 0;
      return BORDEAUX.t(0.14 + rond * 0.22 + reflet + 0.03 * grain(x >> 1, y >> 1), x, y, 0.8);
    }
    if (t < bord) return OR.t(0.86 - (bord - t) * 14, x, y);
    // le feutre : la lampe au milieu, plus sombre vers le bord, la ligne des mises en tirets
    if (Math.abs(r - ligne) < 0.006 * (1 + Math.abs(dy))) {
      const ang = Math.atan2(dy, dx);
      if (Math.floor((ang + Math.PI) * 24) % 2 === 0) return ton(OR, 4);
    }
    const lampe = borne(1 - r * r);
    return EMERAUDE.t(0.2 + lampe * 0.26 - (t < bord + 0.03 ? 0.05 : 0) + 0.05 * grain(x, y), x, y, 0.55);
  });
  return Tl;
}

/** Les valeurs des jetons du casino et leur matière (celles de `jeton` dans casino-toile.ts). */
const MATIERES: readonly [number, Rampe][] = [
  [200, BORDEAUX],
  [100, EMERAUDE],
  [50, SAPHIR],
  [20, RUBIS],
  [10, IVOIRE],
];

/**
 * Des piles de jetons pour un montant : au plus `piles` piles d'au plus `hauteur` jetons, les plus gros d'abord, comme on
 * les range devant soi. Une image seulement : le nombre exact est écrit à côté.
 */
export function pilesDeJetons(montant: number, piles = 3, hauteur = 9, R = 6): Toile | null {
  if (montant <= 0) return null;
  const tas: [number, Rampe][] = [];
  let reste = Math.max(10, montant);
  for (const [v, m] of MATIERES) {
    const n = Math.floor(reste / v);
    if (n > 0) {
      tas.push([Math.min(hauteur, n), m]);
      reste -= n * v;
    }
    if (tas.length === piles) break;
  }
  const larg = 2 * R + 4;
  const Tl = new Toile(tas.length * larg + 4, hauteur * 3 + 2 * Math.round(R * 0.42) + 10);
  tas.forEach(([n, m], i) => pile(Tl, 2 + i * larg + R + 1, Tl.h - 2 - (i % 2) * 2, n, m, R));
  return Tl;
}
