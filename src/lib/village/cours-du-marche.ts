/**
 * Le cours du marché des Gaulois (29 novembre 2026, maquette validée par le pilote : « Construis-le ») : ce que l'écran « Le
 * marché » lit du serveur (`get_cours_du_marche`, `get_cours_d_un_objet`, `get_mes_echanges`, migration
 * 20261129008000_marche_cours_et_ordres_croises) et ses mots. Le serveur relit les ventes des 30 derniers jours dans les
 * tables du marché, sans aucun nom de membre et au jour près, jamais à l'heure ; ici, seulement la lecture, les tendances en
 * mots et la place des points des courbes, lisses depuis le soir du 29 novembre 2026 (`CourbeDuCours.tsx`). Le cours ne change aucun prix du jeu : la boutique, la revente et les prix de référence
 * restent ceux de `contrat.ts`. Depuis la migration 20261130000200, les cadres et les effets y passent aussi, par leurs
 * doubles (`choseDuMarche`, `lireDoubles`).
 */
import { ORDRE_RARETES, type Rarete } from "../gaulois";
import type { OffreDuMarche, RefDuMarche } from "./contrat";
import { choseDuMarche, lireDoubles, type ChoseDuMarche, type DoubleLisible } from "./ecran-marche";

/** Une vente au marché : son jour (`AAAA-MM-JJ`, heure de Paris) et son prix. */
export interface VenteDuCours {
  jour: string;
  prix: number;
}

/** Le cours d'un objet échangé ou en vente : ses ventes, ses médianes sur deux semaines, le meilleur de son carnet. */
export interface CoursDUnObjet extends RefDuMarche {
  /** Son prix de référence, celui de sa rareté : un repère, pas un plafond ; `null` : le serveur ne l'a pas dit. */
  prixBoutique: number | null;
  /** Ventes des 30 derniers jours, au jour, de la plus ancienne à la plus récente. */
  ventes: VenteDuCours[];
  /** Le prix médian des 7 derniers jours, puis des 7 d'avant ; `null` : aucune vente dans ces jours-là. */
  prix7: number | null;
  prixAvant: number | null;
  meilleureOffre: number | null;
  offres: number;
  meilleureDemande: number | null;
  demandes: number;
  /** Exemplaires dans le clan, en inventaire ou en vente. */
  exemplaires: number;
  /** En rayon à la boutique cette semaine ; sinon, l'heure où il y revient. */
  enRayon: boolean;
  revientLe: string | null;
}

/** Une ligne du carnet d'un objet : un prix, et combien d'offres ou de demandes l'attendent. */
export interface LigneDuCarnet {
  prix: number;
  nombre: number;
}

/** Un ordre d'un autre membre qu'on peut prendre tout de suite : son numéro et son prix. */
export interface OrdreAPrendre {
  id: number;
  prix: number;
}

/** La fiche d'un objet : ses jours en rayon (pour les bandes de sa courbe), son carnet, et ce que l'appelant en a. */
export interface FicheDuCours {
  objet: RefDuMarche;
  prixBoutique: number;
  /** Les jours des 30 derniers où l'objet était en rayon à la boutique (`AAAA-MM-JJ`). */
  joursEnRayon: string[];
  carnet: { offres: LigneDuCarnet[]; demandes: LigneDuCarnet[] };
  /** L'offre la moins chère et la demande la plus chère d'un autre membre. */
  offre: OrdreAPrendre | null;
  demande: OrdreAPrendre | null;
  /**
   * Ce que l'appelant en a, et combien peuvent partir au marché : pour un objet, ni le seul porté, ni un venu du marché ;
   * pour un cadre ou un effet, ses doubles, jamais l'exemplaire de sa collection.
   */
  possede: number;
  vendables: number;
}

/** La part payée d'une rareté, jour par jour : en centièmes du prix de la boutique. */
export interface PartDuJour {
  jour: string;
  part: number | null;
  ventes: number;
}

export interface CoursDuMarche {
  luLe: string;
  /** Le premier jour du cours (la première vente gardée, au plus 29 jours avant), et aujourd'hui, à Paris. */
  depuis: string;
  aujourdhui: string;
  semaine: { ventes: number; stateres: number; ventesAvant: number; stateresAvant: number };
  parRarete: { rarete: Rarete; jours: PartDuJour[]; part7: number | null; partAvant: number | null }[];
  parJour: { jour: string; ventes: number; stateres: number }[];
  objets: CoursDUnObjet[];
}

