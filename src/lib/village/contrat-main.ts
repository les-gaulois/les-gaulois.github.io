/**
 * Le contrat de « La main de Gaulois », le nouveau duel de cartes de « Mon Gaulois » (chantier du 28 novembre 2026), entre
 * l'écran et le serveur. Le serveur décide de tout : il tire la graine, garde la main, la pioche et la pose de la machine,
 * résout chaque manche en SQL avec le même moteur que `supabase/functions/code-discord/duel/main/` (au bit près). Ce fichier
 * dit la forme de ses réponses, ses codes de refus et ses chiffres ; les règles sont dans le moteur, que l'écran emploie pour
 * montrer la combinaison et son score avant de poser (`campDuMoteur`, puis `scoreDe` ou `detailDuScore`).
 *
 * Fonctions SQL (migration 20261128002000_main_de_gaulois, appelées par `mainDeGaulois` de `src/lib/compte/api.ts`) :
 * - `get_main_gaulois()` : tout l'écran d'un coup (`EtatDeLaMain`) ;
 * - `enregistrer_paquet_main_gaulois(p_numero, p_cartes, p_familier)` : un des trois paquets enregistrés, avec son familier ;
 *   le premier enregistré devient le paquet de défense (`PaquetsDeLaMain`) ;
 * - `choisir_defense_main_gaulois(p_numero)` : le paquet de défense (`PaquetsDeLaMain`) ;
 * - `commencer_main_gaulois(p_niveau, p_numero)` : une partie contre la machine, avec le paquet de départ (0) ou un paquet
 *   enregistré (1 à 3) ; la première manche est ouverte : la machine a déjà jeté et posé, face cachée (`PartieDeLaMainRendue`) ;
 * - `defausser_main_gaulois(p_partie, p_manche, p_places)` : ta défausse de la manche (`PartieDeLaMainRendue`) ;
 * - `poser_main_gaulois(p_partie, p_manche, p_places)` : ta pose ; la manche se résout, la suivante s'ouvre ou la partie
 *   finit ; la dernière entrée de `manches` dit ce qui s'est passé (`PartieDeLaMainRendue`) ;
 * - `abandonner_main_gaulois(p_partie)` : la partie est perdue (`PartieDeLaMainRendue`).
 *
 * Version 3 (migration 20261130003000_main_de_gaulois_v3) :
 * - `regler_deck_main_gaulois(p_numero, p_doctrine, p_chef, p_fetiche, p_reserve)` : le deck d'un paquet (0 : celui de
 *   départ), sa doctrine, son chef, sa fétiche et sa réserve (`DecksDeLaMain`) ;
 * - `jouer_chef_main_gaulois(p_partie, p_manche)` : ton chef ; la relance pioche tout de suite (`piochees`), un autre chef se
 *   prépare pour la pose de la manche, ou se retire (`ChefJoue`) ;
 * - `echanger_reserve_main_gaulois(p_partie, p_manche, p_place, p_k)` : une carte de ta main contre une de ta réserve, une
 *   fois par duel (`ReserveEchangee`).
 *
 * Une carte en jeu se désigne par sa place dans le paquet (de 0 à n - 1) : `paquet[place]` est l'objet. Les places envoyées
 * doivent être dans ta main, chacune une fois.
 *
 * Tant que l'interrupteur `internal.main_ouverte` est faux, seul le titulaire du don de statères (le pilote) voit et joue :
 * pour tout autre compte, ces fonctions refusent `main_fermee`. Rien ne se gagne encore, même ouvert : aucun statère, aucun
 * pas du pass, aucune annonce. `compte` dit seulement si la partie pourra l'être (jeu ouvert, pas d'essai du mode GOD).
 */
import { JOUEUR, campDeLaV3, cartesDuPaquet } from "../../../supabase/functions/code-discord/duel/main/index";
import type { Camp, Rapport } from "../../../supabase/functions/code-discord/duel/main/index";

