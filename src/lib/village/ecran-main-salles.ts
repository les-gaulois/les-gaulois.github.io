/**
 * L'écran des salles de « La main de Gaulois » (phase 4, 28 novembre 2026) : ce que l'écran lit et écrit autour du serveur,
 * sans rien décider. Le serveur apparie, tire, garde et résout tout (`contrat-main-salles.ts`) ; ce fichier lit ses
 * réponses, choisit l'écran à montrer (le hall, l'attente, le match, la fin), dit en mots les paquets qu'on peut emporter
 * dans chaque salle, le temps de la manche et l'issue d'un match, et remet un rapport du moteur de ton côté.
 */
import { CARTE_DE_LA_MAIN, EMPLACEMENTS, NOMS_DES_CHEFS, NOMS_DES_DOCTRINES } from "../../../supabase/functions/code-discord/duel/main/index";
import type { DeckDeLaMain, Rapport } from "../../../supabase/functions/code-discord/duel/main/index";
import { errorMessage } from "../compte/errors";
import type { EtatDeLaMain } from "./contrat-main";
import { SALLES_DE_LA_MAIN } from "./contrat-main-salles";
import type { EtatDesSallesDeLaMain, MatchDeLaMain, SalleDeLaMain } from "./contrat-main-salles";
import { nomDeLObjet } from "./ecran-duel";
import { stateresEnMots } from "./ecran-salles";

