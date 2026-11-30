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
 * L'adversaire (30 novembre 2026) : la machine, ou contre le boss du jour, son Gaulois unique et son titre, dans le film et sur
 * la planche (`adversaireDuDuel`), avec son familier (`familierDuBoss`).
 *
 * Depuis le 30 novembre 2026, elles se jouent aussi entre deux membres : dans les salles en direct (sans jamais prendre sur
 * les 30 secondes de pose, `tientAvantLaPose`) et pour celui qui regarde un match (`plansVusDeCote`).
 */
import { EMPLACEMENTS_OBJETS, OBJETS, TENUE_NUE, changerModele, modeleDuGaulois, type Emplacement, type Tenue } from "../../../supabase/functions/code-discord/gaulois";
import { COMBINAISONS, familierDuDuel } from "../../../supabase/functions/code-discord/duel/main/regles";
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

/** Le boss du jour qu'on affronte, tel que le serveur l'a nommé : le Gaulois unique dont il a le corps, son titre, son familier. */
export interface BossDuDuel {
  /** L'identifiant du boss, celui de son Gaulois unique (`BossDeLaMain.id`). */
  id: string;
  titre: string;
  /** Son familier (un familier de la garde-robe), s'il est connu. */
  familier?: string | null;
}

/** L'adversaire que montrent la cinématique et la planche. */
export interface AdversaireDuDuel {
  /** Son nom en capitales : la plaque du film et les annonces (« LA MACHINE »). */
  nom: string;
  /** Le nom sur sa carte et dans le journal de la manche (« MACHINE »). */
  carte: string;
  /** Qui il est, en début de phrase (« La machine »). */
  qui: string;
  /** Son complément (« de la machine », « du Dragon rouge »). */
  de: string;
  /** Qui frappe dans le film, pour un lecteur d'écran (« Le Gaulois de la machine », « Le Dragon rouge »). */
  sujet: string;
  tenue: Tenue;
}

/** « de » devant un titre, contracté comme en français : « du Dragon rouge », « de l'Axolotl du lagon », « des … ». */
export function deVantLeTitre(titre: string): string {
  if (/^le /i.test(titre)) return `du ${titre.slice(3)}`;
  if (/^les /i.test(titre)) return `des ${titre.slice(4)}`;
  if (/^(la |l')/i.test(titre)) return `de ${titre.charAt(0).toLowerCase()}${titre.slice(1)}`;
  return `de ${titre}`;
}

/**
 * L'adversaire du duel. Contre la machine : « LA MACHINE » et sa tenue, comme depuis le 29 novembre 2026. Contre le boss du
 * jour (30 novembre 2026, le film puis la planche) : son Gaulois unique seul (le corps, sans cheveux, barbe ni objet, comme
 * sur sa tuile de l'accueil) et son titre. Un boss dont l'écran ne connaît pas le corps, ou sans titre, se montre comme la
 * machine : rien n'est inventé.
 */
export function adversaireDuDuel(boss: BossDuDuel | null, tenueDeLaMachine: Tenue): AdversaireDuDuel {
  const machine: AdversaireDuDuel = { nom: "LA MACHINE", carte: "MACHINE", qui: "La machine", de: "de la machine", sujet: "Le Gaulois de la machine", tenue: tenueDeLaMachine };
  const titre = boss?.titre.trim() ?? "";
  if (!boss || !titre) return machine;
  const tenue = changerModele(TENUE_NUE, boss.id);
  if (!modeleDuGaulois(tenue)) return machine;
  const nom = titre.toUpperCase();
  return { nom, carte: nom, qui: titre, de: deVantLeTitre(titre), sujet: titre, tenue };
}

/**
 * La largeur d'un titre d'annonce ou de résultat sur la planche, en cases de la frappée : celle de « LA MACHINE GAGNE », que
 * la planche montrait déjà à cette place, sur téléphone aussi. Le nom d'un boss plus large passe sur deux lignes.
 */
export const TITRE_AU_PLUS = largeurFrappee("LA MACHINE GAGNE");

/** Un titre en une ligne s'il tient, sinon en deux lignes les plus égales possible, coupées entre deux mots. */
export function titreEnLignes(titre: string, max = TITRE_AU_PLUS): string[] {
  if (largeurFrappee(titre) <= max) return [titre];
  const mots = titre.split(" ");
  let mieux = [titre], plusLarge = Infinity;
  for (let k = 1; k < mots.length; k++) {
    const lignes = [mots.slice(0, k).join(" "), mots.slice(k).join(" ")];
    const l = Math.max(...lignes.map(largeurFrappee));
    if (l < plusLarge) [mieux, plusLarge] = [lignes, l];
  }
  return mieux;
}

/**
 * Le familier du boss sur la planche : le sien, s'il est connu et que la partie le confirme (le serveur ne dit que la famille
 * et la rareté du familier d'en face) ; sinon `null`, et la planche en montre un de cette famille et de cette rareté.
 */
export function familierDuBoss(boss: BossDuDuel | null, enFace: readonly [number, number]): string | null {
  const id = boss?.familier;
  if (!id) return null;
  const c = familierDuDuel(id);
  return c && c[0] === enFace[0] && c[1] === enFace[1] ? id : null;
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
