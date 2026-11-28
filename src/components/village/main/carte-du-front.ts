/**
 * La planche de « La main de Gaulois » : la carte du front, choisie par le pilote le 28 novembre 2026 (« j'aime la carte du
 * front, améliore-la », puis « enlève l'arrière-fond et ajoute que le décor carte du front en mode duel »), reprise telle
 * quelle de la maquette jouable v21 validée. Peinte en cases sur une `Planche` du kit : le parchemin quadrillé, les deux
 * territoires aux bords dentelés (rouge pour la machine, bleu pour toi), les bosquets de sapins, les montagnes, les camps de
 * pose à palissade, les chemins, la rivière du front, la rouelle sur son médaillon, les emplacements en parcelles et le cadre
 * de bois aux coins de laiton. Aucun motif repris d'un autre jeu.
 *
 * La géométrie est en cases : la planche fait 634 sur 324, un emplacement 52 sur 73, une case vaut 2 pixels avant l'échelle.
 */
import { Planche } from "../../../lib/jeu/planche";

export const BW = 634;
export const BH = 324;
export const SW = 52;
export const SH = 73;
export const U = 2;
export const FRONT_Y = 109;

export interface Zone {
  x: number;
  y: number;
}
interface Tapis extends Zone {
  l: number;
  h: number;
}
const rangee = (y: number): Zone[] => Array.from({ length: 6 }, (_, i) => ({ x: 141 + i * 60, y }));
/** Les places de chaque camp : la pose (6, la dernière pour le renfort), la pioche, la défausse, le camp, le Gaulois ; ma main et le panneau. */
export const Z = {
  machine: { pose: rangee(16), pioche: { x: 75, y: 16 }, defausse: { x: 15, y: 16 }, tapis: { x: 133, y: 9, l: 368, h: 88 } as Tapis, joueur: { x: 507, y: 16 } },
  moi: { pose: rangee(124), pioche: { x: 507, y: 124 }, defausse: { x: 567, y: 124 }, tapis: { x: 133, y: 117, l: 368, h: 88 } as Tapis, joueur: { x: 15, y: 124 }, main: { x: 166, y: 214 }, hud: { x: 11, y: 207 } },
} as const;

