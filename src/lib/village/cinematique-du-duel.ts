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
 *
 * L'adversaire (30 novembre 2026) : la machine, ou contre le boss du jour, son Gaulois unique et son titre (`adversaireDuFilm`).
 *
 * Depuis le 30 novembre 2026, elles se jouent aussi entre deux membres : dans les salles en direct (sans jamais prendre sur
 * les 30 secondes de pose, `tientAvantLaPose`) et pour celui qui regarde un match (`plansVusDeCote`).
 */
import { EMPLACEMENTS_OBJETS, OBJETS, TENUE_NUE, changerModele, modeleDuGaulois, type Emplacement, type Tenue } from "../../../supabase/functions/code-discord/gaulois";
import { COMBINAISONS } from "../../../supabase/functions/code-discord/duel/main/regles";
import { enCapitales, largeurFrappee, signesInconnus } from "../jeu/ecriture";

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

/**
 * Regarder un match (30 novembre 2026) : celui qui regarde n'est pas un joueur. Les mêmes plans, vus de côté, pour l'un ou
 * l'autre camp : la combinaison d'un camp qui pose une armée complète ou une bombe H (celle du gagnant de la manche si les
 * deux en posent, une seule par manche), le coup comme ci-dessus, la victoire du vainqueur à la fin.
 */
export interface MancheVueDeCote {
  combinaisons: readonly [number, number];
  gagnant: number;
  fini: boolean;
  /** Le camp vainqueur, null : égalité, ou le match dure. */
  vainqueur: 0 | 1 | null;
}
export interface PlansVusDeCote {
  combinaison: 0 | 1 | null;
  coup: 0 | 1 | null;
  victoire: 0 | 1 | null;
}
export function plansVusDeCote(m: MancheVueDeCote): PlansVusDeCote {
  const w = m.gagnant === 0 || m.gagnant === 1 ? m.gagnant : null;
  const grands = ([0, 1] as const).filter((i) => estUneGrandeCombinaison(m.combinaisons[i]));
  return {
    combinaison: w !== null && grands.includes(w) ? w : (grands[0] ?? null),
    coup: w !== null && (estUneGrandeCombinaison(m.combinaisons[w]) || m.fini) ? w : null,
    victoire: m.fini ? m.vainqueur : null,
  };
}

/**
 * Les salles en direct ont 30 secondes par manche, comptées à partir de `ouverte_le` (après 8 secondes de révélation, ou 4
 * d'entrée au premier tour). Une cinématique ne mange jamais ce temps : elle ne se joue que si elle tient entière, avec sa
 * marge, avant que le temps de poser ne compte ; sinon elle saute. La marge (500 ms) couvre le fondu de sortie (180 ms) et un écart
 * d'horloge ou de réseau.
 */
export const MARGE_AVANT_LA_POSE = 500;
export const tientAvantLaPose = (plan: PlanDeCinematique, resteMs: number): boolean => Number.isFinite(resteMs) && resteMs >= DUREES_DES_PLANS[plan] + MARGE_AVANT_LA_POSE;

/** Un nom écrit dans la cinématique : en capitales s'il s'écrit tout entier en pixels et tient dans `NOM_DU_FILM_AU_PLUS` cases, sinon `repli`. */
export const NOM_DU_FILM_AU_PLUS = 140;
export function nomDuFilm(nom: string | null | undefined, repli: string): string {
  const c = enCapitales(nom ?? "").trim();
  return c && signesInconnus(c).length === 0 && largeurFrappee(c) <= NOM_DU_FILM_AU_PLUS ? c : repli;
}

/** L'emplacement d'un objet de la garde-robe (une carte du duel est un objet), pour dessiner sa carte ; `null` s'il n'existe pas. */
export function emplacementDeLObjet(id: string): Emplacement | null {
  for (const e of EMPLACEMENTS_OBJETS) if (OBJETS[e][id]) return e;
  return null;
}

/** Le territoire en part de sa jauge, de 0 à 1 ; un maximum nul ou inconnu donne une jauge vide. */
export const partDeLaJauge = (vie: number, max: number): number => (max > 0 && Number.isFinite(vie) ? Math.max(0, Math.min(1, vie / max)) : 0);

/** Le boss du jour qu'on affronte, tel que le serveur l'a nommé : le Gaulois unique dont il a le corps, et son titre. */
export interface BossDuFilm {
  /** L'identifiant du boss, celui de son Gaulois unique (`BossDeLaMain.id`). */
  id: string;
  titre: string;
}

/** L'adversaire que montre la cinématique : son nom à l'écran, le sujet de sa phrase pour un lecteur d'écran, sa tenue. */
export interface AdversaireDuFilm {
  nom: string;
  sujet: string;
  tenue: Tenue;
}

/**
 * L'adversaire de la cinématique. Contre la machine : « LA MACHINE » et sa tenue, comme depuis le 29 novembre 2026. Contre le
 * boss du jour : son Gaulois unique seul (le corps, sans cheveux, barbe ni objet, comme sur sa carte de l'accueil) et son
 * titre. Un boss dont l'écran ne connaît pas le corps, ou sans titre, se montre comme la machine : rien n'est inventé.
 */
export function adversaireDuFilm(boss: BossDuFilm | null, tenueDeLaMachine: Tenue): AdversaireDuFilm {
  const machine: AdversaireDuFilm = { nom: "LA MACHINE", sujet: "Le Gaulois de la machine", tenue: tenueDeLaMachine };
  const titre = boss?.titre.trim() ?? "";
  if (!boss || !titre) return machine;
  const tenue = changerModele(TENUE_NUE, boss.id);
  return modeleDuGaulois(tenue) ? { nom: titre.toUpperCase(), sujet: titre, tenue } : machine;
}

/** L'image d'un plan, en pixels (celle de `cine/moteur.ts`). */
export const LARGEUR_DU_PLAN = 1280, HAUTEUR_DU_PLAN = 720;
/**
 * Le mot dans les rayons d'or du plan « combinaison » (« FOIS 4 », ou « SCORE 342 » dans le GIF de l'annonce) : à 9 pixels
 * par case, au coin d'en haut à droite (86 % de la largeur), comme la maquette choisie. Un mot trop long pour tenir se
 * resserre (520 pixels au plus, 5 par case au moins) et recule, à 22 pixels du bord. `largeur` : le mot en cases.
 */
export function placeDuMotDOr(largeur: number, image = LARGEUR_DU_PLAN): { x: number; k: number } {
  const k = Math.max(5, Math.min(9, Math.floor(520 / Math.max(1, largeur))));
  return { x: Math.min(image * 0.86, image - 22 - (largeur * k) / 2), k };
}
