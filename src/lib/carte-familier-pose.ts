/**
 * La place d'un familier sur une carte, en nombres seulement : ce fichier sert aussi dans le navigateur (les cartes de
 * « Mon Gaulois »), où `carte-familier.ts`, qui fabrique des images, ne peut pas aller.
 *
 * Trois façons, validées par le pilote sur les planches des cent familiers (28 décembre 2026) :
 * - les montures (`MONTURES`) : le Gaulois est assis dessus (`monture.ts`) ;
 * - ceux dont la place est choisie à la main (`PLACES`) : la vouivre vole derrière lui, la carpe saute au-dessus… ;
 * - les autres, à côté de lui, au même grain que lui pour rester lisibles : les petits à sa droite, à ses pieds, les autres
 *   à sa gauche, et il se pousse un peu.
 *
 * Le Gaulois a toujours la même taille (28 décembre 2026, « tous les Gaulois doivent être de la même taille ») : c'est la
 * bête qui s'ajuste pour que tout tienne.
 *
 * Tout est en cases de la carte : elle en fait 48 sur 80, son sol est à 15 cases du bas, le milieu est à zéro.
 */
import { cadreDuFamilier, type Familier } from "../../supabase/functions/code-discord/familiers/familier.ts";

/** L'échelle du Gaulois sur sa carte : ses cases y sont réduites à 0,78. */
export const ECHELLE_DU_GAULOIS = 0.78;
/** La rangée du Gaulois où il est assis. */
export const RANGEE_DE_L_ASSISE = 52;

/** Une bête que le Gaulois monte : l'assise dans sa grille, sa taille à côté de lui, et où finit son cou. */
export interface Monture {
  x: number;
  y: number;
  /** Cases du Gaulois par case de son dessin : assez petite pour que sa tête reste dans la carte. */
  g: number;
  /** À droite de cette colonne, ce qui dépasse du dos (ailes, queue) passe derrière le Gaulois ; à gauche, devant lui. */
  cou: number;
  /** Sans tapis de selle : une bête fabuleuse, ou qui n'a pas de dos plat. */
  nue?: true;
}
export const MONTURES: Readonly<Record<string, Monture>> = {
  "dragon-rouge": { x: 37, y: 39, g: 1.24, cou: 29, nue: true },
  griffon: { x: 33, y: 40, g: 1.25, cou: 24, nue: true },
  licorne: { x: 36, y: 34, g: 1.2, cou: 29 },
  "cheval-de-trait": { x: 41, y: 24, g: 0.9, cou: 33 },
  "cheval-des-mers": { x: 22, y: 41, g: 1.56, cou: 19, nue: true },
  "cerf-aux-bois-d-or": { x: 38, y: 34, g: 1.14, cou: 27 },
  "cerf-blanc": { x: 36, y: 37, g: 1.14, cou: 26 },
  "biche-blanche": { x: 36, y: 36, g: 1.14, cou: 24 },
  "loup-de-brume": { x: 36, y: 39, g: 1.25, cou: 22 },
  "loup-gris": { x: 38, y: 34, g: 1.1, cou: 28 },
  "ane-gris": { x: 37, y: 35, g: 1.1, cou: 27 },
  "vache-tachetee": { x: 41, y: 23, g: 0.87, cou: 34 },
  "taureau-noir-aux-cornes-de-bronze": { x: 42, y: 19, g: 0.8, cou: 31 },
  "bison-des-forets": { x: 44, y: 31, g: 1.09, cou: 41 },
  "sanglier-des-chenaies": { x: 36, y: 37, g: 1.2, cou: 20 },
  "canard-dore-couronne": { x: 42, y: 39, g: 1.14, cou: 34, nue: true },
};

interface Place {
  /** Cases de la carte par case de son dessin. */
  e: number;
  /** Son bord gauche. */
  x: number;
  /** De combien le Gaulois se pousse à droite. */
  gx: number;
  devant: boolean;
  /** Ses pattes au-dessus du sol ; sans elle, la hauteur de son dessin. */
  haut?: number;
  /** Les pieds du Gaulois au-dessus du sol. */
  sol?: number;
}
/** Les familiers dont la place est choisie à la main. */
export const PLACES: Readonly<Record<string, Place>> = {
  // En l'air
  vouivre: { e: 0.98, gx: 3, x: -28, haut: 19, devant: false },
  "mouette-rieuse": { e: 0.78, gx: 10, x: -24, haut: 16, devant: false },
  phenix: { e: 0.68, gx: 11, x: -28, haut: 25, devant: false },
  "carpe-doree": { e: 1.2, gx: -2, x: -28, haut: 0, devant: false },
  // Plus grands que lui
  "tortue-ile": { e: 0.95, gx: -7, x: -29, haut: -4, devant: false, sol: 20.5 },
  "golem-moussu": { e: 1.15, gx: 12, x: -27, devant: false },
  "ours-brun-dresse": { e: 0.82, gx: 12, x: -28, devant: false },
  "tortue-char": { e: 0.64, gx: 11, x: -25, devant: false },
  "catapulte-vivante": { e: 0.9, gx: 14, x: -29, devant: false },
  // Entiers à côté de lui
  "paon-blanc-en-roue": { e: 0.6, gx: 12, x: -27, devant: true },
  "belier-aux-cornes-d-or": { e: 0.66, gx: 11, x: -25, devant: true },
  "cochon-rose": { e: 0.64, gx: 11, x: -25, devant: true },
  blaireau: { e: 0.66, gx: 11, x: -25, devant: true },
  "renard-argente": { e: 0.62, gx: 11, x: -26, devant: true },
  "molosse-au-collier-de-bronze": { e: 0.66, gx: 11, x: -26, devant: true },
  "chevre-au-tambour": { e: 0.62, gx: 11, x: -25, devant: true },
  "castor-batisseur": { e: 0.86, gx: 10, x: -25, devant: true },
  "grand-duc": { e: 0.52, gx: 5, x: -22, devant: true },
  "loutre-de-riviere": { e: 0.55, gx: 4, x: -23, devant: true },
};

