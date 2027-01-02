/**
 * Les pièces de décor des images du robot : ruban, plaques, confettis, cadenas, étendard. Style validé par le pilote sur
 * maquette (« Le Discord rangé », 1er janvier 2027) : un paysage, un Gaulois, un ruban ; ni halo ni rayon, ni texture sur
 * les lettres. Ruban rouge pour les membres, bleu pour l'équipe et opl, or pour un grade.
 */
import { enFrappee, mot, motQuiTient, titre } from "./lettres.ts";
import { piece } from "./gens.ts";
import type { Dessin, Toile } from "./toile.ts";

export const SOMBRE = "#0a0f26";
export const MARINE = "#14235c";
export const DORE = "#ffd15c";
export const VERT_SCORE = "#6cf0a4";

interface CouleursDuRuban {
  fond: string;
  clair: string;
  sombre: string;
  creux: string;
  filet: string;
  ombre: string;
}
const RUBANS = {
  rouge: { fond: "#c4162c", clair: "#ee4a5c", sombre: "#8f1022", creux: "#5c0814", filet: "#ffc93a", ombre: "#6d0a1a" },
  bleu: { fond: "#1f3bb0", clair: "#4f73ee", sombre: "#15297c", creux: "#0d1a54", filet: "#ffc93a", ombre: "#0d1a54" },
  or: { fond: "#e3a21c", clair: "#ffe07a", sombre: "#b3740f", creux: "#6e4306", filet: "#fff3c2", ombre: "#5a3206" },
} as const satisfies Record<string, CouleursDuRuban>;
export type TeinteDeRuban = keyof typeof RUBANS;

/** Les teintes d'une plaque : bord, son clair, son sombre, le fond, les lettres. */
export const PLAQUES = {
  vert: ["#1f9d55", "#7be08f", "#14693a", "#0e3b24", "#8ff0a8"],
  gris: ["#7c86b5", "#c3cbee", "#4b5688", "#1a2244", "#dfe4fa"],
  jaune: ["#e3a21c", "#ffe07a", "#b3740f", MARINE, "#ffe07a"],
  rouge: ["#c4162c", "#ee4a5c", "#8f1022", "#3d0a14", "#ff9aa5"],
} as const satisfies Record<string, readonly [string, string, string, string, string]>;
export type TeinteDePlaque = keyof typeof PLAQUES;

/** La rangée où se pose le ruban d'une image de 238 cases, et le sol des Gaulois : plus haut si le titre a un accent. */
export const solDe = (titreDuRuban: string): number => (mot(titreDuRuban, "#ffffff").haut ? 172 : 182);

const bloc = (t: Toile, x: number, y: number, w: number, h: number, c: string, clair: string, sombre: string): void => {
  t.r(x - 1, y - 1, w + 2, h + 2, SOMBRE).r(x, y, w, h, c).r(x, y, w, 2, clair).r(x, y + h - 2, w, 2, sombre);
};

/**
 * Un ruban de bord à bord de `x0`, en entier (54 ou 44 cases de haut) ou fin (moins de 40). `couleur` : celle des lettres ;
 * un pseudo s'y écrit en doré.
 */
export function ruban(t: Toile, texte: string, z: number, o: { teinte?: TeinteDeRuban; haut?: number; x0?: number; couleur?: string; pseudo?: boolean } = {}): void {
  const c = RUBANS[o.teinte ?? "rouge"];
  const x0 = o.x0 ?? 48;
  const W = t.w;
  const large = W - 2 * x0;
  const grand = (o.haut ?? 44) >= 40;
  const max = o.pseudo ? { trois: 262, deux: 292 } : { trois: grand ? large - 12 : 0, deux: large - 12 };
  const { m, k } = motQuiTient(texte, o.couleur ?? "#ffffff", max);
  const haut = o.haut ?? (m.haut ? 54 : 44);
  // Les deux queues, derrière, avec leur coupe en pointe : le décor reparaît dans l'encoche.
  const queue = haut - 4;
  const avant = t.d.slice();
  for (const gauche of [true, false]) {
    bloc(t, gauche ? x0 - 24 : W - x0 - 20, z + 9, 44, queue, c.sombre, c.fond, c.creux);
    for (let y = z + 8; y < Math.min(t.h, z + 10 + queue); y++) {
      const e = Math.round(queue * 0.275 - Math.abs(y - z - 8.5 - queue / 2) * 0.52);
      for (let q = 0; q < e; q++) {
        const x = gauche ? x0 - 25 + q : W - x0 + 24 - q;
        if (q === e - 1) t.r(x, y, 1, 1, SOMBRE);
        else t.point(x, y, avant[y * W + x]!);
      }
    }
  }
  bloc(t, x0, z, large, haut, c.fond, c.clair, c.sombre);
  if (grand) t.r(x0, z + 4, large, 1, c.filet).r(x0, z + haut - 5, large, 1, c.filet);
  const x = Math.round((W - m.w * k) / 2);
  const y = z + Math.round((haut - 11 * k) / 2) + 1 + (m.haut && grand ? 3 : 0);
  t.pose(m, x + 2, y + 2, { k, c: c.ombre }).pose(m, x, y, { k });
  if (!o.pseudo && enFrappee(texte) && x - x0 > 30) for (const a of [x0 + 18, W - x0 - 18]) t.losange(a, z + haut / 2, 6.5, c.filet).losange(a, z + haut / 2, 2.8, c.fond);
}

