/**
 * Le moteur de « La main de Gaulois », en entiers : le moteur de la maquette v21 (28 novembre 2026), réduit au réglage v21
 * et porté pour que le serveur le refasse au bit près (`internal.main_*`, migration 20261128002000_main_de_gaulois, comparée
 * à ce fichier par `tests/unit/main-parite.test.ts`), puis la version 2 des règles (29 novembre 2026, migration
 * 20261129010000_main_de_gaulois_v2 : l'effet de chaque carte, les pièges, les fronts, dos au mur, le coup selon l'écart et
 * la mêlée ; plus de mots-clés, de rôles ni de bonus de famille), enfin la version 3 (29 novembre 2026, maquette « mille
 * decks » validée par le pilote, migration 20261130003000_main_de_gaulois_v3 : 13 sortes de pièges, 13 genres de bonus, la
 * doctrine, le chef, la fétiche et la réserve du paquet). Rien d'autre ne change que les nombres à virgule et le hasard :
 * - les multiplicateurs sont en centièmes et le score s'arrondit une seule fois, vers le bas, à la fin ;
 * - les réserves (trois quarts de l'usure) s'arrondissent vers le bas, comme dans la maquette ;
 * - les tirages (mélanges, machine du hasard, chances des raretés, farce des Drôles) suivent la graine de Park et Miller.
 *
 * Une carte en jeu est désignée par sa place dans le paquet du camp (de 0 à n - 1) : la pioche, la main et la défausse
 * sont des listes de places. La pioche se tire par la fin ; une main garde son ordre, et une pose s'y lit par un masque
 * (le bit i : la i-ème carte de la main).
 *
 * Une manche : `debutDeManche` (la pioche, sauf à la première), les défausses (`defausser`), les deux poses, puis
 * `resoudre`. Contre un joueur, le serveur fait jouer la machine d'abord (sa défausse, puis sa pose, face cachée).
 *
 * Le hasard d'une vraie partie (migration 20261129001000_main_de_gaulois_salles) : le serveur mélange lui-même les pioches,
 * au début et à chaque défausse remélangée, avec `internal.village_hasard()`, hors de toute graine, et tire une graine neuve
 * à l'ouverture de chaque manche, qui ne sert qu'aux tirages de cette manche. Le moteur le refait avec ses options :
 * `pioches` et `melangeur` de `nouveauDuel`, et la graine de `debutDeManche`. Sans elles, une seule graine fait tout
 * (l'essai, la parité de la phase 1).
 */
import {
  ARDEUR, ARME, ASSAUT_GENERAL, BOMBARDEMENT, CALME, CIEL, DROLES, FERME, FORET, GUERRE_TOTALE, LEGENDES, LOURD, MOBILISATION,
  NOMBRE_DE_FAMILLES, PETITE_TROUPE, PIEGE, PILLAGE, REGLES as R, VIF, chance, entier, hasardDe, melanger,
} from "./regles.ts";
import type { CarteDeLaMain, Hasard } from "./regles.ts";
import {
  ARMEES, AUTOMATE, AXOLOTL, BATISSEUR, BLOCUS, BOMBARDIER, BOUCLIER, CAPITALE, CHAINE, CIBLE, CLASSIQUE, CONTRE_ESPION, CORBEAU,
  CORSAIRE, DEBARQUEMENT, DEFENSES, DERNIER_CARRE, DIPLOMATE, DRAGON, ECHO, EMBARGO, GIVRE, GRAND_COUP, HOMME_DU_FRONT, LEURRE, LEZARD,
  LOUP, MAGMA, MINES, MIROIR, MIRV, MONTEE, NAVIRE, PARI, PIRATE, PORT, RAVITAILLEMENT, RELANCE, RETOUR, REVANCHE, SAM, SANGLIER,
  SILO, SOUFFLE, SQUELETTE, TRAHISON, USINE, V3, VISITEUR,
} from "./regles.ts";

/** Qui joue un camp : la machine gloutonne, l'économe, le hasard, ou un joueur. */
export const GLOUTON = 0, ECONOME = 1, HASARD = 2, JOUEUR = -1;

export interface Camp {
  /** Les cartes du paquet, par place. */
  paquet: readonly CarteDeLaMain[];
  pioche: number[];
  main: number[];
  defausse: number[];
  vie: number;
  vieMax: number;
  /** La force d'avance de cette manche, et celle de la suivante. */
  elan: number;
  elanP: number;
  /** Le blocus que l'autre a posé : des places en moins à la manche suivante. */
  gelP: number;
  /** L'encerclement : le territoire perdu aux manches suivantes. */
  saign: number;
  /** Les ravitaillements posés depuis le début. */
  basUses: number;
  /** L'alliance active : le rang de sa famille, -1 : aucune. */
  pan: number;
  /** La force de la fusée, à la pose de cette manche ; et si elle a déjà servi. */
  coupBonus: number;
  fuseeFaite: boolean;
  /** Les places de la pose de cette manche. */
  limite: number;
  machine: number;
  /** L'embargo : la force en moins de cette manche, et celle de la suivante. */
  moins: number;
  moinsP: number;
  /** Le territoire perdu à la manche d'avant. */
  perte: number;
  /** Les défausses qui restent cette manche. */
  defausses: number;
  /** Le familier : sa famille (-1 : aucun) et son chiffre (`REGLES.familiers`). */
  comp: number;
  compN: number;
  /** La manche en cours (0 avant la première) et son front (rang dans `FRONTS`), les mêmes pour les deux camps. */
  num: number;
  front: number;
  /** La manche d'avant : 1 gagnée, -1 perdue, 0 aucune, égalité ou mêlée. */
  issue: number;
  /**
   * Version 3 : la doctrine (rang dans `DOCTRINES`), le chef (rang dans `CHEFS`, s'il a servi, s'il joue cette manche), les
   * pièges armés sur la planche (la place, la sorte, la manche où ils ont été posés), les poses de chaque carte par son nom
   * (pour la montée en puissance), les manches perdues d'affilée, le dernier souffle de la manche (en centièmes, 0 : aucun),
   * les manches qui restent à l'armure de bronze, les cartes prises au débarquement (leur place ici, leur place chez l'autre,
   * la manche où elles ont été prises), la réserve et si elle a servi.
   */
  doctrine: number;
  chef: number;
  chefFait: boolean;
  chefCetteManche: boolean;
  armes: { place: number; sorte: number; depuis: number }[];
  poseesId: Record<string, number>;
  serieP: number;
  souffle: number;
  automate: number;
  otages: { place: number; origine: number; depuis: number }[];
  reserve: CarteDeLaMain[];
  reserveFaite: boolean;
  /** Les cartes prises au débarquement : autant de cartes en moins à la pioche suivante. */
  piocheMoins: number;
  /** Le blocus d'en face : pas de défausse à la manche suivante. */
  sansDefausse: boolean;
}

export interface Fin {
  /** 0 ou 1 : le camp qui gagne ; -1 : égalité. */
  gagnant: number;
  manches: number;
}
/**
 * Le mélange d'une défausse quand la pioche d'un camp est vide : rend la nouvelle pioche (les mêmes places, dans l'ordre
 * tiré par le serveur). Sans lui, la graine du duel la mélange.
 */
export type Melangeur = (camp: number, defausse: readonly number[]) => readonly number[];

export interface Duel {
  camps: [Camp, Camp];
  /** La manche en cours (0 avant la première). */
  num: number;
  hasard: Hasard;
  fini: Fin | null;
  /** Le mélange des défausses par le serveur, hors de la graine (option de `nouveauDuel`). */
  melangeur?: Melangeur;
}

