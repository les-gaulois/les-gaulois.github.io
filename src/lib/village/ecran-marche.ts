/**
 * L'écran du marché du village (dans l'onglet « La boutique » de « Mon Gaulois », depuis le 15 novembre 2026) : ce que la page calcule à partir des réponses du
 * serveur (`get_marche`, `get_ma_boutique`, contrat dans `contrat.ts`). Le serveur décide de tout, achat, vente et prix ;
 * ici, seulement la lecture des réponses, les filtres, ce qui s'annonce avant de confirmer, et les mots des refus.
 */
import { EMPLACEMENTS_OBJETS, OBJETS, ORDRE_RARETES, RARETES, aUnPrix, type Emplacement, type Rarete } from "../gaulois";
import { ERROR_MESSAGES } from "../compte/errors";
import { banniereDuBoosterParId } from "./bannieres-du-booster";
import { cadreParId } from "./cadres";
import { finitionParId } from "./cartes";
import { stateres } from "./ecran-boutique";
import { GENRES_DU_MARCHE, type DemandeDuMarche, type GenreDuMarche, type MaBoutique, type Marche, type ObjetPossede, type OffreDuMarche, type RefDuMarche, type RefObjet, type RefusMarche } from "./contrat";

/** Un objet payant du catalogue, avec ce qu'il faut pour dessiner sa case. */
export interface ObjetDuMarche {
  emplacement: Emplacement;
  objet: string;
  nom: string;
  rarete: Rarete;
}

/**
 * Un cadre (`cadre`) ou un effet, une finition de la carte (`carte`), au marché depuis le 29 novembre 2026 (migration
 * 20261130000200) : seuls ses doubles se vendent.
 */
export interface CosmetiqueDuMarche {
  emplacement: GenreDuMarche;
  objet: string;
  nom: string;
  rarete: Rarete;
}

/** Une chose du marché : un objet de la garde-robe, un cadre ou un effet. */
export type ChoseDuMarche = ObjetDuMarche | CosmetiqueDuMarche;

/** Un cadre ou un effet ? Les deux genres du marché qui ne sont pas des objets de la garde-robe. */
export const estCosmetique = <T extends Pick<RefDuMarche, "emplacement">>(chose: T): chose is T & { emplacement: GenreDuMarche } => (GENRES_DU_MARCHE as readonly string[]).includes(chose.emplacement);

/** Un cadre de la carte (et non un effet) ? */
export const estUnCadre = (chose: Pick<RefDuMarche, "emplacement">): boolean => chose.emplacement === "cadre";

/** La clé de la scène d'un cadre ou d'un effet sur la carte des cosmétiques : celle de son rayon (`cadre/…`, `finition/…`). */
export const cleDuCosmetique = (chose: Pick<RefDuMarche, "emplacement" | "objet">): string => `${estUnCadre(chose) ? "cadre" : chose.emplacement === "banniere" ? "banniere" : "finition"}/${chose.objet}`;

/** Les mots de l'écran : « cadre », « effet » (jamais « finition » ni « carte » au marché) et « bannière ». */
export const NOMS_DES_GENRES: Readonly<Record<GenreDuMarche, { un: string; des: string }>> = { cadre: { un: "Cadre", des: "Cadres" }, carte: { un: "Effet", des: "Effets" }, banniere: { un: "Bannière", des: "Bannières" } };

/** Le cadre ou l'effet que désignent un genre et un identifiant ; `null` s'il n'est pas au catalogue. */
export function cosmetiqueDuMarche(emplacement: unknown, objet: unknown): CosmetiqueDuMarche | null {
  if (typeof objet !== "string") return null;
  // Une bannière : seulement une des 40 de la boutique (`bannieres-du-booster.ts`), jamais un trésor.
  const fiche = emplacement === "cadre" ? cadreParId(objet) : emplacement === "carte" ? finitionParId(objet) : emplacement === "banniere" ? banniereDuBoosterParId(objet) : null;
  if (!fiche || !(ORDRE_RARETES as readonly string[]).includes(fiche.rarete)) return null;
  return { emplacement: emplacement as GenreDuMarche, objet: fiche.id, nom: fiche.nom, rarete: fiche.rarete as Rarete };
}

