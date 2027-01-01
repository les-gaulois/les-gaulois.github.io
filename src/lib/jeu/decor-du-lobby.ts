/**
 * Le décor de l'accueil de « Mon Gaulois » (1er janvier 2027) : la clairière où se dresse l'estrade, devant le
 * paysage du jeu. Tout est en cases. `fond` est peint une fois par taille et par thème ; `vivant` ne peint que ce qui bouge.
 */
export type PinceauDuDecor = CanvasRenderingContext2D;

/** Les mesures, en cases de la toile. */
export interface PlanDuDecor {
  W: number;
  H: number;
  /** Le milieu de l'estrade, sa demi-largeur, et la ligne où ses pierres touchent l'herbe. */
  cx: number;
  demi: number;
  sol: number;
  /** Où commence la place libre à gauche, sous les quêtes. */
  libre: number;
  /** Le bord droit de la colonne de gauche, et le bord gauche des rubans. */
  gauche: number;
  droite: number;
  nuit: boolean;
}

const rn = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

interface Teintes {
  herbe: readonly [string, string, string, string];
  terre: readonly [string, string, string];
  feuille: readonly [string, string, string, string];
  tronc: readonly [string, string, string];
  pierre: readonly [string, string, string, string];
  dalle: readonly [string, string, string];
  fleurs: readonly string[];
}
const JOUR: Teintes = {
  herbe: ["#a5cf52", "#7db23f", "#578f34", "#3b6d2c"],
  terre: ["#7a5230", "#5f3d23", "#472c1a"],
  feuille: ["#8fc447", "#5f9c38", "#3d7430", "#264f27"],
  tronc: ["#9a6a3c", "#6f4726", "#472b18"],
  pierre: ["#dfe5ee", "#b3bdcf", "#808ca6", "#525d78"],
  dalle: ["#d9cfae", "#b9ab84", "#877a5a"],
  fleurs: ["#fff3c4", "#ff8f9f", "#ffd23f", "#c9a2ff"],
};
const NUIT: Teintes = {
  herbe: ["#3f7a57", "#285a47", "#1a4038", "#112c2c"],
  terre: ["#33263a", "#261c30", "#1a1326"],
  feuille: ["#34695a", "#224b48", "#163437", "#0e2229"],
  tronc: ["#5a4250", "#3d2c40", "#251b30"],
  pierre: ["#a9b6d6", "#7a87ad", "#525e86", "#343d61"],
  dalle: ["#8a8fae", "#676d90", "#454a6c"],
  fleurs: ["#d8e2ff", "#d98aa8", "#e8c968", "#a68fe0"],
};
const OR = "#ffd23f";
const ENCRE = "#0a1230";

const rect = (x: PinceauDuDecor, c: string, i: number, j: number, l: number, h: number): void => {
  x.fillStyle = c;
  x.fillRect(Math.round(i), Math.round(j), Math.round(l), Math.round(h));
};

/** La ligne de l'herbe : un tertre sous l'estrade, qui descend, puis remonte vers les bords. */
export function ligneDuSol(p: PlanDuDecor, i: number): number {
  const d = Math.abs(i - p.cx) / Math.max(1, p.demi);
  const tertre = p.sol - 24;
  const creux = Math.min(13, Math.max(0, d - 0.9) * 15);
  const bord = Math.max(0, d - 1.9) * 7;
  return Math.round(tertre + creux - Math.min(12, bord) + Math.sin(i * 0.09) * 1.6 + Math.sin(i * 0.031 + 2) * 2);
}

