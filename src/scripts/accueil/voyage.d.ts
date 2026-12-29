import type { DonneesDuVoyage } from "../../lib/accueil-voyage";
import type { FondDuJeu } from "../../lib/jeu/fonds-du-jeu";

type Pinceau = CanvasRenderingContext2D;
export interface Voyage {
  passage: (x: Pinceau, n: number, k: number, W: number, H: number) => void;
  bord: (k: number, W: number) => number;
  scenes: Record<string, (x: Pinceau, W: number, H: number, t: number, avancee: number | null) => void>;
  paysage: (x: Pinceau, W: number, H: number, t: number, fond: number, nuit: boolean) => void;
  mat: (x: Pinceau, W: number, H: number, t: number, groupe: number) => void;
  fixer: (fige: boolean) => void;
}
export function creerVoyage(d: DonneesDuVoyage, outils: unknown, fonds: Record<number, FondDuJeu>): Voyage;