/** Un ordre ouvert de l'appelant : son numéro, l'objet, son prix, sa fin. */
export type MonOrdre = ChoseDuMarche & { id: number; prix: number; expireLe: string };

/**
 * Mes échanges, à son seul titulaire : son solde, ses ordres ouverts, ce qu'il a acheté ou vendu, et ses doubles de cadres et
 * d'effets, qui peuvent partir au marché (aucun pour un serveur d'avant la migration 20261130000200).
 */
export interface MesEchanges {
  solde: number;
  misDeCote: number;
  offres: MonOrdre[];
  demandes: MonOrdre[];
  historique: (ChoseDuMarche & VenteDuCours & { sens: "achat" | "vente" })[];
  doubles: DoubleLisible[];
}

/** Un ordre qui s'est croisé aussitôt (`demander_au_marche`, `vendre_au_marche`) : son sens et son prix. */
export interface Croisement {
  sens: "achat" | "vente";
  prix: number;
}

const estObjet = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const entier = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const estJour = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const estDate = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const estRarete = (v: unknown): v is Rarete => typeof v === "string" && (ORDRE_RARETES as readonly string[]).includes(v);
const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function lireVentes(v: unknown): VenteDuCours[] {
  return liste(v).flatMap((x) => (estObjet(x) && estJour(x["jour"]) && entier(x["prix"]) !== null ? [{ jour: x["jour"], prix: entier(x["prix"])! }] : []));
}

function lireCarnet(v: unknown): LigneDuCarnet[] {
  return liste(v).flatMap((x) => {
    const prix = estObjet(x) ? entier(x["prix"]) : null;
    const nombre = estObjet(x) ? entier(x["nombre"]) : null;
    return prix !== null && prix > 0 && nombre !== null && nombre > 0 ? [{ prix, nombre }] : [];
  });
}

function lireOrdreAPrendre(v: unknown): OrdreAPrendre | null {
  if (!estObjet(v)) return null;
  const id = entier(v["id"]);
  const prix = entier(v["prix"]);
  return id !== null && prix !== null && prix > 0 ? { id, prix } : null;
}

/** Ce qui est à la une, relu de `get_marche_a_la_une` : « emplacement/objet », le dernier mis en avant d'abord. Vide si la réponse est illisible. */
export function lireALaUne(reponse: unknown): string[] {
  if (!estObjet(reponse) || reponse["ok"] !== true) return [];
  return liste(reponse["objets"]).flatMap((x) => (estObjet(x) && choseDuMarche(x["emplacement"], x["objet"]) ? [`${String(x["emplacement"])}/${String(x["objet"])}`] : []));
}

/** Les objets à la une passent devant, dans leur ordre ; les autres gardent le leur. */
export function uneDAbord<T extends { emplacement: string; objet: string }>(objets: readonly T[], une: readonly string[]): T[] {
  const rang = (o: T) => {
    const i = une.indexOf(`${o.emplacement}/${o.objet}`);
    return i < 0 ? une.length : i;
  };
  return [...objets].sort((p, q) => rang(p) - rang(q));
}

