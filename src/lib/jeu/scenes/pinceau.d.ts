import type { Pinceau } from "./types";

/** Les deux outils du pinceau que les composants typés utilisent ; les scènes, en JavaScript, se servent des autres. */
export const lueurTramee: (x: Pinceau, cx: number, cy: number, r: number, c: string, force?: number, ap?: number) => void;
export const flamme: (x: Pinceau, cx: number, sol: number, w: number, h: number, t: number, g?: number) => void;
