/**
 * Le moteur de « La main de Gaulois », en entiers : le moteur de la maquette v21 (28 novembre 2026), réduit au réglage v21
 * et porté pour que le serveur le refasse au bit près (`internal.main_*`, migration 20261128002000_main_de_gaulois, comparée
 * à ce fichier par `tests/unit/main-parite.test.ts`). Rien d'autre ne change que les nombres à virgule et le hasard :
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
  ALLIANCE, ANTI_FATIGUE, ARDEUR, ARME, ASSOMME, BAS, BRULE, CIEL, DROLES, ELAN, EPINES, EXECUTE, FERME, FORET, GEL, HAUT,
  INARRETABLE, INFATIGABLE, LEGENDES, LOURD, MURAILLE, NOMBRE_DE_FAMILLES, PERCE, PIEDS, PLEIN, PURGE, RAGE, REGAL, REGLES as R,
  REMPART, REVEIL, SAIGNE, TETE, VAMPIRE, VIF, VOLE_ELAN, bonusDe, chance, entier, hasardDe, melanger,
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
    moins: 0, moinsP: 0, perte: 0, defausses: 0, comp: -1, compN: 0,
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
 * Le début d'une manche : la pioche (sauf à la première) et ce qui passe d'une manche à l'autre. Rend les places piochées.
 * Avec `graine`, les tirages de cette manche repartent de cette graine (celle que le serveur tire à chaque manche).
 */