/** La réponse de `get_cours_du_marche`, relue. `null` : illisible. Une chose hors du catalogue du marché (objet, cadre, effet) est sautée. */
export function lireCoursDuMarche(reponse: unknown): CoursDuMarche | null {
  if (!estObjet(reponse) || reponse["ok"] !== true) return null;
  const s = reponse["semaine"];
  if (!estDate(reponse["lu_le"]) || !estJour(reponse["depuis"]) || !estJour(reponse["aujourdhui"]) || !estObjet(s)) return null;
  const semaine = { ventes: entier(s["ventes"]), stateres: entier(s["stateres"]), ventesAvant: entier(s["ventes_avant"]), stateresAvant: entier(s["stateres_avant"]) };
  if (Object.values(semaine).some((n) => n === null)) return null;
  const parRarete = liste(reponse["par_rarete"]).flatMap((x) => {
    if (!estObjet(x) || !estRarete(x["rarete"])) return [];
    const jours = liste(x["jours"]).flatMap((j) => (estObjet(j) && estJour(j["jour"]) ? [{ jour: j["jour"], part: entier(j["part"]), ventes: entier(j["ventes"]) ?? 0 }] : []));
    return [{ rarete: x["rarete"], jours, part7: entier(x["part_7"]), partAvant: entier(x["part_avant"]) }];
  });
  const parJour = liste(reponse["par_jour"]).flatMap((x) => (estObjet(x) && estJour(x["jour"]) ? [{ jour: x["jour"], ventes: entier(x["ventes"]) ?? 0, stateres: entier(x["stateres"]) ?? 0 }] : []));
  const objets = liste(reponse["objets"]).flatMap((x): CoursDUnObjet[] => {
    if (!estObjet(x) || !choseDuMarche(x["emplacement"], x["objet"])) return [];
    return [
      {
        emplacement: x["emplacement"] as CoursDUnObjet["emplacement"],
        objet: x["objet"] as string,
        prixBoutique: entier(x["prix_boutique"]) || null,
        ventes: lireVentes(x["ventes"]),
        prix7: entier(x["prix_7"]),
        prixAvant: entier(x["prix_avant"]),
        meilleureOffre: entier(x["meilleure_offre"]),
        offres: entier(x["offres"]) ?? 0,
        meilleureDemande: entier(x["meilleure_demande"]),
        demandes: entier(x["demandes"]) ?? 0,
        exemplaires: entier(x["exemplaires"]) ?? 0,
        enRayon: x["en_rayon"] !== false,
        revientLe: estDate(x["revient_le"]) ? x["revient_le"] : null,
      },
    ];
  });
  return { luLe: reponse["lu_le"], depuis: reponse["depuis"], aujourdhui: reponse["aujourdhui"], semaine: semaine as CoursDuMarche["semaine"], parRarete, parJour, objets };
}

/** La réponse de `get_cours_d_un_objet`, relue. `null` : illisible. */
export function lireFicheDuCours(reponse: unknown): FicheDuCours | null {
  if (!estObjet(reponse) || reponse["ok"] !== true || !choseDuMarche(reponse["emplacement"], reponse["objet"])) return null;
  const prixBoutique = entier(reponse["prix_boutique"]);
  if (prixBoutique === null || prixBoutique < 1) return null;
  return {
    objet: { emplacement: reponse["emplacement"] as RefDuMarche["emplacement"], objet: reponse["objet"] as string },
    prixBoutique,
    joursEnRayon: liste(reponse["jours_en_rayon"]).filter(estJour),
    carnet: { offres: lireCarnet(reponse["offres"]), demandes: lireCarnet(reponse["demandes"]) },
    offre: lireOrdreAPrendre(reponse["offre"]),
    demande: lireOrdreAPrendre(reponse["demande"]),
    possede: entier(reponse["possede"]) ?? 0,
    vendables: entier(reponse["vendables"]) ?? 0,
  };
}

/** La réponse de `get_mes_echanges`, relue : chaque ligne prend le nom et la rareté de son objet au catalogue. */
export function lireMesEchanges(reponse: unknown): MesEchanges | null {
  if (!estObjet(reponse) || reponse["ok"] !== true) return null;
  const solde = entier(reponse["solde"]);
  const misDeCote = entier(reponse["mis_de_cote"]);
  if (solde === null || misDeCote === null) return null;
  const ordres = (v: unknown): MonOrdre[] =>
    liste(v).flatMap((x) => {
      if (!estObjet(x)) return [];
      const o = choseDuMarche(x["emplacement"], x["objet"]);
      const id = entier(x["id"]);
      const prix = entier(x["prix"]);
      return o && id !== null && prix !== null && estDate(x["expire_le"]) ? [{ ...o, id, prix, expireLe: x["expire_le"] }] : [];
    });
  const historique = liste(reponse["historique"]).flatMap((x) => {
    if (!estObjet(x) || !estJour(x["jour"]) || (x["sens"] !== "achat" && x["sens"] !== "vente")) return [];
    const o = choseDuMarche(x["emplacement"], x["objet"]);
    const prix = entier(x["prix"]);
    const sens: "achat" | "vente" = x["sens"] === "achat" ? "achat" : "vente";
    return o && prix !== null ? [{ ...o, jour: x["jour"], prix, sens }] : [];
  });
  return { solde, misDeCote, offres: ordres(reponse["offres"]), demandes: ordres(reponse["demandes"]), historique, doubles: lireDoubles(reponse["doubles"]) };
}

