/**
 * « La main de Gaulois », le nouveau duel de « Mon Gaulois » : ses règles en entiers (phase 1 du chantier, 28 novembre
 * 2026). Le réglage est celui de la maquette jouable v21 validée par le pilote le 28 novembre 2026 (« Oui, on construit ») :
 * le réglage v2f du 27 novembre (force 10, combinaisons, familles), la défausse de la version 20, les bonus de rareté, les
 * familiers compagnons et 200 de territoire.
 *
 * Tout est en entiers, pour que le serveur (migration 20261128002000_main_de_gaulois) refasse chaque calcul au bit près :
 * - les multiplicateurs se comptent en centièmes (fois 1,5 s'écrit 150) ; un score vaut la force totale, fois le
 *   multiplicateur de la combinaison, fois celui du familier des légendes, divisé par 10 000 et arrondi vers le bas ;
 * - une chance s'écrit « 1 sur n » ;
 * - le hasard est le générateur « minimal standard » de Park et Miller (graine de 1 à 2 147 483 646), le même que celui de
 *   « Coup pour coup » ; un tirage d'un entier de 0 à k - 1 vaut (graine fois k) divisé par 2 147 483 647, arrondi vers le
 *   bas ; une chance de 1 sur n réussit quand la graine fois n reste sous 2 147 483 647.
 *
 * Les cartes sont celles de « Coup pour coup » (`../catalogue.ts`, une par objet de la garde-robe) : le duel n'y touche pas
 * et les lit.
 *
 * Version 2 (29 novembre 2026, maquette des combos validée par le pilote : « Oui, construis ») : « du piment », « chaque
 * carte unique comme les jokers de Balatro », « des pièges rigolos pour l'adversaire », « celui qui a le meilleur deck est
 * le gagnant ». Chaque carte multiplie le score de sa pose : la moitié de son palier toujours, tout son palier quand sa
 * condition tient (`effetDeLaCarte`) ; une carte sur trois, de la base au mystique, est un piège qui vole le plus gros
 * multiplicateur d'en face ; les légendaires, de saison et divines ont 25 de force en plus. Un front par manche change une
 * règle. Le coup dépend de la combinaison et de l'écart, une manche serrée est une mêlée. Les mots-clés, les rôles des
 * emplacements (défense, ravitaillement, transport, commandement), les bonus de famille et ceux de rareté sont retirés :
 * les mots-clés restent lus du catalogue de « Coup pour coup » mais valent 0 ici.
 *
 * Version 3 (29 novembre 2026, maquette « mille decks » validée par le pilote : « Oui, construis ») : les pièges ne font plus
 * tous que voler (13 sortes, `SORTES`), une carte sur deux prend un genre de bonus (13 genres, `GENRES`), et chacun règle
 * son deck : une doctrine, un chef (son Gaulois, hors de la main), une carte fétiche et une réserve de trois cartes. L'effet
 * d'une carte se tire de son seul nom, le même pour tous (`carteDeLaMain`).
 */
import { CATALOGUE_DU_DUEL } from "../catalogue.ts";
import { FAMILIERS } from "../../familiers/index.ts";

/** La version des règles, que dit la ligne de contrôle de la migration. */
export const VERSION_DE_LA_MAIN = 4;

export const EMPLACEMENTS = ["arme", "tete", "haut", "pieds", "bas"] as const;
export const ARME = 0, TETE = 1, HAUT = 2, PIEDS = 3, BAS = 4;
export const RARETES = ["base", "commun", "peu-commun", "epique", "mystique", "legendaire", "saison", "divin"] as const;
export const EPIQUE = 3, MYSTIQUE = 4, LEGENDAIRE = 5, SAISON = 6, DIVIN = 7;

/** Les mots-clés, dans l'ordre où une carte les range (la maquette et le serveur gardent cet ordre). */
export const MOTS = [
  "saigne", "perce", "brule", "epines", "rempart", "regal", "rage", "elan", "assomme", "ardeur", "gel", "vif", "lourd",
  "vampire", "reveil", "plein", "inarretable", "voleElan", "antiFatigue", "purge", "muraille", "execute", "infatigable",
] as const;
export type Mot = (typeof MOTS)[number];
const M = (m: Mot): number => MOTS.indexOf(m);
export const SAIGNE = M("saigne"), PERCE = M("perce"), BRULE = M("brule"), EPINES = M("epines"), REMPART = M("rempart"),
  REGAL = M("regal"), RAGE = M("rage"), ELAN = M("elan"), ASSOMME = M("assomme"), ARDEUR = M("ardeur"), GEL = M("gel"),
  VIF = M("vif"), LOURD = M("lourd"), VAMPIRE = M("vampire"), REVEIL = M("reveil"), PLEIN = M("plein"),
  INARRETABLE = M("inarretable"), VOLE_ELAN = M("voleElan"), ANTI_FATIGUE = M("antiFatigue"), PURGE = M("purge"),
  MURAILLE = M("muraille"), EXECUTE = M("execute"), INFATIGABLE = M("infatigable");
/** Les mots-clés ordinaires, dont le chiffre vaut 1 au plus (réglage v2f). */
export const MOTS_A_UN: readonly Mot[] = ["saigne", "perce", "brule", "epines", "rempart", "regal", "rage", "elan", "assomme", "ardeur", "gel"];

