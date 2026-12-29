/**
 * « Plus on est de Gaulois, plus on gagne » sur Rejoindre : pour un groupe de 1 à 8 Gaulois, la ligne de `groupStats`
 * (src/lib/sessions.ts) qui le compte, avec ses mots. Une taille sans assez de parties n'y est pas.
 */
import type { GroupSizeStat, GroupStats } from "./sessions";

const TAILLES: Readonly<Record<string, { de: number; a: number; mot: string }>> = {
  "Seul sous le tag": { de: 1, a: 1, mot: "Seul sous le tag" },
  "2 joueurs du clan": { de: 2, a: 2, mot: "À 2 Gaulois" },
  "3 joueurs du clan": { de: 3, a: 3, mot: "À 3 Gaulois" },
  "4 joueurs du clan": { de: 4, a: 4, mot: "À 4 Gaulois" },
  "5 à 7 joueurs du clan": { de: 5, a: 7, mot: "De 5 à 7 Gaulois" },
  "8 joueurs du clan ou plus": { de: 8, a: 8, mot: "À 8 Gaulois ou plus" },
};

export interface TailleDeRejoindre extends GroupSizeStat {
  /** De combien à combien de Gaulois ; 8 vaut « 8 et plus ». */
  de: number;
  a: number;
  mot: string;
}

export const taillesDeRejoindre = (g: GroupStats | null): TailleDeRejoindre[] => (g?.sizes ?? []).flatMap((z) => (TAILLES[z.label] ? [{ ...z, ...TAILLES[z.label]! }] : []));