function herbe(x: PinceauDuDecor, p: PlanDuDecor, c: Teintes): void {
  const fin = p.sol + 90;
  for (let i = 0; i < p.W; i++) {
    const h = ligneDuSol(p, i);
    for (let j = h; j < p.H; j++) {
      const q = j - h;
      let k: string;
      if (j > fin + Math.round(Math.sin(i * 0.2) * 2)) k = (i * 7 + j * 13) % 41 === 0 ? c.terre[0] : j > fin + 60 ? c.terre[2] : c.terre[1];
      else {
        // Quatre bandes, tramées une case sur deux à leur rencontre.
        const u = q / 20 + ((i + j) % 2) * 0.28 + Math.sin(i * 0.05 + j * 0.12) * 0.22;
        k = q < 2 ? c.herbe[0] : u < 0.9 ? c.herbe[1] : u < 2.3 ? c.herbe[2] : c.herbe[3];
      }
      x.fillStyle = k;
      x.fillRect(i, j, 1, 1);
    }
    // Les brins de la crête.
    if (rn(i) > 0.55) rect(x, c.herbe[rn(i + 3) > 0.5 ? 0 : 1], i, h - 1 - Math.floor(rn(i + 9) * 3), 1, 3);
  }
  // Les touffes et les fleurs.
  for (let n = 0; n < p.W * 0.5; n++) {
    const i = Math.floor(rn(n * 3.1) * p.W);
    const h = ligneDuSol(p, i);
    const j = h + 4 + Math.floor(rn(n * 5.7) * 76);
    if (j > p.H - 2) continue;
    const t = c.herbe[j - h < 26 ? 0 : 1];
    rect(x, t, i, j - 2, 1, 3);
    rect(x, t, i + 2, j - 3, 1, 4);
    rect(x, t, i + 4, j - 1, 1, 2);
    if (n % 6 === 0) {
      const f = c.fleurs[n % c.fleurs.length]!;
      rect(x, f, i + 1, j - 5, 3, 1);
      rect(x, f, i + 2, j - 6, 1, 3);
      rect(x, OR, i + 2, j - 5, 1, 1);
    }
  }
}

/** Le chemin de dalles, de l'estrade vers nous. */
function chemin(x: PinceauDuDecor, p: PlanDuDecor, c: Teintes): void {
  const haut = p.sol - 6;
  const bas = Math.min(p.H, p.sol + 74);
  for (let r = 0, j = haut; j < bas; r++) {
    const u = (j - haut) / 80;
    const ep = 5 + Math.round(u * 6);
    const large = p.demi * (0.34 + u * 0.55);
    const n = 4 + (r % 2);
    for (let k = 0; k < n; k++) {
      const a = p.cx - large + ((2 * large) / n) * k + (rn(r * 9 + k) - 0.5) * 3;
      const l = (2 * large) / n - 2;
      rect(x, c.dalle[2], a, j + 1, l, ep - 1);
      rect(x, c.dalle[rn(r * 5 + k * 3) > 0.45 ? 0 : 1], a + 1, j, l - 2, ep - 2);
      if (rn(r + k * 7) > 0.6) rect(x, c.dalle[2], a + l * 0.4, j + 1, 3, 1);
    }
    j += ep;
  }
}

/** Un grand chêne au bord : son tronc, puis ses feuilles en boules de quatre tons, la lumière d'en haut. */
function chene(x: PinceauDuDecor, p: PlanDuDecor, c: Teintes, cote: 1 | -1, ampleur: number): void {
  const pied = cote < 0 ? 5 : p.W - 6;
  const bas = ligneDuSol(p, Math.max(0, Math.min(p.W - 1, pied))) + 7;
  for (let j = 0; j < bas; j++) {
    const u = j / bas;
    const l = 7 + Math.round(u * u * 7);
    const a = pied - l / 2 - cote * Math.round(Math.sin(u * 3) * 3);
    rect(x, ENCRE, a - 1, j, l + 2, 1);
    rect(x, c.tronc[1], a, j, l, 1);
    rect(x, c.tronc[0], a + 1, j, 2, 1);
    rect(x, c.tronc[2], a + l - 3, j, 3, 1);
    if (j % 7 < 2) rect(x, c.tronc[2], a + 3 + ((j * 3) % Math.max(1, l - 5)), j, 2, 1);
  }
  const boules: { a: number; b: number; r: number }[] = [];
  const n = 26;
  for (let k = 0; k < n; k++) {
    const u = k / n;
    boules.push({ a: pied - cote * (u * ampleur + rn(k + 40 * cote) * 7), b: 4 + rn(k * 2.3) * (26 * (1 - u) + 7), r: 7 + rn(k * 4.1) * 6 * (1 - u * 0.5) });
  }
  const dans = (i: number, j: number, m: number): boolean => boules.some((o) => (i - o.a) ** 2 + ((j - o.b) * 1.25) ** 2 < (o.r + m + (rn(Math.floor(i / 2) + Math.floor(j / 2) * 57) - 0.5) * 2.4) ** 2);
  const i0 = Math.max(0, Math.floor(Math.min(...boules.map((o) => o.a)) - 16));
  const i1 = Math.min(p.W, Math.ceil(Math.max(...boules.map((o) => o.a)) + 16));
  for (let j = 0; j < 56; j++)
    for (let i = i0; i < i1; i++) {
      if (!dans(i, j, 0)) continue;
      const bord = !dans(i, j + 2, 0);
      const ton = bord ? 3 : !dans(i, j + 7, 0) ? 2 : (Math.floor(i / 3) * 5 + Math.floor(j / 2) * 3) % 9 < 2 ? 0 : (i + j * 2) % 13 < 3 ? 2 : 1;
      x.fillStyle = c.feuille[ton]!;
      x.fillRect(i, j, 1, 1);
    }
}

