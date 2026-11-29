/**
 * Les boosters des cadres et des effets (29 novembre 2026, demande du pilote : « un booster cadre et un booster cartes
 * (effets plutôt) », avant de retirer la boutique « pour laisser place uniquement au marché et booster » ; doubles revendus
 * au marché, maquette validée : « Oui, construis-les »). Le serveur décide de tout (migration
 * `20261130000100_boosters_des_cadres_et_des_effets.sql`) : prix, chances, tirage, doubles. Ici, la lecture de ses réponses
 * et les mots de l'écran.
 *
 * Deux genres côté serveur : 'cadre' (les cadres du rayon Cadres, `cadres.ts`) et 'carte' (les finitions du rayon Cartes,
 * `cartes.ts`, appelées « effets » à l'écran et sur le booster). Le premier exemplaire va à la collection ; les suivants
 * sont des doubles, qui se vendent au marché.
 */
import type { SorteDeBooster } from "../jeu/boosters";
import { cadreParId, type CadreDuRayon } from "./cadres";
import { finitionParId, type FinitionDuRayon } from "./cartes";

export const GENRES_COSMETIQUES = ["cadre", "carte"] as const;
export type GenreCosmetique = (typeof GENRES_COSMETIQUES)[number];

export const RARETES_COSMETIQUES = ["commun", "peu-commun", "epique", "mystique", "legendaire"] as const;
export type RareteCosmetique = (typeof RARETES_COSMETIQUES)[number];

/** Le prix et les chances des deux boosters, ceux du serveur (internal.booster_cosmetiques_prix et _chances ; un test compare). */
export const BOOSTER_COSMETIQUES = {
  prix: 400,
  chances: { commun: 50, "peu-commun": 30, epique: 13, mystique: 5, legendaire: 2 } as Readonly<Record<RareteCosmetique, number>>,
} as const;

/** Le paquet de chaque genre (`boosters-dessins.ts`) et ses mots. */
export const SORTE_DU_GENRE: Readonly<Record<GenreCosmetique, Extract<SorteDeBooster, "cadres" | "effets">>> = { cadre: "cadres", carte: "effets" };
export const GENRE_DE_LA_SORTE: Readonly<Record<"cadres" | "effets", GenreCosmetique>> = { cadres: "cadre", effets: "carte" };
export const NOMS_DU_GENRE: Readonly<Record<GenreCosmetique, { booster: string; un: string; des: string; nouveau: string; type: string }>> = {
  cadre: { booster: "Booster des cadres", un: "un cadre", des: "cadres", nouveau: "Nouveau cadre", type: "Cadre de la carte" },
  carte: { booster: "Booster des effets", un: "un effet", des: "effets", nouveau: "Nouvel effet", type: "Effet de la carte" },
};

/** Ce que le compte a d'un genre : sa collection, et ses doubles par identifiant. */
export interface CollectionCosmetique {
  possedes: string[];
  doubles: Record<string, number>;
}

/** La réponse de `get_boosters_cosmetiques`. */
export interface MesBoostersCosmetiques {
  solde: number;
  peutAcheter: boolean;
  god: boolean;
  prix: number;
  chances: Record<RareteCosmetique, number>;
  /** Le prix d'aujourd'hui d'un cadre ou d'un effet de chaque rareté : le plus haut permis au marché. */
  valeurs: Record<RareteCosmetique, number>;
  cadre: CollectionCosmetique;
  carte: CollectionCosmetique;
}

/** La réponse de `ouvrir_booster_cosmetique`. */
export interface OuvertureCosmetique {
  solde: number;
  genre: GenreCosmetique;
  chose: string;
  rarete: RareteCosmetique;
  double: boolean;
  /** Les doubles du compte pour cette chose, celui-ci compris. */
  doubles: number;
}

const objet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const entier = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const ID = /^[a-z]+(-[a-z]+)*$/;
const estGenre = (v: unknown): v is GenreCosmetique => (GENRES_COSMETIQUES as readonly unknown[]).includes(v);
const estRarete = (v: unknown): v is RareteCosmetique => (RARETES_COSMETIQUES as readonly unknown[]).includes(v);

function lireParRarete(v: unknown, ok: (n: number) => boolean): Record<RareteCosmetique, number> | null {
  if (!objet(v)) return null;
  const r: Partial<Record<RareteCosmetique, number>> = {};
  for (const rarete of RARETES_COSMETIQUES) {
    const n = v[rarete];
    if (typeof n !== "number" || !Number.isFinite(n) || !ok(n)) return null;
    r[rarete] = n;
  }
  return r as Record<RareteCosmetique, number>;
}

