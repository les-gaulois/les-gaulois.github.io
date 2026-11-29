/**
 * Les règles de la machine du forgeron, reprises au chiffre près de la maquette validée (`c2/jeux/machine/tirage.js`) :
 * le résultat se tire d'abord, sur 1 000 : trois statères d'or 100 fois la mise 2 fois sur 1 000, trois torques d'or 20 fois
 * 1 fois sur 100, trois enseignes au sanglier 5 fois 4 fois sur 100, trois amphores 2 fois 1 fois sur 10, le gui au premier
 * rouleau rend la mise 1 fois sur 5, rien 648 fois sur 1 000. Le jeu rend en moyenne exactement la mise. Puis les neuf cases
 * se prennent au hasard parmi toutes celles qui donnent ce résultat, sans rien arranger : jamais de « presque gagné »
 * fabriqué. Le serveur tire les deux (`jouer_machine`) ; ces règles disent ce qu'il rend et vérifient l'image.
 */
import type { ForgeDeLaMachine, FournaiseDeLaMachine, ResultatDeLaMachine } from "../contrat-casino";

/** Les symboles 0 à 4 : statère d'or, torque d'or, enseigne au sanglier, amphore, gui. */
export const SYMBOLES_DE_LA_MACHINE = 5;
/** Ce que rend chaque résultat payant, en fois la mise. */
export const FOIS_DE_LA_MACHINE: readonly number[] = [100, 20, 5, 2, 1];
/** Leurs chances sur 1 000 ; le reste, 648, ne donne rien. */
export const SUR_MILLE_DE_LA_MACHINE: readonly number[] = [2, 10, 40, 100, 200];

/** Le résultat pour un nombre tiré de 0 à 999 : les résultats payants à la suite, du plus rare au plus courant, puis rien. */
export function resultatDuTirage(r: number): ResultatDeLaMachine {
  let reste = r;
  for (let i = 0; i < SUR_MILLE_DE_LA_MACHINE.length; i++) {
    const sur = SUR_MILLE_DE_LA_MACHINE[i]!;
    if (reste < sur) return i as ResultatDeLaMachine;
    reste -= sur;
  }
  return -1;
}

/** Ce que rend un tirage, mise comprise. */
export const renduDeLaMachine = (mise: number, resultat: ResultatDeLaMachine): number => (resultat < 0 ? 0 : mise * FOIS_DE_LA_MACHINE[resultat]!);

/**
 * Les neuf cases, par rouleau puis de haut en bas, prises au hasard parmi celles qui donnent ce résultat. `entier(n)` : un
 * entier sans biais de 0 à n - 1.
 */
export function casesDuResultat(resultat: ResultatDeLaMachine, entier: (n: number) => number): [number, number, number][] {
  const un = () => entier(SYMBOLES_DE_LA_MACHINE);
  let m: number[];
  if (resultat >= 0 && resultat < 4) m = [resultat, resultat, resultat];
  else if (resultat === 4) {
    do m = [4, un(), un()];
    while (m[1] === 4 && m[2] === 4);
  } else {
    do m = [entier(4), un(), un()];
    while (m[0] === m[1] && m[1] === m[2]);
  }
  return m.map((milieu): [number, number, number] => [un(), milieu, un()]);
}

/** Ce que dit la ligne du milieu : sert à vérifier que l'image montre bien le résultat tiré. */
export function lireLaLigne(cases: readonly (readonly number[])[]): ResultatDeLaMachine {
  const a = cases[0]?.[1];
  const b = cases[1]?.[1];
  const d = cases[2]?.[1];
  if (a === undefined || b === undefined || d === undefined) return -1;
  if (a === b && b === d && a < 4) return a as ResultatDeLaMachine;
  if (a === 4 && !(b === 4 && d === 4)) return 4;
  return -1;
}

/* ---------- Les trois forges et la fournaise (maquette validée par le pilote le 28 novembre 2026, « construit ») ---------- */

/**
 * Chaque forge a sa table, sur 10 000 tirages, pour les cinq résultats de la ligne (trois statères, trois torques, trois
 * enseignes, trois amphores, le gui) ; dans les trois, la fournaise sort 100 fois sur 10 000 et rend en moyenne 16,5 fois la
 * mise (`FOIS_MOYENNES_DE_LA_FOURNAISE`). Chaque table est faite pour que la forge rende exactement la mise :
 * la somme des « fois × chances » de la ligne vaut 8 350 sur 10 000, la fournaise les 1 650 qui restent.
 */