/** Le réglage de la version 2, en entiers. */
export const REGLES = {
  /** Le territoire de départ, et son maximum. */
  territoire: 230,
  /** Ce qu'un coup enlève au plus (avant le front de la guerre totale et le bombardement). */
  plafond: 70,
  /** L'usure : dès la manche 12, 8 de territoire, puis 16, 24… */
  usureDebut: 12,
  usurePas: 8,
  /** La main, la pioche de chaque manche (sauf la première), les places d'une pose et le plancher du blocus. */
  main: 8,
  pioche: 3,
  pose: 5,
  poseMin: 3,
  /** Une défausse par manche, de 1 à 3 cartes. */
  defausses: 1,
  defausseMax: 3,
  /** La force de toute carte, et celle qu'un navire de guerre ajoute. */
  force: 10,
  navire: 1,
  /** La bombe atomique compte quand l'autre a 15 de territoire ou moins. */
  seuilAtomique: 15,
  /** Le ravitaillement : 2 la première fois, 1 la deuxième, puis plus rien (avant le bonus de la famille). */
  ravitaillement: 2,
  /** La défense d'un haut : sa force divisée par 2 ; un lance-missiles SAM arrête 4. */
  defenseDiviseur: 2,
  muraille: 4,
  /** L'annexion reprend 2 au plus ; le silo à missiles enlève 10. */
  annexion: 2,
  silo: 10,
  /** L'embargo : 1 de force en moins à la manche suivante ; l'usine : 1 de force en plus. */
  embargo: 1,
  usine: 1,
  /** La reconstruction : la moitié du territoire perdu à la manche d'avant, 3 au plus. */
  reconstructionDiviseur: 2,
  reconstructionMax: 3,
  /** Les réserves : l'usure coûte trois quarts. */
  reservesNumerateur: 3,
  reservesDenominateur: 4,
  /** L'offensive : 1 au plus par pose. */
  elanMax: 1,
  /** Une alliance demande au moins 2 vraies pièces de la famille (le port complète). */
  portMin: 2,
  /** Le duel s'arrête à la manche 100 au plus. */
  manchesMax: 100,
  /** Les multiplicateurs, en centièmes : rien, assaut groupé de 2, de 3, alliance, armée complète, bombe H. */
  fois: [100, 200, 300, 150, 400, 500] as readonly number[],
  /** La force en plus d'une carte, selon sa rareté : aucune depuis la version 2 (l'effet de la carte la remplace). */
  rareteForce: [0, 0, 0, 0, 0, 0, 0, 0] as readonly number[],
  /** La chance de doubler le score d'une pose, « 1 sur n » selon la rareté : aucune depuis la version 2. */
  rareteChance: [0, 0, 0, 0, 0, 0, 0, 0] as readonly number[],
  /**
   * Le multiplicateur d'une carte, en centièmes, selon sa rareté (base, commune, peu commune, épique, mystique, légendaire,
   * de saison, divine) : quand sa condition tient (son palier), et sinon (la moitié du palier, arrondie à 0,05).
   */
  foisSousCondition: [125, 150, 200, 250, 300, 325, 350, 400] as readonly number[],
  foisToujours: [115, 125, 150, 175, 200, 215, 225, 250] as readonly number[],
  /** La force en plus d'une carte, toujours, selon sa rareté : 25 pour les légendaires, de saison et divines. */
  forceDeLEffet: [0, 0, 0, 0, 0, 25, 25, 25] as readonly number[],
  /** Une carte de la base au mystique sur 100 est un piège à peu près autant de fois que ce chiffre (le hachage de son nom). */
  partDesPieges: 33,
  /** Le coup du gagnant : la force de sa combinaison (dans l'ordre de `COMBINAISONS`), plus 25 fois l'écart divisé par son score. */
  coupDeLaCombinaison: [10, 20, 30, 30, 40, 50] as readonly number[],
  coupDeLEcart: 25,
  /** La mêlée avant les règles lisibles (un écart d'un dixième ou moins : chacun perdait la moitié de la force de la combinaison d'en face). Plus de mêlée depuis la version 4. */
  meleeDixiemes: 1,
  /** Dos au mur avant les règles lisibles : 60 de territoire ou moins et derrière, fois 1,5. Depuis la version 4, seule la doctrine du dernier carré y met (`V3.dernierCarre`). */
  dosAuMur: 60,
  foisDosAuMur: 150,
  /** Le bombardement : le coup frappe 8 de plus par arme du gagnant ; la petite troupe : 3 places au plus. */
  bombardement: 8,
  petiteTroupe: 3,
  /** Ce qu'un piège vaut pour la machine qui choisit sa pose : 60 centièmes de son score. */
  valeurDUnPiege: 60,
  /**
   * Le chiffre de chaque familier, par famille puis par rareté (commun à légendaire) : Ferme, territoire au départ ; Forêt,
   * force d'une pose qui fait un assaut groupé ; Ciel et eaux, force à la manche suivante après une manche gagnée ;
   * Légendes, multiplicateur en centièmes quand on est derrière ; Drôles, 1 chance sur n de doubler le score.
   */
  familiers: [[15, 17, 20, 23, 26], [2, 2, 3, 3, 4], [2, 3, 3, 4, 5], [105, 106, 107, 108, 110], [50, 40, 30, 25, 20]] as readonly (readonly number[])[],
  /** La machine économe garde une armée de réserve tant qu'elle a plus de 40 de territoire. */
  reserveEconome: 40,
} as const;

/** Les combinaisons, dans l'ordre de `REGLES.fois`. */
export const COMBINAISONS = ["rien", "assaut2", "assaut3", "alliance", "armee", "bombeH"] as const;
export const ALLIANCE = 3, ARMEE = 4, BOMBE_H = 5;

/**
 * Les fronts (version 2) : un, tiré au début de chaque manche, change une règle pour les deux camps. Calme : rien ; guerre
 * totale : le coup compte double ; bombardement : le coup frappe 8 de plus par arme du gagnant ; assaut général : les
 * assauts groupés comptent une fois de plus ; pillage : le gagnant reprend la moitié du coup en territoire ; petite troupe :
 * 3 places au plus ; mobilisation : une place de plus.
 */
