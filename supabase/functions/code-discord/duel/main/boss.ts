/**
 * Les boss du jour de « La main de Gaulois » (phase 5 du chantier, 28 novembre 2026) : les onze Gaulois uniques, chacun avec
 * un paquet à thème, son familier et du territoire en plus, joués par la machine économe. Le même pour tous chaque jour,
 * dans l'ordre des boss de « Coup pour coup » (`../contenu/boss.ts`, dont ils gardent le titre et les répliques) : les deux
 * duels ont le même boss le même jour.
 *
 * Le serveur (migration 20261129002000_main_de_gaulois_boss, table `internal.main_boss`, bloc écrit par
 * `scripts/fabriquer-sql-main-boss.ts`) fait foi. Le territoire en plus a été réglé par l'essai
 * (`scripts/essai-main-boss.ts`) : un joueur de bon sens (la machine économe) avec le paquet de départ et un familier commun ou
 * peu commun doit gagner contre le boss à peu près la part de `CIBLES_DES_BOSS`, selon la rareté du Gaulois unique. Réglé de
 * nouveau pour la version 2 des règles (29 novembre 2026, migration 20261129010000_main_de_gaulois_v2) : les paquets à thème
 * multiplient bien plus qu'avant, avec le nouveau paquet de départ : certains boss partent avec moins de territoire (un
 * chiffre négatif). Réglé de nouveau pour la version 3 (30 novembre 2026, migration 20261130003000_main_de_gaulois_v3) : chaque
 * boss joue le chef de son Gaulois unique (`poserLeBoss`), avec le nouveau paquet de départ (`REGLER=1`, 600 à 1 200 duels
 * par territoire essayé ; tous à un point et demi de leur cible au plus, sur 1 200 duels). Réglé de nouveau pour les règles
 * lisibles (version 4, 30 novembre 2026, migration 20261201000000_main_de_gaulois_lisible : plus de fronts ni de mêlée, la
 * condition d'une carte suit son emplacement, six pièges ; `REGLER=1`, 600 duels par territoire essayé) : tous joués par
 * l'économe, à un point de leur cible au plus.
 */
import { BOSS, CIBLES_DES_BOSS, ORDRE_DES_BOSS } from "../contenu/boss.ts";
import type { RareteDUnique } from "../../modeles/modele.ts";
import { ECONOME } from "./moteur.ts";
import type { Duel } from "./moteur.ts";
import { FAMILLES, cartesDuPaquet, chefDuModele, familierDuDuel, refusDuPaquet } from "./regles.ts";
import type { CarteDeLaMain } from "./regles.ts";

export interface BossDeLaMain {
  /** Le Gaulois unique dont il a le corps (l'identifiant du boss de « Coup pour coup »). */
  id: string;
  titre: string;
  rarete: RareteDUnique;
  /** La famille du thème de son paquet (un rang de `FAMILLES`). */
  theme: string;
  /** Son paquet, de 20 à 30 cartes, selon les règles d'un paquet de membre. */
  paquet: readonly string[];
  /** Son familier (un familier de la garde-robe). */
  familier: string;
  /** Le territoire qu'il a en plus au départ (et autant de maximum) ; en moins quand il est négatif. */
  territoire: number;
  /** La machine qui le joue : l'économe, ou la gloutonne pour un boss trop fort même sans territoire en plus. */
  machine: number;
}

interface Fiche {
  /** La rareté de son Gaulois unique (celle de `RARETES_DES_MODELES`, vérifiée par le test). */
  rarete: RareteDUnique;
  theme: string;
  familier: string;
  territoire: number;
  /** La machine qui le joue, si ce n'est pas l'économe (un boss trop fort même sans territoire en plus). */
  machine?: number;
  paquet: string[];
}

