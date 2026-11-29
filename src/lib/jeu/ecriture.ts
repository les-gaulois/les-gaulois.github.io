/**
 * L'écriture en pixels du kit de « Mon Gaulois » : des capitales de 5 cases sur 7 (la cédille descend d'une case), celles de
 * la maquette validée par le pilote (planche de Claude Fable 5.2, 19-21 novembre 2026). Elle écrit les mots du cadre du jeu
 * (menu, rubans, chiffres de « Ma carte », pastilles) ; les textes des parties restent en lettres du site, lisibles et
 * sélectionnables. Chaque mot écrit en cases a son texte pour les lecteurs d'écran à côté (`Px.tsx`, `jeu.ts`).
 *
 * Deux façons d'écrire :
 * - `masqueDuTexte` : les lettres seules, en blanc, pour un masque CSS dont la feuille donne la couleur (`.jeu-px`, 16-jeu.css) :
 *   le texte suit alors le thème sans être redessiné ;
 * - `ecrire` : les lettres dans une couleur, avec leur ombre ou leur cerne, pour les dessins qui l'embarquent (étiquettes,
 *   compteur, cases).
 *
 * Depuis le 29 novembre 2026 (« La frappée », choisie par le pilote sur maquette parmi trois écritures plus détaillées), les
 * mots du cadre du jeu (`Px`, `motEnPixels`, les mots de l'accueil) s'écrivent avec `ecrireFrappe` : des capitales grasses de
 * 10 cases de haut (4 à 7 de large), trait double, en bandes de métal du clair au sombre, un éclat au coin de chaque trait. Ces petites capitales
 * de 5 × 7 restent celles des jauges de 13 cases, des pastilles et des dessins (cartes du duel, casino, loterie), où une
 * lettre de 10 cases ne tient pas.
 */
import { lireCouleur, Planche, R } from "./planche";

/** La hauteur d'une ligne écrite, cédille comprise. */
export const HAUTEUR_DES_LETTRES = 8;

const BRUT: Readonly<Record<string, string>> = {
  A: ".###./#...#/#...#/#####/#...#/#...#/#...#",
  B: "####./#...#/#...#/####./#...#/#...#/####.",
  C: ".####/#..../#..../#..../#..../#..../.####",
  D: "####./#...#/#...#/#...#/#...#/#...#/####.",
  E: "#####/#..../#..../####./#..../#..../#####",
  F: "#####/#..../#..../####./#..../#..../#....",
  G: ".####/#..../#..../#.###/#...#/#...#/.###.",
  H: "#...#/#...#/#...#/#####/#...#/#...#/#...#",
  I: "###/.#./.#./.#./.#./.#./###",
  J: "..###/...#./...#./...#./...#./#..#./.##..",
  K: "#...#/#..#./#.#../##.../#.#../#..#./#...#",
  L: "#..../#..../#..../#..../#..../#..../#####",
  M: "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#",
  N: "#...#/##..#/##..#/#.#.#/#..##/#..##/#...#",
  O: ".###./#...#/#...#/#...#/#...#/#...#/.###.",
  P: "####./#...#/#...#/####./#..../#..../#....",
  Q: ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#",
  R: "####./#...#/#...#/####./#.#../#..#./#...#",
  S: ".####/#..../#..../.###./....#/....#/####.",
  T: "#####/..#../..#../..#../..#../..#../..#..",
  U: "#...#/#...#/#...#/#...#/#...#/#...#/.###.",
  V: "#...#/#...#/#...#/#...#/#...#/.#.#./..#..",
  W: "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#",
  X: "#...#/#...#/.#.#./..#../.#.#./#...#/#...#",
  Y: "#...#/#...#/.#.#./..#../..#../..#../..#..",
  Z: "#####/....#/...#./..#../.#.../#..../#####",
  "0": ".###./#...#/#..##/#.#.#/##..#/#...#/.###.",
  "1": "..#../.##../..#../..#../..#../..#../.###.",
  "2": ".###./#...#/....#/...#./..#../.#.../#####",
  "3": "####./....#/....#/.###./....#/....#/####.",
  "4": "...#./..##./.#.#./#..#./#####/...#./...#.",
  "5": "#####/#..../####./....#/....#/#...#/.###.",
  "6": ".###./#..../#..../####./#...#/#...#/.###.",
  "7": "#####/....#/...#./..#../..#../..#../..#..",
  "8": ".###./#...#/#...#/.###./#...#/#...#/.###.",
  "9": ".###./#...#/#...#/.####/....#/....#/.###.",
  " ": "../../../../../../..",
  ".": "./././././#/#",
  ",": "../../../../../.#/.#",
  ":": "././#/./#/./.",
  "!": "#/#/#/#/#/./#",
  "?": ".###./#...#/....#/...#./..#../...../..#..",
  "+": ".../.../.#./###/.#./.../...",
  "-": ".../.../.../###/.../.../...",
  "/": "..#/..#/.#./.#./.#./#../#..",
  "%": "#..#/#..#/..#./.##./.#../#..#/#..#",
  "'": "#/#/./././.",
  '"': "#.#/#.#/.../.../.../.../...",
  "(": ".#/#./#./#./#./#./.#",
  ")": "#./.#/.#/.#/.#/.#/#.",
  "[": "##/#./#./#./#./#./##",
  "]": "##/.#/.#/.#/.#/.#/##",
  "É": "..##./...../#####/#..../####./#..../#####",
  "È": ".##../...../#####/#..../####./#..../#####",
  "Ê": ".###./...../#####/#..../####./#..../#####",
  "Ë": ".#.#./...../#####/#..../####./#..../#####",
  "À": ".##../...../.###./#...#/#####/#...#/#...#",
  "Â": ".###./...../.###./#...#/#####/#...#/#...#",
  "Ô": ".###./...../.###./#...#/#...#/#...#/.###.",
  "Î": "###/.../###/.#./.#./.#./###",
  "Ï": "#.#/.../###/.#./.#./.#./###",
  "Ù": ".##../...../#...#/#...#/#...#/#...#/.###.",
  "Û": ".###./...../#...#/#...#/#...#/#...#/.###.",
  "Ü": ".#.#./...../#...#/#...#/#...#/#...#/.###.",
};