/** Les machines, de la plus facile à la plus dure. */
export const NIVEAUX_DE_LA_MAIN = ["hasard", "glouton", "econome"] as const;
export type NiveauDeLaMain = (typeof NIVEAUX_DE_LA_MAIN)[number];
/** Le numéro de chaque machine dans le moteur (`GLOUTON`, `ECONOME`, `HASARD`). */
export const MACHINE_DU_NIVEAU: Readonly<Record<NiveauDeLaMain, number>> = { glouton: 0, econome: 1, hasard: 2 };

/** Les places des paquets enregistrés, et le numéro du paquet de départ (que tout membre joue sans posséder ses cartes). */
export const PAQUETS_ENREGISTRES = 3;
export const PAQUET_DE_DEPART = 0;
export type NumeroDePaquet = 1 | 2 | 3;

/** Une partie laissée sans rien jouer pendant ce temps est perdue par abandon. */
export const HEURES_AVANT_ABANDON = 24;

/** Ce qui empêche de jouer un paquet enregistré (son `refus`), ou de l'enregistrer. */
export type RefusDuPaquet = "paquet_refuse" | "paquet_non_possede" | "familier_non_possede";

/** Un paquet enregistré. */
export interface PaquetEnregistre {
  numero: NumeroDePaquet;
  /** Les objets du paquet, de 20 à 30. */
  cartes: readonly string[];
  /** Le familier qui l'accompagne tout le duel ; null : aucun. */
  familier: string | null;
  /** Le paquet de défense, celui que la machine jouera quand un autre membre te défiera (plus tard). */
  defense: boolean;
  maj_le: string;
  /** Pourquoi il ne se joue plus (une carte vendue, un familier perdu…), ou null. */
  refus: RefusDuPaquet | null;
}

/**
 * Le côté public d'un camp : les champs de `internal.main_camp` (ceux du `Camp` du moteur, en snake_case), sauf les fiches des
 * cartes, l'ordre de la pioche et qui joue. `bonus` est celui de l'alliance active (`pan`, -1 : aucune), dans l'ordre de
 * `CHAMPS_DU_BONUS`.
 */
export interface CampPublic {
  vie: number;
  vie_max: number;
  elan: number;
  elan_p: number;
  gel_p: number;
  saign: number;
  bas_uses: number;
  pan: number;
  bonus: readonly number[];
  coup_bonus: number;
  fusee_faite: boolean;
  limite: number;
  moins: number;
  moins_p: number;
  perte: number;
  /** Les défausses qui restent cette manche (0 ou 1). */
  defausses: number;
  /** Le familier dans le moteur : sa famille (-1 : aucun, 0 Ferme à 4 Drôles) et son chiffre. */
  comp: number;
  comp_n: number;
  /** Le nombre de cartes de la pioche (jamais leur ordre). */
  pioche: number;
  /** La manche en cours, son front (rang dans `FRONTS`) et l'issue de la manche d'avant (1 gagnée, -1 perdue, 0 aucune). */
  num: number;
  front: number;
  issue: number;
}

/**
 * L'état de la version 3 d'un camp, avec les noms du `Camp` du moteur (`internal.main_v3_json`) ; pour la machine, son chef
 * de la manche et ses pièges armés restent cachés (une place et une sorte à -1) jusqu'à la fin, et ses poses ne se disent pas.
 * Absent d'une partie commencée avant la version 3.
 */
export type EtatV3 = Pick<Camp, "doctrine" | "chef" | "chefFait" | "chefCetteManche" | "armes" | "poseesId" | "serieP" | "souffle" | "automate" | "otages" | "reserveFaite" | "piocheMoins" | "sansDefausse">;

/** Ton camp : ton paquet (les cartes prises au débarquement et entrées de la réserve comprises), ta main et ta défausse en places du paquet. */
export interface MonCamp extends CampPublic {
  paquet: readonly string[];
  familier: string | null;
  main: readonly number[];
  defausse: readonly number[];
  /** Les cartes que tu as jetées cette manche. */
  jetees: number;
  v3?: EtatV3;
  /** Ta réserve (des objets) et ta fétiche (null : aucune). */
  reserve?: readonly string[];
  fetiche?: string | null;
}

