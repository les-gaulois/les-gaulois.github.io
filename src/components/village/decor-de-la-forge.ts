import type { Outils, Pinceau } from "../jeu/HallVivant";

/**
 * Le décor de la forge (29 décembre 2026, refait à la demande du pilote) : un atelier de pierre, sa charpente, une fenêtre
 * sur la nuit, de vraies armes de la garde-robe au râtelier, la grande cheminée à hotte de cuivre et son creuset. Ce qui ne
 * bouge pas est peint une fois par taille d'écran ; les flammes, les lueurs et la fumée se posent par-dessus.
 */
export interface PlanDeLaForge {
  W: number;
  H: number;
  sol: number;
  /** L'axe du foyer, celui de la fenêtre et celui de l'enclume. */
  foyer: number;
  fenetre: number;
  enclume: number;
  large: boolean;
}
const OR = ["#6b3d0c", "#b9780c", "#ffcf4a", "#fff1a8"] as const;
const BOIS = ["#2a150a", "#4d2a12", "#6f3f1c", "#94592a"] as const;
const FER = ["#1a2032", "#39435e", "#66729a", "#b9c5e6"] as const;
const BRAISE = ["#e0461c", "#ff8a2c", "#ffc93a", "#fff6c2"] as const;
const r = Math.round;

/** Une pierre taillée : sa face, son arête éclairée, son ombre. */
function pierre(x: Pinceau, X: number, Y: number, w: number, h: number, ton: number, chaud = 0): void {
  const c = (d: number): string => `rgb(${r(48 + ton * 20 + d + chaud * 46)},${r(40 + ton * 17 + d + chaud * 14)},${r(58 + ton * 20 + d)})`;
  x.fillStyle = c(0);
  x.fillRect(X, Y, w, h);
  x.fillStyle = c(15);
  x.fillRect(X, Y, w, 1);
  x.fillRect(X, Y, 1, h);
  x.fillStyle = c(-15);
  x.fillRect(X, Y + h - 1, w, 1);
  x.fillRect(X + w - 1, Y + 1, 1, h - 1);
}
function poutre(x: Pinceau, X: number, Y: number, w: number, h: number): void {
  x.fillStyle = BOIS[1];
  x.fillRect(X, Y, w, h);
  x.fillStyle = BOIS[3];
  x.fillRect(X, Y, w, 1);
  x.fillStyle = BOIS[2];
  x.fillRect(X, Y + 1, w, 1);
  x.fillStyle = BOIS[0];
  x.fillRect(X, Y + h - 1, w, 1);
  for (let i = 0; i < Math.max(w, h) / 17; i++) {
    if (w > h) x.fillRect(X + 5 + i * 17, Y + 3 + (i % 3) * 2, 9, 1);
    else x.fillRect(X + 2 + (i % 3) * 2, Y + 5 + i * 17, 1, 9);
  }
}
/** Le triskel gravé, en or, dans son disque. */
function triskel(x: Pinceau, cx: number, cy: number, R: number, couleur: string): void {
  x.fillStyle = couleur;
  for (let b = 0; b < 3; b++)
    for (let i = 0; i < 26; i++) {
      const u = i / 25;
      const a = (b / 3) * Math.PI * 2 - Math.PI / 2 + u * 3.6;
      const d = R * (0.12 + 0.72 * Math.sin(u * Math.PI * 0.62));
      x.fillRect(r(cx + Math.cos(a) * d), r(cy + Math.sin(a) * d), 1, 1);
    }
}