interface Glyphe {
  largeur: number;
  lignes: string[];
  /** La rangée sous la ligne : la cédille. */
  sous?: string;
}

const GLYPHES = new Map<string, Glyphe>(Object.entries(BRUT).map(([ch, t]) => [ch, { largeur: t.split("/")[0]!.length, lignes: t.split("/") }]));
GLYPHES.set("Ç", { largeur: 5, lignes: BRUT["C"]!.split("/"), sous: "..#.." });
const INCONNU = GLYPHES.get("?")!;

/** Les signes que l'écriture sait tracer. */
export const SIGNES_CONNUS: ReadonlySet<string> = new Set(GLYPHES.keys());

/** Un texte mis en capitales que l'écriture sait tracer : « Œ » devient « OE », les guillemets et apostrophes typographiques les droits. */
export function enCapitales(texte: string): string {
  return texte
    .toUpperCase()
    .replace(/Œ/g, "OE")
    .replace(/Æ/g, "AE")
    .replace(/[’‘]/g, "'")
    .replace(/«\s*/g, '"')
    .replace(/\s*»/g, '"')
    .replace(/[“”]/g, '"')
    .replace(/\s/g, " ")
    .replace(/[–—]/g, "-");
}

const glyphe = (ch: string): Glyphe => GLYPHES.get(ch) ?? INCONNU;

/** La largeur d'un texte, en cases, une case entre deux signes. */
export function largeurDuTexte(texte: string): number {
  let w = 0;
  for (const ch of texte) w += glyphe(ch).largeur + 1;
  return Math.max(1, w - 1);
}

/** Les signes d'un texte que l'écriture ne sait pas tracer (ils s'écriraient « ? »). */
export function signesInconnus(texte: string): string[] {
  return [...new Set([...texte].filter((ch) => !GLYPHES.has(ch)))];
}