/** Une pierre levée, avec sa mousse et une spirale gravée. */
function menhir(x: PinceauDuDecor, p: PlanDuDecor, c: Teintes, i: number, h: number, l: number): void {
  const bas = ligneDuSol(p, i) + 9;
  rect(x, c.herbe[3], i - l / 2 - 3, bas - 1, l + 7, 3);
  for (let j = 0; j < h; j++) {
    const u = j / h;
    const w = Math.round(l * Math.min(1, 0.45 + Math.sqrt(u) * 0.62) + Math.sin(j * 0.5) * 0.7);
    const a = Math.round(i - w / 2 + (1 - u) * 1.5);
    rect(x, ENCRE, a - 1, bas - h + j, w + 2, 1);
    rect(x, c.pierre[1], a, bas - h + j, w, 1);
    rect(x, c.pierre[0], a, bas - h + j, Math.max(1, w * 0.22), 1);
    rect(x, c.pierre[2], a + w * 0.68, bas - h + j, w - Math.round(w * 0.68), 1);
    if (j > h - 5) rect(x, c.herbe[j % 2 ? 1 : 2], a + ((j * 3) % 4), bas - h + j, w * 0.4, 1);
  }
  rect(x, ENCRE, i - l * 0.18, bas - h - 1, l * 0.5, 1);
  const s: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [1, 1], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-2, -1], [-1, -2], [0, -2], [1, -2], [2, -2], [3, -1], [3, 0], [3, 1]];
  for (const [a, b] of s) rect(x, c.pierre[3], i + a, bas - h * 0.58 + b, 1, 1);
}

/** Un faisceau de lances et un bouclier rond, plantés dans l'herbe. */
function armes(x: PinceauDuDecor, p: PlanDuDecor, c: Teintes, i: number): void {
  const bas = ligneDuSol(p, i) + 12;
  for (const k of [-1, 0, 1]) {
    for (let j = 0; j < 40; j++) rect(x, j % 9 === 0 ? c.tronc[2] : c.tronc[0], i + k * (4 + j * 0.14) * 1.1, bas - j, 2, 1);
    const t = i + k * (4 + 40 * 0.14) * 1.1;
    for (let j = 0; j < 8; j++) {
      const w = j < 5 ? 1 + j : 9 - j;
      rect(x, c.pierre[j < 4 ? 0 : 1], t + 1 - w / 2, bas - 48 + j, w, 1);
    }
  }
  const [a, b, r] = [i + 1, bas - 9, 11];
  for (let v = -r; v <= r; v++)
    for (let u = -r; u <= r; u++) {
      const d = Math.hypot(u, v);
      if (d > r) continue;
      const quart = u * v > 0;
      rect(x, d > r - 1 ? ENCRE : d > r - 2.6 ? "#c98f12" : d < 2.6 ? OR : quart ? "#b4243a" : "#26369a", a + u, b + v, 1, 1);
    }
}

/** Le pied d'une torche ; la flamme est peinte par `vivant`. */
function torche(x: PinceauDuDecor, p: PlanDuDecor, c: Teintes, i: number, bas: number): void {
  rect(x, c.herbe[3], i - 5, bas - 1, 11, 3);
  rect(x, ENCRE, i - 2, bas - 46, 5, 46);
  rect(x, c.tronc[1], i - 1, bas - 46, 3, 46);
  rect(x, c.tronc[0], i - 1, bas - 46, 1, 46);
  for (const j of [12, 30]) rect(x, "#c98f12", i - 2, bas - j, 5, 2);
  for (let j = 0; j < 6; j++) {
    rect(x, ENCRE, i - 6 + j / 2, bas - 52 + j, 13 - j, 1);
    rect(x, j === 0 ? OR : "#8a5a1c", i - 5 + j / 2, bas - 52 + j, 11 - j, 1);
  }
}