export function debutDeManche(G: Duel, graine?: number): [number[], number[]] {
  if (G.fini) throw new Error("duel fini");
  if (graine !== undefined) G.hasard.graine = hasardDe(graine).graine;
  const num = ++G.num;
  const pioches: [number[], number[]] = [[], []];
  for (const c of G.camps) c.defausses = R.defausses;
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
/** La force en plus d'une pose qui fait un assaut groupé (familier de la forêt). */
export const assautDuFamilier = (c: Camp): number => (c.comp === FORET ? c.compN : 0);
/** Les multiplicateurs du camp, en centièmes : ceux de la règle, ou ceux de son alliance. */
export function multiplicateursDe(c: Camp): number[] {
  const M = R.fois.slice(), b = bonusDe(c.pan);
  if (b.foisAlliance) M[ALLIANCE] = b.foisAlliance;
  if (b.foisArmee) M[4] = b.foisArmee;
  return M;
}
/** La force d'une carte posée. */
function forceDeLaCarte(x: CarteDeLaMain, c: Camp, derriere: boolean, atomique: boolean): number {
  let f = R.force + R.navire * x.k[LOURD]! + (derriere ? x.k[RAGE]! : 0) + (atomique ? x.k[EXECUTE]! : 0);
  if (x.slot === ARME) f += bonusDe(c.pan).armes;
  return f + R.rareteForce[x.rar]!;
}
/** Ce qui s'ajoute à toute pose du camp : la force d'avance, la fusée, moins l'embargo, et la rage de son alliance. */
function forceDuCamp(c: Camp, derriere: boolean): number {
  return c.elan + c.coupBonus - c.moins + (derriere ? bonusDe(c.pan).rage : 0);
}
/** Le score arrondi vers le bas : la force, fois le multiplicateur, fois celui du familier, en centièmes. */
const arrondi = (force: number, mult: number, fois: number): number => Math.floor((Math.max(0, force) * mult * fois) / 10000);

/** Le score d'une pose et sa combinaison (rang dans `COMBINAISONS`). Une pose vide vaut 0. */
export function scoreDe(P: readonly CarteDeLaMain[], c: Camp, a: Camp): [number, number] {
  if (!P.length) return [0, 0];
  const derriere = c.vie < a.vie, atomique = a.vie <= R.seuilAtomique;
  let sum = forceDuCamp(c, derriere), W = 0, nPl = 0;
  const parSlot = [0, 0, 0, 0, 0], fc = new Array<number>(NOMBRE_DE_FAMILLES).fill(0), pf = fc.slice(), fs = fc.slice(), pieces = fc.slice();
  for (const x of P) {
    sum += forceDeLaCarte(x, c, derriere, atomique);
    parSlot[x.slot]!++;
    if (x.fam >= 0) {
      fc[x.fam]!++;
      fs[x.fam]! |= 1 << x.slot;
      pieces[x.fam] = x.pieces;
    }
    if (x.k[ARDEUR]! > 0) {
      W++;
      if (x.fam >= 0) pf[x.fam]!++;
    }
    if (x.k[PLEIN]! > 0) nPl++;
  }
  sum += R.usine * nPl;
  let dist = 0, maxc = 0;
  for (const v of parSlot) if (v) { dist++; if (v > maxc) maxc = v; }
  if (maxc >= 2) sum += assautDuFamilier(c);
  const M = multiplicateursDe(c);
  let lab = 0, mult = M[0]!;
  if (maxc >= 3 && M[2]! >= mult) { lab = 2; mult = M[2]!; } else if (maxc === 2 && M[1]! >= mult) { lab = 1; mult = M[1]!; }
  for (let f = 0; f < NOMBRE_DE_FAMILLES; f++) {
    if (!fc[f]) continue;
    if (fc[f]! >= R.portMin && fc[f]! + W - pf[f]! >= pieces[f]! && M[3]! >= mult) { lab = 3; mult = M[3]!; }
    if (fs[f] === 31 && M[5]! >= mult) { lab = 5; mult = M[5]!; }
  }
  if (dist === 5 && M[4]! > mult) { lab = 4; mult = M[4]!; }
  return [arrondi(sum, mult, foisDuFamilier(c, a)), lab];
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
  /** Le multiplicateur de la combinaison et celui du familier, en centièmes. */
  mult: number;
  fois: number;
  combinaison: number;
  score: number;
  alliance: number;
}
export function detailDuScore(P: readonly CarteDeLaMain[], c: Camp, a: Camp): DetailDuScore {
  const derriere = c.vie < a.vie, atomique = a.vie <= R.seuilAtomique, b = bonusDe(c.pan);
  const extras: { quoi: string; n: number }[] = [];
  const ajoute = (quoi: string, n: number): void => void (n && extras.push({ quoi, n }));
  ajoute("offensive", c.elan);
  ajoute("fusee", c.coupBonus);
  ajoute("embargo", -c.moins);
  if (derriere) ajoute("famille-rage", b.rage);
  const forces = P.map((x) => {
    const parts: { quoi: string; n: number }[] = [{ quoi: "base", n: R.force }];
    const part = (quoi: string, n: number): void => void (n && parts.push({ quoi, n }));
    part("lourd", R.navire * x.k[LOURD]!);
    if (derriere) part("rage", x.k[RAGE]!);
    if (atomique) part("execute", x.k[EXECUTE]!);
    if (x.slot === ARME) part("famille-armes", b.armes);
    part("rarete", R.rareteForce[x.rar]!);
    return { force: parts.reduce((s, p) => s + p.n, 0), parts };
  });
  ajoute("plein", R.usine * P.filter((x) => x.k[PLEIN]! > 0).length);
  const cpt = [0, 0, 0, 0, 0];
  for (const x of P) cpt[x.slot]!++;
  if (cpt.some((v) => v >= 2)) ajoute("familier", assautDuFamilier(c));
  const somme = forces.reduce((s, f) => s + f.force, 0) + extras.reduce((s, e) => s + e.n, 0);
  const [score, combinaison] = scoreDe(P, c, a);
  const mult = multiplicateursDe(c)[combinaison]!, fois = foisDuFamilier(c, a);
  if (P.length && score !== arrondi(somme, mult, fois)) throw new Error("détail du score faux");
  return { forces, extras, somme, mult, fois, combinaison, score, alliance: allianceDe(P, c) };
}

/* ---------- La machine ---------- */

/** La force de chaque carte de la main et ce qui s'ajoute à toute pose, pour le choix de la machine. */
function forcesDeLaMain(c: Camp, a: Camp): { ft: number[]; bonus: number } {
  const derriere = c.vie < a.vie, atomique = a.vie <= R.seuilAtomique;
  return { ft: c.main.map((p) => forceDeLaCarte(carte(c, p), c, derriere, atomique)), bonus: forceDuCamp(c, derriere) };
}

/**
 * La meilleure pose (son masque) parmi toutes celles de la main, hors des cartes de `interdit` : le plus gros score, puis
 * le moins de places. Chaque pose se calcule depuis celle qui a une carte de moins (sa plus petite retirée). Rend 0 si
 * aucune pose n'est permise.
 */
export function meilleurePose(c: Camp, a: Camp, interdit: number): number {
  const n = c.main.length;
  if (!n) return 0;
  if (n > 10) throw new Error("main trop grande");
  const { ft, bonus } = forcesDeLaMain(c, a);
  const main = c.main.map((p) => carte(c, p));
  const M = multiplicateursDe(c), xf = foisDuFamilier(c, a), fa = assautDuFamilier(c);
  // Les familles qui peuvent faire une alliance avec les cartes permises.
  const fc = new Array<number>(NOMBRE_DE_FAMILLES).fill(0), pf = fc.slice(), pieces = fc.slice();
  let W = 0;
  main.forEach((x, i) => {
    if (interdit & (1 << i)) return;
    if (x.fam >= 0) { fc[x.fam]!++; pieces[x.fam] = x.pieces; }
    if (x.k[ARDEUR]! > 0) { W++; if (x.fam >= 0) pf[x.fam]!++; }
  });
  const cand: number[] = [];
  for (let f = 0; f < NOMBRE_DE_FAMILLES; f++) if (fc[f]! >= R.portMin && fc[f]! + W - pf[f]! >= pieces[f]!) cand.push(f);
  const nc = cand.length, full = (1 << n) - 1, T = full + 1;
  const cnt = new Int32Array(T), sum = new Int32Array(T), sh = new Int32Array(T), vif = new Int32Array(T), pl = new Int32Array(T);
  const afc = new Int32Array(T * nc), aft = new Int32Array(T * nc), afs = new Int32Array(T * nc);
  let best = -1, bestMask = 0, bestCnt = 99;
  for (let m = 1; m <= full; m++) {
    const low = m & -m, i = 31 - Math.clz32(low), p = m ^ low, x = main[i]!;
    cnt[m] = cnt[p]! + 1 + x.k[LOURD]!;
    sum[m] = sum[p]! + ft[i]!;
    sh[m] = sh[p]! + (1 << (3 * x.slot));
    vif[m] = vif[p]! | (x.k[VIF]! > 0 ? 1 : 0);
    pl[m] = pl[p]! + (x.k[PLEIN]! > 0 ? 1 : 0);
    const port = x.k[ARDEUR]! > 0;
    for (let j = 0; j < nc; j++) {
      const est = x.fam === cand[j];
      afc[j * T + m] = afc[j * T + p]! + (est ? 1 : 0);
      aft[j * T + m] = aft[j * T + p]! + (est || port ? 1 : 0);
      afs[j * T + m] = afs[j * T + p]! | (est ? 1 << x.slot : 0);
    }
    if (m & interdit) continue;
    if (cnt[m]! > c.limite + vif[m]!) continue;
    let dist = 0, maxc = 0;
    for (let s = 0; s < 15; s += 3) {
      const v = (sh[m]! >> s) & 7;
      if (v) { dist++; if (v > maxc) maxc = v; }
    }
    let mult = M[0]!;
    if (maxc >= 3) { if (M[2]! > mult) mult = M[2]!; } else if (maxc === 2 && M[1]! > mult) mult = M[1]!;
    for (let j = 0; j < nc; j++) {
      if (afc[j * T + m]! >= R.portMin && aft[j * T + m]! >= pieces[cand[j]!]! && M[3]! > mult) mult = M[3]!;
      if (afs[j * T + m] === 31 && M[5]! > mult) mult = M[5]!;
    }
    if (dist === 5 && M[4]! > mult) mult = M[4]!;
    const sc = arrondi(sum[m]! + bonus + (maxc >= 2 ? fa : 0) + R.usine * pl[m]!, mult, xf);
    if (sc > best || (sc === best && cnt[m]! < bestCnt)) { best = sc; bestMask = m; bestCnt = cnt[m]!; }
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
    const res = reserveDeLEconome(c, forcesDeLaMain(c, a).ft);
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
export interface Rapport {
  num: number;
  /** Les deux poses, en places du paquet de chaque camp, dans l'ordre de la main. */
  poses: [number[], number[]];
  scores: [number, number];
  combinaisons: [number, number];
  /** 0 ou 1 : le camp qui gagne la manche ; -1 : égalité. */
  gagnant: number;
  diff: number;
  defense: number;
  perce: number;
  degats: number;
  /** Le MIRV : la défense n'a rien arrêté. */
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
  /** Les cartes (place dans la pose) dont la chance a doublé le score. */
  chances: [number[], number[]];
  fini: Fin | null;
}

const somme = (P: readonly CarteDeLaMain[], mot: number): number => P.reduce((s, x) => s + x.k[mot]!, 0);

/** La manche jouée : les deux poses (masques sur la main de chaque camp), et tout ce qui s'est passé. */
export function resoudre(G: Duel, masks: readonly [number, number]): Rapport {
  if (G.fini) throw new Error("duel fini");
  const camps = G.camps, num = G.num, h = G.hasard;
  const vieAvant: [number, number] = [camps[0].vie, camps[1].vie];
  const poses: [number[], number[]] = [[], []], P: [CarteDeLaMain[], CarteDeLaMain[]] = [[], []];
  camps.forEach((c, i) => {
    const garde: number[] = [];
    c.main.forEach((p, j) => (masks[i]! & (1 << j) ? poses[i]! : garde).push(p));
    c.main = garde;
    P[i] = poses[i]!.map((p) => carte(c, p));
  });
  const sl = [scoreDe(P[0], camps[0], camps[1]), scoreDe(P[1], camps[1], camps[0])] as const;
  for (const c of camps) c.coupBonus = 0;
  const s: [number, number] = [sl[0][0], sl[1][0]];
  const farces: [boolean, boolean] = [false, false];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    if (c.comp === DROLES && P[i]!.length && chance(h, c.compN)) { s[i]! *= 2; farces[i] = true; }
  }
  const chances: [number[], number[]] = [[], []];
  for (let i = 0; i < 2; i++) {
    P[i]!.forEach((x, j) => {
      const n = R.rareteChance[x.rar]!;
      if (n > 0 && chance(h, n)) { s[i]! *= 2; chances[i]!.push(j); }
    });
  }
  const w: number = s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1;
  const d = [0, 0];
  const mouvements: Mouvement[] = [];
  const bouge = (camp: number, n: number, cause: string): void => {
    if (n) { d[camp]! += n; mouvements.push({ camp, n, cause }); }
  };
  const nouveauSaign = [0, 0], fanf = [0, 0];
  let diff = 0, defense = 0, perce = 0, degats = 0, mirv = false;
  if (w >= 0) {
    const l = 1 - w, Pw = P[w]!, Pl = P[l]!;
    diff = s[w]! - s[l]!;
    if (somme(Pw, INARRETABLE) > 0) {
      degats = Math.min(R.plafond, diff);
      mirv = true;
    } else {
      let def = 0;
      for (const x of Pl) {
        if (x.slot === HAUT) def += Math.floor((R.force + R.navire * x.k[LOURD]!) / R.defenseDiviseur);
        def += x.k[REMPART]! + R.muraille * x.k[MURAILLE]!;
      }
      def += bonusDe(camps[l]!.pan).garde;
      perce = somme(Pw, PERCE);
      defense = Math.max(0, def - perce);
      degats = Math.min(R.plafond, Math.max(0, diff - defense));
    }
    bouge(l, -degats, "coup");
    nouveauSaign[l] = somme(Pw, SAIGNE);
    if (somme(Pw, VAMPIRE) > 0) bouge(w, Math.min(R.annexion, degats), "vampire");
    bouge(w, -somme(Pl, EPINES), "epines");
    bouge(w, -R.silo * somme(Pl, INFATIGABLE), "infatigable");
    fanf[w] = bonusDe(camps[w]!.pan).fanfare;
  }
  const basSoin = [0, 0], pieds = [0, 0], tetes = [0, 0];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!, Pi = P[i]!, b = bonusDe(c.pan);
    bouge(1 - i, -somme(Pi, BRULE), "brule");
    bouge(i, somme(Pi, REGAL), "regal");
    const nr = somme(Pi, REVEIL);
    if (nr > 0) bouge(i, Math.min(c.perte, R.reconstructionMax, nr * Math.floor(c.perte / R.reconstructionDiviseur)), "reveil");
    camps[1 - i]!.moinsP += R.embargo * somme(Pi, ASSOMME);
    for (const x of Pi) {
      if (x.slot === BAS) {
        basSoin[i]! += Math.max(0, R.ravitaillement - c.basUses) + b.bas;
        c.basUses++;
      } else if (x.slot === PIEDS) pieds[i]! += 1 + b.pieds;
      else if (x.slot === TETE) tetes[i]!++;
    }
  }
  for (let i = 0; i < 2; i++) {
    bouge(i, -tetes[i]!, "tete");
    for (let t = 0; t < tetes[i]!; t++) {
      if (basSoin[1 - i]! > 0) basSoin[1 - i]!--;
      else if (pieds[1 - i]! > 0) pieds[1 - i]!--;
    }
  }
  const usure: [number, number] = [0, 0];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!, a = camps[1 - i]!, Pi = P[i]!;
    bouge(i, basSoin[i]!, "bas");
    if (somme(Pi, PURGE) > 0) c.saign = 0;
    if (c.saign > 0) { bouge(i, -1, "saigne"); c.saign--; }
    c.saign += nouveauSaign[i]!;
    if (num >= R.usureDebut) {
      let u = Math.max(0, R.usurePas * (num - R.usureDebut + 1) - bonusDe(c.pan).usureMoins) + bonusDe(a.pan).usureAdverse;
      if (somme(Pi, ANTI_FATIGUE) > 0) u = Math.floor((u * R.reservesNumerateur) / R.reservesDenominateur);
      bouge(i, -u, "usure");
      usure[i] = u;
    }
    c.elanP = Math.min(R.elanMax, somme(Pi, ELAN)) + pieds[i]! + fanf[i]! + (w === i && c.comp === CIEL ? c.compN : 0);
    a.gelP = somme(Pi, GEL);
  }
  const v0 = somme(P[0], VOLE_ELAN) > 0, v1 = somme(P[1], VOLE_ELAN) > 0;
  if (v0 && !v1) { camps[0].elanP += camps[1].elanP; camps[1].elanP = 0; }
  if (v1 && !v0) { camps[1].elanP += camps[0].elanP; camps[0].elanP = 0; }
  const alliances: { camp: number; fam: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const c = camps[i]!;
    c.vie = Math.min(c.vieMax, c.vie + d[i]!);
    const fNew = allianceDe(P[i]!, c);
    if (fNew >= 0 && fNew !== c.pan) {
      c.pan = fNew;
      const b = bonusDe(fNew);
      c.vie += b.vie;
      c.vieMax += b.vie;
      if (b.fusee && !c.fuseeFaite) { c.coupBonus = b.fusee; c.fuseeFaite = true; }
      alliances.push({ camp: i, fam: fNew });
    }
    c.defausse.push(...poses[i]!);
    c.perte = Math.max(0, vieAvant[i]! - c.vie);
  }
  const [a0, a1] = [camps[0].vie, camps[1].vie];
  if (a0 <= 0 || a1 <= 0 || num === R.manchesMax) G.fini = { gagnant: a0 > a1 ? 0 : a1 > a0 ? 1 : -1, manches: num };
  return {
    num, poses, scores: s, combinaisons: [sl[0][1], sl[1][1]], gagnant: w, diff, defense, perce, degats, mirv, mouvements,
    vieAvant, vieApres: [a0, a1], alliances, usure, farces, chances, fini: G.fini,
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
