/**
 * Les points qu'un membre a rapportés au clan (idée d'un membre retenue au conseil du clan, faite à la demande du pilote le
 * 29 novembre 2026 : « pouvoir voir quelque part le nombre de pts que l'on a personnellement rapporté au clan »).
 *
 * D'où viennent les nombres, sans rien estimer :
 *   - ses parties sous le tag, celles de sa liste officielle (`/public/player/:id/sessions`, lue pour les podiums :
 *     `podiums.ts`, `rangeesDuMembre`), jusqu'où les sessions du clan sont relevées sans trou ;
 *   - pour chacune, le `score` de la session du clan : les points que la partie a rapportés au clan, ceux de l'image de la
 *     victoire sur Discord et des statères (`stateres.ts`).
 * La règle est celle des statères, « entiers à chacun » : chaque Gaulois compte tous les points de la partie, sans partage,
 * et une partie qui fait perdre des points ne retire rien. Une différence, rare : une partie de sa liste où le membre n'est
 * jamais apparu sur la carte compte ici, alors qu'elle ne donne pas de statères (il faut des stats dans la partie pour en
 * recevoir). Le total se compte depuis sa première partie lue : ce n'est donc pas celui de toutes ses parties, et l'écran
 * dit depuis quel jour. Les points sont en centièmes, comme le jeu
 * les donne : le total se fait en centièmes entiers, sans erreur d'arrondi.
 */
import { rangeesDuMembre } from "./podiums";
import type { StoredMemberResult, StoredSession } from "./schemas";

export interface PointsDuMembre {
  /** Les points rapportés au clan, en centièmes arrondis : 12.34. */
  points: number;
  /** Les parties qui en ont rapporté. */
  parties: number;
  /** Le début de sa première partie lue : le total se compte depuis ce jour. */
  luesDepuis: string;
}

/**
 * Les points rapportés au clan par les parties d'un membre. `null` : ses parties ne sont pas lues, ou les sessions du clan
 * ne sont pas relevées (pas de données, ce n'est pas zéro).
 */
export function pointsDuMembre(entry: StoredMemberResult | undefined, byId: ReadonlyMap<string, Pick<StoredSession, "score">>, coveredUntil: string | null): PointsDuMembre | null {
  if (!entry || coveredUntil === null) return null;
  const rangees = rangeesDuMembre(entry, coveredUntil);
  const premiere = rangees[0];
  if (!premiere) return null;
  let centiemes = 0;
  let parties = 0;
  for (const [gameId] of rangees) {
    const score = byId.get(gameId)?.score;
    if (score === undefined || !Number.isFinite(score) || score <= 0) continue;
    centiemes += Math.round(score * 100);
    parties++;
  }
  return { points: centiemes / 100, parties, luesDepuis: premiere[1] };
}

/** « 1,5 point », « 12,34 points » : comme l'image de la victoire, un pluriel à partir de 2. */
export const pointsEnMots = (points: number, fmt: (n: number) => string) => `${fmt(points)} ${points >= 2 ? "points" : "point"}`;
