/**
 * « La grande table » du casino (28 novembre 2026, maquette validée par le pilote : « Oui, construis ») : un poker « Texas hold'em »
 * sans limite, en direct entre 2 et 6 Gaulois, que tous les membres regardent. Ce fichier est le moteur pur d'une donne :
 * les mains de sept cartes, les pots (et pots d'à-côté), les gestes permis, la suite des tours d'enchères. Le serveur bat
 * le paquet et tient l'état ; ce moteur ne tire rien : il prend les cartes dans l'ordre du paquet qu'on lui donne.
 *
 * Les règles de la partie (cave, blindes, fin) sont plus bas. Le casino ne prend rien : tout ce qui est misé va aux joueurs.
 */
import { carte as carteDuNombre, type CarteDuPoker } from "./poker";

/** La cave : les statères pris en prenant place, rendus en jetons (1 jeton = 1 statère, à l'aller comme au retour). */
export const CAVE = 200;
export const PLACES = 6;
/** Il faut au moins deux Gaulois pour lancer une partie. */
export const AU_MOINS = 2;
/** La partie finit quand un seul Gaulois a des jetons, ou à la fin de cette donne. */
export const DONNES_AU_PLUS = 15;
/** Les blindes doublent toutes les `DONNES_PAR_PALIER` donnes : 5 et 10, puis 10 et 20, 20 et 40… */
export const DONNES_PAR_PALIER = 3;
/** Les secondes pour parler ; sans réponse, parole si c'est possible, sinon on se couche. */
export const TEMPS_DE_PAROLE = 20;
/** Les secondes de l'appel de la file, à la fin d'une partie, pour dire « Je suis là ». */
export const TEMPS_DE_L_APPEL = 30;
/** Après autant de temps de parole manqués de suite, le joueur est « absent » : couché d'office jusqu'à « Je reviens ». */
export const ABSENT_APRES = 2;
/** Les parties qu'un compte peut commencer par jour (heure de Paris), contre les transferts de statères d'un compte à l'autre. */
export const PARTIES_PAR_JOUR = 5;

export function blindesDeLaDonne(numero: number): [number, number] {
  const palier = Math.floor((Math.max(1, numero) - 1) / DONNES_PAR_PALIER);
  const grosse = 10 * 2 ** palier;
  return [grosse / 2, grosse];
}

/* ---------- Les mains ---------- */

/** Les sortes de main, de la plus faible à la plus forte. */
export const SORTES_DE_LA_TABLE = ["Hauteur", "Paire", "Deux paires", "Brelan", "Quinte", "Couleur", "Full", "Carré", "Quinte flush"] as const;

export interface MainDeLaTable {
  sorte: number;
  /** Plus grande, meilleure main : la sorte, puis les rangs qui départagent. */
  valeur: number;
  /** Les cinq cartes de la main, dans l'ordre où elles comptent. */
  cinq: CarteDuPoker[];
}

/** La hauteur d'une carte : 2 à 13 pour 2 à roi, 14 pour l'as (le rang 0 du jeu). */
const haut = (c: CarteDuPoker): number => (c.r === 0 ? 14 : c.r + 1);
const BASE = 16;
const code = (sorte: number, rangs: readonly number[]): number => {
  let v = sorte;
  for (let i = 0; i < 5; i++) v = v * BASE + (rangs[i] ?? 0);
  return v;
};
export const sorteDeLaValeur = (v: number): number => Math.floor(v / BASE ** 5);
const rangsDeLaValeur = (v: number): number[] => [4, 3, 2, 1, 0].map((k) => Math.floor(v / BASE ** k) % BASE);

/** La valeur de cinq cartes. */
export function valeurDeCinq(c: readonly CarteDuPoker[]): number {
  const h = c.map(haut).sort((a, b) => b - a);
  const couleur = c.every((x) => x.e === c[0]!.e);
  const cpt = new Map<number, number>();
  for (const v of h) cpt.set(v, (cpt.get(v) ?? 0) + 1);
  const groupes = [...cpt].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let quinte = 0;
  if (cpt.size === 5) {
    if (h[0]! - h[4]! === 4) quinte = h[0]!;
    else if (h[0] === 14 && h[1] === 5) quinte = 5;
  }
  const [g0, g1] = groupes as [[number, number], [number, number] | undefined];
  if (quinte && couleur) return code(8, [quinte]);
  if (g0[1] === 4) return code(7, [g0[0], g1![0]]);
  if (g0[1] === 3 && g1?.[1] === 2) return code(6, [g0[0], g1[0]]);
  if (couleur) return code(5, h);
  if (quinte) return code(4, [quinte]);
  if (g0[1] === 3) return code(3, groupes.map((g) => g[0]));
  if (g0[1] === 2 && g1?.[1] === 2) return code(2, groupes.map((g) => g[0]));
  if (g0[1] === 2) return code(1, groupes.map((g) => g[0]));
  return code(0, h);
}

