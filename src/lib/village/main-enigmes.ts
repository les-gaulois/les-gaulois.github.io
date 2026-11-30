/**
 * Les énigmes de « La main de Gaulois » (phase 5 du chantier, 28 novembre 2026) : les défis de « Coup pour coup » refaits en
 * énigmes. Une situation de duel est donnée (les deux territoires, la manche, ce qui passe d'une manche à l'autre), la pose de
 * la machine est montrée face visible, et tu as ta main : trouve la pose qui gagne le duel tout de suite. Le moteur juge
 * (`resoudre`), et dit la solution (`meilleurePose`, `scoreDe`).
 *
 * Les situations viennent de vrais duels entre deux machines économes (`scripts/fabriquer-enigmes-main.ts`, qui écrit
 * `main-enigmes-liste.ts`) : on garde une manche où peu de poses de la main gagnent. Aucune carte n'y a de chance (pas de
 * mystique, légendaire, saison ni divine) et aucun familier des Drôles : la même pose donne toujours le même résultat.
 *
 * Elles se jouent dans le navigateur, sans serveur ni gain, comme les défis de « Coup pour coup » ; les énigmes réussies se
 * gardent dans le navigateur (`localStorage`, une commodité : rien ne se perd qui compte).
 */
import { CHAMPS_DU_BONUS, COMBINAISONS, ECONOME, JOUEUR, bonusDe, campDeLaV3, cartesDuPaquet, hasardDe, meilleurePose, refusDeLaPose, resoudre, scoreDe } from "../../../supabase/functions/code-discord/duel/main/index";
import type { Camp, CarteDeLaMain, Duel, Rapport } from "../../../supabase/functions/code-discord/duel/main/index";
import { ENIGMES_DE_LA_MAIN } from "./main-enigmes-liste";

/** Un camp d'une énigme, au moment de poser. Les champs sont ceux du `Camp` du moteur ; `cartes` est la main (toi) ou la pose (la machine). */
export interface CampDEnigme {
  cartes: readonly string[];
  vie: number;
  vieMax: number;
  elan: number;
  pan: number;
  coupBonus: number;
  fuseeFaite: boolean;
  limite: number;
  moins: number;
  saign: number;
  basUses: number;
  perte: number;
  /** Le familier : sa famille (-1 aucun, jamais les Drôles) et son chiffre. */
  comp: number;
  compN: number;
  /** La manche d'avant : 1 gagnée, -1 perdue, 0 aucune. */
  issue: number;
  /**
   * Version 3 : les manches perdues d'affilée (la revanche), le dernier souffle de la manche, et combien de fois chaque carte
   * de la main a déjà été posée (la montée en puissance) ; absents : 0. Une énigme ne naît jamais d'une manche où un piège
   * attend sur la planche ou une carte est prise.
   */
  serieP?: number;
  souffle?: number;
  posees?: Readonly<Record<string, number>>;
}

export interface EnigmeDeLaMain {
  id: string;
  /** 1 facile, 2 moyenne, 3 rusée (le plus gros score ne gagne pas). */
  niveau: 1 | 2 | 3;
  /** La manche (l'usure frappe dès la 12e) et son front (rang dans `FRONTS`). */
  manche: number;
  front: number;
  toi: CampDEnigme;
  /** La machine : `cartes` est sa pose, montrée face visible. */
  machine: CampDEnigme;
  /** Une pose qui gagne (des rangs dans ta main), et combien de poses permises gagnent parmi combien. */
  solution: readonly number[];
  gagnantes: number;
  permises: number;
}

export const NIVEAUX_DES_ENIGMES = ["facile", "moyenne", "rusée"] as const;
export const ENIGMES = ENIGMES_DE_LA_MAIN;
export const enigmeParId = (id: string): EnigmeDeLaMain | null => ENIGMES.find((e) => e.id === id) ?? null;

/** Un camp du moteur, rebâti depuis l'énigme : ses cartes sont toute sa main, dans l'ordre. */
export function campDeLEnigme(c: CampDEnigme, machine: number, manche: number, front: number): Camp {
  const paquet = cartesDuPaquet(c.cartes);
  return {
    paquet, pioche: [], main: paquet.map((_, i) => i), defausse: [], vie: c.vie, vieMax: c.vieMax, elan: c.elan, elanP: 0, gelP: 0,
    saign: c.saign, basUses: c.basUses, pan: c.pan, coupBonus: c.coupBonus, fuseeFaite: c.fuseeFaite, limite: c.limite, machine,
    moins: c.moins, moinsP: 0, perte: c.perte, defausses: 0, comp: c.comp, compN: c.compN, num: manche, front, issue: c.issue,
    ...campDeLaV3(),
    serieP: c.serieP ?? 0,
    souffle: c.souffle ?? 0,
    poseesId: { ...(c.posees ?? {}) },
  };
}

/** Le duel de l'énigme, prêt à résoudre la manche (une graine quelconque : aucune chance n'y joue). */
export function duelDeLEnigme(e: EnigmeDeLaMain): Duel {
  return { camps: [campDeLEnigme(e.toi, JOUEUR, e.manche, e.front), campDeLEnigme(e.machine, ECONOME, e.manche, e.front)], num: e.manche, hasard: hasardDe(1), fini: null };
}

/** Le masque sur ta main d'une liste de rangs (0 à 7). */
export const masqueDe = (rangs: readonly number[]): number => rangs.reduce((m, i) => m | (1 << i), 0);
const rangsDu = (mask: number, n: number): number[] => [...Array(n).keys()].filter((i) => mask & (1 << i));

