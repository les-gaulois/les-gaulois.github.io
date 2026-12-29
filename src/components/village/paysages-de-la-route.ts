import type { Outils, Pinceau } from "../jeu/HallVivant";

/**
 * Les cinq pays que traverse la route du pass : la plaine à l'aube, la forêt, la côte, la montagne au couchant, puis la nuit
 * des menhirs sous l'aurore, où attend l'objet de la saison. `z` va de 0 à 4 : tout (ciel, crêtes, sol, temps qu'il fait) se
 * fond d'un pays à l'autre pendant qu'on avance.
 */
export const borner = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const rvb = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const fondre = (liste: readonly string[], z: number, a = 1): string => {
  const i = Math.min(liste.length - 2, Math.floor(borner(z, 0, liste.length - 1)));
  const u = borner(z - i, 0, 1);
  const p = rvb(liste[i]!);
  const q = rvb(liste[i + 1]!);
  return `rgb(${p.map((v, k) => Math.round(v + (q[k]! - v) * u)).join(" ")} / ${a})`;
};
const nombre = (liste: readonly number[], z: number): number => {
  const i = Math.min(liste.length - 2, Math.floor(borner(z, 0, liste.length - 1)));
  return liste[i]! + (liste[i + 1]! - liste[i]!) * borner(z - i, 0, 1);
};
/** La présence d'un pays, 0 à 1. */
const poids = (z: number, k: number): number => borner(1.15 - Math.abs(z - k), 0, 1);

const CIEL = [
  ["#3a3f9e", "#1f63c9", "#0f5a94", "#2a1560", "#050a2c"],
  ["#c9678a", "#4aa3ea", "#3aa0bd", "#8a2f86", "#0c2358"],
  ["#ffb36b", "#a8ddf7", "#a4e6da", "#f0703f", "#175468"],
  ["#ffe3a0", "#eaf8ff", "#e2fbf0", "#ffc27a", "#2f8a83"],
];
const LOIN = ["#8d6aa3", "#5f9fc4", "#4b8fa6", "#5d3a86", "#14285e"];
const PRES = ["#8a7a4e", "#2f7450", "#2f7f82", "#3c2a6c", "#0c1b48"];
const SOL_HAUT = ["#dcae66", "#a08a4e", "#d9c391", "#e6eefb", "#59609e"];
const SOL_BAS = ["#8a5a2c", "#54431f", "#8f7549", "#93a9d4", "#1c2054"];
const HERBE = [
  ["#c98f2c", "#3f8a3a", "#6fa77a", "#ffffff", "#3a4a9c"],
  ["#f0c552", "#7cc04a", "#a9d08a", "#cfe0ff", "#5fd6c0"],
];

export interface LaRoute {
  cam: number;
  /** La place du Gaulois sur la route. */
  moi: number;
  depart: number;
  pas: number;
  paliers: number;
  /** Le défilement le plus loin possible, pour semer les bois au bon pays. */
  fin: number;
}