/** La meilleure main de cinq cartes parmi cinq, six ou sept. */
export function meilleureMain(cartes: readonly CarteDuPoker[]): MainDeLaTable {
  const n = cartes.length;
  let mieux: MainDeLaTable | null = null;
  const choix: number[] = [];
  const essayer = (debut: number): void => {
    if (choix.length === 5) {
      const cinq = choix.map((i) => cartes[i]!);
      const valeur = valeurDeCinq(cinq);
      if (!mieux || valeur > mieux.valeur) mieux = { sorte: sorteDeLaValeur(valeur), valeur, cinq: ordonner(cinq, valeur) };
      return;
    }
    for (let i = debut; i <= n - (5 - choix.length); i++) {
      choix.push(i);
      essayer(i + 1);
      choix.pop();
    }
  };
  if (n < 5) {
    // Avant le flop : la main n'a que deux cartes, une paire ou une hauteur.
    const h = cartes.map(haut).sort((a, b) => b - a);
    const valeur = h.length === 2 && h[0] === h[1] ? code(1, [h[0]!]) : code(0, h);
    return { sorte: sorteDeLaValeur(valeur), valeur, cinq: [...cartes] };
  }
  essayer(0);
  return mieux!;
}

/** Les cinq cartes dans l'ordre où elles comptent (les groupes d'abord, puis les plus hautes). */
function ordonner(cinq: readonly CarteDuPoker[], valeur: number): CarteDuPoker[] {
  const rangs = rangsDeLaValeur(valeur);
  const ordre = (c: CarteDuPoker): number => {
    const i = rangs.indexOf(haut(c));
    return i < 0 ? 9 : i;
  };
  return [...cinq].sort((a, b) => ordre(a) - ordre(b) || haut(b) - haut(a));
}

const NOMS: Record<number, string> = { 14: "as", 13: "roi", 12: "dame", 11: "valet" };
const nom = (v: number): string => NOMS[v] ?? String(v);
const pluriel = (v: number): string => (v >= 11 && v <= 13 ? `${nom(v)}s` : nom(v));
const de = (v: number): string => (v === 14 ? "d'as" : `de ${pluriel(v)}`);
const au = (v: number): string => (v === 14 ? "à l'as" : v === 12 ? "à la dame" : `au ${nom(v)}`);

/** Le nom d'une main, en mots : « Paire de rois », « Full aux dames par les 4 », « Quinte au 9 ». */
export function nomDeLaMain(m: Pick<MainDeLaTable, "valeur">): string {
  const s = sorteDeLaValeur(m.valeur);
  const [a, b] = rangsDeLaValeur(m.valeur) as [number, number];
  switch (s) {
    case 0:
      return `Hauteur ${nom(a)}`;
    case 1:
      return `Paire ${de(a)}`;
    case 2:
      return `Deux paires, ${pluriel(a)} et ${pluriel(b)}`;
    case 3:
      return `Brelan ${de(a)}`;
    case 4:
      return `Quinte ${au(a)}`;
    case 5:
      return `Couleur ${au(a)}`;
    case 6:
      return `Full aux ${pluriel(a)} par les ${pluriel(b)}`;
    case 7:
      return `Carré ${de(a)}`;
    default:
      return a === 14 ? "Quinte flush royale" : `Quinte flush ${au(a)}`;
  }
}

/* ---------- Une donne ---------- */

export type TourDeLaDonne = "preflop" | "flop" | "turn" | "river" | "abattage";
export type Geste = "coucher" | "parole" | "suivre" | "relancer" | "tapis";
/** Ce qu'un joueur a fait en dernier dans ce tour d'enchères (les blindes comprises). */
export type DernierGeste = Geste | "petite" | "grosse";

export interface JoueurDeLaDonne {
  /** Les jetons devant lui. */
  tapis: number;
  /** Misé dans ce tour d'enchères. */
  mise: number;
  /** Misé dans toute la donne (pour les pots). */
  engage: number;
  couche: boolean;
  /** A parlé depuis la dernière relance (ou depuis le début du tour). */
  aParle: boolean;
  cartes: CarteDuPoker[];
  dernier: { geste: DernierGeste; montant: number } | null;
}