function lireCollection(v: unknown): CollectionCosmetique | null {
  if (!objet(v) || !Array.isArray(v["possedes"]) || !objet(v["doubles"])) return null;
  const possedes = v["possedes"].filter((p): p is string => typeof p === "string" && ID.test(p));
  if (possedes.length !== v["possedes"].length) return null;
  const doubles: Record<string, number> = {};
  for (const [id, n] of Object.entries(v["doubles"])) {
    if (!ID.test(id) || !entier(n) || n < 1) return null;
    doubles[id] = n;
  }
  return { possedes, doubles };
}

/** Lit `get_boosters_cosmetiques` ; `null` si la réponse est illisible ou un refus. */
export function lireBoostersCosmetiques(v: unknown): MesBoostersCosmetiques | null {
  if (!objet(v) || v["ok"] !== true) return null;
  const { solde, peut_acheter, god, prix } = v;
  if (!entier(solde) || solde < 0 || typeof peut_acheter !== "boolean" || typeof god !== "boolean" || !entier(prix) || prix < 1) return null;
  const chances = lireParRarete(v["chances"], (n) => n >= 0 && n <= 100);
  const valeurs = lireParRarete(v["valeurs"], (n) => Number.isInteger(n) && n > 0);
  const cadre = lireCollection(v["cadre"]);
  const carte = lireCollection(v["carte"]);
  if (!chances || !valeurs || !cadre || !carte) return null;
  const total = RARETES_COSMETIQUES.reduce((s, r) => s + chances[r], 0);
  if (Math.abs(total - 100) > 1e-6) return null;
  return { solde, peutAcheter: peut_acheter, god, prix, chances, valeurs, cadre, carte };
}

/** Lit `ouvrir_booster_cosmetique` réussi ; `null` sinon. Le cadre ou l'effet doit être connu de ce code. */
export function lireOuvertureCosmetique(v: unknown): OuvertureCosmetique | null {
  if (!objet(v) || v["ok"] !== true) return null;
  const { solde, genre, chose, rarete, double, doubles } = v;
  if (!entier(solde) || solde < 0 || !estGenre(genre) || typeof chose !== "string" || !estRarete(rarete) || typeof double !== "boolean" || !entier(doubles) || doubles < 0) return null;
  if (double !== doubles > 0) return null;
  const connue = choseDuCatalogue(genre, chose);
  if (!connue || connue.rarete !== rarete) return null;
  return { solde, genre, chose, rarete, double, doubles };
}

/** Le cadre ou l'effet du catalogue de ce code ; `null` s'il est inconnu. */
export function choseDuCatalogue(genre: GenreCosmetique, id: string): CadreDuRayon | FinitionDuRayon | null {
  return genre === "cadre" ? cadreParId(id) : finitionParId(id);
}

/** La valeur moyenne d'un booster aux prix d'aujourd'hui : pour chaque rareté, sa chance fois son prix. */
export function valeurMoyenne(chances: Readonly<Record<RareteCosmetique, number>>, valeurs: Readonly<Record<RareteCosmetique, number>>): number {
  return RARETES_COSMETIQUES.reduce((s, r) => s + (chances[r] / 100) * valeurs[r], 0);
}

/** Un refus du serveur, en mots. */
export function refusDuBoosterCosmetique(code: string): string {
  switch (code) {
    case "solde_insuffisant":
      return "Il vous manque des statères pour ce booster.";
    case "prix_change":
      return "Le prix du booster vient de changer. La page se relit : regardez le nouveau prix.";
    case "mode_god":
      return "Pendant un essai du mode GOD, ce booster ne s'ouvre pas.";
    case "not_validated":
      return "Votre compte doit d'abord être validé par l'équipe gauloise.";
    case "no_gaulois":
      return "Créez d'abord votre Gaulois.";
    case "rate_limited":
      return "Trop de demandes d'un coup : attendez une minute.";
    case "suspended":
      return "Votre compte est suspendu.";
    case "not_signed_in":
      return "Reconnectez-vous pour ouvrir ce booster.";
    default:
      return "Le booster n'a pas pu s'ouvrir. Réessayez dans un instant.";
  }
}