let garde: { cle: string; toile: HTMLCanvasElement } | null = null;
export function fondDeLaForge(o: Outils, p: PlanDeLaForge): HTMLCanvasElement {
  const { W, H, sol, foyer: fx, fenetre: wx, enclume: ax, large } = p;
  const cle = [W, H, large].join();
  if (garde?.cle === cle) return garde.toile;
  const toile = document.createElement("canvas");
  toile.width = W;
  toile.height = H;
  const x = toile.getContext("2d")! as Pinceau;
  x.imageSmoothingEnabled = false;
  x.fillStyle = "#100b18";
  x.fillRect(0, 0, W, H);
  // Le mur : des pierres de largeurs inégales, plus chaudes vers le foyer et l'enclume
  let n = 0;
  for (let Y = 0, j = 0; Y < sol; Y += 13, j++)
    for (let X = -o.rn(j) * 24; X < W; ) {
      const w = 18 + Math.floor(o.rn(n + 7) * 17);
      const chaud = Math.max(0, 0.8 - Math.hypot(X + w / 2 - fx, (Y - sol + 40) * 1.2) / 150) + Math.max(0, 0.45 - Math.hypot(X + w / 2 - ax, Y - sol + 34) / 200);
      pierre(x, r(X), Y, w - 1, 12, o.rn(n) * 1.2 - 0.5, chaud);
      if (o.rn(n + 3) > 0.86) {
        x.fillStyle = "#00000038";
        x.fillRect(r(X + 4), Y + 5, 6, 1);
        x.fillRect(r(X + 8), Y + 6, 4, 1);
      }
      X += w;
      n++;
    }
  // Le haut de la salle se perd dans le noir
  const nuit = x.createLinearGradient(0, 0, 0, sol);
  nuit.addColorStop(0, "#080512e8");
  nuit.addColorStop(0.34, "#0805126a");
  nuit.addColorStop(1, "#08051200");
  x.fillStyle = nuit;
  x.fillRect(0, 0, W, sol);
  // La plinthe
  for (let X = 0, i = 0; X < W; X += 30, i++) pierre(x, X, sol - 9, 29, 9, 0.9 + o.rn(i) * 0.5, Math.max(0, 0.7 - Math.abs(X - fx) / 130));

  if (large) {
    // La fenêtre en arc, la nuit, la lune et les collines
    const [fw, fh, fy] = [54, 74, 34];
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI + (i / 14) * Math.PI;
      pierre(x, r(wx + Math.cos(a) * (fw / 2 + 5) - 4), r(fy + 27 + Math.sin(a) * (fw / 2 + 5) - 4), 9, 9, 1.8);
    }
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) pierre(x, r(wx + k * (fw / 2 + 5) - 5), fy + 28 + i * 10, 10, 9, 1.6 + (i % 2) * 0.3);
    x.save();
    x.beginPath();
    x.arc(wx, fy + 27, fw / 2, Math.PI, 0);
    x.lineTo(wx + fw / 2, fy + fh);
    x.lineTo(wx - fw / 2, fy + fh);
    x.clip();
    const ciel = x.createLinearGradient(0, fy, 0, fy + fh);
    ciel.addColorStop(0, "#0b1650");
    ciel.addColorStop(1, "#3f62c4");
    x.fillStyle = ciel;
    x.fillRect(wx - fw, fy - 2, fw * 2, fh + 4);
    x.fillStyle = "#ffffff";
    for (let i = 0; i < 22; i++) x.fillRect(r(wx - fw / 2 + o.rn(i + 40) * fw), r(fy + o.rn(i + 60) * 46), 1, 1);
    o.lueur(x, wx + 9, fy + 21, 30, "#dfeaff", 0.55);
    x.fillStyle = "#fffbe6";
    x.beginPath();
    x.arc(wx + 9, fy + 21, 8, 0, 7);
    x.fill();
    x.fillStyle = "#d8d3c0";
    x.fillRect(wx + 6, fy + 18, 3, 2);
    x.fillRect(wx + 11, fy + 23, 2, 2);
    for (const [c, y, a] of [["#1d3a86", 52, 6], ["#10235c", 61, 4]] as const) {
      x.fillStyle = c;
      for (let i = -fw / 2; i < fw / 2; i++) x.fillRect(r(wx + i), r(fy + y - Math.sin(i * 0.13 + y) * a), 1, 40);
    }
    x.restore();
    x.fillStyle = FER[0];
    x.fillRect(wx - 1, fy + 1, 2, fh - 1);
    x.fillRect(wx - fw / 2, fy + 34, fw, 2);
    x.fillRect(wx - fw / 2, fy + 56, fw, 2);
    pierre(x, wx - fw / 2 - 13, fy + fh, fw + 26, 7, 2.2);
    // Deux casques sèchent sur l'appui
    for (const [i, id] of ["casque-nasal", "casque-crete"].entries()) {
      const s = o.vetement("tete", id);
      o.spr(x, s, wx - 14 + i * 28, fy + fh + 1);
    }

    // Le râtelier : cinq vraies armes, debout entre deux traverses
    const armes = ["epee-longue", "hache-double", "trident", "marteau-guerre", "epee-or"];
    const rg = r(ax - W * 0.235);
    const rl = Math.min(108, r(W * 0.2));
    poutre(x, rg - rl / 2 - 4, sol - 74, 6, 74);
    poutre(x, rg + rl / 2 - 2, sol - 74, 6, 74);
    poutre(x, rg - rl / 2 - 8, sol - 62, rl + 16, 6);
    for (const [i, id] of armes.entries()) {
      const s = o.vetement("arme", id);
      const X = rg - rl / 2 + ((i + 0.5) * rl) / armes.length;
      x.globalAlpha = 0.35;
      x.fillStyle = "#000";
      x.fillRect(r(X - s.width / 2 + 3), sol - 14 - s.height, s.width, s.height - 2);
      x.globalAlpha = 1;
      o.spr(x, s, X, sol - 12, { k: Math.min(1.5, 58 / s.height) });
    }
    poutre(x, rg - rl / 2 - 8, sol - 16, rl + 16, 7);
    // Les boucliers au-dessus
    for (const [i, id] of ["rondache-bronze", "bouclier-umbo", "bouclier-rond-peint"].entries()) {
      const s = o.vetement("arme", id);
      const k = Math.min(1.3, 30 / Math.max(s.width, s.height));
      const X = rg + (i - 1) * 36;
      x.fillStyle = "#00000055";
      x.beginPath();
      x.arc(X + 2, sol - 87, 14, 0, 7);
      x.fill();
      o.spr(x, s, X, sol - 89, { ay: 0.5, k });
    }

    // Le tonneau de trempe
    const tx = r(wx);
    x.fillStyle = "#00000070";
    x.fillRect(tx - 31, sol - 2, 66, 4);
    for (let i = 0; i < 8; i++) {
      const b = Math.sin(((i + 0.5) / 8) * Math.PI);
      x.fillStyle = BOIS[i % 2 ? 1 : 2];
      x.fillRect(tx - 28 + i * 7, sol - 30 + r(3 - b * 3), 7, 30);
      x.fillStyle = BOIS[3];
      x.fillRect(tx - 28 + i * 7, sol - 29, 1, 28);
    }
    for (const y of [25, 9]) {
      x.fillStyle = FER[1];
      x.fillRect(tx - 29, sol - y, 58, 4);
      x.fillStyle = FER[2];
      x.fillRect(tx - 29, sol - y, 58, 1);
      x.fillStyle = FER[3];
      for (let i = 0; i < 4; i++) x.fillRect(tx - 22 + i * 14, sol - y + 1, 2, 2);
    }
    // Les lingots, entre l'enclume et le foyer
    const lx = r((ax + fx) / 2 + 8);
    for (const [i, [a, b]] of ([[-19, 0], [0, 0], [19, 0], [-10, 1], [9, 1], [0, 2]] as const).entries()) {
      const c = i % 3 === 1 ? ["#7d8bb4", "#dfe8fa", "#4b5678"] : [OR[1], OR[3], OR[0]];
      x.fillStyle = c[2]!;
      x.fillRect(lx + a - 9, sol - 7 - b * 7, 18, 7);
      x.fillStyle = c[0]!;
      x.fillRect(lx + a - 8, sol - 7 - b * 7, 16, 5);
      x.fillStyle = c[1]!;
      x.fillRect(lx + a - 7, sol - 7 - b * 7, 14, 1);
    }

    // La cheminée : le manteau de pierre, la hotte évasée et ses bandes de cuivre
    const haut = sol - 80;
    for (let y = 0; y < haut; y += 1) {
      const d = 30 + Math.pow(y / haut, 2.2) * 30;
      const g = x.createLinearGradient(fx - d, 0, fx + d, 0);
      g.addColorStop(0, "#2b1a22");
      g.addColorStop(0.3, "#83503f");
      g.addColorStop(0.62, "#583339");
      g.addColorStop(1, "#1d1019");
      x.fillStyle = g;
      x.fillRect(r(fx - d), y, r(d * 2), 1);
    }
    for (const y of [r(haut * 0.38), haut - 8]) {
      const d = 31 + Math.pow(y / haut, 2.2) * 30;
      x.fillStyle = OR[0];
      x.fillRect(r(fx - d), y, r(d * 2), 6);
      x.fillStyle = OR[2];
      x.fillRect(r(fx - d), y, r(d * 2), 1);
      x.fillStyle = OR[1];
      x.fillRect(r(fx - d), y + 1, r(d * 2), 3);
      x.fillStyle = OR[3];
      for (let i = 0; i < 7; i++) x.fillRect(r(fx - d + 5 + (i * (d * 2 - 12)) / 6), y + 2, 2, 2);
    }
    // L'écusson au triskel
    x.fillStyle = OR[0];
    x.beginPath();
    x.arc(fx, haut * 0.7, 14, 0, 7);
    x.fill();
    x.fillStyle = "#2a0f14";
    x.beginPath();
    x.arc(fx, haut * 0.7, 12, 0, 7);
    x.fill();
    triskel(x, fx, haut * 0.7, 13, OR[2]);
    // Le linteau et les piliers
    pierre(x, fx - 72, haut, 144, 8, 2.6, 0.7);
    for (let i = 0; i < 6; i++) for (const k of [-1, 1]) pierre(x, fx + k * 55 - 13, haut + 8 + i * 12, 26, 12, 1.3 + (i % 2) * 0.5, 0.75);
    x.fillStyle = "#0c0508";
    x.fillRect(fx - 42, haut + 8, 84, sol - haut - 8);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      pierre(x, r(fx + Math.cos(a) * 40 - 5), r(haut + 36 + Math.sin(a) * 26 - 5), 11, 10, 2 + (i % 2) * 0.5, 1);
    }
    x.fillStyle = "#1a0a0a";
    x.fillRect(fx - 42, sol - 13, 84, 13);
    pierre(x, fx - 78, sol - 8, 156, 9, 2, 0.8);
  }

  // Le sol : des dalles en fuite
  const g = x.createLinearGradient(0, sol, 0, H);
  g.addColorStop(0, "#4a3340");
  g.addColorStop(1, "#150d18");
  x.fillStyle = g;
  x.fillRect(0, sol, W, H - sol);
  x.fillStyle = "#0b0610";
  const lignes = [0, 5, 13, 24, 39, 58];
  for (const y of lignes) if (sol + y < H) x.fillRect(0, sol + y, W, 1);
  for (let i = 0; i < lignes.length - 1; i++) {
    const pas = 22 + i * 11;
    for (let X = (W / 2) % pas - (i % 2) * (pas / 2); X < W; X += pas) {
      const vers = (X - W / 2) * 0.12;
      for (let y = lignes[i]!; y < lignes[i + 1]! && sol + y < H; y++) x.fillRect(r(X + (vers * (y - lignes[i]!)) / 14), sol + y, 1, 1);
    }
  }
  x.fillStyle = "#ffffff12";
  for (const y of lignes) x.fillRect(0, sol + y + 1, W, 1);

  // La charpente, les jambes de force et les outils pendus
  poutre(x, 0, 0, W, 9);
  poutre(x, 0, 17, W, 8);
  for (let X = r(W / 2) % 92; X < W; X += 92) {
    poutre(x, X - 5, 0, 10, 25);
    x.fillStyle = FER[2];
    x.fillRect(X - 3, 19, 2, 2);
    x.fillRect(X + 2, 19, 2, 2);
  }
  garde = { cle, toile };
  return toile;
}