export interface PotDeLaDonne {
  montant: number;
  /** Les places qui peuvent le gagner. */
  places: number[];
}

export interface GainDeLaDonne {
  place: number;
  montant: number;
  /** Le pot gagné (0 : le pot principal, 1 et suivants : les pots d'à-côté). */
  pot: number;
  /** La main montrée à l'abattage ; `null` quand tous les autres se sont couchés (rien n'est montré). */
  main: MainDeLaTable | null;
}

export interface Donne {
  numero: number;
  bouton: number;
  petite: number;
  grosse: number;
  tour: TourDeLaDonne;
  tableau: CarteDuPoker[];
  /** Les cartes qui restent, dans l'ordre du paquet battu par le serveur. */
  paquet: number[];
  /** Par place, `null` pour une place vide ou un joueur sans jetons. */
  joueurs: (JoueurDeLaDonne | null)[];
  aQui: number | null;
  /** La plus haute mise du tour d'enchères. */
  plusHaute: number;
  /** La dernière relance entière (la grosse blinde au départ de chaque tour). */
  relance: number;
  fini: boolean;
  gains: GainDeLaDonne[];
  /** Les places dont les cartes se montrent (celles qui vont à l'abattage). */
  montrees: number[];
}

const enJeu = (d: Donne, p: number): boolean => {
  const j = d.joueurs[p];
  return !!j && !j.couche;
};
const peutParler = (d: Donne, p: number): boolean => {
  const j = d.joueurs[p];
  return !!j && !j.couche && j.tapis > 0;
};
/** La place suivante (en tournant) qui vérifie `f`, ou `null`. */
function suivante(d: Donne, depuis: number, f: (p: number) => boolean): number | null {
  const n = d.joueurs.length;
  for (let k = 1; k <= n; k++) {
    const p = (depuis + k) % n;
    if (f(p)) return p;
  }
  return null;
}

function miser(d: Donne, p: number, montant: number): number {
  const j = d.joueurs[p]!;
  const m = Math.min(montant, j.tapis);
  j.tapis -= m;
  j.mise += m;
  j.engage += m;
  return m;
}

/**
 * Ouvre une donne : le bouton passe au joueur suivant, les blindes sont posées (un joueur court part à tapis), deux cartes
 * pour chacun en commençant à gauche du bouton. `tapis` : les jetons de chaque place (`null` ou 0 : personne ou plus de
 * jetons). `paquet` : les 52 cartes battues par le serveur (leurs nombres, de 0 à 51).
 */
export function ouvrirLaDonne(tapis: readonly (number | null)[], numero: number, boutonAvant: number, paquet: readonly number[]): Donne {
  const [petite, grosse] = blindesDeLaDonne(numero);
  const joueurs = tapis.map((t): JoueurDeLaDonne | null => (t && t > 0 ? { tapis: t, mise: 0, engage: 0, couche: false, aParle: false, cartes: [], dernier: null } : null));
  const d: Donne = { numero, bouton: boutonAvant, petite, grosse, tour: "preflop", tableau: [], paquet: [...paquet], joueurs, aQui: null, plusHaute: 0, relance: grosse, fini: false, gains: [], montrees: [] };
  const vivants = joueurs.filter(Boolean).length;
  if (vivants < 2) throw new Error("Il faut deux joueurs.");
  d.bouton = suivante(d, boutonAvant, (p) => !!joueurs[p])!;
  // À deux, le bouton pose la petite blinde et parle le premier avant le flop.
  const sb = vivants === 2 ? d.bouton : suivante(d, d.bouton, (p) => !!joueurs[p])!;
  const bb = suivante(d, sb, (p) => !!joueurs[p])!;
  const ps = miser(d, sb, petite);
  joueurs[sb]!.dernier = { geste: "petite", montant: ps };
  const pg = miser(d, bb, grosse);
  joueurs[bb]!.dernier = { geste: "grosse", montant: pg };
  d.plusHaute = Math.max(ps, pg, grosse);
  for (let tour = 0; tour < 2; tour++) {
    let p = d.bouton;
    for (let k = 0; k < vivants; k++) {
      p = suivante(d, p, (q) => !!joueurs[q])!;
      joueurs[p]!.cartes.push(carteDuNombre(d.paquet.shift()!));
    }
  }
  d.aQui = suivante(d, bb, (p) => peutParler(d, p));
  // Personne ne peut parler (tous à tapis sur les blindes) : le tableau se retourne jusqu'au bout.
  if (d.aQui === null || !resteAParler(d)) finirLesEnchères(d);
  return d;
}