const carte = (c: Camp, place: number): CarteDeLaMain => c.paquet[place]!;
const cartesDuMasque = (c: Camp, mask: number): CarteDeLaMain[] => c.main.filter((_, i) => mask & (1 << i)).map((p) => carte(c, p));

/** Les places `ordre`, si ce sont exactement celles de `places` (dans un autre ordre) ; sinon une erreur. */
function memesPlaces(places: readonly number[], ordre: readonly number[]): number[] {
  const a = [...places].sort((x, y) => x - y), b = [...ordre].sort((x, y) => x - y);
  if (a.length !== b.length || a.some((p, i) => p !== b[i])) throw new Error("pioche mélangée fausse");
  return [...ordre];
}

function piocher(c: Camp, n: number, h: Hasard, remelanger?: (defausse: readonly number[]) => readonly number[]): void {
  for (let i = 0; i < n; i++) {
    if (!c.pioche.length) {
      if (!c.defausse.length) return;
      c.pioche = remelanger ? memesPlaces(c.defausse, remelanger(c.defausse)) : melanger(c.defausse, h);
      c.defausse = [];
    }
    c.main.push(c.pioche.pop()!);
  }
}
/** Le mélange du camp `ci` par le serveur, s'il y en a un. */
const remelangeurDu = (G: Duel, ci: number): ((d: readonly number[]) => readonly number[]) | undefined =>
  G.melangeur && ((d) => G.melangeur!(ci, d));

function nouveauCamp(paquet: readonly CarteDeLaMain[], machine: number, h: Hasard, pioche?: readonly number[]): Camp {
  const places = paquet.map((_, i) => i);
  return {
    paquet: [...paquet], pioche: pioche ? memesPlaces(places, pioche) : melanger(places, h), main: [], defausse: [], vie: R.territoire, vieMax: R.territoire,
    elan: 0, elanP: 0, gelP: 0, saign: 0, basUses: 0, pan: -1, coupBonus: 0, fuseeFaite: false, limite: R.pose, machine,
    moins: 0, moinsP: 0, perte: 0, defausses: 0, comp: -1, compN: 0, num: 0, front: 0, issue: 0,
    ...campDeLaV3(),
  };
}
/** Les champs d'un camp neuf propres à la version 3 : sans doctrine, sans chef, sans réserve, rien d'armé ni de pris. */
export const campDeLaV3 = (): Pick<Camp, "doctrine" | "chef" | "chefFait" | "chefCetteManche" | "armes" | "poseesId" | "serieP" | "souffle" | "automate" | "otages" | "reserve" | "reserveFaite" | "piocheMoins" | "sansDefausse"> => ({
  doctrine: 0, chef: 0, chefFait: false, chefCetteManche: false, armes: [], poseesId: {}, serieP: 0, souffle: 0, automate: 0, otages: [],
  reserve: [], reserveFaite: false, piocheMoins: 0, sansDefausse: false,
});

/** Pose le familier d'un camp : sa famille (0 à 4) et sa rareté (0 commun à 4 légendaire). La ferme donne du territoire. */
export function poserFamilier(c: Camp, fam: number, rang: number): void {
  const n = R.familiers[fam]?.[rang];
  if (n === undefined) throw new Error("familier inconnu");
  c.comp = fam;
  c.compN = n;
  if (fam === FERME) {
    c.vie += n;
    c.vieMax += n;
  }
}

/**
 * Un duel neuf : les deux paquets mélangés (celui du camp 0 d'abord), puis 8 cartes en main, et les familiers. Avec
 * `pioches`, les paquets arrivent déjà mélangés (les places de chaque paquet, dans l'ordre de la pioche, tirée par la fin) ;
 * avec `melangeur`, les défausses aussi : la graine ne sert plus alors qu'aux tirages des manches.
 */
export function nouveauDuel(o: {
  paquets: [readonly CarteDeLaMain[], readonly CarteDeLaMain[]];
  machines: [number, number];
  graine: number;
  familiers?: [[number, number] | null, [number, number] | null];
  pioches?: [readonly number[], readonly number[]];
  melangeur?: Melangeur;
  doctrines?: [number, number];
  chefs?: [number, number];
  reserves?: [readonly CarteDeLaMain[], readonly CarteDeLaMain[]];
}): Duel {
  const h = hasardDe(o.graine);
  const camps: [Camp, Camp] = [
    nouveauCamp(o.paquets[0], o.machines[0], h, o.pioches?.[0]),
    nouveauCamp(o.paquets[1], o.machines[1], h, o.pioches?.[1]),
  ];
  const G: Duel = { camps, num: 0, hasard: h, fini: null, ...(o.melangeur ? { melangeur: o.melangeur } : {}) };
  camps.forEach((c, ci) => piocher(c, R.main, h, remelangeurDu(G, ci)));
  o.familiers?.forEach((f, i) => f && poserFamilier(camps[i]!, f[0], f[1]));
  camps.forEach((c, i) => {
    c.doctrine = o.doctrines?.[i] ?? 0;
    c.chef = o.chefs?.[i] ?? 0;
    c.reserve = [...(o.reserves?.[i] ?? [])];
  });
  return G;
}

/**
 * Le début d'une manche : son front (la graine où en est le hasard, modulo 7, sans tirage : le serveur tire une graine neuve
 * à chaque manche), la pioche (sauf à la première) et ce qui passe d'une manche à l'autre. Rend les places piochées. Avec
 * `graine`, les tirages de cette manche repartent de cette graine (celle que le serveur tire à chaque manche).
 */
export function debutDeManche(G: Duel, graine?: number): [number[], number[]] {
  if (G.fini) throw new Error("duel fini");
  if (graine !== undefined) G.hasard.graine = hasardDe(graine).graine;
  // La main lisible (30 novembre 2026) : plus de front qui change une règle à chaque manche ; toutes les manches sont calmes.
  const num = ++G.num, front: number = CALME;
  const pioches: [number[], number[]] = [[], []];
  for (const c of G.camps) {
    c.defausses = c.sansDefausse ? 0 : R.defausses;
    c.sansDefausse = false;
    c.num = num;
    c.souffle = 0;
    c.chefCetteManche = false;
    c.front = front;
  }
  if (num > 1) {
    G.camps.forEach((c, ci) => {
      const avant = c.main.length;
      piocher(c, Math.max(0, Math.min(R.pioche, R.main - avant) - c.piocheMoins), G.hasard, remelangeurDu(G, ci));
      c.piocheMoins = 0;
      pioches[ci] = c.main.slice(avant);
      c.limite = Math.max(R.poseMin, R.pose - c.gelP - c.armes.length);
      c.elan = c.elanP;
      c.elanP = 0;
      c.gelP = 0;
      c.moins = c.moinsP;
      c.moinsP = 0;
    });
  }
  for (const c of G.camps) {
    if (front === PETITE_TROUPE) c.limite = Math.min(c.limite, R.petiteTroupe);
    else if (front === MOBILISATION) c.limite++;
  }
  return pioches;
}

