/**
 * Les cinématiques « Encre et éclats » dans les salles en direct de « La main de Gaulois » (30 novembre 2026) : ce qu'un
 * joueur voit se jouer, relecture après relecture du serveur. Le dessin et le lecteur : `src/components/village/main/cine/`,
 * branchés par `src/components/village/main-salles/cinematique.ts`.
 *
 * - Le face-à-face, quand l'écran voit un match neuf (aucune manche jouée).
 * - À chaque manche révélée, les plans de `plansDeLaManche`, de ton côté : ta combinaison (armée complète ou bombe H : tes
 *   cartes, son nom et son score, comme l'écran les montre), puis le coup (les vraies jauges du rapport).
 * - Ta victoire, le match fini : à sa dernière manche, ou quand l'autre quitte ou laisse passer son temps.
 * Un match retrouvé en cours (rechargement, retour au hall) ne rejoue rien de passé.
 *
 * Le temps : tant que le match dure, tout doit être fini avant `ouverte_le`, quand les 30 secondes de pose commencent
 * (`tientAvantLaPose`). Le match fini n'a plus de temps à garder.
 */
import { faceAFaceAuDebut, partDeLaJauge, plansDeLaManche } from "./cinematique-du-duel";
import type { MatchDeLaMain } from "./contrat-main-salles";
import { cartesDeMonCote, rapportDeMonCote } from "./ecran-main-salles";

/** Ce que l'écran a déjà vu du match suivi : ses manches jouées, sa fin, les maximums de territoire avant la manche. */
export interface SuiviDuMatch {
  match: number;
  manches: number;
  fini: boolean;
  maxs: readonly [number, number];
}

export type Jauges = { toi: readonly [number, number]; lui: readonly [number, number] };
export type PlanDesSalles =
  | { plan: "ouverture" }
  | { plan: "combinaison"; cartes: readonly string[]; combinaison: number; score: number }
  | { plan: "coup"; attaquant: 0 | 1; jauges: Jauges }
  | { plan: "victoire" };

export interface SuiteDesSalles {
  suivi: SuiviDuMatch;
  /** Les plans à jouer, dans l'ordre ; vide : rien de neuf. */
  plans: readonly PlanDesSalles[];
  /** L'heure du serveur où ils doivent être finis (`ouverte_le`) ; null : le match est fini, aucune limite. */
  avant: string | null;
}

/**
 * Les jauges du coup : le territoire de chacun avant le coup, puis après ses dégâts (le camp qui ne frappe pas les perd), en
 * part des maximums d'avant la manche ; les camps dans l'ordre de l'écran (0 : toi, ou le camp de gauche).
 */
export function jaugesDuCoup(vieAvant: readonly [number, number], degats: number, attaquant: 0 | 1, maxs: readonly [number, number]): Jauges {
  const perdant = 1 - attaquant;
  const apres = (i: 0 | 1): number => (i === perdant ? vieAvant[i] - degats : vieAvant[i]);
  return {
    toi: [partDeLaJauge(vieAvant[0], maxs[0]), partDeLaJauge(apres(0), maxs[0])],
    lui: [partDeLaJauge(vieAvant[1], maxs[1]), partDeLaJauge(apres(1), maxs[1])],
  };
}

/** Le match que suivent les cinématiques : le match en cours, sinon le match suivi qui vient de finir (`dernier`). */
export function matchSuivi(e: { match: MatchDeLaMain | null; dernier: MatchDeLaMain | null }, s: SuiviDuMatch | null): MatchDeLaMain | null {
  return e.match ?? (s && e.dernier?.match === s.match ? e.dernier : null);
}

/** Ce qu'une relecture du serveur fait jouer, d'après ce que l'écran avait déjà vu (`s`, null : rien encore). */
export function suiteDesSalles(s: SuiviDuMatch | null, m: MatchDeLaMain): SuiteDesSalles {
  const suivi: SuiviDuMatch = { match: m.match, manches: m.manches.length, fini: m.fini, maxs: [m.moi.vie_max, m.autre.vie_max] };
  const avant = m.fini ? null : m.ouverte_le;
  if (!s || s.match !== m.match) return { suivi, plans: faceAFaceAuDebut(m.manches.length, m.fini) ? [{ plan: "ouverture" }] : [], avant };
  const plans: PlanDesSalles[] = [];
  const derniere = m.manches.length > s.manches ? m.manches.at(-1) : undefined;
  if (derniere) {
    const r = rapportDeMonCote(derniere.rapport, m.cote);
    const p = plansDeLaManche({ combinaisons: r.combinaisons, gagnant: r.gagnant, fini: m.fini, verdict: m.verdict });
    if (p.combinaison) plans.push({ plan: "combinaison", cartes: cartesDeMonCote(m, derniere.cartes)[0], combinaison: r.combinaisons[0], score: r.scores[0] });
    if (p.coup !== null) plans.push({ plan: "coup", attaquant: p.coup, jauges: jaugesDuCoup(r.vieAvant, r.degats, p.coup, s.maxs) });
  }
  if (m.fini && !s.fini && m.verdict === 1) plans.push({ plan: "victoire" });
  return { suivi, plans, avant };
}