/**
 * Le vendeur qu'une carte montre (29 novembre 2026, demande du pilote : « un petit rectangle au-dessus de la carte avec le
 * petit personnage et le nom du vendeur avec les infos nécessaires ») : l'offre la moins chère de l'objet dans le marché
 * (`get_marche`, qui nomme déjà le vendeur de chaque offre, choix du pilote du 14 novembre 2026), à prix égal la plus
 * ancienne, et combien d'autres offres l'attendent. `null` : personne ne le vend.
 */
export function vendeurDeLObjet<O extends OffreDuMarche>(offres: readonly O[], ref: RefDuMarche): { offre: O; autres: number } | null {
  const siennes = offres.filter((o) => o.emplacement === ref.emplacement && o.objet === ref.objet);
  if (siennes.length === 0) return null;
  const offre = siennes.reduce((meilleure, o) => (o.prix < meilleure.prix || (o.prix === meilleure.prix && o.id < meilleure.id) ? o : meilleure));
  return { offre, autres: siennes.length - 1 };
}

/** Les jours qui restent à un ordre, en mots courts : « 9 jours », « Dernier jour ». */
export function finDeLOrdre(expireLe: string, maintenant: number): string {
  const jours = Math.ceil((Date.parse(expireLe) - maintenant) / 86_400_000);
  return jours > 1 ? `${jours} jours` : "Dernier jour";
}

/** Le croisement qu'une réponse de `demander_au_marche` ou `vendre_au_marche` annonce ; `null` : l'ordre a été posé. */
export function lireCroisement(reponse: unknown): Croisement | null {
  if (!estObjet(reponse) || !estObjet(reponse["croise"])) return null;
  const c = reponse["croise"];
  const prix = entier(c["prix"]);
  return (c["sens"] === "achat" || c["sens"] === "vente") && prix !== null ? { sens: c["sens"], prix } : null;
}

/** Les jours en rayon, rangés en bandes de jours qui se suivent : `{ de, a }`, du premier au dernier jour compris. */
export function bandesDeJours(jours: readonly string[]): { de: string; a: string }[] {
  const tri = [...new Set(jours)].sort();
  const bandes: { de: string; a: string }[] = [];
  for (const jour of tri) {
    const derniere = bandes[bandes.length - 1];
    if (derniere && joursEntre(derniere.a, jour) === 1) derniere.a = jour;
    else bandes.push({ de: jour, a: jour });
  }
  return bandes;
}

/** La médiane d'une liste de nombres ; `null` pour une liste vide. Arrondie à l'entier. */
export function mediane(valeurs: readonly number[]): number | null {
  if (valeurs.length === 0) return null;
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return Math.round(tri.length % 2 ? tri[milieu]! : (tri[milieu - 1]! + tri[milieu]!) / 2);
}

export type Sens = "hausse" | "baisse" | "stable";

/**
 * La variation entre deux prix, en mots : « 12 % plus cher », « 8 % moins cher », « Sans changement ». `null` : un des deux
 * manque, et rien ne se compare (l'écran dit alors pourquoi, jamais « 0 % »).
 */
export function variation(avant: number | null, apres: number | null): { sens: Sens; mots: string; ecart: number } | null {
  if (avant === null || apres === null || avant <= 0) return null;
  const ecart = Math.round(((apres - avant) / avant) * 100);
  if (ecart === 0) return { sens: "stable", mots: "Sans changement", ecart };
  return ecart > 0 ? { sens: "hausse", mots: `${ecart} % plus cher`, ecart } : { sens: "baisse", mots: `${-ecart} % moins cher`, ecart };
}

/** La variation d'une part du prix de la boutique, en points : « 4 points de plus ». */
export function variationEnPoints(avant: number | null, apres: number | null): { sens: Sens; mots: string } | null {
  if (avant === null || apres === null) return null;
  const ecart = apres - avant;
  if (ecart === 0) return { sens: "stable", mots: "Sans changement" };
  const n = Math.abs(ecart);
  return { sens: ecart > 0 ? "hausse" : "baisse", mots: `${n} ${n > 1 ? "points" : "point"} de ${ecart > 0 ? "plus" : "moins"}` };
}

