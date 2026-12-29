import { Planche, R, cerne, ell, lig, poly, tresse, volume } from "../../../lib/jeu/planche";
import type { Outils, Pinceau } from "../../jeu/HallVivant";

/**
 * Le décor des paris (29 décembre 2026, refait à la demande du pilote) : la salle du trésor. Une tenture émeraude, des
 * alcôves pourpres entre des piliers de chêne cerclés d'or, un tapis, le grand coffre sur son estrade et le sanglier d'or
 * sur son socle. Ce qui ne bouge pas est peint une fois par taille d'écran ; flammes, reflets et pièces se posent dessus.
 */
const OR = ["#5a2f06", "#8f5a0c", "#c98a16", "#efb52a", "#ffd65a", "#fff3b8"] as const;
const BOIS = ["#1f0f08", "#3d1f0e", "#5f3518", "#865024", "#ad7236"] as const;
const POURPRE = ["#2c0713", "#560d22", "#861530", "#b32540"] as const;
const VERT = ["#052422", "#0a3a35", "#0f5048", "#1a6e5e"] as const;
const r = Math.round;
/** L'écart entre deux piliers : celui de deux parieurs, pour que chacun se tienne dans son alcôve. */
export const PAS_DES_ALCOVES = 40;
const DEMI_ALCOVE = 13;

const enToile = (p: Planche): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = p.width;
  c.height = p.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return c;
};
const pieces = new Map<string, HTMLCanvasElement>();
const une = (cle: string, f: () => Planche): HTMLCanvasElement => {
  const deja = pieces.get(cle);
  if (deja) return deja;
  const c = enToile(f());
  pieces.set(cle, c);
  return c;
};
/** Une spirale gravée. */
const spirale = (g: Planche, cx: number, cy: number, R0: number, c: string, sens = 1): void => {
  for (let i = 0; i < 60; i++) {
    const u = i / 59;
    R(g, r(cx + Math.cos(u * 9.5 * sens) * R0 * u), r(cy + Math.sin(u * 9.5) * R0 * u), 1, 1, c);
  }
};

/** Le sanglier d'or, emblème gaulois, sa crinière dressée, sur un socle à tresse. */
const SANGLIER_L = 78;
const SANGLIER_H = 62;
const sanglier = (): HTMLCanvasElement =>
  une("sanglier", () => {
    const b = new Planche(SANGLIER_L, 50);
    const or = (x: number, y: number): string => {
      const v = 4.3 - (y - 8) * 0.115 - Math.max(0, x - 44) * 0.03;
      return OR[Math.max(1, Math.min(4, r(v)))]!;
    };
    // Les pattes du fond
    for (const x of [29, 60]) poly(b, [[x, 32], [x + 7, 32], [x + 6, 47], [x + 1, 47]], OR[1]);
    // La crinière, mèche à mèche
    for (let i = 0; i < 13; i++) {
      const x = 22 + i * 3.2;
      const y = 15 - Math.sin(((i + 1.5) / 14) * Math.PI) * 9 + i * 0.35;
      poly(b, [[x - 2, y + 8], [x + 3.4, y - 6 + (i % 2)], [x + 4, y + 8]], i % 2 ? OR[2] : OR[3]);
    }
    poly(b, [[3, 30], [3, 24], [8, 22], [14, 17], [21, 13], [30, 10], [42, 9], [54, 12], [63, 18], [66, 26], [64, 33], [58, 37], [44, 37], [32, 38], [22, 38], [15, 35], [8, 34]], or);
    // L'épaule et la cuisse, en bosse : une ombre, la masse, le reflet
    for (const [X, Y] of [[57, 26], [30, 25]] as const) {
      ell(b, X + 1, Y + 1, 10, 11, OR[1]);
      ell(b, X, Y, 9, 10, OR[3]);
      ell(b, X - 2, Y - 3, 5, 5, OR[4]);
    }
    for (const x of [22, 52]) {
      poly(b, [[x, 32], [x + 9, 32], [x + 7, 47], [x + 1, 47]], or);
      R(b, x + 1, 45, 7, 2, OR[1]);
      R(b, x + 1, 39, 6, 1, OR[1]);
    }
    // L'oreille, le groin, la défense, l'œil de rubis, la queue
    poly(b, [[17, 17], [21, 6], [25, 15]], OR[3]);
    poly(b, [[19, 15], [21, 9], [23, 14]], OR[1]);
    R(b, 2, 23, 4, 9, OR[2]);
    R(b, 3, 25, 1, 2, OR[0]);
    R(b, 3, 29, 1, 2, OR[0]);
    lig(b, 7, 32, 17, 31, OR[0]);
    poly(b, [[9, 32], [13, 32], [12, 27], [9, 24]], "#fffbe6");
    R(b, 13, 22, 4, 3, OR[0]);
    R(b, 14, 23, 2, 1, "#ff3550");
    lig(b, 66, 22, 71, 18, OR[2], 2);
    lig(b, 71, 18, 73, 23, OR[3], 2);
    spirale(b, 30, 25, 7, OR[0]);
    spirale(b, 57, 26, 7, OR[0], -1);
    const g = new Planche(SANGLIER_L, SANGLIER_H);
    // Le socle : marbre de nuit, moulures et tresse d'or
    R(g, 3, 47, 72, 3, OR[3]);
    R(g, 6, 50, 66, 8, "#14264a");
    tresse(g, 8, 51, 62, 6, [OR[4], OR[2]], [OR[5], OR[3]], "#0a1530");
    R(g, 2, 58, 74, 3, OR[2]);
    g.drawImage(volume(cerne(b)), 0, 0);
    return volume(cerne(g));
  });