/** La chose du marché que désignent un emplacement et un identifiant : un objet payant, un cadre ou un effet ; sinon `null`. */
export const choseDuMarche = (emplacement: unknown, objet: unknown): ChoseDuMarche | null => objetDuMarche(emplacement, objet) ?? cosmetiqueDuMarche(emplacement, objet);

/** Un double d'un cadre ou d'un effet de l'appelant, lisible : combien, et le prix de référence de sa rareté (`prix_max` du serveur, un repère depuis le 27 décembre 2026). */
export type DoubleLisible = CosmetiqueDuMarche & { quantite: number; prixReference: number };

/** Les doubles d'une réponse du serveur (`doubles` de `get_marche` ou `get_mes_echanges`) ; un serveur d'avant : aucun. */
export function lireDoubles(brut: unknown): DoubleLisible[] {
  if (!Array.isArray(brut)) return [];
  return brut.flatMap((ligne): DoubleLisible[] => {
    if (ligne === null || typeof ligne !== "object") return [];
    const d = ligne as Record<string, unknown>;
    const chose = cosmetiqueDuMarche(d["emplacement"], d["objet"]);
    return chose && entier(d["nombre"]) && d["nombre"] >= 1 && entier(d["prix_max"]) && d["prix_max"] >= 1 ? [{ ...chose, quantite: d["nombre"], prixReference: d["prix_max"] }] : [];
  });
}

/** Une offre dont l'objet est au catalogue. */
export type OffreLisible = OffreDuMarche & ObjetDuMarche;
/** Une offre dont le cadre ou l'effet est au catalogue. */
export type OffreDeCosmetique = OffreDuMarche & CosmetiqueDuMarche;
/** Une demande dont l'objet est au catalogue. */
export type DemandeLisible = DemandeDuMarche & ObjetDuMarche;
/** Une ligne de l'inventaire dont l'objet est au catalogue. */
export type PossedeLisible = ObjetPossede & ObjetDuMarche;

const estEmplacement = (valeur: unknown): valeur is Emplacement => typeof valeur === "string" && (EMPLACEMENTS_OBJETS as readonly string[]).includes(valeur);
const entier = (valeur: unknown): valeur is number => typeof valeur === "number" && Number.isInteger(valeur);

/**
 * L'objet payant que désignent un emplacement et un identifiant ; `null` s'il n'est pas au catalogue, s'il est gratuit, ou
 * s'il est divin : un objet divin ne se vend pas au marché.
 */
export function objetDuMarche(emplacement: unknown, objet: unknown): ObjetDuMarche | null {
  if (!estEmplacement(emplacement) || typeof objet !== "string") return null;
  const fiche = OBJETS[emplacement][objet];
  if (!fiche || fiche.gratuit || !fiche.rarete || !aUnPrix(fiche.rarete)) return null;
  return { emplacement, objet, nom: fiche.nom, rarete: fiche.rarete };
}

/**
 * Le marché relu : son solde, ses offres lisibles, dans l'ordre du serveur. `null` : la réponse n'a pas la forme du contrat.
 * `demandes` : les demandes d'achat lisibles, la plus chère d'abord ; `null` pour un serveur d'avant la migration
 * 20261119000100, qui n'en connaît pas : l'écran ne les montre pas. `misDeCote` : les statères de ses demandes ouvertes.
 * `offres` et `demandes` : les objets de la garde-robe seulement, ceux que la boutique sait dessiner et essayer ; les cadres
 * et les effets ont leur écran, « Le marché » (`cours-du-marche.ts`). `mesOffresOuvertes` : toutes ses offres ouvertes,
 * cadres et effets compris, celles que compte la limite des offres. `doubles` : ses doubles de cadres et d'effets, qui
 * peuvent partir au marché (aucun pour un serveur d'avant la migration 20261130000200). `offresDeCosmetiques` : les offres
 * lisibles de cadres et d'effets, pour le bandeau du vendeur de l'écran « Le marché ».
 */
