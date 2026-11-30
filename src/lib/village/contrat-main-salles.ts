/**
 * Le contrat des salles en direct de « La main de Gaulois » (phase 4 du chantier, 28 novembre 2026), entre l'écran des
 * salles et le serveur. Comme les salles de « Coup pour coup » (`contrat-salles.ts`) : deux membres en direct, le serveur
 * interrogé chaque seconde (`get_salles_main_gaulois`), sans abonnement temps réel.
 *
 * Le serveur décide de tout (migration `20261129001000_main_de_gaulois_salles`, appels `sallesDeLaMain` de
 * `src/lib/compte/api.ts`) : il apparie, mélange les pioches et tire le hasard de chaque manche, garde la main, la pioche, la
 * défausse et la pose de chacun sans les montrer à l'autre, compte le temps, résout chaque manche avec le moteur
 * (`internal.main_resoudre`, sans en changer une règle), prend et partage les mises. Ce fichier dit la forme de ses réponses,
 * ses refus et ses chiffres.
 *
 * Fonctions SQL (chacune rend l'état entier, `EtatDesSallesDeLaMain`) :
 * - `get_salles_main_gaulois()` : tout l'écran ; donne aussi des nouvelles de qui attend ;
 * - `entrer_salle_main_gaulois(p_mise, p_numero)` : entrer dans une salle avec un paquet (0 : le paquet de départ ; 1 à 3 :
 *   un paquet enregistré), fixé en entrant ; rejoint le premier qui y attend et peut jouer, sinon attend ;
 * - `defausser_salle_main_gaulois(p_match, p_manche, p_places)` : jeter de 1 à 3 cartes, une fois par manche, avant de poser ;
 * - `poser_salle_main_gaulois(p_match, p_manche, p_places)` : poser de 1 à 5 cartes face cachée ; la manche se résout quand
 *   les deux ont posé ;
 * - `jouer_chef_salle_main_gaulois(p_match, p_manche)` et `echanger_reserve_salle_main_gaulois(p_match, p_manche, p_place, p_k)` :
 *   ton chef et ta réserve, avant de poser, comme contre la machine (migration 20261130005000_main_de_gaulois_salles_deck) ;
 * - `quitter_salle_main_gaulois(p_match)` : quitter sa salle (rien n'est perdu) ; avec un match, le quitter aussi (il est
 *   perdu). Sans match, un match qui viendrait de commencer n'est jamais touché.
 *
 * Les cartes se désignent par leur place dans ton paquet (de 0 à n - 1), comme contre la machine (`contrat-main.ts`).
 *
 * Tant que l'interrupteur `internal.main_ouverte` est faux, seul le titulaire du don de statères (le pilote) voit les salles
 * (les autres reçoivent `main_fermee`) ; personne ne peut le rejoindre, alors la machine économe prend la place d'en face au
 * bout de 5 secondes, avec son paquet de défense : c'est un essai, rien n'est misé.
 */
import { CARTE_DE_LA_MAIN, CHEFS_DE_TOUS, CONTRE_ESPION, PIRATE } from "../../../supabase/functions/code-discord/duel/main/index";
import type { Camp, DeckDeLaMain, Rapport } from "../../../supabase/functions/code-discord/duel/main/index";
import type { GauloisDuDuel } from "./contrat-duel";
import type { CagnotteDeSaison, FinDeMatch } from "./contrat-salles";
import { campDuMoteur } from "./contrat-main";
import type { CampPublic, EtatV3 } from "./contrat-main";

/** Les sept salles : 0 sans mise, puis la mise de chacun des deux joueurs (`internal.main_salles_mises`). */
export const SALLES_DE_LA_MAIN = [0, 25, 50, 100, 250, 500, 1000] as const;
export type SalleDeLaMain = (typeof SALLES_DE_LA_MAIN)[number];

/** Les secondes pour poser, à chaque manche ; qui ne pose pas à temps perd le match (aucun des deux : égalité). */
export const SECONDES_PAR_MANCHE_DE_LA_MAIN = 30;
/** Les secondes de la révélation de la manche jouée, puis celles de l'entrée à la première manche, avant que le temps ne compte. */
export const SECONDES_DE_REVELATION_DE_LA_MAIN = 8;
export const SECONDES_D_ENTREE_DE_LA_MAIN = 4;
/** Les matchs misés permis par jour (heure de Paris), contre tous ; la salle sans mise n'a pas de limite. */
export const MATCHS_MISES_PAR_JOUR = 10;

