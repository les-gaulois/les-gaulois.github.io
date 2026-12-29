/**
 * Les cotes des paris de la semaine (29 décembre 2026, demande du pilote : « un joueur qui mise 1000 ne gagne pas plus que
 * quelqu'un qui mise 50 »). Le plus près gagne sa mise multipliée par sa cote, d'autant plus haute qu'il est près, sans
 * jamais dépasser la cagnotte (`settle_predictions`, migration 20261229000300, dès la semaine du 4 janvier 2027) ; ce qu'il ne prend pas est rendu aux autres au prorata de leur mise. Rien n'est créé.
 */
export const COTES = [
  { ecart: 0, fois: 10, mot: "Pile" },
  { ecart: 3, fois: 5, mot: "À 3 près" },
  { ecart: 10, fois: 3, mot: "À 10 près" },
  { ecart: Infinity, fois: 2, mot: "Plus loin" },
] as const;

export const coteDe = (ecart: number): number => COTES.find((c) => ecart <= c.ecart)!.fois;

/** Ce que rapporterait cette mise, seule au plus près : la cote, dans la limite de la cagnotte une fois la mise dedans. */
export const gainPossible = (mise: number, cagnotte: number, fois: number): number => Math.min(mise * fois, cagnotte + mise);

/** Partage `somme` au prorata des mises, en statères entiers : les restes vont aux plus grands, puis au premier posé. */
function auProrata(somme: number, mises: readonly number[]): number[] {
  const total = mises.reduce((a, b) => a + b, 0);
  if (total === 0) return mises.map(() => 0);
  const parts = mises.map((m) => Math.floor((somme * m) / total));
  const reste = somme - parts.reduce((a, b) => a + b, 0);
  mises
    .map((m, i) => ({ i, r: (somme * m) % total }))
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .slice(0, reste)
    .forEach(({ i }) => parts[i]!++);
  return parts;
}

/** Ce que chaque mise reçoit, dans l'ordre des paris posés. La somme versée est exactement la cagnotte. */
export function partageAvecCotes(paris: readonly { dit: number; mise: number }[], resultat: number): number[] {
  const ecarts = paris.map((p) => (p.mise > 0 ? Math.abs(p.dit - resultat) : Infinity));
  const mieux = Math.min(...ecarts);
  if (!Number.isFinite(mieux)) return paris.map(() => 0);
  const cagnotte = paris.reduce((a, p) => a + p.mise, 0);
  const pres = paris.map((p, i) => (ecarts[i] === mieux ? p.mise : 0));
  const loin = paris.map((p, i) => (ecarts[i] === mieux ? 0 : p.mise));
  const gagne = Math.min(cagnotte, pres.reduce((a, b) => a + b, 0) * coteDe(mieux));
  const [a, b] = [auProrata(gagne, pres), auProrata(cagnotte - gagne, loin)];
  return paris.map((_, i) => a[i]! + b[i]!);
}
