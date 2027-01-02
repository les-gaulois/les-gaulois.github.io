/**
 * Les textes des images du robot : les titres en lettres frappées, à pleine hauteur même accentuées (demande du pilote,
 * 1er janvier 2027), et les pseudos en lettres fines (`encre.ts`), dont le tracé vient d'Inter.
 */
import { FRAPPEE } from "./frappee.ts";
import { couleur, Toile, VIDE, type Dessin } from "./toile.ts";

const CORPS = 10;
const RANGEES = 11;
const SOUS: Readonly<Record<string, string>> = { Ç: "..##.", Q: "....##", ",": ".#" };
/** L'accent au-dessus d'une capitale entière, sur deux rangées, puis une rangée vide. */
const ACCENTS: Readonly<Record<string, readonly [string, string]>> = {
  "\u0301": ["...##", "..##."],
  "\u0300": ["##...", ".##.."],
  "\u0302": [".###.", "##.##"],
  "\u0308": ["##.##", "##.##"],
};
const PLACE_DE_L_ACCENT = 3;
/** La bande de métal de chaque rangée, du clair au sombre. */
const BANDES = [0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4] as const;

const lignesDe = (ch: string): string[] => (FRAPPEE[ch === "Ç" ? "C" : ch] ?? FRAPPEE["?"]!).split("/");

/** Les cinq bandes d'une couleur, comme `bandesDeLaFrappee` sans fond (`src/lib/jeu/ecriture.ts`) : un test les compare. */
export function bandes(hexa: string): number[] {
  const c = couleur(hexa);
  const [r, v, b] = [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  const [max, min] = [Math.max(r, v, b), Math.min(r, v, b)];
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = d === 0 ? 0 : (max === r ? (v - b) / d + (v < b ? 6 : 0) : max === v ? (b - r) / d + 2 : (r - v) / d + 4) / 6;
  const pas = l < 0.3 ? [0.2, 0.11, 0.05, 0, -0.03] : [0.3, 0.12, 0, -0.1, -0.2];
  return pas.map((p) => {
    if (p === 0) return c;
    const L = Math.max(0.02, Math.min(0.985, l + p));
    const q = L < 0.5 ? L * (1 + s) : L + s - L * s;
    const m = 2 * L - q;
    const t = (x: number): number => {
      const u = x < 0 ? x + 1 : x > 1 ? x - 1 : x;
      return Math.round(255 * (s === 0 ? L : u < 1 / 6 ? m + (q - m) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? m + (q - m) * (2 / 3 - u) * 6 : m));
    };
    return (t(h + 1 / 3) << 16) | (t(h) << 8) | t(h - 1 / 3);
  });
}

/** En capitales, tirets et apostrophes ramenés à ceux de l'écriture, comme `enCapitales` du site. */
const capitales = (texte: string): string =>
  texte
    .normalize("NFC")
    .toLocaleUpperCase("fr")
    .replace(/[’‘`´]/g, "'")
    .replace(/[«»“”]/g, '"')
    .replace(/[‐‑‒–—_]/g, (c) => (c === "_" ? " " : "-"))
    .replace(/[\s\u00a0\u202f]+/g, " ")
    .trim();

/** Ce que les lettres frappées savent écrire d'un texte libre : un signe inconnu perd son accent, sinon il part. */
export function enFrappee(texte: string): string {
  const sur = (ch: string): string => {
    if (ch === " " || ch === "Ç" || FRAPPEE[ch] !== undefined) return ch;
    const [base, accent] = ch.normalize("NFD");
    if (base === undefined || FRAPPEE[base] === undefined) return "";
    return accent !== undefined && ACCENTS[accent] !== undefined ? ch : base;
  };
  return [...capitales(texte)].map(sur).join("").replace(/ +/g, " ").trim();
}

/** Un mot frappé dans une couleur. `haut` vaut 3 s'il porte un accent. */
export function mot(texte: string, hexa: string): Dessin {
  const lettres = [...enFrappee(texte)].map((ch) => {
    const [base, accent] = ch.normalize("NFD");
    const marque = ch !== "Ç" && accent !== undefined ? ACCENTS[accent] : undefined;
    const nue = marque ? base! : ch;
    const lignes = lignesDe(nue);
    return { marque, lignes, sous: SOUS[nue], w: lignes[0]!.length };
  });
  const w = Math.max(1, lettres.reduce((s, l) => s + l.w + 1, -1));
  const haut = lettres.some((l) => l.marque) ? PLACE_DE_L_ACCENT : 0;
  const h = RANGEES + 1 + haut;
  const plein = new Uint8Array(w * h);
  let x0 = 0;
  for (const l of lettres) {
    l.lignes.forEach((ligne, y) => {
      for (let i = 0; i < ligne.length; i++) if (ligne[i] === "#") plein[(haut + y) * w + x0 + i] = 1;
    });
    if (l.sous) for (let i = 0; i < l.sous.length; i++) if (l.sous[i] === "#") plein[(haut + CORPS) * w + x0 + i] = 1;
    l.marque?.forEach((ligne, y) => {
      const a = x0 + ((l.w - 5) >> 1);
      for (let i = 0; i < 5; i++) if (ligne[i] === "#" && a + i >= 0 && a + i < w) plein[y * w + a + i] = 2;
    });
    x0 += l.w + 1;
  }
  const metal = bandes(hexa);
  const lu = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && plein[y * w + x] === 1;
  const d = new Int32Array(w * h).fill(VIDE);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = plein[y * w + x]!;
      if (p === 2) d[y * w + x] = metal[0]!;
      else if (p === 1) d[y * w + x] = metal[!lu(x, y - 1) && !lu(x - 1, y) ? 0 : BANDES[y - haut]!]!;
    }
  return { w, h, d, haut };
}

/** Le plus grand mot qui tient dans `max` cases : trois fois, sinon deux, puis coupé. */
export function motQuiTient(texte: string, hexa: string, max: { trois: number; deux: number }): { m: Dessin; k: 2 | 3 } {
  let t = enFrappee(texte);
  let m = mot(t, hexa);
  if (m.w * 3 <= max.trois) return { m, k: 3 };
  while (m.w * 2 > max.deux && t.length > 1) {
    t = t.slice(0, -1).trim();
    m = mot(t, hexa);
  }
  return { m, k: 2 };
}

/** Un mot cerné de sombre, posé par son coin en haut à gauche (sous l'accent). `e` : l'épaisseur du cerne. */
export function titre(t: Toile, m: Dessin, x: number, y: number, k: number, bord: string, e = 1): void {
  for (let a = -e; a <= e; a++) for (let b = -e; b <= e + 1; b++) t.pose(m, x + a, y + b, { k, c: bord });
  t.pose(m, x, y, { k });
}