export const FRONTS = ["calme", "guerre-totale", "bombardement", "assaut-general", "pillage", "petite-troupe", "mobilisation"] as const;
export const CALME = 0, GUERRE_TOTALE = 1, BOMBARDEMENT = 2, ASSAUT_GENERAL = 3, PILLAGE = 4, PETITE_TROUPE = 5, MOBILISATION = 6;

/* ---------- Le hasard ---------- */

/** Le modulo et le multiplicateur du générateur de Park et Miller. */
export const MODULE_DU_HASARD = 2147483647;
const MULTIPLICATEUR_DU_HASARD = 48271;
/** Le hasard d'un duel : la graine où il en est. */
export interface Hasard {
  graine: number;
}
export const estUneGraineDeLaMain = (g: unknown): g is number => typeof g === "number" && Number.isInteger(g) && g >= 1 && g < MODULE_DU_HASARD;
export function hasardDe(graine: number): Hasard {
  if (!estUneGraineDeLaMain(graine)) throw new Error("graine invalide");
  return { graine };
}
/** La graine suivante : les produits restent sous 2 puissance 53, exacts en JavaScript comme en `bigint`. */
const avancer = (h: Hasard): number => (h.graine = (h.graine * MULTIPLICATEUR_DU_HASARD) % MODULE_DU_HASARD);
/** Un entier de 0 à k - 1 (k de 1 à 1 000 000). */
export function entier(h: Hasard, k: number): number {
  const x = avancer(h) * k;
  return (x - (x % MODULE_DU_HASARD)) / MODULE_DU_HASARD;
}
/** Une chance de 1 sur n. */
export const chance = (h: Hasard, n: number): boolean => avancer(h) * n < MODULE_DU_HASARD;
/** Mélange le tableau sur place (Fisher et Yates, de la fin vers le début) et le rend. */
export function melanger<T>(a: T[], h: Hasard): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = entier(h, i + 1), t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

/* ---------- Les familles ---------- */

/** Le bonus d'une famille une fois l'alliance faite (réglage v2f), dans l'ordre que garde le serveur. */
export interface BonusDeFamille {
  /** Territoire en plus, et autant au maximum. */
  vie: number;
  /** Ravitaillement rendu en plus. */
  bas: number;
  /** Défense en plus. */
  garde: number;
  /** Usure en moins pour soi, en plus pour l'autre. */
  usureMoins: number;
  usureAdverse: number;
  /** Force d'avance en plus par transport. */
  pieds: number;
  /** Force d'avance en plus après une manche gagnée. */
  fanfare: number;
  /** Force en plus quand on est derrière. */
  rage: number;
  /** Force en plus à la pose suivante, une fois par duel. */
  fusee: number;
  /** Force en plus des armes. */
  armes: number;
  /** L'armée complète et les alliances comptent ce multiplicateur, en centièmes (0 : celui de la règle). */
  foisArmee: number;
  foisAlliance: number;
}
export const CHAMPS_DU_BONUS = ["vie", "bas", "garde", "usureMoins", "usureAdverse", "pieds", "fanfare", "rage", "fusee", "armes", "foisArmee", "foisAlliance"] as const satisfies readonly (keyof BonusDeFamille)[];
export const AUCUN_BONUS: BonusDeFamille = { vie: 0, bas: 0, garde: 0, usureMoins: 0, usureAdverse: 0, pieds: 0, fanfare: 0, rage: 0, fusee: 0, armes: 0, foisArmee: 0, foisAlliance: 0 };
export interface FamilleDeLaMain {
  id: string;
  /** Les pièces à poser pour l'alliance. */
  pieces: number;
  bonus: BonusDeFamille;
}
const famille = (id: string, pieces: number, b: Partial<BonusDeFamille>): FamilleDeLaMain => ({ id, pieces, bonus: { ...AUCUN_BONUS, ...b } });
/**
 * Les seize familles, dans l'ordre des panoplies du catalogue ; leur rang (de 0 à 15) est celui que garde le serveur. Une
 * famille sert à l'alliance (et à la bombe H) ; depuis la version 2, l'alliance ne donne plus de bonus.
 */
export const FAMILLES: readonly FamilleDeLaMain[] = [
  famille("forge", 3, {}),
  famille("mer", 3, {}),
  famille("cuisine", 3, {}),
  famille("armee", 3, {}),
  famille("neige", 3, {}),
  famille("bronze", 3, {}),
  famille("fer", 3, {}),
  famille("fete", 3, {}),
  famille("plumes", 3, {}),
  famille("fanfare", 2, {}),
  famille("sauvage", 3, {}),
  famille("or", 2, {}),
  famille("introuvable", 2, {}),
  famille("vache", 2, {}),
  famille("atomique", 2, {}),
  famille("fusee", 2, {}),
];
export const NOMBRE_DE_FAMILLES = FAMILLES.length;
export const bonusDe = (pan: number): BonusDeFamille => (pan >= 0 ? FAMILLES[pan]!.bonus : AUCUN_BONUS);

/* ---------- Les cartes ---------- */

export interface CarteDeLaMain {
  /** L'objet de la garde-robe. */
  id: string;
  /** Sa place dans le catalogue, à partir de 1 (le `rang` de `internal.duel_cartes`). */
  rang: number;
  slot: number;
  rar: number;
  /** Le rang de sa famille, -1 : aucune ; et les pièces de cette famille (0 : aucune). */
  fam: number;
  pieces: number;
  /** Le chiffre de chaque mot-clé, dans l'ordre de `MOTS` : 0 depuis la version 2. */
  k: readonly number[];
  /** Légendaire, de saison ou divine : 3 au plus par paquet. */
  rare: boolean;
  /**
   * Version 3 : la sorte du piège (rang dans `SORTES`, -1 : aucun), le genre du bonus (rang dans `GENRES`), le front de
   * l'homme du front (rang dans `FRONTS`, de 1 à 6), la rareté de l'effet (une de plus pour la fétiche) et si la carte est
   * la fétiche du paquet.
   */
  sorte: number;
  genre: number;
  frontDuGenre: number;
  rarE: number;
  fetiche: boolean;
  /** Son effet : le rang de sa condition dans `CONDITIONS`, ou `PIEGE`. */
  effet: number;
}

