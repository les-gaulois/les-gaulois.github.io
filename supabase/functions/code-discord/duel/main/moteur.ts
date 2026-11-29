/**
 * Le moteur de « La main de Gaulois », en entiers : le moteur de la maquette v21 (28 novembre 2026), réduit au réglage v21
 * et porté pour que le serveur le refasse au bit près (`internal.main_*`, migration 20261128002000_main_de_gaulois, comparée
 * à ce fichier par `tests/unit/main-parite.test.ts`), puis la version 2 des règles (29 novembre 2026, migration
 * 20261129010000_main_de_gaulois_v2 : l'effet de chaque carte, les pièges, les fronts, dos au mur, le coup selon l'écart et
 * la mêlée ; plus de mots-clés, de rôles ni de bonus de famille). Rien d'autre ne change que les nombres à virgule et le hasard :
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
  ARDEUR, ARME, ASSAUT_GENERAL, BOMBARDEMENT, CIEL, DROLES, FERME, FORET, FRONTS, GUERRE_TOTALE, LEGENDES, LOURD, MOBILISATION,
  NOMBRE_DE_FAMILLES, PETITE_TROUPE, PIEGE, PILLAGE, REGLES as R, VIF, chance, entier, hasardDe, melanger,
} from "./regles.ts";
import type { CarteDeLaMain, Hasard } from "./regles.ts";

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
    paquet, pioche: pioche ? memesPlaces(places, pioche) : melanger(places, h), main: [], defausse: [], vie: R.territoire, vieMax: R.territoire,
    elan: 0, elanP: 0, gelP: 0, saign: 0, basUses: 0, pan: -1, coupBonus: 0, fuseeFaite: false, limite: R.pose, machine,
    moins: 0, moinsP: 0, perte: 0, defausses: 0, comp: -1, compN: 0, num: 0, front: 0, issue: 0,
  };
}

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
}): Duel {
  const h = hasardDe(o.graine);
  const camps: [Camp, Camp] = [
    nouveauCamp(o.paquets[0], o.machines[0], h, o.pioches?.[0]),
    nouveauCamp(o.paquets[1], o.machines[1], h, o.pioches?.[1]),
  ];
  const G: Duel = { camps, num: 0, hasard: h, fini: null, ...(o.melangeur ? { melangeur: o.melangeur } : {}) };
  camps.forEach((c, ci) => piocher(c, R.main, h, remelangeurDu(G, ci)));
  o.familiers?.forEach((f, i) => f && poserFamilier(camps[i]!, f[0], f[1]));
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
  const num = ++G.num, front = G.hasard.graine % FRONTS.length;
  const pioches: [number[], number[]] = [[], []];
  for (const c of G.camps) {
    c.defausses = R.defausses;
    c.num = num;
    c.front = front;
  }
  if (num > 1) {
    G.camps.forEach((c, ci) => {
      const avant = c.main.length;
      piocher(c, Math.min(R.pioche, R.main - avant), G.hasard, remelangeurDu(G, ci));
      pioches[ci] = c.main.slice(avant);
      c.limite = Math.max(R.poseMin, R.pose - c.gelP);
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
/** Dos au mur : 60 de territoire ou moins, et derrière. */
export const dosAuMur = (c: Camp, a: Camp): boolean => c.vie <= R.dosAuMur && c.vie < a.vie;
/** Ce que le camp multiplie à tout score, en centièmes : son familier des légendes, puis fois 1,5 dos au mur. */
export function foisDuCamp(c: Camp, a: Camp): number {
  const f = foisDuFamilier(c, a);
  return dosAuMur(c, a) ? Math.floor((f * R.foisDosAuMur) / 100) : f;
}
/** La force en plus d'une pose qui fait un assaut groupé (familier de la forêt). */
export const assautDuFamilier = (c: Camp): number => (c.comp === FORET ? c.compN : 0);
/** Les multiplicateurs des combinaisons, en centièmes : ceux de la règle, une fois de plus aux assauts groupés pendant l'assaut général. */
export function multiplicateursDe(c: Camp): number[] {
  const M = R.fois.slice();
  if (c.front === ASSAUT_GENERAL) {
    M[1]! += 100;
    M[2]! += 100;
  }
  return M;
}
/** Les cartes d'une pose par emplacement. */
export function parEmplacement(P: readonly CarteDeLaMain[]): number[] {
  const n = [0, 0, 0, 0, 0];
  for (const x of P) n[x.slot]!++;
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
    if (fc[f]! >= R.portMin && fc[f]! >= pieces[f]! && M[3]! >= mult) { lab = 3; mult = M[3]!; }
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
/** L'effet d'une carte posée : son multiplicateur (en centièmes, 100 pour un piège), si sa condition tient, et sa force en plus. */
export interface EffetPose {
  fois: number;
  double: boolean;
  piege: boolean;
  plus: number;
}
/** L'effet de chaque carte d'une pose de combinaison `lab`, dans l'ordre de la pose. */
export function effetsDeLaPose(P: readonly CarteDeLaMain[], c: Camp, a: Camp, lab: number): EffetPose[] {
  const parSlot = parEmplacement(P);
  return P.map((x) => {
    if (x.effet === PIEGE) return { fois: 100, double: false, piege: true, plus: 0 };
    const double = conditionTenue(x.effet, x, P, parSlot, lab, c, a);
    return { fois: (double ? R.foisSousCondition : R.foisToujours)[x.rar]!, double, piege: false, plus: R.forceDeLEffet[x.rar]! };
  });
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
  return [Math.floor((arrondi(forceDeLaPose(P, c, E), multiplicateursDe(c)[lab]!, foisDuCamp(c, a)) * foisDesCartes(E)) / 100), lab];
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
  const mult = multiplicateursDe(c)[combinaison]!, fois = foisDuCamp(c, a), foisCartes = foisDesCartes(effets);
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
    const v = sc + Math.floor((sc * P.filter((x) => x.effet === PIEGE).length * R.valeurDUnPiege) / 100);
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
/** Un piège qui a pris : le camp qui l'a posé, sa place dans sa pose, la place de la carte volée dans la pose d'en face et son multiplicateur, en centièmes. */
export interface Piege {
  camp: number;
  k: number;
  carte: number;
  fois: number;
}
export interface Rapport {
  num: number;
  /** Le front de la manche (rang dans `FRONTS`). */
  front: number;
  /** Les deux poses, en places du paquet de chaque camp, dans l'ordre de la main. */
  poses: [number[], number[]];
  /** Les scores, après la farce des Drôles et les pièges. */
  scores: [number, number];
  combinaisons: [number, number];
  /** 0 ou 1 : le camp qui gagne la manche ; -1 : égalité ou mêlée. */
  gagnant: number;
  /** La mêlée : un écart d'un dixième du plus gros score ou moins ; chacun perd. */
  melee: boolean;
  diff: number;
  /** La défense, ce que la pose a percé et le MIRV : rien depuis la version 2 (0, 0, faux). */
  defense: number;
  perce: number;
  degats: number;
  mirv: boolean;
  /** Ce qui a bougé le territoire, dans l'ordre du calcul. */
  mouvements: Mouvement[];
  vieAvant: [number, number];
  vieApres: [number, number];
  /** Les alliances nouvelles : le camp et le rang de la famille. */
  alliances: { camp: number; fam: number }[];
  usure: [number, number];
  /** La farce des Drôles a doublé le score. */
  farces: [boolean, boolean];
  /** Les cartes dont la chance a doublé le score : aucune depuis la version 2. */
  chances: [number[], number[]];
  /** Les pièges qui ont pris, dans l'ordre : ceux du camp 0, puis ceux du camp 1. */
  pieges: Piege[];
  fini: Fin | null;
}

/**
 * La manche jouée : les deux poses (masques sur la main de chaque camp), et tout ce qui s'est passé. L'ordre : les scores,
 * la farce des Drôles, les pièges (ceux du camp 0, puis ceux du camp 1 : chacun vole, dans la pose d'en face, le plus gros
 * multiplicateur pas encore volé, le premier à égalité ; il divise le score d'en face et multiplie le sien), la mêlée ou le
 * gagnant, son coup (et le pillage), la mêlée, l'usure.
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
  const sl = [scoreDe(P[0], camps[0], camps[1]), scoreDe(P[1], camps[1], camps[0])] as const;
  const s: [number, number] = [sl[0][0], sl[1][0]];
  const farces: [boolean, boolean] = [false, false];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    if (c.comp === DROLES && P[i]!.length && chance(h, c.compN)) { s[i]! *= 2; farces[i] = true; }
  }
  const E = [effetsDeLaPose(P[0], camps[0], camps[1], sl[0][1]), effetsDeLaPose(P[1], camps[1], camps[0], sl[1][1])];
  const pris = [new Set<number>(), new Set<number>()], pieges: Piege[] = [];
  for (let i = 0; i < 2; i++) {
    const o = 1 - i;
    P[i]!.forEach((x, k) => {
      if (x.effet !== PIEGE) return;
      let carte = -1, fois = 100;
      E[o]!.forEach((e, j) => {
        if (!pris[o]!.has(j) && e.fois > fois) { fois = e.fois; carte = j; }
      });
      if (carte < 0) return;
      pris[o]!.add(carte);
      s[o] = Math.floor((s[o]! * 100) / fois);
      s[i] = Math.floor((s[i]! * fois) / 100);
      pieges.push({ camp: i, k, carte, fois });
    });
  }
  const hi = Math.max(s[0], s[1]);
  const melee = hi > 0 && Math.abs(s[0] - s[1]) * 10 <= hi * R.meleeDixiemes;
  const w: number = melee ? -1 : s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1;
  const d = [0, 0];
  const mouvements: Mouvement[] = [];
  const bouge = (camp: number, n: number, cause: string): void => {
    if (n) { d[camp]! += n; mouvements.push({ camp, n, cause }); }
  };
  let diff = 0, degats = 0;
  if (w >= 0) {
    const l = 1 - w;
    diff = s[w]! - s[l]!;
    const coup = Math.min(R.plafond, R.coupDeLaCombinaison[sl[w]![1]]! + Math.floor((R.coupDeLEcart * diff) / s[w]!));
    degats = coup * (front === GUERRE_TOTALE ? 2 : 1) + (front === BOMBARDEMENT ? R.bombardement * P[w]!.filter((x) => x.slot === ARME).length : 0);
    bouge(l, -degats, "coup");
    if (front === PILLAGE) bouge(w, Math.floor(degats / 2), "pillage");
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
  const alliances: { camp: number; fam: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    c.vie = Math.min(c.vieMax, c.vie + d[i]!);
    const fNew = allianceDe(P[i]!, c);
    if (fNew >= 0 && fNew !== c.pan) {
      c.pan = fNew;
      alliances.push({ camp: i, fam: fNew });
    }
    c.defausse.push(...poses[i]!);
    c.perte = Math.max(0, vieAvant[i]! - c.vie);
    c.issue = w === i ? 1 : w === 1 - i ? -1 : 0;
  }
  const [a0, a1] = [camps[0].vie, camps[1].vie];
  if (a0 <= 0 || a1 <= 0 || num === R.manchesMax) G.fini = { gagnant: a0 > a1 ? 0 : a1 > a0 ? 1 : -1, manches: num };
  return {
    num, front, poses, scores: s, combinaisons: [sl[0][1], sl[1][1]], gagnant: w, melee, diff, defense: 0, perce: 0, degats,
    mirv: false, mouvements, vieAvant, vieApres: [a0, a1], alliances, usure, farces, chances: [[], []], pieges, fini: G.fini,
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
    const defausses: [number, number] = [0, 0];
    for (let ci = 0; ci < 2; ci++) {
      const m = choisirDefausse(G.camps[ci]!, G.camps[1 - ci]!);
      if (m) defausser(G, ci, m);
      defausses[ci] = m;
    }
    const poses: [number, number] = [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)];
    manches.push({ defausses, poses, rapport: resoudre(G, poses) });
  }
  return { duel: G, manches };
}
