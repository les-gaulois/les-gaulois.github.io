/**
 * Les chiffres de « Progression » (maquette validée par le pilote le 29 décembre 2026) : les parties d'une période en jours finis,
 * comparées à la période d'avant de même longueur, et les barres du graphique. Rien n'est lissé ni estimé.
 */
import type { DayStat, RangeKey } from "./sessions";
import { winRate } from "./stats";

export interface Totaux {
  parties: number;
  victoires: number;
  taux: number | null;
}
export interface BilanDeLaPeriode extends Totaux {
  jours: DayStat[];
  /** La période d'avant, de même longueur. `null` : pas assez de jours, ou toute l'histoire du clan. */
  avant: Totaux | null;
  meilleur: DayStat | null;
}

const totaux = (jours: readonly DayStat[]): Totaux => {
  const parties = jours.reduce((n, j) => n + j.games, 0);
  const victoires = jours.reduce((n, j) => n + j.wins, 0);
  return { parties, victoires, taux: winRate(victoires, parties) };
};

/** Le jour en cours n'y est pas : à moitié joué, il fausserait la comparaison. */
export function bilanDeLaPeriode(tous: readonly DayStat[], periode: RangeKey): BilanDeLaPeriode {
  const finis = tous.filter((j) => !j.partial);
  const n = periode === "all" ? finis.length : Number(periode);
  const jours = finis.slice(-n);
  const avant = periode === "all" || finis.length < 2 * n ? null : totaux(finis.slice(-2 * n, -n));
  const meilleur = jours.reduce<DayStat | null>((m, j) => (j.wins > (m?.wins ?? 0) ? j : m), null);
  return { jours, ...totaux(jours), avant, meilleur };
}

export interface Barre {
  cle: string;
  date: string;
  wins: number;
  losses: number;
}
/** Une barre par jour, ou une par mois pour toute l'histoire du clan. */
export function barres(jours: readonly DayStat[], periode: RangeKey): Barre[] {
  if (periode !== "all") return jours.map((j) => ({ cle: j.date, date: j.date, wins: j.wins, losses: j.losses }));
  const mois = new Map<string, Barre>();
  for (const j of jours) {
    const cle = j.date.slice(0, 7);
    const b = mois.get(cle) ?? { cle, date: `${cle}-01`, wins: 0, losses: 0 };
    b.wins += j.wins;
    b.losses += j.losses;
    mois.set(cle, b);
  }
  return [...mois.values()];
}