type Rvb = readonly [number, number, number];
/** Le hasard fixe du dessin (la même carte à chaque fois). */
function hasard(graine: number): () => number {
  let g = graine;
  return () => {
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mel = (a: Rvb, b: Rvb, t: number): Rvb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const bruit = (x: number, y: number, s: number): number => Math.sin(x * 0.083 + s) * Math.sin(y * 0.071 + s * 1.7) + 0.5 * Math.sin(x * 0.21 + y * 0.13 + s * 2.3);
type Poser = (x: number, y: number, c: Rvb) => void;

/** Le parchemin : grain, grandes taches, quadrillage à l'encre pâle. `bord` assombrit vers les bords (la carte vieillie). */
function parchemin(pose: Poser, L: number, H: number, r: () => number, bord: boolean): void {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      let c = mel([238, 223, 182], [218, 197, 150], r() * 0.35);
      if (x % 24 === 0 || y % 24 === 0) c = mel(c, [172, 146, 104], 0.3);
      const tache = Math.sin(x * 0.031 + 1.3) * Math.sin(y * 0.043 + 0.4) + Math.sin(x * 0.011 + y * 0.017);
      if (tache > 1.1) c = mel(c, [194, 158, 108], 0.3);
      if (bord) {
        const e = Math.min(x, y, L - 1 - x, H - 1 - y);
        if (e < 40) c = mel(c, [150, 112, 66], 0.45 * (1 - e / 40));
      }
      pose(x, y, c);
    }
}
/** Un sapin à l'encre. */
function sapin(pose: Poser, x: number, y: number): void {
  for (let k = 0; k < 6; k++) for (let i = -Math.floor(k / 1.5); i <= Math.floor(k / 1.5); i++) pose(x + i, y + k, k === 5 || Math.abs(i) === Math.floor(k / 1.5) ? [44, 76, 40] : [74, 116, 60]);
  pose(x, y + 6, [92, 60, 32]);
  pose(x, y + 7, [92, 60, 32]);
}
/** Une montagne : un pic, son ombre, sa neige. */
function montagne(pose: Poser, x: number, y: number, h: number): void {
  for (let k = 0; k <= h; k++)
    for (let i = -k; i <= k; i++) {
      const bord = Math.abs(i) === k || k === h;
      pose(x + i, y + k, bord ? [70, 54, 40] : k < h / 3 ? [246, 244, 236] : i > 0 ? [128, 110, 90] : [164, 146, 120]);
    }
}

/** La planche : la carte du front, à la taille de la table. */
export function dessinerLaCarte(): Planche {
  const p = new Planche(BW, BH);
  const d = p.data;
  const pose: Poser = (x, y, c) => {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= BW || y >= BH) return;
    const i = (y * BW + x) * 4;
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = 255;
  };
  const lire = (x: number, y: number): Rvb => {
    const i = (y * BW + x) * 4;
    return [d[i]!, d[i + 1]!, d[i + 2]!];
  };
  const r = hasard(23);
  const FRONT = FRONT_Y;
  const zones: Zone[] = [Z.machine, Z.moi].flatMap((c) => [...c.pose, c.pioche, c.defausse]);
  const tapis = [Z.machine.tapis, Z.moi.tapis];
  const libre = (x: number, y: number, marge: number): boolean =>
    !zones.some((z) => x >= z.x - marge && x < z.x + SW + marge && y >= z.y - marge && y < z.y + SH + marge) &&
    !tapis.some((t) => x >= t.x - marge && x < t.x + t.l + marge && y >= t.y - marge && y < t.y + t.h + marge) &&
    Math.abs(y - FRONT) > 14 + marge &&
    x > 66 &&
    x < BW - 66;
  parchemin(pose, BW, BH, r, true);

  // Les deux territoires, aux bords dentelés comme sur une carte de campagne : rouge pour la machine, bleu pour toi.
  const dans = (x: number, y: number, camp: number): boolean => {
    const n = bruit(x, y, camp === 0 ? 1 : 5);
    const marge = 15 + 6 * n;
    if (x < marge || x > BW - 1 - marge) return false;
    return camp === 0 ? y > marge && y < FRONT - 10 - 3 * n : y > FRONT + 10 + 3 * n && y < BH - 1 - marge;
  };
  for (let y = 0; y < BH; y++)
    for (let x = 0; x < BW; x++)
      for (const camp of [0, 1]) {
        if (!dans(x, y, camp)) continue;
        const teinte: Rvb = camp === 0 ? [208, 104, 84] : [92, 136, 196];
        const encre: Rvb = camp === 0 ? [142, 44, 34] : [36, 70, 138];
        const frontiere = !dans(x - 1, y, camp) || !dans(x + 1, y, camp) || !dans(x, y - 1, camp) || !dans(x, y + 1, camp);
        const presque = !frontiere && (!dans(x - 3, y, camp) || !dans(x + 3, y, camp) || !dans(x, y - 3, camp) || !dans(x, y + 3, camp));
        pose(x, y, frontiere ? encre : presque && (x + y) % 3 === 0 ? mel(lire(x, y), teinte, 0.55) : mel(lire(x, y), teinte, 0.2));
      }

  // Les reliefs : des bosquets de sapins, des chaînes de montagnes, des collines, hors des camps et des emplacements.
  for (let n = 0; n < 16; n++) {
    const cx = 70 + Math.floor(r() * (BW - 140));
    const cy = 18 + Math.floor(r() * (BH - 36));
    const foret = r() < 0.6;
    for (let k = 0; k < (foret ? 10 : 3); k++) {
      const x = cx + Math.floor((r() - 0.5) * (foret ? 30 : 34));
      const y = cy + Math.floor((r() - 0.5) * (foret ? 16 : 6));
      if (!libre(x, y, foret ? 8 : 12)) continue;
      if (foret) sapin(pose, x, y);
      else montagne(pose, x, y, 7 + Math.floor(r() * 4));
    }
  }
  for (let n = 0; n < 40; n++) {
    const x = 70 + Math.floor(r() * (BW - 140));
    const y = 18 + Math.floor(r() * (BH - 36));
    if (libre(x, y, 6)) for (let i = -4; i <= 4; i++) pose(x + i, y + Math.round((i * i) / 5), [134, 98, 60]);
  }

  // Les camps de pose : une palissade de pieux taillés, des tours aux coins, le sol battu.
  for (const t of tapis) {
    for (let y = t.y; y < t.y + t.h; y++)
      for (let x = t.x; x < t.x + t.l; x++) {
        const bord = x < t.x + 3 || y < t.y + 3 || x >= t.x + t.l - 3 || y >= t.y + t.h - 3;
        if (bord) {
          const long = y < t.y + 3 || y >= t.y + t.h - 3;
          const k = long ? x - t.x : y - t.y;
          pose(x, y, k % 3 === 2 ? [70, 46, 24] : (long ? y === t.y || y === t.y + t.h - 1 : x === t.x || x === t.x + t.l - 1) ? [92, 60, 30] : [150, 108, 60]);
        } else pose(x, y, mel(lire(x, y), [160, 128, 84], 0.2));
      }
    for (const [x, y] of [
      [t.x - 2, t.y - 2],
      [t.x + t.l - 5, t.y - 2],
      [t.x - 2, t.y + t.h - 5],
      [t.x + t.l - 5, t.y + t.h - 5],
    ] as const)
      for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) pose(x + i, y + j, i === 0 || j === 0 || i === 6 || j === 6 ? [70, 46, 24] : (i + j) % 2 ? [150, 108, 60] : [120, 84, 44]);
  }

  // Les chemins : de chaque pioche à son camp, en pointillés d'encre.
  const chemin = (x0: number, y0: number, x1: number, y1: number): void => {
    const n = Math.hypot(x1 - x0, y1 - y0);
    for (let k = 0; k < n; k += 1) if (k % 5 < 3) pose(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n + 2 * Math.sin(k / 6), [120, 86, 50]);
  };
  chemin(Z.machine.pioche.x + SW, Z.machine.pioche.y + SH / 2, Z.machine.tapis.x - 4, Z.machine.tapis.y + 10);
  chemin(Z.moi.pioche.x, Z.moi.pioche.y + SH / 2, Z.moi.tapis.x + Z.moi.tapis.l + 4, Z.moi.tapis.y + 20);

  // La rivière du front : ses berges de sable, ses vaguelettes.
  for (let x = 0; x < BW; x++) {
    const m = FRONT + Math.round(3 * Math.sin(x * 0.045));
    for (let y = m - 9; y <= m + 9; y++) {
      const e = Math.abs(y - m);
      pose(x, y, e > 7 ? [214, 196, 146] : e === 7 ? [70, 98, 132] : (x + y * 3) % 13 === 0 ? [206, 226, 240] : (x * 2 + y) % 11 === 0 ? [62, 104, 156] : mel([96, 146, 196], [74, 120, 172], r() * 0.5));
    }
  }

  // La rouelle de la carte, sur son médaillon de parchemin, au milieu du front.
  const cx = BW / 2;
  const cy = FRONT;
  for (let y = -24; y <= 24; y++)
    for (let x = -24; x <= 24; x++) {
      const dd = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      if (dd > 24) continue;
      const rayon = Math.abs(Math.sin(3 * a)) < 0.13 && dd < 18;
      const pointe = dd > 18.5 && dd < 23 && Math.abs(Math.sin(2 * a)) < 0.12;
      pose(cx + x, cy + y, dd > 23 ? [70, 46, 26] : pointe ? [142, 44, 34] : dd > 19.5 ? mel([238, 224, 186], [222, 204, 160], r()) : dd > 17.2 || rayon || dd < 3.6 ? [70, 46, 26] : mel([238, 224, 186], [222, 204, 160], r()));
    }

  // Les emplacements : un trait d'encre, des crochets aux coins comme les parcelles d'une carte, des hachures pâles.
  for (const z of zones) {
    for (let y = z.y - 1; y <= z.y + SH; y++)
      for (let x = z.x - 1; x <= z.x + SW; x++) {
        const bord = x === z.x - 1 || y === z.y - 1 || x === z.x + SW || y === z.y + SH;
        if (bord) pose(x, y, [70, 46, 26]);
        else pose(x, y, (x - y + 400) % 6 === 0 ? [206, 184, 138] : mel([226, 208, 164], [212, 192, 146], r() * 0.5));
      }
    for (const [x, y, sx, sy] of [
      [z.x - 4, z.y - 4, 1, 1],
      [z.x + SW + 3, z.y - 4, -1, 1],
      [z.x - 4, z.y + SH + 3, 1, -1],
      [z.x + SW + 3, z.y + SH + 3, -1, -1],
    ] as const)
      for (let k = 0; k < 6; k++) {
        pose(x + sx * k, y, [70, 46, 26]);
        pose(x, y + sy * k, [70, 46, 26]);
      }
  }

  // Le cadre : une baguette de bois sombre et des coins de laiton.
  for (let y = 0; y < BH; y++)
    for (let x = 0; x < BW; x++) {
      const bb = Math.min(x, y, BW - 1 - x, BH - 1 - y);
      if (bb < 7) pose(x, y, bb === 0 ? [30, 16, 6] : bb === 6 ? [40, 22, 9] : mel([88, 54, 26], [130, 88, 50], (bb % 3) / 3));
    }
  for (const [x0, y0] of [
    [0, 0],
    [BW - 14, 0],
    [0, BH - 14],
    [BW - 14, BH - 14],
  ] as const)
    for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) pose(x0 + x, y0 + y, x === 0 || y === 0 ? [236, 200, 110] : x === 13 || y === 13 ? [110, 74, 24] : (x + y) % 5 === 0 ? [214, 164, 70] : [190, 140, 50]);
  return p;
}

