import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { dayRows, territoryReadings, type TerritoryReading } from "./clanmap/days";
import { GazetteSendState } from "./gazette-discord";
import { pointsDuMembre, type PointsDuMembre } from "./points-du-membre";
import { compagnonsDeFlamme, nommesParPartie, recordPersonnel, serieEnCours, type CompagnonsDeFlamme, type RecordPersonnel, type SerieEnCours } from "./serie-en-cours";
import { Bilan } from "./rejeu/bilan";
import { DOSSIER_PUBLIC_FILMS, LISTE_DES_FILMS, ListeDesFilms } from "./rejeu/films-index";
import { EMPTY_MEMBER_WEEKS } from "./week-players";
import {
  Announcements,
  ClanMapJournal,
  Events,
  HistorySnapshot,
  Meta,
  Nouveautes,
  RivalsSnapshot,
  StoredClanMapFilm,
  StoredGameFile,
  StoredLeaderboard,
  StoredMemberGames,
  StoredMemberResults,
  StoredMemberWeeks,
  StoredMembers,
  StoredRanked,
  StoredSessionFile,
  emptyMeta,
  type StoredGame,
  type StoredSession,
} from "./schemas";

const root = process.cwd();

/** Lit et valide un fichier. Absent ou invalide : `null`, jamais de valeur inventée. */
function read<S extends z.ZodType>(path: string, schema: S): z.output<S> | null {
  const full = join(root, path);
  if (!existsSync(full)) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(readFileSync(full, "utf8")));
    if (parsed.success) return parsed.data;
    console.warn(`Fichier invalide ignoré : ${path}`);
  } catch {
    console.warn(`Fichier illisible ignoré : ${path}`);
  }
  return null;
}

function listJson(dir: string): string[] {
  const full = join(root, dir);
  if (!existsSync(full)) return [];
  return readdirSync(full)
    .filter((f) => f.endsWith(".json"))
    .sort();
}

export const loadMeta = (): Meta => read("data/meta.json", Meta) ?? emptyMeta();
/** Le dernier envoi de la gazette sur Discord, noté par le robot. `null` : aucun envoi, ou fichier illisible. */
export const loadGazetteSendState = () => read("data/gazette-envoi.json", GazetteSendState);
export const loadLeaderboard = () => read("data/leaderboard.json", StoredLeaderboard);
export const loadMembers = () => read("data/members.json", StoredMembers);
export const loadRanked = () => read("data/ranked.json", StoredRanked);
/** Hors de `data/` et de Git : les lignes de chaque joueur ne doivent pas rester pour toujours dans l'historique public. */
export const MEMBER_GAMES_FILE = ".cache/member-games/players.json";
export const loadMemberGames = () => read(MEMBER_GAMES_FILE, StoredMemberGames) ?? {};
/** Les parties de chaque membre pour ses podiums, dans le même cache : voir `src/lib/podiums.ts`. */
export const MEMBER_RESULTS_FILE = ".cache/member-games/results.json";
export const loadMemberResults = () => read(MEMBER_RESULTS_FILE, StoredMemberResults) ?? {};
/** Les relevés du lundi : voir `src/lib/week-players.ts`. */
export const loadMemberWeeks = () => read("data/member-weeks.json", StoredMemberWeeks) ?? EMPTY_MEMBER_WEEKS;
export const loadClanMapFilm = () => read("data/clanmap/film.json", StoredClanMapFilm);
/** Les films des parties publiés avec le site, hors de Git : voir `src/lib/rejeu/films-index.ts`. `null` : aucun. */
export const loadFilms = () => read(LISTE_DES_FILMS, ListeDesFilms);
/** Le bilan des Gaulois publié pour une partie à revoir (`scripts/publier-films.ts`) ; `null` : pas de bilan. */
export const loadBilan = (partie: string) => (/^[A-Za-z0-9]{1,32}$/.test(partie) ? read(`${DOSSIER_PUBLIC_FILMS}/${partie}.bilan.json`, Bilan) : null);
export const loadClanMapJournal = () => read("data/clanmap/journal.json", ClanMapJournal) ?? [];
/** Le territoire de GAL jour après jour, pour la gazette : voir `territoryReadings`. */
export function loadTerritoryReadings(): TerritoryReading[] {
  const film = loadClanMapFilm();
  return territoryReadings(film ? dayRows(film.days ?? [], film.frames, film.fetchedAt) : [], loadClanMapJournal());
}

export function loadSessions(): StoredSession[] {
  return listJson("data/sessions").flatMap((f) => read(`data/sessions/${f}`, StoredSessionFile)?.sessions ?? []);
}

// Les fiches des membres lisent toutes les mêmes sessions et les mêmes listes : une seule lecture par build.
let sessionIndex: Map<string, StoredSession> | null = null;
let memberResults: StoredMemberResults | null = null;
/** Les sessions du clan par partie, lues une fois. */
export const loadSessionIndex = (): Map<string, StoredSession> => (sessionIndex ??= new Map(loadSessions().map((s) => [s.gameId, s])));
/** Les listes de parties des membres, lues une fois. */
export const loadMemberResultsOnce = (): StoredMemberResults => (memberResults ??= loadMemberResults());

