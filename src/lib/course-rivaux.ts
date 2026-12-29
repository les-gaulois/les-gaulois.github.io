/**
 * La course de « Nos rivaux » (maquette validée par le pilote le 29 décembre 2026) : le score du clan et de ses voisins, relevé chaque
 * jour. Rien n'est recalculé ni deviné entre deux relevés : seul le déplacement à l'écran glisse, le chiffre écrit est celui du
 * jour.
 */
import type { LeaderboardEntry, RivalsSnapshot } from "./schemas";
import { rivalSeries, type RivalSeries } from "./rivals";

/** Une couleur par couloir ; le clan garde toujours la sienne. Les noms sont écrits partout : la couleur ne dit rien seule. */
export const COULEUR_DU_CLAN = "#e8415a";
const COULEURS = ["#199e70", "#3987e5", "#c98500"] as const;

export interface Coureur {
  tag: string;
  nous: boolean;
  couleur: string;
  /** Le score et le rang au classement officiel, jour après jour. `null` : hors de la liste ce jour-là. */
  scores: (number | null)[];
  rangs: (number | null)[];
}
export interface CourseDesRivaux {
  dates: string[];
  coureurs: Coureur[];
  /** Les jours où un voisin est passé devant nous, ou nous devant lui. */
  passages: { jour: number; tag: string; nousDevant: boolean }[];
}

export function courseDesRivaux(clans: readonly LeaderboardEntry[], releves: readonly RivalsSnapshot[], tag: string): CourseDesRivaux | null {
  const series = rivalSeries(clans, releves, tag);
  if (!series || series.length === 0 || releves.length < 2) return null;
  const moi = tag.toUpperCase();
  const place = (t: string): number => clans.findIndex((c) => c.clanTag.toUpperCase() === t.toUpperCase());
  const tags = [moi, ...series.map((s) => s.clanTag)].sort((a, b) => place(a) - place(b));
  let voisin = 0;
  const coureurs = tags.map((t): Coureur => {
    const lus = releves.map((r) => {
      const i = r.clans.findIndex((c) => c.clanTag.toUpperCase() === t.toUpperCase());
      return i < 0 ? null : { score: r.clans[i]!.weightedWins, rang: i + 1 };
    });
    const nous = t.toUpperCase() === moi;
    return { tag: t, nous, couleur: nous ? COULEUR_DU_CLAN : COULEURS[voisin++ % COULEURS.length]!, scores: lus.map((l) => l?.score ?? null), rangs: lus.map((l) => l?.rang ?? null) };
  });
  const passages = series.flatMap((s) => {
    let avant: boolean | null = null;
    return s.points.flatMap((p, jour) => {
      if (p.value === null) return [];
      const devant = p.value >= 0;
      const change = avant !== null && devant !== avant;
      avant = devant;
      return change ? [{ jour, tag: s.clanTag, nousDevant: devant }] : [];
    });
  });
  return { dates: releves.map((r) => r.date), coureurs, passages: passages.sort((a, b) => a.jour - b.jour) };
}

/** L'écart d'aujourd'hui avec un voisin et ce qu'il a bougé en sept jours. `null` : pas de relevé. */
export function ecartDuVoisin(serie: RivalSeries): { ecart: number; bouge: number | null } | null {
  const dernier = serie.points.at(-1);
  if (!dernier || dernier.value === null) return null;
  const avant = serie.points.at(-8)?.value ?? null;
  return { ecart: dernier.value, bouge: avant === null ? null : dernier.value - avant };
}