export const FORGES: readonly ForgeDeLaMachine[] = ["douce", "vive", "ardente"];
export interface TableDeLaForge {
  /** Ce que rend chaque résultat de la ligne (0 à 4), mise comprise, en fois la mise. */
  fois: readonly number[];
  /** Leurs chances sur 10 000. */
  sur: readonly number[];
}
export const SUR_DIX_MILLE = 10_000;
export const TABLES_DES_FORGES: Readonly<Record<ForgeDeLaMachine, TableDeLaForge>> = {
  douce: { fois: [25, 10, 5, 2, 1], sur: [40, 80, 150, 1400, 3000] },
  vive: { fois: [100, 20, 5, 2, 1], sur: [20, 80, 150, 1000, 2000] },
  ardente: { fois: [250, 50, 10, 3, 1], sur: [4, 40, 200, 700, 1250] },
};
/** Le symbole de la braise, sixième des cases (0 à 4 : ceux de la ligne). */
export const BRAISE = 5;
export const SYMBOLES_DES_FORGES = 6;
/** Le résultat « fournaise ». */
export const FOURNAISE = 5;
/** La fournaise : 100 fois sur 10 000, dans les trois forges. */
export const FOURNAISE_SUR_DIX_MILLE = 100;
/** Les coups de marteau d'une fournaise : chaque braise nouvelle les remet à trois. */
export const COUPS_DE_MARTEAU = 3;
/** Le nombre de braises à la fin de la fournaise (3 à 9), chances sur 100 ; en moyenne 4. */
export const BRAISES_A_LA_FIN: readonly (readonly [braises: number, sur: number])[] = [
  [3, 50],
  [4, 24],
  [5, 13],
  [6, 6],
  [7, 4],
  [8, 2],
  [9, 1],
];
/** Ce que vaut chaque braise, en fois la mise, chances sur 100 ; en moyenne 4. */
export const VALEURS_DES_BRAISES: readonly (readonly [fois: number, sur: number])[] = [
  [1, 30],
  [2, 25],
  [3, 15],
  [5, 15],
  [10, 10],
  [20, 5],
];
/** La forge blanche : les neuf cases remplies ajoutent 50 fois la mise. */
export const FORGE_BLANCHE = 50;
/** Le plus que peut rendre une fournaise : neuf braises de 20 et la forge blanche. */
export const FOIS_AU_PLUS_DE_LA_FOURNAISE = 9 * 20 + FORGE_BLANCHE;

/** Tire selon une table de chances (dont la somme est `total`), avec `entier(n)` sans biais. */
function selon<T>(table: readonly (readonly [T, number])[], entier: (n: number) => number): T {
  const total = table.reduce((a, [, n]) => a + n, 0);
  let r = entier(total);
  for (const [v, n] of table) {
    if (r < n) return v;
    r -= n;
  }
  return table[table.length - 1]![0];
}

/** Le résultat pour un nombre tiré de 0 à 9 999 dans une forge : la ligne, du plus rare au plus courant, puis la fournaise, puis rien. */
export function resultatDeLaForge(r: number, forge: ForgeDeLaMachine): ResultatDeLaMachine {
  const t = TABLES_DES_FORGES[forge];
  let reste = r;
  for (let i = 0; i < t.sur.length; i++) {
    if (reste < t.sur[i]!) return i as ResultatDeLaMachine;
    reste -= t.sur[i]!;
  }
  return reste < FOURNAISE_SUR_DIX_MILLE ? FOURNAISE : -1;
}

/** Ce que rend un résultat de la ligne dans une forge, en fois la mise (la fournaise se compte à part). */
export const foisDeLaForge = (forge: ForgeDeLaMachine, r: ResultatDeLaMachine): number => (r < 0 || r === FOURNAISE ? 0 : TABLES_DES_FORGES[forge].fois[r]!);

/**
 * Ce que disent neuf cases de 0 à 5 : trois braises n'importe où, la fournaise ; une au plus, la ligne du milieu ; `null`
 * pour ce qu'un tirage ne montre jamais : deux braises (un « presque la fournaise » sur un tirage perdu sur trois, vu à la
 * relecture du 28 novembre 2026), quatre ou plus, ou trois braises avec une ligne qui paie.
 */
