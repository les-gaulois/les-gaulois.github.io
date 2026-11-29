/**
 * Qui revient dans « Mon Gaulois » : le bloc du haut de l'onglet Village de la Direction (28 novembre 2026, sur la
 * maquette validée par le pilote : « Oui, construis-le »), lu par `get_village_retours` (migration
 * `20261129007000_village_retours.sql` ; `20261129007100_village_retours_main.sql` y fait compter « La main de Gaulois »
 * dans « Joué un duel », à son ouverture du 29 novembre 2026).
 *
 * Le serveur compte les jours de visite du jeu : `internal.sentier_visites`, une ligne par compte et par jour de Paris,
 * cochée par `get_mon_sentier`, que le jeu appelle dès que le Gaulois existe, quel que soit l'onglet, depuis le 17 novembre
 * 2026. Seuls les comptes validés sont comptés, au moment du calcul. Avant ce jour, rien n'était noté : l'écran le dit
 * (« pas noté »), il ne l'invente pas.
 * Des totaux seulement, sans aucun nom, comme le reste de l'onglet.
 */
import { fmtInt } from "../format";

/** Un jour de Paris (« 2026-11-17 ») et le nombre de Gaulois venus ce jour-là. */
export interface JourDeVenue {
  jour: string;
  venus: number;
}

/** Une part pas encore lisible : les jours ne sont pas passés, ou le jeu ne notait pas encore les visites. */
export type PasEncore = "trop_tot" | "pas_note";

/** Parmi `sur` Gaulois qu'on peut déjà compter, `revenus` sont revenus. */
export interface Part {
  revenus: number;
  sur: number;
}

/** Une semaine d'arrivée (jour de création du Gaulois) et combien de ces Gaulois sont revenus ensuite. */
export interface Arrivee {
  /** Le lundi de la semaine, ou `avant` pour les Gaulois créés avant le premier jour noté. */
  semaine: string;
  arrives: number;
  lendemain: Part | PasEncore;
  septJours: Part | PasEncore;
  trenteJours: Part | PasEncore;
}

/** Une partie du jeu et le nombre de Gaulois qui y ont fait quelque chose ces 7 jours (d'après le journal du serveur). */
export interface Usage {
  partie: string;
  gaulois: number;
}

export interface RetoursDuVillage {
  lu_le: string;
  /** Le premier jour noté. */
  depuis: string;
  aujourdhui: string;
  /** Les Gaulois créés par des comptes validés. */
  gaulois: number;
  /** Les Gaulois venus au moins un des 7 derniers jours, aujourd'hui compris. */
  septJours: number;
  /** Venus au moins 6 des 7 derniers jours. */
  fideles: number;
  /** Créés il y a 7 jours ou plus, et pas venus ces 7 jours. */
  partis: number;
  jours: JourDeVenue[];
  arrivees: Arrivee[];
  usages: Usage[];
}

/** Les parties du jeu que le serveur sait compter, dans les mots de l'écran. */
export const NOMS_DES_USAGES: Readonly<Record<string, string>> = {
  boosters: "Acheté un booster",
  loterie: "Ouvert son booster de loterie",
  pass: "Pris un palier du pass",
  vestiaire: "Habillé son Gaulois",
  duel: "Joué un duel",
  casino: "Joué au casino",
  boutique: "Acheté à la boutique",
  forge: "Gravé ou fusionné à la forge",
  marche: "Vendu, acheté ou demandé au marché",
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const entier = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const part = (v: unknown): v is Part | PasEncore => {
  if (v === "trop_tot" || v === "pas_note") return true;
  if (typeof v !== "object" || v === null) return false;
  const p = v as Record<string, unknown>;
  return entier(p.revenus) && entier(p.sur) && p.sur > 0 && p.revenus <= p.sur;
};

/** La réponse du serveur, ou `null` si elle est illisible : jamais un chiffre deviné. */
export function lireRetours(x: unknown): RetoursDuVillage | null {
  if (typeof x !== "object" || x === null) return null;
  const r = x as Record<string, unknown>;
  const jours = Array.isArray(r.jours) ? r.jours : null;
  const arrivees = Array.isArray(r.arrivees) ? r.arrivees : null;
  const usages = Array.isArray(r.usages) ? r.usages : null;
  if (typeof r.lu_le !== "string" || typeof r.depuis !== "string" || !DATE.test(r.depuis) || typeof r.aujourdhui !== "string" || !DATE.test(r.aujourdhui)) return null;
  if (!entier(r.gaulois) || !entier(r.septJours) || !entier(r.fideles) || !entier(r.partis) || !jours || !arrivees || !usages) return null;
  const j = jours.filter((d): d is JourDeVenue => typeof d?.jour === "string" && DATE.test(d.jour) && entier(d.venus));
  const a = arrivees.filter((d): d is Arrivee => typeof d?.semaine === "string" && entier(d.arrives) && part(d.lendemain) && part(d.septJours) && part(d.trenteJours));
  const u = usages.filter((d): d is Usage => typeof d?.partie === "string" && d.partie in NOMS_DES_USAGES && entier(d.gaulois));
  if (j.length !== jours.length || a.length !== arrivees.length || u.length !== usages.length) return null;
  return { lu_le: r.lu_le, depuis: r.depuis, aujourdhui: r.aujourdhui, gaulois: r.gaulois, septJours: r.septJours, fideles: r.fideles, partis: r.partis, jours: j, arrivees: a, usages: u };
}

/** « 6 sur 8 », ou ce qui manque, en mots. */
export function partEnMots(p: Part | PasEncore): string {
  if (p === "trop_tot") return "trop tôt";
  if (p === "pas_note") return "pas noté";
  return `${fmtInt(p.revenus)} sur ${fmtInt(p.sur)}`;
}

const jourLong = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });
const jourEtMois = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long" });
const date = (jour: string) => new Date(`${jour}T12:00:00.000Z`);

/** « vendredi 28 novembre ». */
export const jourEnMots = (jour: string) => jourLong.format(date(jour));
/** « 17 novembre », pour une phrase qui finit par un point. */
export const jourEtMoisEnMots = (jour: string) => jourEtMois.format(date(jour));
/** « 17 nov. ». */
export const jourCourtEnMots = (jour: string) => jourCourt.format(date(jour));

/** Le nom d'une ligne d'arrivées : « Avant le 17 nov. » ou « Semaine du 17 nov. ». */
export function nomDeLArrivee(semaine: string, depuis: string): string {
  return semaine === "avant" ? `Avant le ${jourCourtEnMots(depuis)}` : `Semaine du ${jourCourtEnMots(semaine)}`;
}

/** Le lundi d'une date de Paris, pour poser un repère sous sa colonne. */
export const estUnLundi = (jour: string) => date(jour).getUTCDay() === 1;