/* ---------- L'effet de chaque carte (version 2) ---------- */

/**
 * Les conditions d'un effet : assaut groupé ; derrière ; devant (en territoire) ; une autre carte du même emplacement dans la
 * pose ; seule de son emplacement ; une pose de 3 cartes ou moins, de 5 ou plus, de 4 ; après une manche gagnée, perdue ;
 * dès la manche 6 ; aux manches 1 à 3 ; aux manches impaires, paires.
 */
export const CONDITIONS = ["assaut", "derriere", "devant", "paire", "seule", "petite", "pleine", "quatre", "gagne", "perdu", "tard", "tot", "impaire", "paire-manche"] as const;
/** L'effet d'un piège : il vole le plus gros multiplicateur de la pose d'en face. */
export const PIEGE = -1;
/** Le hachage FNV-1a d'un nom (32 bits, sans signe), que le serveur refait (`internal.main_hache`). */
export function hache(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}
/**
 * La main lisible (30 novembre 2026, validée par le pilote sur maquette : « Oui, construis ») : la condition d'une carte ne vient plus de son nom mais de son
 * emplacement, une par emplacement, qui suit son rôle : l'arme attaque (si tu es devant), la tête commande (une pose de 5
 * cartes), le haut défend (si tu es derrière), les pieds avancent (après une manche gagnée), le bas nourrit (dès la manche 6).
 */
export const CONDITION_DE_L_EMPLACEMENT: readonly number[] = [2, 6, 1, 8, 10];
/** L'effet d'une carte : piège (de la base au mystique, à peu près 1 sur 3, tiré de son nom) ou la condition de son emplacement. */
export const effetDeLaCarte = (id: string, rar: number, slot = 0): number =>
  rar <= MYSTIQUE && hache(id + "p") % 100 < REGLES.partDesPieges ? PIEGE : CONDITION_DE_L_EMPLACEMENT[slot]!;
const BASES_DE_LA_MAIN: readonly CarteDeLaMain[] = Object.entries(CATALOGUE_DU_DUEL).map(([id, f], i): CarteDeLaMain => {
  for (const mc of f.m ?? []) if (MOTS.indexOf(mc[0] as Mot) < 0) throw new Error("mot inconnu " + mc[0]);
  const k = MOTS.map(() => 0);
  const slot = EMPLACEMENTS.indexOf(f.e), rar = RARETES.indexOf(f.r), fam = f.p ? FAMILLES.findIndex((x) => x.id === f.p) : -1;
  if (slot < 0 || rar < 0 || (f.p && fam < 0)) throw new Error("fiche illisible " + id);
  return { id, rang: i + 1, slot, rar, fam, pieces: fam >= 0 ? FAMILLES[fam]!.pieces : 0, k, rare: rar >= LEGENDAIRE, effet: 0, sorte: -1, genre: 0, frontDuGenre: 0, rarE: rar, fetiche: false };
});
const BASE_DE_LA_CARTE = new Map(BASES_DE_LA_MAIN.map((c) => [c.id, c]));

/* ---------- Version 3 (29 novembre 2026) : les sortes de pièges, les genres de bonus, le deck à soi ---------- */

/**
 * Les sortes de pièges : une carte piège (toujours une carte sur trois de la base au mystique, tirée de son nom) reçoit une
 * sorte tirée de son nom, parmi celles de sa rareté. Le champ de mines et le silo restent armés sur
 * la planche ; le leurre et le lance-missiles SAM défendent.
 */
export const SORTES = ["corsaire", "embargo", "leurre", "miroir", "mines", "cible", "sam", "blocus", "debarquement", "trahison", "silo", "mirv", "retour"] as const;
export const CORSAIRE = 0, EMBARGO = 1, LEURRE = 2, MIROIR = 3, MINES = 4, CIBLE = 5, SAM = 6, BLOCUS = 7, DEBARQUEMENT = 8,
  TRAHISON = 9, SILO = 10, MIRV = 11, RETOUR = 12;
export const NOMS_DES_SORTES = ["Corsaire", "Embargo", "Leurre", "Miroir", "Champ de mines", "Piège ciblé", "Lance-missiles SAM", "Blocus", "Débarquement", "Trahison", "Silo à missiles", "MIRV", "Retour de flamme"];
/** Le nom court, sur la face de la carte. */
export const SORTES_EN_BREF = ["Corsaire", "Embargo", "Leurre", "Miroir", "Mines", "Ciblé", "SAM", "Blocus", "Débarque", "Trahison", "Silo", "MIRV", "Retour"];
/** Les pièges qui restent armés sur la planche (une place de pose en moins tant qu'ils attendent). */
export const ARMEES: readonly number[] = [MINES, SILO];
/** Les pièges qui défendent : ils n'attaquent pas. */
export const DEFENSES: readonly number[] = [LEURRE, SAM];
/** Les sortes de chaque rareté, de la base au mystique. */
export const SORTES_PAR_RARETE: readonly (readonly number[])[] = [
  [CORSAIRE, LEURRE],
  [CORSAIRE, LEURRE, MIROIR],
  [CORSAIRE, MIROIR, MINES],
  [MIROIR, TRAHISON, MINES, SILO],
  [TRAHISON, SILO, MINES],
];