export interface MarcheLu {
  solde: number;
  offres: OffreLisible[];
  offresDeCosmetiques: OffreDeCosmetique[];
  offresMax: number;
  mesOffresOuvertes: number;
  demandes: DemandeLisible[] | null;
  demandesMax: number;
  misDeCote: number;
  doubles: DoubleLisible[];
}

export function lireMarche(reponse: unknown): MarcheLu | null {
  if (reponse === null || typeof reponse !== "object") return null;
  const brut = reponse as Partial<Marche> & Record<string, unknown>;
  if (!entier(brut.solde) || brut.solde < 0 || !Array.isArray(brut.offres) || !entier(brut.offres_max)) return null;
  const offres: OffreLisible[] = [];
  const offresDeCosmetiques: OffreDeCosmetique[] = [];
  let mesOffresOuvertes = 0;
  for (const ligne of brut.offres as unknown[]) {
    if (ligne === null || typeof ligne !== "object") continue;
    const o = ligne as Record<string, unknown>;
    if (!entier(o["id"]) || !entier(o["prix"]) || o["prix"] < 1 || typeof o["vendeur"] !== "string" || typeof o["expire_le"] !== "string") continue;
    const offre = { id: o["id"], prix: o["prix"], vendeur: o["vendeur"], a_moi: o["a_moi"] === true, expire_le: o["expire_le"] };
    const objet = objetDuMarche(o["emplacement"], o["objet"]);
    const cosmetique = objet ? null : cosmetiqueDuMarche(o["emplacement"], o["objet"]);
    if (objet) offres.push({ ...objet, ...offre });
    else if (cosmetique) offresDeCosmetiques.push({ ...cosmetique, ...offre });
    else continue;
    if (offre.a_moi) mesOffresOuvertes++;
  }
  return { solde: brut.solde, offres, offresDeCosmetiques, offresMax: brut.offres_max, mesOffresOuvertes, ...lireDemandes(brut), doubles: lireDoubles(brut["doubles"]) };
}

/** Les demandes d'une réponse du marché ; un serveur qui n'en dit rien : `demandes` à `null`. */
function lireDemandes(brut: Record<string, unknown>): Pick<MarcheLu, "demandes" | "demandesMax" | "misDeCote"> {
  if (!Array.isArray(brut["demandes"]) || !entier(brut["demandes_max"])) return { demandes: null, demandesMax: 0, misDeCote: 0 };
  const demandes: DemandeLisible[] = [];
  for (const ligne of brut["demandes"] as unknown[]) {
    if (ligne === null || typeof ligne !== "object") continue;
    const d = ligne as Record<string, unknown>;
    const objet = objetDuMarche(d["emplacement"], d["objet"]);
    if (!objet || !entier(d["id"]) || !entier(d["prix"]) || d["prix"] < 1 || typeof d["acheteur"] !== "string" || typeof d["expire_le"] !== "string") continue;
    demandes.push({ ...objet, id: d["id"], prix: d["prix"], acheteur: d["acheteur"], a_moi: d["a_moi"] === true, expire_le: d["expire_le"] });
  }
  const misDeCote = entier(brut["mis_de_cote"]) && brut["mis_de_cote"] >= 0 ? brut["mis_de_cote"] : 0;
  return { demandes, demandesMax: brut["demandes_max"], misDeCote };
}

/** Ce que le marché lit de `get_ma_boutique` : les prix de la boutique par rareté et l'inventaire lisible. */
export interface BoutiqueLue {
  prix: Record<Rarete, number>;
  inventaire: PossedeLisible[];
}

