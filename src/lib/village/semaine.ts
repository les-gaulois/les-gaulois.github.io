/**
 * « La semaine du guerrier » (27 décembre 2026, maquette validée par le pilote), en haut du pass : sept jours gagnants, deux
 * jokers, un booster aux jours 3 et 5, une créature au choix au septième. Le serveur décide de tout (migration
 * `20261227000800_semaine_du_guerrier.sql`) : les jours, la série, ce qui attend. Ici, la lecture et les mots.
 */
import { modeleParId } from "../../../supabase/functions/code-discord/modeles/index";
import type { PalierReponse } from "./contrat";
import { lirePalierPris } from "./sentier";

/** Les règles : les mêmes que la migration, un test compare. */
export const JOURS = 7;
export const JOURS_DE_LA_SAISON = 10;
export const JOKERS = 2;
/** Les cases à booster ; la septième en donne un aussi, une fois la créature de la saison donnée. */
export const CASES_A_BOOSTER: readonly number[] = [3, 5];
/** Les créatures au choix, dans l'ordre de l'écran : celles de `internal.semaine_choix()`. */
export const CREATURES = ["renard", "requin", "loup", "lezard", "sanglier"] as const;

/** Un booster qui attend : le premier jour de sa série, et sa case (10 : les dix jours de la saison). */
export interface BoosterDeLaSemaine {
  serie: string;
  cas: number;
}

export interface Semaine {
  /** Les jours gagnants de la série, de 0 à 7. */
  fait: number;
  jokers: number;
  /** Les jours gagnants de la saison. */
  total: number;
  /** Le premier jour de la série ; `null` tant qu'elle n'a pas commencé. */
  serie: string | null;
  /** Ce que le dernier jour fini a changé. */
  hier: "joker" | "reparti" | null;
  aujourdhui: "gagne" | "joue" | null;
  /** Ce que donne la case 7 de cette série. */
  sept: "creature" | "booster";
  /** La créature déjà choisie cette saison. */
  creature: string | null;
  /** Une créature attend d'être choisie. */
  a_choisir: boolean;
  /** Celles des cinq que le compte a déjà. */
  possedes: string[];
  boosters: BoosterDeLaSemaine[];
}

const objet = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const entier = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
const estJour = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** La semaine lue ; `null` s'il n'y en a pas, ou si la réponse n'a pas la forme attendue : le pass s'affiche alors comme avant. */
export function lireSemaine(reponse: unknown): Semaine | null {
  const s = objet(objet(reponse)?.["semaine"]);
  if (!s) return null;
  const { fait, jokers, total, serie, hier, aujourdhui, sept, creature, possedes, boosters } = s;
  if (!entier(fait, JOURS) || !entier(jokers, JOKERS) || !entier(total, 366) || !(serie === null || estJour(serie))) return null;
  if (sept !== "creature" && sept !== "booster") return null;
  if (!Array.isArray(possedes) || !Array.isArray(boosters)) return null;
  const attendent: BoosterDeLaSemaine[] = [];
  for (const brut of boosters) {
    const b = objet(brut);
    if (!b || !estJour(b["serie"]) || !entier(b["cas"], JOURS_DE_LA_SAISON)) return null;
    attendent.push({ serie: b["serie"], cas: b["cas"] });
  }
  return {
    fait,
    jokers,
    total,
    serie,
    hier: hier === "joker" || hier === "reparti" ? hier : null,
    aujourdhui: aujourdhui === "gagne" || aujourdhui === "joue" ? aujourdhui : null,
    sept,
    creature: typeof creature === "string" && modeleParId(creature) ? creature : null,
    a_choisir: s["a_choisir"] === true,
    possedes: possedes.filter((id): id is string => typeof id === "string"),
    boosters: attendent,
  };
}

/** `ouvrir_semaine()` lue : la même réponse qu'un palier du pass, sous un autre numéro. */
export function lireBoosterDeLaSemaine(reponse: unknown): PalierReponse | null {
  const r = objet(reponse);
  return r ? lirePalierPris({ ...r, palier: r["cas"] }) : null;
}

/** Le booster de cette case, s'il attend dans la série montrée. */
export const boosterDeLaCase = (s: Semaine, cas: number): BoosterDeLaSemaine | null => s.boosters.find((b) => b.serie === s.serie && b.cas === cas) ?? null;

/** Les boosters qu'aucune case ne montre : ceux d'une série d'avant. Ils attendent, ils ne se perdent pas. */
export const boostersDAvant = (s: Semaine): BoosterDeLaSemaine[] => s.boosters.filter((b) => b.serie !== s.serie || b.cas > JOURS);

/** Ce qui attend, pour la tuile du pass au hall : les boosters et la créature. */
export const gainsDeLaSemaine = (s: Semaine | null): number => (s ? s.boosters.length + (s.a_choisir ? 1 : 0) : 0);

/** Le jour en mots : ce qu'il s'est passé, puis ce qu'il reste à faire. */
export function motDeLaSemaine(s: Semaine): string {
  if (s.aujourdhui === "gagne") return s.fait === JOURS ? "Semaine réussie !" : "Jour gagné. À demain !";
  const avant = s.aujourdhui === "joue" ? "Joué sans gagner : aucun joker utilisé. " : s.hier === "joker" ? "Hier manqué : un joker utilisé. " : s.hier === "reparti" ? "Trois jours manqués : la série repart. " : "";
  return `${avant}${s.fait === JOURS ? "Gagnez une partie pour une nouvelle série" : "Gagnez une partie avant minuit"}`;
}

/** Le rappel du hall, sur la tuile du pass : seulement tant que le jour n'est pas gagné et qu'une série est en route. */
export const rappelDeLaSemaine = (s: Semaine | null): { court: string; mots: string } | null =>
  s && s.aujourdhui !== "gagne" && s.fait > 0 && s.fait < JOURS ? { court: `Jour ${s.fait + 1} sur ${JOURS}`, mots: `jour ${s.fait + 1} sur ${JOURS} de la semaine du guerrier : gagnez une partie avant minuit` } : null;

/** Le refus, dans les mots de la semaine ; `null` : le message ordinaire. */
export const messageDeLaSemaine = (code: string): string | null =>
  code === "palier_pas_atteint" ? "Ce jour n'est pas encore gagné."
  : code === "deja_pris" ? "Ce gain est déjà pris."
  : code === "deja_possede" ? "Vous avez déjà cette créature."
  : code === "mode_god" ? "Le mode GOD est allumé : vos gains attendent la fin de l'essai."
  : null;