/** Jette les cartes du masque et en pioche autant ; les jetées vont à la défausse après la pioche. Rend les places piochées. */
export function defausser(G: Duel, ci: number, mask: number): number[] {
  const c = G.camps[ci]!, garde: number[] = [], jetees: number[] = [];
  c.main.forEach((p, j) => (mask & (1 << j) ? jetees : garde).push(p));
  c.main = garde;
  const avant = garde.length;
  piocher(c, jetees.length, G.hasard, remelangeurDu(G, ci));
  c.defausse.push(...jetees);
  c.defausses = Math.max(0, c.defausses - 1);
  if (jetees.some((p) => { const x = c.paquet[p]!; return x.effet !== PIEGE && x.genre === SOUFFLE; })) c.souffle = V3.souffle;
  return c.main.slice(avant);
}

/** Pourquoi le joueur ne peut pas jeter ces cartes (null : il peut). */
export function refusDeLaDefausse(c: Camp, mask: number): string | null {
  if (c.defausses <= 0) return "Plus de défausse cette manche.";
  if (mask <= 0 || mask >= 1 << c.main.length) return "Choisis au moins une carte de ta main.";
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n > R.defausseMax ? `${R.defausseMax} cartes au plus.` : null;
}

/** Les places qu'une pose prend : 1 par carte, 2 pour un navire de guerre. */
export const placesDeLaPose = (P: readonly CarteDeLaMain[]): number => P.reduce((n, x) => n + 1 + x.k[LOURD]!, 0);
/** Pourquoi la pose est refusée (null : elle est bonne). Un renfort ouvre une place de plus. */
export function refusDeLaPose(c: Camp, mask: number): string | null {
  if (mask <= 0 || mask >= 1 << c.main.length) return "Choisis au moins une carte de ta main.";
  const P = cartesDuMasque(c, mask), vif = P.some((x) => x.k[VIF]! > 0) ? 1 : 0;
  return placesDeLaPose(P) > c.limite + vif ? `${c.limite + vif} places au plus cette manche.` : null;
}

/* ---------- Le score ---------- */

/** Le multiplicateur du familier des légendes, en centièmes, quand on a moins de territoire que l'autre. */
export const foisDuFamilier = (c: Camp, a: Camp): number => (c.comp === LEGENDES && c.vie < a.vie ? c.compN : 100);
/** Dos au mur : seulement avec la doctrine du dernier carré depuis les règles lisibles (100 de territoire ou moins, et derrière). */
export const dosAuMur = (c: Camp, a: Camp): boolean => c.doctrine === DERNIER_CARRE && c.vie <= V3.dernierCarre && c.vie < a.vie;
/** Ce que le camp multiplie à tout score, en centièmes : son familier des légendes, puis fois 1,5 dos au mur. */
export function foisDuCamp(c: Camp, a: Camp): number {
  let f = foisDuFamilier(c, a);
  if (dosAuMur(c, a)) f = Math.floor((f * R.foisDosAuMur) / 100);
  if (c.souffle) f = Math.floor((f * c.souffle) / 100);
  if (c.chefCetteManche && c.chef === DRAGON) f *= 2;
  return f;
}
/** Ce que le camp multiplie à une pose de `n` cartes : son multiplicateur, et la meute du loup (fois 0,2 par carte). */
export const foisDuCampPose = (c: Camp, a: Camp, n: number): number =>
  c.chefCetteManche && c.chef === LOUP ? Math.floor((foisDuCamp(c, a) * (100 + V3.loup * n)) / 100) : foisDuCamp(c, a);
/** La force en plus d'une pose qui fait un assaut groupé (familier de la forêt). */
export const assautDuFamilier = (c: Camp): number => (c.comp === FORET ? c.compN : 0);
/** Les multiplicateurs des combinaisons, en centièmes : ceux de la règle, une fois de plus aux assauts groupés pendant l'assaut général. */
export function multiplicateursDe(c: Camp): number[] {
  const M = R.fois.slice();
  if (c.front === ASSAUT_GENERAL) {
    M[1]! += 100;
    M[2]! += 100;
  }
  if (c.doctrine === BATISSEUR) M[4] = V3.batisseur;
  if (c.chefCetteManche && c.chef === SANGLIER) {
    M[1]! += 200;
    M[2]! += 200;
  }
  return M;
}
/** Les cartes d'une pose par emplacement. */
export function parEmplacement(P: readonly CarteDeLaMain[]): number[] {
  const n = [0, 0, 0, 0, 0];
  for (const x of P) n[x.slot]! += x.genre === NAVIRE && x.effet !== PIEGE ? 2 : 1;
  return n;
}
/** La combinaison d'une pose (rang dans `COMBINAISONS`). */
export function combinaisonDe(P: readonly CarteDeLaMain[], c: Camp): number {
  const fc = new Array<number>(NOMBRE_DE_FAMILLES).fill(0), fs = fc.slice(), pieces = fc.slice();
  for (const x of P) {
    if (x.fam < 0) continue;
    fc[x.fam]!++;
    fs[x.fam]! |= 1 << x.slot;
    pieces[x.fam] = x.pieces;
  }
  let dist = 0, maxc = 0;
  for (const v of parEmplacement(P)) if (v) { dist++; if (v > maxc) maxc = v; }
  const M = multiplicateursDe(c);
  let lab = 0, mult = M[0]!;
  if (maxc >= 3 && M[2]! >= mult) { lab = 2; mult = M[2]!; } else if (maxc === 2 && M[1]! >= mult) { lab = 1; mult = M[1]!; }
  for (let f = 0; f < NOMBRE_DE_FAMILLES; f++) {
    if (!fc[f]) continue;
    const jokers = P.filter((x) => x.effet !== PIEGE && x.genre === PORT && x.fam !== f).length;
    const assez = c.doctrine === DIPLOMATE ? fc[f]! >= R.portMin : fc[f]! >= R.portMin && fc[f]! + jokers >= pieces[f]!;
    if (assez && M[3]! >= mult) { lab = 3; mult = M[3]!; }
    if (fs[f] === 31 && M[5]! >= mult) { lab = 5; mult = M[5]!; }
  }
  return dist === 5 && M[4]! > mult ? 4 : lab;
}

/**
 * Si la condition `cond` (rang dans `CONDITIONS`) tient pour la carte `x` de la pose `P`, de combinaison `lab` et de cartes
 * par emplacement `parSlot`.
 */