export interface GestesPermis {
  coucher: boolean;
  parole: boolean;
  /** Ce qu'il faut ajouter pour suivre, ou `null` (rien à suivre, ou suivre serait tout son tapis : c'est « tapis »). */
  suivre: number | null;
  /** La mise totale du tour quand on relance : de `min` à `max` ; `null` : relancer n'est pas permis. */
  relancer: { min: number; max: number } | null;
  /** Tout son tapis (la mise totale du tour qu'il ferait). */
  tapis: number;
}

export function gestesPermis(d: Donne, p: number): GestesPermis | null {
  if (d.fini || d.aQui !== p) return null;
  const j = d.joueurs[p]!;
  const aSuivre = d.plusHaute - j.mise;
  const tout = j.mise + j.tapis;
  const min = d.plusHaute + d.relance;
  return {
    coucher: aSuivre > 0,
    parole: aSuivre <= 0,
    suivre: aSuivre > 0 && aSuivre < j.tapis ? aSuivre : null,
    relancer: tout > min ? { min, max: tout } : null,
    tapis: tout,
  };
}

/** Le geste joué quand le temps de parole est passé : parole si c'est possible, sinon se coucher. */
export const gesteDuTempsPasse = (g: GestesPermis): Geste => (g.parole ? "parole" : "coucher");

/**
 * Joue un geste de la place `p`. `montant` : pour « relancer », la mise totale du tour visée. Rend `false` (rien ne change)
 * si le geste n'est pas permis.
 */
export function jouer(d: Donne, p: number, geste: Geste, montant = 0): boolean {
  const g = gestesPermis(d, p);
  if (!g) return false;
  const j = d.joueurs[p]!;
  switch (geste) {
    case "coucher":
      if (!g.coucher) return false;
      j.couche = true;
      j.dernier = { geste, montant: 0 };
      break;
    case "parole":
      if (!g.parole) return false;
      j.dernier = { geste, montant: 0 };
      break;
    case "suivre": {
      if (g.suivre === null) return false;
      miser(d, p, g.suivre);
      j.dernier = { geste, montant: j.mise };
      break;
    }
    case "relancer": {
      if (!g.relancer || montant < g.relancer.min || montant > g.relancer.max || montant !== Math.floor(montant)) return false;
      if (montant === g.relancer.max) return jouer(d, p, "tapis");
      miser(d, p, montant - j.mise);
      d.relance = montant - d.plusHaute;
      d.plusHaute = montant;
      for (const o of d.joueurs) if (o && o !== j) o.aParle = false;
      j.dernier = { geste, montant };
      break;
    }
    case "tapis": {
      const avant = d.plusHaute;
      miser(d, p, j.tapis);
      if (j.mise > avant) {
        // Une relance entière rouvre la parole à tous ; un tapis plus court seulement à ceux qui n'ont pas suivi.
        if (j.mise - avant >= d.relance) {
          d.relance = j.mise - avant;
          for (const o of d.joueurs) if (o && o !== j) o.aParle = false;
        }
        d.plusHaute = j.mise;
      }
      j.dernier = { geste, montant: j.mise };
      break;
    }
  }
  j.aParle = true;
  suite(d, p);
  return true;
}

/** Il reste quelqu'un qui doit parler dans ce tour d'enchères. */
function resteAParler(d: Donne): boolean {
  const parleurs = d.joueurs.map((_, p) => p).filter((p) => peutParler(d, p));
  if (parleurs.length === 0) return false;
  // Un seul joueur qui peut encore miser, et rien à suivre pour lui : personne ne peut plus le relancer.
  if (parleurs.length === 1) {
    const j = d.joueurs[parleurs[0]!]!;
    return j.mise < d.plusHaute;
  }
  return parleurs.some((p) => {
    const j = d.joueurs[p]!;
    return !j.aParle || j.mise < d.plusHaute;
  });
}

function suite(d: Donne, apres: number): void {
  const restants = d.joueurs.map((_, p) => p).filter((p) => enJeu(d, p));
  if (restants.length === 1) {
    // Tous les autres se sont couchés : le dernier ramasse tout, sans rien montrer.
    ramasser(d);
    const total = d.joueurs.reduce((s, j) => s + (j?.engage ?? 0), 0);
    d.gains = [{ place: restants[0]!, montant: total, pot: 0, main: null }];
    d.joueurs[restants[0]!]!.tapis += total;
    d.fini = true;
    d.aQui = null;
    return;
  }
  if (resteAParler(d)) {
    d.aQui = suivante(d, apres, (p) => peutParler(d, p) && (!d.joueurs[p]!.aParle || d.joueurs[p]!.mise < d.plusHaute));
    return;
  }
  finirLesEnchères(d);
}

