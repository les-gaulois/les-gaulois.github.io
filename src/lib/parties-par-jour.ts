/**
 * La liste « Toutes les parties » de « Revoir une partie » : les parties du journal rangées par jour de Paris, et le plus utile
 * de chaque partie qui a son bilan. Des calculs purs : l'écran est `PartiesParJour.tsx`.
 */
import type { JournalRow } from "./journal";
import { scoresDuBilan, type GauloisDuBilan } from "./rejeu/bilan-ecran";
import { parisParts } from "./time";

export interface JourDeParties {
  /** AAAA-MM-JJ, à Paris. */
  jour: string;
  parties: JournalRow[];
  victoires: number;
}

/** Les parties par jour de Paris, dans l'ordre reçu (la plus récente d'abord). */
export function partiesParJour(rows: readonly JournalRow[]): JourDeParties[] {
  const jours: JourDeParties[] = [];
  for (const r of rows) {
    const jour = parisParts(r.at).date;
    let dernier = jours.at(-1);
    if (dernier?.jour !== jour) jours.push((dernier = { jour, parties: [], victoires: 0 }));
    dernier.parties.push(r);
    if (r.won) dernier.victoires++;
  }
  return jours;
}

/** Le jour de la semaine d'un jour AAAA-MM-JJ : 0 pour lundi, comme `WEEKDAYS_FR`. */
export const rangDansLaSemaine = (jour: string): number => (new Date(`${jour}T12:00:00.000Z`).getUTCDay() + 6) % 7;

/** Le score d'utilité le plus haut de la partie et qui l'a fait (plusieurs à égalité) ; `null` sans score, ou si l'un d'eux n'a pas de pseudo public (`enPartie` : le nom porté dans la partie, que cette liste ne publie pas). */
export function lePlusUtile(gaulois: readonly GauloisDuBilan[]): { noms: string[]; utilite: number } | null {
  const scores = scoresDuBilan(gaulois);
  const utilite = Math.max(-1, ...scores.map((s) => s.utilite ?? -1));
  if (utilite < 0) return null;
  const premiers = gaulois.filter((_, i) => scores[i]!.utilite === utilite);
  const noms = premiers.map((g) => (g.enPartie ? null : g.nom));
  return noms.every((n) => n !== null) ? { noms, utilite } : null;
}
