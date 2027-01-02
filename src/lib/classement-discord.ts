/**
 * Ce que le site donne au classement du salon « classement » de Discord (docs/direction/21-5-le-classement-sur-discord.md),
 * publié dans `/classement.json` (`src/pages/classement.json.ts`) et relu par la fonction `code-discord` (`parseClassement`
 * de `classement.ts`) :
 *
 *   - les membres au pseudo public, avec l'identifiant de leur fiche : rien que `/fiches.json` ne dise déjà, et jamais un
 *     anonyme ;
 *   - pour chacun, les points qu'il a rapportés au clan avant `avant`, selon la règle de sa fiche (`points-du-membre.ts`).
 *
 * Le reste vient du serveur : les parties de ce mois-ci et du mois d'avant y sont notées toutes les cinq minutes, avec leurs
 * Gaulois (`stateres-releve.ts`). La liste des parties d'un membre, elle, ne se relit ici qu'une fois par jour : « Aujourd'hui »
 * n'y montrerait que le matin. `avant` coupe donc entre les deux, au premier jour d'un mois, sans trou ni partie comptée deux fois.
 */
import { createHash } from "node:crypto";
import { pointsDuMembre } from "./points-du-membre";
import type { StoredMemberResult, StoredMemberResults, StoredMembers, StoredSession } from "./schemas";
import { addDays, parisParts, parisStartOf } from "./time";

const JOUR_MS = 86_400_000;

export interface ClassementPublie {
  /** Change avec le contenu, et seulement avec lui. */
  v: string;
  /** Le début de la première partie lue : « toujours » se compte depuis ce jour. */
  depuis: string;
  /** Les points ci-dessous s'arrêtent là ; ceux d'après sont au serveur. Un premier du mois, minuit à Paris. */
  avant: string;
  /** Les membres dont les parties d'avant `avant` ne sont pas encore toutes lues : leur total va monter. */
  aLire: number;
  /** [identifiant de la fiche, pseudo, points en centièmes], dans l'ordre des pseudos. */
  joueurs: [id: string, pseudo: string, centiemes: number][];
}

/** La coupure : le premier du mois de la veille de la lecture. Le premier du mois, la veille au soir se joue peut-être encore. */
export function coupure(lu: number): string {
  const veille = addDays(parisParts(new Date(lu)).date, -1);
  return parisStartOf(`${veille.slice(0, 7)}-01`);
}

/** Toutes ses parties d'avant la coupure sont-elles lues ? `parties` : leur nombre selon la liste des membres. */
const toutLu = (e: StoredMemberResult | undefined, parties: number, avant: string): boolean =>
  parties === 0 || (e !== undefined && e.older === null && (e.seen === parties || Date.parse(e.readAt) >= Date.parse(avant) + JOUR_MS));

/** `null` : rien de lu. Pas de données, ce n'est pas un classement vide. */
export function classementPublie(o: { membres: StoredMembers | null; resultats: StoredMemberResults; sessions: ReadonlyMap<string, Pick<StoredSession, "score">>; coveredUntil: string | null }): ClassementPublie | null {
  if (!o.membres || o.coveredUntil === null) return null;
  const avant = coupure(Math.min(Date.parse(o.membres.fetchedAt), Date.parse(o.coveredUntil)));
  const dernierInstant = new Date(Date.parse(avant) - 1).toISOString();
  let depuis: string | null = null;
  let aLire = 0;
  const joueurs: ClassementPublie["joueurs"] = [];
  for (const m of o.membres.members) {
    if (!m.username || !m.publicId) continue;
    const entree = o.resultats[m.publicId];
    const p = pointsDuMembre(entree, o.sessions, dernierInstant);
    if (p && (depuis === null || p.luesDepuis < depuis)) depuis = p.luesDepuis;
    if (!toutLu(entree, m.team ? m.team.wins + m.team.losses : 0, avant)) aLire++;
    joueurs.push([m.publicId, m.username, Math.round((p?.points ?? 0) * 100)]);
  }
  if (depuis === null) return null;
  joueurs.sort((a, b) => a[1].localeCompare(b[1], "fr") || (a[0] < b[0] ? -1 : 1));
  const contenu = { depuis, avant, aLire, joueurs };
  return { v: createHash("sha256").update(JSON.stringify(contenu)).digest("hex").slice(0, 12), ...contenu };
}
