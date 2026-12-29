/**
 * Écran retiré du hall le 29 décembre 2026 (demande du pilote) : ce calcul n'est plus affiché, il reste testé.
 * Les temps forts de l'écran du hall de « Mon Gaulois » (29 novembre 2026, demandes du pilote : « un petit écran replay qui
 * montre les meilleurs passages en partie OpenFront des joueurs gal », puis « un joli écran sobre du replay qui change de scène
 * et montre les exploits des Gaulois déterminés par les données ») : dans chaque victoire du clan qui a son vrai replay,
 * l'élimination d'un joueur par un Gaulois où le plus d'or a été pris, lue dans le journal « Entre Gaulois » de la partie
 * (`journal.ts`) ; les plus grosses d'abord. L'or est celui que le moteur annonce à l'élimination : rien n'est estimé. Ce n'est
 * pas un classement des joueurs : un exploit par partie, que l'écran montre dans le vrai replay, sans note ni rang.
 *
 * Sans rien de Node : l'écran du hall lit le type.
 */
import { frNumber } from "../nombre";
import { CODES, type FaitALEcran, type JournalALEcran } from "./journal-ecran";

/** Au plus tant de temps forts à l'écran : les plus grosses prises des parties gardées (7 jours, `JOURS_DE_FILMS`). */
export const TEMPS_FORTS_MAX = 8;
/** Le passage commence deux minutes de jeu avant l'élimination (dix étapes par seconde) et finit vingt secondes après. */
export const ETAPES_AVANT_L_EXPLOIT = 1200;
export const ETAPES_APRES_L_EXPLOIT = 200;
/**
 * La première fois, le navigateur recalcule la partie jusqu'au passage (150 à 190 étapes par seconde, mesuré le 29 novembre
 * 2026 : un exploit à l'étape 4 739 prêt en 28 s, 34 s avec l'avance rapide à l'écran) ; une fois toute la partie calculée, il la
 * garde, et le passage est prêt en 1,3 s, même encadré. En attendant, l'écran montre la partie en avance rapide (× 16, 160
 * étapes par seconde, à peu près le rythme du calcul : au bord du calcul, le lecteur attend la suite, comme une vidéo qui se
 * charge), dès sa première image (3 s), comme « Revoir une partie » qui joue dès qu'il a reçu le début. Une scène qui reprend
 * la main en cours de calcul part de l'endroit où en est le calcul, moins `RECUL_EN_AVANCE` étapes.
 */
export const VITESSE_EN_AVANCE = 16;
export const RECUL_EN_AVANCE = 300;

export interface TempsFort {
  partie: string;
  /** Le nom de la carte, tel que la page l'écrit. */
  carte: string;
  debut: string;
  /** L'étape de l'élimination dans la partie. */
  etape: number;
  /** Le Gaulois qui élimine, et le joueur éliminé : leurs noms tels que le journal les publie. */
  de: string;
  a: string;
  /** L'or pris, tel que le moteur le compte. */
  or: number;
  /** Le vrai lecteur du jeu pour cette partie (`FilmPublie.jeu`). */
  jeu: string;
  /** Le nom de l'auteur est le pseudo public d'un membre de la liste (pas un pseudo porté dans la partie) : son Gaulois peut paraître. */
  membre: boolean;
  /**
   * Le Gaulois de l'auteur, s'il a créé le sien (le même que dans le journal de « Revoir une partie », `portraitDuGaulois`),
   * l'adresse déjà complète ; `null` : sa case à l'initiale, comme dans le journal.
   */
  portrait?: { image: string; largeur: number; hauteur: number } | null;
}

/** Ce que le calcul lit d'une partie de la liste publiée (`FilmPublie`). */
export interface PartieDesTempsForts {
  partie: string;
  debut: string;
  carte: string;
  victoire: boolean;
  jeu: string | null;
  faits: number | null;
}

/** L'élimination d'un joueur humain adverse par un Gaulois nommé, avec de l'or pris. */
function exploit(f: FaitALEcran): boolean {
  return f.code === CODES.elimination && f.de.camp === "gaulois" && f.de.nom !== null && f.a?.camp === "adverse" && f.a.nom !== null && f.valeur > 0;
}

/**
 * Les temps forts : les `max` plus grosses prises (à prise égale, la partie la plus récente), rangées pour l'écran de la plus tôt
 * dans sa partie à la plus tardive. Le replay recalcule la partie jusqu'au passage : le plus court à calculer passe d'abord, et
 * l'écran s'allume plus vite (demande du pilote, 29 novembre 2026 : « ça a pris 1 minute à charger »). Une victoire sans
 * replay, sans journal ou sans élimination gauloise n'en donne pas.
 */
export function tempsForts(parties: readonly PartieDesTempsForts[], journalDe: (partie: string) => JournalALEcran | null, max = TEMPS_FORTS_MAX): TempsFort[] {
  const trouves: TempsFort[] = [];
  for (const p of parties) {
    if (!p.victoire || !p.jeu || !p.faits) continue;
    const journal = journalDe(p.partie);
    if (!journal) continue;
    let meilleur: FaitALEcran | null = null;
    for (const f of journal.faits) if (exploit(f) && (!meilleur || f.valeur > meilleur.valeur)) meilleur = f;
    if (!meilleur) continue;
    trouves.push({ partie: p.partie, carte: p.carte, debut: p.debut, etape: meilleur.etape, de: meilleur.de.nom!, a: meilleur.a!.nom!, or: meilleur.valeur, jeu: p.jeu, membre: !meilleur.de.enPartie });
  }
  return trouves
    .sort((x, y) => y.or - x.or || y.debut.localeCompare(x.debut))
    .slice(0, max)
    .sort((x, y) => x.etape - y.etape);
}

const millions = frNumber({ maximumFractionDigits: 1 });
const entier = frNumber();

/** L'or pris, en mots : « 1,4 million d'or », « 10,2 millions d'or » dès un million, sinon le nombre exact (« 850 312 d'or »). */
export function orEnMots(or: number): string {
  if (or < 1_000_000) return `${entier.format(or)} d'or`;
  const m = Math.round(or / 100_000) / 10;
  return `${millions.format(m)} ${m < 2 ? "million" : "millions"} d'or`;
}
