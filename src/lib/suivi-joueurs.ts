/**
 * Le suivi des joueurs pour l'équipe gauloise (demande du pilote, 27 décembre 2026, maquette validée) : après une partie, un
 * dossier privé sur Discord pour un joueur qui ne rapporte presque rien au clan, ou qui joue surtout en solo et rapporte. Il
 * remplace l'alerte « 3 défaites en solo » d'un ancien robot : en solo, trois défaites de suite sont courantes, même pour un
 * joueur ordinaire.
 *
 * D'où viennent les nombres, sans rien estimer :
 *   - les parties sous le tag, publiques, en équipe et hors classé, de la liste officielle du joueur (`teamRowsOf`) ;
 *   - pour chacune, le `score` de la session du clan, entier à chacun de ses Gaulois, comme `bilan-30-jours.ts`.
 *
 * « orange » : au moins `PARTIES_MIN` parties sur 30 jours, un total de `TOTAL_BAS` au plus, ET nettement moins de victoires que le
 * clan sur les mêmes formats : la chance d'en avoir si peu, si le joueur gagnait comme le clan, est de `HASARD_MAX` au plus (somme
 * d'épreuves de chances différentes, calculée exactement). Le total seul signalerait des joueurs solo qui gagnent normalement.
 * « vert » : au moins `PARTIES_MIN` parties, trois sur quatre en solo ou plus, et pas orange pour ses victoires.
 *
 * Ce que ça ne mesure pas : l'aide donnée, l'entente, la force des équipes. L'équipe gauloise décide, jamais le robot.
 */
import { teamRowsOf } from "./podiums";
import type { ApiPlayerSession, StoredSession } from "./schemas";

export const JOURS_DU_SUIVI = 30;
export const PARTIES_MIN = 10;
/** En centièmes de point. */
export const TOTAL_BAS = 50;
export const HASARD_MAX = 0.05;
export const PART_SOLO = 0.75;
/** Les parties du clan qui servent à connaître ses chances, format par format. */
export const JOURS_DES_CHANCES = 90;
/** En dessous, un format n'a pas assez de parties : la chance de tous les Gaulois au même nombre d'équipes sert. */
const PARTIES_PAR_CASE = 20;

const JOUR_MS = 86_400_000;

export type SessionSuivie = Pick<StoredSession, "gameId" | "gameStart" | "score" | "hasWon" | "totalPlayerCount" | "clanPlayerCount" | "numTeams">;

export interface PartieSuivie {
  id: string;
  debut: string;
  gagnee: boolean;
  /** Les points gagnés ou perdus par le clan, en centièmes entiers. */
  points: number;
  solo: boolean;
  /** La part de ces parties que le clan gagne, au même format. */
  chance: number;
}

/* ---------- Les chances du clan ---------- */

const formatDe = (equipes: number) => (equipes <= 2 ? "2" : equipes <= 4 ? "3-4" : equipes <= 7 ? "5-7" : equipes <= 15 ? "8-15" : "16+");
const groupeDe = (gaulois: number) => Math.min(4, Math.max(1, gaulois));

export type Chances = (s: Pick<SessionSuivie, "numTeams" | "clanPlayerCount">) => number;

/** La part de victoires du clan selon le nombre d'équipes et de Gaulois, sur les parties données. `null` : aucune partie. */
export function chancesDuClan(sessions: Iterable<SessionSuivie>, jusqua: string): Chances | null {
  const depuis = new Date(Date.parse(jusqua) - JOURS_DES_CHANCES * JOUR_MS).toISOString();
  const cases = new Map<string, [number, number]>();
  const noter = (cle: string, gagnee: boolean) => {
    const c = cases.get(cle) ?? [0, 0];
    cases.set(cle, [c[0] + (gagnee ? 1 : 0), c[1] + 1]);
  };
  for (const s of sessions) {
    if (s.totalPlayerCount < 2 || s.gameStart < depuis || s.gameStart > jusqua) continue;
    for (const cle of [`${formatDe(s.numTeams)}|${groupeDe(s.clanPlayerCount)}`, formatDe(s.numTeams), ""]) noter(cle, s.hasWon);
  }
  if (!cases.has("")) return null;
  return (s) => {
    const cles = [`${formatDe(s.numTeams)}|${groupeDe(s.clanPlayerCount)}`, formatDe(s.numTeams), ""];
    const c = cles.map((cle) => cases.get(cle)).find((x, i) => x && (x[1] >= PARTIES_PAR_CASE || i === 2))!;
    return c[0] / c[1];
  };
}