/** Une grande flamme en langues : chaque colonne monte et retombe à son rythme, du rouge au blanc. */
function flammes(x: Pinceau, cx: number, base: number, l: number, h: number, t: number): void {
  for (const [k, c] of BRAISE.entries()) {
    const part = 1 - k * 0.22;
    x.fillStyle = c;
    for (let i = -l * part; i <= l * part; i += 2) {
      const bord = 1 - Math.pow(Math.abs(i) / (l * part), 2);
      const vague = 0.62 + 0.2 * Math.sin(i * 0.42 + t * 7 + k) + 0.18 * Math.sin(i * 0.9 - t * 11 + k * 2);
      const y = h * part * bord * vague;
      if (y > 1) x.fillRect(r(cx + i), r(base - y), 2, r(y));
    }
  }
}
const lanterne = (o: Outils, x: Pinceau, X: number, long: number, t: number, i: number): void => {
  const b = Math.sin(t * 0.9 + i * 2) * 2;
  x.fillStyle = FER[2];
  for (let y = 25; y < 25 + long; y += 4) x.fillRect(r(X + (b * (y - 25)) / long), y, 1, 3);
  const Y = 25 + long;
  x.fillStyle = FER[0];
  x.fillRect(r(X + b - 5), Y, 11, 14);
  x.fillStyle = OR[1];
  x.fillRect(r(X + b - 6), Y, 13, 2);
  x.fillRect(r(X + b - 6), Y + 12, 13, 2);
  x.fillStyle = Math.sin(t * 9 + i) > 0 ? OR[3] : OR[2];
  x.fillRect(r(X + b - 2), Y + 4, 5, 7);
  o.lueur(x, X + b, Y + 7, 44, "#ffb347", 0.7 + 0.08 * Math.sin(t * 7 + i * 3));
};