const bois = (x: Pinceau, X: number, y: number, h: number, tons: readonly [string, string, string], neige = false): void => {
  x.fillStyle = "#2a1a12";
  x.fillRect(X - 1, y - 6, 3, 6);
  const etages = Math.max(3, Math.round(h / 8));
  for (let i = 0; i < etages; i++) {
    const w = Math.round(3 + ((i + 1) / etages) * h * 0.3);
    const Y = y - h + i * ((h - 5) / etages);
    for (let k = 0; k < 7; k++) {
      const l = Math.round((w * (k + 2)) / 8);
      x.fillStyle = neige && k < 3 ? "#f3f8ff" : k < 3 ? tons[2] : k < 5 ? tons[1] : tons[0];
      x.fillRect(X - l, Math.round(Y + k * 1.3), l * 2 + 1, 2);
    }
  }
};
const chene = (x: Pinceau, X: number, y: number, r: number, tons: readonly [string, string, string], vent: number): void => {
  x.fillStyle = "#4a2d16";
  x.fillRect(X - 2, y - r, 4, r);
  for (const [dx, dy, k, c] of [[0, 0, 1, 0], [-0.55, 0.2, 0.72, 0], [0.55, 0.25, 0.7, 0], [-0.2, -0.3, 0.72, 1], [0.35, -0.1, 0.5, 1], [-0.25, -0.5, 0.4, 2]] as const) {
    x.fillStyle = tons[c];
    const q = Math.round(r * k);
    const Y = Math.round(y - r * 1.5 + dy * r);
    for (let j = -q; j <= q; j += 2) {
      const l = Math.round(Math.sqrt(q * q - j * j));
      x.fillRect(Math.round(X + dx * r + vent * (1 - j / q)) - l, Y + j, l * 2, 2);
    }
  }
};
const hutte = (o: Outils, x: Pinceau, X: number, y: number, t: number): void => {
  x.fillStyle = "#caa778";
  x.fillRect(X - 13, y - 13, 26, 13);
  x.fillStyle = "#8a6238";
  for (let i = -12; i < 13; i += 5) x.fillRect(X + i, y - 13, 1, 13);
  for (let i = 0; i < 17; i++) {
    x.fillStyle = i % 4 ? "#b88438" : "#8f5f22";
    x.fillRect(X - 2 - i, y - 30 + i, 4 + i * 2, 1);
  }
  x.fillStyle = "#3a2010";
  x.fillRect(X - 4, y - 10, 8, 10);
  x.fillStyle = "#ffcf5a";
  x.fillRect(X - 3, y - 9, 6, 9);
  o.lueur(x, X, y - 6, 22, "#ffb03a", 0.5 + 0.1 * Math.sin(t * 7 + X));
  for (let i = 0; i < 6; i++) {
    const u = (t * 0.16 + i / 6) % 1;
    x.fillStyle = `rgb(255 255 255 / ${(1 - u) * 0.4})`;
    x.fillRect(Math.round(X + Math.sin(u * 5) * 3 + u * 8), Math.round(y - 32 - u * 34), 3 + Math.round(u * 3), 3 + Math.round(u * 2));
  }
};
const menhir = (o: Outils, x: Pinceau, X: number, y: number, h: number, t: number, k: number): void => {
  for (let i = 0; i < h; i++) {
    const l = Math.round(4 + 5 * Math.sqrt(i / h));
    x.fillStyle = "#2b3569";
    x.fillRect(X - l, y - h + i, l * 2, 1);
    x.fillStyle = "#4a5796";
    x.fillRect(X - l, y - h + i, 3, 1);
  }
  const vif = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.1 + k));
  o.lueur(x, X, y - h * 0.55, 20, "#5ff0d0", 0.5 * vif);
  x.fillStyle = `rgb(140 255 226 / ${vif})`;
  for (const [dx, dy, w, q] of [[-3, 0.72, 7, 1], [0, 0.72, 1, 9], [-3, 0.45, 1, 5], [-3, 0.45, 6, 1], [2, 0.45, 1, 5]] as const) x.fillRect(X + dx, Math.round(y - h * dy), w, q);
};
const voile = (x: Pinceau, X: number, y: number, t: number): void => {
  const b = Math.round(Math.sin(t * 1.4 + X * 0.1) * 1.5);
  x.fillStyle = "#5a2f14";
  x.fillRect(X - 11, y + b - 4, 23, 4);
  x.fillRect(X - 13, y + b - 7, 3, 4);
  x.fillRect(X + 11, y + b - 8, 3, 5);
  x.fillRect(X, y + b - 27, 1, 23);
  for (let i = 0; i < 16; i++) {
    x.fillStyle = Math.floor(i / 4) % 2 ? "#d8283c" : "#fff2d8";
    x.fillRect(X - 7, y + b - 25 + i, 15 + Math.round(Math.sin((i / 16) * Math.PI) * 3), 1);
  }
};

