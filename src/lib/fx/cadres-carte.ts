/**
 * Les cadres animés de la carte d'un membre (rayon « Cadres », 17 novembre 2026), refaits fins le 28 novembre 2026 à la
 * demande du pilote : « moins gros, plus fin, subtil », « beaucoup plus d'animations que de cadre », « que ça rende l'ADN
 * d'une carte : un cadre, c'est pas très réaliste ». Un cadre n'est plus une bordure posée autour de la carte : c'est le
 * liseré imprimé de la carte elle-même, deux cases (commun, peu commun) ou trois (au-delà), qui suit ses coins arrondis
 * et ne déborde jamais, et son animation, qui vit sur l'image, près du bord. La rareté se voit au nombre de mouvements.
 *
 * Chaque cadre a quatre parts : le liseré (`bord`, case par case), le reflet qui suit l'inclinaison de la carte (la même
 * lumière que celle de la face, `04-poste.css`), une ombre fine au bord de l'image (le relief d'une carte imprimée), puis
 * ses effets (`voile` sur l'image près du bord, `plus` pour ce qui se pose case à case).
 *
 * Rien ici ne touche au navigateur : `peindreLeCadre` écrit des couleurs dans un tableau, que `cartes-mouvement.ts` pose
 * sur la toile. Aucun hasard qui change d'un appel à l'autre : le même instant redonne la même image. Rien ne clignote :
 * le Glitch change d'image trois fois par seconde au plus, l'éclair de la Foudre monte et s'éteint en douceur.
 */

export const CARTE_L = 96;
export const CARTE_H = 160;
/** La toile du cadre a la taille de la carte : rien n'en sort. */
export const MARGE_DU_CADRE = 0;
export const LARGEUR_DU_CADRE = CARTE_L + 2 * MARGE_DU_CADRE;
export const HAUTEUR_DU_CADRE = CARTE_H + 2 * MARGE_DU_CADRE;

export const CADRES_ANIMES = [
  "corde", "bois", "pierre", "fer",
  "lierre", "vagues", "damier", "tartan", "sablier", "tricolore", "braise", "givre",
  "or-liquide", "runes", "lave", "circuit", "rubis",
  "aurore", "toxique", "neon", "galaxie",
  "foudre", "arc-en-ciel", "glitch", "plasma", "soleil",
] as const;
export type CadreDeCarte = (typeof CADRES_ANIMES)[number];

type Rvb = [number, number, number];
type Pose = (x: number, y: number, c: Rvb, a?: number) => void;
/** Une case de la carte : sa place, `d` sa distance au bord (vers l'intérieur), `p` sa place sur le tour. */
interface Lieu {
  x: number;
  y: number;
  d: number;
  p: number;
}
interface Dessin {
  /** L'épaisseur du liseré, en cases. */
  trait: 2 | 3;
  /** La couleur d'une case du liseré. */
  bord: (l: Lieu, t: number) => Rvb;
  /** La teinte du reflet qui suit l'inclinaison de la carte. */
  reflet?: Rvb;
  /** Jusqu'où, depuis le bord, l'effet se pose sur l'image (16 cases par défaut). */
  bande?: number;
  /** L'effet posé sur l'image : une couleur et son opacité, ou rien. */
  voile?: (l: Lieu, t: number) => readonly [Rvb, number] | null;
  /** Ce qui se pose par-dessus, case à case : feuilles, gouttes, étoiles. */
  plus?: (pose: Pose, t: number) => void;
}

/** La forme d'une carte où peindre un cadre : sa taille et le rayon de ses coins, en cases. */
export interface FormeDuCadre {
  largeur: number;
  hauteur: number;
  rayon: number;
}
/** La carte d'un membre : ses coins font 3,2 cases de la feuille de style, qui en valent deux ici. */
export const CARTE_DU_MEMBRE: FormeDuCadre = { largeur: CARTE_L, hauteur: CARTE_H, rayon: 6.4 };

/* La forme de la carte en cours de peinture, et la longueur de son tour (`P`), en cases : `regler` les pose avant chaque
   dessin, tout se peint d'un trait. */
let W = CARTE_L;
let H = CARTE_H;
let R = CARTE_DU_MEMBRE.rayon;
let LH = 0;
let LV = 0;
let Q = 0;
let P = 0;
function regler({ largeur, hauteur, rayon }: FormeDuCadre): void {
  W = largeur;
  H = hauteur;
  R = rayon;
  LH = W - 2 * R;
  LV = H - 2 * R;
  Q = (Math.PI * R) / 2;
  P = 2 * LH + 2 * LV + 4 * Q;
}
regler(CARTE_DU_MEMBRE);
const BLANC: Rvb = [255, 255, 255];
const OMBRE: Rvb = [6, 10, 28];
/** L'inclinaison de la carte pendant qu'un cadre se peint (de -1 à 1) : l'arc-en-ciel et le plasma changent avec elle. */
let MX = 0;
let MY = 0;

const h = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const mod = (a: number, n: number): number => ((a % n) + n) % n;
const mix = (a: Rvb, b: Rvb, k: number): Rvb => {
  const u = Math.max(0, Math.min(1, k));
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
};
const mul = (c: Rvb, k: number): Rvb => [c[0] * k, c[1] * k, c[2] * k];
const onde = (t: number, v = 1, ph = 0): number => 0.5 + 0.5 * Math.sin(t * v + ph);
const doux = (u: number): number => {
  const k = Math.max(0, Math.min(1, u));
  return k * k * (3 - 2 * k);
};
function tsl(teinte: number, s: number, l: number): Rvb {
  const hh = mod(teinte, 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (v: number): number => {
    const u = mod(v, 1);
    return u < 1 / 6 ? p + (q - p) * 6 * u : u < 0.5 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p;
  };
  return [f(hh + 1 / 3) * 255, f(hh) * 255, f(hh - 1 / 3) * 255];
}
/** Une lumière qui fait le tour du liseré, lentement : `v` cases par seconde, `l` sa longueur. */
const eclat = (c: Rvb, p: number, t: number, v: number, l: number, force = 0.5): Rvb => {
  const k = mod(p - t * v, P);
  return k < l ? mix(c, BLANC, force * Math.sin((k / l) * Math.PI)) : c;
};
/** Une lueur douce au bord de l'image, de la fin du liseré à `n` cases. */
const lueur = (d: number, trait: number, n: number, force: number): number => (d < n ? force * (1 - (d - trait) / (n - trait)) : 0);

/* ---------- La forme de la carte ---------- */

interface Forme {
  d: Float32Array;
  p: Float32Array;
  bandes: Map<number, Uint32Array>;
}
const FORMES = new Map<string, Forme>();
/** La distance au bord et la place sur le tour de chaque case de la carte en cours, calculées une fois par forme. */
function forme(): Forme {
  const cle = `${W}/${H}/${R}`;
  const connue = FORMES.get(cle);
  if (connue) return connue;
  const d = new Float32Array(W * H);
  const p = new Float32Array(W * H);
  const hx = W / 2 - R;
  const hy = H / 2 - R;
  const debut = [0, LH, LH + Q, LH + Q + LV, LH + 2 * Q + LV, 2 * LH + 2 * Q + LV, 2 * LH + 3 * Q + LV, 2 * LH + 3 * Q + 2 * LV];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const X = x + 0.5 - W / 2;
      const Y = y + 0.5 - H / 2;
      const qx = Math.abs(X) - hx;
      const qy = Math.abs(Y) - hy;
      let pp: number;
      if (qx > 0 && qy > 0) {
        d[i] = R - Math.hypot(qx, qy);
        if (X > 0 && Y < 0) pp = debut[1]! + R * Math.atan2(qx, qy);
        else if (X > 0) pp = debut[3]! + R * Math.atan2(qy, qx);
        else if (Y > 0) pp = debut[5]! + R * Math.atan2(qx, qy);
        else pp = debut[7]! + R * Math.atan2(qy, qx);
      } else {
        d[i] = R - Math.max(qx, qy);
        if (qx > qy) pp = X > 0 ? debut[2]! + Math.max(-hy, Math.min(hy, Y)) + hy : debut[6]! + hy - Math.max(-hy, Math.min(hy, Y));
        else pp = Y < 0 ? debut[0]! + Math.max(-hx, Math.min(hx, X)) + hx : debut[4]! + hx - Math.max(-hx, Math.min(hx, X));
      }
      p[i] = pp;
    }
  }
  const nouvelle: Forme = { d, p, bandes: new Map() };
  FORMES.set(cle, nouvelle);
  return nouvelle;
}
/** Les cases de la carte en cours à moins de `n` cases du bord. */
function bande(n: number): Uint32Array {
  const { d, bandes } = forme();
  let b = bandes.get(n);
  if (b) return b;
  const liste: number[] = [];
  for (let i = 0; i < W * H; i++) if (d[i]! >= 0 && d[i]! < n) liste.push(i);
  b = Uint32Array.from(liste);
  bandes.set(n, b);
  return b;
}
/**
 * La case dont le milieu est à `dd` + ½ cases du bord, à la place `place` du tour, et la direction de l'intérieur de la
 * carte. Le point est pris sur la carte continue, puis ramené à la case : la même profondeur donne la même rangée sur les
 * quatre côtés (une case de plus à droite et en bas sinon).
 */
