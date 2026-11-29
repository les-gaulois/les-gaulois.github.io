/**
 * La géométrie de la planche de « La main de Gaulois », reprise telle quelle de la maquette jouable v21 validée par le pilote
 * (28 novembre 2026) : la planche fait 634 cases sur 324, un emplacement 52 sur 73, une case vaut 2 pixels avant l'échelle ;
 * le front passe à la rangée 109. Le dessin qui s'y pose est l'arène de la grande porte (`arene.ts`, 29 novembre 2026), à
 * la place de la carte du front peinte en parchemin.
 */
export const BW = 634;
export const BH = 324;
export const SW = 52;
export const SH = 73;
export const U = 2;
export const FRONT_Y = 109;

export interface Zone {
  x: number;
  y: number;
}
interface Tapis extends Zone {
  l: number;
  h: number;
}
const rangee = (y: number): Zone[] => Array.from({ length: 6 }, (_, i) => ({ x: 141 + i * 60, y }));
/** Les places de chaque camp : la pose (6, la dernière pour le renfort), la pioche, la défausse, le camp, le Gaulois ; ma main et le panneau. */
export const Z = {
  machine: { pose: rangee(16), pioche: { x: 75, y: 16 }, defausse: { x: 15, y: 16 }, tapis: { x: 133, y: 9, l: 368, h: 88 } as Tapis, joueur: { x: 507, y: 16 } },
  moi: { pose: rangee(124), pioche: { x: 507, y: 124 }, defausse: { x: 567, y: 124 }, tapis: { x: 133, y: 117, l: 368, h: 88 } as Tapis, joueur: { x: 15, y: 124 }, main: { x: 166, y: 214 }, hud: { x: 11, y: 207 } },
} as const;