/** L'adresse des salles de la main dans « Mon Gaulois » : `/village#main-salles`. */
export const ANCRE_DES_SALLES_DE_LA_MAIN = "main-salles";

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Une réponse du serveur, si elle a la forme de `EtatDesSallesDeLaMain` ; sinon `null` (l'écran le dit et relit). */
export function lireLesSallesDeLaMain(brut: unknown): EtatDesSallesDeLaMain | null {
  if (!estObjet(brut) || brut["ok"] !== true || typeof brut["maintenant"] !== "string" || !Array.isArray(brut["salles"])) return null;
  const salles = brut["salles"] as unknown[];
  if (salles.length !== SALLES_DE_LA_MAIN.length || !salles.every((s, i) => estObjet(s) && s["mise"] === SALLES_DE_LA_MAIN[i])) return null;
  for (const cle of ["match", "dernier"] as const) {
    const m = brut[cle];
    if (m !== null && (!estObjet(m) || typeof m["match"] !== "number" || !estObjet(m["moi"]) || !estObjet(m["autre"]) || !Array.isArray(m["manches"]))) return null;
  }
  if (!estObjet(brut["regles"]) || !estObjet(brut["jour"]) || !estObjet(brut["cagnotte"]) || !estObjet(brut["jetons"])) return null;
  return brut as unknown as EtatDesSallesDeLaMain;
}

export type EcranDesSallesDeLaMain =
  | { kind: "hall" }
  | { kind: "attente"; mise: SalleDeLaMain }
  | { kind: "match"; match: MatchDeLaMain }
  | { kind: "fin"; match: MatchDeLaMain };

/** L'écran à montrer : le match en cours d'abord, puis l'attente, puis la fin du dernier match pas encore vue, sinon le hall. */
export function ecranDesSallesDeLaMain(e: EtatDesSallesDeLaMain, vus: ReadonlySet<number>): EcranDesSallesDeLaMain {
  if (e.match) return { kind: "match", match: e.match };
  if (e.attente) return { kind: "attente", mise: e.attente.mise };
  if (e.dernier && !vus.has(e.dernier.match)) return { kind: "fin", match: e.dernier };
  return { kind: "hall" };
}

/** Le nom d'une salle : « Sans mise », « 250 statères ». */
export const nomDeLaSalle = (mise: number): string => (mise === 0 ? "Sans mise" : stateresEnMots(mise));

/** Un paquet qu'on peut emporter dans une salle : le paquet de départ (0) ou un paquet enregistré. */
export interface PaquetPourLesSalles {
  numero: 0 | 1 | 2 | 3;
  nom: string;
  cartes: readonly string[];
  /** Le familier qui l'accompagne dans la salle sans mise ; aucun en salle misée. */
  familier: string | null;
  /** Pourquoi il n'entre dans aucune salle (une carte vendue, un familier perdu…), en mots ; null s'il se joue. */
  refus: string | null;
  /** Son deck réglé (version 3), null : aucun. */
  deck: DeckDeLaMain | null;
}

/** Les paquets du membre pour les salles : le paquet de départ, puis ses paquets enregistrés, dans l'ordre. */
export function paquetsPourLesSalles(main: Pick<EtatDeLaMain, "depart" | "paquets" | "decks">): PaquetPourLesSalles[] {
  const deckDu = (n: number): DeckDeLaMain | null => main.decks?.find((d) => d.numero === n) ?? null;
  const depart: PaquetPourLesSalles = {
    numero: 0, nom: "Le paquet de départ", cartes: main.depart.cartes, familier: main.depart.familier, refus: null, deck: deckDu(0),
  };
  return [depart, ...main.paquets.map((p): PaquetPourLesSalles => ({
    numero: p.numero, nom: `Paquet ${p.numero}`, cartes: p.cartes, familier: p.familier,
    refus: p.refus ? errorMessage(p.refus) : null, deck: deckDu(p.numero),
  }))];
}

/**
 * Le deck d'un paquet en mots, pour le hall : sa doctrine, son chef, sa fétiche, sa réserve, tels qu'ils jouent (30 novembre
 * 2026 : en salle misée aussi, puisque le paquet tiré joue des deux côtés avec son deck). Sans deck réglé, `parDefaut`.
 */
export function deckEnMots(p: Pick<PaquetPourLesSalles, "deck">): { joue: string[]; parDefaut: boolean } {
  const d = p.deck;
  if (!d) return { joue: ["Sans doctrine", "sans chef", "sans fétiche", "sans réserve"], parDefaut: true };
  return {
    joue: [
      d.doctrine ? `Doctrine ${NOMS_DES_DOCTRINES[d.doctrine] ?? ""}` : "Sans doctrine",
      d.chef ? `chef ${NOMS_DES_CHEFS[d.chef] ?? ""}` : "sans chef",
      d.fetiche ? `fétiche ${nomDeLaCarte(d.fetiche)}` : "sans fétiche",
      d.reserve.length ? (d.reserve.length > 1 ? `réserve de ${d.reserve.length} cartes` : "réserve d'une carte") : "sans réserve",
    ],
    parDefaut: false,
  };
}

/**
 * En salle misée, le paquet que le sort a choisi, en mots ; null sans mise (ou d'un serveur d'avant). Dans un essai, le
 * paquet de la machine joue sans deck.
 */
export function paquetTireEnMots(m: Pick<MatchDeLaMain, "paquet_tire" | "adversaire" | "moi" | "essai">): string | null {
  if (!m.paquet_tire) return null;
  const n = m.moi.paquet.length;
  if (m.paquet_tire === "moi") return `Le sort a choisi ton paquet : vous jouez tous les deux ses ${n} cartes, avec ton deck.`;
  if (m.essai) return `Le sort a choisi le paquet de la machine : vous jouez tous les deux ses ${n} cartes, sans deck.`;
  const nom = m.adversaire?.nom;
  const qui = nom ? (/^[aeiouyàâäéèêëîïôöùûü]/i.test(nom) ? `d'${nom}` : `de ${nom}`) : "d'en face";
  return `Le sort a choisi le paquet ${qui} : vous jouez tous les deux ses ${n} cartes, avec son deck.`;
}

/** Pourquoi on ne peut pas entrer dans cette salle avec ce paquet, en mots ; null : on peut. La raison toujours visible. */
export function raisonDeLaSalle(e: Pick<EtatDesSallesDeLaMain, "ouvert" | "god" | "salles" | "jour" | "solde">, mise: number, paquet: PaquetPourLesSalles): string | null {
  if (paquet.refus) return paquet.refus;
  if (mise === 0) return null;
  if (!e.ouvert) return null;
  if (e.god) return "Le mode GOD est allumé : pas de mise pendant un essai.";
  if (e.jour.joues >= e.jour.au_plus) return `${e.jour.au_plus} matchs misés aujourd'hui : reviens demain.`;
  if (e.solde < mise) return `Il te faut ${stateresEnMots(mise)}.`;
  return e.salles.find((s) => s.mise === mise)?.permise === false ? "Cette salle t'est fermée pour l'instant." : null;
}

/** Le nom d'une carte de la main (l'objet de la garde-robe). */
export function nomDeLaCarte(id: string): string {
  const c = CARTE_DE_LA_MAIN.get(id);
  return c ? nomDeLObjet(EMPLACEMENTS[c.slot]!, id) : id;
}

/** Un rapport du moteur remis de ton côté : ton camp devient le camp 0, comme contre la machine. */
export function rapportDeMonCote(r: Rapport, cote: 0 | 1): Rapport {
  if (cote === 0) return r;
  const paire = <T>(x: readonly [T, T]): [T, T] => [x[1], x[0]];
  const camp = (c: number): number => (c < 0 ? c : 1 - c);
  return {
    ...r,
    poses: paire(r.poses), scores: paire(r.scores), combinaisons: paire(r.combinaisons), gagnant: camp(r.gagnant),
    mouvements: r.mouvements.map((m) => ({ ...m, camp: camp(m.camp) })), vieAvant: paire(r.vieAvant), vieApres: paire(r.vieApres),
    alliances: r.alliances.map((a) => ({ ...a, camp: camp(a.camp) })), usure: paire(r.usure), farces: paire(r.farces),
    chances: paire(r.chances), pieges: (r.pieges ?? []).map((p) => ({ ...p, camp: camp(p.camp) })),
    fini: r.fini && { ...r.fini, gagnant: camp(r.fini.gagnant) },
    // version 3 : les scores avant les pièges, les chefs joués, les cartes prises, les pièges armés
    ...(r.avantPieges ? { avantPieges: paire(r.avantPieges) } : {}),
    ...(r.chefs ? { chefs: paire(r.chefs) } : {}),
    ...(r.armes ? { armes: paire(r.armes) } : {}),
    ...(r.otages ? { otages: r.otages.map((o) => ({ ...o, camp: camp(o.camp) })) } : {}),
  };
}

/** Les objets révélés d'une manche jouée, de ton côté : [les tiens, les siens]. */
export const cartesDeMonCote = (m: Pick<MatchDeLaMain, "cote">, cartes: readonly [readonly string[], readonly string[]]): [readonly string[], readonly string[]] =>
  m.cote === 0 ? [cartes[0], cartes[1]] : [cartes[1], cartes[0]];

/** L'issue d'un match fini, de ton côté, en mots courts et sans signes. */
export function issueDuMatch(m: Pick<MatchDeLaMain, "verdict" | "fin" | "gain" | "mise" | "essai">): { titre: string; argent: string | null; raison: string | null } {
  const v = m.verdict ?? 0;
  const titre = v > 0 ? "Gagné" : v < 0 ? "Perdu" : "Égalité";
  const argent = m.essai
    ? "Essai : rien n'était misé."
    : m.mise === 0
      ? null
      : v > 0
        ? `Tu reçois ${stateresEnMots(m.gain ?? 0)}.`
        : v < 0
          ? `Ta mise de ${stateresEnMots(m.mise)} est perdue.`
          : `Ta mise de ${stateresEnMots(m.mise)} t'est rendue.`;
  const raison =
    m.fin === "temps"
      ? v > 0 ? "L'autre n'a pas posé à temps." : v < 0 ? "Temps écoulé : tes cartes n'étaient pas posées." : "Aucun des deux n'a posé à temps."
      : m.fin === "quitte"
        ? v > 0 ? "L'autre Gaulois est parti." : "Tu as quitté le match."
        : m.fin === "ferme"
          ? "Les salles se sont fermées pendant le match."
          : null;
  return { titre, argent, raison };
}