/** Les genres de bonus : classique (le multiplicateur sous condition de la v2), ou l'un des 13 genres nouveaux. */
export const GENRES = ["classique", "chaine", "echo", "montee", "port", "navire", "usine", "capitale", "ravitaillement", "bouclier", "pari", "revanche", "front", "souffle"] as const;
export const CLASSIQUE = 0, CHAINE = 1, ECHO = 2, MONTEE = 3, PORT = 4, NAVIRE = 5, USINE = 6, CAPITALE = 7, RAVITAILLEMENT = 8,
  BOUCLIER = 9, PARI = 10, REVANCHE = 11, HOMME_DU_FRONT = 12, SOUFFLE = 13;
export const NOMS_DES_GENRES = ["", "Chaîne", "Écho", "Montée en puissance", "Port", "Navire de guerre", "Usine", "Capitale", "Ravitaillement", "Bouclier", "Pari", "Revanche", "Homme du front", "Dernier souffle"];
export const GENRES_EN_BREF = ["", "Chaîne", "Écho", "Montée", "Port", "Navire", "Usine", "Capitale", "Ravitaille", "Bouclier", "Pari", "Revanche", "Front", "Souffle"];
/**
 * La main lisible : deux genres par emplacement, qui suivent son rôle (arme : capitale, pari ; tête : chaîne, écho ; haut :
 * bouclier, revanche ; pieds : port, montée ; bas : ravitaillement, usine). Une légendaire, de saison ou divine prend le
 * second, le plus fort. Plus de navire de guerre, d'homme du front ni de dernier souffle.
 */
export const GENRES_DE_L_EMPLACEMENT: readonly (readonly [number, number])[] = [
  [CAPITALE, PARI], [CHAINE, ECHO], [BOUCLIER, REVANCHE], [PORT, MONTEE], [RAVITAILLEMENT, USINE],
];
export const NOMS_DES_FRONTS = ["Calme", "Guerre totale", "Bombardement", "Assaut général", "Pillage", "Petite troupe", "Mobilisation"];

/** Les doctrines du paquet : une au choix, pour tout le duel. */
export const DOCTRINES = ["aucune", "pirate", "batisseur", "bombardier", "espion", "diplomate", "dernier-carre"] as const;
export const SANS_DOCTRINE = 0, PIRATE = 1, BATISSEUR = 2, BOMBARDIER = 3, ESPION = 4, DIPLOMATE = 5, DERNIER_CARRE = 6;
export const NOMS_DES_DOCTRINES = ["Sans doctrine", "Pirate", "Bâtisseur", "Bombardier", "Espion", "Diplomate", "Dernier carré"];
export const TEXTES_DES_DOCTRINES = [
  "Aucun bonus de doctrine.",
  "Ce que volent tes pièges compte un quart de plus.",
  "L'armée complète compte fois 5 au lieu de 4.",
  "Quand tu gagnes la manche, 5 de coup en plus par arme posée.",
  "À chaque manche, tu vois une carte de la main d'en face.",
  "Une alliance compte dès 2 pièces de la même famille.",
  "Dos au mur : à 100 de territoire ou moins, et derrière, ton score compte fois 1,5.",
];

/** Le chef : ton Gaulois, hors de la main, un pouvoir une fois par duel. */
export const CHEFS = ["aucun", "relance", "grand-coup", "contre-espion", "lezard", "dragon", "axolotl", "magma", "givre", "sanglier", "loup", "corbeau", "visiteur", "automate", "squelette"] as const;
export const SANS_CHEF = 0, RELANCE = 1, GRAND_COUP = 2, CONTRE_ESPION = 3, LEZARD = 4, DRAGON = 5, AXOLOTL = 6, MAGMA = 7, GIVRE = 8,
  SANGLIER = 9, LOUP = 10, CORBEAU = 11, VISITEUR = 12, AUTOMATE = 13, SQUELETTE = 14;
export const NOMS_DES_CHEFS = ["Sans chef", "Relance", "Grand coup", "Contre-espion", "Mue", "Souffle du dragon", "Régénération", "Éruption", "Grand gel", "Charge", "Meute", "Augure", "Rayon venu d'ailleurs", "Armure de bronze", "Revenant"];
/** Le Gaulois qui porte le pouvoir : le Gaulois de tous (les trois premiers), ou un Gaulois unique. */
export const PORTEURS_DES_CHEFS = ["", "Tout Gaulois", "Tout Gaulois", "Tout Gaulois", "Lézard", "Dragon", "Axolotl", "Gaulois de magma", "Gaulois de givre", "Sanglier", "Loup", "Corbeau", "Visiteur des étoiles", "Automate de bronze", "Squelette"];
export const TEXTES_DES_CHEFS = [
  "Aucun pouvoir.",
  "Avant de poser : tu jettes toute ta main et tu repioches autant de cartes.",
  "Ta carte au plus gros multiplicateur compte trois fois cette manche.",
  "Tous les pièges d'en face ratent cette manche.",
  "Tu reprends 30 de territoire.",
  "Ton score compte fois 2 cette manche.",
  "Tu reprends le territoire perdu à la manche d'avant, 30 au plus.",
  "Si tu gagnes la manche, ton coup compte double.",
  "Les multiplicateurs d'en face ne comptent qu'à moitié cette manche.",
  "Ton assaut groupé compte deux fois de plus cette manche.",
  "Fois 0,2 de plus par carte de ta pose cette manche.",
  "Tu vois toute la main d'en face cette manche.",
  "Tu voles les deux plus gros multiplicateurs d'en face, sans que rien ne l'arrête.",
  "Aucun piège d'en face ne prend sur toi, cette manche et la suivante.",
  "Cette manche, tu ne perds aucun territoire.",
];

/**
 * Le Gaulois unique (son modèle, `../../modeles/`) qui porte chaque chef, dans l'ordre de `CHEFS` ; "" : tout Gaulois. Le
 * serveur le refait (`internal.main_modeles_des_chefs`) : un membre ne prend le chef d'un Gaulois unique que s'il l'a, et le
 * boss du jour (qui porte le nom de son modèle) joue le sien.
 */