export function conditionTenue(cond: number, x: CarteDeLaMain, P: readonly CarteDeLaMain[], parSlot: readonly number[], lab: number, c: Camp, a: Camp): boolean {
  switch (cond) {
    case 0: return lab === 1 || lab === 2;
    case 1: return c.vie < a.vie;
    case 2: return c.vie > a.vie;
    case 3: return parSlot[x.slot]! >= 2;
    case 4: return parSlot[x.slot] === 1;
    case 5: return P.length <= 3;
    case 6: return P.length >= 5;
    case 7: return P.length === 4;
    case 8: return c.issue > 0;
    case 9: return c.issue < 0;
    case 10: return c.num >= 6;
    case 11: return c.num <= 3;
    case 12: return c.num % 2 === 1;
    case 13: return c.num % 2 === 0;
    default: throw new Error("condition inconnue");
  }
}
/** L'effet d'une carte posée : son multiplicateur (en centièmes, 100 pour un piège), s'il est monté, sa force en plus, son genre et sa sorte. */
export interface EffetPose {
  fois: number;
  double: boolean;
  piege: boolean;
  plus: number;
  genre: number;
  sorte: number;
}
/** L'effet de chaque carte d'une pose de combinaison `lab`, dans l'ordre de la pose (version 3 : les genres, le grand coup du chef). */
export function effetsDeLaPose(P: readonly CarteDeLaMain[], c: Camp, a: Camp, lab: number): EffetPose[] {
  const parSlot = parEmplacement(P), out: EffetPose[] = [];
  const nBase = P.filter((x) => x.rar === 0).length;
  P.forEach((x, k) => {
    if (x.effet === PIEGE) return void out.push({ fois: 100, double: false, piege: true, plus: 0, genre: 0, sorte: x.sorte });
    const r = x.rarE, T = R.foisToujours[r]!, S = R.foisSousCondition[r]!;
    let fois = T, double = false;
    switch (x.genre) {
      case CLASSIQUE: double = conditionTenue(x.effet, x, P, parSlot, lab, c, a); fois = double ? S : T; break;
      case CHAINE: { const n = P.slice(0, k).filter((y) => x.fam >= 0 && y.fam === x.fam).length; fois = T + V3.pasChaine[r]! * n; double = n > 0; break; }
      case ECHO: { const g = out[k - 1]; if (g && !g.piege) { fois = g.fois; double = true; } break; }
      case MONTEE: { const n = Math.min(V3.monteeMax, c.poseesId[x.id] ?? 0); fois = T + V3.pasMontee[r]! * n; double = n > 0; break; }
      case USINE: fois = T + V3.pasUsine * nBase; double = nBase > 0; break;
      case PARI: fois = S + V3.pariPlus; double = true; break;
      case REVANCHE: { const n = Math.min(V3.revancheMax, c.serieP); fois = T + V3.pasRevanche * n; double = n > 0; break; }
      case HOMME_DU_FRONT: double = c.front === x.frontDuGenre; fois = double ? 2 * S - 100 : T; break;
    }
    out.push({ fois, double, piege: false, plus: R.forceDeLEffet[x.rar]!, genre: x.genre, sorte: -1 });
  });
  if (c.chefCetteManche && c.chef === GRAND_COUP) {
    let j = -1;
    out.forEach((e, i) => { if (!e.piege && (j < 0 || e.fois > out[j]!.fois)) j = i; });
    if (j >= 0) { const f = out[j]!.fois; out[j] = { ...out[j]!, fois: Math.floor((Math.floor((f * f) / 100) * f) / 100), double: true }; }
  }
  return out;
}
/** Le multiplicateur des cartes d'une pose, en centièmes : chacun à son tour, arrondi vers le bas à chaque fois. */
export const foisDesCartes = (E: readonly EffetPose[]): number => E.reduce((f, e) => Math.floor((f * e.fois) / 100), 100);
/** Le score arrondi vers le bas : la force, fois le multiplicateur, fois celui du camp, en centièmes. */
const arrondi = (force: number, mult: number, fois: number): number => Math.floor((Math.max(0, force) * mult * fois) / 10000);
/** La force d'une pose : 10 par carte, la force d'avance, le familier de la forêt pour un assaut groupé, la force des effets. */
const forceDeLaPose = (P: readonly CarteDeLaMain[], c: Camp, E: readonly EffetPose[]): number =>
  c.elan + R.force * P.length + (Math.max(...parEmplacement(P)) >= 2 ? assautDuFamilier(c) : 0) + E.reduce((s, e) => s + e.plus, 0);

/**
 * Le score d'une pose et sa combinaison (rang dans `COMBINAISONS`) : la force, fois le multiplicateur de la combinaison,
 * fois celui du camp (arrondi vers le bas), puis fois celui des cartes (arrondi vers le bas). Une pose vide vaut 0.
 */
export function scoreDe(P: readonly CarteDeLaMain[], c: Camp, a: Camp): [number, number] {
  if (!P.length) return [0, 0];
  const lab = combinaisonDe(P, c), E = effetsDeLaPose(P, c, a, lab);
  return [Math.floor((arrondi(forceDeLaPose(P, c, E), multiplicateursDe(c)[lab]!, foisDuCampPose(c, a, P.length)) * foisDesCartes(E)) / 100), lab];
}

/** La famille de l'alliance que fait une pose (celle qui deviendrait active), ou -1. */
export function allianceDe(P: readonly CarteDeLaMain[], c: Camp): number {
  const fc = new Array<number>(NOMBRE_DE_FAMILLES).fill(0), pf = fc.slice();
  let W = 0, fNew = -1;
  for (const x of P) {
    if (x.fam >= 0) fc[x.fam]!++;
    if (x.k[ARDEUR]! > 0) { W++; if (x.fam >= 0) pf[x.fam]!++; }
  }
  for (const x of P) {
    const f = x.fam;
    if (f < 0 || fc[f]! < R.portMin || fc[f]! + W - pf[f]! < x.pieces) continue;
    if (fNew < 0 || fc[f]! > fc[fNew]! || (fc[f] === fc[fNew] && f === c.pan)) fNew = f;
  }
  return fNew;
}

/** Le détail d'un score, pour l'écran : la force de chaque carte et ses parts, ce qui s'ajoute, les multiplicateurs. */
export interface DetailDuScore {
  forces: { force: number; parts: { quoi: string; n: number }[] }[];
  extras: { quoi: string; n: number }[];
  somme: number;
  /** Le multiplicateur de la combinaison et celui du camp (familier des légendes, dos au mur), en centièmes. */
  mult: number;
  fois: number;
  /** Le multiplicateur des cartes, en centièmes, et l'effet de chacune. */
  foisCartes: number;
  effets: EffetPose[];
  combinaison: number;
  score: number;
  alliance: number;
}
export function detailDuScore(P: readonly CarteDeLaMain[], c: Camp, a: Camp): DetailDuScore {
  const extras: { quoi: string; n: number }[] = [];
  const ajoute = (quoi: string, n: number): void => void (n && extras.push({ quoi, n }));
  const combinaison = combinaisonDe(P, c), effets = effetsDeLaPose(P, c, a, combinaison);
  ajoute("offensive", c.elan);
  const forces = P.map((_, i) => {
    const parts: { quoi: string; n: number }[] = [{ quoi: "base", n: R.force }];
    if (effets[i]!.plus) parts.push({ quoi: "effet", n: effets[i]!.plus });
    return { force: parts.reduce((s, p) => s + p.n, 0), parts };
  });
  if (Math.max(...parEmplacement(P)) >= 2) ajoute("familier", assautDuFamilier(c));
  const somme = forces.reduce((s, f) => s + f.force, 0) + extras.reduce((s, e) => s + e.n, 0);
  const mult = multiplicateursDe(c)[combinaison]!, fois = foisDuCampPose(c, a, P.length), foisCartes = foisDesCartes(effets);
  const score = P.length ? Math.floor((arrondi(somme, mult, fois) * foisCartes) / 100) : 0;
  if (score !== scoreDe(P, c, a)[0]) throw new Error("détail du score faux");
  return { forces, extras, somme, mult, fois, foisCartes, effets, combinaison, score, alliance: allianceDe(P, c) };
}

/* ---------- La machine ---------- */

/** La force de chaque carte de la main, pour la réserve de l'économe : 10 pour toutes depuis la version 2. */
const forcesDeLaMain = (c: Camp): number[] => c.main.map(() => R.force);

/**
 * La meilleure pose (son masque) parmi toutes celles de la main, hors des cartes de `interdit` : la plus grosse valeur (le
 * score, plus 60 centièmes du score par piège posé, que la machine compte voler), puis le moins de places, puis le plus
 * petit masque. Rend 0 si aucune pose n'est permise.
 */
