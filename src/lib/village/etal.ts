import { POCHETTES_GAGNEES, type PochetteGagnee } from "./contrat";

/**
 * L'étal des pochettes (17 novembre 2026, choisi par le pilote parmi trois exemples posés sur la vraie page : « B, une à
 * la fois ») : en tête de l'onglet « Les pochettes », les pochettes posées sur un étal devant la bannière du membre.
 * L'étal sert de menu : la pochette choisie se soulève, et seule sa carte s'affiche dessous, avec tout ce qu'elle avait
 * (chances, règles, album au survol, bouton ; l'ouverture dans sa fenêtre). Rien ici ne décide d'un droit ni d'un prix : le serveur le fait.
 */

/**
 * Les pochettes de l'étal, de gauche à droite : l'ordre où elles étaient empilées dans l'onglet, et depuis le 29 novembre
 * 2026 les boosters des cadres et des effets, et le 30 novembre celui des bannières de la boutique (`fanions`,
 * `boosters-cosmetiques.ts`), qui ne se gagnent ni à la loterie ni aux paliers. Le booster des bannières d'avant, celui des
 * 20 trésors (`bannieres`), s'appelle depuis « Le booster des trésors ».
 */
export const POCHETTES_DE_L_ETAL = ["surprise", "stateres", "familiers", "fanions", "bannieres", "cadres", "effets", "modeles"] as const;
export type PochetteDeLEtal = (typeof POCHETTES_DE_L_ETAL)[number];

/** Les boosters offerts ou gagnés de ce genre, à ouvrir sans payer : jamais pour les cadres et les effets. */
export function gagneesDe(gagnees: Readonly<Partial<Record<PochetteGagnee, number>>>, id: PochetteDeLEtal): number {
  return (POCHETTES_GAGNEES as readonly string[]).includes(id) ? (gagnees[id as PochetteGagnee] ?? 0) : 0;
}

/** Le nom court d'une pochette, sur son étiquette : il tient sous la pochette, même sur un téléphone. */
export const NOMS_SUR_L_ETAL: Readonly<Record<PochetteDeLEtal, string>> = {
  surprise: "Surprise",
  stateres: "Statères",
  familiers: "Familiers",
  fanions: "Bannières",
  bannieres: "Trésors",
  cadres: "Cadres",
  effets: "Effets",
  modeles: "Uniques",
};

/** Le nom entier, pour un lecteur d'écran et pour le survol. */
export const NOMS_ENTIERS: Readonly<Record<PochetteDeLEtal, string>> = {
  surprise: "Le booster surprise",
  stateres: "Le booster de statères",
  familiers: "Le booster des familiers",
  fanions: "Le booster des bannières",
  bannieres: "Le booster des trésors",
  cadres: "Le booster des cadres",
  effets: "Le booster des effets",
  modeles: "Le booster des Gaulois uniques",
};

/**
 * La pochette ouverte à l'arrivée : la première qui a été gagnée à la loterie et reste à ouvrir (elle ne coûte rien),
 * sinon la pochette surprise.
 */
export function pochetteDOuverture(gagnees: Readonly<Partial<Record<PochetteGagnee, number>>>): PochetteDeLEtal {
  return POCHETTES_DE_L_ETAL.find((id) => gagneesDe(gagnees, id) > 0) ?? "surprise";
}

/** « 2 offerts », « 1 offert » : les boosters de ce genre offerts (loterie, palier de victoires), sur l'étiquette ; `null` sans aucun. */
export function motsDesGagnees(nombre: number | undefined): string | null {
  if (!nombre || nombre < 1) return null;
  return `${nombre} ${nombre > 1 ? "offerts" : "offert"}`;
}

/** Le nom de chaque booster dans une phrase, un ou plusieurs (« les pochettes » sont « les boosters » depuis le 21 novembre 2026). */
const NOMS_EN_PHRASE: Readonly<Record<PochetteDeLEtal, { un: string; des: string }>> = {
  surprise: { un: "un booster surprise", des: "boosters surprises" },
  stateres: { un: "un booster de statères", des: "boosters de statères" },
  familiers: { un: "un booster des familiers", des: "boosters des familiers" },
  fanions: { un: "un booster des bannières", des: "boosters des bannières" },
  bannieres: { un: "un booster des trésors", des: "boosters des trésors" },
  cadres: { un: "un booster des cadres", des: "boosters des cadres" },
  effets: { un: "un booster des effets", des: "boosters des effets" },
  modeles: { un: "un booster des Gaulois uniques", des: "boosters des Gaulois uniques" },
};

/**
 * La phrase dite juste après la création du Gaulois, quand des boosters surprise l'attendent (dix offerts à la création,
 * migration 20261128001100, plus ceux gagnés avant) : le nombre est celui que le serveur a rendu, tous les bons surprise
 * compris. Un compte pas encore validé ne peut pas encore les ouvrir (`village_acheteur`) : la phrase le dit. `null` sans aucun.
 */
export function boostersDeDepartEnMots(nombre: number | undefined, valide: boolean): string | null {
  if (!nombre || nombre < 1) return null;
  const ou = `dans « Mon Gaulois », onglet « Les boosters », à ouvrir sans rien payer${valide ? "" : " une fois votre compte validé"}.`;
  return nombre === 1 ? `Un booster surprise vous attend ${ou}` : `${nombre} ${NOMS_EN_PHRASE.surprise.des} vous attendent ${ou}`;
}

/** Les boosters gagnés à la loterie qui restent à ouvrir, en mots : « 2 boosters surprises », « un booster de statères ». */
export function boostersGagnesEnMots(bons: Readonly<Partial<Record<PochetteGagnee, number>>>): string[] {
  return POCHETTES_DE_L_ETAL.flatMap((cle) => {
    const n = gagneesDe(bons, cle);
    return n < 1 ? [] : [n === 1 ? NOMS_EN_PHRASE[cle].un : `${n} ${NOMS_EN_PHRASE[cle].des}`];
  });
}