export const MODELES_DES_CHEFS = ["", "", "", "", "lezard", "dragon", "axolotl", "magma", "givre", "sanglier", "loup", "corbeau", "ovni", "automate", "squelette"] as const;
/** Le chef d'un Gaulois unique (son modèle), ou 0. */
export const chefDuModele = (modele: string): number => Math.max(0, (MODELES_DES_CHEFS as readonly string[]).indexOf(modele));
/** Les chefs de tout Gaulois. */
export const CHEFS_DE_TOUS: readonly number[] = [RELANCE, GRAND_COUP, CONTRE_ESPION];

/** Le réglage de la version 3, en entiers (multiplicateurs en centièmes). */
export const V3 = {
  /** Une carte sans piège sur 100 reste classique (sa condition de la v2) à peu près autant de fois que ce chiffre. */
  partClassique: 50,
  /** Chaîne : en plus par carte de sa famille posée avant elle, selon la rareté. */
  pasChaine: [10, 15, 20, 25, 30, 40, 40, 50] as readonly number[],
  /** Montée en puissance : en plus par pose déjà faite de cette carte dans le duel. */
  pasMontee: [10, 10, 15, 15, 20, 25, 25, 30] as readonly number[],
  monteeMax: 6,
  /** Usine : en plus par carte de base de la pose. */
  pasUsine: 25,
  capitale: 5,
  ravitaillement: 5,
  pariPlus: 50,
  pariPerte: 10,
  pasRevanche: 50,
  revancheMax: 3,
  souffle: 150,
  /** Le pirate et le piège ciblé : la part volée compte une fois et demie (en centièmes de la part au-dessus de 1). */
  unEtDemi: 150,
  pirate: 125,
  silo: 30,
  siloManches: 1,
  bombardier: 5,
  dernierCarre: 100,
  batisseur: 500,
  lezard: 30,
  axolotlMax: 30,
  loup: 20,
    /** Ce qu'un piège vaut pour la machine qui choisit sa pose, en centièmes de son score, par sorte. */
  valeurs: [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60] as readonly number[],
} as const;

/**
 * Une carte de la main, avec son effet de la version 3, tiré de son seul nom (choix du pilote du 29 novembre 2026 : « même
 * effet pour tous ») ; le serveur le refait (`internal.main_cartes`). Qu'elle soit un piège reste celui de la version 2 (une
 * sur trois de la base au mystique) : un piège reçoit sa sorte parmi celles de sa rareté (hachage du nom suivi de « s ») ;
 * une autre carte garde sa condition de la version 2 et, une fois sur deux (hachage suivi de « g »), prend un genre de bonus
 * (hachage suivi de « h ») ; une légendaire, de saison ou divine en prend toujours un fort (hachage suivi de « g »). Une
 * chaîne sans famille devient un écho ; l'homme du front reçoit son front (hachage suivi de « f »). La fétiche (jamais un
 * piège) compte une rareté au-dessus, divine au plus.
 */
export function carteDeLaMain(id: string, fetiche = false): CarteDeLaMain {
  const b = BASE_DE_LA_CARTE.get(id);
  if (!b) throw new Error("carte inconnue " + id);
  const rar = b.rar;
  if (rar <= MYSTIQUE && hache(id + "p") % 100 < REGLES.partDesPieges) {
    const pool = SORTES_PAR_RARETE[rar]!;
    return { ...b, effet: PIEGE, sorte: pool[hache(id + "s") % pool.length]!, genre: CLASSIQUE, frontDuGenre: 0, rarE: rar, fetiche: false };
  }
  const effet = CONDITION_DE_L_EMPLACEMENT[b.slot]!;
  let genre = CLASSIQUE;
  const deux = GENRES_DE_L_EMPLACEMENT[b.slot]!;
  if (b.rare) genre = deux[1];
  else if (hache(id + "g") % 100 >= V3.partClassique) genre = deux[hache(id + "h") % 2]!;
  if (genre === CHAINE && b.fam < 0) genre = ECHO;
  const frontDuGenre = 1 + (hache(id + "f") % (FRONTS.length - 1));
  return { ...b, effet, sorte: -1, genre, frontDuGenre, rarE: fetiche ? Math.min(DIVIN, rar + 1) : rar, fetiche };
}

export const CARTES_DE_LA_MAIN: readonly CarteDeLaMain[] = BASES_DE_LA_MAIN.map((b) => carteDeLaMain(b.id));
export const CARTE_DE_LA_MAIN = new Map(CARTES_DE_LA_MAIN.map((c) => [c.id, c]));

/* ---------- Le paquet ---------- */

export const PAQUET_MIN = 20, PAQUET_MAX = 30, COPIES_DE_BASE = 3, RARES_MAX = 3, RESERVE_MAX = 3;

/** Le deck d'un paquet (version 3) : sa doctrine, son chef (rangs dans `DOCTRINES` et `CHEFS`), sa fétiche et sa réserve. */
export interface DeckDeLaMain {
  doctrine: number;
  chef: number;
  fetiche: string | null;
  reserve: readonly string[];
}
export const DECK_NEUF: DeckDeLaMain = { doctrine: 0, chef: 0, fetiche: null, reserve: [] };
/**
 * Pourquoi le deck de ce paquet est refusé (null : il est bon), sans regarder ce que le membre possède : la doctrine et le chef
 * connus ; la fétiche, une carte du paquet qui n'est pas un piège ; la réserve, trois cartes au plus, chacune hors du paquet et
 * une seule fois, et trois légendaires, de saison ou divines au plus, réserve comprise. Le serveur dit les mêmes mots
 * (`internal.main_refus_du_deck`).
 */
