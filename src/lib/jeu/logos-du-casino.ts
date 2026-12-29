/**
 * Les logos des jeux du casino de « Mon Gaulois » (29 décembre 2026, demande du pilote : « du mal à comprendre quel perso et
 * quel jeu »). Un objet par jeu, sur 30 cases, reconnaissable avant même son nom : une roue, une machine, un as et un roi…
 * Dessinés pour ce site, sans image reprise.
 */
import { Planche, R, cerne, ell, etoile5, lig, poly, rr } from "./planche";

const OR = { clair: "#fff1a8", base: "#ffd23f", ombre: "#b9780c" };
const ROUGE = "#e0263a";
const BLEU = "#2f6bff";
const BLANC = "#fffaf0";
const NUIT = "#11131f";

/** Une carte à jouer droite, son signe au coin et au milieu. */
function carte(g: Planche, x: number, y: number, signe: (g: Planche, x: number, y: number) => void, w = 12, h = 17): void {
  rr(g, x - 1, y - 1, w + 2, h + 2, 1, NUIT);
  rr(g, x, y, w, h, 1, BLANC);
  R(g, x, y + h - 2, w, 2, "#d9cfb8");
  signe(g, x + Math.floor(w / 2), y + Math.floor(h / 2));
}
const coeur = (g: Planche, x: number, y: number): void => {
  R(g, x - 3, y - 2, 3, 3, ROUGE);
  R(g, x + 1, y - 2, 3, 3, ROUGE);
  poly(g, [[x - 3, y], [x + 4, y], [x + 0.5, y + 5]], ROUGE);
  R(g, x - 1, y - 1, 3, 3, ROUGE);
};
const pique = (g: Planche, x: number, y: number): void => {
  poly(g, [[x + 0.5, y - 5], [x + 4.5, y + 1], [x - 3.5, y + 1]], NUIT);
  R(g, x - 3, y, 3, 3, NUIT);
  R(g, x + 1, y, 3, 3, NUIT);
  R(g, x, y + 2, 1, 3, NUIT);
};
function jeton(g: Planche, x: number, y: number, r: number, c: string): void {
  ell(g, x, y + 1.5, r, r * 0.62, NUIT);
  ell(g, x, y, r, r * 0.62, c);
  R(g, Math.round(x - 1), Math.round(y - r * 0.6), 2, 2, BLANC);
  R(g, Math.round(x - r), Math.round(y - 1), 2, 2, BLANC);
  R(g, Math.round(x + r - 2), Math.round(y - 1), 2, 2, BLANC);
}
function de(g: Planche, x: number, y: number, c: number, points: readonly (readonly [number, number])[]): void {
  rr(g, x, y, c, c, 2, "#c9b98d");
  rr(g, x, y, c - 2, c - 2, 2, BLANC);
  for (const [a, b] of points) R(g, x + a, y + b, 3, 3, ROUGE);
}

