/**
 * Les défaites du clan sur Discord, pour l'équipe gauloise seulement (demande du pilote, 26 décembre 2026 : « uniquement visible
 * par le staff », « comme le tracker victoire », GIF validé le même jour) : quelles défaites partent, qui y jouait, et les
 * points de chacun sur 30 jours. Le dessin est dans `defaite-affiche.ts`, l'envoi dans `scripts/envoyer-defaites.ts`.
 *
 * - Le salon n'a ni secret ni repli (`salon-lien.ts`) : sans lien réglé dans la Direction, rien n'est lu, noté ni envoyé.
 * - Les points de chacun sont ceux de l'affiche des victoires (`bilan-30-jours.ts`) : le même calcul, les mêmes nombres. Ici,
 *   ceux des membres sans pseudo public aussi, sous leur nom dans la partie : le message ne va qu'à l'équipe gauloise.
 * - Seuls les membres du clan sont nommés, sous leur nom dans la partie : un porteur du tag hors du clan est seulement compté
 *   dans la partie. Le journal de l'Action, public, n'écrit ni nom ni identifiant de joueur.
 * - Le score est un constat, pas un verdict : l'image n'écrit jamais qu'un joueur est à exclure.
 */
import { z } from "zod";
import type { Bilan30Jours } from "./bilan-30-jours";
import type { ApiVictoryGame, StoredMembers, StoredSession } from "./schemas";
import { mergeSessions } from "./sessions";
import { crewName, FORGET_MS, PAUSE_MS, toVerify, victoryOf, WINDOW_MS, type Victory } from "./victoires";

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

/** Une défaite n'est pas pressée : elle attend son rejeu jusqu'à une demi-heure après la fin de la partie, puis part sans carte. */
export const ATTENTE_DU_REJEU_MS = 30 * 60_000;
/** `vues` : les parties que le rejeu de ce passage a vues ; `null` : il n'est pas allé au bout, rien n'attend. */
export const attendSonRejeu = (vues: ReadonlySet<string> | null, id: string, fin: number, now: number) => vues !== null && !vues.has(id) && now - fin <= ATTENTE_DU_REJEU_MS;

/* ---------- La défaite ---------- */

export interface GauloisEnDefaite {
  /** Le nom porté dans la partie. */
  nom: string;
  /** Son identifiant dans la partie, pour son territoire. Jamais écrit. */
  client: string;
  /** L'identifiant public d'un membre avec pseudo, pour son Gaulois du village. `null` : pas de Gaulois. */
  id: string | null;
  /** `null` : sa liste de parties ne se lit pas. */
  bilan: Bilan30Jours | null;
}
export interface Defaite extends Omit<Victory, "points"> {
  /** Les points perdus par le clan : zéro ou moins. */
  perdus: number;
  /** Du total le plus bas au plus haut, puis ceux sans bilan. */
  joueurs: GauloisEnDefaite[];
}

/** Les bilans de plusieurs joueurs, par identifiant public. Ne lève jamais : un joueur illisible est absent. */
export type LireBilans = (ids: readonly string[], session: StoredSession) => Promise<ReadonlyMap<string, Bilan30Jours>>;

export async function defaiteDe(
  session: StoredSession,
  game: ApiVictoryGame,
  members: StoredMembers | null,
  tag: string,
  confirmes: ReadonlySet<string>,
  official: readonly string[],
  lireBilans: LireBilans,
): Promise<Defaite> {
  const v: Omit<Victory, "points"> & { points?: unknown } = { ...victoryOf(session, game, members, tag, confirmes, official) };
  delete v.points;
  const siens = new Set(v.clients ?? []);
  const nommes = new Set(v.crew.flatMap((p) => (p.id ? [p.id] : [])));
  const presents = new Map<string, { nom: string; client: string }>();
  for (const p of game.info.players) {
    if (!p.publicID || !p.clientID || !siens.has(p.clientID) || presents.has(p.publicID)) continue;
    presents.set(p.publicID, { nom: crewName(p.username) || "Gaulois sans nom", client: p.clientID });
  }
  const bilans = await lireBilans([...presents.keys()], session);
  const joueurs: GauloisEnDefaite[] = [...presents].map(([id, p]) => ({ ...p, id: nommes.has(id) ? id : null, bilan: bilans.get(id) ?? null }));
  const rang = (j: GauloisEnDefaite) => j.bilan?.total ?? Infinity;
  joueurs.sort((a, b) => (rang(a) === rang(b) ? a.nom.localeCompare(b.nom, "fr") : rang(a) - rang(b)));
  return { ...v, perdus: Math.min(0, session.score), joueurs };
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
  lireBilans: LireBilans;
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
    const defaite = await defaiteDe(session, game, d.members, d.tag, confirmes, d.official, d.lireBilans);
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