function tracer(g: Planche, texte: string, x0: number, y0: number, coul: string): void {
  let x = x0;
  for (const ch of texte) {
    const gl = glyphe(ch);
    gl.lignes.forEach((ligne, y) => {
      for (let i = 0; i < ligne.length; i++) if (ligne[i] === "#") R(g, x + i, y0 + y, 1, 1, coul);
    });
    if (gl.sous) for (let i = 0; i < gl.sous.length; i++) if (gl.sous[i] === "#") R(g, x + i, y0 + 7, 1, 1, coul);
    x += gl.largeur + 1;
  }
}

/** Les lettres seules, en blanc, sur 8 cases de haut : le masque d'un mot (la couleur vient de la feuille de style). */
export function masqueDuTexte(texte: string): Planche {
  const c = new Planche(largeurDuTexte(texte), HAUTEUR_DES_LETTRES);
  tracer(c, texte, 0, 0, "#ffffff");
  return c;
}

/**
 * Un texte dans une couleur, sur 9 cases de haut. `ombre` : son ombre d'une case dessous. `cerne` : un contour d'une case
 * tout autour (la planche a alors une case de plus de chaque côté).
 */
export function ecrire(texte: string, coul: string, ombre: string | null = null, cerne: string | null = null): Planche {
  const c = new Planche(largeurDuTexte(texte) + (cerne ? 2 : 0), 9 + (cerne ? 1 : 0));
  if (cerne) {
    for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]] as const) tracer(c, texte, dx, dy, cerne);
    tracer(c, texte, 1, 1, coul);
    return c;
  }
  if (ombre) tracer(c, texte, 0, 1, ombre);
  tracer(c, texte, 0, 0, coul);
  return c;
}

/** Coupe un texte en lignes de `max` cases au plus, sans couper un mot ; `n` lignes au plus. */
export function lignesDuTexte(texte: string, max: number, n = 3): string[] {
  const lignes: string[] = [];
  let cours = "";
  for (const mot of texte.split(" ")) {
    const essai = cours ? `${cours} ${mot}` : mot;
    if (largeurDuTexte(essai) <= max || !cours) cours = essai;
    else {
      lignes.push(cours);
      cours = mot;
    }
  }
  lignes.push(cours);
  return lignes.slice(0, n);
}

/** Un nombre écrit à la française, une espace entre les milliers : « 12 480 ». */
export const nombreEcrit = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// ---------- La frappée (29 novembre 2026) ----------

/** La hauteur d'une lettre frappée, puis celle d'une ligne, la queue du Q et la cédille comprises. */
export const CORPS_FRAPPE = 10;
export const HAUTEUR_FRAPPEE = 11;

/** Les capitales accentuées : l'accent sur deux rangées, une rangée vide, la lettre resserrée sur sept. */
const E7 = "#####/#####/##.../####./##.../#####/#####";
const A7 = ".###./##.##/##.##/#####/##.##/##.##/##.##";
const O7 = ".####./######/##..##/##..##/##..##/######/.####.";
const I7 = "####/####/.##./.##./.##./####/####";
const U7 = "##.##/##.##/##.##/##.##/##.##/#####/.###.";

