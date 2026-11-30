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
import { BOURSE_DE_SALLE, SALLES_DE_LA_MAIN, bourseDuDeck, bourseDuPaquet, deckEnSalleMisee, refusDeLaBourse } from "./contrat-main-salles";
import type { DehorsDuDeck } from "./contrat-main-salles";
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
  /** Ses points de bourse. */
  bourse: number;
  /** Pourquoi il n'entre dans aucune salle (une carte vendue, un familier perdu…), en mots ; null s'il se joue. */
  refus: string | null;
  /** Pourquoi il n'entre pas en salle misée (la bourse), en mots ; null s'il y entre. */
  refusMise: string | null;
  /** Son deck réglé (version 3), null : aucun. */
  deck: DeckDeLaMain | null;
}

/** Les paquets du membre pour les salles : le paquet de départ, puis ses paquets enregistrés, dans l'ordre. */
export function paquetsPourLesSalles(main: Pick<EtatDeLaMain, "depart" | "paquets" | "decks">): PaquetPourLesSalles[] {
  const deckDu = (n: number): DeckDeLaMain | null => main.decks?.find((d) => d.numero === n) ?? null;
  // la bourse d'un paquet compte la réserve qui joue en salle misée (30 novembre 2026)
  const bourse = (cartes: readonly string[], d: DeckDeLaMain | null): number => bourseDuDeck(cartes, deckEnSalleMisee(cartes, d).deck.reserve);
  const depart: PaquetPourLesSalles = {
    numero: 0, nom: "Le paquet de départ", cartes: main.depart.cartes, familier: main.depart.familier,
    bourse: bourse(main.depart.cartes, deckDu(0)), refus: null, refusMise: refusDeLaBourse(main.depart.cartes), deck: deckDu(0),
  };
  return [depart, ...main.paquets.map((p): PaquetPourLesSalles => ({
    numero: p.numero, nom: `Paquet ${p.numero}`, cartes: p.cartes, familier: p.familier, bourse: bourse(p.cartes, deckDu(p.numero)),
    refus: p.refus ? errorMessage(p.refus) : null, refusMise: refusDeLaBourse(p.cartes), deck: deckDu(p.numero),
  }))];
}

/**
 * Le deck d'un paquet en salle misée, en mots, pour le hall (30 novembre 2026) : ce qui joue (doctrine, chef,
 * fétiche, réserve), la bourse du paquet et de sa réserve, et ce qui reste dehors, chacun avec sa raison.
 */
export function deckDeSalleEnMots(p: Pick<PaquetPourLesSalles, "cartes" | "deck">): { joue: string[]; bourse: string; dehors: string[]; parDefaut: boolean } {
  const { deck, dehors } = deckEnSalleMisee(p.cartes, p.deck);
  const joue = [
    `Doctrine ${NOMS_DES_DOCTRINES[deck.doctrine] ?? ""}`,
    deck.chef ? `chef ${NOMS_DES_CHEFS[deck.chef] ?? ""}` : "sans chef",
    deck.fetiche ? `fétiche ${nomDeLaCarte(deck.fetiche)}` : "sans fétiche",
    deck.reserve.length ? (deck.reserve.length > 1 ? `réserve de ${deck.reserve.length} cartes` : "réserve d'une carte") : "sans réserve",
  ];
  const r = bourseDuPaquet(deck.reserve), n = bourseDuPaquet(p.cartes);
  const bourse = r ? `Paquet ${n} et réserve ${r} : ${n + r} points sur ${BOURSE_DE_SALLE}.` : `${n} points sur ${BOURSE_DE_SALLE}.`;
  const mot = (d: DehorsDuDeck): string =>
    d.raison === "chef" ? `Le chef ${NOMS_DES_CHEFS[d.chef] ?? ""} joue en salle sans mise : en salle misée, seulement les chefs de tout Gaulois.`
      : d.raison === "rare" ? `${nomDeLaCarte(d.carte)} reste hors de la réserve : ni légendaire, ni de saison, ni divine en salle misée.`
        : `${nomDeLaCarte(d.carte)} reste hors de la réserve : paquet et réserve comptent ensemble.`;
  return { joue, bourse, dehors: dehors.map(mot), parDefaut: !p.deck };
}

/** Pourquoi on ne peut pas entrer dans cette salle avec ce paquet, en mots ; null : on peut. La raison toujours visible. */
export function raisonDeLaSalle(e: Pick<EtatDesSallesDeLaMain, "ouvert" | "god" | "salles" | "jour" | "solde">, mise: number, paquet: PaquetPourLesSalles): string | null {
  if (paquet.refus) return paquet.refus;
  if (mise === 0) return null;
  if (paquet.refusMise) return paquet.refusMise;
  if (!e.ouvert) return null;
  if (e.god) return "Le mode GOD est allumé : pas de mise pendant un essai.";
  if (e.jour.joues >= e.jour.au_plus) return `${e.jour.au_plus} matchs misés aujourd'hui : reviens demain.`;
  if (e.solde < mise) return `Il te faut ${stateresEnMots(mise)}.`;
  return e.salles.find((s) => s.mise === mise)?.permise === false ? "Cette salle t'est fermée pour l'instant." : null;
}

/** Le compteur de bourse d'un paquet (et de la réserve qui joue en salle misée) : « 24 points sur 28 ». */
export const compteurDeBourse = (p: Pick<PaquetPourLesSalles, "bourse">): string => `${p.bourse} points sur ${BOURSE_DE_SALLE}`;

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