/** Ce qui vit dans le décor : la lune au sol, le feu, le creuset suspendu, le soufflet, la vapeur, les lanternes. */
export function vieDeLaForge(o: Outils, x: Pinceau, p: PlanDeLaForge, t: number, chaud: number, coulee: string): void {
  const { W, H, sol, foyer: fx, fenetre: wx, enclume: ax, large } = p;
  if (large) {
    x.save();
    x.globalCompositeOperation = "lighter";
    const lune = x.createLinearGradient(wx, 60, wx + 74, sol + 20);
    lune.addColorStop(0, "#8fb4ff2c");
    lune.addColorStop(1, "#8fb4ff00");
    x.fillStyle = lune;
    x.beginPath();
    x.moveTo(wx - 24, 60);
    x.lineTo(wx + 24, 60);
    x.lineTo(wx + 104, sol + 18);
    x.lineTo(wx + 30, sol + 18);
    x.fill();
    x.restore();
    // Le lit de braises puis les flammes
    const base = sol - 9;
    x.save();
    x.beginPath();
    x.rect(fx - 41, sol - 72, 82, 66);
    x.clip();
    o.lueur(x, fx, base - 14, 74, "#ff6a1c", 0.85);
    flammes(x, fx, base, 33, 58 + chaud * 12, t);
    for (let i = 0; i < 26; i++) {
      x.fillStyle = BRAISE[Math.floor(1.5 + 1.5 * Math.sin(t * 2.4 + i * 2.1))]!;
      x.fillRect(r(fx - 38 + i * 3), base - 2 - (i % 3), 3, 3 + (i % 3));
    }
    x.restore();
    // Le creuset de fonte pend à sa chaîne, plein de métal
    const b = Math.sin(t * 1.1) * 1.5;
    x.fillStyle = FER[2];
    for (let y = sol - 70; y < sol - 52; y += 4) x.fillRect(r(fx + b), y, 2, 3);
    const Y = sol - 48;
    x.fillStyle = FER[0];
    x.fillRect(r(fx - 17 + b), Y, 34, 10);
    x.fillRect(r(fx - 13 + b), Y + 10, 26, 5);
    x.fillStyle = FER[2];
    x.fillRect(r(fx - 19 + b), Y - 2, 38, 3);
    x.fillStyle = coulee;
    x.fillRect(r(fx - 15 + b), Y - 3, 30, 2);
    x.fillStyle = OR[3];
    x.fillRect(r(fx - 12 + b + ((t * 8) % 20)), Y - 3, 5, 1);
    o.lueur(x, fx + b, Y - 3, 30, coulee, 0.75);
    // Le soufflet, à droite du pilier, s'il a la place
    if (fx + 110 < W + 20) {
      const s = 0.5 + 0.5 * Math.sin(t * 2.1);
      const X = fx + 80;
      x.fillStyle = BOIS[2];
      x.fillRect(X, r(sol - 22 - s * 11), 32, 4);
      x.fillRect(X, sol - 9, 32, 4);
      x.fillStyle = "#7a2c22";
      x.fillRect(X + 2, r(sol - 18 - s * 11), 26, r(9 + s * 11));
      x.fillStyle = "#4a1712";
      for (let i = 0; i < 3; i++) x.fillRect(X + 2, r(sol - 16 - s * 11 + (i * (9 + s * 11)) / 3), 26, 1);
      x.fillStyle = OR[1];
      x.fillRect(X - 8, sol - 14, 9, 4);
    }
    // L'eau du tonneau et sa vapeur
    x.fillStyle = "#1f6fb8";
    x.fillRect(wx - 26, sol - 32, 52, 4);
    x.fillStyle = "#bfe9ff";
    x.fillRect(r(wx - 22 + ((t * 9) % 36)), sol - 32, 8, 1);
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.2 + i / 9) % 1;
      x.globalAlpha = Math.sin(u * Math.PI) * 0.22;
      x.fillStyle = "#dfeaff";
      const z = 4 + r(u * 6);
      x.fillRect(r(wx - 16 + o.rn(i) * 28 + Math.sin(t + i) * 4), r(sol - 34 - u * 36), z, z);
    }
    x.globalAlpha = 1;
    lanterne(o, x, ax - W * 0.155, 8, t, 0);
    lanterne(o, x, ax + W * 0.215, 4, t, 1);
  }
  // Ce que le feu jette sur le mur et sur les dalles
  const vif = 0.85 + 0.09 * Math.sin(t * 9) + 0.06 * Math.sin(t * 13.7);
  if (large) {
    o.lueur(x, fx, sol - 24, 150, "#ff7a24", 0.42 * vif);
    x.save();
    x.beginPath();
    x.rect(0, sol, W, H - sol);
    x.clip();
    o.lueur(x, fx, sol + 2, 150, "#ff8a2c", 0.7 * vif);
    x.restore();
  }
  x.save();
  x.beginPath();
  x.rect(0, sol, W, H - sol);
  x.clip();
  o.lueur(x, ax, sol + 2, 120, "#ff9a3c", 0.55 * chaud * vif);
  x.restore();
}