/** Pourquoi cette pose n'est pas permise (null : elle l'est). */
export function refusDeLaPoseDEnigme(e: EnigmeDeLaMain, rangs: readonly number[]): string | null {
  const G = duelDeLEnigme(e);
  return refusDeLaPose(G.camps[0], masqueDe(rangs));
}

/** Ce que donne une pose : gagné (la machine tombe et toi non, ou tu restes devant), et le rapport du moteur. */
export function jouerLEnigme(e: EnigmeDeLaMain, rangs: readonly number[]): { gagne: boolean; rapport: Rapport } {
  const G = duelDeLEnigme(e), mask = masqueDe(rangs);
  const refus = refusDeLaPose(G.camps[0], mask);
  if (refus) throw new Error(refus);
  const rapport = resoudre(G, [mask, (1 << e.machine.cartes.length) - 1]);
  return { gagne: rapport.fini?.gagnant === 0, rapport };
}

/** Le score et la combinaison d'une pose, avant de la jouer (ce que l'écran montre). */
export function scoreDeLEnigme(e: EnigmeDeLaMain, rangs: readonly number[]): [number, number] {
  const G = duelDeLEnigme(e), toi = G.camps[0];
  return scoreDe(rangs.map((i) => toi.paquet[i]!), toi, G.camps[1]);
}

/** Le score de la pose de la machine. */
export function scoreDeLaMachine(e: EnigmeDeLaMain): [number, number] {
  const G = duelDeLEnigme(e), m = G.camps[1];
  return scoreDe(m.paquet, m, G.camps[0]);
}

/** Toutes les poses permises de ta main et celles qui gagnent (masques). */
export function posesDeLEnigme(e: EnigmeDeLaMain): { permises: number[]; gagnantes: number[] } {
  const n = e.toi.cartes.length, permises: number[] = [], gagnantes: number[] = [];
  const G0 = duelDeLEnigme(e);
  for (let m = 1; m < 1 << n; m++) {
    if (refusDeLaPose(G0.camps[0], m)) continue;
    permises.push(m);
    if (jouerLEnigme(e, rangsDu(m, n)).gagne) gagnantes.push(m);
  }
  return { permises, gagnantes };
}

/** La pose qui fait le plus gros score (celle que choisirait la machine gloutonne) : dans une énigme rusée, elle ne gagne pas. */
export function plusGrosScore(e: EnigmeDeLaMain): number[] {
  const G = duelDeLEnigme(e);
  return rangsDu(meilleurePose(G.camps[0], G.camps[1], 0), e.toi.cartes.length);
}

/** Le nom d'une combinaison à l'écran. */
export const NOMS_DES_COMBINAISONS: Readonly<Record<(typeof COMBINAISONS)[number], string>> = {
  rien: "Rien",
  assaut2: "Assaut groupé de 2",
  assaut3: "Assaut groupé de 3",
  alliance: "Alliance",
  armee: "Armée complète",
  bombeH: "Bombe H",
};
export const nomDeLaCombinaison = (rang: number): string => NOMS_DES_COMBINAISONS[COMBINAISONS[rang] ?? "rien"];

/** L'indice d'une énigme : la combinaison de la solution ; dans une rusée, que le plus gros score ne suffit pas. */
export function indiceDe(e: EnigmeDeLaMain): string {
  const [, comb] = scoreDeLEnigme(e, e.solution);
  const c = comb ? `Une solution fait : ${nomDeLaCombinaison(comb).toLowerCase()}.` : "Une solution ne fait aucune combinaison.";
  return e.niveau === 3 ? `Le plus gros score ne suffit pas : regarde ce que font les cartes en plus du coup. ${c}` : c;
}

/** Une énigme est-elle juste : aucune chance, aucun familier des Drôles, des cartes connues, une solution qui gagne. */
export function refusDeLEnigme(e: EnigmeDeLaMain): string | null {
  const toutes: CarteDeLaMain[] = [...cartesDuPaquet(e.toi.cartes), ...cartesDuPaquet(e.machine.cartes)];
  if (toutes.some((c) => c.rar >= 4)) return "une carte a une chance";
  if (e.toi.comp === 4 || e.machine.comp === 4) return "un familier des Drôles";
  if (e.toi.cartes.length < 1 || e.toi.cartes.length > 8 || e.machine.cartes.length < 1 || e.machine.cartes.length > 6) return "une main de taille fausse";
  if (refusDeLaPoseDEnigme(e, e.solution)) return "une solution pas permise";
  if (!jouerLEnigme(e, e.solution).gagne) return "une solution qui ne gagne pas";
  return null;
}

/** Le bonus de l'alliance active d'un camp, en mots courts (pour la situation). */
export function bonusDeLAlliance(pan: number): readonly (readonly [string, number])[] {
  const b = bonusDe(pan);
  return CHAMPS_DU_BONUS.map((k) => [k, b[k]] as const).filter(([, v]) => v !== 0);
}

/** La clé du navigateur où se gardent les énigmes réussies (une liste d'identifiants). */
export const CLE_DES_ENIGMES = "mg-enigmes-1";
export function lireLesEnigmesReussies(): Set<string> {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(CLE_DES_ENIGMES) ?? "[]");
    return new Set(Array.isArray(l) ? l.filter((x): x is string => typeof x === "string" && !!enigmeParId(x)) : []);
  } catch {
    return new Set();
  }
}
export function noterLEnigmeReussie(id: string): Set<string> {
  const s = lireLesEnigmesReussies();
  s.add(id);
  try {
    localStorage.setItem(CLE_DES_ENIGMES, JSON.stringify([...s]));
  } catch {
    /* navigation privée : la réussite ne se garde pas */
  }
  return s;
}