/** Les mises du tour vont au milieu (elles restent comptées dans `engage`). */
function ramasser(d: Donne): void {
  for (const j of d.joueurs) if (j) j.mise = 0;
}

const CARTES_DU_TOUR: Record<Exclude<TourDeLaDonne, "abattage">, [TourDeLaDonne, number]> = { preflop: ["flop", 3], flop: ["turn", 1], turn: ["river", 1], river: ["abattage", 0] };

/** Le tour d'enchères est fini : le tour suivant, ou l'abattage (le tableau se retourne jusqu'au bout si plus personne ne parle). */
function finirLesEnchères(d: Donne): void {
  for (;;) {
    ramasser(d);
    if (d.tour === "abattage") break;
    const [prochain, n] = CARTES_DU_TOUR[d.tour];
    d.tour = prochain;
    if (prochain === "abattage") break;
    if (d.paquet.length) d.paquet.shift(); // la carte brûlée
    for (let k = 0; k < n; k++) d.tableau.push(carteDuNombre(d.paquet.shift()!));
    d.plusHaute = 0;
    d.relance = d.grosse;
    for (const j of d.joueurs) {
      if (!j) continue;
      j.aParle = false;
      if (!j.couche) j.dernier = null;
    }
    if (resteAParler(d)) {
      d.aQui = suivante(d, d.bouton, (p) => peutParler(d, p));
      return;
    }
  }
  abattage(d);
}

/** Les pots : le principal, puis un pot d'à-côté à chaque tapis plus court que les autres mises. */
export function potsDeLaDonne(d: Pick<Donne, "joueurs">): PotDeLaDonne[] {
  const niveaux = [...new Set(d.joueurs.filter((j): j is JoueurDeLaDonne => !!j && j.engage > 0 && !j.couche).map((j) => j.engage))].sort((a, b) => a - b);
  const pots: PotDeLaDonne[] = [];
  let avant = 0;
  for (const niveau of niveaux) {
    let montant = 0;
    d.joueurs.forEach((j) => {
      if (j) montant += Math.max(0, Math.min(j.engage, niveau) - avant);
    });
    const places = d.joueurs.map((j, p) => (j && !j.couche && j.engage >= niveau ? p : -1)).filter((p) => p >= 0);
    const dernier = pots.at(-1);
    if (dernier && dernier.places.length === places.length) dernier.montant += montant;
    else if (montant > 0) pots.push({ montant, places });
    avant = niveau;
  }
  // Ce que des joueurs couchés ont misé au-delà du plus gros tapis encore en jeu va au dernier pot.
  const total = d.joueurs.reduce((s, j) => s + (j?.engage ?? 0), 0);
  const compte = pots.reduce((s, p) => s + p.montant, 0);
  if (pots.length && total > compte) pots.at(-1)!.montant += total - compte;
  return pots;
}

/** L'abattage : chaque pot va à la meilleure main parmi ceux qui peuvent le gagner ; partagé à égalité, le jeton de trop au premier à gauche du bouton. */
function abattage(d: Donne): void {
  d.tour = "abattage";
  d.aQui = null;
  const mains = new Map<number, MainDeLaTable>();
  for (let p = 0; p < d.joueurs.length; p++) if (enJeu(d, p)) mains.set(p, meilleureMain([...d.joueurs[p]!.cartes, ...d.tableau]));
  d.montrees = [...mains.keys()];
  const gains: GainDeLaDonne[] = [];
  potsDeLaDonne(d).forEach((pot, i) => {
    const meilleure = Math.max(...pot.places.map((p) => mains.get(p)!.valeur));
    const gagnants = pot.places.filter((p) => mains.get(p)!.valeur === meilleure);
    // dans l'ordre à partir de la gauche du bouton
    gagnants.sort((a, b) => ((a - d.bouton - 1 + 60) % d.joueurs.length) - ((b - d.bouton - 1 + 60) % d.joueurs.length));
    const part = Math.floor(pot.montant / gagnants.length);
    let reste = pot.montant - part * gagnants.length;
    for (const p of gagnants) {
      const m = part + (reste-- > 0 ? 1 : 0);
      d.joueurs[p]!.tapis += m;
      gains.push({ place: p, montant: m, pot: i, main: mains.get(p)! });
    }
  });
  d.gains = gains;
  d.fini = true;
}