const FRAPPEE: Readonly<Record<string, string>> = {
  // Une arche ouverte dès la deuxième rangée : le A ne se confond pas avec le R, panse pleine en haut (relecture du 29 novembre).
  A: ".###./##.##/##.##/##.##/#####/#####/##.##/##.##/##.##/##.##",
  B: "####./#####/##.##/##.##/####./#####/##.##/##.##/#####/####.",
  C: ".####/#####/##.../##.../##.../##.../##.../##.../#####/.####",
  D: "####./#####/##.##/##.##/##.##/##.##/##.##/##.##/#####/####.",
  E: "#####/#####/##.../##.../####./####./##.../##.../#####/#####",
  F: "#####/#####/##.../##.../####./####./##.../##.../##.../##...",
  G: ".####/#####/##.../##.../##.##/##.##/##.##/##.##/#####/.####",
  H: "##.##/##.##/##.##/##.##/#####/#####/##.##/##.##/##.##/##.##",
  I: "####/####/.##./.##./.##./.##./.##./.##./####/####",
  J: "..###/..###/...##/...##/...##/...##/...##/##.##/#####/.###.",
  K: "##.##/##.##/##.##/####./###../###../####./##.##/##.##/##.##",
  L: "##.../##.../##.../##.../##.../##.../##.../##.../#####/#####",
  M: "##...##/###.###/#######/##.#.##/##...##/##...##/##...##/##...##/##...##/##...##",
  N: "##..##/###.##/###.##/###.##/######/######/##.###/##.###/##.###/##..##",
  O: ".####./######/##..##/##..##/##..##/##..##/##..##/##..##/######/.####.",
  P: "####./#####/##.##/##.##/#####/####./##.../##.../##.../##...",
  Q: ".####./######/##..##/##..##/##..##/##..##/##.###/##.###/######/.#####",
  // La jambe en biais (rangées 6 et 7) : le R se lit du premier coup à côté du A.
  R: "####./#####/##.##/##.##/#####/###../##.#./##.##/##.##/##.##",
  S: ".####/#####/##.../##.../####./.####/...##/...##/#####/####.",
  T: "######/######/..##../..##../..##../..##../..##../..##../..##../..##..",
  U: "##.##/##.##/##.##/##.##/##.##/##.##/##.##/##.##/#####/.###.",
  V: "##..##/##..##/##..##/##..##/##..##/##..##/.####./.####./..##../..##..",
  W: "##...##/##...##/##...##/##...##/##...##/##...##/##.#.##/#######/###.###/##...##",
  X: "##..##/##..##/.####./.####./..##../..##../.####./.####./##..##/##..##",
  Y: "##..##/##..##/##..##/.####./.####./..##../..##../..##../..##../..##..",
  Z: "#####/#####/...##/..##./..##./.##../##.../##.../#####/#####",
  "0": ".###./#####/##.##/##.##/##.##/##.##/##.##/##.##/#####/.###.",
  "1": "..##./.###./####./..##./..##./..##./..##./..##./#####/#####",
  "2": ".###./#####/##.##/...##/..###/.###./###../##.../#####/#####",
  "3": "####./#####/...##/...##/.###./.####/...##/...##/#####/####.",
  "4": "##.##/##.##/##.##/##.##/#####/#####/...##/...##/...##/...##",
  "5": "#####/#####/##.../####./#####/...##/...##/##.##/#####/.###.",
  "6": ".####/#####/##.../##.../####./#####/##.##/##.##/#####/.###.",
  "7": "#####/#####/...##/...##/..##./..##./.##../.##../.##../.##..",
  "8": ".###./#####/##.##/##.##/.###./#####/##.##/##.##/#####/.###.",
  "9": ".###./#####/##.##/##.##/#####/.####/...##/...##/#####/####.",
  " ": ".../.../.../.../.../.../.../.../.../...",
  ".": "../../../../../../../../##/##",
  ",": "../../../../../../../../##/##",
  ":": "../../##/##/../../##/##/../..",
  "!": "##/##/##/##/##/##/##/../##/##",
  "?": ".###./#####/##.##/...##/..###/.##../.##../...../.##../.##..",
  "+": "....../....../..##../..##../######/######/..##../..##../....../......",
  "-": "..../..../..../..../####/####/..../..../..../....",
  "/": "...##/...##/..##./..##./..##./.##../.##../.##../##.../##...",
  "%": "##..##/##..##/...##./...##./..##../..##../.##.../.##.../##..##/##..##",
  "'": "##/##/##/../../../../../../..",
  '"': "##.##/##.##/##.##/...../...../...../...../...../...../.....",
  "(": ".##/##./##./##./##./##./##./##./##./.##",
  ")": "##./.##/.##/.##/.##/.##/.##/.##/.##/##.",
  "[": "###/##./##./##./##./##./##./##./##./###",
  "]": "###/.##/.##/.##/.##/.##/.##/.##/.##/###",
  É: `...##/..##./...../${E7}`,
  È: `##.../.##../...../${E7}`,
  Ê: `.###./##.##/...../${E7}`,
  Ë: `##.##/##.##/...../${E7}`,
  À: `##.../.##../...../${A7}`,
  Â: `.###./##.##/...../${A7}`,
  Ô: `.####./##..##/....../${O7}`,
  Î: `.##./####/..../${I7}`,
  Ï: `#..#/#..#/..../${I7}`,
  Ù: `##.../.##../...../${U7}`,
  Û: `.###./##.##/...../${U7}`,
  Ü: `##.##/##.##/...../${U7}`,
};