export function lireBoutique(reponse: unknown): BoutiqueLue | null {
  if (reponse === null || typeof reponse !== "object") return null;
  const brut = reponse as Partial<MaBoutique> & Record<string, unknown>;
  if (brut.prix === null || typeof brut.prix !== "object" || !Array.isArray(brut.inventaire)) return null;
  const prix = {} as Record<Rarete, number>;
  for (const rarete of ORDRE_RARETES) {
    const valeur = (brut.prix as Record<string, unknown>)[rarete];
    if (!entier(valeur) || valeur < 1) return null;
    prix[rarete] = valeur;
  }
  const inventaire: PossedeLisible[] = [];
  for (const ligne of brut.inventaire as unknown[]) {
    if (ligne === null || typeof ligne !== "object") continue;
    const o = ligne as Record<string, unknown>;
    const objet = objetDuMarche(o["emplacement"], o["objet"]);
    if (!objet || !entier(o["quantite"]) || o["quantite"] < 1) continue;
    const origine = o["origine"] === "pochette" || o["origine"] === "marche" ? o["origine"] : "achat";
    inventaire.push({ ...objet, quantite: o["quantite"], origine, acquis_le: typeof o["acquis_le"] === "string" ? o["acquis_le"] : "" });
  }
  // Du plus rare au plus courant, puis par nom : ce qui se vend le plus cher d'abord.
  inventaire.sort((a, b) => RARETES[b.rarete].rang - RARETES[a.rarete].rang || a.nom.localeCompare(b.nom, "fr"));
  return { prix, inventaire };
}

/** Le filtre du marché : tout, ou un seul emplacement. */
export type FiltreDuMarche = "tout" | Emplacement;

/** Les offres des autres membres, pour le filtre choisi. Les siennes sont à part (`mesOffres`). */
export function offresAAcheter(offres: readonly OffreLisible[], filtre: FiltreDuMarche): OffreLisible[] {
  return offres.filter((o) => !o.a_moi && (filtre === "tout" || o.emplacement === filtre));
}

export const mesOffres = (offres: readonly OffreLisible[]): OffreLisible[] => offres.filter((o) => o.a_moi);

/** Ses propres demandes ouvertes. */
export const mesDemandes = (demandes: readonly DemandeLisible[] | null): DemandeLisible[] => (demandes ?? []).filter((d) => d.a_moi);

/** Les demandes des autres membres pour un emplacement (`tout` : toutes), la plus chère d'abord, comme le serveur les range. */
export function demandesDesAutres(demandes: readonly DemandeLisible[] | null, filtre: FiltreDuMarche): DemandeLisible[] {
  return (demandes ?? []).filter((d) => !d.a_moi && (filtre === "tout" || d.emplacement === filtre));
}

/**
 * Un exemplaire de l'inventaire peut-il servir une demande ? Il faut l'objet, et un exemplaire qui ne vient pas du marché :
 * la même règle que `seVend`. Le serveur revérifie tout (objet porté, plaque de la forge).
 */
export function peutServir(demande: RefObjet, inventaire: readonly PossedeLisible[] | null): boolean {
  const ligne = inventaire?.find((o) => o.emplacement === demande.emplacement && o.objet === demande.objet);
  return ligne !== undefined && seVend(ligne);
}

/** Les demandes des autres membres que l'inventaire peut servir : ce que le membre peut vendre tout de suite. */
export function demandesAServir(demandes: readonly DemandeLisible[] | null, inventaire: readonly PossedeLisible[] | null): DemandeLisible[] {
  return demandesDesAutres(demandes, "tout").filter((d) => peutServir(d, inventaire));
}

/** La meilleure demande d'un autre membre pour un objet : la plus chère. `null` : personne ne le demande. */
export function meilleureDemande(demandes: readonly DemandeLisible[] | null, objet: RefObjet): DemandeLisible | null {
  return demandesDesAutres(demandes, objet.emplacement).filter((d) => d.objet === objet.objet).sort((a, b) => b.prix - a.prix)[0] ?? null;
}