/** La chance d'avoir `victoires` victoires ou moins, chaque partie ayant la sienne. */
export function chanceDAuPlus(victoires: number, chances: readonly number[]): number {
  let loi = [1];
  for (const p of chances) {
    const suite = new Array<number>(loi.length + 1).fill(0);
    loi.forEach((x, i) => {
      suite[i]! += x * (1 - p);
      suite[i + 1]! += x * p;
    });
    loi = suite;
  }
  return loi.slice(0, victoires + 1).reduce((a, x) => a + x, 0);
}

/* ---------- Les parties d'un joueur ---------- */

function enPartieSuivie(s: SessionSuivie, gagnee: boolean, chances: Chances): PartieSuivie {
  const score = Math.round(s.score * 100);
  return { id: s.gameId, debut: s.gameStart, gagnee, points: gagnee ? Math.max(0, score) : Math.min(0, score), solo: s.clanPlayerCount <= 1, chance: chances(s) };
}

/** Ses parties commencées depuis cette heure, de la plus ancienne à la plus récente. Sans session du clan, ou seul contre des robots, une partie ne compte pas. */
export function partiesDepuis(liste: readonly ApiPlayerSession[], sessions: ReadonlyMap<string, SessionSuivie>, depuis: string, tag: string, chances: Chances): PartieSuivie[] {
  const parties = new Map<string, PartieSuivie>();
  for (const [id, , gagnee] of teamRowsOf(liste, tag, depuis)) {
    const s = sessions.get(id);
    if (s && s.totalPlayerCount >= 2) parties.set(id, enPartieSuivie(s, gagnee === 1, chances));
  }
  return [...parties.values()].sort((a, b) => a.debut.localeCompare(b.debut) || a.id.localeCompare(b.id));
}

/**
 * Ses parties sur les 30 jours finis à `derniere`, comprise. `apres` : seulement celles commencées après cette heure (un exclu
 * revenu repart de zéro).
 */
export function partiesDuSuivi(liste: readonly ApiPlayerSession[], sessions: ReadonlyMap<string, SessionSuivie>, derniere: SessionSuivie, tag: string, chances: Chances, apres: string | null = null): PartieSuivie[] {
  const mois = new Date(Date.parse(derniere.gameStart) - JOURS_DU_SUIVI * JOUR_MS).toISOString();
  const retour = apres === null ? mois : new Date(apres).toISOString();
  const avant = partiesDepuis(liste, sessions, retour > mois ? retour : mois, tag, chances).filter((p) => p.id !== derniere.gameId && p.debut <= derniere.gameStart);
  // La dernière vient de finir : la liste officielle peut ne pas encore la donner.
  return [...avant, enPartieSuivie(derniere, derniere.hasWon, chances)];
}

export interface SommeSuivie {
  parties: number;
  victoires: number;
  /** En centièmes entiers ; `perdus` négatif ou nul. */
  gagnes: number;
  perdus: number;
  total: number;
}

export function somme(parties: readonly PartieSuivie[]): SommeSuivie {
  const s = { parties: parties.length, victoires: 0, gagnes: 0, perdus: 0 };
  for (const p of parties) {
    if (p.gagnee) s.victoires++;
    if (p.points > 0) s.gagnes += p.points;
    else s.perdus += p.points;
  }
  return { ...s, total: s.gagnes + s.perdus };
}

export type Sorte = "orange" | "vert";

/** Le dossier à ouvrir, ou `null` : rien à dire. */
export function juger(parties: readonly PartieSuivie[]): Sorte | null {
  if (parties.length < PARTIES_MIN) return null;
  const { victoires, total } = somme(parties);
  const gagneMoins = chanceDAuPlus(victoires, parties.map((p) => p.chance)) <= HASARD_MAX;
  if (gagneMoins) return total <= TOTAL_BAS ? "orange" : null;
  return parties.filter((p) => p.solo).length >= parties.length * PART_SOLO ? "vert" : null;
}

/** « +3,24 », « −0,50 », « 0,00 » : des centièmes en points, avec le vrai signe moins. */
export const enPoints = (c: number): string => `${c < 0 ? "−" : c > 0 ? "+" : ""}${(Math.abs(c) / 100).toFixed(2).replace(".", ",")}`;