const GLYPHES_FRAPPES = new Map<string, Glyphe>(Object.entries(FRAPPEE).map(([ch, t]) => [ch, { largeur: t.split("/")[0]!.length, lignes: t.split("/") }]));
GLYPHES_FRAPPES.set("Ç", { largeur: 5, lignes: FRAPPEE["C"]!.split("/"), sous: "..##." });
GLYPHES_FRAPPES.set("Q", { ...GLYPHES_FRAPPES.get("Q")!, sous: "....##" });
GLYPHES_FRAPPES.set(",", { ...GLYPHES_FRAPPES.get(",")!, sous: ".#" });
const INCONNU_FRAPPE = GLYPHES_FRAPPES.get("?")!;
const glypheFrappe = (ch: string): Glyphe => GLYPHES_FRAPPES.get(ch) ?? INCONNU_FRAPPE;

/** Les signes que la frappée sait tracer : les mêmes que les petites capitales. */
export const SIGNES_FRAPPES: ReadonlySet<string> = new Set(GLYPHES_FRAPPES.keys());

/** Les dessins de la frappée, pour les tests : chaque rangée de chaque signe. */
export const DESSINS_FRAPPES: ReadonlyMap<string, { largeur: number; lignes: readonly string[]; sous?: string }> = GLYPHES_FRAPPES;

/** La largeur d'un texte frappé, en cases, une case entre deux signes. */
export function largeurFrappee(texte: string): number {
  let w = 0;
  for (const ch of texte) w += glypheFrappe(ch).largeur + 1;
  return Math.max(1, w - 1);
}

/** Le relief d'un mot frappé : rien, une ombre d'une case dessous, ou un cerne d'encre tout autour avec son ombre. */
export type ReliefFrappe = "plat" | "ombre" | "cerne";

/** La taille de la planche d'un mot frappé : une rangée sous la ligne pour l'ombre, et le cerne autour s'il y en a un. */
export function tailleFrappee(texte: string, relief: ReliefFrappe = "plat"): { largeur: number; hauteur: number } {
  const cerne = relief === "cerne";
  return { largeur: largeurFrappee(texte) + (cerne ? 2 : 0), hauteur: HAUTEUR_FRAPPEE + 1 + (cerne ? 2 : 0) };
}

const hexa = (n: number): string => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");

/** Une couleur en teinte, saturation et lumière (de 0 à 1). */
function enTsl(coul: string): [number, number, number] {
  const [r, v, b] = lireCouleur(coul).map((x, i) => (i < 3 ? x / 255 : x)) as [number, number, number, number];
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (v - b) / d + (v < b ? 6 : 0) : max === v ? (b - r) / d + 2 : (r - v) / d + 4;
  return [h / 6, s, l];
}

function depuisTsl(h: number, s: number, l: number): string {
  if (s === 0) return `#${hexa(l * 255).repeat(3)}`;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const t = (x: number): number => {
    const u = x < 0 ? x + 1 : x > 1 ? x - 1 : x;
    return u < 1 / 6 ? p + (q - p) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p;
  };
  return `#${hexa(t(h + 1 / 3) * 255)}${hexa(t(h) * 255)}${hexa(t(h - 1 / 3) * 255)}`;
}

/** La luminance relative d'une couleur, au sens des WCAG. */
function luminance(coul: string): number {
  const [r, v, b] = lireCouleur(coul);
  const f = (c: number): number => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(v) + 0.0722 * f(b);
}

