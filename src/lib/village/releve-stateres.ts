/**
 * « Mes statères » (idée n° 9 du conseil, 1er décembre 2026 : « faire un historique personnel des dépenses en statères ») :
 * le relevé de sa bourse, lu au serveur (`get_releve_stateres`), à son seul titulaire. Le serveur rend ses mouvements par jour
 * (heure de Paris) et par sorte ; ce fichier ne fait que les nommer et les ranger par famille. Aucun chiffre n'est calculé de
 * neuf hors de ces sommes, et une sorte que ce site ne connaît pas encore reste comptée, sous « Autre ».
 */

export type Famille = "victoires" | "boosters" | "casino" | "marche" | "duel" | "loterie" | "forge" | "cadeaux" | "autre";

/** Les mots de chaque famille, dans l'ordre où elles se montrent. */
export const FAMILLES: Readonly<Record<Famille, string>> = {
  victoires: "Victoires",
  boosters: "Boosters",
  casino: "Casino",
  marche: "Marché",
  duel: "Duel",
  loterie: "Loterie",
  forge: "Forge",
  cadeaux: "Cadeaux et rendus",
  autre: "Autre",
};

/** Chaque sorte de mouvement du journal (`internal.stateres_mouvements.nature`) : sa famille et sa ligne au relevé. */
export const NATURES: Readonly<Record<string, readonly [Famille, string]>> = {
  victoire: ["victoires", "Points rapportés au clan"],
  points_doubles: ["victoires", "Novembre doublé"],
  main_jeton: ["duel", "Jetons de la main de Gaulois"],
  duel_mise: ["duel", "Mises en salle"],
  duel_gain: ["duel", "Salles gagnées"],
  duel_rendu: ["duel", "Mises rendues"],
  duel_saison: ["duel", "Cagnotte de saison"],
  pochette: ["boosters", "Boosters ouverts"],
  pochette_stateres: ["boosters", "Boosters de statères"],
  pochette_stateres_gain: ["boosters", "Lots des boosters de statères"],
  loterie_pochette: ["loterie", "Booster offert par la loterie"],
  loterie_lot: ["loterie", "Lot de la loterie"],
  loterie_billet: ["loterie", "Billets de loterie"],
  casino_mise: ["casino", "Mises au casino"],
  casino_gain: ["casino", "Gains au casino"],
  grande_table_cave: ["casino", "Cave de la grande table"],
  grande_table_cave_rendue: ["casino", "Cave rendue"],
  grande_table_rendu: ["casino", "Jetons de la grande table"],
  marche_achat: ["marche", "Achats au marché"],
  marche_vente: ["marche", "Ventes au marché"],
  marche_demande: ["marche", "Demandes d'achat posées"],
  marche_demande_rendue: ["marche", "Demandes rendues"],
  marche_une: ["marche", "Mises à la une"],
  marche_une_rendue: ["marche", "Mises à la une rendues"],
  achat: ["boosters", "Achats à la boutique"],
  revente: ["forge", "Reventes au jeu"],
  gravure: ["forge", "Gravures à la forge"],
  parrain_mise: ["cadeaux", "Parrain : statères mis de côté"],
  parrain_rendu: ["cadeaux", "Parrain : statères rendus"],
  parrain_gain: ["cadeaux", "Parrain : nouveau accueilli"],
  don: ["cadeaux", "Don de l'équipe gauloise"],
  prix_baisse_rendu: ["cadeaux", "Trop-payé rendu"],
  pronostic_mise: ["autre", "Mises du pari"],
  pronostic_gain: ["autre", "Gains du pari"],
  pronostic_rendu: ["autre", "Mises du pari rendues"],
  // Le coffre du druide, arrêté le 21 novembre 2026 : ses lignes restent dans le relevé d'un an.
  coffre_mise: ["autre", "Coffre du druide : essais"],
  coffre_indice: ["autre", "Coffre du druide : indices"],
  coffre_gain: ["autre", "Coffre du druide : gains"],
  coffre_part: ["autre", "Coffre du druide : parts"],
  coffre_prime: ["autre", "Coffre du druide : primes"],
  coffre_rendu: ["autre", "Coffre du druide : rendus"],
};