/** Les paquets à thème, de l'arme au bas, et le territoire en plus réglé par l'essai. */
const FICHES: Readonly<Record<string, Fiche>> = {
  lezard: {
    rarete: "commun", theme: "mer", familier: "tortue-des-mares", territoire: 30,
    paquet: [
      "fronde", "lance", "javelot", "canne-peche", "epee-courte", "bandeau", "chapeau-pluie", "chapeau-pecheur", "casque-cuir",
      "cuirasse-ecailles", "vareuse-pecheur", "pelerine-pluie", "gilet-sauvetage", "bottes-ecailles", "bottes-pluie", "bottes-pecheur",
      "sandales", "jambieres-ecailles", "pantalon-marin", "braies-vertes", "pagne-lin",
    ],
  },
  loup: {
    rarete: "commun", theme: "sauvage", familier: "loup-gris", territoire: -10,
    paquet: [
      "epee-courte", "hache", "coutelas", "dague", "gourdin", "bois-cerf", "chapeau-berger", "bonnet-pompon", "cache-oreilles",
      "veste-peau", "manteau-fourrure", "gilet-berger", "gambison", "bottes-fourrees", "bottes-neige", "chaussettes-trouees", "mocassins",
      "braies-loup", "pagne-fourrure", "kilt-carreaux", "braies-rapiecees",
    ],
  },
  sanglier: {
    rarete: "commun", theme: "cuisine", familier: "sanglier-des-chenaies", territoire: 135,
    paquet: [
      "saucisson", "jambon", "poele", "rouleau-patisserie", "louche", "baton-marche", "marmite", "calot-boulanger", "passoire",
      "barrette-mineur", "tablier-boulanger", "gilet-berger", "pull-tricote", "gilet-laine", "bottes-cavalier", "sabots-bois",
      "chaussons-laine", "bottes", "braies-cuir", "jupe-laine", "braies-bleues", "pantalon-toile",
    ],
  },
  axolotl: {
    rarete: "peu-commun", theme: "mer", familier: "loutre-de-riviere", territoire: 75,
    paquet: [
      "canne-peche", "trident", "fronde", "lance", "sceptre-bois-flotte", "chapeau-pluie", "chapeau-pecheur", "bocal-poisson", "tricorne",
      "vareuse-pecheur", "pelerine-pluie", "maillot-marin", "gilet-sauvetage", "bottes-pluie", "bottes-pecheur", "espadrilles",
      "bottes-lacees", "pantalon-marin", "braies-bleues", "braies-retroussees", "jupe-paille",
    ],
  },
  corbeau: {
    rarete: "peu-commun", theme: "plumes", familier: "corbeau-freux", territoire: 0,
    paquet: [
      "plume-or", "arc", "arbalete", "fronde", "casque-plumet", "toque-paon", "nid-oiseau", "capuche", "manteau-plumes", "cape-capuche",
      "cape-voyage", "chemise", "bottes-plumes", "guetres", "bottes-lacees", "mocassins", "jupe-plumes", "braies-courtes", "braies-grises",
      "braies",
    ],
  },
  squelette: {
    rarete: "peu-commun", theme: "fete", familier: "feu-follet", territoire: 35,
    paquet: [
      "sucre-orge", "balai", "epee-bois", "lanterne", "citrouille", "chapeau-fete", "couronne-papier", "dragon-fete", "armure-os",
      "tunique-fete", "deguisement-ours", "costume-poulet", "chaussettes-trouees", "sabots-bois", "souliers-boucle", "pantoufles-lapin",
      "braies-fete", "calecon-pois", "braies-rapiecees", "pantalon-bouffant",
    ],
  },
  givre: {
    rarete: "epique", theme: "neige", familier: "hermine-blanche", territoire: 80,
    paquet: [
      "epee-longue", "hache-double", "lance", "fleau-armes", "harpe-or", "cache-oreilles", "toque-fourrure", "chapka", "couronne-givre",
      "manteau-fourrure", "manteau-hermine", "gambison", "plastron-cuir", "bottes-fourrees", "bottes-neige", "patins-glace",
      "raquettes-neige", "pagne-fourrure", "cuissards", "kilt-carreaux", "braies-lacees",
    ],
  },
  automate: {
    rarete: "epique", theme: "bronze", familier: "automate-a-vapeur", territoire: 5,
    paquet: [
      "bouclier-bronze", "epee-bronze", "rondache-bronze", "masse", "casque-visiere", "casque-crete", "casque-cuir", "casque-apparat",
      "cuirasse-bronze", "plastron-cuir", "gilet-cuir-cloute", "cotte-mailles", "bottes-bronze", "bottes-eperons", "bottes-ressorts",
      "bottes-fer", "jambieres-bronze", "cuissards", "tonneau", "braies-cuir",
    ],
  },
  magma: {
    rarete: "mystique", theme: "forge", familier: "salamandre-de-feu", territoire: 135,
    paquet: [
      "torche", "marteau-forgeron", "marteau-guerre", "epee-flamboyante", "lanterne", "lunettes-forgeron", "candelabre-or",
      "barrette-mineur", "cone", "tablier-forgeron", "armure-dragon", "gilet-cuir-cloute", "plastron-cuir", "bottes-fer",
      "bottes-ecarlates", "bottes-soleil", "bottes-eperons", "bleu-travail", "braies-flammes", "cuissards", "braies-rouges",
    ],
  },
  ovni: {
    rarete: "mystique", theme: "fusee", familier: "hibou-de-cristal", territoire: 50,
    paquet: [
      "lance-patates", "telecommande-de-tir", "parapluie", "rateau", "soucoupe-curieuse", "ogive", "abat-jour", "entonnoir",
      "nuage-orage", "tunique-etoilee", "cape-etoilee", "blouse-peintre", "chemise-jabot", "bottes-ressorts", "espadrilles", "guetres",
      "chaussures-marche", "calecon-pois", "pantalon-bouffant", "braies-bicolores", "braies-losanges",
    ],
  },
  dragon: {
    rarete: "legendaire", theme: "or", familier: "phenix", territoire: 135,
    paquet: [
      "epee-or", "torche", "epee-flamboyante", "hache-double", "casque-or", "heaume", "casque", "dragon-fete", "armure-dragon",
      "cotte-mailles", "plastron-fer", "tunique-brodee", "bottes-ecarlates", "bottes-eperons", "bottes-ecailles", "bottes-cavalier",
      "braies-flammes", "braies-rouges", "cuissards", "jambieres-fer",
    ],
  },
};