/** Les torches : de chaque côté de l'estrade quand la place y est. */
export function torches(p: PlanDuDecor): { i: number; bas: number }[] {
  const s: { i: number; bas: number }[] = [];
  const g = p.cx - p.demi - 9;
  const d = p.cx + p.demi + 9;
  // Sa flamme brûle sous la pointe des quêtes : elle peut passer un peu sous leur colonne.
  if (g > p.gauche) s.push({ i: g, bas: p.sol + 2 });
  if (d + 7 < p.droite) s.push({ i: d, bas: p.sol + 2 });
  return s;
}

/** Ce qui ne bouge pas. */
export function peindreLeFond(x: PinceauDuDecor, p: PlanDuDecor): void {
  const c = p.nuit ? NUIT : JOUR;
  x.clearRect(0, 0, p.W, p.H);
  const ampleur = Math.min(p.W * 0.2, 92);
  chene(x, p, c, -1, ampleur);
  chene(x, p, c, 1, ampleur * 0.85);
  herbe(x, p, c);
  chemin(x, p, c);
  // L'ombre de l'estrade sur l'herbe.
  x.fillStyle = "#0a123073";
  for (let j = -7; j <= 7; j++) {
    const l = (p.demi + 5) * Math.sqrt(1 - (j / 8) ** 2);
    x.fillRect(Math.round(p.cx - l), p.sol - 3 + j, Math.round(l * 2), 1);
  }
  if (p.W > 300) {
    menhir(x, p, c, p.gauche * 0.14 + 8, 46, 20);
    menhir(x, p, c, p.W - 20, 40, 18);
    armes(x, p, c, p.gauche * 0.93);
  }
  for (const t of torches(p)) torche(x, p, c, t.i, t.bas);
}

/** Où se tiennent les Gaulois du clan : sous les quêtes, si leur tête n'y touche pas. */
export function placesDuClan(p: PlanDuDecor): { i: number; bas: number }[] {
  if (p.W < 300) return [];
  const places = [0.36, 0.66].map((u) => p.gauche * u + 4).map((i) => ({ i, bas: ligneDuSol(p, Math.round(i)) + 22 }));
  return places.filter((q) => q.bas - 62 > p.libre);
}

/** Ce qui bouge, à `t` secondes : les flammes, les feuilles qui tombent (le jour), les lucioles (la nuit), le clan. */
export function peindreLeVivant(x: PinceauDuDecor, p: PlanDuDecor, t: number, clan: readonly HTMLCanvasElement[]): void {
  x.clearRect(0, 0, p.W, x.canvas.height);
  placesDuClan(p).forEach((q, k) => {
    const g = clan[k];
    if (!g) return;
    // Un petit saut de joie de temps en temps, chacun son tour.
    const s = (t + k * 3.1) % 6.2;
    const saut = s < 0.45 ? Math.round(Math.sin((s / 0.45) * Math.PI) * 6) : 0;
    x.fillStyle = "#0a123066";
    x.fillRect(Math.round(q.i - 13), q.bas - 2, 27, 3);
    x.fillRect(Math.round(q.i - 10), q.bas - 3, 21, 5);
    x.drawImage(g, Math.round(q.i - 24), q.bas - 63 - saut);
  });
  torches(p).forEach((q, k) => {
    const y = q.bas - 52;
    for (let j = 0; j < 17; j++) {
      const u = j / 17;
      const l = (1 - u) * 5.2 * (0.82 + 0.18 * Math.sin(t * 6 + j + k * 2));
      const a = q.i + Math.sin(t * 4.4 + j * 0.42 + k) * u * 3;
      rect(x, "#d8432b", a - l, y - j, l * 2 + 1, 1);
      if (u < 0.72) rect(x, "#ff9a3c", a - l * 0.66, y - j, l * 1.32 + 1, 1);
      if (u < 0.44) rect(x, "#ffe9a8", a - l * 0.32, y - j, l * 0.64 + 1, 1);
    }
    for (let n = 0; n < 3; n++) {
      const u = (t * 0.45 + n / 3 + k * 0.17) % 1;
      rect(x, u < 0.5 ? OR : "#d8432b", q.i + Math.sin(u * 7 + n * 2) * 5, y - 15 - u * 26, 1, 1);
    }
  });
  const c = p.nuit ? NUIT : JOUR;
  const n = Math.min(14, Math.round(p.W / 30));
  for (let k = 0; k < n; k++) {
    if (p.nuit) {
      const i = rn(k * 3.3) * p.W + Math.sin(t * 0.5 + k * 2) * 9;
      const j = p.sol - 30 + rn(k * 7.7) * 52 + Math.sin(t * 0.8 + k) * 5;
      if (Math.sin(t * 1.1 + k * 1.9) > -0.25) rect(x, k % 3 ? "#e9f59a" : "#ffe9a8", i, j, k % 4 ? 1 : 2, k % 4 ? 1 : 2);
    } else {
      const u = (t * 0.045 + rn(k * 5.1)) % 1;
      const i = (k % 2 ? p.W - rn(k) * p.W * 0.26 : rn(k) * p.W * 0.26) + Math.sin(u * 16 + k) * 8;
      const j = 30 + u * (p.sol - 24);
      rect(x, c.feuille[k % 3]!, i, j, 3, 1);
      rect(x, c.feuille[(k + 1) % 3]!, i + 1, j + (Math.sin(u * 30) > 0 ? 1 : -1), 2, 1);
    }
  }
}