/** Le décor derrière la route, jusqu'aux herbes du bord. Rend la rangée du sol. */
export function peindreLePays(o: Outils, x: Pinceau, W: number, H: number, t: number, r: LaRoute): number {
  const { cam } = r;
  const sol = H - Math.round(H * 0.2);
  const long = r.paliers * r.pas;
  const paysDe = (route: number): number => borner(((route - r.depart) / long) * 5 - 0.5, 0, 4);
  const z = paysDe(cam + W * 0.5);
  // Le ciel, en bandes nettes.
  for (let y = 0; y < sol; y += 4) {
    const v = (y / sol) * 3;
    const i = Math.min(2, Math.floor(v));
    const u = Math.round((v - i) * 6) / 6;
    x.fillStyle = fondre(CIEL[i]!, z);
    x.fillRect(0, y, W, 4);
    x.fillStyle = fondre(CIEL[i + 1]!, z, u);
    x.fillRect(0, y, W, 4);
  }
  const nuit = poids(z, 4);
  const soir = Math.max(nuit, poids(z, 3) * 0.6);
  // Les étoiles, puis l'aurore, qui ondule.
  if (soir > 0)
    for (let i = 0; i < 70; i++) {
      x.fillStyle = `rgb(255 255 255 / ${soir * (0.25 + 0.75 * Math.abs(Math.sin(t * 0.9 + i * 2.1)))})`;
      x.fillRect(Math.round(o.rn(i) * W), Math.round(o.rn(i + 90) * sol * 0.6), i % 8 ? 1 : 2, i % 8 ? 1 : 2);
    }
  if (nuit > 0)
    for (let b = 0; b < 3; b++)
      for (let X = 0; X < W; X += 3) {
        const q = X + cam * 0.15;
        const y = 12 + b * 13 + Math.sin(q * 0.014 + t * 0.35 + b * 1.7) * 12 + Math.sin(q * 0.043 - t * 0.5 + b) * 5;
        const l = 24 + Math.sin(q * 0.06 + t * 0.9 + b) * 12;
        const f = nuit * (0.17 + 0.1 * Math.sin(q * 0.09 + t * 1.4 + b * 2));
        x.fillStyle = `rgb(${b === 1 ? "176 110 255" : b === 2 ? "90 200 255" : "92 255 190"} / ${Math.max(0, f)})`;
        x.fillRect(X, Math.round(y), 3, Math.round(l));
        x.fillRect(X, Math.round(y + l * 0.45), 3, Math.round(l * 0.55));
      }
  // L'astre du jour monte, redescend, et la lune prend sa place.
  const ax = Math.round(W * 0.74 - cam * 0.02);
  const jour = borner(3.4 - z, 0, 1);
  if (jour > 0) {
    const y = nombre([sol * 0.42, 24, 30, sol * 0.52, sol], z);
    o.rayons(x, ax, y, 120, t * 0.12, "#fff2b0", 0.22 * jour, 16);
    o.lueur(x, ax, y, 60, z > 2.3 ? "#ff7a3a" : "#ffe08a", 0.8 * jour);
    x.fillStyle = z > 2.3 ? "#ffd08a" : "#fff6cf";
    for (let j = -12; j <= 12; j++) {
      const l = Math.round(Math.sqrt(150 - j * j));
      x.fillRect(ax - l, Math.round(y + j), l * 2, 1);
    }
  }
  if (nuit > 0.1) {
    o.lueur(x, W * 0.24, 30, 44, "#cfe4ff", 0.6 * nuit);
    x.fillStyle = `rgb(240 247 255 / ${nuit})`;
    for (let j = -10; j <= 10; j++) {
      const l = Math.round(Math.sqrt(104 - j * j));
      x.fillRect(Math.round(W * 0.24) - l, 30 + j, l * 2, 1);
    }
    x.fillStyle = `rgb(176 196 236 / ${nuit})`;
    x.fillRect(Math.round(W * 0.24) - 4, 26, 4, 4);
    x.fillRect(Math.round(W * 0.24) + 2, 33, 5, 3);
  }
  // Les nuages passent, teintés par l'heure.
  for (let i = 0; i < 6; i++) {
    const l = 44 + o.rn(i) * 60;
    const X = ((((o.rn(i + 3) * (W + 260) + t * (3 + i) - cam * 0.12) % (W + 260)) + W + 260) % (W + 260)) - 130;
    const y = 10 + o.rn(i + 8) * sol * 0.34;
    x.fillStyle = fondre(["#ffd9c4", "#ffffff", "#ffffff", "#ff9a80", "#24407c"], z, 0.62 - nuit * 0.3);
    for (const [dx, dy, w, h] of [[0, 4, 1, 5], [0.14, 0, 0.5, 5], [0.4, -4, 0.32, 8], [0.62, 1, 0.26, 4]] as const) x.fillRect(Math.round(X + dx * l), Math.round(y + dy), Math.round(w * l), h);
  }
  // Deux crêtes : douces dans la plaine, dressées et enneigées à la montagne.
  const pointe = nombre([4, 9, 6, 40, 26], z);
  const mer = poids(z, 2);
  for (let X = 0; X < W; X += 2) {
    const q = X + cam * 0.18;
    const dent = Math.abs(((q * 0.021) % 2) - 1) * 0.7 + Math.abs(((q * 0.047 + 0.6) % 2) - 1) * 0.3;
    const h = Math.round(sol - 50 - dent * pointe - Math.sin(q * 0.012) * 7 + mer * 16);
    x.fillStyle = fondre(LOIN, z);
    x.fillRect(X, h, 2, sol - h);
    const neige = borner(z - 2, 0, 1) * dent * 16;
    if (neige > 1) {
      x.fillStyle = z > 3.4 ? "#6f8fd0" : "#ffe3e6";
      x.fillRect(X, h, 2, Math.round(neige + o.rn(Math.floor(q / 4)) * 5));
    }
  }
  for (let X = 0; X < W; X += 2) {
    const q = X + cam * 0.32;
    const h = Math.round(sol - 26 - Math.sin(q * 0.016 + 2) * 8 - Math.sin(q * 0.05) * 3 + mer * 14);
    x.fillStyle = fondre(PRES, z);
    x.fillRect(X, h, 2, sol - h);
  }
  // La mer et ses voiles.
  if (mer > 0) {
    x.globalAlpha = mer;
    x.fillStyle = "#1f7fa8";
    x.fillRect(0, sol - 34, W, 34);
    x.fillStyle = "#176489";
    x.fillRect(0, sol - 14, W, 14);
    for (let i = 0; i < 60; i++) {
      const y = sol - 33 + o.rn(i) * 30;
      const X = (((o.rn(i + 5) * W + t * (6 + o.rn(i) * 8) - cam * 0.3) % W) + W) % W;
      x.fillStyle = i % 3 ? "#7fdcea" : "#ffffff";
      x.fillRect(Math.round(X), Math.round(y), 5 + Math.round(o.rn(i + 9) * 8), 1);
    }
    for (let i = 0; i < 4; i++) voile(x, Math.round(((((i * W) / 3.3 + t * 4 - cam * 0.38) % (W + 80)) + W + 80) % (W + 80)) - 40, sol - 20 + (i % 2) * 7, t);
    x.globalAlpha = 1;
  }
  // Ce qui pousse au bord : chaque pays a le sien, semé une fois pour toutes le long de la route.
  const par = 0.55;
  const large = r.fin * par + W;
  for (let i = Math.floor((cam * par - 40) / 27); i * 27 < cam * par + W + 40; i++) {
    const X = Math.round(i * 27 + o.rn(i + 11) * 18 - cam * par);
    const pays = borner(Math.round((i * 27 * 5) / large - 0.5 + (o.rn(i + 2) - 0.5) * 0.5), 0, 4);
    const a = o.rn(i + 21);
    const y = sol + 1;
    const vent = Math.sin(t * 1.1 + i) * 1.2;
    if (pays === 0) {
      if (i % 5 === 2) hutte(o, x, X, y, t);
      else if (a < 0.6) chene(x, X, y, 9 + Math.round(a * 11), ["#7a7a2c", "#a89a34", "#dcc255"], vent);
    } else if (pays === 1) bois(x, X, y, 34 + Math.round(a * 34), ["#123f2c", "#1d6238", "#3d9246"]);
    else if (pays === 2) {
      if (a < 0.35) {
        x.fillStyle = "#6c6a78";
        x.fillRect(X - 9, y - 9, 18, 9);
        x.fillRect(X - 5, y - 15, 11, 7);
        x.fillStyle = "#a9a7b4";
        x.fillRect(X - 5, y - 15, 11, 2);
        x.fillRect(X - 9, y - 9, 5, 2);
      }
    } else if (pays === 3) bois(x, X, y, 24 + Math.round(a * 34), ["#241a4e", "#3a2c72", "#584a9c"], true);
    else if (i % 3 !== 1) menhir(o, x, X, y, 26 + Math.round(a * 30), t, i);
    else bois(x, X, y, 26 + Math.round(a * 18), ["#081337", "#0f2150", "#1c3a70"]);
  }
  // La terre, d'un pays à l'autre sous les pas.
  for (let X = 0; X < W; X += 4) {
    const p = paysDe(cam + X);
    for (let b = 0; b < 5; b++) {
      const y0 = sol - 3 + Math.round((b * (H - sol + 3)) / 5);
      x.fillStyle = fondre(SOL_HAUT, p);
      x.fillRect(X, y0, 4, H - y0);
      x.fillStyle = fondre(SOL_BAS, p, b / 5);
      x.fillRect(X, y0, 4, H - y0);
    }
  }
  // Les pavés de la route qui reste, et le tapis d'or de celle qui est faite, où court la lumière.
  const ici = Math.round(r.moi - cam);
  for (let q = Math.floor(cam / 13); q * 13 < cam + W; q++) {
    const X = q * 13 - cam;
    x.fillStyle = "#00000030";
    x.fillRect(Math.round(X), sol + 1, 12, 8);
    x.fillStyle = "#ffffff38";
    x.fillRect(Math.round(X), sol, 12, 7);
  }
  const debut = Math.max(0, Math.round(-cam));
  if (ici > 0) {
    x.fillStyle = "#c98f12";
    x.fillRect(debut, sol, ici - debut, 10);
    for (let q = Math.floor(cam / 13); q * 13 < cam + ici; q++) {
      const X = Math.round(q * 13 - cam);
      const vague = Math.sin(q * 0.55 - t * 3.2);
      x.fillStyle = vague > 0.86 ? "#fffbe0" : vague > 0.55 ? "#ffe682" : "#ffcb3a";
      x.fillRect(X, sol, Math.min(12, ici - X), 7);
      x.fillStyle = "#fff1a8";
      x.fillRect(X, sol, Math.min(12, ici - X), 1);
    }
    o.lueur(x, ici, sol + 2, 54, "#ffd23f", 0.6 + 0.15 * Math.sin(t * 3));
  }
  // Les herbes du bord se couchent au vent.
  for (let q = Math.floor(cam / 4); q * 4 < cam + W; q++) {
    const X = Math.round(q * 4 - cam);
    const p = paysDe(q * 4);
    const h = 3 + Math.round(o.rn(q) * (p > 2.6 && p < 3.5 ? 3 : 7));
    x.fillStyle = fondre(HERBE[o.rn(q + 7) < 0.5 ? 0 : 1]!, p);
    x.fillRect(X, sol - 2 - h, 1, h);
    x.fillRect(X + Math.round(Math.sin(t * 1.6 + q * 0.12) * 1.4), sol - 4 - h, 2, 3);
  }
  return sol;
}