/** Le coffre : chêne ferré d'or, serrure à spirale, cabochons ; ouvert, son couvercle derrière le tas. */
const COFFRE_L = 132;
const coffre = (): HTMLCanvasElement =>
  une("coffre", () => {
    const g = new Planche(COFFRE_L, 30);
    for (let y = 0; y < 27; y++)
      for (let x = 2; x < COFFRE_L - 2; x++) {
        const planche = Math.floor((y - 1) / 6);
        const joint = (y - 1) % 6;
        const veine = Math.sin(x * 0.21 + planche * 5 + Math.sin(x * 0.05 + planche) * 3) > 0.82 && joint === 3;
        R(g, x, y + 1, 1, 1, joint === 5 ? BOIS[0] : joint === 0 ? BOIS[4] : veine ? BOIS[1] : (planche + Math.floor(x / 37)) % 2 ? BOIS[2] : BOIS[3]);
      }
    const bande = (x: number, l: number): void => {
      R(g, x - 1, 0, l + 2, 29, BOIS[0]);
      R(g, x, 0, l, 29, OR[2]);
      R(g, x, 0, 2, 29, OR[4]);
      R(g, x + l - 2, 0, 2, 29, OR[1]);
      for (const y of [5, 14, 23]) {
        R(g, x + r(l / 2) - 1, y, 3, 3, OR[0]);
        R(g, x + r(l / 2) - 1, y, 2, 2, OR[5]);
      }
    };
    for (const x of [0, 30, 94, 124]) bande(x, 8);
    R(g, 0, 0, COFFRE_L, 4, OR[2]);
    R(g, 0, 0, COFFRE_L, 1, OR[5]);
    R(g, 0, 25, COFFRE_L, 4, OR[1]);
    R(g, 0, 25, COFFRE_L, 1, OR[4]);
    for (const [x, c] of [[19, "#d8263c"], [80, "#2f8bff"], [48, "#2f8bff"], [111, "#d8263c"]] as const) {
      ell(g, x, 14, 5, 5, OR[1]);
      ell(g, x, 14, 4, 4, OR[4]);
      ell(g, x, 14, 3, 3, c);
      R(g, x - 2, 12, 2, 1, "#fffbe6");
    }
    ell(g, 65.5, 12, 11, 11, OR[0]);
    ell(g, 65.5, 12, 10, 10, OR[3]);
    ell(g, 65.5, 12, 8, 8, OR[1]);
    spirale(g, 65, 11, 7, OR[4]);
    R(g, 64, 9, 3, 7, "#120805");
    return volume(cerne(g));
  });