function au(place: number, dd: number): [number, number, number, number] {
  let p = mod(place, P);
  const D = dd + 0.5;
  const ici = (x: number, y: number, nx: number, ny: number): [number, number, number, number] => [x - 0.5, y - 0.5, nx, ny];
  const coin = (cx: number, cy: number, ux: number, uy: number) => ici(cx + ux * (R - D), cy + uy * (R - D), -ux, -uy);
  if (p < LH) return ici(R + p, D, 0, 1);
  p -= LH;
  if (p < Q) return coin(W - R, R, Math.sin(p / R), -Math.cos(p / R));
  p -= Q;
  if (p < LV) return ici(W - D, R + p, -1, 0);
  p -= LV;
  if (p < Q) return coin(W - R, H - R, Math.cos(p / R), Math.sin(p / R));
  p -= Q;
  if (p < LH) return ici(W - R - p, H - D, 0, -1);
  p -= LH;
  if (p < Q) return coin(R, H - R, -Math.sin(p / R), Math.cos(p / R));
  p -= Q;
  if (p < LV) return ici(D, H - R - p, 1, 0);
  p -= LV;
  return coin(R, R, -Math.cos(p / R), -Math.sin(p / R));
}
const CROIX: readonly [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DIAGONALES: readonly [number, number][] = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
/** Une petite étoile à quatre branches : `k` de 0 à 1, sa taille du moment. */
function etoile(pose: Pose, x: number, y: number, k: number, c: Rvb, a = 1): void {
  if (k <= 0.05) return;
  pose(x, y, mix(c, BLANC, 0.6), a * Math.min(1, k * 2));
  const n = k > 0.75 ? 2 : k > 0.35 ? 1 : 0;
  for (let e = 1; e <= n; e++) for (const [ax, ay] of CROIX) pose(x + ax * e, y + ay * e, c, a * (e === n ? 0.55 : 0.9));
  if (k > 0.9) for (const [ax, ay] of DIAGONALES) pose(x + ax, y + ay, c, a * 0.35);
}
/** Un halo rond, plus clair au milieu. */
function halo(pose: Pose, x: number, y: number, r: number, c: Rvb, a: number): void {
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const e = Math.hypot(i, j) / (r + 0.5);
      if (e < 1) pose(x + i, y + j, c, a * (1 - e) ** 1.5);
    }
  }
}
/** Une goutte qui pend sous le bord du haut, grandit, se détache et tombe. */
function goutte(pose: Pose, x: number, f: number, clair: Rvb, sombre: Rvb, haut = 3): void {
  const l = f < 0.7 ? 1 + 7 * doux(f / 0.7) : 8 - 7 * doux((f - 0.7) / 0.3);
  for (let k = 0; k < l; k++) {
    const c = mix(clair, sombre, k / 8);
    pose(x, haut + k, c);
    if (k < l * 0.45) pose(x + 1, haut + k, mul(c, 0.82));
  }
  pose(x, haut + l, mix(clair, BLANC, 0.4));
  pose(x + 1, haut + l, sombre);
  if (f > 0.7) {
    const g = (f - 0.7) / 0.3;
    pose(x, haut + 8 + g * 16, clair, 1 - g);
  }
}

/* ---------- Le givre des coins, dessiné une fois ---------- */

const G = 24;
let GIVRE: Float32Array | null = null;
/** Les aiguilles de glace d'un coin : pour chaque case, la longueur de branche qu'il faut pour l'atteindre. */
function givre(): Float32Array {
  if (GIVRE) return GIVRE;
  const g = new Float32Array(G * G).fill(Infinity);
  const trace = (x0: number, y0: number, an: number, l: number, depart: number, rang: number): void => {
    for (let s = 0; s <= l; s += 0.4) {
      const x = Math.round(x0 + Math.cos(an) * s);
      const y = Math.round(y0 + Math.sin(an) * s);
      if (x < 0 || y < 0 || x >= G || y >= G) return;
      const i = y * G + x;
      g[i] = Math.min(g[i]!, depart + s);
      if (rang === 0 && s > 2 && Math.round(s * 2.5) % 8 === 0) {
        const reste = Math.max(1.5, (l - s) * 0.38);
        trace(x0 + Math.cos(an) * s, y0 + Math.sin(an) * s, an + 0.95, reste, depart + s, 1);
        trace(x0 + Math.cos(an) * s, y0 + Math.sin(an) * s, an - 0.95, reste, depart + s, 1);
      }
    }
  };
  for (const [an, l] of [[0.12, 22], [0.48, 17], [0.79, 21], [1.1, 16], [1.45, 22]] as const) trace(1, 1, an, l, 0, 0);
  GIVRE = g;
  return g;
}

/* ---------- Les runes, les éclairs ---------- */

/** Six runes de trois cases sur cinq, inventées : aucune lettre d'un alphabet. */
const RUNES: readonly (readonly string[])[] = [
  ["#..", "##.", "#.#", "#..", "#.."],
  [".#.", "#.#", ".#.", "#.#", ".#."],
  ["#.#", "#.#", ".#.", "#.#", "#.#"],
  [".#.", "###", ".#.", ".#.", ".#."],
  ["#..", "#.#", "##.", "#.#", "#.."],
  ["##.", "#..", "#.#", "..#", ".##"],
];
const NOMBRE_DE_RUNES = 11;
/** La lumière de chaque rune, de 0 à 1 : une seule s'allume à la fois, puis passe à la suivante. */
const lumiereDeRune = (i: number, t: number): number => {
  const e = Math.abs(mod(t * 0.7 - i + NOMBRE_DE_RUNES / 2, NOMBRE_DE_RUNES) - NOMBRE_DE_RUNES / 2);
  return doux(1 - e / 1.3);
};
const placeDeRune = (i: number): [number, number] => {
  const [x, y] = au(((i + 0.5) * P) / NOMBRE_DE_RUNES, 7);
  return [Math.round(x), Math.round(y)];
};
/** L'éclair numéro `k` : sa force à l'instant `t` (il monte en 0,15 s, s'éteint en 0,5 s) et le tour où il tombe. */
const ECLAIRS = 3;
const PERIODE_DE_L_ECLAIR = 7;
function eclair(k: number, t: number): [number, number] {
  const u = t / PERIODE_DE_L_ECLAIR + k / ECLAIRS;
  const f = mod(u, 1) * PERIODE_DE_L_ECLAIR;
  const force = f < 0.15 ? f / 0.15 : f < 0.65 ? 1 - (f - 0.15) / 0.5 : 0;
  return [force, Math.floor(u)];
}
/** Le Glitch change d'image trois fois par seconde : au-delà, il clignoterait (WCAG 2.3.1, « animations calmes »). */
const PAS_DU_GLITCH = 3;

