/**
 * Les cotes des paris de la semaine. Dès la semaine du 11 janvier 2027 (demande du pilote du 2 janvier), le jeu paie chaque
 * mise seule, sur son propre écart au résultat (`settle_predictions`, migration 20270102000100) : il crée des statères pour qui
 * vise juste et en retire à qui est loin. La mise reste bornée par le serveur (`PREDICTION_STAKE_MAX`).
 */
export const COTES = [
  { ecart: 0, fois: 10, mot: "Pile" },
  { ecart: 3, fois: 5, mot: "À 3 près" },
  { ecart: 5, fois: 3, mot: "À 5 près" },
  { ecart: 10, fois: 1.5, mot: "À 10 près" },
  { ecart: Infinity, fois: 0.6, mot: "Plus loin" },
] as const;

/** La première semaine payée par le jeu, la même que `internal.prediction_jeu_paie_depuis`. */
export const JEU_PAIE_DEPUIS = "2027-01-11";
export const jeuPaie = (semaine: string): boolean => semaine >= JEU_PAIE_DEPUIS;

/** Ce que le jeu verse pour cette mise, à cette cote : compté en dixièmes, arrondi au statère du dessous, comme au serveur. */
export const gainALaCote = (mise: number, fois: number): number => Math.floor((mise * Math.round(fois * 10)) / 10);

/** Ce que reçoit une mise selon son écart au résultat : `internal.prediction_gain`. */
export const gainDuPari = (mise: number, ecart: number): number => gainALaCote(mise, COTES.find((c) => ecart <= c.ecart)!.fois);

/**
 * La semaine du 4 janvier 2027, la seule de cette règle (migration 20261229000400) : le plus près gagne sa mise multipliée par
 * sa cote, sans jamais dépasser la cagnotte ; ce qu'il ne prend pas est rendu aux autres au prorata de leur mise. Ses paris
 * étaient déjà posés quand la règle a changé : elle la garde.
 */
export const COTES_DE_LA_CAGNOTTE = [
  { ecart: 0, fois: 10, mot: "Pile" },
  { ecart: 3, fois: 5, mot: "À 3 près" },
  { ecart: 10, fois: 3, mot: "À 10 près" },
  { ecart: Infinity, fois: 2, mot: "Plus loin" },
] as const;

export const coteDe = (ecart: number): number => COTES_DE_LA_CAGNOTTE.find((c) => ecart <= c.ecart)!.fois;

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

/** Ce que chaque mise reçoit la semaine du 4 janvier, dans l'ordre des paris posés. La somme versée est exactement la cagnotte. */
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
