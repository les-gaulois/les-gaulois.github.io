/**
 * Ce que le serveur rend à l'écran de « La grande table » (poker en direct du casino, 28 novembre 2026) : l'état
 * entier de la table, relu environ chaque seconde par tous ceux qui la regardent. Le serveur bat, distribue, compte le
 * temps et tient les jetons ; l'écran ne fait que montrer. Les cartes d'un joueur ne sont rendues qu'à lui, et à tous
 * seulement quand elles se montrent à l'abattage.
 */
import type { Tenue } from "../gaulois";
import type { CarteDuPoker } from "./casino/poker";
import type { DernierGeste, GestesPermis, TourDeLaDonne } from "./casino/grande-table";

/** `repos` : pas de partie, la table attend deux Gaulois ; `appel` : la file est appelée ; `jeu` : une partie se joue ; `fin` : ses résultats. */
export type PhaseDeLaTable = "repos" | "appel" | "jeu" | "fin";

export interface PlaceDeLaTable {
  place: number;
  pseudo: string;
  tenue: Tenue | null;
  moi: boolean;
  tapis: number;
  /** Misé dans ce tour d'enchères. */
  mise: number;
  couche: boolean;
  /** Plus de jetons : il regarde la fin de la partie. */
  elimine: boolean;
  /** A manqué deux temps de parole de suite : couché d'office jusqu'à « Je reviens ». */
  absent: boolean;
  /** Ses deux cartes : les siennes pour lui ; pour les autres, seulement montrées à l'abattage ; `null` : cachées. */
  cartes: CarteDuPoker[] | null;
  /** A des cartes dans la donne (couché ou non) : l'écran montre leur dos. */
  aDesCartes: boolean;
  dernier: { geste: DernierGeste; montant: number } | null;
}

export interface GainMontre {
  place: number;
  montant: number;
  pot: number;
  /** Le nom de la main (« Paire de rois ») et ses cinq cartes ; `null` : les autres se sont couchés, rien n'est montré. */
  main: string | null;
  cinq: CarteDuPoker[] | null;
}

/** Un fait de la partie, pour le fil : l'écran l'écrit en mots. */
export type FaitDeLaTable =
  | { n: number; quoi: "donne"; donne: number; petite: number; grosse: number }
  | { n: number; quoi: "geste"; pseudo: string; geste: DernierGeste; montant: number }
  | { n: number; quoi: "tableau"; tour: TourDeLaDonne; cartes: CarteDuPoker[] }
  | { n: number; quoi: "gain"; pseudo: string; montant: number; main: string | null }
  | { n: number; quoi: "elimine"; pseudo: string }
  | { n: number; quoi: "partie"; pseudo: string | null; partie: number };

export interface DansLaFile {
  rang: number;
  pseudo: string;
  tenue: Tenue | null;
  moi: boolean;
  /** Pendant l'appel : il a dit « Je suis là » (sa cave est prise). */
  pret: boolean;
}

export interface ResultatDeLaPartie {
  pseudo: string;
  tenue: Tenue | null;
  moi: boolean;
  /** Les jetons qui lui restent, rendus en statères. */
  jetons: number;
  /** Ce qu'il gagne ou perd par rapport à sa cave. */
  net: number;
  /** 1 : le dernier avec des jetons (ou le plus gros tapis à la fin de la dernière donne). */
  rang: number;
}

export interface EtatDeLaTable {
  ok: true;
  /** L'horloge du serveur, pour compter le temps de parole juste sur chaque appareil. */
  maintenant: string;
  phase: PhaseDeLaTable;
  partie: number | null;
  donne: number;
  donnes_au_plus: number;
  cave: number;
  blindes: [number, number];
  tour: TourDeLaDonne | null;
  tableau: CarteDuPoker[];
  pots: { montant: number }[];
  bouton: number | null;
  a_qui: number | null;
  /** La fin du temps de parole de `a_qui`, ou de l'appel de la file. */
  jusqu_a: string | null;
  places: PlaceDeLaTable[];
  /** Les gains de la donne qui vient de finir, montrés quelques secondes. */
  gains: GainMontre[] | null;
  fil: FaitDeLaTable[];
  file: DansLaFile[];
  /** Ceux qui regardent en ce moment (une lecture dans les dix dernières secondes), joueurs compris. */
  regardent: number;
  resultats: ResultatDeLaPartie[] | null;
  moi: {
    place: number | null;
    rang: number | null;
    gestes: GestesPermis | null;
    /** Mode GOD : on regarde seulement. */
    god: boolean;
    solde: number | null;
  };
}