/** Les onze boss, dans l'ordre de leur cycle (le premier le 23 novembre 2026, puis un de plus chaque jour). */
export const BOSS_DE_LA_MAIN: readonly BossDeLaMain[] = ORDRE_DES_BOSS.map((id): BossDeLaMain => {
  const f = FICHES[id], b = BOSS.find((x) => x.id === id);
  if (!f || !b) throw new Error("boss sans fiche : " + id);
  const refus = refusDuPaquet(f.paquet);
  if (refus) throw new Error(`paquet du boss ${id} refusé : ${refus}`);
  if (!familierDuDuel(f.familier)) throw new Error(`familier du boss ${id} inconnu`);
  if (!FAMILLES.some((x) => x.id === f.theme)) throw new Error(`thème du boss ${id} inconnu`);
  return { id, titre: b.titre, rarete: f.rarete, theme: f.theme, paquet: f.paquet, familier: f.familier, territoire: f.territoire, machine: f.machine ?? ECONOME };
});

/** Le premier jour du cycle, à Paris (celui de « Coup pour coup »). */
export const PREMIER_JOUR_DES_BOSS = "2026-11-23";

/** Le rang dans le cycle du boss d'un jour (`AAAA-MM-JJ`, à Paris) : le même calcul que `internal.main_boss_du`. */
export function rangDuBossDuJour(jour: string): number {
  const n = Math.round((Date.parse(jour + "T00:00:00Z") - Date.parse(PREMIER_JOUR_DES_BOSS + "T00:00:00Z")) / 86400000);
  const k = BOSS_DE_LA_MAIN.length;
  return ((n % k) + k) % k;
}
export const bossDuJourDeLaMain = (jour: string): BossDeLaMain => BOSS_DE_LA_MAIN[rangDuBossDuJour(jour)]!;
export const bossDeLaMainParId = (id: string | null | undefined): BossDeLaMain | null => BOSS_DE_LA_MAIN.find((b) => b.id === id) ?? null;

/** La part, sur 100, qu'un joueur de bon sens avec le paquet de départ doit gagner contre lui (celle de « Coup pour coup »). */
export const cibleDuBoss = (b: BossDeLaMain): number => CIBLES_DES_BOSS[b.rarete];

export const cartesDuBoss = (b: BossDeLaMain): CarteDeLaMain[] => cartesDuPaquet(b.paquet);
/** Le familier du boss pour le moteur : sa famille et sa rareté. */
export const familierDuBoss = (b: BossDeLaMain): [number, number] => familierDuDuel(b.familier)!;

/**
 * Le territoire en plus du boss, posé sur le camp 1 d'un duel neuf (après `nouveauDuel`, avant la première manche), comme le
 * familier de la ferme : autant de territoire et de maximum ; depuis la version 3, le chef de son Gaulois unique (le boss porte
 * le nom de son modèle, `chefDuModele`), sauf le corbeau : son augure, qui montre la main d'en face, ne sert qu'à un joueur.
 */
export function poserLeBoss(G: Duel, b: BossDeLaMain): void {
  if (G.num !== 0) throw new Error("le boss se pose avant la première manche");
  G.camps[1].vie += b.territoire;
  G.camps[1].vieMax += b.territoire;
  G.camps[1].chef = b.id === "corbeau" ? 0 : chefDuModele(b.id);
}