/** Où et comment un familier et son Gaulois se posent sur une carte. */
export interface PoseSurLaCarte {
  /** Cases de la carte par case du dessin du familier. */
  echelle: number;
  /** Ses pattes au-dessus du sol (en dessous pour la tortue-île, trop grande pour la carte). */
  lever: number;
  /** Son bord gauche, depuis le milieu de la carte. */
  gauche: number;
  /** Derrière le Gaulois, ou devant lui. */
  derriere: boolean;
  /** Le Gaulois est assis dessus : son dessin est alors celui de `monture.ts`. */
  monture: boolean;
  /** L'axe de son corps depuis le milieu de la carte, et le bas de son dessin au-dessus du sol. */
  decale: number;
  sol: number;
}

/**
 * La taille et la place d'un familier sur la carte ; `null` pour un dessin vide. `monter` à faux : une monture reste à côté
 * de lui (un Gaulois en buste).
 */
export function poseSurLaCarte(familier: Familier, { monter = true }: { monter?: boolean } = {}): PoseSurLaCarte | null {
  const cadre = cadreDuFamilier(familier);
  if (!cadre) return null;
  const largeur = cadre.droite - cadre.gauche + 1;
  const hauteur = cadre.bas - cadre.haut + 1;
  const auDessusDuSol = 63 - cadre.bas;
  const m = MONTURES[familier.id];
  if (m && monter) {
    const vol = auDessusDuSol > 0 ? 4 : 0;
    const dos = (cadre.bas + 1 - m.y) * m.g;
    const echelle = m.g * ECHELLE_DU_GAULOIS;
    const gauche = (-largeur * echelle) / 2;
    return { echelle, lever: vol, gauche, derriere: true, monture: true, decale: gauche + (m.x - cadre.gauche) * echelle, sol: vol + (dos - (64 - RANGEE_DE_L_ASSISE)) * ECHELLE_DU_GAULOIS };
  }
  const p = PLACES[familier.id];
  if (p) return { echelle: p.e, lever: p.haut ?? auDessusDuSol * p.e, gauche: p.x, derriere: !p.devant, monture: false, decale: p.gx, sol: p.sol ?? 0 };
  // Au même grain que lui, un petit reste lisible ; un plus grand rétrécit, sans que ses cases disparaissent.
  const petit = largeur * ECHELLE_DU_GAULOIS <= 19;
  const echelle = petit ? ECHELLE_DU_GAULOIS : Math.min(ECHELLE_DU_GAULOIS, Math.max(0.6, 36 / largeur));
  const grand = largeur * echelle > 26 || hauteur * echelle > 30;
  return {
    echelle,
    lever: auDessusDuSol * echelle,
    gauche: petit ? 23 - largeur * echelle : -23,
    derriere: !petit && hauteur * echelle > 28,
    monture: false,
    decale: petit ? -4 : grand ? 10 : 6,
    sol: 0,
  };
}

/** Le style d'un familier sur une carte (`.podium-carte-familier`, `04-poste.css`). */
export const styleDuFamilier = (f: PoseSurLaCarte & { largeur: number; hauteur: number }): string => `--fw:${f.largeur};--fh:${f.hauteur};--fe:${f.echelle.toFixed(3)};--lever:${f.lever.toFixed(2)};--fx:${f.gauche.toFixed(2)}`;

/** Le style du Gaulois sur sa carte (`.podium-carte-gaulois`) : seul, il est au milieu ; avec un familier, à sa place à côté ou dessus. */
export function styleDuGaulois(g: { largeur: number; hauteur: number; axe?: number }, echelle: number, f: PoseSurLaCarte | null | undefined): string {
  if (!f) return `--w:${g.largeur};--h:${g.hauteur};--e:${echelle.toFixed(3)}`;
  const e = f.monture ? ECHELLE_DU_GAULOIS : echelle;
  const decale = f.decale + (g.largeur / 2 - (g.axe ?? g.largeur / 2)) * e;
  return `--w:${g.largeur};--h:${g.hauteur};--e:${e.toFixed(3)};--decale:${decale.toFixed(2)};--sol:${f.sol.toFixed(2)}`;
}
