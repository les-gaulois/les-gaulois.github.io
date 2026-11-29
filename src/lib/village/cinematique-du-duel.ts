/**
 * Les cinématiques de « La main de Gaulois » (29 novembre 2026) : le pilote a choisi « Encre et éclats » parmi trois
 * maquettes (« fait en 3 », « x10 plus travaillé que les effets actuels »). Ce module dit seulement quand elles se jouent ;
 * le dessin est dans `src/components/village/main/cine/`.
 *
 * Quatre plans, joués par les vrais Gaulois de « Mon Gaulois » :
 * - le face-à-face, une fois, au début d'un duel neuf ;
 * - ta combinaison, quand tu poses une armée complète ou une bombe H : tes vraies cartes et leur vrai multiplicateur ;
 * - le coup, quand le gagnant de la manche a posé l'une des deux, ou quand le coup finit le duel ;
 * - ta victoire, à la fin d'un duel gagné.
 * Rien d'autre : une cinématique ne se répète pas à chaque manche (« animations calmes »). Rien ne change une valeur ; on
 * la passe d'un clic, et elle ne se joue pas sous « réduire les animations » ni pendant la pause de l'en-tête.
 */
import { EMPLACEMENTS_OBJETS, OBJETS, type Emplacement } from "../../../supabase/functions/code-discord/gaulois";
import { COMBINAISONS } from "../../../supabase/functions/code-discord/duel/main/regles";

export type PlanDeCinematique = "ouverture" | "combinaison" | "coup" | "victoire";

/** La durée de chaque plan, en millisecondes (celle de la maquette validée). */
export const DUREES_DES_PLANS: Readonly<Record<PlanDeCinematique, number>> = { ouverture: 2300, combinaison: 2100, coup: 3200, victoire: 2600 };

/** Le rang de l'armée complète dans `COMBINAISONS` : elle et ce qui vient après (la bombe H) ont leur cinématique. */
export const PREMIERE_GRANDE_COMBINAISON = COMBINAISONS.indexOf("armee");
export const estUneGrandeCombinaison = (c: number | undefined): boolean => c !== undefined && c >= PREMIERE_GRANDE_COMBINAISON && c < COMBINAISONS.length;

/** Le face-à-face : seulement au début d'un duel neuf, pas à la reprise d'un duel en cours. */
export const faceAFaceAuDebut = (manchesJouees: number, fini: boolean): boolean => manchesJouees === 0 && !fini;

export interface MancheVue {
  /** Les combinaisons des deux camps (0 : toi, 1 : l'adversaire), rangs de `COMBINAISONS`. */
  combinaisons: readonly [number, number];
  /** Le camp qui gagne la manche, -1 : personne. */
  gagnant: number;
  /** Le duel est fini après cette manche, et son verdict (1 : tu gagnes). */
  fini: boolean;
  verdict: number | null;
}
export interface PlansDeLaManche {
  combinaison: boolean;
  /** Le camp qui frappe dans la cinématique du coup, ou `null` : pas de cinématique du coup. */
  coup: 0 | 1 | null;
  victoire: boolean;
}
export function plansDeLaManche(m: MancheVue): PlansDeLaManche {
  const w = m.gagnant === 0 || m.gagnant === 1 ? m.gagnant : null;
  return {
    combinaison: estUneGrandeCombinaison(m.combinaisons[0]),
    coup: w !== null && (estUneGrandeCombinaison(m.combinaisons[w]) || m.fini) ? w : null,
    victoire: m.fini && m.verdict === 1,
  };
}

/** L'emplacement d'un objet de la garde-robe (une carte du duel est un objet), pour dessiner sa carte ; `null` s'il n'existe pas. */
export function emplacementDeLObjet(id: string): Emplacement | null {
  for (const e of EMPLACEMENTS_OBJETS) if (OBJETS[e][id]) return e;
  return null;
}

/** Le territoire en part de sa jauge, de 0 à 1 ; un maximum nul ou inconnu donne une jauge vide. */
export const partDeLaJauge = (vie: number, max: number): number => (max > 0 && Number.isFinite(vie) ? Math.max(0, Math.min(1, vie / max)) : 0);
