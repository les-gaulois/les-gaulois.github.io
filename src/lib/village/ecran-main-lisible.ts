/**
 * « La main lisible » (maquette du 30 novembre 2026, à valider par le pilote) : ce que la révélation dit pour qu'on comprenne
 * chaque chiffre. Pour chaque carte, pourquoi son multiplicateur vaut ce qu'il vaut (la condition de son emplacement, tenue ou
 * non, ou ce que compte son genre) ; pour le coup, de quoi il est fait (la force de la combinaison, l'avance, le plafond, les
 * bonus). Tout vient des nombres du moteur (`EffetPose`, `Rapport`, `REGLES`, `V3`) : rien n'est estimé.
 */
import {
  BOUCLIER,
  CORSAIRE,
  GENRES_EN_BREF,
  LEURRE,
  MINES,
  MIROIR,
  NOMS_DES_SORTES,
  PIEGE,
  SILO,
  SORTES_EN_BREF,
  TRAHISON,
  CAPITALE,
  CHAINE,
  CLASSIQUE,
  ECHO,
  MONTEE,
  PARI,
  PORT,
  RAVITAILLEMENT,
  REGLES,
  REVANCHE,
  USINE,
  V3,
  conditionEnMots,
  type CarteDeLaMain,
  type EffetPose,
  type Piege,
  type Rapport,
} from "../../../supabase/functions/code-discord/duel/main/index";
import { NOMS_DES_COMBINAISONS, enFois } from "./ecran-main";

/** L'emplacement d'une carte avec son possessif : « TON ARME », « TA TÊTE », « TES PIEDS ». */
const A_TOI = ["TON ARME", "TA TÊTE", "TON HAUT", "TES PIEDS", "TON BAS"] as const;
/** Ce que fait chaque emplacement, en un mot : son rôle, qui dit sa condition et ses deux genres. */
export const ROLES_DES_EMPLACEMENTS = ["attaque", "commande", "défend", "avance", "nourrit"] as const;

const pluriel = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;

export interface RaisonDeLEffet {
  /** « TON ARME », ou « TA TÊTE : CHAÎNE ». */
  titre: string;
  /** Ce qui compte : « SI TU ES DEVANT », « 2 CARTES DE SA FAMILLE AVANT ELLE ». */
  raison: string;
  /** Le multiplicateur qui en sort : « OUI : FOIS 1,5 », « NON : FOIS 1,15 », « FOIS 1,45 ». */
  verdict: string;
  /** La condition tient (ou le genre donne plus que son multiplicateur de toujours). */
  tient: boolean;
}

/**
 * Pourquoi la carte `k` de ta pose `P` a le multiplicateur `e` (son effet rendu par `effetsDeLaPose`) : la condition de son
 * emplacement pour une carte classique, sinon ce que son genre compte. Les nombres (cartes de la famille, poses déjà faites,
 * manches perdues) se relisent dans le multiplicateur même, qui en est fait.
 */
