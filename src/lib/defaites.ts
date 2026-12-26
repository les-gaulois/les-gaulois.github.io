/**
 * Les défaites du clan sur Discord, pour l'équipe gauloise seulement (demande du pilote, 26 décembre 2026 : « uniquement visible
 * par le staff », « comme le tracker victoire », GIF validé le même jour) : quelles défaites partent, qui y jouait, et les
 * points de chacun sur 30 jours. Le dessin est dans `defaite-affiche.ts`, l'envoi dans `scripts/envoyer-defaites.ts`.
 *
 * - Le salon n'a ni secret ni repli (`salon-lien.ts`) : sans lien réglé dans la Direction, rien n'est lu, noté ni envoyé.
 * - Les points : le score de la session du clan, positif quand la partie est gagnée, négatif quand elle est perdue. Chaque
 *   Gaulois présent porte le montant entier, comme pour les points rapportés au clan. Quand lui a perdu mais que d'autres
 *   Gaulois de la partie ont gagné, elle compte comme une défaite, sans point gagné ni perdu.
 * - Les parties d'un Gaulois : sa liste officielle (`/public/player/:id/sessions`), réduite aux parties d'équipe publiques, hors
 *   classé, jouées sous le tag du clan et connues des sessions du clan. Une liste qui ne se lit pas jusqu'à 30 jours ne donne
 *   aucun bilan : jamais un bilan partiel.
 * - Seuls les membres du clan sont nommés, sous leur nom dans la partie : un porteur du tag hors du clan est seulement compté
 *   dans la partie. Le journal de l'Action, public, n'écrit ni nom ni identifiant de joueur.
 * - Le score est un constat, pas un verdict : l'image n'écrit jamais qu'un joueur est à exclure.
 */
import { z } from "zod";
import type { ApiClient } from "./pipeline";
import { ApiPlayerSessions, type ApiPlayerSession, type ApiVictoryGame, type StoredMembers, type StoredSession } from "./schemas";
import { mergeSessions } from "./sessions";
import { crewName, FORGET_MS, PAUSE_MS, toVerify, victoryOf, WINDOW_MS, type Victory } from "./victoires";

export const JOURS_DU_BILAN = 30;
const MS_DU_BILAN = JOURS_DU_BILAN * 86_400_000;
/** Cent parties par page : un joueur en fait rarement plus de deux mille en trente jours. */
const PAGES_MAX = 20;
/** Au plus tant de défaites par passage, une vingtaine par jour : le reste part au passage suivant. */
export const DEFAITES_PAR_PASSAGE = 5;

/** Les défaites déjà passées : [partie, début]. Gardées dans le cache du workflow, oubliées au bout de `FORGET_MS`. */
export const EtatDefaites = z.object({ done: z.array(z.tuple([z.string().min(1), z.iso.datetime()])) });
export type EtatDefaites = z.infer<typeof EtatDefaites>;
export const FICHIER_ETAT = ".cache/defaites-envoi.json";

/** Une défaite à annoncer : perdue, et pas seul contre des robots. */
export const estDefaite = (s: StoredSession) => !s.hasWon && s.totalPlayerCount >= 2;

const age = (debut: string, now: Date) => now.getTime() - Date.parse(debut);

/** Les défaites qu'un passage annoncera, la plus ancienne d'abord. Aucune sans état : le premier passage ne fait que noter. */
export function defaitesAAnnoncer(etat: EtatDefaites | null, sessions: readonly StoredSession[] | null, now: Date): StoredSession[] {
  if (!etat || !sessions) return [];
  const vues = new Set(etat.done.map(([id]) => id));
  return mergeSessions([], sessions.filter((s) => estDefaite(s) && !vues.has(s.gameId) && age(s.gameStart, now) <= WINDOW_MS))
    .sort((a, b) => a.gameStart.localeCompare(b.gameStart) || a.gameId.localeCompare(b.gameId))
    .slice(0, DEFAITES_PAR_PASSAGE);
}

/* ---------- Le bilan d'un Gaulois ---------- */

/** En centièmes de point : des nombres entiers, sans erreur d'arrondi. */
export interface Bilan {
  victoires: number;
  defaites: number;
  gagnes: number;
  perdus: number;
}
export const totalDuBilan = (b: Bilan) => b.gagnes + b.perdus;