/** L'enclume de fer, ferrée d'or, sur son billot cerclé ; `ay` : le dessus de la table. */
export function enclume(x: Pinceau, ax: number, sol: number, ay: number): void {
  x.fillStyle = BOIS[1];
  x.fillRect(ax - 20, sol - 11, 40, 12);
  for (let i = 0; i < 5; i++) {
    x.fillStyle = BOIS[i % 2 ? 2 : 3];
    x.fillRect(ax - 19 + i * 8, sol - 10, 6, 10);
  }
  x.fillStyle = OR[1];
  x.fillRect(ax - 21, sol - 7, 42, 2);
  x.fillStyle = FER[0];
  x.fillRect(ax - 16, sol - 14, 32, 4);
  x.fillStyle = FER[1];
  x.fillRect(ax - 10, sol - 20, 20, 7);
  x.fillStyle = FER[2];
  x.fillRect(ax - 10, sol - 20, 3, 7);
  // La table, le talon à droite et la bigorne à gauche
  x.fillStyle = FER[1];
  x.fillRect(ax - 27, ay, 54, 10);
  for (let i = 0; i < 13; i++) x.fillRect(ax - 27 - i, ay + 1 + r(i * 0.12), 1, Math.max(1, 8 - r(i * 0.6)));
  x.fillStyle = FER[0];
  x.fillRect(ax - 27, ay + 8, 54, 2);
  x.fillStyle = FER[3];
  x.fillRect(ax - 38, ay, 65, 1);
  x.fillStyle = FER[2];
  x.fillRect(ax - 30, ay + 1, 56, 2);
  x.fillStyle = FER[0];
  x.fillRect(ax + 19, ay + 1, 3, 2);
  triskel(x, ax, ay + 6, 4, OR[2]);
}

