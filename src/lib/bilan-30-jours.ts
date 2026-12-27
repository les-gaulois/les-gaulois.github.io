/**
 * Les points de chaque Gaulois d'une partie sur les 30 jours d'avant, pour l'image d'une victoire (demande du pilote, 26 décembre
 * 2026 : « mettre les stats de point comme sur le tracker défaites »).
 *
 * D'où viennent les nombres, sans rien estimer :
 *   - les parties sous le tag de sa liste officielle (`/public/player/:id/sessions`), les lignes de `stats.team` (`teamRowsOf`) ;
 *   - pour chacune, le `score` de la session du clan : les points gagnés ou perdus par le clan dans la partie, entiers à chacun de
 *     ses Gaulois, sans partage. Une partie sans session du clan, ou seul contre des robots, ne compte pas ;
 *   - la partie de l'image comprise, la dernière.
 * Les points sont comptés en centièmes entiers. Seuls les membres au pseudo public ont un bilan : un membre anonyme est nommé
 * sur l'image comme dans la partie, et le panneau dit qu'il n'a pas de pseudo public à la place de ses points. Une liste qui ne se lit pas en entier ne donne pas de bilan
 * (pas de données, ce n'est pas zéro).
 */
import type { ApiClient } from "./pipeline";
import { teamRowsOf } from "./podiums";
import { ApiPlayerSessions, type ApiPlayerSession, type StoredSession } from "./schemas";

export const JOURS_DU_BILAN = 30;
const PERIODE_MS = JOURS_DU_BILAN * 86_400_000;
/** 100 parties par page, tous modes confondus : au-delà, un joueur n'a pas de bilan plutôt qu'un bilan coupé. */
const PAGES_MAX = 12;

export interface Bilan30Jours {
  victoires: number;
  defaites: number;
  /** En points, au centième. */
  gagnes: number;
  /** Négatif ou nul. */
  perdus: number;
  total: number;
}

type Session = Pick<StoredSession, "gameId" | "gameStart" | "score" | "hasWon" | "totalPlayerCount">;

/** Le bilan d'un joueur jusqu'à `partie`, comprise, d'après sa liste officielle et les sessions du clan. */
export function bilan30Jours(liste: readonly ApiPlayerSession[], sessions: ReadonlyMap<string, Session>, partie: Session, tag: string): Bilan30Jours {
  const depuis = new Date(Date.parse(partie.gameStart) - PERIODE_MS).toISOString();
  const parties = new Map<string, boolean>();
  for (const [id, debut, gagnee] of teamRowsOf(liste, tag, depuis)) if (debut <= partie.gameStart) parties.set(id, gagnee === 1);
  // La partie de l'image vient de finir : sa liste officielle peut ne pas encore la donner.
  parties.set(partie.gameId, partie.hasWon);
  const b = { victoires: 0, defaites: 0, gagnes: 0, perdus: 0 };
  for (const [id, gagnee] of parties) {
    const session = id === partie.gameId ? partie : sessions.get(id);
    if (!session || session.totalPlayerCount < 2) continue;
    if (gagnee) b.victoires++;
    else b.defaites++;
    const centiemes = Math.round(session.score * 100);
    if (gagnee && centiemes > 0) b.gagnes += centiemes;
    else if (centiemes < 0) b.perdus += centiemes;
  }
  return { ...b, gagnes: b.gagnes / 100, perdus: b.perdus / 100, total: (b.gagnes + b.perdus) / 100 };
}

/** La liste officielle des parties d'un joueur jusqu'à `depuis`, ou `null` si elle ne se lit pas jusque-là avant `jusqua`. Ne lève jamais. */
export async function lireListeOfficielle(api: Pick<ApiClient, "get">, id: string, depuis: string, jusqua: number): Promise<ApiPlayerSession[] | null> {
  const liste: ApiPlayerSession[] = [];
  let curseur: string | null = null;
  try {
    for (let page = 0; page < PAGES_MAX && Date.now() < jusqua; page++) {
      const lue: { results: ApiPlayerSession[]; nextCursor?: string | null } = await api.get(`/player/${encodeURIComponent(id)}/sessions${curseur ? `?cursor=${encodeURIComponent(curseur)}` : ""}`, ApiPlayerSessions);
      liste.push(...lue.results);
      curseur = lue.nextCursor ?? null;
      if (curseur === null || (lue.results.at(-1)?.gameStart ?? "") < depuis) return liste;
    }
  } catch {
    // Le message de l'erreur porte l'identifiant du joueur : il n'est pas repris.
  }
  return null;
}

export interface LectureDesBilans {
  api: Pick<ApiClient, "get">;
  sessions: ReadonlyMap<string, Session>;
  tag: string;
  /** L'heure après laquelle plus aucune page n'est demandée : une victoire n'attend pas les bilans. */
  jusqua: number;
  log?: (ligne: string) => void;
}

/**
 * Les bilans des joueurs d'une partie, par identifiant public. Ne lève jamais : un joueur illisible est seulement absent. Le
 * journal de l'Action est public : il ne dit que leur nombre.
 */
export async function lireBilans30Jours(ids: readonly string[], partie: Session, { api, sessions, tag, jusqua, log = console.log }: LectureDesBilans): Promise<Map<string, Bilan30Jours>> {
  const depuis = new Date(Date.parse(partie.gameStart) - PERIODE_MS).toISOString();
  const lire = async (id: string): Promise<[string, Bilan30Jours] | null> => {
    const liste = await lireListeOfficielle(api, id, depuis, jusqua);
    return liste && [id, bilan30Jours(liste, sessions, partie, tag)];
  };
  // Un joueur à la fois ne laisserait pas le temps aux grandes équipes ; trois restent loin de la limite de l'API.
  const file = [...new Set(ids)];
  const lus: [string, Bilan30Jours][] = [];
  const total = file.length;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let id = file.shift(); id !== undefined; id = file.shift()) {
        const lu = await lire(id);
        if (lu) lus.push(lu);
      }
    }),
  );
  if (lus.length < total) log(`Victoires : bilan des 30 jours illisible pour ${total - lus.length} Gaulois sur ${total}, l'image part sans.`);
  return new Map(lus);
}