/**
 * Le paquet tiré au sort (choix du pilote du 30 novembre 2026, maquette « La bourse percée » ; serveur : migration
 * 20261130009000_main_de_gaulois_salles_paquet_tire) : en salle misée, chacun entre avec son paquet ; au début du match, le
 * serveur en tire un des deux, et les deux camps le jouent avec son deck (`MatchDeLaMain.paquet_tire`). Plus de bourse :
 * sous les 28 points, un paquet bien choisi battait le paquet de départ jusqu'à 99 fois sur 100, et aucune règle de points,
 * de pièges ni de forme ne descendait sous 55 ; un paquet joué des deux côtés : 50 (`scripts/essai-main-salles-pieges.ts`).
 * La bourse et le deck en salle misée ci-dessous ne servent plus aux salles ; leurs fonctions restent au serveur.
 */

/**
 * La bourse égale des salles misées (décision du pilote du 27 novembre 2026, remplacée le 30 novembre 2026 par le paquet
 * tiré au sort) : un paquet de 28 points au plus, ce que vaut
 * le paquet de départ, et aucun familier. Les points d'une carte selon sa rareté (base, commune, peu commune, épique,
 * mystique, légendaire, de saison, divine), réglés de nouveau pour la version 2 des règles (29 novembre 2026) : une
 * légendaire, de saison ou divine coûte bien plus, deux au plus tiennent dans la bourse. Dans la salle sans mise, la
 * collection compte pleinement. L'essai : `scripts/essai-main-de-gaulois-salles.ts`.
 */
export const BOURSE_DE_SALLE = 28;
export const POINTS_DE_BOURSE: readonly number[] = [0, 1, 2, 4, 6, 12, 13, 14];

/**
 * Les jetons (choix du pilote du 27 novembre 2026, règle « Statères » de CLAUDE.md validée le 28 novembre 2026) : 100
 * statères versés au solde, montrés comme un jeton du casino, par victoire sur un autre membre (dans les salles : au combat
 * seulement) ; 6 par jour au plus, un par adversaire et par jour, seulement un jour joué avec le clan, jamais en mode GOD. Un
 * jeton gagné avant que la partie du clan du jour soit comptée attend, puis se verse (jusqu'à deux jours après).
 */
export const JETON_EN_STATERES = 100;
export const JETONS_PAR_JOUR = 6;

/** Les jetons du jour : leur valeur, combien sont gagnés aujourd'hui (au plus `au_plus`), et combien attendent d'être versés. */
export interface JetonsDuJour {
  stateres: number;
  au_plus: number;
  gagnes: number;
  en_attente: number;
}

/** Les points de bourse d'un paquet (une carte inconnue en vaut 1 000, comme au serveur). */
export const bourseDuPaquet = (ids: readonly string[]): number =>
  ids.reduce((n, id) => n + (POINTS_DE_BOURSE[CARTE_DE_LA_MAIN.get(id)?.rar ?? -1] ?? 1000), 0);
/** Pourquoi ce paquet n'entre pas dans une salle misée (null : il entre), en mots, pour le compteur de bourse. */
export function refusDeLaBourse(ids: readonly string[]): string | null {
  const n = bourseDuPaquet(ids);
  return n > BOURSE_DE_SALLE ? `Ce paquet vaut ${n} points : ${BOURSE_DE_SALLE} au plus en salle misée.` : null;
}

/*
 * Le deck en salle misée (maquette validée par le pilote le 30 novembre 2026 ; serveur : migration
 * 20261130005000_main_de_gaulois_salles_deck, `internal.main_deck_en_salle_misee`, la même règle). Mesures de
 * `scripts/essai-main-salles-deck.ts` (machines économes, 1 200 duels par ligne, contre le paquet de départ joué avec Pirate
 * et Contre-espion) :
 * - la doctrine et la fétiche ne s'achètent pas : libres. La fétiche n'y change rien (paquet le plus rare : 43,0 sans, 42,7
 *   avec) ;
 * - seulement les trois chefs de tout Gaulois : l'Armure de bronze en gagne 56,5, la Mue et la Régénération 55,0 ; les chefs
 *   des Gaulois uniques jouent dans la salle sans mise, comme les familiers ;
 * - la réserve compte dans les 28 points avec le paquet, et sans carte légendaire, de saison ni divine : une légendaire en
 *   réserve en gagne 57,6 avec le paquet de départ entier et 59,3 en la comptant dans les 28 points (le paquet allégé ne perd
 *   rien) ; une mystique en réserve n'ajoute rien au même paquet (50,5 contre 50,3 avec le paquet de départ) ;
 * - un paquet sans deck réglé joue Pirate et Contre-espion, le meilleur deck gratuit : sans deck, il ne gagnait que 36,9
 *   fois sur 100 contre lui.
 */
