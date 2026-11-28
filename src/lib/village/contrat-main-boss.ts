/**
 * Le contrat du boss du jour et des gains de « La main de Gaulois » (phase 5 du chantier, 28 novembre 2026), entre l'écran
 * et le serveur (migration 20261129002000_main_de_gaulois_boss, appels `mainDeGauloisBoss` de `src/lib/compte/api.ts`) :
 * - `get_boss_main_gaulois()` : le boss du jour, les adversaires déjà affrontés aujourd'hui et les pas qu'il reste à gagner
 *   (`GainsDeLaMain`) ;
 * - `commencer_boss_main_gaulois(p_numero)` : une partie contre le boss du jour, avec le paquet de départ (0) ou un paquet
 *   enregistré (1 à 3) ; elle se joue ensuite comme une partie contre la machine (`mainDeGaulois.defausser`, `poser`,
 *   `abandonner`, forme `PartieDeLaMain` de `contrat-main.ts`).
 *
 * Les gains : jamais de statère. Une victoire comptée (le jeu ouvert, pas d'essai du mode GOD), dans la première partie du
 * jour contre ce même adversaire (une machine ou le boss), donne `PAS_PAR_VICTOIRE_DE_LA_MAIN` pas du pass, tant qu'il reste
 * une des `VICTOIRES_AVEC_PAS_PAR_JOUR` victoires du jour qui en donnent, partagées avec « Coup pour coup ». Une victoire
 * comptée sur le boss du jour part sur Discord en image : la plus belle combinaison de la partie.
 *
 * Les refus : ceux de `REFUS_DE_LA_MAIN` (contrat-main.ts), et `pas_de_boss`.
 */
import type { NiveauDeLaMain, PartieDeLaMain } from "./contrat-main";

/**
 * Les pas d'une victoire qui en donne, et les victoires du jour qui en donnent : les mêmes que « Coup pour coup »
 * (`PAS_PAR_VICTOIRE` et `VICTOIRES_AVEC_PAS_PAR_JOUR` de `contrat-duel.ts`, égalité vérifiée par le test du serveur ; pas
 * importés d'ici, pour que l'écran de la main ne charge pas le contrat du duel).
 */
export const PAS_PAR_VICTOIRE_DE_LA_MAIN = 5;
export const VICTOIRES_AVEC_PAS_DE_LA_MAIN = 4;

/** Le boss du jour, tel que le serveur le joue. */
export interface BossDuJourDeLaMain {
  boss: string;
  titre: string;
  /** La famille du thème de son paquet. */
  theme: string;
  paquet: readonly string[];
  familier: string;
  /** Le territoire qu'il a en plus au départ. */
  territoire: number;
  niveau: NiveauDeLaMain;
}

/** La première partie du jour contre un adversaire : celle qui compte. */
export interface PremierePartieDuJour {
  partie: number;
  compte: boolean;
  fini: boolean;
  verdict: -1 | 0 | 1 | null;
  /** Les pas qu'elle a donnés, ou null. */
  pas: number | null;
}

export interface GainsDeLaMain {
  ok: true;
  /** Le jour de Paris. */
  jour: string;
  boss: BossDuJourDeLaMain | null;
  /** La première partie du jour contre le boss, ou null s'il n'a pas encore été affronté. */
  contre_le_boss: PremierePartieDuJour | null;
  /** Les machines déjà affrontées aujourd'hui, et la première partie contre chacune. */
  machines: readonly (PremierePartieDuJour & { niveau: NiveauDeLaMain })[];
  /** Les victoires du jour qui ont déjà donné des pas, dans les deux duels ensemble. */
  victoires_avec_pas: { prises: number; au_plus: number; pas: number };
  /** La partie en cours, et son boss (null : contre une machine). */
  en_cours: { partie: number; boss: string | null } | null;
  /** La dernière partie finie : son boss, ses pas. */
  derniere: { partie: number; boss: string | null; pas: number | null; compte: boolean; verdict: -1 | 0 | 1 } | null;
}

export interface PartieDuBossRendue {
  ok: true;
  partie: PartieDeLaMain;
  boss: string;
}

/** Ce qu'une partie peut encore rapporter, en mots, avant de la commencer (null : rien à dire). */
export function ceQuIlResteAGagner(g: GainsDeLaMain, contre: { boss: true } | { niveau: NiveauDeLaMain }): string | null {
  const premiere = "boss" in contre ? g.contre_le_boss : (g.machines.find((m) => m.niveau === contre.niveau) ?? null);
  if (premiere) return "Déjà affronté aujourd'hui : cette partie se joue pour le plaisir.";
  const reste = g.victoires_avec_pas.au_plus - g.victoires_avec_pas.prises;
  if (reste <= 0) return `Les ${g.victoires_avec_pas.au_plus} victoires du jour qui donnent des pas sont faites.`;
  return `Une victoire : ${g.victoires_avec_pas.pas} pas du pass (${reste} victoire${reste > 1 ? "s" : ""} avec pas aujourd'hui).`;
}