export function raisonDeLEffet(x: CarteDeLaMain, e: EffetPose, k: number, P: readonly CarteDeLaMain[]): RaisonDeLEffet {
  const r = x.rarE, T = REGLES.foisToujours[r]!, S = REGLES.foisSousCondition[r]!;
  const base = A_TOI[x.slot] ?? "TA CARTE";
  const titre = (nom: string): string => `${base} : ${nom}`;
  const fois = `FOIS ${enFois(e.fois)}`;
  switch (x.genre) {
    case CLASSIQUE:
      return { titre: base, raison: conditionEnMots(x.effet, x.slot).toUpperCase(), verdict: e.double ? `OUI : ${fois}` : `NON : ${fois} AU LIEU DE ${enFois(S)}`, tient: e.double };
    case CHAINE: {
      const n = P.slice(0, k).filter((y) => x.fam >= 0 && y.fam === x.fam).length;
      return { titre: titre("CHAÎNE"), raison: n ? `${pluriel(n, "CARTE", "CARTES")} DE SA FAMILLE AVANT ELLE` : "AUCUNE CARTE DE SA FAMILLE AVANT ELLE", verdict: fois, tient: n > 0 };
    }
    case ECHO:
      return { titre: titre("ÉCHO"), raison: e.double ? "ELLE RECOPIE LA CARTE À SA GAUCHE" : "RIEN À RECOPIER À SA GAUCHE", verdict: fois, tient: e.double };
    case MONTEE: {
      const pas = V3.pasMontee[r]!, n = pas ? Math.round((e.fois - T) / pas) : 0;
      return { titre: titre("MONTÉE"), raison: n ? `DÉJÀ POSÉE ${pluriel(n, "FOIS", "FOIS")} DANS CE DUEL` : "PREMIÈRE POSE : ELLE GRANDIRA", verdict: fois, tient: n > 0 };
    }
    case USINE: {
      const n = P.filter((y) => y.rar === 0).length;
      return { titre: titre("USINE"), raison: n ? `${pluriel(n, "CARTE DE BASE", "CARTES DE BASE")} DANS LA POSE` : "AUCUNE CARTE DE BASE DANS LA POSE", verdict: fois, tient: n > 0 };
    }
    case REVANCHE: {
      const n = Math.round((e.fois - T) / V3.pasRevanche);
      return { titre: titre("REVANCHE"), raison: n ? `${pluriel(n, "MANCHE PERDUE", "MANCHES PERDUES")} D'AFFILÉE` : "AUCUNE MANCHE PERDUE D'AFFILÉE", verdict: fois, tient: n > 0 };
    }
    case PARI:
      return { titre: titre("PARI"), raison: `SI TU PERDS : MOINS ${V3.pariPerte} DE TERRITOIRE`, verdict: fois, tient: true };
    case CAPITALE:
      return { titre: titre("CAPITALE"), raison: `SI TU GAGNES : PLUS ${V3.capitale} DE COUP`, verdict: fois, tient: false };
    case RAVITAILLEMENT:
      return { titre: titre("RAVITAILLEMENT"), raison: `SI TU GAGNES : PLUS ${V3.ravitaillement} DE TERRITOIRE`, verdict: fois, tient: false };
    case BOUCLIER:
      return { titre: titre("BOUCLIER"), raison: "LE PREMIER PIÈGE D'EN FACE RATE", verdict: fois, tient: false };
    case PORT:
      return { titre: titre("PORT"), raison: "COMPTE DANS N'IMPORTE QUELLE ALLIANCE", verdict: fois, tient: false };
    default:
      return { titre: base, raison: "", verdict: fois, tient: S === e.fois };
  }
}

/**
 * De quoi le coup est fait, en lignes : qui gagne et de combien, la force de sa combinaison, son avance (25 fois l'écart divisé
 * par son score), le plafond s'il a coupé, puis ce qui s'ajoute (capitale, bombardier, éruption : le reste jusqu'aux dégâts
 * du moteur), et le coup. Une égalité ne frappe pas.
 */
export function partsDuCoup(r: Pick<Rapport, "gagnant" | "scores" | "combinaisons" | "diff" | "degats">): string[] {
  const w = r.gagnant;
  if (w !== 0 && w !== 1) return ["ÉGALITÉ", "PERSONNE NE FRAPPE"];
  const moi = w === 0;
  const comb = r.combinaisons[w] ?? 0;
  const base = REGLES.coupDeLaCombinaison[comb] ?? 0;
  const sw = r.scores[w] ?? 0;
  const avance = sw > 0 ? Math.floor((REGLES.coupDeLEcart * r.diff) / sw) : 0;
  const brut = Math.min(REGLES.plafond, base + avance);
  const reste = r.degats - brut;
  const nom = comb ? (NOMS_DES_COMBINAISONS[comb] ?? "").toUpperCase() : moi ? "TES CARTES" : "SES CARTES";
  const l = [moi ? `TU GAGNES DE ${r.diff}` : `LA MACHINE GAGNE DE ${r.diff}`, `${nom} : ${base}`];
  if (avance) l.push(`${moi ? "TON" : "SON"} AVANCE : PLUS ${avance}`);
  if (base + avance > REGLES.plafond) l.push(`PLAFOND : ${REGLES.plafond}`);
  if (reste > 0) l.push(`BONUS : PLUS ${reste}`);
  l.push(`COUP ${r.degats}`);
  return l;
}

/* ---------- La carte elle-même : son étiquette, ce qu'elle donnerait maintenant ---------- */