export interface LigneDuReleve {
  nature: string;
  famille: Famille;
  mot: string;
  /** Combien de mouvements ce jour-là. */
  n: number;
  /** Leur somme, positive pour un gain, négative pour une dépense. */
  montant: number;
}

export interface JourDuReleve {
  /** AAAA-MM-JJ, heure de Paris. */
  jour: string;
  lignes: LigneDuReleve[];
}

export interface Releve {
  joursLus: number;
  solde: number;
  gagne: number;
  depense: number;
  jours: JourDuReleve[];
}

export function ligneDuReleve(nature: string, n: number, montant: number): LigneDuReleve {
  const connue = NATURES[nature];
  return { nature, famille: connue?.[0] ?? "autre", mot: connue?.[1] ?? "Autre mouvement", n, montant };
}

const entier = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) ? v : null);

/** La réponse de `get_releve_stateres`, ou `null` si elle est illisible. Une ligne illisible est laissée de côté. */
export function lireReleve(reponse: unknown): Releve | null {
  if (reponse === null || typeof reponse !== "object") return null;
  const r = reponse as Record<string, unknown>;
  const solde = entier(r["solde"]);
  const gagne = entier(r["gagne"]);
  const depense = entier(r["depense"]);
  const joursLus = entier(r["jours_lus"]);
  if (solde === null || gagne === null || depense === null || joursLus === null || !Array.isArray(r["jours"])) return null;
  const jours: JourDuReleve[] = [];
  for (const j of r["jours"] as unknown[]) {
    if (j === null || typeof j !== "object") continue;
    const { jour, lignes } = j as Record<string, unknown>;
    if (typeof jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || !Array.isArray(lignes)) continue;
    const lues = lignes.flatMap((l: unknown) => {
      if (l === null || typeof l !== "object") return [];
      const { nature, n, montant } = l as Record<string, unknown>;
      const nn = entier(n);
      const mm = entier(montant);
      return typeof nature === "string" && nn !== null && nn > 0 && mm !== null && mm !== 0 ? [ligneDuReleve(nature, nn, mm)] : [];
    });
    if (lues.length > 0) jours.push({ jour, lignes: lues });
  }
  return { joursLus, solde, gagne, depense, jours };
}

export interface TotalDeFamille {
  famille: Famille;
  mot: string;
  gagne: number;
  depense: number;
}

/** Les familles du relevé, chacune avec ce qu'elle a fait gagner et dépenser, la plus grosse dépense d'abord. */
export function totauxParFamille(releve: Pick<Releve, "jours">): TotalDeFamille[] {
  const totaux = new Map<Famille, TotalDeFamille>();
  for (const j of releve.jours) {
    for (const l of j.lignes) {
      const t = totaux.get(l.famille) ?? { famille: l.famille, mot: FAMILLES[l.famille], gagne: 0, depense: 0 };
      if (l.montant > 0) t.gagne += l.montant;
      else t.depense -= l.montant;
      totaux.set(l.famille, t);
    }
  }
  return [...totaux.values()].sort((a, b) => b.depense - a.depense || b.gagne - a.gagne);
}

export type FiltreDuReleve = "tout" | "depenses" | "gains";

/** Les jours du relevé sous un filtre : seules les dépenses, seuls les gains, ou tout. Un jour sans ligne retenue part. */
export function filtrerLeReleve(jours: readonly JourDuReleve[], filtre: FiltreDuReleve): JourDuReleve[] {
  if (filtre === "tout") return [...jours];
  return jours.map((j) => ({ ...j, lignes: j.lignes.filter((l) => (filtre === "gains" ? l.montant > 0 : l.montant < 0)) })).filter((j) => j.lignes.length > 0);
}
