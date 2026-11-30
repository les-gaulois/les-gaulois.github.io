/**
 * « La main lisible » (maquette du 30 novembre 2026, à valider par le pilote) : ce que la révélation dit pour qu'on comprenne
 * chaque chiffre. Pour chaque carte, pourquoi son multiplicateur vaut ce qu'il vaut (la condition de son emplacement, tenue ou
 * non, ou ce que compte son genre) ; pour le coup, de quoi il est fait (la force de la combinaison, l'avance, le plafond, les
 * bonus). Tout vient des nombres du moteur (`EffetPose`, `Rapport`, `REGLES`, `V3`) : rien n'est estimé.
 */
import {
  BOUCLIER,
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