/**
 * Le bilan d'un Gaulois sur les 30 jours qui finissent avec cette défaite, elle comprise : sa liste officielle peut ne pas
 * encore la donner. `lignes` : toute sa liste sur la période.
 */
export function bilanDe(lignes: readonly ApiPlayerSession[], sessions: ReadonlyMap<string, StoredSession>, defaite: StoredSession, tag: string): Bilan {
  const fin = Date.parse(defaite.gameStart);
  const bilan: Bilan = { victoires: 0, defaites: 1, gagnes: 0, perdus: Math.min(0, Math.round(defaite.score * 100)) };
  const vues = new Set([defaite.gameId]);
  for (const l of lignes) {
    const session = sessions.get(l.gameId);
    const debut = Date.parse(l.gameStart);
    if (!session || vues.has(l.gameId) || session.totalPlayerCount < 2 || debut > fin || debut < fin - MS_DU_BILAN) continue;
    if (l.clanTag !== tag || l.gameType !== "Public" || l.gameMode !== "Team" || (l.gameRankedType ?? "unranked") !== "unranked" || typeof l.hasWon !== "boolean") continue;
    vues.add(l.gameId);
    const points = Math.round(session.score * 100);
    if (l.hasWon) {
      bilan.victoires++;
      bilan.gagnes += Math.max(0, points);
    } else {
      bilan.defaites++;
      bilan.perdus += Math.min(0, points);
    }
  }
  return bilan;
}

/** La liste officielle d'un joueur, de la plus récente jusqu'à `depuis`. Lève une erreur si elle ne se lit pas jusque-là. */
export async function lireParties(api: Pick<ApiClient, "get">, id: string, depuis: number): Promise<ApiPlayerSession[]> {
  const lignes: ApiPlayerSession[] = [];
  let suite: string | null = null;
  try {
    for (let page = 0; page < PAGES_MAX; page++) {
      const lue: z.output<typeof ApiPlayerSessions> = await api.get(`/player/${encodeURIComponent(id)}/sessions${suite ? `?cursor=${encodeURIComponent(suite)}` : ""}`, ApiPlayerSessions);
      lignes.push(...lue.results);
      suite = lue.nextCursor ?? null;
      const derniere = lue.results.at(-1);
      if (!suite || !derniere || Date.parse(derniere.gameStart) < depuis) return lignes;
    }
  } catch {
    // Le message de l'API contient l'identifiant du joueur : il ne sort pas d'ici.
  }
  throw new Error("liste des parties d'un joueur illisible");
}

/* ---------- La défaite ---------- */

export interface GauloisEnDefaite {
  /** Le nom porté dans la partie. */
  nom: string;
  /** Son identifiant dans la partie, pour son territoire. Jamais écrit. */
  client: string | null;
  /** L'identifiant public d'un membre avec pseudo, pour son Gaulois du village. `null` : pas de Gaulois. */
  id: string | null;
  /** `null` : sa liste de parties ne se lit pas. */
  bilan: Bilan | null;
}
export interface Defaite extends Omit<Victory, "points"> {
  /** Les points perdus, en centièmes : zéro ou moins. */
  perdus: number;
  /** Du total le plus bas au plus haut, puis ceux sans bilan. */
  joueurs: GauloisEnDefaite[];
}

export async function defaiteDe(
  session: StoredSession,
  game: ApiVictoryGame,
  members: StoredMembers | null,
  tag: string,
  confirmes: ReadonlySet<string>,
  official: readonly string[],
  bilan: (id: string) => Promise<Bilan | null>,
): Promise<Defaite> {
  const v: Omit<Victory, "points"> & { points?: unknown } = { ...victoryOf(session, game, members, tag, confirmes, official) };
  delete v.points;
  const siens = new Set(v.clients ?? []);
  const nommes = new Set(v.crew.flatMap((p) => (p.id ? [p.id] : [])));
  const joueurs: GauloisEnDefaite[] = [];
  const vus = new Set<string>();
  for (const p of game.info.players) {
    if (!p.publicID || !p.clientID || !siens.has(p.clientID) || vus.has(p.publicID)) continue;
    vus.add(p.publicID);
    joueurs.push({ nom: crewName(p.username) || "Gaulois sans nom", client: p.clientID, id: nommes.has(p.publicID) ? p.publicID : null, bilan: await bilan(p.publicID) });
  }
  const rang = (j: GauloisEnDefaite) => (j.bilan ? totalDuBilan(j.bilan) : Infinity);
  joueurs.sort((a, b) => (rang(a) === rang(b) ? a.nom.localeCompare(b.nom, "fr") : rang(a) - rang(b)));
  return { ...v, perdus: Math.min(0, Math.round(session.score * 100)), joueurs };
}