export function refusDuDeck(paquet: readonly string[], d: DeckDeLaMain): string | null {
  if (!Number.isInteger(d.doctrine) || d.doctrine < 0 || d.doctrine >= DOCTRINES.length) return "Doctrine inconnue.";
  if (!Number.isInteger(d.chef) || d.chef < 0 || d.chef >= CHEFS.length) return "Chef inconnu.";
  if (d.fetiche !== null) {
    const c = CARTE_DE_LA_MAIN.get(d.fetiche);
    if (!c || !paquet.includes(d.fetiche)) return "La fétiche est une carte du paquet.";
    if (c.effet === PIEGE) return "Un piège ne peut pas être fétiche.";
  }
  if (d.reserve.length > RESERVE_MAX) return `${RESERVE_MAX} cartes au plus dans la réserve.`;
  let rares = paquet.filter((id) => CARTE_DE_LA_MAIN.get(id)?.rare).length;
  const vues: string[] = [];
  for (const id of d.reserve) {
    const c = CARTE_DE_LA_MAIN.get(id);
    if (!c) return "Carte inconnue : " + id;
    if (paquet.includes(id) || vues.includes(id)) return "Une carte de la réserve est hors du paquet, une seule fois.";
    vues.push(id);
    if (c.rare) rares++;
  }
  if (rares > RARES_MAX) return `${RARES_MAX} cartes légendaires, de saison ou divines au plus, réserve comprise.`;
  return null;
}
/** Pourquoi un paquet est refusé (null : il est bon). De 20 à 30 cartes ; une carte de base jusqu'à 3 fois, les autres une fois ; 3 légendaires, de saison ou divines au plus. */
export function refusDuPaquet(ids: readonly string[]): string | null {
  if (ids.length < PAQUET_MIN) return `Il faut au moins ${PAQUET_MIN} cartes.`;
  if (ids.length > PAQUET_MAX) return `${PAQUET_MAX} cartes au plus.`;
  const n = new Map<string, number>();
  let rares = 0;
  for (const id of ids) {
    const c = CARTE_DE_LA_MAIN.get(id);
    if (!c) return "Carte inconnue : " + id;
    const k = (n.get(id) ?? 0) + 1;
    n.set(id, k);
    if (c.rar === 0 ? k > COPIES_DE_BASE : k > 1) return c.rar === 0 ? `Une carte de base va ${COPIES_DE_BASE} fois au plus.` : "Une carte va une seule fois.";
    if (c.rare) rares++;
  }
  if (rares > RARES_MAX) return `${RARES_MAX} cartes légendaires, de saison ou divines au plus.`;
  return null;
}
/**
 * Les cartes d'un paquet, dans son ordre (une carte inconnue lève une erreur) ; avec `fetiche`, la première carte de ce nom
 * est la fétiche (rien ne change si c'est un piège ou si elle n'y est pas).
 */
export function cartesDuPaquet(ids: readonly string[], fetiche: string | null = null): CarteDeLaMain[] {
  let faite = false;
  return ids.map((id) => {
    const c = CARTE_DE_LA_MAIN.get(id);
    if (!c) throw new Error("carte inconnue " + id);
    if (faite || id !== fetiche || c.effet === PIEGE) return c;
    faite = true;
    return carteDeLaMain(id, true);
  });
}

/* ---------- Les familiers ---------- */

/** Les familles des familiers, dans l'ordre de `REGLES.familiers`, et leurs raretés. */
export const FAMILLES_DE_FAMILIERS = ["Ferme", "Forêt", "Ciel et eaux", "Légendes", "Drôles"] as const;
export const RANGS_DE_FAMILIERS = ["commun", "peu-commun", "epique", "mystique", "legendaire"] as const;
export const FERME = 0, FORET = 1, CIEL = 2, LEGENDES = 3, DROLES = 4;
/** La famille et la rareté d'un familier de la garde-robe, pour le duel (null : familier inconnu). */
export function familierDuDuel(id: string): [number, number] | null {
  const f = FAMILIERS.find((x) => x.id === id);
  if (!f) return null;
  const fam = (FAMILLES_DE_FAMILIERS as readonly string[]).indexOf(f.famille), rang = (RANGS_DE_FAMILIERS as readonly string[]).indexOf(f.rarete);
  return fam < 0 || rang < 0 ? null : [fam, rang];
}

/* ---------- En mots, pour l'écran ---------- */