/** Le décor de tout l'écran pendant le jeu : le parchemin de la carte qui continue autour de la table, avec ses reliefs. */
export function decorDuFront(): Planche {
  const L = 320;
  const H = 200;
  const p = new Planche(L, H);
  const d = p.data;
  const pose: Poser = (x, y, c) => {
    x = ((x | 0) + L) % L;
    y = ((y | 0) + H) % H;
    const i = (y * L + x) * 4;
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = 255;
  };
  const r = hasard(41);
  parchemin(pose, L, H, r, false);
  for (let n = 0; n < 10; n++) {
    const x = Math.floor(r() * L);
    const y = Math.floor(r() * H);
    for (let k = 0; k < 8; k++) sapin(pose, x + Math.floor((r() - 0.5) * 26), y + Math.floor((r() - 0.5) * 12));
  }
  for (let n = 0; n < 6; n++) {
    const x = Math.floor(r() * L);
    const y = Math.floor(r() * H);
    for (let k = 0; k < 3; k++) montagne(pose, x + k * 12, y + Math.floor(r() * 4), 7 + Math.floor(r() * 4));
  }
  for (let n = 0; n < 30; n++) {
    const x = Math.floor(r() * L);
    const y = Math.floor(r() * H);
    for (let i = -4; i <= 4; i++) pose(x + i, y + Math.round((i * i) / 5), [134, 98, 60]);
  }
  return p;
}
