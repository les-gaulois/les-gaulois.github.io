/**
 * Regarder un match en direct de « La main de Gaulois » (aperçu du 28 novembre 2026, choisi par le pilote : « Tout, direct
 * compris », puis « Oui, construis-le » sur la maquette) : la liste des matchs en cours dans les salles, et un match vu de
 * côté (migration 20261129004000_main_de_gaulois_direct : `get_matchs_en_direct_main_gaulois`,
 * `regarder_match_main_gaulois`). C'est le temps réel des salles : l'écran relit le serveur chaque seconde, sans abonnement.
 *
 * Celui qui regarde ne voit jamais les mains, ni une carte posée avant la révélation : pour chaque camp, seulement combien
 * de cartes sont posées ou jetées, comme l'adversaire ; puis, une fois la manche jouée, les cartes révélées et les scores.
 */
import type { Tenue } from "../gaulois";

/** Un joueur d'un match en cours, comme la liste le montre. */
export interface JoueurEnDirect {
  /** null : la machine d'un essai, ou un compte effacé (l'écran la nomme et la dessine). */
  nom: string | null;
  tenue: Tenue | null;
  /** L'image de sa bannière (le nom du fichier), ou null. */
  banniere: string | null;
  vie: number;
  vie_max: number;
}

/** Un match en cours dans une salle : sa mise, sa manche, ses deux joueurs (le camp 0 du moteur, puis le camp 1). */
export interface MatchEnDirect {
  match: number;
  mise: number;
  /** La main fermée : la machine tient la place d'en face (camp 1). */
  essai: boolean;
  manche: number;
  camps: readonly [JoueurEnDirect, JoueurEnDirect];
}

/** La réponse de `get_matchs_en_direct_main_gaulois`. */
export interface ListeDesMatchsEnDirect {
  ok: true;
  maintenant: string;
  matchs: readonly MatchEnDirect[];
}

/** Un camp vu de côté : des nombres seulement pour sa main, sa pioche, sa défausse, et ce qu'il a posé ou jeté cette manche. */
export interface CampVuDeCote extends JoueurEnDirect {
  familier: string | null;
  main: number;
  pioche: number;
  defausse: number;
  posees: number;
  jetees: number;
}

/** La dernière manche jouée, révélée : les cartes posées de chaque camp, les scores, le coup et les territoires. */
export interface MancheVueDeCote {
  num: number;
  cartes: readonly [readonly string[], readonly string[]];
  scores: readonly [number, number];
  combinaisons: readonly [number, number];
  /** 0 ou 1 : le camp qui frappe ; -1 : égalité. */
  gagnant: -1 | 0 | 1;
  degats: number;
  vieAvant: readonly [number, number];
  vieApres: readonly [number, number];
}

/** Un match vu de côté. */
export interface MatchVuDeCote {
  match: number;
  mise: number;
  essai: boolean;
  /** La manche à jouer (la dernière jouée quand le match est fini). */
  manche: number;
  /** Le temps de poser commence à `ouverte_le` (après la révélation) et finit à `limite`. */
  ouverte_le: string;
  limite: string;
  fini: boolean;
  /** Le camp qui a gagné, null pour une égalité ou tant que le match dure. */
  vainqueur: 0 | 1 | null;
  camps: readonly [CampVuDeCote, CampVuDeCote];
  derniere: MancheVueDeCote | null;
}

/** La réponse de `regarder_match_main_gaulois` : le match, ou null s'il n'existe plus. */
export interface RegardDuMatch {
  ok: true;
  maintenant: string;
  match: MatchVuDeCote | null;
}

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const estNombre = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

function estUnJoueur(x: unknown): boolean {
  return (
    estObjet(x) &&
    (x["nom"] === null || typeof x["nom"] === "string") &&
    (x["tenue"] === null || estObjet(x["tenue"])) &&
    (x["banniere"] === null || typeof x["banniere"] === "string") &&
    estNombre(x["vie"]) &&
    estNombre(x["vie_max"])
  );
}

/** La liste des matchs en cours, ou null si la réponse n'a pas cette forme. */
export function lireLesMatchsEnDirect(brut: unknown): ListeDesMatchsEnDirect | null {
  if (!estObjet(brut) || brut["ok"] !== true || typeof brut["maintenant"] !== "string" || !Array.isArray(brut["matchs"])) return null;
  for (const m of brut["matchs"] as unknown[]) {
    if (!estObjet(m) || !estNombre(m["match"]) || !estNombre(m["mise"]) || !estNombre(m["manche"]) || typeof m["essai"] !== "boolean" || !Array.isArray(m["camps"]) || m["camps"].length !== 2) return null;
    if (!(m["camps"] as unknown[]).every(estUnJoueur)) return null;
  }
  return brut as unknown as ListeDesMatchsEnDirect;
}

/**
 * Le match vu de côté, ou null si la réponse n'a pas cette forme. Une réponse qui donnerait une main ou une pose cachée
 * (des cartes au lieu d'un nombre) est refusée : l'écran ne doit rien pouvoir montrer de plus que l'adversaire.
 */
export function lireLeMatchVuDeCote(brut: unknown): RegardDuMatch | null {
  if (!estObjet(brut) || brut["ok"] !== true || typeof brut["maintenant"] !== "string") return null;
  const m = brut["match"];
  if (m === null) return brut as unknown as RegardDuMatch;
  if (!estObjet(m) || !estNombre(m["match"]) || !estNombre(m["manche"]) || typeof m["essai"] !== "boolean" || typeof m["limite"] !== "string" || typeof m["ouverte_le"] !== "string") return null;
  if (!Array.isArray(m["camps"]) || m["camps"].length !== 2) return null;
  for (const c of m["camps"] as unknown[]) {
    if (!estUnJoueur(c)) return null;
    const x = c as Record<string, unknown>;
    if (!["main", "pioche", "defausse", "posees", "jetees"].every((k) => estNombre(x[k]))) return null;
  }
  const d = m["derniere"];
  if (d !== null && (!estObjet(d) || !estNombre(d["num"]) || !Array.isArray(d["cartes"]) || !Array.isArray(d["scores"]) || !Array.isArray(d["vieAvant"]) || !Array.isArray(d["vieApres"]))) return null;
  return brut as unknown as RegardDuMatch;
}

/** Ce que celui qui regarde lit d'une pose pas encore révélée : combien, jamais quoi. */
export function texteDesPosees(posees: number, jetees = 0): string {
  const p = posees ? `${posees} ${posees > 1 ? "POSÉES" : "POSÉE"}` : "PAS ENCORE POSÉ";
  return jetees ? `${p}, ${jetees} ${jetees > 1 ? "JETÉES" : "JETÉE"}` : p;
}