/** Une torche au pied d'une borne : éteinte tant que le palier n'est pas atteint. */
export function torche(o: Outils, x: Pinceau, X: number, y: number, t: number, allumee: number): void {
  x.fillStyle = "#4a2a12";
  x.fillRect(X - 1, y - 20, 3, 20);
  x.fillStyle = "#8f97b8";
  x.fillRect(X - 4, y - 23, 9, 4);
  x.fillStyle = "#c9d0ea";
  x.fillRect(X - 4, y - 23, 9, 1);
  if (allumee <= 0) return;
  o.lueur(x, X, y - 28, 30 + Math.sin(t * 9 + X) * 3, "#ff8a2c", 0.8 * allumee);
  for (let i = 0; i < 12; i++) {
    const u = (t * (1 + o.rn(i)) + o.rn(i + X)) % 1;
    x.fillStyle = u < 0.3 ? "#fff6c2" : u < 0.6 ? "#ffb42e" : "#e0461c";
    x.fillRect(Math.round(X - 3 + o.rn(i + 2) * 7 + Math.sin(t * 6 + i)) - (u < 0.5 ? 1 : 0), Math.round(y - 24 - u * 13 * allumee), u < 0.5 ? 3 : 2, 3);
  }
}

/** La colonne de lumière d'un booster à prendre : du ciel à la route, et ses étincelles qui montent. */
export function colonne(o: Outils, x: Pinceau, X: number, sol: number, t: number, c: string, force = 1): void {
  const [r, v, b] = rvb(c);
  const bat = 0.85 + 0.15 * Math.sin(t * 3 + X);
  for (const [l, a] of [[27, 0.13], [19, 0.16], [10, 0.24], [4, 0.3]] as const) {
    x.fillStyle = `rgb(${r} ${v} ${b} / ${a * bat * force})`;
    x.fillRect(Math.round(X - l), 0, l * 2, sol + 4);
  }
  x.fillStyle = `rgb(${r} ${v} ${b} / ${0.55 * force})`;
  for (let k = 0; k < 2; k++) {
    const u = (t * 0.7 + k / 2) % 1;
    x.beginPath();
    x.ellipse(X, sol + 5, 10 + u * 28, 2 + u * 5, 0, 0, 7);
    x.lineWidth = 1;
    x.strokeStyle = `rgb(${r} ${v} ${b} / ${(1 - u) * force})`;
    x.stroke();
  }
  for (let i = 0; i < 22; i++) {
    const u = (t * (0.18 + o.rn(i) * 0.22) + o.rn(i + 4)) % 1;
    x.fillStyle = i % 3 ? `rgb(${r} ${v} ${b} / ${Math.sin(u * Math.PI) * force})` : `rgb(255 255 255 / ${Math.sin(u * Math.PI) * force})`;
    x.fillRect(Math.round(X - 20 + o.rn(i + 8) * 40 + Math.sin(t * 2 + i) * 3), Math.round(sol - u * sol), 2, i % 4 ? 2 : 4);
  }
}

