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
 * et les lit. Les chiffres des mots-clés ordinaires y valent 1 au plus, et les familles ont leur bonus du réglage v2f.
 */
import { CATALOGUE_DU_DUEL } from "../catalogue.ts";
import { FAMILIERS } from "../../familiers/index.ts";

/** La version des règles, que dit la ligne de contrôle de la migration. */
export const VERSION_DE_LA_MAIN = 1;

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

/** Le réglage v21, en entiers. */
export const REGLES = {
  /** Le territoire de départ, et son maximum. */
  territoire: 200,
  /** Ce qu'un coup enlève au plus. */
  plafond: 50,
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
  /** La force en plus d'une carte, selon sa rareté (base, commune, peu commune et épique : 4). */
  rareteForce: [4, 4, 4, 4, 0, 0, 0, 0] as readonly number[],
  /** La chance de doubler le score d'une pose, « 1 sur n » selon la rareté (0 : aucune). */
  rareteChance: [0, 0, 0, 0, 10, 6, 6, 5] as readonly number[],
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
/** Les seize familles, dans l'ordre des panoplies du catalogue ; leur rang (de 0 à 15) est celui que garde le serveur. */
export const FAMILLES: readonly FamilleDeLaMain[] = [
  famille("forge", 3, { armes: 1 }),
  famille("mer", 3, { bas: 1 }),
  famille("cuisine", 3, { bas: 1 }),
  famille("armee", 3, { foisArmee: 500 }),
  famille("neige", 3, { usureMoins: 1 }),
  famille("bronze", 3, { garde: 2 }),
  famille("fer", 3, { garde: 1 }),
  famille("fete", 3, { vie: 3 }),
  famille("plumes", 3, { pieds: 1 }),
  famille("fanfare", 2, { fanfare: 1 }),
  famille("sauvage", 3, { rage: 1 }),
  famille("or", 2, { foisAlliance: 200 }),
  famille("introuvable", 2, { vie: 3 }),
  famille("vache", 2, { bas: 1 }),
  famille("atomique", 2, { usureAdverse: 2, usureMoins: 1 }),
  famille("fusee", 2, { fusee: 5 }),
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
  /** Le chiffre de chaque mot-clé, dans l'ordre de `MOTS`. */
  k: readonly number[];
  /** Légendaire, de saison ou divine : 3 au plus par paquet. */
  rare: boolean;
}
export const CARTES_DE_LA_MAIN: readonly CarteDeLaMain[] = Object.entries(CATALOGUE_DU_DUEL).map(([id, f], i): CarteDeLaMain => {
  const k = MOTS.map(() => 0);
  for (const mc of f.m ?? []) {
    const j = MOTS.indexOf(mc[0] as Mot);
    if (j < 0) throw new Error("mot inconnu " + mc[0]);
    k[j]! += mc.length > 1 ? mc[1]! : 1;
  }
  for (const m of MOTS_A_UN) k[MOTS.indexOf(m)] = Math.min(1, k[MOTS.indexOf(m)]!);
  const slot = EMPLACEMENTS.indexOf(f.e), rar = RARETES.indexOf(f.r), fam = f.p ? FAMILLES.findIndex((x) => x.id === f.p) : -1;
  if (slot < 0 || rar < 0 || (f.p && fam < 0)) throw new Error("fiche illisible " + id);
  return { id, rang: i + 1, slot, rar, fam, pieces: fam >= 0 ? FAMILLES[fam]!.pieces : 0, k, rare: rar >= LEGENDAIRE };
});
export const CARTE_DE_LA_MAIN = new Map(CARTES_DE_LA_MAIN.map((c) => [c.id, c]));

/* ---------- Le paquet ---------- */

export const PAQUET_MIN = 20, PAQUET_MAX = 30, COPIES_DE_BASE = 3, RARES_MAX = 3;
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
/** Les cartes d'un paquet, dans son ordre (une carte inconnue lève une erreur). */
export function cartesDuPaquet(ids: readonly string[]): CarteDeLaMain[] {
  return ids.map((id) => {
    const c = CARTE_DE_LA_MAIN.get(id);
    if (!c) throw new Error("carte inconnue " + id);
    return c;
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