/**
 * Ce qui empêche de demander un objet, en mots ; `null` : rien. L'objet possédé ou mis en vente par soi, déjà demandé, ou
 * toutes ses demandes ouvertes. Le serveur revérifie tout, solde compris.
 */
export function raisonDeNePasDemander(objet: RefObjet, inventaire: readonly RefObjet[] | null, miennes: readonly RefObjet[], mesDemandesOuvertes: readonly RefObjet[], demandesMax: number): string | null {
  const meme = (p: RefObjet) => p.emplacement === objet.emplacement && p.objet === objet.objet;
  if (miennes.some(meme)) return "Vous avez cet objet en vente.";
  if (inventaire?.some(meme)) return MESSAGES_DU_MARCHE.deja_possede;
  if (mesDemandesOuvertes.some(meme)) return MESSAGES_DU_MARCHE.deja_demande;
  if (mesDemandesOuvertes.length >= demandesMax) return MESSAGES_DU_MARCHE.trop_de_demandes;
  return null;
}

/**
 * Ce que l'écran annonce avant de confirmer un achat : le solde après, ou ce qui l'empêche. Le serveur revérifie tout :
 * ce calcul évite seulement un clic voué au refus. `inventaire` à `null` : pas lu, l'écran ne sait pas si l'objet est déjà
 * possédé. `miennes` : ses propres offres ouvertes ; un objet qu'on a en vente compte comme possédé (le serveur répond
 * alors `deja_possede`), et l'écran le dit à part : `deja_en_vente`.
 */
export interface ExamenAchat {
  soldeApres: number;
  refus: "solde_insuffisant" | "deja_possede" | "deja_en_vente" | null;
  /** Les statères qui manquent, quand le solde ne suffit pas. */
  manque: number;
}

export function examinerAchat(
  offre: Pick<OffreLisible, "prix" | "emplacement" | "objet">,
  solde: number,
  inventaire: readonly Pick<ObjetPossede, "emplacement" | "objet">[] | null,
  miennes: readonly Pick<OffreDuMarche, "emplacement" | "objet">[] = [],
): ExamenAchat {
  const soldeApres = solde - offre.prix;
  const meme = (p: RefDuMarche) => p.emplacement === offre.emplacement && p.objet === offre.objet;
  if (miennes.some(meme)) return { soldeApres, refus: "deja_en_vente", manque: 0 };
  if (inventaire?.some(meme)) return { soldeApres, refus: "deja_possede", manque: 0 };
  if (soldeApres < 0) return { soldeApres, refus: "solde_insuffisant", manque: -soldeApres };
  return { soldeApres, refus: null, manque: 0 };
}

/**
 * Un objet de l'inventaire peut-il se mettre en vente ? Pas son seul exemplaire s'il vient du marché : un objet acheté au
 * marché ne se remet pas en vente (contrat). Avec plusieurs exemplaires, l'écran ne sait pas d'où vient chacun : il laisse
 * choisir, et le serveur décide (`achete_au_marche`).
 */
export const seVend = (objet: Pick<ObjetPossede, "quantite" | "origine">): boolean => !(objet.quantite === 1 && objet.origine === "marche");

/**
 * Le plus grand nombre qu'un prix du marché peut porter : la borne des tables du serveur (`internal.marche_prix_max`). Ce n'est
 * pas un plafond du jeu : depuis le 27 décembre 2026 (demande du pilote), le vendeur et l'acheteur fixent leur prix.
 */
export const PRIX_MAX_DU_MARCHE = 1_000_000;

/** Le prix tapé par le vendeur ou l'acheteur : un nombre entier, d'au moins 1 statère. `null` : pas un prix accepté. */
export function lirePrix(texte: string): number | null {
  const net = texte.trim();
  if (!/^\d{1,7}$/.test(net)) return null;
  const prix = Number(net);
  return prix >= 1 && prix <= PRIX_MAX_DU_MARCHE ? prix : null;
}