export function meilleurePose(c: Camp, a: Camp, interdit: number): number {
  const n = c.main.length;
  if (!n) return 0;
  if (n > 10) throw new Error("main trop grande");
  let best = -1, bestMask = 0, bestCnt = 99;
  for (let m = 1; m < 1 << n; m++) {
    if (m & interdit) continue;
    const P = cartesDuMasque(c, m), cnt = placesDeLaPose(P);
    if (cnt > c.limite + (P.some((x) => x.k[VIF]! > 0) ? 1 : 0)) continue;
    const sc = scoreDe(P, c, a)[0];
    const v = sc + Math.floor((sc * P.reduce((n, x) => n + (x.effet === PIEGE ? V3.valeurs[x.sorte] ?? R.valeurDUnPiege : 0), 0)) / 100);
    if (v > best || (v === best && cnt < bestCnt)) { best = v; bestMask = m; bestCnt = cnt; }
  }
  return bestMask;
}

/** L'armée que l'économe garde en réserve : 4 emplacements d'une même famille, sinon 4 emplacements ; 0 : aucune. */
function reserveDeLEconome(c: Camp, ft: readonly number[]): number {
  const main = c.main.map((p) => carte(c, p));
  const meilleurePar = (garder: (x: CarteDeLaMain) => boolean): number => {
    const idx = [-1, -1, -1, -1, -1];
    main.forEach((x, i) => {
      if (garder(x) && (idx[x.slot]! < 0 || ft[i]! > ft[idx[x.slot]!]!)) idx[x.slot] = i;
    });
    return idx.filter((i) => i >= 0).length === 4 ? idx.reduce((m, i) => (i >= 0 ? m | (1 << i) : m), 0) : 0;
  };
  const familles: number[] = [];
  for (const x of main) if (x.fam >= 0 && !familles.includes(x.fam)) familles.push(x.fam);
  for (const f of familles) {
    const m = meilleurePar((x) => x.fam === f);
    if (m) return m;
  }
  return meilleurePar(() => true);
}

/** La pose de la machine (son masque sur la main). */
export function choisir(c: Camp, a: Camp, h: Hasard): number {
  const n = c.main.length;
  if (!n) return 0;
  if (c.machine === HASARD) {
    const idx = melanger(c.main.map((_, i) => i), h);
    let k = 1 + entier(h, Math.min(n, c.limite));
    for (;;) {
      let cout = 0, vif = 0;
      for (let i = 0; i < k; i++) {
        const x = carte(c, c.main[idx[i]!]!);
        cout += 1 + x.k[LOURD]!;
        if (x.k[VIF]! > 0) vif = 1;
      }
      if (cout <= c.limite + vif || k === 1) break;
      k--;
    }
    let m = 0;
    for (let i = 0; i < k; i++) m |= 1 << idx[i]!;
    return m;
  }
  if (c.machine === ECONOME && c.vie > R.reserveEconome) {
    const res = reserveDeLEconome(c, forcesDeLaMain(c));
    if (res && res !== (1 << n) - 1) {
      const m = meilleurePose(c, a, res);
      if (m) return m;
    }
  }
  return meilleurePose(c, a, 0);
}

/**
 * La défausse de la machine (son masque, 0 : elle ne jette rien). Elle garde sa meilleure pose ; si ce n'est ni une armée
 * complète ni une bombe H, elle jette (3 au plus) les cartes hors de cette pose dont l'emplacement y est déjà et qui n'ont
 * pas une autre carte de leur famille en main.
 */
export function choisirDefausse(c: Camp, a: Camp): number {
  if (c.defausses <= 0 || !c.main.length || c.machine === HASARD) return 0;
  const best = meilleurePose(c, a, 0);
  const P = cartesDuMasque(c, best);
  if (scoreDe(P, c, a)[1] >= 4) return 0;
  const dans = new Set(P.map((x) => x.slot)), main = c.main.map((p) => carte(c, p));
  const fam = new Array<number>(NOMBRE_DE_FAMILLES).fill(0);
  for (const x of main) if (x.fam >= 0) fam[x.fam]!++;
  let m = 0, k = 0;
  main.forEach((x, i) => {
    if (k >= R.defausseMax || best & (1 << i)) return;
    if (dans.has(x.slot) && !(x.fam >= 0 && fam[x.fam]! >= 2)) { m |= 1 << i; k++; }
  });
  return m;
}

/* ---------- La manche ---------- */

export interface Mouvement {
  camp: number;
  n: number;
  cause: string;
}
/** Un piège de la manche : qui l'a posé, sa place dans la pose (-1 : renvoyé, armé d'avant ou chef), sa sorte, ce qu'il a fait. */
export interface Piege {
  camp: number;
  k: number;
  /** La carte visée dans la pose d'en face (-1 : aucune) et son multiplicateur, en centièmes. */
  carte: number;
  fois: number;
  sorte: number;
  /**
   * prend : il a pris ; vide : rien à prendre ; leurre, sam, bouclier, chef : arrêté par le leurre, le SAM (qui le renvoie),
   * le bouclier ou le chef d'en face ; arme : un piège armé posé ; saute : le champ de mines a sauté ; explose, desamorce :
   * le silo.
   */
  issue: string;
  /** Les scores juste après lui. */
  apres: [number, number];
  renvoi?: boolean;
  armee?: boolean;
  chef?: boolean;
  carte2?: number;
  fois2?: number;
  de?: number;
  vers?: number;
}
export interface Rapport {
  num: number;
  front: number;
  poses: [number[], number[]];
  scores: [number, number];
  combinaisons: [number, number];
  gagnant: number;
  melee: boolean;
  diff: number;
  defense: number;
  perce: number;
  degats: number;
  mirv: boolean;
  mouvements: Mouvement[];
  vieAvant: [number, number];
  vieApres: [number, number];
  alliances: { camp: number; fam: number }[];
  usure: [number, number];
  farces: [boolean, boolean];
  chances: [number[], number[]];
  pieges: Piege[];
  fini: Fin | null;
  /** Version 3 : les scores avant les pièges, les chefs joués, les cartes prises au débarquement (camp qui prend, place dans la pose d'en face), les pièges armés qui attendent. */
  avantPieges: [number, number];
  chefs: [boolean, boolean];
  otages: { camp: number; j: number }[];
  armes: [number, number];
}

/**
 * La manche jouée (version 3). L'ordre : les scores, la farce des Drôles, les pièges (ceux qui défendent d'abord : chef,
 * leurre, SAM qui renvoie, bouclier ; puis ceux du camp 0, puis ceux du camp 1, renvois compris), les pièges armés (champ de
 * mines, silo), la mêlée ou le gagnant, son coup (capitale, bombardier, éruption), le pillage, le retour de flamme, le
 * ravitaillement, le pari, le silo, les chefs qui soignent, la mêlée, l'usure, le revenant.
 */