const couvercle = (): HTMLCanvasElement =>
  une("couvercle", () => {
    const g = new Planche(COFFRE_L - 6, 42);
    const L = g.width;
    for (let y = 0; y < 42; y++) {
      const e = r(10 * (1 - Math.sqrt(Math.min(1, y / 16))));
      R(g, e, y, L - e * 2, 1, y < 4 ? OR[3] : OR[1]);
      if (y > 4) R(g, e + 5, y, L - e * 2 - 10, 1, y < 20 ? POURPRE[1] : POURPRE[0]);
    }
    for (let y = 8; y < 42; y += 7) for (let x = 14 + (y % 2) * 6; x < L - 12; x += 12) R(g, x, y, 2, 2, OR[2]);
    return volume(cerne(g));
  });

/** Un pilier de chêne, rond, au ruban d'or, sur sa base. */
function pilier(x: Pinceau, X: number, haut: number, sol: number): void {
  const t = [BOIS[0], BOIS[2], BOIS[3], BOIS[4], BOIS[3], BOIS[2], BOIS[1], BOIS[1], BOIS[0]];
  for (let i = 0; i < 9; i++) {
    x.fillStyle = t[i]!;
    x.fillRect(X - 4 + i, haut, 1, sol - haut);
    for (let y = haut + 8 + i; y < sol - 9; y += 18) {
      x.fillStyle = i < 2 || i > 6 ? OR[1] : i < 5 ? OR[4] : OR[2];
      x.fillRect(X - 4 + i, y, 1, 3);
    }
  }
  for (const [y, l, h] of [[haut, 15, 3], [haut + 3, 12, 4], [sol - 9, 12, 3], [sol - 6, 15, 6]] as const) {
    x.fillStyle = OR[0];
    x.fillRect(X - r(l / 2), y, l, h);
    x.fillStyle = OR[2];
    x.fillRect(X - r(l / 2), y, l, h - 1);
    x.fillStyle = OR[4];
    x.fillRect(X - r(l / 2), y, r(l * 0.55), 1);
  }
}

const premierPilier = (cx: number): number => cx + 64 - Math.ceil((cx + 64) / PAS_DES_ALCOVES) * PAS_DES_ALCOVES;