/**
 * Un prix en part du prix de la boutique, en pour cent arrondi vers le bas : 75 pour 150 statères d'un objet vendu 200 à la
 * boutique, 99 pour 199 (jamais « 100 % » pour un prix moins cher). `null` quand l'un des deux manque : pas de pourcentage
 * inventé.
 */
export function partDuPrixBoutique(prix: number | null, prixBoutique: number | null): number | null {
  if (prix === null || prixBoutique === null || prix < 0 || prixBoutique <= 0) return null;
  return Math.floor((prix * 100) / prixBoutique);
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Un jour en mots courts : « aujourd'hui », « hier », « le 24 nov. ». `aujourdHui` : `AAAA-MM-JJ`. */
export function jourEnMots(jour: string, aujourdHui: string): string {
  if (jour === aujourdHui) return "aujourd'hui";
  const veille = new Date(`${aujourdHui}T12:00:00Z`);
  veille.setUTCDate(veille.getUTCDate() - 1);
  if (jour === veille.toISOString().slice(0, 10)) return "hier";
  const [, m, j] = jour.split("-").map(Number);
  return `le ${j} ${MOIS[(m ?? 1) - 1]}`;
}

/** Le nombre de jours entre deux jours `AAAA-MM-JJ` (positif si `b` est après `a`). */
export function joursEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/**
 * La hauteur d'une valeur dans une courbe de `hauteur` cases, de 0 (en bas) à `max` (en haut), avec `marge` cases libres en
 * haut et en bas. Une valeur hors de l'échelle reste au bord. Sans arrondi : les courbes du marché sont lisses depuis le 29
 * novembre 2026 au soir (demande du pilote : « mieux courbé, comme un joli graphique trading », « moins pixélisé »).
 */
export function hauteurDuPrix(valeur: number, max: number, hauteur: number, marge = 2): number {
  const utile = hauteur - 1 - 2 * marge;
  const part = max > 0 ? Math.min(1, Math.max(0, valeur / max)) : 0;
  return marge + utile * (1 - part);
}

/** La place d'un jour dans une courbe de `largeur` cases qui va de `de` à `a`, avec `marge` cases libres de chaque côté. */
export function placeDuJour(jour: string, de: string, a: string, largeur: number, marge = 2): number {
  const total = Math.max(1, joursEntre(de, a));
  return marge + ((largeur - 1 - 2 * marge) * joursEntre(de, jour)) / total;
}

/** `hauteurDuPrix` à la case près : pour poser un mot ou une barre. */
export const rangee = (valeur: number, max: number, hauteur: number, marge = 2): number => Math.round(hauteurDuPrix(valeur, max, hauteur, marge));

/** `placeDuJour` à la case près : pour les bandes des jours en rayon. */
export const colonne = (jour: string, de: string, a: string, largeur: number, marge = 2): number => Math.round(placeDuJour(jour, de, a, largeur, marge));

/** Un point d'une courbe lisse : son jour, son prix, sa place. */
export interface PointDuCours {
  jour: string;
  prix: number;
  x: number;
  y: number;
}

/**
 * Les points d'une courbe lisse : un par jour de vente, au prix médian du jour (comme au serveur), du plus ancien au plus
 * récent. Rien entre deux ventes ni après la dernière n'est inventé : la courbe passe par ces points-là seulement.
 */
export function pointsDuCours(ventes: readonly VenteDuCours[], de: string, a: string, largeur: number, hauteur: number, max: number, marge = 2): PointDuCours[] {
  const parJour = new Map<string, number[]>();
  for (const v of ventes) if (v.jour >= de && v.jour <= a) parJour.set(v.jour, [...(parJour.get(v.jour) ?? []), v.prix]);
  return [...parJour.keys()].sort().map((jour) => {
    const prix = mediane(parJour.get(jour)!)!;
    return { jour, prix, x: placeDuJour(jour, de, a, largeur, marge), y: hauteurDuPrix(prix, max, hauteur, marge) };
  });
}