export function resoudre(G: Duel, masks: readonly [number, number]): Rapport {
  if (G.fini) throw new Error("duel fini");
  const camps = G.camps, num = G.num, h = G.hasard, front = camps[0].front;
  const vieAvant: [number, number] = [camps[0].vie, camps[1].vie];
  const poses: [number[], number[]] = [[], []], P: [CarteDeLaMain[], CarteDeLaMain[]] = [[], []];
  camps.forEach((c, i) => {
    const garde: number[] = [];
    c.main.forEach((p, j) => (masks[i]! & (1 << j) ? poses[i]! : garde).push(p));
    c.main = garde;
    P[i] = poses[i]!.map((p) => carte(c, p));
  });
  const chefs: [boolean, boolean] = [!!camps[0].chefCetteManche, !!camps[1].chefCetteManche];
  const sl = [scoreDe(P[0], camps[0], camps[1]), scoreDe(P[1], camps[1], camps[0])] as const;
  const s: [number, number] = [sl[0][0], sl[1][0]];
  const farces: [boolean, boolean] = [false, false];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    if (c.comp === DROLES && P[i]!.length && chance(h, c.compN)) { s[i]! *= 2; farces[i] = true; }
  }
  const avantPieges: [number, number] = [s[0], s[1]];
  const E = [effetsDeLaPose(P[0], camps[0], camps[1], sl[0][1]), effetsDeLaPose(P[1], camps[1], camps[0], sl[1][1])];
  const M = [multiplicateursDe(camps[0]), multiplicateursDe(camps[1])];
  const pris = [new Set<number>(), new Set<number>()], pieges: Piege[] = [];
  const note = (camp: number, k: number, sorte: number, issue: string, x: Partial<Piege> = {}): void =>
    void pieges.push({ camp, k, carte: -1, fois: 100, sorte, issue, apres: [s[0], s[1]], ...x });
  const estPiege = (x: CarteDeLaMain, sorte: number): boolean => x.effet === PIEGE && x.sorte === sorte;
  // Le grand gel : les multiplicateurs d'en face ne comptent qu'à moitié cette manche.
  for (let i = 0; i < 2; i++) {
    if (!chefs[i] || camps[i]!.chef !== GIVRE) continue;
    const o = 1 - i;
    E[o] = E[o]!.map((e) => {
      if (e.piege || e.fois <= 100) return e;
      const hh = 100 + Math.floor((e.fois - 100) / 2);
      s[o] = Math.floor((s[o]! * hh) / e.fois);
      return { ...e, fois: hh };
    });
    note(i, -1, -2, "gel", { chef: true });
  }
  const protege = [0, 1].map((o) => {
    const c = camps[o]!;
    return c.automate > 0 || (chefs[o]! && (c.chef === CONTRE_ESPION || c.chef === AUTOMATE));
  });
  const leurre = [0, 1].map((i) => P[i]!.some((x) => estPiege(x, LEURRE)));
  const sams = [0, 1].map((i) => P[i]!.filter((x) => estPiege(x, SAM)).length);
  const boucliers = [0, 1].map((i) => P[i]!.filter((x) => x.effet !== PIEGE && x.genre === BOUCLIER).length);
  const effectifs: { camp: number; k: number; sorte: number; renvoi: boolean; slot: number; chef?: boolean; comme?: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const o = 1 - i;
    let samO = sams[o]!, boucO = boucliers[o]!;
    P[i]!.forEach((x, k) => {
      if (x.effet !== PIEGE || ARMEES.includes(x.sorte) || DEFENSES.includes(x.sorte)) return;
      if (protege[o]) return note(i, k, x.sorte, "chef");
      if (leurre[o]) return note(i, k, x.sorte, "leurre");
      if (samO > 0) {
        samO--;
        note(i, k, x.sorte, "sam");
        effectifs.push({ camp: o, k: -1, sorte: x.sorte, renvoi: true, slot: x.slot });
        return;
      }
      if (boucO > 0) { boucO--; return note(i, k, x.sorte, "bouclier"); }
      effectifs.push({ camp: i, k, sorte: x.sorte, renvoi: false, slot: x.slot });
    });
    if (chefs[i] && camps[i]!.chef === VISITEUR) {
      effectifs.push({ camp: i, k: -1, sorte: CORSAIRE, renvoi: false, slot: -1, chef: true });
      effectifs.push({ camp: i, k: -1, sorte: CORSAIRE, renvoi: false, slot: -1, chef: true });
    }
  }
  // Un leurre qui n'a rien à arrêter vole comme un corsaire.
  for (let i = 0; i < 2; i++) {
    const o = 1 - i;
    const attaques = P[o]!.filter((x) => x.effet === PIEGE && !ARMEES.includes(x.sorte) && !DEFENSES.includes(x.sorte)).length;
    if (attaques) continue;
    P[i]!.forEach((x, k) => {
      if (!estPiege(x, LEURRE)) return;
      if (protege[o]) return note(i, k, x.sorte, "chef");
      effectifs.push({ camp: i, k, sorte: CORSAIRE, renvoi: false, slot: x.slot, comme: x.sorte });
    });
  }
  effectifs.sort((x, y) => x.camp - y.camp);
  const retour = [false, false];
  const debarques: { camp: number; o: number; j: number }[] = [];
  const plusFort = (f: number, i: number): number => (camps[i]!.doctrine === PIRATE ? 100 + Math.floor(((f - 100) * V3.pirate) / 100) : f);
  const viser = (o: number, garder?: (j: number) => boolean): [number, number] => {
    let j = -1, f = 100;
    E[o]!.forEach((e, jj) => {
      if (!pris[o]!.has(jj) && e.fois > f && (!garder || garder(jj))) { f = e.fois; j = jj; }
    });
    return [j, f];
  };
  for (const t of effectifs) {
    const i = t.camp, o = 1 - i, base = { renvoi: t.renvoi, ...(t.chef ? { chef: true } : {}) };
    const sorteNotee = t.comme ?? t.sorte;
    const vole = (j: number, f: number, gain: number): void => {
      pris[o]!.add(j);
      s[o] = Math.floor((s[o]! * 100) / f);
      s[i] = Math.floor((s[i]! * gain) / 100);
    };
    switch (t.sorte) {
      case CORSAIRE: {
        const [j, f] = viser(o);
        if (j < 0) { note(i, t.k, sorteNotee, "vide", base); break; }
        const g = plusFort(f, i);
        pris[o]!.add(j);
        s[o] = Math.floor((s[o]! * 100) / g);
        s[i] = Math.floor((s[i]! * g) / 100);
        note(i, t.k, sorteNotee, "prend", { ...base, carte: j, fois: g });
        break;
      }
      case EMBARGO: {
        const [j, f] = viser(o);
        if (j < 0) { note(i, t.k, t.sorte, "vide", base); break; }
        vole(j, f, plusFort(f, i));
        for (let [jj, ff] = viser(o); jj >= 0; [jj, ff] = viser(o)) { const hh = 100 + Math.floor((ff - 100) / 2); pris[o]!.add(jj); s[o] = Math.floor((s[o]! * hh) / ff); }
        note(i, t.k, t.sorte, "prend", { ...base, carte: j, fois: f });
        break;
      }
      case MIROIR: {
        const [j, f] = viser(o);
        if (j < 0) { note(i, t.k, t.sorte, "vide", base); break; }
        const g = plusFort(f, i);
        s[i] = Math.floor((Math.floor((s[i]! * g) / 100) * g) / 100);
        note(i, t.k, t.sorte, "prend", { ...base, carte: j, fois: g });
        break;
      }
      case CIBLE: {
        let [j, f] = viser(o, (jj) => P[o]![jj]!.slot === t.slot);
        const trouve = j >= 0;
        if (!trouve) [j, f] = viser(o);
        if (j < 0) { note(i, t.k, t.sorte, "vide", base); break; }
        const g = plusFort(trouve ? 100 + Math.floor(((f - 100) * V3.unEtDemi) / 100) : f, i);
        vole(j, f, g);
        note(i, t.k, t.sorte, "prend", { ...base, carte: j, fois: g });
        break;
      }
      case BLOCUS: {
        camps[o]!.sansDefausse = true;
        const [j, f] = viser(o);
        if (j >= 0) vole(j, f, plusFort(f, i));
        note(i, t.k, t.sorte, "prend", { ...base, carte: j, fois: j >= 0 ? f : 100 });
        break;
      }
      case DEBARQUEMENT: {
        const [j, f] = viser(o);
        if (j < 0) { note(i, t.k, t.sorte, "vide", base); break; }
        const F = forceDeLaPose(P[o]!, camps[o]!, E[o]!), fc = R.force + E[o]![j]!.plus;
        vole(j, f, plusFort(f, i));
        if (F > 0) s[o] = Math.floor((s[o]! * Math.max(0, F - fc)) / F);
        debarques.push({ camp: i, o, j });
        note(i, t.k, t.sorte, "prend", { ...base, carte: j, fois: f });
        break;
      }
      case TRAHISON: {
        const [j, f] = viser(o);
        if (j < 0) { note(i, t.k, t.sorte, "vide", base); break; }
        pris[o]!.add(j);
        s[o] = Math.floor((Math.floor((s[o]! * 100) / f) * 100) / f);
        note(i, t.k, t.sorte, "prend", { ...base, carte: j, fois: f });
        break;
      }
      case MIRV: {
        const [j, f] = viser(o);
        if (j < 0) { note(i, t.k, t.sorte, "vide", base); break; }
        const g = plusFort(f, i);
        vole(j, f, g);
        const [j2, f2] = viser(o);
        let g2 = 100;
        if (j2 >= 0) { g2 = plusFort(100 + Math.floor((f2 - 100) / 2), i); vole(j2, g2, g2); }
        note(i, t.k, t.sorte, "prend", { ...base, carte: j, fois: g, carte2: j2, fois2: g2 });
        break;
      }
      case RETOUR:
        retour[o] = true;
        note(i, t.k, t.sorte, "prend", base);
        break;
    }
  }
  // Les pièges armés : ceux de la manche rejoignent la planche, puis chacun regarde s'il se déclenche.
  const surLaPlanche: [Set<number>, Set<number>] = [new Set(), new Set()];
  const siloCoups: number[] = [];
  for (let i = 0; i < 2; i++) {
    P[i]!.forEach((x, k) => {
      if (x.effet === PIEGE && ARMEES.includes(x.sorte)) {
        camps[i]!.armes.push({ place: poses[i]![k]!, sorte: x.sorte, depuis: num });
        surLaPlanche[i]!.add(poses[i]![k]!);
        note(i, k, x.sorte, "arme", { armee: true });
      }
    });
  }
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!, o = 1 - i, reste: Camp["armes"] = [];
    for (const ar of c.armes) {
      const k = poses[i]!.indexOf(ar.place);
      if (ar.sorte === SILO) {
        if (sams[o]! > 0 || leurre[o]) { c.defausse.push(ar.place); note(i, k, SILO, "desamorce", { armee: true }); continue; }
        if (num >= ar.depuis + V3.siloManches) { siloCoups.push(o); c.defausse.push(ar.place); note(i, k, SILO, "explose", { armee: true }); continue; }
      } else if (ar.sorte === MINES) {
        const lab = sl[o]![1];
        if (lab > 0 && !protege[o] && !leurre[o]) {
          const bas = 0;
          s[o] = Math.floor((s[o]! * M[o]![bas]!) / M[o]![lab]!);
          c.defausse.push(ar.place);
          note(i, k, MINES, "saute", { armee: true, de: lab, vers: bas });
          continue;
        }
      }
      reste.push(ar);
    }
    c.armes = reste;
  }
  // La main lisible : plus de mêlée ; le plus gros score gagne, même de peu (son coup est alors petit). Le rapport garde le
  // champ, toujours faux, pour les manches jouées avant.
  const melee = false;
  const w: number = melee ? -1 : s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1;
  const d = [0, 0];
  const mouvements: Mouvement[] = [];
  const bouge = (camp: number, n: number, cause: string): void => {
    if (n < 0 && chefs[camp] && camps[camp]!.chef === SQUELETTE) { mouvements.push({ camp, n: 0, cause: "revenant" }); return; }
    if (n) { d[camp]! += n; mouvements.push({ camp, n, cause }); }
  };
  const nGenre = (i: number, g: number): number => P[i]!.filter((x) => x.effet !== PIEGE && x.genre === g).length;
  let diff = 0, degats = 0;
  if (w >= 0) {
    const l = 1 - w, armes = P[w]!.filter((x) => x.slot === ARME).length;
    diff = s[w]! - s[l]!;
    let coup = Math.min(R.plafond, R.coupDeLaCombinaison[sl[w]![1]]! + Math.floor((R.coupDeLEcart * diff) / s[w]!));
    coup = coup * (front === GUERRE_TOTALE ? 2 : 1) + (front === BOMBARDEMENT ? R.bombardement * armes : 0);
    coup += V3.capitale * nGenre(w, CAPITALE);
    if (camps[w]!.doctrine === BOMBARDIER) coup += V3.bombardier * armes;
    if (chefs[w] && camps[w]!.chef === MAGMA) coup *= 2;
    degats = coup;
    bouge(l, -degats, "coup");
    if (front === PILLAGE) bouge(w, Math.floor(degats / 2), "pillage");
    if (retour[w]) bouge(w, -degats, "retour");
    bouge(w, V3.ravitaillement * nGenre(w, RAVITAILLEMENT), "ravitaillement");
  }
  for (let i = 0; i < 2; i++) if (w === 1 - i) bouge(i, -V3.pariPerte * nGenre(i, PARI), "pari");
  for (const o of siloCoups) bouge(o, -V3.silo, "silo");
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    if (!chefs[i]) continue;
    if (c.chef === LEZARD) bouge(i, V3.lezard, "chef");
    if (c.chef === AXOLOTL) bouge(i, Math.min(V3.axolotlMax, c.perte), "chef");
  }
  if (melee) for (let i = 0; i < 2; i++) bouge(i, -Math.floor(R.coupDeLaCombinaison[sl[1 - i]![1]]! / 2), "melee");
  const usure: [number, number] = [0, 0];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    if (num >= R.usureDebut) {
      usure[i] = R.usurePas * (num - R.usureDebut + 1);
      bouge(i, -usure[i]!, "usure");
    }
    c.elanP = w === i && c.comp === CIEL ? c.compN : 0;
  }
  // Ce qui va à la défausse : la pose, sans les pièges armés ni les cartes prises ; les otages d'avant rentrent chez eux,
  // d'où qu'ils soient (pose, main, défausse, pioche).
  const aLaDefausse = poses.map((p, i) => p.filter((x) => !surLaPlanche[i]!.has(x)));
  const rentres: [Set<number>, Set<number>] = [new Set(), new Set()];
  const sans = (a: number[], p: number): number[] => a.filter((x) => x !== p);
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!, o = 1 - i, restent: Camp["otages"] = [];
    for (const ot of c.otages) {
      if (ot.depuis >= num) { restent.push(ot); continue; }
      aLaDefausse[i] = sans(aLaDefausse[i]!, ot.place);
      c.main = sans(c.main, ot.place);
      c.defausse = sans(c.defausse, ot.place);
      c.pioche = sans(c.pioche, ot.place);
      rentres[i]!.add(ot.place);
      camps[o]!.defausse.push(ot.origine);
    }
    c.otages = restent;
  }
  const otages: { camp: number; j: number }[] = [];
  for (const db of debarques) {
    const origine = poses[db.o]![db.j]!, pris_ = camps[db.camp]!;
    // Une carte prise qui vient de rentrer chez elle ne repart pas.
    if (rentres[db.o]!.has(origine)) continue;
    aLaDefausse[db.o] = sans(aLaDefausse[db.o]!, origine);
    if (pris_.main.length >= 6) { camps[db.o]!.defausse.push(origine); continue; }
    (pris_.paquet as CarteDeLaMain[]).push(camps[db.o]!.paquet[origine]!);
    const place = pris_.paquet.length - 1;
    pris_.main.push(place);
    pris_.otages.push({ place, origine, depuis: num });
    pris_.piocheMoins++;
    otages.push({ camp: db.camp, j: db.j });
  }
  const alliances: { camp: number; fam: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    c.vie = Math.min(c.vieMax, c.vie + d[i]!);
    const fNew = allianceDe(P[i]!, c);
    if (fNew >= 0 && fNew !== c.pan) {
      c.pan = fNew;
      alliances.push({ camp: i, fam: fNew });
    }
    c.defausse.push(...aLaDefausse[i]!);
    c.perte = Math.max(0, vieAvant[i]! - c.vie);
    c.issue = w === i ? 1 : w === 1 - i ? -1 : 0;
    for (const x of P[i]!) c.poseesId[x.id] = (c.poseesId[x.id] ?? 0) + 1;
    c.serieP = w === 1 - i ? c.serieP + 1 : w === i ? 0 : c.serieP;
    c.souffle = 0;
    if (chefs[i]) {
      c.chefFait = true;
      if (c.chef === AUTOMATE) c.automate = 2;
    }
    if (c.automate > 0) c.automate--;
    c.chefCetteManche = false;
  }
  const [a0, a1] = [camps[0].vie, camps[1].vie];
  if (a0 <= 0 || a1 <= 0 || num === R.manchesMax) G.fini = { gagnant: a0 > a1 ? 0 : a1 > a0 ? 1 : -1, manches: num };
  return {
    num, front, poses, scores: s, combinaisons: [sl[0][1], sl[1][1]], gagnant: w, melee, diff, defense: 0, perce: 0, degats,
    mirv: false, mouvements, vieAvant, vieApres: [a0, a1], alliances, usure, farces, chances: [[], []], pieges, fini: G.fini,
    avantPieges, chefs, otages, armes: [camps[0].armes.length, camps[1].armes.length],
  };
}