/** La toile de l'estrade, en demi-cases du Gaulois : deux fois plus fine que lui, comme la clairière. */
export const ESTRADE = { L: 144, H: 60 } as const;
const PIERRE = ["#39435f", "#4d5876", "#66728f", "#8490ab", "#a5b0c6", "#c6cfdf"] as const;
const LISERE = ["#7a4e0c", "#c98f12", "#ffd23f", "#fff0b0"] as const;

/** L'estrade : deux marches rondes en pierre taillée, un dessus marine cerclé d'or, des boucliers tout autour, la mousse au pied. */
export function peindreLEstrade(x: PinceauDuDecor): void {
  const { L, H } = ESTRADE;
  const mx = L / 2;
  const p = (c: string, i: number, j: number): void => {
    x.fillStyle = c;
    x.fillRect(i, j, 1, 1);
  };
  const dans = (i: number, j: number, cy: number, rx: number, ry: number): boolean => ((i + 0.5 - mx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2 <= 1;
  /** La pierre d'un cylindre : claire à gauche, sombre à droite, tramée entre deux tons. */
  const pierre = (i: number, j: number, rx: number, plus: number): string => {
    const u = (i + 0.5 - mx) / rx;
    const lum = 3.5 - 2.4 * Math.abs(u + 0.38) ** 1.3 + plus + ((i + j) % 2 ? 0.25 : -0.25);
    return PIERRE[Math.max(0, Math.min(5, Math.round(lum)))]!;
  };
  /** Une marche : sa tranche en blocs réguliers sous une moulure, puis son dessus. */
  const marche = (cy: number, rx: number, ry: number, haut: number, blocs: number, rangs: number): void => {
    for (let i = 0; i < L; i++) {
      const u = (i + 0.5 - mx) / rx;
      if (Math.abs(u) > 1) continue;
      const y0 = Math.round(cy + ry * Math.sqrt(1 - u * u));
      const a = (Math.asin(u) / Math.PI + 0.5) * blocs;
      const pas = blocs / (Math.PI * rx * Math.sqrt(Math.max(0.03, 1 - u * u)));
      for (let q = 0; q <= haut; q++) {
        const rang = Math.floor((q / haut) * rangs);
        const v = a + (rang % 2) * 0.5;
        const d = v - Math.floor(v);
        const debut = Math.round((rang * haut) / rangs);
        let c: string;
        if (q >= haut) c = ENCRE;
        else if (q < 2) c = pierre(i, 0, rx, 1.4);
        else if (q === 2) c = pierre(i, 0, rx, -1.8);
        else if (d < pas || (rang > 0 && q === debut)) c = pierre(i, q, rx, -1.7);
        else if (d < pas * 2 || q === debut + 1) c = pierre(i, q, rx, 0.8);
        else c = pierre(i, q, rx, rn(Math.floor(v) * 7 + rang * 31) * 0.9 - 0.5);
        p(c, i, y0 + q);
      }
      if (Math.abs(u) > 1 - 1.2 / rx) for (let q = 0; q <= haut; q++) p(ENCRE, i, y0 + q);
    }
    for (let j = 0; j < H; j++)
      for (let i = 0; i < L; i++) {
        if (!dans(i, j, cy, rx, ry)) continue;
        const bord = !dans(i, j, cy, rx - 1, ry - 1);
        const recule = j < cy;
        p(bord && recule ? ENCRE : bord ? PIERRE[5] : pierre(i, j, rx, recule ? 0.5 : 1.1), i, j);
      }
  };
  // La marche du bas, avec l'ombre de celle du dessus.
  marche(34, 71, 15, 9, 20, 1);
  for (let j = 20; j < 52; j++) for (let i = 0; i < L; i++) if (dans(i, j, 36, 65, 14) && dans(i, j, 34, 69.5, 13.6)) p(PIERRE[1], i, j);
  marche(16, 61, 13, 17, 16, 2);
  // Le cercle d'or, le chemin de pierre claire, le filet d'or, l'émail marine.
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < L; i++) {
      if (!dans(i, j, 16, 61, 13)) continue;
      const u = (i - mx) / 61;
      const eclat = Math.abs(u + 0.45) < 0.16 ? 3 : u > 0.6 ? 1 : 2;
      if (!dans(i, j, 16, 60, 12.2)) p(j < 16 ? ENCRE : LISERE[1], i, j);
      else if (!dans(i, j, 16, 58, 11.3)) p(LISERE[eclat]!, i, j);
      else if (!dans(i, j, 16, 57, 10.8)) p(LISERE[0], i, j);
      else if (!dans(i, j, 16, 48.5, 8.9)) p(pierre(i, j, 90, 1.4), i, j);
      else if (!dans(i, j, 16, 47, 8.3)) p(LISERE[j < 16 ? 1 : 2], i, j);
      else {
        const clair = dans(i, j, 13, 32, 4.5);
        p(clair && (i + j) % 2 === 0 ? "#2f45b0" : (i + j) % 2 ? "#1d2c7a" : "#22348c", i, j);
      }
    }
  // Des clous d'or dans le chemin de pierre.
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const [i, j] = [Math.round(mx + Math.cos(a) * 52.7), Math.round(15.5 + Math.sin(a) * 9.9)];
    p(LISERE[1], i, j);
    p(LISERE[3], i - 1, j);
  }
  // Les boucliers ronds, accrochés à la tranche, serrés vers les bords comme elle tourne.
  for (const a of [-72, -53, -33, 33, 53, 72]) {
    const r = (a * Math.PI) / 180;
    const ci = mx + Math.sin(r) * 60;
    const cj = 16 + Math.cos(r) * 13 + 9;
    const l = 6.2 * Math.max(0.5, Math.cos(r));
    for (let j = Math.floor(cj - 7); j <= cj + 7; j++)
      for (let i = Math.floor(ci - l - 1); i <= ci + l + 1; i++) {
        const [u, v] = [(i + 0.5 - ci) / l, (j + 0.5 - cj) / 6.2];
        const d = Math.hypot(u, v);
        if (d > 1.14) continue;
        p(d > 0.98 ? ENCRE : d > 0.76 ? LISERE[v < -0.2 ? 2 : 1] : d < 0.27 ? LISERE[u + v < 0 ? 3 : 2] : u * v > 0 ? "#b4243a" : "#e8ecf6", i, j);
      }
  }
  // La mousse et l'herbe au pied de la marche du bas.
  for (let i = 2; i < L - 2; i++) {
    const u = (i + 0.5 - mx) / 71;
    const bas = Math.round(34 + 15 * Math.sqrt(1 - u * u)) + 9;
    const h = Math.floor(rn(i * 1.7) * 3.4 + Math.sin(i * 0.23) * 1.5);
    for (let q = 0; q < h; q++) p(q === h - 1 ? "#6fae4a" : "#3b7a3c", i, bas - q);
  }
}

