import type { Tenue } from "../../gaulois";

/** Les types des scènes de « Mon Gaulois » : les outils de dessin qu'elles se partagent, et la salle du casino. */
export type Pinceau = CanvasRenderingContext2D;
export type Scene = (x: Pinceau, W: number, H: number, t: number) => void;
export interface Sortie {
  n: number;
  rarete: string;
  u: number;
  so: number;
  t: number;
}
export interface Outils {
  rayons: (x: Pinceau, cx: number, cy: number, r: number, t: number, col: string, a?: number, n?: number) => void;
  anneau: (x: Pinceau, t: number, cx: number, cy: number, r: number, col: string, d?: number) => void;
  borne: (x: Pinceau, X: number, y: number, no: number, ok: boolean, d: number) => void;
  fond: (nom: string) => HTMLImageElement;
  medaille: (rang: number) => HTMLCanvasElement;
  billet: () => HTMLCanvasElement;
  ticket: () => HTMLCanvasElement;
  socle: (rang: number, l: number, h: number) => HTMLCanvasElement;
  COUL: Record<string, string>;
  passant: (i: number) => HTMLCanvasElement;
  /** La tenue de ce passant. */
  habit: (i: number) => Tenue;
  spr: (x: Pinceau, s: HTMLCanvasElement, cx: number, by: number, o?: Record<string, unknown>) => void;
  lueur: (x: Pinceau, cx: number, cy: number, r: number, col: string, a?: number) => void;
  ombre: (x: Pinceau, cx: number, y: number, w: number, a?: number) => void;
  marcher: (x: Pinceau, s: HTMLCanvasElement, cx: number, by: number, p: number, o?: Record<string, unknown>) => void;
  gerbe: (x: Pinceau, t: number, cx: number, cy: number, o?: Record<string, unknown>) => void;
  piece: () => HTMLCanvasElement;
  rn: (i: number) => number;
  vetement: (emplacement: string, id: string) => HTMLCanvasElement;
  forgeronDe: (t: Tenue) => unknown;
  frapper: (x: Pinceau, f: unknown, gx: number, sol: number, q: number, t: number, k?: number) => void;
}
/** L'objet que la forge vient de faire : sa place dans la scène, de 0 à 1. */
export interface SortieDeForge {
  objet: [emplacement: string, id: string];
  rarete: string;
  u: number;
  so: number;
  t: number;
  X: number;
  Y: number;
}
export type LesScenes = Record<string, Scene> & { G2: Outils; sortie?: (o: Sortie | null) => void; sortieDeForge?: (o: SortieDeForge | null) => void };
/** Une station du casino : sa toile, sa gauche, le temps, les outils de `casino-vue.js`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type StationDuCasino = (x: Pinceau, X: number, t: number, a: any) => void;
export interface LaSalleDuCasino {
  taille: (w: number, h: number, v: number, vu?: number) => void;
  /** Les stations d'après les quatre premières. */
  plus: (l: readonly StationDuCasino[]) => void;
  dessiner: (x: Pinceau, cam: number, t: number, scene?: StationDuCasino) => void;
}