/** La condition de chaque emplacement, en deux mots, pour l'étiquette de la carte. */
const CONDITIONS_EN_BREF: Readonly<Record<number, string>> = { 1: "SI DERRIÈRE", 2: "SI DEVANT", 6: "POSE DE 5", 8: "APRÈS VICTOIRE", 10: "DÈS MANCHE 6" };
/** Ce que fait chaque piège, en un verbe (rang dans `SORTES`). */
export const VERBES_DES_PIEGES: Readonly<Record<number, string>> = {
  [CORSAIRE]: "VOLE", [LEURRE]: "PARE", [MIROIR]: "COPIE", [TRAHISON]: "RETOURNE", [MINES]: "MINE", [SILO]: "MISSILE",
};
export interface EtiquetteDeCarte {
  /** Le grand mot : « FOIS 2 », ou le nom du piège. */
  haut: string;
  /** Le petit : « SI DEVANT : OUI », « 2 SI DEVANT », le genre, ou le verbe du piège. */
  bas: string;
  /** actif : sa condition tient (ou son genre donne plus) ; repos : elle ne tient pas ; bonus : un genre sans condition ; piege. */
  ton: "actif" | "repos" | "bonus" | "piege";
}
/**
 * L'étiquette lisible d'une carte, posée sur sa face dans la main et la pose : ce qu'elle donnerait si on la posait maintenant
 * (`e` : son effet calculé par le moteur avec la pose en cours), et pourquoi.
 */
export function etiquetteDeCarte(x: CarteDeLaMain, e: EffetPose | null): EtiquetteDeCarte {
  if (x.effet === PIEGE) return { haut: (SORTES_EN_BREF[x.sorte] ?? "PIÈGE").toUpperCase(), bas: VERBES_DES_PIEGES[x.sorte] ?? "PIÈGE", ton: "piege" };
  const r = x.rarE, T = REGLES.foisToujours[r]!, S = REGLES.foisSousCondition[r]!;
  const fois = e ? e.fois : T;
  if (x.genre === CLASSIQUE) {
    const cond = CONDITIONS_EN_BREF[x.effet] ?? "";
    return e?.double ? { haut: `FOIS ${enFois(fois)}`, bas: `${cond} : OUI`, ton: "actif" } : { haut: `FOIS ${enFois(T)}`, bas: `${enFois(S)} ${cond}`, ton: "repos" };
  }
  return { haut: `FOIS ${enFois(fois)}`, bas: (GENRES_EN_BREF[x.genre] ?? "").toUpperCase(), ton: e?.double ? "actif" : "bonus" };
}

/* ---------- Les pièges : qui vise quoi, et ce qu'il s'est passé ---------- */

const A_LUI = ["SON ARME", "SA TÊTE", "SON HAUT", "SES PIEDS", "SON BAS"] as const;
const deLaCarte = (camp: number, x: CarteDeLaMain | undefined): string => {
  const t = x ? (camp === 0 ? A_TOI : A_LUI)[x.slot] : undefined;
  if (!t) return camp === 0 ? "TA CARTE" : "SA CARTE";
  return `DE ${t}`;
};

/**
 * Ce qu'un piège d'en face viserait dans ta pose : ton plus gros multiplicateur (les pièges prennent toujours le plus gros),
 * et ce qui le protège (un leurre ou un bouclier dans ta pose).
 */
export function cibleDesPieges(P: readonly CarteDeLaMain[], E: readonly EffetPose[]): { k: number; ligne: string; protege: string | null; marque: string } | null {
  let j = -1;
  E.forEach((e, k) => { if (!e.piege && e.fois > 100 && (j < 0 || e.fois > E[j]!.fois)) j = k; });
  const leurre = P.some((x) => x.effet === PIEGE && x.sorte === LEURRE);
  const bouclier = P.some((x) => x.effet !== PIEGE && x.genre === BOUCLIER);
  const protege = leurre ? "TON LEURRE LE PARERAIT" : bouclier ? "TON BOUCLIER LE PARERAIT" : null;
  if (j < 0) return null;
  return { k: j, ligne: `UN PIÈGE VISERAIT : FOIS ${enFois(E[j]!.fois)} ${deLaCarte(0, P[j])}`, protege, marque: protege ? "CIBLE, PROTÉGÉE" : "CIBLE DES PIÈGES" };
}

/**
 * Le récit d'un piège pendant la révélation, en lignes courtes : qui l'a joué, ce qu'il a fait et sur quelle carte, puis les
 * scores avant et après lui (`avant`), lus dans le rapport du moteur.
 */