export function lireLesCases(cases: readonly (readonly number[])[]): ResultatDeLaMachine | null {
  const braises = cases.reduce((n, r) => n + r.filter((s) => s === BRAISE).length, 0);
  const ligne = lireLaLigne(cases);
  if (braises === 2 || braises > 3) return null;
  if (braises === 3) return ligne === -1 ? FOURNAISE : null;
  return ligne;
}

/**
 * Les neuf cases d'un résultat, prises au hasard parmi toutes celles qui le montrent (chaque case est l'un des six symboles,
 * sans poids) : on tire, et on recommence tant que les cases ne disent pas ce résultat. Rien n'est arrangé, jamais de
 * « presque gagné » fabriqué.
 */
export function casesDeLaForge(resultat: ResultatDeLaMachine, entier: (n: number) => number): [number, number, number][] {
  const un = (): number => entier(SYMBOLES_DES_FORGES);
  for (;;) {
    const milieu = resultat >= 0 && resultat < 4 ? [resultat, resultat, resultat] : resultat === 4 ? [4, un(), un()] : [un(), un(), un()];
    const cases = milieu.map((m): [number, number, number] => [un(), m, un()]);
    if (lireLesCases(cases) === resultat) return cases;
  }
}

/** Le coefficient binomial, petit : n parmi k. */
const parmi = (n: number, k: number): number => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
};

/**
 * La fournaise après trois braises : le nombre de braises à la fin et leurs valeurs se tirent d'abord (`BRAISES_A_LA_FIN`,
 * `VALEURS_DES_BRAISES`), puis les coups de marteau s'écrivent pour ce nombre, au hasard parmi toutes les suites possibles
 * (chaque braise nouvelle remet les coups à trois ; trois coups sans braise, ou les neuf cases remplies, et c'est fini).
 */
export function tirerLaFournaise(cases: readonly (readonly number[])[], entier: (n: number) => number): FournaiseDeLaMachine {
  const depart: number[] = [];
  cases.forEach((r, i) => r.forEach((s, j) => s === BRAISE && depart.push(i * 3 + j)));
  const fin = selon(BRAISES_A_LA_FIN, entier);
  const valeurs = Array.from({ length: fin }, () => selon(VALEURS_DES_BRAISES, entier));
  const libres = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => !depart.includes(c));
  const nouvelles = fin - depart.length;
  const coups: number[][] = [];
  const ordre = [...depart];
  if (nouvelles > 0) {
    // m coups qui posent des braises : chaque suite (m parts, et 0 à 2 coups vides avant chacune) a la même chance.
    const poids = Array.from({ length: nouvelles }, (_, i): [number, number] => [i + 1, parmi(nouvelles - 1, i) * 3 ** (i + 1)]);
    const m = selon(poids, entier);
    const coupes: number[] = [];
    const possibles = Array.from({ length: nouvelles - 1 }, (_, i) => i + 1);
    for (let i = 0; i < m - 1; i++) coupes.push(possibles.splice(entier(possibles.length), 1)[0]!);
    coupes.sort((a, b) => a - b);
    const bornes = [0, ...coupes, nouvelles];
    for (let p = 0; p < m; p++) {
      for (let v = entier(3); v > 0; v--) coups.push([]);
      const ici: number[] = [];
      for (let h = bornes[p + 1]! - bornes[p]!; h > 0; h--) ici.push(libres.splice(entier(libres.length), 1)[0]!);
      ici.sort((a, b) => a - b);
      coups.push(ici);
      ordre.push(...ici);
    }
  }
  if (fin < 9) for (let i = 0; i < COUPS_DE_MARTEAU; i++) coups.push([]);
  return { braises: ordre.map((c, i) => ({ case: c, fois: valeurs[i]! })), coups, blanche: fin === 9 };
}

/** Ce que rend une fournaise, en fois la mise : la somme de ses braises, et 50 de plus pour la forge blanche. */
export const foisDeLaFournaise = (f: FournaiseDeLaMachine): number => f.braises.reduce((a, b) => a + b.fois, 0) + (f.blanche ? FORGE_BLANCHE : 0);

/**
 * Ce que rend en moyenne la fournaise, en fois la mise, compté exactement : (braises en moyenne × valeur moyenne) plus la
 * forge blanche, en dix-millièmes : 4 × 4 + 1 sur 100 de 50 = 16,5.
 */
export const FOIS_MOYENNES_DE_LA_FOURNAISE =
  (BRAISES_A_LA_FIN.reduce((a, [k, n]) => a + k * n, 0) * VALEURS_DES_BRAISES.reduce((a, [v, n]) => a + v * n, 0) + (BRAISES_A_LA_FIN.find(([k]) => k === 9)?.[1] ?? 0) * FORGE_BLANCHE * 100) / 10_000;