/* ---------- Les dessins ---------- */

const DESSINS: Readonly<Record<CadreDeCarte, Dessin>> = {
  /* ---------- Communs : un liseré, un mouvement ---------- */

  /* La corde : une torsade de chanvre fine, qui tourne doucement sur elle-même, et un reflet qui en fait le tour. */
  corde: {
    trait: 2,
    reflet: [255, 236, 200],
    bord: ({ d, p }, t) => {
      const k = mod(p + d * 2.5 - t * 1.4, 6);
      const c: Rvb = k < 0.9 ? [92, 58, 26] : k < 3.2 ? [226, 186, 124] : [164, 116, 62];
      return eclat(d < 1 ? c : mul(c, 0.84), p, t, 9, 26, 0.35);
    },
  },

  /* Le bois verni : des lattes fines, leur fil, des clous ; le vernis accroche une lumière qui glisse. */
  bois: {
    trait: 2,
    reflet: [255, 230, 190],
    bord: ({ d, p }, t) => {
      const latte = Math.floor(p / 18);
      const r = mod(p, 18);
      let c = mix([112, 66, 30], [176, 118, 62], h(latte * 7));
      if (h(Math.floor(p) * 3 + latte) > 0.78) c = mul(c, 0.82);
      if (r < 1) c = [46, 28, 12];
      else if (r >= 8.5 && r < 9.5 && d < 1) c = [70, 72, 80];
      return eclat(d < 1 ? c : mul(c, 0.8), p, t, 10, 30, 0.45);
    },
  },

  /* La pierre moussue : des blocs fins et leurs joints ; la mousse s'allume doucement, et des lucioles passent au bas. */
  pierre: {
    trait: 2,
    reflet: [230, 240, 230],
    bord: ({ d, p }, t) => {
      const bloc = Math.floor(p / 10);
      let c = mix([116, 122, 134], [164, 170, 182], h(bloc * 5 + (d < 1 ? 0 : 3)));
      if (mod(p, 10) < 1) c = [62, 66, 74];
      const mousse = h(Math.floor(p / 2) * 11);
      if (mousse > 0.84) c = mix([44, 116, 50], [130, 226, 110], onde(t, 0.9, mousse * 50));
      return d < 1 ? c : mul(c, 0.8);
    },
    plus: (pose, t) => {
      for (let i = 0; i < 6; i++) {
        const vie = mod(t / (9 + h(i) * 5) + h(i + 3), 1);
        const x = 6 + h(i + 8) * (W - 12) + Math.sin(t * 0.5 + i * 2) * 5;
        const y = H - 8 - Math.sin(vie * Math.PI) * 14 - h(i + 1) * 6;
        const a = Math.sin(vie * Math.PI) * onde(t, 1.3, i * 1.7);
        pose(x, y, [210, 255, 140], a);
        pose(x, y - 1, [210, 255, 140], a * 0.3);
      }
    },
  },

  /* Le fer riveté : des plaques d'acier brossé, un rivet par plaque, un éclat qui court. */
  fer: {
    trait: 2,
    reflet: [240, 244, 250],
    bord: ({ d, p }, t) => {
      const r = mod(p, 16);
      let c = mix([84, 90, 102], [140, 148, 162], h(Math.floor(p / 16)) * 0.7 + h(Math.floor(p) * 5 + d) * 0.3);
      if (r < 1) c = [32, 34, 40];
      else if (r >= 7 && r < 9) c = r < 8 && d < 1 ? [236, 240, 246] : [96, 102, 114];
      return eclat(d < 1 ? c : mul(c, 0.78), p, t, 16, 12, 0.55);
    },
  },

  /* ---------- Peu communs : un liseré, un effet sur l'image ---------- */

  /* Le lierre : une écorce fine ; une liane court au bord de l'image, ses feuilles se balancent et des fleurs s'ouvrent,
     chacune à son heure, puis se referment. */
  lierre: {
    trait: 2,
    reflet: [220, 255, 200],
    bord: ({ d, p }) => {
      const c = mix([58, 40, 22], [104, 76, 42], h(Math.floor(p / 3) * 3 + d * 7));
      return d < 1 ? mul(c, 1.12) : mul(c, 0.8);
    },
    plus: (pose, t) => {
      const ecart = (p: number): number => 3.4 + 1.2 * Math.sin(p / 7 + Math.sin(t * 0.45 + p / 40) * 0.8);
      for (let p = 0; p < P; p += 0.5) {
        const [x, y] = au(p, ecart(p));
        pose(x, y, [40, 120, 58]);
      }
      for (let i = 0; i < Math.floor(P / 11); i++) {
        const p0 = i * 11 + 4;
        const [x, y, nx, ny] = au(p0, ecart(p0));
        const an = (i % 2 ? 0.75 : -0.75) + 0.28 * Math.sin(t * 0.8 + i * 1.3);
        const ux = nx * Math.cos(an) - ny * Math.sin(an);
        const uy = ny * Math.cos(an) + nx * Math.sin(an);
        const l = i % 3 === 0 ? 4 : 3;
        for (let k = 1; k <= l; k++) {
          const c: Rvb = k === l ? [140, 222, 128] : [62, 156, 74];
          pose(x + ux * k, y + uy * k, c);
          if (k === 2) {
            pose(x + ux * k - uy, y + uy * k + ux, [88, 190, 96]);
            pose(x + ux * k + uy, y + uy * k - ux, [88, 190, 96]);
          }
        }
      }
      for (let i = 0; i < 7; i++) {
        const vie = mod(t / 11 + i / 7, 1);
        const ouvert = Math.sin(vie * Math.PI);
        if (ouvert < 0.2) continue;
        const p0 = (i * P) / 7 + 31;
        const [x, y, nx, ny] = au(p0, ecart(p0) + 2);
        const fleur: Rvb = i % 2 ? [255, 242, 248] : [255, 140, 196];
        if (ouvert > 0.45) for (const [ax, ay] of CROIX) pose(x + ax + nx, y + ay + ny, fleur);
        if (ouvert > 0.85) for (const [ax, ay] of DIAGONALES) pose(x + ax + nx, y + ay + ny, fleur, 0.6);
        pose(x + nx, y + ny, [255, 206, 60]);
      }
    },
  },

  /* Les vagues : un liseré de mer profonde ; la houle roule tout autour, au bord de l'image, avec son écume, et des
     bulles montent le long des côtés. */
  vagues: {
    trait: 2,
    reflet: [220, 245, 255],
    bande: 10,
    bord: ({ d, p }, t) => eclat(d < 1 ? [16, 64, 136] : [36, 116, 196], p, t, 11, 20, 0.5),
    voile: ({ d, p }, t) => {
      const creste = 3.4 + 1.8 * Math.sin(p / 6.5 - t * 1.1) + 0.6 * Math.sin(p / 2.3 + t * 0.7);
      if (Math.abs(d - creste) < 0.6) return [[240, 252, 255], 0.85];
      if (d < creste) return [mix([30, 110, 200], [110, 196, 246], (d - 2) / creste), 0.42];
      return null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < 10; i++) {
        const vie = mod(t * (0.06 + h(i) * 0.04) + h(i + 2), 1);
        const x = i % 2 ? 5 + h(i + 5) * 7 + Math.sin(t + i) : W - 6 - h(i + 5) * 7 + Math.sin(t + i);
        const y = H - 6 - vie * 70;
        const a = Math.sin(vie * Math.PI) * 0.75;
        if (i % 3 === 0) for (const [ax, ay] of CROIX) pose(x + ax, y + ay, [200, 236, 255], a);
        else pose(x, y, [200, 236, 255], a);
      }
    },
  },

  /* Le damier : des cases noires et blanches qui défilent, et un filet d'or au bord de l'image où passe une lumière. */
  damier: {
    trait: 2,
    reflet: [255, 244, 210],
    bande: 4,
    bord: ({ d, p }, t) => ((Math.floor((p - t * 2) / 2) + Math.floor(d)) % 2 ? [242, 242, 246] : [24, 26, 32]),
    voile: ({ d, p }, t) => (d >= 2.5 && d < 3.5 ? [eclat([214, 160, 40], p, t, 14, 22, 0.7), 0.9] : null),
  },

  /* Le tartan du clan : un tissage rouge, vert et or qui glisse, et sa frange, dont les fils bougent doucement. */
  tartan: {
    trait: 2,
    reflet: [255, 236, 200],
    bord: ({ d, p }, t) => {
      const k = mod(p - t * 1.5, 12);
      let c: Rvb = k < 2 ? [242, 194, 48] : k >= 5 && k < 9 ? [16, 76, 56] : [200, 22, 50];
      if (d >= 1) c = mix(c, [16, 76, 56], 0.45);
      return c;
    },
    plus: (pose, t) => {
      for (let i = 0; i < Math.floor(P / 2); i++) {
        const [x, y, nx, ny] = au(i * 2, 2);
        const l = 1 + (i % 3 === 0 ? 1 : 0);
        const s = Math.sin(t * 1.1 + i * 0.35) * 0.6;
        const c = ([[200, 22, 50], [16, 76, 56], [242, 194, 48]] as Rvb[])[i % 3]!;
        for (let k = 0; k < l; k++) pose(x + nx * k + ny * s * k, y + ny * k + nx * s * k, c, 0.85);
      }
    },
  },

  /* Le sablier : un liseré de laiton ; le sable tombe grain à grain le long des côtés et s'amasse dans les coins du bas,
     puis le tas redescend, comme un sablier qu'on retourne. */
  sablier: {
    trait: 2,
    reflet: [255, 240, 200],
    bord: ({ d, p }, t) => eclat(d < 1 ? [226, 178, 80] : [150, 100, 30], p, t, 8, 30, 0.5),
    plus: (pose, t) => {
      for (let i = 0; i < 28; i++) {
        const vie = mod(t * (0.07 + h(i) * 0.02) + h(i + 6), 1);
        const x = i % 2 ? 4 + (i % 3) : W - 5 - (i % 3);
        pose(x, 4 + vie * (H - 14), h(i + 1) > 0.5 ? [255, 236, 170] : [222, 176, 92], Math.min(1, (1 - vie) * 6));
      }
      const tas = 2 + 7 * doux(onde(t, (2 * Math.PI) / 30, -Math.PI / 2));
      for (const cote of [0, 1]) {
        for (let dx = 0; dx < tas * 1.6; dx++) {
          const haut = tas - dx * 0.62;
          for (let k = 0; k < haut; k++) {
            const x = cote ? W - 3 - dx : 2 + dx;
            pose(x, H - 3 - k, h(dx * 7 + k * 3 + cote) > 0.7 ? [255, 236, 170] : [214, 168, 86], 0.95);
          }
        }
      }
    },
  },

  /* Tricolore : trois filets, bleu, blanc et rouge, parcourus d'une onde de lumière, comme un drapeau dans le vent. */
  tricolore: {
    trait: 2,
    reflet: [255, 255, 255],
    bande: 7,
    bord: ({ d, p }, t) => mul(d < 1 ? [31, 79, 216] : [240, 242, 250], 0.82 + 0.26 * Math.sin((p - t * 14) / 9)),
    voile: ({ d, p }, t) => {
      const vent = 0.82 + 0.26 * Math.sin((p - t * 14) / 9);
      if (d < 3) return [mul([224, 38, 58], vent), 0.95];
      return [vent > 1 ? [240, 242, 250] : [31, 79, 216], 0.1 * (1 - (d - 3) / 4)];
    },
  },

  /* La braise : du charbon fin où rougeoient des braises ; une chaleur monte du bas de l'image, des escarbilles s'envolent
     le long des côtés. */
  braise: {
    trait: 2,
    reflet: [255, 210, 160],
    bande: 14,
    bord: ({ d, p }, t) => {
      const c = mix([24, 16, 14], [64, 42, 34], h(Math.floor(p) * 7 + d * 3));
      const e = h(Math.floor(p / 3) * 5 + Math.floor(d));
      return e > 0.5 ? mix([150, 26, 6], [255, 196, 70], onde(t, 1.1, e * 40)) : c;
    },
    voile: ({ y, d }, t) => {
      const a = lueur(d, 2, 14, 0.3) * (y / H) ** 2 * (0.8 + 0.2 * Math.sin(y * 0.3 - t * 1.4));
      return a > 0.004 ? [[255, 110, 30], a] : null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < 18; i++) {
        const vie = mod(t * (0.1 + h(i) * 0.08) + h(i + 9), 1);
        const bord = i % 2 ? 3 + h(i + 4) * 10 : W - 4 - h(i + 4) * 10;
        const x = bord + Math.sin(t * 1.2 + i * 1.7) * 2.5 * vie;
        const y = H - 4 - vie * 64;
        pose(x, y, mix([255, 230, 120], [220, 50, 10], vie), Math.sin(vie * Math.PI) * 0.95);
      }
    },
  },

  /* Le givre : une glace à facettes, un scintillement qui la parcourt ; le givre gagne les coins de l'image puis se
     retire, et quelques flocons tombent le long des bords. */
  givre: {
    trait: 2,
    reflet: [240, 252, 255],
    bande: G,
    bord: ({ d, p }, t) => {
      const c = mix([140, 192, 232], [214, 240, 255], h(Math.floor(p / 4) * 3));
      return eclat(d < 1 ? c : mul(c, 0.8), p, t, 14, 18, 0.6);
    },
    voile: ({ x, y }, t) => {
      const droite = x >= W / 2;
      const bas = y >= H / 2;
      const ax = droite ? W - 1 - x : x;
      const ay = bas ? H - 1 - y : y;
      if (ax >= G || ay >= G) return null;
      const v = givre()[ay * G + ax]!;
      const portee = 9 + 13 * onde(t, 0.21, (droite ? 1.7 : 0) + (bas ? 3.9 : 0));
      if (v > portee) return null;
      return [mix([196, 232, 255], BLANC, 1 - (portee - v) / 4), 0.75 * (1 - (v / portee) * 0.55)];
    },
    plus: (pose, t) => {
      for (let i = 0; i < 9; i++) {
        const vie = mod(t * (0.05 + h(i) * 0.03) + h(i + 4), 1);
        const x = i % 2 ? 4 + h(i + 1) * 8 : W - 5 - h(i + 1) * 8;
        etoile(pose, x + Math.sin(t * 0.6 + i) * 1.2, 4 + vie * (H - 8), i % 3 === 0 ? 0.5 : 0.2, [226, 244, 255], Math.sin(vie * Math.PI) * 0.9);
      }
    },
  },

  /* ---------- Épiques : un liseré de trois cases, plusieurs effets ---------- */

  /* L'or liquide : la lumière coule dans l'or ; une chaleur dorée au bord de l'image, des gouttes se forment sous le bord
     du haut et tombent, des paillettes s'allument sur l'or. */
  "or-liquide": {
    trait: 3,
    reflet: [255, 250, 220],
    bord: ({ d, p }, t) => {
      const k = 0.5 + 0.5 * Math.sin(p / 11 - t * 0.9) * Math.sin(p / 29 + t * 0.35);
      const c = mix([168, 108, 12], [255, 212, 86], 0.3 + 0.55 * k);
      return d < 1 ? mix(c, [255, 246, 200], 0.4) : d >= 2 ? mul(c, 0.7) : c;
    },
    voile: ({ d }, t) => [[255, 196, 70], lueur(d, 3, 9, 0.15) * (0.7 + 0.3 * onde(t, 0.6))],
    plus: (pose, t) => {
      for (let i = 0; i < 6; i++) goutte(pose, 13 + i * 14 + h(i) * 3, mod(t / (7 + h(i + 2) * 3) + h(i + 7), 1), [255, 214, 90], [196, 128, 16]);
      for (let i = 0; i < 8; i++) {
        const [x, y] = au((i * P) / 8 + 20, 1);
        etoile(pose, x, y, onde(t, 0.7, i * 2.3) ** 3, [255, 246, 196]);
      }
    },
  },

  /* Les runes : une pierre grise gravée ; des runes taillées au bord de l'image s'allument l'une après l'autre, leur
     lumière bleue glisse sur la pierre. */
  runes: {
    trait: 3,
    reflet: [220, 240, 255],
    bande: 13,
    bord: ({ d, p }, t) => {
      let c = mix([70, 76, 92], [116, 124, 140], h(Math.floor(p / 9) * 5 + Math.floor(d)));
      if (mod(p, 9) < 1 && d >= 1) c = [40, 44, 56];
      const i = Math.floor((p / P) * NOMBRE_DE_RUNES);
      const k = lumiereDeRune(i, t) * Math.max(0, 1 - Math.abs(mod(p, P / NOMBRE_DE_RUNES) - P / NOMBRE_DE_RUNES / 2) / 18);
      c = mix(c, [120, 230, 255], k * 0.7);
      return d < 1 ? mix(c, BLANC, 0.15) : d >= 2 ? mul(c, 0.72) : c;
    },
    voile: ({ x, y }, t) => {
      let a = 0;
      for (let i = 0; i < NOMBRE_DE_RUNES; i++) {
        const g = lumiereDeRune(i, t);
        if (g <= 0) continue;
        const [rx, ry] = placeDeRune(i);
        a = Math.max(a, g * 0.32 * Math.exp(-((x - rx) ** 2 + (y - ry) ** 2) / 14));
      }
      return a > 0.004 ? [[110, 220, 255], a] : null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < NOMBRE_DE_RUNES; i++) {
        const [rx, ry] = placeDeRune(i);
        const g = lumiereDeRune(i, t);
        RUNES[i % RUNES.length]!.forEach((ligne, j) => {
          for (let k = 0; k < 3; k++) {
            if (ligne[k] !== "#") continue;
            pose(rx - 1 + k, ry - 2 + j, [24, 28, 40], 0.5);
            if (g > 0) pose(rx - 1 + k, ry - 2 + j, mix([120, 230, 255], BLANC, g * 0.5), g);
          }
        });
      }
    },
  },

  /* La lave : un basalte fin fendu de lave qui coule ; la chaleur ondule au bord de l'image, plus forte en bas, et des
     étincelles montent. */
  lave: {
    trait: 3,
    reflet: [255, 200, 150],
    bande: 14,
    bord: ({ d, p }, t) => {
      const c = mix([22, 18, 20], [58, 46, 46], h(Math.floor(p / 2) * 3 + Math.floor(d)));
      const fente = h(Math.floor(p / 3) * 7 + Math.floor(d)) > 0.6 || (d >= 1 && d < 2);
      return fente ? mix([170, 30, 8], [255, 190, 60], onde(t, 0.8, p * 0.3) * 0.6 + 0.4 * onde(p / 6 - t * 1.2)) : c;
    },
    voile: ({ y, d }, t) => {
      const a = lueur(d, 3, 14, 0.12 + 0.2 * (y / H) ** 2) * (0.75 + 0.25 * Math.sin(y * 0.45 - t * 1.6));
      return a > 0.004 ? [[255, 96, 28], a] : null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < 16; i++) {
        const vie = mod(t * (0.12 + h(i) * 0.1) + h(i + 3), 1);
        const x = 4 + h(i + 6) * (W - 8) + Math.sin(t * 1.5 + i) * 2 * vie;
        const y = H - 4 - vie * (26 + h(i + 1) * 30);
        pose(x, y, mix([255, 240, 150], [255, 80, 20], vie), (1 - vie) * 0.95);
      }
    },
  },

  /* Le circuit : une carte verte et sa piste de cuivre ; des signaux en font le tour, des pistes entrent dans l'image
     jusqu'à leur plot, qui s'allume doucement quand le signal y arrive. */
  circuit: {
    trait: 3,
    reflet: [220, 255, 230],
    bord: ({ d, p }, t) => {
      let c: Rvb = d >= 1 && d < 2 ? [206, 150, 66] : [16, 70, 44];
      for (let k = 0; k < 3; k++) {
        const e = mod(p - t * 22 - (k * P) / 3, P);
        if (e < 7 && d >= 1 && d < 2) c = mix(c, [150, 255, 240], 1 - e / 7);
      }
      return d < 1 ? mix(c, [40, 110, 70], 0.3) : c;
    },
    plus: (pose, t) => {
      const n = Math.floor(P / 28);
      for (let i = 0; i < n; i++) {
        const [x0, y0, nx, ny] = au(i * 28 + 10, 3);
        const prof = 3 + Math.round(h(i) * 4);
        const s = i % 2 ? 1 : -1;
        const long = 3 + Math.round(h(i + 3) * 3);
        const chemin: [number, number][] = [];
        for (let k = 0; k <= prof; k++) chemin.push([x0 + nx * k, y0 + ny * k]);
        const [xc, yc] = chemin[chemin.length - 1]!;
        for (let k = 1; k <= long; k++) chemin.push([xc - ny * s * k, yc + nx * s * k]);
        for (const [x, y] of chemin) pose(x, y, [196, 140, 60], 0.9);
        const f = mod(t / 4 + h(i + 9), 1);
        const allume = f < 0.5 ? 0 : Math.sin(((f - 0.5) / 0.5) * Math.PI);
        if (f < 0.5) {
          const [x, y] = chemin[Math.min(chemin.length - 1, Math.floor((f / 0.5) * chemin.length))]!;
          pose(x, y, [180, 255, 245]);
        }
        const [xp, yp] = chemin[chemin.length - 1]!;
        for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) pose(xp + ax - 0.5, yp + ay - 0.5, mix([226, 186, 90], [180, 255, 245], allume));
        if (allume > 0.05) halo(pose, Math.round(xp), Math.round(yp), 3, [150, 255, 240], allume * 0.35);
      }
    },
  },

  /* Le rubis : une monture d'or sertie de petits rubis, qui étincellent tour à tour ; leur lumière rouge passe sur le
     bord de l'image. */
  rubis: {
    trait: 3,
    reflet: [255, 240, 220],
    bande: 13,
    bord: ({ d, p }) => {
      const lp = mod(p, 12) - 6;
      if (Math.abs(lp) < 1.3 && d >= 0.4 && d < 2.6) return lp < 0 && d < 1.5 ? [255, 130, 150] : [196, 18, 48];
      if (Math.abs(lp) < 2 && d >= 0.4 && d < 2.6) return [110, 66, 6];
      const c = mix([170, 112, 20], [248, 204, 90], 0.5 + 0.5 * Math.sin(p / 5));
      return d < 1 ? mix(c, [255, 246, 200], 0.35) : d >= 2 ? mul(c, 0.72) : c;
    },
    voile: ({ x, y }, t) => {
      let a = 0;
      for (let i = 0; i < 5; i++) {
        const [sx, sy] = au(t * 4 + (i * P) / 5, 7 + 3 * Math.sin(t * 0.5 + i));
        a += 0.2 * Math.exp(-((x - sx) ** 2 + (y - sy) ** 2) / 10);
      }
      return a > 0.004 ? [[255, 60, 90], Math.min(0.3, a)] : null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < Math.floor(P / 12); i++) {
        const k = onde(t, 0.9, i * 1.7) ** 10;
        if (k < 0.1) continue;
        const [x, y] = au(i * 12 + 6, 1);
        etoile(pose, x, y, k, [255, 200, 210]);
      }
    },
  },

  /* ---------- Mystiques : un liseré de trois cases, l'image qui bouge près du bord ---------- */

  /* L'aurore : un liseré de nuit où passent les couleurs du ciel ; des voiles de lumière pendent du haut de la carte et
     ondulent, une lueur douce suit les bords, des étoiles s'allument et s'éteignent lentement. */
  aurore: {
    trait: 3,
    reflet: [220, 255, 240],
    bande: 48,
    bord: ({ d, p }, t) => {
      const c = tsl(150 + 60 * Math.sin(p / 40 - t * 0.25) + 40 * Math.sin(p / 13 + t * 0.4), 0.75, 0.56);
      return d < 1 ? mix(c, BLANC, 0.25) : d >= 2 ? mix(c, [10, 16, 48], 0.55) : c;
    },
    voile: ({ x, y, d }, t) => {
      let a = 0;
      if (y < 50) {
        const fil = Math.max(0, Math.sin(x * 0.2 + t * 0.45 + Math.sin(x * 0.07 - t * 0.21) * 2.4)) ** 2;
        a = fil * (1 - y / 50) ** 1.6 * 0.5;
      }
      a = Math.max(a, lueur(d, 3, 10, 0.16));
      return a > 0.004 ? [tsl(140 + 70 * Math.sin(x * 0.03 + t * 0.2) + (y / 50) * 50, 0.8, 0.62), a] : null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < 14; i++) {
        const [x, y] = au(h(i + 11) * P, 5 + h(i + 3) * 9);
        etoile(pose, x, y, (0.15 + 0.85 * onde(t, 0.5, i * 2.1) ** 2) * (i % 4 === 0 ? 1 : 0.5), [236, 246, 255], 0.9);
      }
    },
  },

  /* Toxique : une vase verte qui bouillonne ; elle déborde du haut de l'image et goutte, des bulles montent le long des
     côtés et crèvent. */
  toxique: {
    trait: 3,
    reflet: [230, 255, 200],
    bande: 12,
    bord: ({ d, p }, t) => {
      const c = mix([30, 96, 30], [130, 236, 64], 0.5 + 0.5 * Math.sin(p / 5 - t * 0.9) * Math.sin(p / 13 + t * 0.4));
      return d < 1 ? mix(c, [220, 255, 170], 0.3) : d >= 2 ? mul(c, 0.66) : c;
    },
    voile: ({ x, y, d }, t) => {
      const vase = 3 + 2.4 * onde(t, 0.7, x * 0.35) + 1.4 * Math.sin(x * 0.13 + t * 0.3);
      if (y < vase) return [y > vase - 1 ? [170, 255, 110] : [70, 190, 50], 0.9];
      const a = lueur(d, 3, 9, 0.14);
      return a > 0.004 ? [[110, 240, 70], a] : null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < 4; i++) goutte(pose, 18 + i * 20 + h(i + 1) * 4, mod(t / (9 + h(i) * 4) + h(i + 5), 1), [150, 250, 90], [50, 150, 40], 6);
      for (let i = 0; i < 12; i++) {
        const vie = mod(t * (0.07 + h(i) * 0.04) + h(i + 12), 1);
        const x = i % 2 ? 5 + h(i + 2) * 9 : W - 6 - h(i + 2) * 9;
        const y = H - 6 - vie * 80;
        if (vie > 0.9) {
          for (const [ax, ay] of DIAGONALES) pose(x + ax * 2, y + ay * 2, [190, 255, 140], (1 - vie) * 8);
          continue;
        }
        for (const [ax, ay] of CROIX) pose(x + ax, y + ay, [170, 255, 120], 0.75);
        pose(x, y, [170, 255, 120], 0.15);
      }
    },
  },

  /* Le néon : deux tubes, rose et bleu, dont la couleur tourne lentement et où une lumière court ; leur lueur se pose
     sur l'image, et une rangée d'ampoules s'allume en vague. */
  neon: {
    trait: 3,
    reflet: [255, 240, 255],
    bande: 10,
    bord: ({ d, p }, t) => {
      if (d >= 1 && d < 2) return [14, 8, 30];
      const dehors = d < 1;
      const c = tsl(dehors ? 320 + 30 * Math.sin(t * 0.15) : 190 + 30 * Math.sin(t * 0.15 + 2), 1, 0.62);
      return eclat(c, dehors ? p : -p, t, 26, 14, 0.7);
    },
    voile: ({ d }, t) => [tsl(190 + 30 * Math.sin(t * 0.15 + 2), 1, 0.6), 0.3 * Math.max(0, 1 - (d - 3) / 7) ** 2],
    plus: (pose, t) => {
      const n = Math.floor(P / 9);
      for (let i = 0; i < n; i++) {
        const [x, y] = au(i * 9, 6);
        const k = 0.2 + 0.8 * onde(t * 2.4 - i * 0.9) ** 3;
        const c = tsl(i % 2 ? 320 + 30 * Math.sin(t * 0.15) : 190 + 30 * Math.sin(t * 0.15 + 2), 1, 0.7);
        pose(x, y, mix(c, BLANC, k * 0.5), k);
        if (k > 0.7) for (const [ax, ay] of CROIX) pose(x + ax, y + ay, c, (k - 0.7) * 1.2);
      }
    },
  },

  /* La galaxie : un liseré de nuit violette semé d'étoiles ; une nébuleuse dérive au bord de l'image, une comète en fait
     le tour, des étoiles s'allument. */
  galaxie: {
    trait: 3,
    reflet: [240, 230, 255],
    bande: 14,
    bord: ({ d, p }, t) => {
      let c = mix([24, 12, 60], [86, 36, 140], 0.5 + 0.5 * Math.sin(p / 17 - t * 0.3));
      const s = h(Math.floor(p) * 3 + Math.floor(d) * 17);
      if (s > 0.9) c = mix(c, BLANC, 0.4 + 0.5 * onde(t, 1.1, s * 90));
      return d >= 2 ? mul(c, 0.75) : c;
    },
    voile: ({ x, y, d }, t) => {
      const n = (0.5 + 0.5 * Math.sin(x * 0.17 + t * 0.12 + Math.sin(y * 0.09 - t * 0.1) * 2)) * (0.5 + 0.5 * Math.sin(y * 0.13 - t * 0.08));
      const a = n * lueur(d, 3, 14, 0.36);
      return a > 0.004 ? [mix([230, 90, 200], [80, 120, 255], 0.5 + 0.5 * Math.sin(y * 0.05 + x * 0.04 + t * 0.1)), a] : null;
    },
    plus: (pose, t) => {
      const tete = t * 14;
      for (let k = 12; k >= 0; k--) {
        const [x, y] = au(tete - k * 1.2, 6);
        pose(x, y, mix(BLANC, [140, 160, 255], k / 12), (1 - k / 13) * 0.9);
      }
      const [cx, cy] = au(tete, 6);
      halo(pose, Math.round(cx), Math.round(cy), 2, [220, 230, 255], 0.6);
      for (let i = 0; i < 16; i++) {
        const [x, y] = au(h(i + 31) * P, 5 + h(i + 13) * 9);
        etoile(pose, x, y, onde(t, 0.6, i * 2.7) ** 3 * (i % 5 === 0 ? 1 : 0.4), [240, 236, 255], 0.9);
      }
    },
  },

  /* ---------- Légendaires : le liseré, plusieurs couches d'effets sur l'image ---------- */

  /* La foudre : un liseré d'orage où l'électricité court ; des nuages roulent en haut de l'image, et de temps en temps un
     éclair part du bord, monte et s'éteint en douceur. */
  foudre: {
    trait: 3,
    reflet: [220, 235, 255],
    bande: 28,
    bord: ({ d, p }, t) => {
      let c = mix([30, 36, 64], [64, 74, 116], h(Math.floor(p / 4) * 3 + Math.floor(d)));
      for (const [v, ph] of [[34, 0], [-27, P / 2]] as const) {
        const e = mod(p - t * v - ph, P);
        if (e < 10) c = mix(c, [200, 225, 255], (1 - e / 10) * (0.7 + 0.3 * Math.sin(p * 2.3)));
      }
      return d < 1 ? mix(c, BLANC, 0.12) : c;
    },
    voile: ({ x, y, d }, t) => {
      let force = 0;
      for (let k = 0; k < ECLAIRS; k++) force = Math.max(force, eclair(k, t)[0]);
      let a = 0;
      let c: Rvb = [44, 54, 92];
      if (y < 28) {
        const n = 0.5 + 0.5 * Math.sin(x * 0.21 + t * 0.18 + Math.sin(y * 0.3 + x * 0.05) * 1.5);
        a = n * (1 - y / 28) * 0.45;
        c = mix(c, [150, 170, 230], force * 0.6);
      }
      const bord = lueur(d, 3, 9, 0.12 + 0.1 * force);
      if (bord > a) return [[120, 160, 255], bord];
      return a > 0.004 ? [c, a] : null;
    },
    plus: (pose, t) => {
      for (let k = 0; k < ECLAIRS; k++) {
        const [force, tour] = eclair(k, t);
        if (force <= 0) continue;
        const graine = tour * 13 + k * 5;
        const [x0, y0, nx, ny] = au(h(graine) * P, 3);
        let x = x0;
        let y = y0;
        const long = 10 + Math.round(h(graine + 1) * 7);
        for (let s = 0; s < long; s++) {
          const ecart = (h(graine + s * 3) - 0.5) * 2.4;
          x += nx * 1 - ny * ecart * 0.6;
          y += ny * 1 + nx * ecart * 0.6;
          pose(x, y, [236, 244, 255], force);
          pose(x + 1, y, [120, 160, 255], force * 0.35);
          pose(x - 1, y, [120, 160, 255], force * 0.35);
          if (s === Math.floor(long / 2)) {
            let fx = x;
            let fy = y;
            for (let r = 0; r < 5; r++) {
              fx += nx * 0.8 + ny * 0.9;
              fy += ny * 0.8 - nx * 0.9;
              pose(fx, fy, [200, 220, 255], force * 0.8);
            }
          }
        }
      }
    },
  },

  /* L'arc-en-ciel : toutes les couleurs ondulent sur le liseré et changent quand la carte penche, comme une carte
     holographique ; un reflet en prisme suit le bord de l'image, des paillettes de couleur s'allument. */
  "arc-en-ciel": {
    trait: 3,
    reflet: [255, 255, 255],
    bande: 12,
    bord: ({ d, p }, t) => {
      const c = tsl(p * 1.3 - t * 20 + MX * 90 + MY * 40, 0.85, 0.6);
      return d < 1 ? mix(c, BLANC, 0.3) : d >= 2 ? mul(c, 0.8) : c;
    },
    voile: ({ d, p }, t) => {
      const a = lueur(d, 3, 12, 0.24) * (0.45 + 0.55 * onde(p / 8 - t * 0.8 + d * 0.5));
      return a > 0.004 ? [tsl(p * 1.3 - t * 20 + d * 14 + MX * 90 + MY * 40, 0.9, 0.7), a] : null;
    },
    plus: (pose, t) => {
      for (let i = 0; i < 14; i++) {
        const [x, y] = au(h(i + 41) * P, 4 + h(i + 2) * 9);
        etoile(pose, x, y, onde(t, 0.7, i * 2.2) ** 3 * 0.8, tsl(i * 51 + t * 10, 0.9, 0.72), 0.9);
      }
    },
  },

  /* Le glitch : un liseré qui se décale en rouge et en cyan, par à-coups ; des barres d'image sautent au bord, sur un
     voile de lignes, trois fois par seconde au plus. */
  glitch: {
    trait: 3,
    reflet: [240, 250, 255],
    bande: 16,
    bord: ({ d, p }, t) => {
      const pas = Math.floor(t * PAS_DU_GLITCH);
      const morceau = Math.floor(p / 8);
      const saut = h(morceau * 3 + pas * 7) > 0.8 ? 1 : 0;
      const rang = Math.floor(d) - saut;
      if (h(morceau * 5 + pas * 11) > 0.95) return [8, 8, 12];
      return rang <= -1 ? [40, 240, 255] : rang === 0 ? [255, 40, 110] : rang === 1 ? [226, 232, 244] : [40, 240, 255];
    },
    voile: ({ x, y, d }, t) => {
      const pas = Math.floor(t * PAS_DU_GLITCH);
      for (let i = 0; i < 3; i++) {
        const by = Math.floor(h(pas * 5 + i) * H);
        if (y !== by && y !== by + (i === 0 ? 1 : 0)) continue;
        const long = 4 + h(pas * 3 + i * 7) * 12;
        if ((i % 2 ? W - 1 - x : x) < long) return [i % 2 ? [40, 240, 255] : [255, 40, 110], 0.5];
      }
      return y % 3 === 0 && d < 12 ? [[220, 230, 255], 0.06] : null;
    },
  },

  /* Le plasma : une énergie rose et bleue qui coule sur le liseré et change avec l'inclinaison ; des arcs jaillissent
     entre deux points du bord, des orbes font le tour. */
  plasma: {
    trait: 3,
    reflet: [255, 230, 255],
    bande: 10,
    bord: ({ d, p }, t) => {
      const c = mix([255, 70, 190], [70, 150, 255], 0.5 + 0.5 * Math.sin(p / 9 - t * 1.4 + MX * 2));
      return d >= 1 && d < 2 ? mix(c, BLANC, 0.45) : d >= 2 ? mul(c, 0.75) : c;
    },
    voile: ({ d, p }, t) => [mix([255, 70, 190], [70, 150, 255], 0.5 + 0.5 * Math.sin(p / 9 - t * 1.4 + MX * 2)), lueur(d, 3, 10, 0.22)],
    plus: (pose, t) => {
      for (let j = 0; j < 3; j++) {
        const u = t / 3.5 + j / 3;
        const tour = Math.floor(u);
        const force = Math.sin(mod(u, 1) * Math.PI);
        const p0 = h(tour * 11 + j) * P;
        const [ax, ay, nx, ny] = au(p0, 2);
        const [bx, by, mx, my] = au(p0 + 18 + h(tour * 3 + j) * 20, 2);
        const arc = 6 + 3 * Math.sin(t * 2 + j);
        const cx = (ax + bx) / 2 + ((nx + mx) / 2) * arc * 2;
        const cy = (ay + by) / 2 + ((ny + my) / 2) * arc * 2;
        for (let s = 0; s <= 1; s += 0.025) {
          const x = (1 - s) ** 2 * ax + 2 * (1 - s) * s * cx + s * s * bx;
          const y = (1 - s) ** 2 * ay + 2 * (1 - s) * s * cy + s * s * by;
          const v = Math.sin(s * 22 + t * 9 + j) * 0.8;
          pose(x + v * 0.5, y + v * 0.5, [255, 236, 255], force * 0.95);
          pose(x + v * 0.5 + 1, y + v * 0.5, [255, 110, 210], force * 0.3);
        }
      }
      for (let i = 0; i < 4; i++) {
        const [x, y] = au(t * 10 + (i * P) / 4, 6);
        halo(pose, Math.round(x), Math.round(y), 2, i % 2 ? [255, 140, 220] : [140, 190, 255], 0.8);
      }
    },
  },

  /* Le soleil : un or ciselé où deux lumières font le tour ; un astre brille au bord du haut, ses rayons tournent très
     lentement sur l'image, une chaleur dorée suit les bords et des éclats s'ouvrent aux quatre coins. */
  soleil: {
    trait: 3,
    reflet: [255, 252, 230],
    bande: 48,
    bord: ({ d, p }, t) => {
      let c = mix([196, 138, 20], [255, 208, 80], 0.5 + 0.5 * Math.sin(p / 6));
      if (mod(p, 6) < 1 && d >= 1) c = [140, 90, 10];
      if (d < 1) c = mix(c, [255, 244, 190], 0.5);
      else if (d >= 2) c = mul(c, 0.74);
      return eclat(eclat(c, p, t, 12, 28, 0.6), p + P / 2, t, 12, 28, 0.6);
    },
    voile: ({ x, y, d }, t) => {
      const dx = x + 0.5 - W / 2;
      const dy = y + 0.5 + 4;
      const e = Math.hypot(dx, dy);
      const rayon = Math.max(0, Math.sin(Math.atan2(dx, dy) * 16 + t * 0.16)) ** 4;
      const a = Math.max(rayon * Math.max(0, 1 - (e - 10) / 80) * 0.26, lueur(d, 3, 9, 0.17));
      return a > 0.004 ? [[255, 222, 124], a] : null;
    },
    plus: (pose, t) => {
      const r = 6 + onde(t, 0.5);
      for (let y = 3; y <= 3 + r; y++) {
        for (let x = -r; x <= r; x++) {
          const e = Math.hypot(x, y - 2);
          if (e <= r) pose(W / 2 + x - 0.5, y, mix([255, 252, 228], [255, 190, 50], e / r), 0.95);
        }
      }
      for (const [i, [x, y]] of ([[8, 9], [W - 9, 9], [8, H - 10], [W - 9, H - 10]] as const).entries()) {
        etoile(pose, x, y, onde(t, 0.55, i * 1.6) ** 2, [255, 236, 150]);
      }
      for (let i = 0; i < 10; i++) {
        const [x, y] = au(h(i + 21) * P, 4 + h(i + 5) * 10);
        etoile(pose, x, y, onde(t, 0.8, i * 2.9) ** 4 * 0.6, [255, 240, 170], 0.85);
      }
    },
  },
};

