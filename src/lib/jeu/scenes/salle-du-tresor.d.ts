import type { Pinceau } from "./types";

/** La salle du trésor, peinte en cases ; `objet` donne le dessin posé dans la niche `n`. */
export const salleDuTresor: (x: Pinceau, W: number, H: number, t: number, sol: number, objet: (n: number) => HTMLCanvasElement) => void;
