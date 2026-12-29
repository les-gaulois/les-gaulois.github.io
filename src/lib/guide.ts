/**
 * Le guide du clan (content/guide-clan/) : ses groupes et le gras de ses phrases. Il ne se lit plus que sur Discord, par la
 * commande /guide : sa page a été retirée le 29 décembre 2026, à la demande du pilote.
 */

/** Les groupes des chapitres, dans l'ordre où ils se lisent. */
export const GROUPES = [
  { id: "combat", nom: "Combat" },
  { id: "economie", nom: "Économie" },
  { id: "alliances", nom: "Alliances" },
  { id: "memo", nom: "Aide-mémoire" },
] as const;
export type GroupeId = (typeof GROUPES)[number]["id"];

export interface Morceau {
  texte: string;
  gras: boolean;
}

/** Les morceaux d'une phrase où `**…**` marque le gras. Rien d'autre du Markdown : le reste est du texte, écrit tel quel. */
export function morceauxGras(phrase: string): Morceau[] {
  return phrase
    .split("**")
    .map((texte, i) => ({ texte, gras: i % 2 === 1 }))
    .filter((m) => m.texte !== "");
}