/** L'instant du cadre figé (en pause, au repos, sur une image fixe) : gouttes, fleurs et givre y sont en place. */
export const INSTANT_DU_CADRE_FIGE = 2.4;

const CONNUS: ReadonlySet<string> = new Set(CADRES_ANIMES);

/** Le cadre de ce nom, ou `null` : un nom inconnu est ignoré. */
export const cadreAnime = (id: string | null | undefined): CadreDeCarte | null => (id && CONNUS.has(id) ? (id as CadreDeCarte) : null);

/** L'épaisseur du liseré, en cases : 2 pour les communs et peu communs, 3 au-delà. */
export const epaisseurDuCadre = (id: CadreDeCarte): 2 | 3 => DESSINS[id].trait;

/**
 * Peint le cadre à l'instant `t` (en secondes) dans `tampon`, une image de la taille de `carte` (celle d'un membre,
 * `LARGEUR_DU_CADRE` × `HAUTEUR_DU_CADRE`, par défaut) en rouge, vert, bleu, opacité. `mx` et `my` : l'inclinaison de la
 * carte, de -1 à 1, qui déplace le reflet du liseré. Le tampon est vidé d'abord : le milieu de la carte reste
 * transparent, et rien n'est peint hors de ses coins arrondis.
 */
export function peindreLeCadre(id: CadreDeCarte, t: number, tampon: Uint8ClampedArray, mx = 0, my = 0, carte: FormeDuCadre = CARTE_DU_MEMBRE): void {
  const { trait, bord, reflet = BLANC, bande: n = 16, voile, plus } = DESSINS[id];
  regler(carte);
  const f = forme();
  MX = mx;
  MY = my;
  tampon.fill(0);
  const poser = (i: number, c: Rvb, a: number): void => {
    const k = Math.min(1, a);
    const j = i * 4;
    const b = tampon[j + 3]! / 255;
    if (!b) {
      tampon[j] = c[0];
      tampon[j + 1] = c[1];
      tampon[j + 2] = c[2];
      tampon[j + 3] = 255 * k;
      return;
    }
    const s = k + b * (1 - k);
    tampon[j] = (c[0] * k + tampon[j]! * b * (1 - k)) / s;
    tampon[j + 1] = (c[1] * k + tampon[j + 1]! * b * (1 - k)) / s;
    tampon[j + 2] = (c[2] * k + tampon[j + 2]! * b * (1 - k)) / s;
    tampon[j + 3] = 255 * s;
  };
  const pose: Pose = (fx, fy, c, a = 1) => {
    const x = Math.round(fx);
    const y = Math.round(fy);
    if (x < 0 || y < 0 || x >= W || y >= H || !(a > 0)) return;
    const i = y * W + x;
    if (f.d[i]! < 0) return;
    poser(i, c, a);
  };
  // La lumière de la face (04-poste.css) : à l'opposé du curseur ; le liseré brille là où il passe près d'elle.
  const lx = W * (0.5 - mx * 0.55);
  const ly = H * (0.45 - my * 0.55);
  const lieu: Lieu = { x: 0, y: 0, d: 0, p: 0 };
  for (const i of bande(Math.max(n, trait + 2))) {
    lieu.x = i % W;
    lieu.y = (i - lieu.x) / W;
    lieu.d = f.d[i]!;
    lieu.p = f.p[i]!;
    if (lieu.d < trait) {
      const k = 0.55 * Math.exp(-((lieu.x - lx) ** 2 + (lieu.y - ly) ** 2) / 1350);
      poser(i, mix(bord(lieu, t), reflet, k), 1);
      continue;
    }
    // Le relief d'une carte imprimée : une ombre fine au bord de l'image.
    const o = lieu.d < trait + 1 ? 0.34 : lieu.d < trait + 2 ? 0.13 : 0;
    if (o) poser(i, OMBRE, o);
    const v = voile?.(lieu, t);
    if (v && v[1] > 0.004) poser(i, v[0], v[1]);
  }
  plus?.(pose, t);
}