/** Les chefs permis en salle misée : ceux de tout Gaulois. */
export const CHEFS_EN_SALLE_MISEE: readonly number[] = CHEFS_DE_TOUS;
/** Le deck d'un paquet sans deck réglé, en salle misée : la doctrine Pirate et le chef Contre-espion. */
export const DECK_DE_SALLE_MISEE: DeckDeLaMain = { doctrine: PIRATE, chef: CONTRE_ESPION, fetiche: null, reserve: [] };
/** Les points de bourse d'un paquet et de sa réserve. */
export const bourseDuDeck = (paquet: readonly string[], reserve: readonly string[]): number => bourseDuPaquet(paquet) + bourseDuPaquet(reserve);
/** Ce qui reste dehors du deck en salle misée : un chef de Gaulois unique, une carte rare de la réserve, une carte de réserve qui dépasse la bourse. */
export type DehorsDuDeck = { raison: "chef"; chef: number } | { raison: "rare" | "bourse"; carte: string };
/**
 * Le deck que joue un paquet en salle misée, et ce qui en reste dehors : un chef de Gaulois unique, une carte rare de la
 * réserve, puis les dernières cartes de la réserve tant que paquet et réserve dépassent la bourse. Sans deck réglé :
 * `DECK_DE_SALLE_MISEE`.
 */
export function deckEnSalleMisee(paquet: readonly string[], d: DeckDeLaMain | null): { deck: DeckDeLaMain; dehors: DehorsDuDeck[] } {
  if (!d) return { deck: DECK_DE_SALLE_MISEE, dehors: [] };
  const dehors: DehorsDuDeck[] = [];
  let chef = d.chef;
  if (chef && !CHEFS_EN_SALLE_MISEE.includes(chef)) {
    dehors.push({ raison: "chef", chef });
    chef = 0;
  }
  let reserve: readonly string[] = d.reserve.filter((id) => {
    const rare = CARTE_DE_LA_MAIN.get(id)?.rare ?? true;
    if (rare) dehors.push({ raison: "rare", carte: id });
    return !rare;
  });
  while (reserve.length && bourseDuDeck(paquet, reserve) > BOURSE_DE_SALLE) {
    dehors.push({ raison: "bourse", carte: reserve.at(-1)! });
    reserve = reserve.slice(0, -1);
  }
  return { deck: { ...d, chef, reserve }, dehors };
}

/** Une salle, vue par un membre : sa mise, et rien d'autre de personne. */
export interface SalleDeLaMainVue {
  mise: SalleDeLaMain;
  /** Un autre Gaulois y attend un adversaire (ni son nom, ni rien de lui). */
  attente: boolean;
  /** Tu peux y entrer : sans mise, toujours ; misée, tu as la mise, il te reste des matchs aujourd'hui, et pas d'essai du mode GOD. */
  permise: boolean;
}

/** Ton attente dans une salle. */
export interface AttenteDeLaMain {
  mise: SalleDeLaMain;
  /** Le paquet avec lequel tu es entré : 0 le paquet de départ, 1 à 3 un paquet enregistré. */
  numero: number;
  depuis: string;
}

/** Ton camp dans un match : ton paquet, ta main et ta défausse en places du paquet, ce que tu as jeté, et ta pose en attente. */
export interface MonCampDeSalle extends CampPublic {
  numero: number;
  paquet: readonly string[];
  /** Le familier qui t'accompagne : aucun en salle misée. */
  familier: string | null;
  main: readonly number[];
  defausse: readonly number[];
  jetees: number;
  /** Les places de ta pose de cette manche, en attendant l'autre ; null tant que tu n'as pas posé. */
  pose: readonly number[] | null;
  /** Le deck en salle (30 novembre 2026) : l'état de la version 3 de ton camp, ta réserve et ta fétiche. Absents d'un match commencé avant. */
  v3?: EtatV3;
  reserve?: readonly string[];
  fetiche?: string | null;
}

/** Le camp d'en face : seulement des nombres pour sa main et sa défausse ; ce qu'il a jeté et posé cette manche, en nombre. */
export interface CampAdverseDeSalle extends CampPublic {
  familier: string | null;
  main: number;
  defausse: number;
  jetees: number;
  /** Les cartes qu'il a posées face cachée cette manche (0 : pas encore, ou le match fini). */
  posees: number;
  /** Le deck en salle : sa doctrine et son chef (sans dire s'il le prépare), ses pièges armés en nombre ; les cartes de sa main que tu vois (l'espion, l'augure). */
  v3?: EtatV3;
  vues?: readonly string[];
}

/** Une manche jouée : les cartes jetées (en nombre) et révélées (objets) de chaque camp du moteur, et le rapport du moteur. */
export interface MancheDeSalle {
  jetees: readonly [number, number];
  /** Les objets posés, dans l'ordre de `rapport.poses` : ceux du camp 0, puis du camp 1. */
  cartes: readonly [readonly string[], readonly string[]];
  rapport: Rapport;
}

/**
 * Un match, vu par un de ses joueurs. Le camp 0 du moteur est celui qui attendait, le camp 1 celui qui l'a rejoint (ou la
 * machine) ; `cote` dit lequel tu es : les rapports des manches sont dans l'ordre du moteur.
 */