/** Ce qu'une manche entre deux machines a joué : les défausses, les poses et le rapport. */
export interface MancheJouee {
  defausses: [number, number];
  poses: [number, number];
  rapport: Rapport;
}
/** Un duel entier entre deux machines, manche après manche, comme le rejoue le serveur (`internal.main_duel_entier`). */
export function duelEntier(o: Parameters<typeof nouveauDuel>[0]): { duel: Duel; manches: MancheJouee[] } {
  const G = nouveauDuel(o), manches: MancheJouee[] = [];
  while (!G.fini) {
    debutDeManche(G);
    const defausses: [number, number] = [avantLaPose(G, 0), avantLaPose(G, 1)];
    const poses: [number, number] = [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)];
    manches.push({ defausses, poses, rapport: resoudre(G, poses) });
  }
  return { duel: G, manches };
}

/* ---------- Version 3 : le chef, la réserve, et ce que la machine en fait ---------- */

/** Le chef « Relance » : toute la main jetée (sauf les cartes prises en otage), 8 cartes piochées. Rend les places piochées. */
export function relancer(G: Duel, ci: number): number[] {
  const c = G.camps[ci]!;
  if (c.chef !== RELANCE || c.chefFait) throw new Error("pas de relance");
  const otages = new Set(c.otages.map((o) => o.place));
  const jetees = c.main.filter((p) => !otages.has(p));
  c.main = c.main.filter((p) => otages.has(p));
  const avant = c.main.length;
  piocher(c, jetees.length, G.hasard, remelangeurDu(G, ci));
  c.defausse.push(...jetees);
  c.chefFait = true;
  return c.main.slice(avant);
}
/** La réserve : une fois par duel, la carte `j` de la main contre la carte `k` de la réserve. Rend la place nouvelle. */
export function echangerReserve(G: Duel, ci: number, j: number, k: number): number {
  const c = G.camps[ci]!;
  if (c.reserveFaite) throw new Error("réserve déjà servie");
  const nouvelle = c.reserve[k], place = c.main[j];
  if (!nouvelle || place === undefined || c.otages.some((o) => o.place === place)) throw new Error("échange impossible");
  (c.paquet as CarteDeLaMain[]).push(nouvelle);
  const np = c.paquet.length - 1;
  c.reserve[k] = c.paquet[place]!;
  c.main[j] = np;
  c.reserveFaite = true;
  return np;
}
/** Si la machine joue son chef à cette manche (avant sa pose). */
export function veutSonChef(c: Camp, a: Camp): boolean {
  if (!c.chef || c.chefFait || c.chef === RELANCE || c.chef === CORBEAU) return false;
  const lab = scoreDe(cartesDuMasque(c, meilleurePose(c, a, 0)), c, a)[1];
  switch (c.chef) {
    case GRAND_COUP: case DRAGON: case LOUP: case MAGMA: return lab >= 2 || c.vie <= 100;
    case SANGLIER: return lab === 1 || lab === 2;
    case CONTRE_ESPION: case AUTOMATE: case VISITEUR: return c.vie <= 150;
    case LEZARD: return c.vie <= 120;
    case AXOLOTL: return c.perte >= 30;
    case GIVRE: return c.num >= 3;
    case SQUELETTE: return c.vie <= 90;
  }
  return false;
}
/** Si la machine relance sa main : dès la manche 2, quand sa meilleure pose ne fait aucune combinaison. */
export const veutRelancer = (c: Camp, a: Camp): boolean =>
  c.chef === RELANCE && !c.chefFait && c.num >= 2 && scoreDe(cartesDuMasque(c, meilleurePose(c, a, 0)), c, a)[1] === 0;