/** La toile de la hampe, en demi-cases du Gaulois ; le haut de l'étendard est à la ligne 18. */
export const HAMPE = { L: 144, H: 52 } as const;

/** La hampe de l'étendard : bois tourné, pointes dorées, attaches de tissu, médaillon au triskèle, cordons à pompons. */
export function peindreLaHampe(x: PinceauDuDecor): void {
  const { L } = HAMPE;
  const BOIS = ["#c98a4e", "#a9683a", "#8a4f2a", "#6b3a1c", "#4a2613"] as const;
  /** Peint à gauche, et en miroir à droite. */
  const deux = (c: string, i: number, j: number, l = 1, h = 1): void => {
    rect(x, c, i, j, l, h);
    rect(x, c, L - i - l, j, l, h);
  };
  // Le bois, ses veines et ses anneaux sculptés.
  rect(x, ENCRE, 13, 6, L - 26, 9);
  BOIS.forEach((c, k) => rect(x, c, 14, 7 + k + (k > 1 ? 1 : 0), L - 28, k === 1 ? 2 : 1));
  rect(x, BOIS[3], 14, 13, L - 28, 1);
  for (let i = 15; i < L - 15; i++) if (rn(i * 2.3) > 0.72) rect(x, BOIS[2], i, 8 + Math.floor(rn(i) * 2), 3, 1);
  // Les pointes : une bague, une boule, un fer de lance.
  for (const [a, l, h] of [[16, 3, 11], [11, 4, 11]] as const) {
    deux(ENCRE, a - 1, 10 - Math.floor(h / 2) - 1, l + 2, h + 2);
    for (let j = 0; j < h; j++) deux(LISERE[j < 2 ? 3 : j < 5 ? 2 : j < 9 ? 1 : 0], a, 10 - Math.floor(h / 2) + j, l, 1);
  }
  for (let k = 0; k < 10; k++) {
    const e = k < 6 ? Math.round(k * 0.75) : 10 - k;
    deux(ENCRE, k, 9 - e, 1, e * 2 + 3);
    if (k) for (let j = 10 - e; j <= 10 + e; j++) deux(LISERE[j < 9 ? 3 : j < 11 ? 2 : 1], k, j, 1, 1);
  }
  // Les attaches de tissu marine, bordées d'or, qui passent sur le bois.
  for (const a of [26, 42]) {
    deux(ENCRE, a - 1, 5, 10, 14);
    for (let j = 6; j < 19; j++) deux(j < 8 ? "#4a66dc" : j < 12 ? "#2f45b0" : "#1f2f8c", a, j, 8, 1);
    deux(LISERE[2], a, 6, 1, 13);
    deux(LISERE[1], a + 7, 6, 1, 13);
    deux(LISERE[3], a + 3, 9, 2, 2);
  }
  // Les cordons et leurs pompons, de chaque côté de l'étendard.
  for (let j = 15; j < 34; j++) deux(j % 3 ? LISERE[2] : LISERE[0], 16 + (j % 4 < 2 ? 0 : 1), j, 2, 1);
  deux(ENCRE, 13, 33, 8, 6);
  deux(LISERE[2], 14, 34, 6, 4);
  deux(LISERE[3], 15, 34, 2, 2);
  for (let k = 0; k < 8; k++) deux(k % 2 ? "#8f1b2e" : "#d0344c", 13 + k, 39, 1, 10 + (k % 3));
  deux("#5f1020", 13, 39, 8, 1);
  // Le médaillon.
  const m = L / 2;
  for (let j = -11; j <= 11; j++)
    for (let i = -11; i <= 11; i++) {
      const d = Math.hypot(i, j);
      if (d > 10.6) continue;
      const a = Math.atan2(j, i);
      const bras = d > 1.4 && d < 6 && Math.cos(3 * (a + d * 0.32)) > 0.35;
      const c = d > 9.6 ? ENCRE : d > 7.2 ? LISERE[i + j < -5 ? 3 : i + j > 6 ? 0 : i + j > 0 ? 1 : 2] : d > 6.2 ? LISERE[0] : d <= 1.4 || bras ? LISERE[j < 0 ? 3 : 2] : j < 0 ? "#2f45b0" : "#1f2f8c";
      rect(x, c, m + i, 11 + j, 1, 1);
    }
}