let garde: { cle: string; toile: HTMLCanvasElement } | null = null;
/** Les murs, les alcôves, le sol, le coffre vide et le sanglier. */
export function fondDesParis(o: Outils, W: number, H: number, cx: number, sol: number, large: boolean): HTMLCanvasElement {
  const cle = [W, H, large].join();
  if (garde?.cle === cle) return garde.toile;
  const toile = document.createElement("canvas");
  toile.width = W;
  toile.height = H;
  const x = toile.getContext("2d")! as Pinceau;
  x.imageSmoothingEnabled = false;
  // La tenture émeraude et ses losanges
  for (let y = 0; y < sol; y++) {
    x.fillStyle = VERT[y < 24 ? 0 : y < 70 ? 1 : 2];
    x.fillRect(0, y, W, 1);
  }
  for (let y = 0, j = 0; y < sol; y += 10, j++)
    for (let X = j % 2 ? 10 : 0; X < W; X += 20) {
      x.fillStyle = VERT[3];
      for (let i = 0; i < 4; i++) {
        x.fillRect(X - i, y - 3 + i, 1, 1);
        x.fillRect(X + i, y - 3 + i, 1, 1);
        x.fillRect(X - i, y + 3 - i, 1, 1);
        x.fillRect(X + i, y + 3 - i, 1, 1);
      }
      x.fillStyle = OR[1];
      x.fillRect(X, y, 1, 1);
    }
  // Les alcôves : une niche pourpre, sa moulure d'or, sa lumière par le bas
  const p0 = premierPilier(cx);
  const naissance = sol - 58;
  for (let X = p0 - PAS_DES_ALCOVES; X < W + PAS_DES_ALCOVES; X += PAS_DES_ALCOVES) {
    const c = X + PAS_DES_ALCOVES / 2;
    for (let y = naissance - 17; y < sol; y++) {
      const dy = naissance - y;
      const demi = (R0: number): number => (dy <= 0 ? R0 : dy >= R0 ? -1 : r(Math.sqrt(R0 * R0 - dy * dy)));
      for (const [d, coul] of [[4, OR[0]], [3, OR[3]], [1, OR[1]]] as const) {
        const w = demi(DEMI_ALCOVE + d);
        x.fillStyle = coul;
        if (w >= 0) x.fillRect(c - w, y, w * 2, 1);
      }
      const w = demi(DEMI_ALCOVE);
      if (w < 0) continue;
      const u = (y - naissance + 13) / (sol - naissance + 13);
      for (let i = -w; i < w; i++) {
        const v = u * 3.1 - Math.abs(i / DEMI_ALCOVE) * 1.1 + ((i + y) % 2 ? 0.22 : -0.22);
        x.fillStyle = POURPRE[Math.max(0, Math.min(3, r(v)))]!;
        x.fillRect(c + i, y, 1, 1);
      }
    }
    if (large && Math.abs(c - placeDuSanglier(W)) < 46) continue;
    // La cimaise : un bouclier de la garde-robe dans chaque niche libre
    const s = o.vetement("arme", ["rondache-bronze", "bouclier-umbo", "bouclier-rond-peint"][Math.abs(r((X - p0) / PAS_DES_ALCOVES)) % 3]!);
    x.fillStyle = "#00000060";
    x.fillRect(c - 7, sol - 24, 16, 14);
    o.spr(x, s, c, sol - 22, { ay: 0.5, k: Math.min(1, 24 / Math.max(s.width, s.height)) });
  }
  for (let X = p0 - PAS_DES_ALCOVES; X < W + 8; X += PAS_DES_ALCOVES) pilier(x, X, 22, sol);
  // La corniche, tressée
  const frise = une("frise", () => {
    const g = new Planche(48, 8);
    R(g, 0, 0, 48, 8, BOIS[0]);
    tresse(g, 0, 1, 48, 6, [OR[4], OR[2]], [OR[3], OR[1]], BOIS[0]);
    return g;
  });
  x.fillStyle = BOIS[2];
  x.fillRect(0, 0, W, 24);
  for (let X = 0; X < W; X += 48) x.drawImage(frise, X, 14);
  x.fillStyle = OR[3];
  x.fillRect(0, 13, W, 1);
  x.fillRect(0, 22, W, 1);
  // Les draperies pourpres, en festons frangés d'or
  for (let X = p0 - PAS_DES_ALCOVES * 2; X < W; X += PAS_DES_ALCOVES)
    for (let i = 0; i < PAS_DES_ALCOVES; i++) {
      const u = i / (PAS_DES_ALCOVES - 1);
      const h = r(6 + Math.sin(u * Math.PI) * 12);
      for (let y = 0; y < h; y++) {
        const pli = Math.sin((y / h) * 9 + Math.abs(u - 0.5) * 5);
        x.fillStyle = POURPRE[pli > 0.45 ? 3 : pli > -0.3 ? 2 : 1]!;
        x.fillRect(X + i, y, 1, 1);
      }
      x.fillStyle = i % 2 ? OR[4] : OR[2];
      x.fillRect(X + i, h, 1, 2 + (i % 2));
    }
  // Le parquet, puis le tapis pourpre
  for (let y = sol; y < H; y++) {
    x.fillStyle = BOIS[y === sol ? 4 : y < sol + 3 ? 2 : 1];
    x.fillRect(0, y, W, 1);
  }
  for (let y = sol + 3; y < H; y++)
    for (let X = 0; X < W; X++) {
      const m = Math.abs(((X + 400) % 16) - 8) + Math.abs(((y - sol) % 12) - 6);
      x.fillStyle = y === sol + 3 ? OR[4] : y === sol + 4 ? OR[2] : m === 7 ? POURPRE[2] : m < 2 ? OR[1] : POURPRE[1];
      x.fillRect(X, y, 1, 1);
    }
  // L'estrade du coffre : deux marches de marbre de nuit
  for (const [d, y] of [[86, 10], [79, 6]] as const) {
    x.fillStyle = "#0a1530";
    x.fillRect(cx - d, sol + y - 1, d * 2, 6);
    x.fillStyle = "#22407a";
    x.fillRect(cx - d + 1, sol + y, d * 2 - 2, 4);
    x.fillStyle = OR[3];
    x.fillRect(cx - d + 1, sol + y, d * 2 - 2, 1);
  }
  x.drawImage(couvercle(), cx - (COFFRE_L - 6) / 2, sol - 64);
  garde = { cle, toile };
  return toile;
}
export const placeDuSanglier = (W: number): number => W - 47;