/** Le camp de la machine : seulement des nombres pour sa main et sa défausse ; ce qu'elle a jeté et posé, en nombre de cartes. */
export interface CampDeLaMachine extends CampPublic {
  /** Son familier : sa famille (0 Ferme à 4 Drôles) et sa rareté (0 commun ou 1 peu commun). */
  familier: readonly [number, number];
  main: number;
  defausse: number;
  /** Les cartes qu'elle a jetées puis posées face cachée cette manche, avant toi (0 quand la partie est finie). */
  jetees: number;
  posees: number;
  v3?: EtatV3;
  /** Les cartes de sa main (hors de sa pose) que tu vois : une avec la doctrine de l'espion, toutes sous l'augure. */
  vues?: readonly string[];
}

/** Une manche jouée : les cartes jetées (en nombre), les cartes révélées (objets) et le rapport du moteur. */
export interface MancheDeLaMain {
  jetees: readonly [number, number];
  /** Les objets posés, dans l'ordre de `rapport.poses` : les tiens, puis ceux de la machine. */
  cartes: readonly [readonly string[], readonly string[]];
  rapport: Rapport;
}

/** Une partie, en cours ou finie. Le camp 0 du moteur est toujours toi, le camp 1 la machine. */
export interface PartieDeLaMain {
  partie: number;
  contre: "machine";
  niveau: NiveauDeLaMain;
  /** Le paquet joué : 0 le paquet de départ, 1 à 3 un paquet enregistré. */
  numero: number;
  compte: boolean;
  /** La manche en cours (la dernière jouée quand la partie est finie). */
  manche: number;
  fini: boolean;
  /** De ton côté : 1 gagné, -1 perdu, 0 égalité ; null tant que la partie dure. */
  verdict: -1 | 0 | 1 | null;
  abandon: boolean;
  commence_le: string;
  joue_le: string;
  fini_le: string | null;
  moi: MonCamp;
  machine: CampDeLaMachine;
  manches: readonly MancheDeLaMain[];
}

export interface BilanDeLaMain {
  victoires: number;
  defaites: number;
  egalites: number;
  abandons: number;
}

/** Tout l'écran. */
export interface EtatDeLaMain {
  ok: true;
  ouvert: boolean;
  /** La version du moteur installée sur le serveur (`VERSION_DE_LA_MAIN`). */
  version: number;
  /** Les cartes que le membre peut mettre dans un paquet : ses objets, et les cartes de base que tout le monde a. */
  collection: readonly string[];
  /** Ses familiers, ceux que le duel connaît. */
  familiers: readonly string[];
  /** Le paquet de départ, et le familier qui l'accompagne (celui que son Gaulois montre, ou aucun). */
  depart: { cartes: readonly string[]; familier: string | null };
  paquets: readonly PaquetEnregistre[];
  /** Les decks réglés (version 3), et les chefs que le membre peut prendre (rangs dans `CHEFS`). */
  decks?: readonly DeckEnregistre[];
  chefs?: readonly number[];
  /** La partie en cours, ou null. */
  partie: PartieDeLaMain | null;
  /** La dernière partie finie, ou null. */
  derniere: PartieDeLaMain | null;
  bilan: BilanDeLaMain;
}

export interface PaquetsDeLaMain {
  ok: true;
  paquets: readonly PaquetEnregistre[];
}

export interface PartieDeLaMainRendue {
  ok: true;
  partie: PartieDeLaMain;
}

/** Le deck réglé d'un paquet (0 : celui de départ). */
export interface DeckEnregistre {
  numero: number;
  doctrine: number;
  chef: number;
  fetiche: string | null;
  reserve: readonly string[];
  maj_le: string;
}
export interface DecksDeLaMain {
  ok: true;
  decks: readonly DeckEnregistre[];
}
/** Le chef joué : la partie, et les places piochées par la relance. */
export interface ChefJoue extends PartieDeLaMainRendue {
  piochees?: readonly number[];
}
/** La réserve échangée : la partie, et la place de la carte entrée. */
export interface ReserveEchangee extends PartieDeLaMainRendue {
  nouvelle: number;
}

