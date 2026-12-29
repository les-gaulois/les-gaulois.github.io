/**
 * Les chiffres et les Gaulois des dernières scènes de l'accueil (29 décembre 2026) : « Tout OpenFront, vu par le clan » et « Plus on
 * est de Gaulois ». Chaque nombre vient d'un calcul déjà fait ailleurs sur le site (la page que la scène ouvre) : rien n'est
 * recalculé autrement ici. Une donnée absente enlève sa scène, elle ne devient pas zéro.
 */
import { fmtInt } from "./format";
import type { Tenue } from "./gaulois";
import type { PodiumPlace } from "./podiums";
import type { LigneDuClassement } from "./rejeu/bilan";
import { mapLabel } from "./map-names";
import type { RivalSeries } from "./rivals";
import type { StoredGame, StoredSession } from "./schemas";
import type { GroupStats, Heatmap } from "./sessions";

/** Le rythme du voyage, en écrans : une scène reste, puis elle est poussée dehors ; « Quand jouer » dure le temps que le Gaulois grimpe. */
export const RESTE = 0.36;
export const PASSE = 0.49;
export const GRIMPE = 1.45;

/** Les dessins des actions du replay, sur 12 cases. */
export const ACTIONS_DU_REPLAY: Readonly<Record<string, string>> = {
  troupes: "M5 0h2v1h1v3H7v1h2v1h1v5H2V6h1V5h2V4H4V1h1z",
  or: "M4 1h4v1h2v2h1v4h-1v2H8v1H4v-1H2V8H1V4h1V2h2z",
  elimination: "M3 1h6v1h1v5H9v1H8v2H7V9H5v1H4V8H3V7H2V2h1z",
  bombe: "M8 0h2v1H9v1H8zM6 2h2v2h1v1h1v1h1v4h-1v1H9v1H4v-1H3v-1H2V6h1V5h1V4h2z",
  diplomatie: "M2 1h1v1h6v1h1v3H9v1H3v4H2z",
};

export interface PartieDuReplay {
  carte: string;
  sous: string;
  gaulois: number;
  joueurs: number;
  points: number;
  secondes: number;
}
const jourEtHeure = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
/** La partie filmée, telle que le site l'a relevée ; absente des relevés, rien n'en est dit. */
export function partieDuReplay(id: string, sessions: readonly StoredSession[], parties: readonly StoredGame[]): PartieDuReplay | null {
  const s = sessions.find((p) => p.gameId === id);
  const g = parties.find((p) => p.id === id);
  if (!s || !g) return null;
  const quand = jourEtHeure.format(new Date(s.gameStart));
  return { carte: mapLabel(g.map), sous: `${s.numTeams} équipes · ${quand.charAt(0).toUpperCase()}${quand.slice(1)}`, gaulois: s.clanPlayerCount, joueurs: s.totalPlayerCount, points: s.score, secondes: g.seconds };
}

export interface GroupeDuMat {
  /** Combien de Gaulois tirent la corde. */
  n: number;
  bouton: string;
  mot: string;
  taux: number;
  parties: number;
}
export interface DonneesDuVoyage {
  equipe: Tenue[];
  /** Les parties du clan à chaque heure de Paris, sur les 90 derniers jours ; vide : pas de données. */
  heures: number[];
  rival: string;
  ecarts: [jour: string, ecart: number][];
  records: { nom: string; valeur: string; mot: string; tenue: Tenue | null }[];
  utiles: { nom: string; rang: string; utilite: number; axes: (number | null)[]; tenue: Tenue | null }[];
  groupes: GroupeDuMat[];
}

type TenueDe = (id: string) => Tenue | null;

/** Les parties par heure, tous les jours de la semaine réunis. */
export const heuresDuVoyage = (h: Heatmap | null): number[] => (h && h.total > 0 ? Array.from({ length: 24 }, (_, i) => h.grid.reduce((s, jour) => s + (jour[i] ?? 0), 0)) : []);

const jourDit = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

/** L'écart avec le voisin du dessus (à défaut celui du dessous), jour après jour. Il faut deux jours pour une course. */
export function courseAvecLeVoisin(series: readonly RivalSeries[] | null): Pick<DonneesDuVoyage, "rival" | "ecarts"> {
  const voisin = [...(series ?? [])].sort((a, b) => a.rank - b.rank)[0];
  const ecarts = (voisin?.points ?? []).flatMap((p): [string, number][] => (p.value === null ? [] : [[jourDit.format(new Date(`${p.date}T12:00:00Z`)).replace(/^1 /, "1er "), Math.round(p.value)]]));
  return voisin && ecarts.length > 1 ? { rival: voisin.clanTag, ecarts } : { rival: "", ecarts: [] };
}

/** Trois exploits : la plus longue série, la plus grosse journée, et le plus de victoires sous le tag. */
export function recordsDuVoyage(podiums: { streaks: readonly PodiumPlace[]; days: readonly PodiumPlace[] } | null, victoires: readonly { id: string; pseudo: string; victoires: number | null }[], tenueDe: TenueDe): DonneesDuVoyage["records"] {
  const premier = [...victoires].sort((a, b) => (b.victoires ?? -1) - (a.victoires ?? -1))[0];
  const une = (p: PodiumPlace | undefined, mot: string) => (p ? [{ nom: p.username, valeur: fmtInt(p.value), mot, tenue: tenueDe(p.id) }] : []);
  return [
    ...une(podiums?.streaks[0], "victoires d'affilée"),
    ...une(podiums?.days[0], "victoires en un jour"),
    ...(premier && premier.victoires ? [{ nom: premier.pseudo, valeur: fmtInt(premier.victoires), mot: "victoires sous le tag", tenue: tenueDe(premier.id) }] : []),
  ];
}

export function utilesDuVoyage(lignes: readonly LigneDuClassement[], rangs: ReadonlyMap<string, number>, ids: ReadonlyMap<string, string>, tenueDe: TenueDe): DonneesDuVoyage["utiles"] {
  if (lignes.length < 3) return [];
  return lignes.slice(0, 4).map((l) => {
    const rang = rangs.get(l.nom) ?? 1;
    return { nom: l.nom, rang: rang === 1 ? "1er" : `${rang}e`, utilite: l.utilite, axes: [l.axes.soutien, l.axes.combat, l.axes.economie, l.artillerie], tenue: tenueDe(ids.get(l.nom) ?? "") };
  });
}

const MOTS: Readonly<Record<string, Pick<GroupeDuMat, "n" | "bouton" | "mot">>> = {
  "Seul sous le tag": { n: 1, bouton: "1", mot: "en jouant seul" },
  "2 joueurs du clan": { n: 2, bouton: "2", mot: "à 2" },
  "3 joueurs du clan": { n: 3, bouton: "3", mot: "à 3" },
  "4 joueurs du clan": { n: 4, bouton: "4", mot: "à 4" },
  "5 à 7 joueurs du clan": { n: 6, bouton: "5 à 7", mot: "de 5 à 7" },
  "8 joueurs du clan ou plus": { n: 9, bouton: "8 et plus", mot: "à 8 ou plus" },
};

export const groupesDuMat = (g: GroupStats | null): GroupeDuMat[] => (g?.sizes ?? []).flatMap((z) => (MOTS[z.label] ? [{ ...MOTS[z.label]!, taux: z.winRate, parties: z.games }] : []));