export interface MatchDeLaMain {
  match: number;
  mise: SalleDeLaMain;
  /** La main est fermée : la machine tient la place d'en face, rien n'est misé ni compté. */
  essai: boolean;
  /** Le match pourra compter (la main ouverte, aucun des deux en essai du mode GOD). */
  compte: boolean;
  cote: 0 | 1;
  /**
   * En salle misée (30 novembre 2026), le paquet que le serveur a tiré au sort et que les deux camps jouent, avec son deck :
   * le tien ou celui d'en face. Null sans mise ; absent d'un serveur d'avant.
   */
  paquet_tire?: "moi" | "autre" | null;
  /** Le Gaulois d'en face ; null pendant un essai (la machine), ou si son compte a été effacé. */
  adversaire: GauloisDuDuel | null;
  /** La manche à jouer (la dernière jouée quand le match est fini). */
  manche: number;
  /** Le temps de poser commence à `ouverte_le` (après la révélation) et finit à `limite`. */
  ouverte_le: string;
  limite: string;
  fini: boolean;
  /** De ton côté : 1 gagné, -1 perdu, 0 égalité ; null tant que le match dure. */
  verdict: -1 | 0 | 1 | null;
  fin: FinDeMatch | null;
  /** En salle misée, ce que tu as reçu à la fin : le gain (gagné), ta mise (égalité), 0 (perdu) ; null sinon. */
  gain: number | null;
  cagnotte: number | null;
  /** Le jeton que ce match t'a donné ; `verse` : ses statères sont dans ton solde (sinon, ils attendent la partie du clan du jour). */
  jeton: { stateres: number; verse: boolean } | null;
  commence_le: string;
  fini_le: string | null;
  moi: MonCampDeSalle;
  autre: CampAdverseDeSalle;
  manches: readonly MancheDeSalle[];
}

/** La réponse de `get_salles_main_gaulois` (et des quatre autres fonctions des salles). */
export interface EtatDesSallesDeLaMain {
  ok: true;
  /** La main est ouverte à tous ; faux pendant l'essai du titulaire. */
  ouvert: boolean;
  /** L'heure du serveur, pour compter le temps de la manche sans se fier à l'horloge de l'appareil. */
  maintenant: string;
  /** Ton solde, pour la bourse de la barre du jeu. */
  solde: number;
  /** Tu es en essai du mode GOD : les salles misées te sont fermées. */
  god: boolean;
  salles: readonly SalleDeLaMainVue[];
  regles: {
    secondes: number;
    revelation: number;
    entree: number;
    part_cagnotte: number;
    par_jour: number;
    bourse: number;
    points: readonly number[];
  };
  jour: { jour: string; joues: number; au_plus: number };
  jetons: JetonsDuJour;
  cagnotte: CagnotteDeSaison;
  attente: AttenteDeLaMain | null;
  match: MatchDeLaMain | null;
  /** Ton dernier match fini depuis moins de 10 minutes, pour en montrer l'issue. */
  dernier: MatchDeLaMain | null;
}

/**
 * Les refus propres aux salles de la main (leur message est dans `src/lib/compte/errors.ts`) ; s'y ajoutent ceux de la main
 * (`main_fermee`, `paquet_inconnu`, `paquet_non_possede`, `familier_non_possede`, `paquet_refuse`, `mauvaise_manche`,
 * `cartes_invalides`, `defausse_refusee`, `pose_refusee`), des salles du duel (`salle_inconnue`, `match_en_cours`,
 * `trop_de_matchs`, `match_inconnu`, `match_fini`), du village (`solde_insuffisant`, `mode_god`) et de tout le site.
 */
export const REFUS_DES_SALLES_DE_LA_MAIN = [
  /** En salle misée : le paquet dépasse la bourse (detail : { bourse, au_plus }). Plus envoyé depuis le paquet tiré au sort. */
  "bourse_depassee",
  /** Tes cartes sont déjà posées pour cette manche. */
  "cartes_deja_posees",
] as const;
export type RefusDesSallesDeLaMain = (typeof REFUS_DES_SALLES_DE_LA_MAIN)[number];

/**
 * Un camp d'un match rebâti pour le moteur, comme `campDuMoteur` contre la machine : pour montrer avant de poser ce que le
 * serveur calculera (`scoreDe`, `refusDeLaPose`, `refusDeLaDefausse`). Du camp d'en face, ni paquet, ni main, ni défausse :
 * le score d'une pose ne lit de lui que son territoire.
 */
export const campDeSalleDuMoteur = (c: MonCampDeSalle | CampAdverseDeSalle): Camp =>
  typeof c.main === "number" ? campDuMoteur({ ...(c as CampAdverseDeSalle), familier: [-1, 0] }) : campDuMoteur(c as MonCampDeSalle);