/** Le grand portail de pierre du dernier palier, l'aurore prise dedans. */
export function portail(o: Outils, x: Pinceau, X: number, sol: number, t: number): void {
  const h = 104;
  o.rayons(x, X, sol - 62, 150, t * 0.3, "#8fffe0", 0.5, 20);
  for (let i = 0; i < 46; i++)
    for (let j = 0; j < h - 14; j += 4) {
      const q = Math.sin(i * 0.22 + t * 1.2 + j * 0.05) + Math.sin(j * 0.09 - t * 1.7);
      x.fillStyle = q > 0.9 ? "#d8fff2" : q > 0.2 ? "#5ff0c8" : q > -0.7 ? "#4a7bff" : "#7a3fe0";
      x.globalAlpha = 0.72;
      x.fillRect(X - 23 + i, sol - h + 14 + j, 1, 4);
    }
  x.globalAlpha = 1;
  for (const k of [-1, 1]) {
    const Y = X + k * 31;
    for (let i = 0; i < h; i++) {
      const l = 8 + (i > h - 10 ? 2 : 0) + (o.rn(Math.floor(i / 6) + k) > 0.6 ? 1 : 0);
      x.fillStyle = "#39457f";
      x.fillRect(Y - l, sol - h + i, l * 2, 1);
      x.fillStyle = k < 0 ? "#6f7fc4" : "#232c5c";
      x.fillRect(Y - l, sol - h + i, 3, 1);
    }
  }
  x.fillStyle = "#4a579a";
  x.fillRect(X - 47, sol - h - 12, 94, 16);
  x.fillStyle = "#8c9cde";
  x.fillRect(X - 47, sol - h - 12, 94, 3);
  x.fillStyle = "#232c5c";
  x.fillRect(X - 47, sol - h + 1, 94, 3);
  x.fillStyle = "#ffe27a";
  for (let i = -3; i <= 3; i++) if (i) x.fillRect(X + i * 12 - 1, sol - h - 7, 3, 5);
  o.lueur(x, X, sol - 58, 70, "#7fffe0", 0.55 + 0.12 * Math.sin(t * 2));
}

