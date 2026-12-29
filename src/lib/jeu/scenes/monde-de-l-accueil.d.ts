import type { Pinceau } from "./types";

export type Anime = (x: Pinceau, t: number) => void;
export const parade: (W: number, H: number, sols: readonly number[]) => Anime;
export const arene: (W: number, H: number, titre: number, sol: number, passant: (i: number) => HTMLCanvasElement) => Anime;
export const pierreDeMarche: (gamme: "or" | "bleu" | "rouge" | "sable" | "pierre") => HTMLCanvasElement;
export const cour: (W: number, H: number, sol: number, places: readonly (readonly [x: number, gamme: string])[]) => Anime;
/** Sans `passant`, personne n'y marche. */
export const village: (W: number, H: number, ecrans: number, passant?: (i: number) => HTMLCanvasElement) => (x: Pinceau, t: number, cam: number, allure: number) => void;
