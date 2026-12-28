/**
 * Les cartes du podium, sur l'accueil (demande du pilote, 17 novembre 2026 : « des gros personnages animés » pour le top 3,
 * à la place du guerrier en relief) : une carte par joueur du podium de la dernière gazette (« Le plus de victoires »),
 * avec son Gaulois, sa bannière s'il en a choisi une, sa place et ses victoires. Rien n'est calculé ici : les places et
 * les victoires sont celles du podium de la gazette (`src/lib/week-players.ts`), les Gaulois et les bannières ceux relevés
 * à la dernière construction (`gaulois-site.ts`, `bannieres-joueurs.ts`).
 *
 * Les cartes ne remplacent le guerrier que si le podium tient en trois cartes (une égalité qui garde quatre joueurs n'en
 * écarte aucun : le guerrier reste) et si au moins un de ses joueurs a créé son Gaulois. Un joueur sans Gaulois garde sa
 * carte, sans personnage ; un joueur sans bannière, une carte au fond uni ; un joueur qui n'a pas choisi de finition au
 * rayon « Cartes » de la boutique (`village/cartes.ts`), celle de sa place.
 */
import { familierDeCarte, type FamilierDeCarte } from "./carte-familier";
import { finitionParId, type IdDeFinition } from "./village/cartes";
import type { PortraitDeGaulois } from "./gaulois-site";

/** Le podium tient en trois cartes, pas plus. */
export const CARTES_DU_PODIUM = 3;

/** Le liseré de la carte : il se gagne par la place, il ne s'achète pas. */
export type MetalDeCarte = "or" | "argent" | "bronze";

export interface CarteDuPodium {
  id: string;
  username: string;
  /** 1 pour le premier : deux joueurs à égalité partagent la même place. */
  place: number;
  wins: number;
  metal: MetalDeCarte;
  /** La finition de la carte : celle que le joueur a choisie au rayon « Cartes » de la boutique, sinon celle de sa place. */
  finition: IdDeFinition;
  /** Animée en pixels sur ses toiles ; sinon, un reflet de la feuille de style. */
  animee: boolean;
  portrait: PortraitDeGaulois | null;
  /** La taille du Gaulois sur sa carte, en cases de la carte par pixel de son image. */
  echelle: number;
  /** L'adresse de l'image de sa bannière (sans la base du site), ou `null` s'il n'en a pas choisi. */
  banniere: string | null;
  /** Le familier qu'il montre à côté de son Gaulois (`carte-familier.ts`), ou `null`. Jamais sans Gaulois. */
  familier: FamilierDeCarte | null;
  /**
   * La couronne du champion de la semaine : prêtée au premier du podium (deux premiers à égalité la portent tous deux),
   * le temps que ce podium reste affiché. Elle se gagne, elle ne s'achète pas, et ne crée aucun statère.
   */
  champion: boolean;
}

/** La colonne où poser la couronne dans l'image du Gaulois : l'axe de son corps, sinon le milieu de l'image. */
export const axeDeLaCouronne = (portrait: Pick<PortraitDeGaulois, "largeur" | "axe">): number => portrait.axe ?? portrait.largeur / 2;

/** La carte fait 48 cases sur 80 : le Gaulois y tient dans 42 cases de large et 58 de haut, jamais plus grand que 0,78. */
export function echelleDuGaulois({ largeur, hauteur }: Pick<PortraitDeGaulois, "largeur" | "hauteur">): number {
  return Math.min(0.78, 42 / largeur, 58 / hauteur);
}

/** Une finition par place : le champignon atomique au premier, le piratage au deuxième, le feu d'artifice au troisième. */
export const finitionDuMetal = (metal: MetalDeCarte): IdDeFinition => (metal === "or" ? "champignon-atomique" : metal === "argent" ? "piratage" : "feu-d-artifice");

const metalDeLaPlace = (place: number): MetalDeCarte => (place <= 1 ? "or" : place === 2 ? "argent" : "bronze");

/** Les cartes à montrer, dans l'ordre du podium, ou `null` : le guerrier reste. */
export function cartesDuPodium(
  players: readonly { id: string; username: string; place: number; wins: number }[] | null | undefined,
  /** Son Gaulois, assis s'il montre une monture (`portraitDeCarte` de `gaulois-site.ts`). */
  portraitDe: (id: string, familier: string | null) => PortraitDeGaulois | null,
  banniereDe: (id: string) => string | null,
  /** La finition que le joueur montre (`finitions-joueurs.ts`), ou `null` : celle de sa place. Un nom inconnu est ignoré. */
  finitionDe: (id: string) => string | null = () => null,
  /** Le familier que le joueur montre (`familiers-joueurs.ts`), ou `null`. Un nom inconnu est ignoré. */
  familierDe: (id: string) => string | null = () => null,
): CarteDuPodium[] | null {
  if (!players || players.length === 0 || players.length > CARTES_DU_PODIUM) return null;
  const cartes = players.map(({ id, username, place, wins }): CarteDuPodium => {
    const montre = familierDe(id);
    const portrait = portraitDe(id, montre);
    const metal = metalDeLaPlace(place);
    const finition = finitionParId(finitionDe(id)) ?? finitionParId(finitionDuMetal(metal))!;
    return { id, username, place, wins, metal, finition: finition.id, animee: finition.animee, portrait, echelle: portrait ? echelleDuGaulois(portrait) : 0, banniere: banniereDe(id), familier: portrait ? familierDeCarte(montre, portrait) : null, champion: place === 1 && portrait !== null };
  });
  return cartes.some((c) => c.portrait !== null) ? cartes : null;
}

/**
 * La période des chiffres, écrite sous les cartes : « Le plus de victoires de la semaine du 9 nov. au 15 nov. 2026 », ou,
 * quand le relevé du podium a commencé après le lundi, ses propres dates (« du 12 nov. au 15 nov. », `playersPeriod`).
 */
export function legendeDuPodium(periode: string | null, semaine: string): string {
  return `Le plus de victoires ${periode && periode !== "de la semaine" ? periode : `de la semaine ${semaine}`}`;
}