export function recitDuPiege(pg: Pick<Piege, "camp" | "k" | "carte" | "fois" | "sorte" | "issue" | "apres"> & Partial<Piege>, P: readonly [readonly CarteDeLaMain[], readonly CarteDeLaMain[]], avant: readonly [number, number]): string[] {
  const moi = pg.camp === 0, o = 1 - pg.camp;
  const nom = pg.sorte === -2 ? "GRAND GEL" : (NOMS_DES_SORTES[pg.sorte] ?? "PIÈGE").toUpperCase();
  const qui = pg.chef ? (moi ? "TON CHEF" : "SON CHEF") : `${moi ? "TON" : "SON"} ${nom}`;
  const cible = pg.carte >= 0 ? deLaCarte(o, P[o]?.[pg.carte]) : "";
  const f = `FOIS ${enFois(pg.fois)}`;
  const l: string[] = [qui];
  const leSien = moi ? "SON" : "TON", laSienne = moi ? "SA" : "TA";
  switch (pg.issue) {
    case "prend":
      if (pg.sorte === MIROIR) l.push(`COPIE DEUX FOIS LE ${f}`, cible);
      else if (pg.sorte === TRAHISON) l.push(`RETOURNE LE ${f} ${cible}`, "IL DIVISE AU LIEU DE MULTIPLIER");
      else if (pg.carte >= 0 && pg.sorte === LEURRE) l.push("RIEN À PARER : IL VOLE", `LE ${f} ${cible}`);
      else if (pg.carte >= 0) l.push(`VOLE LE ${f} ${cible}`);
      else l.push("JOUE SON EFFET");
      break;
    case "leurre": l.push(`${leSien} LEURRE LE PARE`); break;
    case "bouclier": l.push(`${leSien} BOUCLIER LE PARE`); break;
    case "chef": l.push(`${leSien} CHEF LE PARE`); break;
    case "sam": l.push("ARRÊTÉ ET RENVOYÉ"); break;
    case "vide": l.push("RIEN À PRENDRE", "AUCUN MULTIPLICATEUR EN FACE"); break;
    case "arme":
      l.push(pg.sorte === SILO ? `ARMÉ : MOINS ${V3.silo} EN FACE` : "ARMÉ SOUS LA PLANCHE", pg.sorte === SILO ? "À LA MANCHE SUIVANTE, SAUF LEURRE" : "SAUTE SOUS LA COMBINAISON SUIVANTE");
      break;
    case "saute": l.push(`${laSienne} COMBINAISON NE COMPTE PLUS`); break;
    case "explose": l.push(`MOINS ${V3.silo} DE TERRITOIRE ${moi ? "POUR LA MACHINE" : "POUR TOI"}`); break;
    case "desamorce": l.push(`${leSien} LEURRE LE DÉSAMORCE`); break;
    case "gel": l.push("LES MULTIPLICATEURS D'EN FACE", "NE COMPTENT QU'À MOITIÉ"); break;
  }
  const ap = pg.apres;
  const bouge = [0, 1].filter((i) => ap[i] !== avant[i]);
  if (pg.issue !== "arme" && pg.issue !== "explose") {
    if (!bouge.length) l.push("LES SCORES NE BOUGENT PAS");
    for (const i of bouge) l.push(`${i ? "MACHINE" : "TOI"} : ${avant[i]} DEVIENT ${ap[i]}`);
  }
  return l;
}

/* ---------- La fin du duel : ce que tu as fait ---------- */

export interface BilanDuDuel {
  manches: [number, number];
  plusGrosCoup: number;
  vols: number;
  parades: number;
  volesChezToi: number;
}
/** Le bilan d'un duel, lu dans ses manches : manches gagnées de chaque côté, ton plus gros coup, tes vols, tes parades. */
export function bilanDuDuel(manches: readonly { rapport: Pick<Rapport, "gagnant" | "degats" | "pieges"> }[]): BilanDuDuel {
  const b: BilanDuDuel = { manches: [0, 0], plusGrosCoup: 0, vols: 0, parades: 0, volesChezToi: 0 };
  for (const { rapport: r } of manches) {
    if (r.gagnant === 0 || r.gagnant === 1) b.manches[r.gagnant] = b.manches[r.gagnant]! + 1;
    if (r.gagnant === 0) b.plusGrosCoup = Math.max(b.plusGrosCoup, r.degats);
    for (const pg of r.pieges ?? []) {
      if (pg.issue === "prend" && pg.camp === 0) b.vols++;
      if (pg.issue === "prend" && pg.camp === 1) b.volesChezToi++;
      if (pg.camp === 1 && ["leurre", "bouclier", "chef", "sam", "desamorce"].includes(pg.issue)) b.parades++;
    }
  }
  return b;
}