const JOUR = 86_400_000;

/** La fin d'une offre, en mots : « Fin dans 3 jours ». `finie` : ce qui se dit quand elle est passée (une demande : « Demande finie »). */
export function finDeLOffre(expireLe: string, maintenant: Date, finie = "Offre finie"): string {
  const reste = new Date(expireLe).getTime() - maintenant.getTime();
  if (Number.isNaN(reste)) return "";
  if (reste <= 0) return finie;
  const jours = Math.floor(reste / JOUR);
  if (jours < 1) return "Fin dans moins d'un jour";
  return jours === 1 ? "Fin dans 1 jour" : `Fin dans ${jours} jours`;
}

/**
 * Ce qui empêche d'acheter l'offre d'un membre, en mots ; `null` : rien. L'examen de `examinerAchat`, écrit une fois pour
 * la fenêtre d'achat et pour l'essayage de la page « La boutique » : objet déjà en vente par soi, déjà possédé, solde
 * trop court. Le serveur revérifie tout.
 */
export function raisonDeLOffre(offre: Pick<OffreLisible, "prix" | "emplacement" | "objet">, solde: number, inventaire: readonly RefObjet[] | null, miennes: readonly RefObjet[] = []): string | null {
  const examen = examinerAchat(offre, solde, inventaire, miennes);
  if (examen.refus === "deja_en_vente") return "Vous avez déjà cet objet en vente.";
  if (examen.refus === "deja_possede") return MESSAGES_DU_MARCHE.deja_possede;
  return examen.refus === "solde_insuffisant" ? `Il vous manque ${stateres(examen.manque)}.` : null;
}

/**
 * Les mots du marché pour chaque refus du contrat (`RefusMarche`). Ceux qui n'existent qu'au marché sont dans
 * `errors.ts` ; ceux que le marché partage avec le reste du site sont redits ici pour le marché.
 */
export const MESSAGES_DU_MARCHE: Readonly<Record<RefusMarche, string>> = {
  not_validated: "Le marché s'ouvre une fois votre compte validé.",
  pas_possede: ERROR_MESSAGES["pas_possede"]!,
  objet_porte: ERROR_MESSAGES["objet_porte"]!,
  achete_au_marche: ERROR_MESSAGES["achete_au_marche"]!,
  objet_grave: ERROR_MESSAGES["objet_grave"]!,
  prix_invalide: ERROR_MESSAGES["prix_invalide"]!,
  trop_d_offres: ERROR_MESSAGES["trop_d_offres"]!,
  offre_fermee: ERROR_MESSAGES["offre_fermee"]!,
  offre_a_soi: ERROR_MESSAGES["offre_a_soi"]!,
  deja_possede: "Vous avez déjà cet objet.",
  solde_insuffisant: "Vous n'avez pas assez de statères pour cela.",
  unknown_objet: "Cet objet ne passe pas au marché.",
  deja_demande: ERROR_MESSAGES["deja_demande"]!,
  trop_de_demandes: ERROR_MESSAGES["trop_de_demandes"]!,
  demandes_du_jour: ERROR_MESSAGES["demandes_du_jour"]!,
  demande_fermee: ERROR_MESSAGES["demande_fermee"]!,
  demande_a_soi: ERROR_MESSAGES["demande_a_soi"]!,
  mode_god: ERROR_MESSAGES["mode_god"]!,
  pas_de_double: "Seul un double part au marché : le premier exemplaire reste dans votre collection.",
};

/** Les mots du marché pour un refus ; `null` : ce n'est pas un refus du marché, le message courant du refus convient. */
export function messageDuMarche(code: string): string | null {
  return code in MESSAGES_DU_MARCHE ? MESSAGES_DU_MARCHE[code as RefusMarche] : null;
}