/** Le bonus d'une rareté, en mots (« 4 de force en plus », « 1 chance sur 10 de doubler le score »). */
export function texteDeLaRarete(rar: number): string | null {
  if (REGLES.rareteForce[rar]) return `${REGLES.rareteForce[rar]} de force en plus`;
  const n = REGLES.rareteChance[rar] ?? 0;
  return n ? `1 chance sur ${n} de doubler le score` : null;
}
/** Un multiplicateur en centièmes, en mots : 125 → « 1,25 », 200 → « 2 ». */
export function enFois(c: number): string {
  const e = Math.floor(c / 100), r = c % 100;
  return r ? `${e},${String(r).padStart(2, "0").replace(/0$/, "")}` : String(e);
}
const EMPLACEMENT_EN_MOTS = ["une autre arme", "une autre tête", "un autre haut", "d'autres pieds", "un autre bas"];
const SEULE_EN_MOTS = ["si c'est ta seule arme", "si c'est ta seule tête", "si c'est ton seul haut", "si ce sont tes seuls pieds", "si c'est ton seul bas"];
/** La condition d'un effet, en mots, pour une carte de l'emplacement `slot`. */
export function conditionEnMots(cond: number, slot: number): string {
  return [
    "avec un assaut groupé", "si tu es derrière", "si tu es devant", "avec " + EMPLACEMENT_EN_MOTS[slot], SEULE_EN_MOTS[slot]!,
    "dans une pose de 3 cartes ou moins", "dans une pose de 5 cartes ou plus", "dans une pose de 4 cartes", "après une manche gagnée",
    "après une manche perdue", "dès la manche 6", "aux manches 1 à 3", "aux manches impaires", "aux manches paires",
  ][cond] ?? "";
}
const CIBLE_EN_MOTS = ["une arme", "une tête", "un haut", "des pieds", "un bas"];
/** Ce que fait un piège, selon sa sorte, en mots. */
export function texteDuPiege(sorte: number, slot: number): string {
  return [
    "Piège : vole le plus gros multiplicateur d’en face.",
    "Piège : vole le plus gros multiplicateur d’en face ; ses autres multiplicateurs ne comptent qu’à moitié.",
    "Piège qui défend : les pièges d’en face ratent cette manche, silos compris ; s’il n’y en a pas, il vole le plus gros multiplicateur d’en face.",
    "Piège : copie deux fois le plus gros multiplicateur d’en face, sans le lui prendre.",
    "Piège armé : reste sur la planche ; dès que l’autre fait une combinaison, elle ne compte plus.",
    `Piège : vole le plus gros multiplicateur d’${CIBLE_EN_MOTS[slot] ?? "une carte"} d’en face et le compte une fois et demie ; sans elle, vole le plus gros.`,
    "Piège qui défend : arrête le premier piège d’en face et le lui renvoie ; désamorce ses silos.",
    "Piège : vole le plus gros multiplicateur d’en face ; à la manche suivante, l’autre ne peut pas défausser.",
    "Piège : vole le plus gros multiplicateur d’en face et prend sa carte : elle sort de sa pose et passe une manche dans ta main, à la place d’une carte de ta pioche.",
    "Piège : le plus gros multiplicateur d’en face divise au lieu de multiplier.",
    `Piège armé : à la manche suivante, ${V3.silo} de territoire en moins en face, sauf si l’autre pose un leurre.`,
    "Piège : vole le plus gros multiplicateur d’en face, et le deuxième à moitié.",
    "Piège : si l’autre gagne la manche, tout son coup lui revient.",
  ][sorte] ?? "Piège.";
}
/** L'effet d'une carte, en mots : sa sorte de piège, ou son genre de bonus (« Le score compte fois 1,5 ; … »). */
export function texteDeLEffet(c: CarteDeLaMain): string {
  if (c.effet === PIEGE) return texteDuPiege(c.sorte, c.slot);
  const r = c.rarE, T = enFois(REGLES.foisToujours[r]!), S = REGLES.foisSousCondition[r]!;
  const fet = c.fetiche ? "Fétiche : une rareté au-dessus. " : "";
  const plus = REGLES.forceDeLEffet[c.rar] ? `Plus ${REGLES.forceDeLEffet[c.rar]} de force. ` : "";
  const t = `fois ${T}`;
  const g = [
    `Le score compte fois ${T} ; fois ${enFois(S)} ${conditionEnMots(c.effet, c.slot)}.`,
    `${t} ; fois ${enFois(V3.pasChaine[r]!)} de plus par carte de sa famille posée avant elle.`,
    `recopie le multiplicateur de la carte posée à sa gauche (sans elle : fois ${T}).`,
    `${t} ; fois ${enFois(V3.pasMontee[r]!)} de plus chaque fois qu’elle a déjà été posée dans ce duel.`,
    `${t} ; compte comme une pièce de n’importe quelle famille pour faire une alliance.`,
    `${t} ; compte pour deux cartes dans un assaut groupé.`,
    `${t} ; fois ${enFois(V3.pasUsine)} de plus par carte de base de la pose.`,
    `${t} ; ${V3.capitale} de coup en plus si tu gagnes la manche.`,
    `${t} ; ${V3.ravitaillement} de territoire rendu si tu gagnes la manche.`,
    `${t} ; le premier piège d’en face rate ta pose.`,
    `fois ${enFois(S + V3.pariPlus)} ; si tu perds la manche, ${V3.pariPerte} de territoire en moins.`,
    `${t} ; fois ${enFois(V3.pasRevanche)} de plus par manche perdue d’affilée (${V3.revancheMax} au plus).`,
    `${t} ; fois ${enFois(2 * S - 100)} sous le front « ${NOMS_DES_FRONTS[c.frontDuGenre]} ».`,
    `${t} ; défaussée, ta pose de la manche compte fois ${enFois(V3.souffle)}.`,
  ][c.genre] ?? "";
  const g2 = plus ? g.charAt(0).toUpperCase() + g.slice(1) : g;
  return fet + (c.genre ? `${NOMS_DES_GENRES[c.genre]} : ` : "") + plus + g2;
}
/** L'effet d'une carte en bref, pour sa face : le nom de son piège, de son genre, ou « Fois 1,25 ». */
export const effetEnBref = (c: CarteDeLaMain): string =>
  c.effet === PIEGE ? SORTES_EN_BREF[c.sorte] ?? "Piège" : c.genre ? GENRES_EN_BREF[c.genre]! : `Fois ${enFois(REGLES.foisToujours[c.rarE]!)}`;

/** Le bonus d'un familier, en mots, selon sa famille et sa rareté. */
export function texteDuFamilier(fam: number, rang: number): string {
  const n = REGLES.familiers[fam]?.[rang];
  if (n === undefined) throw new Error("familier inconnu");
  const centiemes = `${Math.floor(n / 100)},${String(n % 100).padStart(2, "0").replace(/0$/, "")}`;
  return [
    `${n} de territoire en plus au départ`,
    `Un assaut groupé : ${n} de force en plus`,
    `Une manche gagnée : ${n} de force en plus à la suivante`,
    `Quand tu es derrière : fois ${centiemes}`,
    `1 chance sur ${n} de doubler ton score`,
  ][fam]!;
}