/* ---------- Un passage ---------- */

export interface PassageDefaites {
  etat: EtatDefaites | null;
  sessions: readonly StoredSession[] | null;
  members: StoredMembers | null;
  tag: string;
  official: readonly string[];
  now: Date;
  lirePartie: (id: string) => Promise<ApiVictoryGame>;
  estMembre: (id: string) => Promise<boolean>;
  /** La liste officielle d'un joueur, jusqu'à `depuis`. */
  lireParties: (id: string, depuis: number) => Promise<ApiPlayerSession[]>;
  envoyer: (defaite: Defaite) => Promise<boolean>;
  pause: (ms: number) => Promise<void>;
  /** Après chaque message accepté : un passage coupé en route ne renvoie pas ce qui est parti. */
  noter: (etat: EtatDefaites) => void;
  /** Le rejeu n'a pas encore vu la partie : elle attend le passage suivant. */
  attend: (id: string, fin: number) => boolean;
  log: (ligne: string) => void;
}

/** Rend `false` si Discord a refusé un message : il repart au passage suivant, tant que la défaite a moins de `WINDOW_MS`. */
export async function passerLesDefaites(d: PassageDefaites): Promise<boolean> {
  const { sessions, now, log } = d;
  if (!sessions) {
    log("::warning::Défaites : aucune session lisible, rien n'est envoyé.");
    return true;
  }
  const recentes = sessions.filter((s) => estDefaite(s) && age(s.gameStart, now) <= FORGET_MS);
  if (!d.etat) {
    d.noter({ done: mergeSessions([], recentes).map((s) => [s.gameId, s.gameStart]) });
    log(`Défaites : premier passage, celles du moment servent de départ (${recentes.length}). Les suivantes partiront.`);
    return true;
  }
  const done = d.etat.done.filter(([, debut]) => age(debut, now) <= FORGET_MS);
  const parPartie = new Map(sessions.map((s) => [s.gameId, s]));
  const listes = new Map<string, Promise<ApiPlayerSession[] | null>>();
  const membres = new Map<string, boolean>();
  let envoyees = 0;
  for (const session of defaitesAAnnoncer(d.etat, sessions, now)) {
    const id = session.gameId;
    let game: ApiVictoryGame;
    const confirmes = new Set<string>();
    try {
      game = await d.lirePartie(id);
      if (d.attend(id, Date.parse(session.gameStart) + game.info.duration * 1000)) {
        log(`Défaites : la partie ${id} attend son rejeu.`);
        continue;
      }
      for (const joueur of toVerify(game, d.members, d.tag)) {
        if (!membres.has(joueur)) membres.set(joueur, await d.estMembre(joueur));
        if (membres.get(joueur)) confirmes.add(joueur);
      }
    } catch {
      log(`::warning::Défaites : la partie ${id} ou un de ses Gaulois ne se lit pas. Nouvel essai au prochain passage.`);
      continue;
    }
    const bilan = async (joueur: string) => {
      if (!listes.has(joueur)) listes.set(joueur, d.lireParties(joueur, Date.parse(session.gameStart) - MS_DU_BILAN).catch(() => null));
      const lignes = await listes.get(joueur)!;
      return lignes && bilanDe(lignes, parPartie, session, d.tag);
    };
    const defaite = await defaiteDe(session, game, d.members, d.tag, confirmes, d.official, bilan);
    if (envoyees > 0) await d.pause(PAUSE_MS);
    // Sans aucun membre du clan (le tag porté par d'autres), il n'y a personne à suivre : la partie est notée sans message.
    if (defaite.joueurs.length > 0) {
      if (!(await d.envoyer(defaite))) return false;
      envoyees++;
    }
    done.push([id, session.gameStart]);
    d.noter({ done });
  }
  log(`Défaites : ${envoyees > 1 ? `${envoyees} envoyées` : `${envoyees} envoyée`}.`);
  return true;
}