/** Une place du creuset : un anneau de bronze gravé, pendu à deux chaînes, qui attend son objet. */
export function anneauDuCreuset(o: Outils, x: Pinceau, X: number, y: number, t: number, i: number, couleur: string, pris: boolean): void {
  x.fillStyle = "#c98f1270";
  for (const k of [-12, 12]) for (let Y = 25; Y < y - 17; Y += 5) x.fillRect(r(X + k), Y, 1, 3);
  x.fillStyle = "#170a14e0";
  x.beginPath();
  x.arc(X, y, 21, 0, 7);
  x.fill();
  o.lueur(x, X, y, pris ? 40 : 30, couleur, pris ? 0.95 : 0.4 + 0.18 * Math.sin(t * 2.4 + i));
  for (const [R, l, c] of [[21, 3, OR[0]], [20.5, 2, OR[1]], [21, 1, OR[2]]] as const) {
    x.strokeStyle = c;
    x.lineWidth = l;
    x.beginPath();
    x.arc(X, y, R, 0, 7);
    x.stroke();
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    x.fillStyle = (Math.floor(t * 3) + i) % 8 === k ? "#ffffff" : OR[3];
    x.fillRect(r(X + Math.cos(a) * 20) - 1, r(y + Math.sin(a) * 20) - 1, 3, 3);
  }
  if (!pris) {
    x.globalAlpha = 0.75 + 0.25 * Math.sin(t * 2.4 + i);
    triskel(x, X, y, 15, OR[2]);
    x.globalAlpha = 1;
  }
}