/** Ce que rend une forge en moyenne, pour 1 misé, compté exactement (1 pour chacune). */
export const renduMoyenDeLaForge = (forge: ForgeDeLaMachine): number => {
  const t = TABLES_DES_FORGES[forge];
  return (t.fois.reduce((a, f, i) => a + f * t.sur[i]!, 0) + FOURNAISE_SUR_DIX_MILLE * FOIS_MOYENNES_DE_LA_FOURNAISE) / SUR_DIX_MILLE;
};

/** Une forge connue ? (le serveur refuse les autres avant toute mise). */
export const estUneForge = (v: unknown): v is ForgeDeLaMachine => typeof v === "string" && (FORGES as readonly string[]).includes(v);

/** Les chances d'un résultat dans une forge, sur 10 000 : celles de sa ligne, celles de la fournaise, ou ce qui reste pour rien. */
export const surDixMilleDeLaForge = (forge: ForgeDeLaMachine, r: ResultatDeLaMachine): number => {
  const t = TABLES_DES_FORGES[forge];
  if (r === FOURNAISE) return FOURNAISE_SUR_DIX_MILLE;
  if (r < 0) return SUR_DIX_MILLE - FOURNAISE_SUR_DIX_MILLE - t.sur.reduce((a, b) => a + b, 0);
  return t.sur[r]!;
};

const FOIS_DES_BRAISES: ReadonlySet<number> = new Set(VALEURS_DES_BRAISES.map(([f]) => f));

/**
 * Une fournaise relue sans confiance (le robot de Discord la recompte avant d'annoncer un gain) : `null` si elle ne suit pas
 * les règles de `tirerLaFournaise` pour ces cases. Les cases montrent trois braises et une ligne qui ne paie pas ; les trois
 * premières braises sont les leurs, dans l'ordre des cases ; chaque coup de marteau pose les braises qui suivent (des cases
 * libres, de la plus petite à la plus grande) ou rien ; une braise nouvelle remet les coups à trois ; la fournaise finit à
 * trois coups sans braise ou les neuf cases remplies, ni plus tôt ni plus tard ; chaque braise vaut une valeur de
 * `VALEURS_DES_BRAISES` ; `blanche` dit les neuf cases remplies.
 */
export function lireLaFournaise(cases: readonly (readonly number[])[], brut: unknown): FournaiseDeLaMachine | null {
  if (lireLesCases(cases) !== FOURNAISE || !brut || typeof brut !== "object") return null;
  const { braises, coups, blanche } = brut as Record<string, unknown>;
  if (!Array.isArray(braises) || !Array.isArray(coups) || typeof blanche !== "boolean" || braises.length > 9) return null;
  const lues: { case: number; fois: number }[] = [];
  for (const b of braises) {
    if (!b || typeof b !== "object") return null;
    const { case: c, fois } = b as Record<string, unknown>;
    if (typeof c !== "number" || !Number.isInteger(c) || c < 0 || c > 8 || typeof fois !== "number" || !FOIS_DES_BRAISES.has(fois)) return null;
    lues.push({ case: c, fois });
  }
  if (new Set(lues.map((b) => b.case)).size !== lues.length) return null;
  const depart: number[] = [];
  cases.forEach((r, i) => r.forEach((s, j) => s === BRAISE && depart.push(i * 3 + j)));
  if (lues.length < depart.length || depart.some((c, i) => lues[i]!.case !== c)) return null;
  let posees = depart.length;
  let reste = COUPS_DE_MARTEAU;
  const lus: number[][] = [];
  for (const coup of coups) {
    // la fournaise est déjà finie : plus aucun coup
    if (reste === 0 || posees === 9 || !Array.isArray(coup)) return null;
    const attendu = lues.slice(posees, posees + coup.length).map((b) => b.case);
    if (attendu.length !== coup.length || coup.some((c, i) => c !== attendu[i] || (i > 0 && c <= attendu[i - 1]!))) return null;
    if (coup.length) {
      posees += coup.length;
      reste = COUPS_DE_MARTEAU;
    } else reste--;
    lus.push([...attendu]);
  }
  if (posees !== lues.length || (posees < 9 && reste !== 0) || blanche !== (posees === 9)) return null;
  return { braises: lues, coups: lus, blanche };
}