/** Un ruban accroché à gauche, avec une seule queue à droite : celui des vocaux. */
export function rubanDeVocal(t: Toile, texte: string, x0: number, x1: number, z: number, haut: number): void {
  const c = RUBANS.rouge;
  const grand = haut >= 40;
  const avant = t.d.slice();
  const [qx, qw, qy] = grand ? [x1 - 24, 40, 10] : [x1 - 19, 34, 6];
  bloc(t, qx, z + qy, qw, haut - (grand ? 4 : 2), c.sombre, c.fond, c.creux);
  const pointe = grand ? (haut - 4) * 0.275 : 9;
  for (let y = z + qy - 1; y < Math.min(t.h, z + qy + haut - 1); y++) {
    const e = Math.round(pointe - Math.abs(y - z - qy + 1 - haut / 2) * (grand ? 0.52 : 0.6));
    for (let q = 0; q < e; q++) {
      const x = qx + qw - q;
      if (q === e - 1) t.r(x, y, 1, 1, SOMBRE);
      else t.point(x, y, avant[y * t.w + x]!);
    }
  }
  bloc(t, x0, z, x1 - x0, haut, c.fond, c.clair, c.sombre);
  if (grand) t.r(x0, z + 4, x1 - x0, 1, c.filet).r(x0, z + haut - 5, x1 - x0, 1, c.filet);
  const large = x1 - x0 - 16;
  const { m, k } = motQuiTient(texte, "#ffffff", { trois: grand ? large : 0, deux: large });
  const x = Math.round((x0 + x1 - m.w * k) / 2);
  const y = z + Math.round((haut - 11 * k) / 2) + (m.haut ? 2 : 0);
  t.pose(m, x + 2, y + 2, { k, c: c.ombre }).pose(m, x, y, { k });
}

/** Une plaque marine au bord doré, pour un texte fin. */
export function plaque(t: Toile, x: number, y: number, w: number, h: number): void {
  t.r(x - 2, y - 2, w + 4, h + 4, SOMBRE).r(x, y, w, h, "#ffc93a").r(x, y, w, 2, "#fff0a8").r(x, y + h - 2, w, 2, "#a86a08").r(x + 3, y + 3, w - 6, h - 6, SOMBRE).r(x + 4, y + 4, w - 8, h - 8, MARINE);
}

/** L'état écrit en grand : « Activé », « Ouvert », « 2 heures ». Centré sur `cx`, le bas à 32 cases du sol. */
export function plaqueDEtat(t: Toile, texte: string, cx: number, sol: number, teinte: TeinteDePlaque): void {
  const [bord, clair, sombre, fond, encre] = PLAQUES[teinte];
  const { m, k } = motQuiTient(texte, encre, { trois: 210, deux: 210 });
  const w = m.w * k + 36;
  const x = Math.round(cx - w / 2);
  const y = sol - 90;
  t.r(x - 2, y - 2, w + 4, 62, SOMBRE).r(x, y, w, 58, bord).r(x, y, w, 2, clair).r(x, y + 56, w, 2, sombre).r(x + 3, y + 3, w - 6, 52, SOMBRE).r(x + 4, y + 4, w - 8, 50, fond);
  titre(t, m, x + 18, y + Math.round((58 - 11 * k) / 2) + (m.haut ? 4 : 0), k, SOMBRE, 2);
}

/** Une somme en statères, sur sa plaque : la vraie pièce du jeu, puis le nombre. */
export function somme(t: Toile, texte: string, cx: number, y: number, o: { perdue?: boolean; large?: number; haut?: number } = {}): void {
  const h = o.haut ?? 84;
  const [bord, clair, sombre] = o.perdue ? PLAQUES.rouge : PLAQUES.jaune;
  const m = mot(texte, o.perdue ? "#ff7a88" : "#ffe07a");
  const w = 58 + m.w * 3;
  const L = Math.max(o.large ?? 0, w + 28);
  const x = Math.round(cx - L / 2);
  t.r(x - 2, y - 2, L + 4, h + 4, SOMBRE).r(x, y, L, h, bord).r(x, y, L, 2, clair).r(x, y + h - 2, L, 2, sombre).r(x + 3, y + 3, L - 6, h - 6, SOMBRE).r(x + 4, y + 4, L - 8, h - 8, MARINE);
  const X = x + ((L - w) >> 1);
  const Y = y + h - 56;
  const p = piece(24);
  t.pose(p, X + 2, Y + 2, { k: 2, c: SOMBRE }).pose(p, X, Y, { k: 2 });
  titre(t, m, X + 58, Y + 8, 3, SOMBRE, 2);
}