/** Le temps qu'il fait, devant tout : pollen, feuilles, embruns, neige, lucioles et étoiles filantes. */
export function tempsQuIlFait(o: Outils, x: Pinceau, W: number, H: number, sol: number, t: number, r: LaRoute): void {
  const z = borner(((r.cam + W * 0.5 - r.depart) / (r.paliers * r.pas)) * 5 - 0.5, 0, 4);
  const grain = (n: number, a: number, vx: number, vy: number, tons: readonly string[], w: number, h: number): void => {
    x.globalAlpha = a;
    for (let i = 0; i < n; i++) {
      const X = (((o.rn(i) * W + t * vx * (0.6 + o.rn(i + 2)) + Math.sin(t + i) * 6 - r.cam * 0.8) % W) + W) % W;
      const y = (((o.rn(i + 4) * H + t * vy * (0.6 + o.rn(i + 6))) % H) + H) % H;
      x.fillStyle = tons[i % tons.length]!;
      x.fillRect(Math.round(X), Math.round(y), w, h + (i % 2));
    }
    x.globalAlpha = 1;
  };
  const p = [0, 1, 2, 3, 4].map((k) => poids(z, k));
  if (p[0]! > 0) grain(26, p[0]! * 0.9, 10, -4, ["#fff6da", "#ffe08a"], 1, 1);
  if (p[1]! > 0) grain(22, p[1]!, 13, 15, ["#7cc04a", "#e8b84a", "#d8683a"], 3, 1);
  if (p[3]! > 0) grain(90, p[3]!, -9, 26, ["#ffffff", "#e2ecff"], 2, 1);
  if (p[4]! > 0) {
    for (let i = 0; i < 26; i++) {
      const X = (((o.rn(i) * W + Math.sin(t * 0.7 + i) * 20 - r.cam) % W) + W) % W;
      const y = sol - 8 - o.rn(i + 3) * 60 + Math.sin(t * 1.1 + i * 2) * 8;
      const v = p[4]! * Math.max(0, Math.sin(t * 1.6 + i * 1.3));
      o.lueur(x, X, y, 9, "#b8ff8a", 0.6 * v);
      x.fillStyle = `rgb(232 255 190 / ${v})`;
      x.fillRect(Math.round(X), Math.round(y), 2, 2);
    }
    const u = (t % 6) / 0.9;
    if (u < 1) {
      const n = Math.floor(t / 6);
      for (let k = 0; k < 16; k++) {
        x.fillStyle = `rgb(255 255 255 / ${p[4]! * (1 - k / 16) * (1 - u)})`;
        x.fillRect(Math.round(W * (0.2 + o.rn(n) * 0.5) + u * 150 - k * 3), Math.round(8 + o.rn(n + 1) * 24 + u * 40 - k * 0.8), 3, 1);
      }
    }
  }
  // Un vol d'oiseaux traverse le jour.
  if (z < 3.2)
    for (let i = 0; i < 7; i++) {
      const X = ((t * 17 + i * 13 + 400 - r.cam * 0.2) % (W + 220) + W + 220) % (W + 220) - 60;
      const y = 26 + Math.abs(i - 3) * 5 + Math.sin(t * 0.8 + i) * 2;
      const a = Math.sin(t * 9 + i) > 0 ? 1 : -1;
      x.fillStyle = z > 1.4 ? "#ffffff" : "#33284e";
      x.fillRect(Math.round(X), Math.round(y), 2, 1);
      x.fillRect(Math.round(X) - 3, Math.round(y) - a, 3, 1);
      x.fillRect(Math.round(X) + 2, Math.round(y) - a, 3, 1);
    }
}