let seriesEnCours: ReadonlyMap<string, SerieEnCours> | null = null;
let recordsPersonnels: ReadonlyMap<string, RecordPersonnel> | null = null;
let compagnons: ReadonlyMap<string, CompagnonsDeFlamme> | null = null;
/**
 * La série de victoires en cours de chaque membre avec pseudo de la liste officielle dont les parties sont toutes lues
 * (`serie-en-cours.ts`), par identifiant public, calculée une fois. Vide si un mois de sessions est illisible : sans lui, une victoire ne serait pas reconnue, et une flamme
 * fausse vaut moins que pas de flamme (même règle que les podiums de Records).
 */
export function loadSeriesEnCours(): ReadonlyMap<string, SerieEnCours> {
  if (seriesEnCours) return seriesEnCours;
  const series = new Map<string, SerieEnCours>();
  const records = new Map<string, RecordPersonnel>();
  const avec = new Map<string, CompagnonsDeFlamme>();
  if (unreadableSessionFiles().length === 0) {
    const byId = loadSessionIndex();
    const coveredUntil = loadMeta().sessions.coveredUntil;
    const list = loadMembers();
    const results = loadMemberResultsOnce();
    // Les membres au pseudo public de la liste : seuls nommés parmi les compagnons de flamme.
    const nommes = new Map((list?.members ?? []).flatMap((m) => (m.username && m.publicId ? [[m.publicId, m.username] as const] : [])));
    const parPartie = nommesParPartie(results, nommes);
    for (const m of list?.members ?? []) {
      if (!list || !m.username || !m.publicId || !m.team) continue;
      const liste = { parties: m.team.wins + m.team.losses, le: list.fetchedAt };
      const serie = serieEnCours(results[m.publicId], byId, coveredUntil, liste);
      if (serie) series.set(m.publicId, serie);
      const record = recordPersonnel(results[m.publicId], byId, coveredUntil, serie);
      if (record) records.set(m.publicId, record);
      const compagnonsDuMembre = compagnonsDeFlamme(m.publicId, serie, results[m.publicId], byId, coveredUntil, parPartie, nommes);
      if (compagnonsDuMembre) avec.set(m.publicId, compagnonsDuMembre);
    }
  }
  recordsPersonnels = records;
  compagnons = avec;
  return (seriesEnCours = series);
}

/** Les compagnons de flamme de chaque membre à la flamme allumée (`serie-en-cours.ts`), calculés avec les séries en cours. */
export function loadCompagnonsDeFlamme(): ReadonlyMap<string, CompagnonsDeFlamme> {
  loadSeriesEnCours();
  return compagnons ?? new Map();
}

/** Le record personnel de chaque membre (`serie-en-cours.ts`), calculé avec les séries en cours, aux mêmes conditions. */
export function loadRecordsPersonnels(): ReadonlyMap<string, RecordPersonnel> {
  loadSeriesEnCours();
  return recordsPersonnels ?? new Map();
}

let pointsDesMembres: ReadonlyMap<string, PointsDuMembre> | null = null;

/**
 * Les points rapportés au clan par chaque membre au pseudo public (`points-du-membre.ts`), par identifiant public. Un mois de
 * sessions illisible : aucun, plutôt qu'un total trop court.
 */
export function loadPointsDesMembres(): ReadonlyMap<string, PointsDuMembre> {
  if (pointsDesMembres) return pointsDesMembres;
  const points = new Map<string, PointsDuMembre>();
  if (unreadableSessionFiles().length === 0) {
    const byId = loadSessionIndex();
    const coveredUntil = loadMeta().sessions.coveredUntil;
    const results = loadMemberResultsOnce();
    for (const m of loadMembers()?.members ?? []) {
      if (!m.username || !m.publicId) continue;
      const p = pointsDuMembre(results[m.publicId], byId, coveredUntil);
      if (p) points.set(m.publicId, p);
    }
  }
  return (pointsDesMembres = points);
}

/** Les mois de sessions illisibles. Une page les ignore et se corrige au build suivant ; un message posté ne se corrige pas. */
export function unreadableSessionFiles(): string[] {
  return listJson("data/sessions").filter((f) => !read(`data/sessions/${f}`, StoredSessionFile));
}

export function loadGames(): StoredGame[] {
  return listJson("data/games").flatMap((f) => read(`data/games/${f}`, StoredGameFile)?.games ?? []);
}

export function loadHistory(): HistorySnapshot[] {
  return listJson("data/history").flatMap((f) => {
    const snap = read(`data/history/${f}`, HistorySnapshot);
    return snap ? [snap] : [];
  });
}

export function loadRivals(): RivalsSnapshot[] {
  return listJson("data/rivals").flatMap((f) => {
    const snap = read(`data/rivals/${f}`, RivalsSnapshot);
    return snap ? [snap] : [];
  });
}

export const loadAnnouncements = () => read("content/announcements.json", Announcements) ?? [];
export const loadEvents = () => read("content/events.json", Events) ?? [];
export const loadNouveautes = () => read("content/nouveautes.json", Nouveautes) ?? [];