/** Le tas de pièces, qui grandit avec la vraie cagnotte, puis la face du coffre ; rend le nombre de rangées. */
export function tresorDesParis(o: Outils, x: Pinceau, cx: number, sol: number, t: number, nombre: number): number {
  const p = o.piece();
  let [reste, rang] = [nombre, 0];
  for (; reste > 0 && rang < 26; rang++) {
    const large = Math.max(1, 13 - Math.floor(rang * 0.55));
    for (let k = 0; k < large && reste > 0; k++, reste--) {
      const X = cx + (k - (large - 1) / 2) * 8 + (o.rn(rang * 17 + k) - 0.5) * 4;
      const y = sol - 17 - rang * 4;
      o.spr(x, p, X, y + 4, { k: Math.min(1, 12 / p.width), sy: 0.85 });
      if (Math.sin(t * 1.1 + k * 1.7 + rang * 2.3) > 0.985) eclat(x, X, y - 2, 1);
    }
  }
  x.drawImage(coffre(), cx - COFFRE_L / 2, sol - 19);
  return rang;
}
function eclat(x: Pinceau, X: number, y: number, a: number): void {
  x.globalAlpha = a;
  x.fillStyle = OR[5];
  x.fillRect(r(X) - 2, r(y), 5, 1);
  x.fillRect(r(X), r(y) - 2, 1, 5);
  x.globalAlpha = 1;
}

/** Ce qui vit : une chandelle sur chaque pilier, la lueur des niches, l'éclat qui passe sur le sanglier. */
export function vieDesParis(o: Outils, x: Pinceau, W: number, cx: number, sol: number, t: number, statue: boolean): void {
  for (let X = premierPilier(cx), i = 0; X < W + 8; X += PAS_DES_ALCOVES, i++) {
    if (Math.abs(X - cx) < 60 || (statue && Math.abs(X - placeDuSanglier(W)) < 30)) continue;
    const y = sol - 27;
    x.fillStyle = OR[1];
    x.fillRect(X - 5, y, 11, 2);
    x.fillRect(X - 1, y + 2, 3, 3);
    x.fillStyle = OR[4];
    x.fillRect(X - 5, y, 7, 1);
    x.fillStyle = "#fff3d6";
    x.fillRect(X - 1, y - 6, 3, 6);
    const v = Math.sin(t * 5 + i * 2.1);
    x.fillStyle = "#ff8a2c";
    x.fillRect(X - 1, y - 10, 3, 4);
    x.fillStyle = "#ffe27a";
    x.fillRect(X + (v > 0.5 ? 1 : 0), y - 12, 1, 5);
    o.lueur(x, X, y - 8, 24, "#ffb347", 0.42 + 0.05 * v);
  }
  if (!statue) return;
  const S = placeDuSanglier(W);
  o.lueur(x, S, sol - 22, 50, "#ff9d2e", 0.4 + 0.04 * Math.sin(t * 1.3));
  x.fillStyle = "#00000060";
  x.fillRect(S - 37, sol + 11, 78, 4);
  x.drawImage(sanglier(), S - SANGLIER_L / 2, sol + 15 - SANGLIER_H);
  const p = o.piece();
  for (let i = 0; i < 26; i++) {
    const d = o.rn(i + 30) * 2 - 1;
    o.spr(x, p, S + Math.sign(d) * (31 + Math.abs(d) * 13), sol + 16 - o.rn(i + 60) * (9 - Math.abs(d) * 7), { k: Math.min(1, 9 / p.width), sy: 0.7 });
  }
  const u = (t % 6) / 1.4;
  if (u < 1) eclat(x, S - 30 + u * 56, sol - 22 - Math.sin(u * Math.PI) * 14, Math.sin(u * Math.PI));
}
