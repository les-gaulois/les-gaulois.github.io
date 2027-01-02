/**
 * « Quand jouer », heure par heure : ce que la page dit d'un créneau, son rang dans la semaine et le prochain grand rendez-vous.
 * Des parties enregistrées sous le tag, à l'heure de Paris ; jamais des joueurs connectés.
 */
import { buildHeatmap, type Heatmap, type Slot } from "./sessions";
import type { StoredSession } from "./schemas";

/** En dessous, une moyenne ou un taux ne voudrait rien dire : on ne l'écrit pas. */
export const PARTIES_POUR_LA_MOYENNE = 5;
export const PARTIES_POUR_LE_TAUX = 20;

/** Trois tableaux [jour][heure], jour 0 = lundi. */
export interface Semaine {
  parties: number[][];
  gaulois: number[][];
  victoires: number[][];
}
export interface Creneau {
  jour: number;
  heure: number;
}
export interface HeureLue {
  parties: number;
  victoires: number;
  /** Gaulois par partie ; `null` : trop peu de parties. */
  gaulois: number | null;
  /** Taux de victoire, en % ; `null` : trop peu de parties. */
  taux: number | null;
}

export function semaineDuClan(sessions: readonly StoredSession[], map: Heatmap, coveredUntil: string | null): Semaine {
  const gagnees = buildHeatmap(sessions.filter((s) => s.hasWon), coveredUntil);
  return { parties: map.grid, gaulois: map.players, victoires: gagnees?.grid ?? map.grid.map((l) => l.map(() => 0)) };
}

function lue(parties: number, gaulois: number, victoires: number): HeureLue {
  return {
    parties,
    victoires,
    gaulois: parties >= PARTIES_POUR_LA_MOYENNE ? gaulois / parties : null,
    taux: parties >= PARTIES_POUR_LE_TAUX ? (victoires / parties) * 100 : null,
  };
}
export const heureLue = (s: Semaine, { jour, heure }: Creneau): HeureLue =>
  lue(s.parties[jour]?.[heure] ?? 0, s.gaulois[jour]?.[heure] ?? 0, s.victoires[jour]?.[heure] ?? 0);

const somme = (ligne: readonly number[] | undefined): number => (ligne ?? []).reduce((a, b) => a + b, 0);
/** Le jour entier : ses parties, puis la moyenne et le taux de toutes ses parties, pas la moyenne de ses heures. */
export const jourLu = (s: Semaine, jour: number): HeureLue => lue(somme(s.parties[jour]), somme(s.gaulois[jour]), somme(s.victoires[jour]));

/** 1 pour l'heure la plus jouée des 168 de la semaine ; `null` sans partie. */
export function rangDeLHeure(s: Semaine, c: Creneau): number | null {
  const n = heureLue(s, c).parties;
  return n === 0 ? null : s.parties.flat().filter((x) => x > n).length + 1;
}

/** Le grand créneau qui arrive le premier, et dans combien d'heures (0 : c'est maintenant). */
export function prochainRendezVous(slots: readonly Slot[], ici: Creneau): { slot: Slot; dans: number } | null {
  let premier: { slot: Slot; dans: number } | null = null;
  for (const slot of slots) {
    const dans = ((slot.weekday - ici.jour) * 24 + slot.hour - ici.heure + 168) % 168;
    if (!premier || dans < premier.dans) premier = { slot, dans };
  }
  return premier;
}

/** « Dans 9 h », « Dans 1 jour et 3 h ». */
export function dansCombien(heures: number): string {
  const jours = Math.floor(heures / 24);
  const reste = heures % 24;
  if (jours === 0) return `Dans ${heures}\u00a0h`;
  return `Dans ${jours}\u00a0jour${jours > 1 ? "s" : ""}${reste ? ` et ${reste}\u00a0h` : ""}`;
}

/** L'heure visée avec les flèches du clavier : on s'arrête aux bords de la semaine. `null` : une autre touche. */
export function heureAuClavier(touche: string, { jour, heure }: Creneau): Creneau | null {
  if (touche === "ArrowLeft") return { jour, heure: Math.max(0, heure - 1) };
  if (touche === "ArrowRight") return { jour, heure: Math.min(23, heure + 1) };
  if (touche === "ArrowUp") return { jour: Math.max(0, jour - 1), heure };
  if (touche === "ArrowDown") return { jour: Math.min(6, jour + 1), heure };
  if (touche === "Home") return { jour, heure: 0 };
  if (touche === "End") return { jour, heure: 23 };
  return null;
}


/** L'heure du soir, de 18 h à 23 h, où le clan a le plus joué, du lundi au dimanche. `null` s'il manque des parties un jour. */
export function heuresDuSoir(map: Heatmap | null, minimum = PARTIES_POUR_LA_MOYENNE): number[] | null {
  const heures = (map?.grid ?? []).map((jour) => {
    const soir = jour.slice(18, 24);
    const max = Math.max(0, ...soir);
    return max >= minimum ? 18 + soir.indexOf(max) : null;
  });
  return heures.length === 7 && heures.every((h) => h !== null) ? heures : null;
}