const DESSINS = {
  roue: (g) => {
    ell(g, 15, 15, 13.5, 13.5, OR.ombre);
    ell(g, 14.6, 14.6, 13, 13, OR.base);
    for (let i = 0; i < 12; i++) {
      const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
      poly(g, [[15, 15], [15 + Math.cos(a) * 11, 15 + Math.sin(a) * 11], [15 + Math.cos(b) * 11, 15 + Math.sin(b) * 11]], i % 2 ? ROUGE : BLEU);
    }
    ell(g, 15, 15, 5, 5, OR.ombre);
    ell(g, 14.6, 14.6, 4, 4, OR.base);
    R(g, 13, 12, 2, 2, OR.clair);
    ell(g, 22, 8, 1.8, 1.8, BLANC);
  },
  machine: (g) => {
    rr(g, 3, 4, 20, 24, 2, OR.ombre);
    rr(g, 3, 4, 19, 22, 2, OR.base);
    R(g, 5, 5, 15, 1, OR.clair);
    rr(g, 5, 9, 15, 10, 1, NUIT);
    for (const [i, c] of [ROUGE, OR.base, ROUGE].entries()) {
      R(g, 6 + i * 5, 10, 4, 8, BLANC);
      R(g, 7 + i * 5, 12, 2, 4, c);
    }
    R(g, 7, 22, 11, 2, OR.ombre);
    R(g, 24, 11, 2, 9, "#8f9cc0");
    R(g, 22, 18, 3, 3, "#5d6888");
    ell(g, 25, 9, 2.8, 2.8, ROUGE);
    R(g, 24, 7, 1, 1, "#ff9aa6");
    ell(g, 12.5, 3, 3, 2, ROUGE);
  },
  "vingt-et-un": (g) => {
    carte(g, 3, 3, pique, 13, 19);
    carte(g, 14, 9, coeur, 13, 19);
  },
  direct: (g) => {
    ell(g, 15, 18, 13.5, 8.5, "#4a2510");
    ell(g, 15, 16, 13.5, 8.5, "#8a4c1f");
    ell(g, 15, 15.5, 11.5, 6.6, "#1f9d54");
    for (const x of [8, 13, 18]) {
      R(g, x - 1, 11, 6, 8, NUIT);
      R(g, x, 12, 4, 6, BLANC);
      R(g, x + 1, 14, 2, 2, x === 13 ? NUIT : ROUGE);
    }
    for (const [x, y, c] of [[5, 6, BLEU], [15, 4, ROUGE], [25, 6, OR.base]] as const) {
      ell(g, x, y, 3, 3, NUIT);
      ell(g, x, y, 2.2, 2.2, c);
    }
  },
  course: (g) => {
    R(g, 4, 3, 2, 25, "#8a5527");
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) R(g, 6 + i * 3, 4 + j * 3 + (i > 1 && i < 5 ? 1 : 0), 3, 3, (i + j) % 2 ? BLANC : NUIT);
    // Le lapin file dessous.
    ell(g, 17, 23, 6, 3.6, "#c98f5a");
    ell(g, 23, 20, 3, 3, "#c98f5a");
    R(g, 21, 13, 2, 6, "#c98f5a");
    R(g, 24, 14, 2, 5, "#a56d3d");
    R(g, 24, 19, 1, 1, NUIT);
    ell(g, 11, 21, 2, 2, BLANC);
    R(g, 12, 26, 4, 2, "#a56d3d");
    R(g, 20, 26, 4, 2, "#a56d3d");
  },
  palissade: (g) => {
    rr(g, 2, 1, 26, 28, 2, "#3b2180");
    R(g, 3, 1, 24, 1, "#8f6bff");
    for (let r = 0; r < 4; r++) for (let j = 0; j <= r; j++) ell(g, 15 + (j - r / 2) * 6, 6 + r * 4.6, 1.4, 1.4, OR.base);
    for (const [i, c] of [ROUGE, BLEU, "#5a6280", BLEU, ROUGE].entries()) R(g, 3 + i * 5, 24, 4, 4, c);
    ell(g, 19, 8.5, 2.6, 2.6, "#ff8a2c");
    R(g, 18, 7, 1, 1, OR.clair);
  },
  des: (g) => {
    de(g, 2, 3, 16, [[1, 1], [6, 5], [10, 10]].map(([a, b]) => [a! + 1, b!] as const));
    de(g, 13, 13, 15, [[1, 1], [9, 1], [5, 5], [1, 9], [9, 9]]);
  },
  poker: (g) => {
    // Un éventail de quatre cartes, et l'étoile de la bonne main.
    for (const [i, [x, y]] of ([[1, 10], [6, 6], [11, 4], [17, 6]] as const).entries()) carte(g, x, y, i % 2 ? coeur : pique, 11, 17);
    poly(g, etoile5(8, 24, 5.5, 2.4), OR.base);
    lig(g, 8, 20, 8, 22, OR.clair);
    jeton(g, 23, 25, 5, ROUGE);
  },
} satisfies Record<string, (g: Planche) => void>;

export type LogoDuCasino = keyof typeof DESSINS;
export function logoDuCasino(nom: LogoDuCasino): Planche {
  const g = new Planche(30, 30);
  DESSINS[nom](g);
  return cerne(g, NUIT);
}