const hasard = (i: number, j: number): number => {
  const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Des confettis aux couleurs du clan, qui tombent sans à-coup sur la boucle. */
export function confettis(t: Toile, u: number, combien = 46): void {
  for (let i = 0; i < combien; i++) {
    const y = ((hasard(i, 1) + u * (1 + (i % 2))) % 1) * 190;
    const x = hasard(i, 2) * 400 + Math.sin(u * Math.PI * 2 + i) * 4;
    t.r(x, y, 3, i % 2 ? 2 : 3, ["#2f6bff", "#ffffff", "#e0263a", "#ffc93a"][i % 4]!);
  }
}

/** Des statères qui tombent. */
export function pluieDeStateres(t: Toile, u: number): void {
  const [petite, moyenne] = [piece(12), piece(16)];
  for (let i = 0; i < 22; i++) t.pose(i % 3 ? petite : moyenne, Math.round(8 + hasard(i, 2) * 372), Math.round(((hasard(i, 1) + u) % 1) * 250 - 16));
}

/** Un tas de statères, sa base sur la rangée `sol`. */
export function tasDeStateres(t: Toile, cx: number, sol: number): void {
  const p = piece(16);
  for (const [etage, n] of [[0, 5], [1, 4], [2, 3], [3, 1]] as const) for (let i = 0; i < n; i++) t.pose(p, Math.round(cx - n * 7 + i * 14 - 1), sol - 15 - etage * 9);
}

/** Un cadenas de 24 cases de large, son coin en haut à gauche. */
export function cadenas(t: Toile, x: number, y: number): void {
  const fond = t.d.slice();
  t.r(x + 3, y - 1, 18, 18, SOMBRE).r(x + 4, y, 16, 17, "#cfd8f5").r(x + 4, y, 16, 2, "#ffffff").r(x + 8, y + 4, 8, 13, SOMBRE);
  for (let j = y + 5; j < y + 16; j++) for (let i = x + 9; i < x + 15; i++) t.point(i, j, fond[j * t.w + i]!);
  t.r(x - 1, y + 15, 26, 22, SOMBRE).r(x, y + 16, 24, 20, "#e3a21c").r(x, y + 16, 24, 3, "#ffe07a").r(x, y + 33, 24, 3, "#b3740f").r(x + 20, y + 19, 4, 14, "#c98a14");
  t.r(x + 10, y + 22, 4, 4, "#3a2206").r(x + 11, y + 25, 2, 6, "#3a2206");
}

/** Le petit cadenas d'une ligne de texte, 12 cases sur 15. */
export function petitCadenas(t: Toile, x: number, y: number): void {
  t.r(x + 2, y, 8, 7, SOMBRE).r(x, y + 6, 12, 9, SOMBRE).r(x + 3, y + 1, 6, 6, "#cfd8f5").r(x + 5, y + 3, 2, 4, SOMBRE).r(x + 1, y + 7, 10, 7, "#ffc93a").r(x + 5, y + 9, 2, 3, "#3a2206");
}

/** L'étendard du nouveau venu, entre deux mâts : sa photo au milieu (72 cases de côté). */
export function etendard(t: Toile, u: number, cx: number, y: number, photo: Dessin): void {
  const [w, h] = [92, 104];
  const x = cx - w / 2;
  const onde = (j: number): number => Math.round(Math.sin(u * Math.PI * 2 + j / 18) * (j / h) * 1.6);
  for (const X of [x - 10, x + w + 4]) t.r(X - 1, y, 8, 168, SOMBRE).r(X, y, 6, 168, "#9a5f30").r(X, y, 2, 168, "#c4854a").r(X + 4, y, 2, 168, "#75441f");
  t.r(x - 12, y - 7, w + 24, 8, SOMBRE).r(x - 11, y - 6, w + 22, 6, "#9a5f30").r(x - 11, y - 6, w + 22, 2, "#c4854a");
  for (const X of [x - 15, x + w + 9]) t.r(X, y - 9, 6, 12, SOMBRE).r(X + 1, y - 8, 4, 10, "#ffc93a");
  for (let j = 0; j < h + 18; j++) {
    const e = j < h ? 0 : (j - h) * 2.55;
    const L = Math.round(w - 2 * e);
    if (L < 2) break;
    const X = Math.round(x + e + onde(j));
    const [b, g] = e ? [3, 9] : [1, 3];
    t.r(X - b, y + j, L + 2 * b, 1, SOMBRE).r(X, y + j, L, 1, "#ffc93a");
    if (L > 2 * g) t.r(X + g, y + j, L - 2 * g, 1, "#1f3bb0");
    if (!e) t.r(X + 3, y + j, 3, 1, "#4f73ee");
  }
  const d = onde(46);
  t.r(cx - 39 + d, y + 9, 78, 78, SOMBRE).r(cx - 38 + d, y + 10, 76, 76, "#ffc93a").r(cx - 37 + d, y + 11, 74, 74, SOMBRE).pose(photo, cx - 36 + d, y + 12);
}