/**
 * Un camp de l'écran rebâti pour le moteur, pour montrer avant de poser ce que le serveur calculera : `scoreDe`,
 * `detailDuScore`, `allianceDe`, `refusDeLaPose`, `refusDeLaDefausse`. Pour la machine, ni paquet, ni main, ni défausse :
 * le score d'une pose ne lit d'elle que son territoire. `machine` : `JOUEUR` pour toi, `MACHINE_DU_NIVEAU[niveau]` pour elle.
 */
export function campDuMoteur(c: MonCamp | CampDeLaMachine, machine = JOUEUR): Camp {
  const moi = typeof c.main !== "number" ? (c as MonCamp) : null;
  return {
    paquet: moi ? cartesDuPaquet(moi.paquet, moi.fetiche ?? null) : [],
    pioche: [],
    main: moi ? [...moi.main] : [],
    defausse: moi ? [...moi.defausse] : [],
    vie: c.vie, vieMax: c.vie_max, elan: c.elan, elanP: c.elan_p, gelP: c.gel_p, saign: c.saign, basUses: c.bas_uses, pan: c.pan,
    coupBonus: c.coup_bonus, fuseeFaite: c.fusee_faite, limite: c.limite, machine, moins: c.moins, moinsP: c.moins_p, perte: c.perte,
    defausses: c.defausses, comp: c.comp, compN: c.comp_n, num: c.num ?? 0, front: c.front ?? 0, issue: c.issue ?? 0,
    ...campDeLaV3(),
    ...(c.v3 ?? {}),
    reserve: moi ? cartesDuPaquet(moi.reserve ?? []) : [],
  };
}

/**
 * Les refus propres à la main de Gaulois (leur message en français est dans `src/lib/compte/errors.ts`) ; s'y ajoutent les
 * refus de tout le site (`not_signed_in`, `suspended`, `not_validated`, `rate_limited`, `no_gaulois`, `invalid_request`). Les
 * raisons en mots d'un paquet, d'une défausse ou d'une pose refusés sont celles du moteur (`refusDuPaquet`,
 * `refusDeLaDefausse`, `refusDeLaPose`), que l'écran dit avant d'envoyer.
 */
export const REFUS_DE_LA_MAIN = [
  /** Le jeu n'est pas encore ouvert. */
  "main_fermee",
  /** Le paquet envoyé n'est pas une liste de noms d'objets. */
  "paquet_invalide",
  /** Le paquet ne suit pas les règles (nombre de cartes, copies, cartes rares). */
  "paquet_refuse",
  /** Une carte qui n'est pas de base manque à la garde-robe. */
  "paquet_non_possede",
  /** Ce familier n'est pas au membre, ou le duel ne le connaît pas. */
  "familier_non_possede",
  /** Ce paquet n'est pas enregistré. */
  "paquet_inconnu",
  /** Une partie attend déjà d'être finie. */
  "partie_en_cours",
  /** Cette partie n'existe pas, ou n'est pas la tienne. */
  "duel_inconnu",
  /** La partie est déjà finie. */
  "partie_finie",
  /** Cette manche est déjà jouée (un envoi répété), ou pas encore. */
  "mauvaise_manche",
  /** Des places qui ne sont pas dans ta main, en double, ou aucune. */
  "cartes_invalides",
  /** Plus de défausse cette manche, ou plus de 3 cartes. */
  "defausse_refusee",
  /** Trop de places pour cette manche. */
  "pose_refusee",
  /** Version 3 : le deck ne suit pas les règles (sa raison en mots : `refusDuDeck`). */
  "deck_refuse",
  /** Le chef d'un Gaulois unique que le membre n'a pas. */
  "chef_non_possede",
  /** Une carte de la réserve qui n'est pas de base manque à la garde-robe. */
  "reserve_non_possedee",
  /** Pas de chef, il a déjà servi, ou l'augure préparé ne se retire plus. */
  "chef_refuse",
  /** La réserve a déjà servi, ce rang n'y est pas, ou la carte de la main est prise au débarquement. */
  "reserve_refusee",
] as const;
export type RefusDeLaMain = (typeof REFUS_DE_LA_MAIN)[number];