/** L'échange de réserve de la machine, à la première manche : sa carte la moins rare (hors piège) contre la plus rare de la réserve. */
export function echangeDeLaMachine(c: Camp): [number, number] | null {
  if (c.reserveFaite || !c.reserve.length) return null;
  let j = -1, k = -1;
  c.main.forEach((p, i) => {
    const x = c.paquet[p]!;
    if (x.effet !== PIEGE && (j < 0 || x.rarE < c.paquet[c.main[j]!]!.rarE)) j = i;
  });
  c.reserve.forEach((x, i) => {
    if (x.effet !== PIEGE && (k < 0 || x.rarE > c.reserve[k]!.rarE)) k = i;
  });
  return j >= 0 && k >= 0 && c.reserve[k]!.rarE > c.paquet[c.main[j]!]!.rarE ? [j, k] : null;
}
/** Ce que la machine fait avant sa pose : la réserve, la relance, la défausse, le chef. Rend le masque de sa défausse. */
export function avantLaPose(G: Duel, ci: number): number {
  const c = G.camps[ci]!, a = G.camps[1 - ci]!;
  const e = echangeDeLaMachine(c);
  if (e && G.num === 1) echangerReserve(G, ci, e[0], e[1]);
  if (veutRelancer(c, a)) relancer(G, ci);
  const m = choisirDefausse(c, a);
  if (m) defausser(G, ci, m);
  if (veutSonChef(c, a)) c.chefCetteManche = true;
  return m;
}
