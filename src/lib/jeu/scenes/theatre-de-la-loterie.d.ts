import type { Outils, Pinceau } from "./types";

/** Le théâtre de la loterie, peint en cases ; `coups` : l'éclat de chaque gagnant, de 0 à 1. Rend de quoi peindre le clan, de dos, par-dessus. */
export const theatre: (x: Pinceau, W: number, H: number, t: number, sol: number, fond: Outils["fond"], passant: Outils["passant"], coups: readonly { X: number; Y: number; a: number; c: string }[]) => () => void;