/** Le contraste entre deux couleurs, de 1 à 21, au sens des WCAG. */
export function contraste(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Le contraste que garde chaque bande contre son fond : celui de l'AA, ou celui de la couleur seule s'il est plus faible. */
export const CONTRASTE_DES_BANDES = 4.5;

/**
 * Les cinq bandes de métal d'une couleur, du haut vers le bas : deux plus claires, la couleur, deux plus sombres. Une encre
 * sombre (gris, marine, encre brune) a sa couleur en quatrième bande : elle s'éclaircit vers le haut plutôt que de noircir.
 * `fond` : la couleur derrière le mot ; chaque bande s'arrête alors avant de descendre sous `CONTRASTE_DES_BANDES` contre
 * lui (ou sous le contraste de la couleur seule, s'il est plus faible) : le métal ne coûte jamais la lisibilité.
 */
export function bandesDeLaFrappee(coul: string, fond?: string): readonly [string, string, string, string, string] {
  const [h, s, l] = enTsl(coul);
  const pas = l < 0.3 ? [0.2, 0.11, 0.05, 0, -0.03] : [0.3, 0.12, 0, -0.1, -0.2];
  const vise = fond === undefined ? 0 : Math.min(CONTRASTE_DES_BANDES, contraste(coul, fond));
  const bande = (d: number): string => depuisTsl(h, s, Math.max(0.02, Math.min(0.985, l + d)));
  return pas.map((d) => {
    if (d === 0) return coul;
    if (fond === undefined || contraste(bande(d), fond) >= vise) return bande(d);
    // Le plus grand écart vers le clair ou le sombre qui garde le contraste visé.
    let bas = 0;
    let haut = 1;
    for (let i = 0; i < 24; i++) {
      const k = (bas + haut) / 2;
      if (contraste(bande(d * k), fond) >= vise) bas = k;
      else haut = k;
    }
    return bas === 0 ? coul : bande(d * bas);
  }) as unknown as readonly [string, string, string, string, string];
}

/** La bande de chaque rangée d'une lettre frappée ; la cédille et la queue du Q prennent la plus sombre. */
const BANDE_DE_LA_RANGEE = [0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4] as const;

/**
 * Un texte frappé (déjà en capitales) dans une couleur, sur `HAUTEUR_FRAPPEE` + 1 cases de haut. `ombre` : une ombre d'une
 * case dessous ; `cerne` : un cerne d'encre tout autour (une case de plus de chaque côté) et son ombre portée. `fond` : la
 * couleur derrière le mot, pour garder le contraste de ses bandes (`bandesDeLaFrappee`) ; sans objet avec un cerne, qui
 * détache seul la lettre.
 */
export function ecrireFrappe(texte: string, coul: string, relief: ReliefFrappe = "plat", ombre = "rgba(4,7,22,.75)", fond?: string): Planche {
  const w = largeurFrappee(texte);
  const h = HAUTEUR_FRAPPEE;
  const plein = new Uint8Array(w * h);
  let x0 = 0;
  for (const ch of texte) {
    const g = glypheFrappe(ch);
    g.lignes.forEach((ligne, y) => {
      for (let i = 0; i < ligne.length; i++) if (ligne[i] === "#") plein[y * w + x0 + i] = 1;
    });
    if (g.sous) for (let i = 0; i < g.sous.length; i++) if (g.sous[i] === "#") plein[CORPS_FRAPPE * w + x0 + i] = 1;
    x0 += g.largeur + 1;
  }
  const lu = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && plein[y * w + x] === 1;
  const { largeur, hauteur } = tailleFrappee(texte, relief);
  const c = new Planche(largeur, hauteur);
  const d = relief === "cerne" ? 1 : 0;
  if (relief === "cerne") {
    const pris = (x: number, y: number): boolean => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (lu(x + dx, y + dy)) return true;
      return false;
    };
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (pris(x, y)) R(c, x + 1, y + 2, 1, 1, "rgba(4,7,22,.45)");
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (pris(x, y)) R(c, x + 1, y + 1, 1, 1, "#070b1f");
  } else if (relief === "ombre") {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lu(x, y)) R(c, x, y + 1, 1, 1, ombre);
  }
  const bandes = bandesDeLaFrappee(coul, relief === "cerne" ? undefined : fond);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!lu(x, y)) continue;
      const eclat = !lu(x, y - 1) && !lu(x - 1, y);
      R(c, x + d, y + d, 1, 1, bandes[eclat ? 0 : BANDE_DE_LA_RANGEE[y]!]);
    }
  return c;
}
