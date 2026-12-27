/**
 * Un passage du suivi des joueurs (`scripts/envoyer-suivi.ts`), toutes les 5 minutes : pour chaque partie du clan qui vient de
 * finir, les 30 derniers jours de chacun de ses Gaulois, et un dossier pour ceux que `juger` signale (`suivi-joueurs.ts`).
 * Une partie n'est regardée qu'une fois. Le journal est public : ni nom ni identifiant de joueur.
 */
import { z } from "zod";
import type { ApiPlayerSession, ApiVictoryGame, StoredMembers, StoredSession } from "./schemas";
import { chancesDuClan, JOURS_DU_SUIVI, juger, partiesDepuis, partiesDuSuivi, somme } from "./suivi-joueurs";
import type { Dossier } from "./suivi-image";
import type { EnvoiDuDossier, RobotDuSuivi } from "./suivi-robot";
import { crewName, FORGET_MS, toVerify, WINDOW_MS } from "./victoires";

export const FICHIER_ETAT = ".cache/suivi-envoi.json";
/** Les parties déjà regardées, avec leur début. */
export const EtatSuivi = z.object({ done: z.array(z.tuple([z.string().min(1), z.iso.datetime()])) });
export type EtatSuivi = z.infer<typeof EtatSuivi>;
/** Les dossiers postés à la suite, au plus : le reste attend le passage suivant. */
export const DOSSIERS_PAR_PASSAGE = 5;

export interface PassageSuivi {
  etat: EtatSuivi | null;
  /** Toutes les sessions gardées, celles des dernières heures comprises. */
  sessions: readonly StoredSession[];
  members: StoredMembers | null;
  tag: string;
  now: Date;
  /** Passé cette heure, plus aucune partie n'est commencée. */
  jusqua: number;
  lirePartie: (id: string) => Promise<ApiVictoryGame>;
  estMembre: (id: string) => Promise<boolean>;
  /** La liste officielle d'un joueur jusqu'à cette date ; `null` : illisible. */
  lireListe: (id: string, depuis: string) => Promise<ApiPlayerSession[] | null>;
  robot: RobotDuSuivi;
  poster: (dossier: Dossier) => Promise<EnvoiDuDossier>;
  noter: (etat: EtatSuivi) => void;
  log: (ligne: string) => void;
}

const age = (debut: string, now: Date) => now.getTime() - Date.parse(debut);

/** Rend `false` si un dossier n'a pas pu partir : la partie est regardée de nouveau au passage suivant. */
export async function passerLeSuivi(p: PassageSuivi): Promise<boolean> {
  const { sessions, now, log } = p;
  const comptees = sessions.filter((s) => s.totalPlayerCount >= 2);
  const recentes = comptees.filter((s) => age(s.gameStart, now) <= FORGET_MS);
  if (!p.etat) {
    p.noter({ done: recentes.map((s) => [s.gameId, s.gameStart]) });
    log(`Suivi : premier passage, les ${recentes.length} parties du moment servent de départ.`);
    return true;
  }
  const done = p.etat.done.filter(([, debut]) => age(debut, now) <= FORGET_MS);
  const vues = new Set(done.map(([id]) => id));
  const nouvelles = recentes.filter((s) => !vues.has(s.gameId) && age(s.gameStart, now) <= WINDOW_MS).sort((a, b) => a.gameStart.localeCompare(b.gameStart));
  const chances = chancesDuClan(comptees, now.toISOString());
  const parPartie = new Map(comptees.map((s) => [s.gameId, s]));
  const membres = new Map<string, boolean>();
  let postes = 0;
  let illisibles = 0;
  let fini = true;

  for (const session of nouvelles) {
    if (!chances || Date.now() >= p.jusqua || postes >= DOSSIERS_PAR_PASSAGE) break;
    let game: ApiVictoryGame;
    try {
      game = await p.lirePartie(session.gameId);
    } catch {
      log(`::warning::Suivi : la partie ${session.gameId} ne se lit pas. Nouvel essai au prochain passage.`);
      continue;
    }
    const pseudos = new Map((p.members?.members ?? []).flatMap((m) => (m.publicId && m.username ? [[m.publicId, m.username] as const] : [])));
    const presents = new Map<string, string>();
    for (const j of game.info.players) if (j.clanTag === p.tag && j.hasStats && j.publicID) presents.set(j.publicID, crewName(j.username) || crewName(pseudos.get(j.publicID) ?? "") || "Gaulois sans nom");
    const libres = presents.size > 0 ? await p.robot.aRegarder([...presents.keys()]) : new Map<string, string | null>();
    if (!libres) {
      log("::warning::Suivi : la base ne répond pas, ou la migration du suivi n'est pas installée. Nouvel essai au prochain passage.");
      return false;
    }
    const aVerifier = new Set(toVerify(game, p.members, p.tag));
    const depuis = new Date(Date.parse(session.gameStart) - JOURS_DU_SUIVI * 86_400_000).toISOString();
    let rate = false;
    for (const [id, nom] of presents) {
      if (!libres.has(id)) continue;
      const liste = await p.lireListe(id, depuis);
      if (!liste) {
        illisibles++;
        continue;
      }
      const parties = partiesDuSuivi(liste, parPartie, session, p.tag, chances, libres.get(id) ?? null);
      const sorte = juger(parties);
      if (!sorte) continue;
      // Seulement pour qui serait signalé : le tag peut être porté par quelqu'un qui n'est pas du clan.
      if (aVerifier.has(id)) {
        try {
          if (!membres.has(id)) membres.set(id, await p.estMembre(id));
        } catch {
          illisibles++;
          continue;
        }
        if (!membres.get(id)) continue;
      }
      const envoi = await p.poster({ id, nom, sorte, parties });
      if (envoi.etat === "refuse") {
        log(`::warning::Suivi : un dossier n'est pas parti, ${envoi.raison}.`);
        rate = true;
      } else if (envoi.etat === "poste") postes++;
    }
    if (rate) {
      fini = false;
      break;
    }
    done.push([session.gameId, session.gameStart]);
    p.noter({ done });
  }
  if (illisibles > 0) log(`Suivi : ${illisibles} lectures ratées ; ces joueurs seront regardés après leur prochaine partie.`);
  log(`Suivi : ${postes > 1 ? `${postes} dossiers postés` : `${postes} dossier posté`}.`);

  // Les bilans, 30 jours après une invitation ou un avertissement : ses parties en team depuis.
  for (const b of Date.now() < p.jusqua ? await p.robot.bilansAFaire() : []) {
    const depuis = new Date(b.depuis).toISOString();
    const liste = await p.lireListe(b.joueur, depuis);
    if (!liste || !chances) continue;
    const team = somme(partiesDepuis(liste, parPartie, depuis, p.tag, chances).filter((x) => !x.solo));
    if (!(await p.robot.noterBilan(b.id, team.parties, team.total))) log("::warning::Suivi : un bilan de 30 jours n'a pas pu s'écrire. Nouvel essai au prochain passage.");
  }
  return fini;
}
