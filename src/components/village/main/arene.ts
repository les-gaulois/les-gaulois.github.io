/**
 * L'arène de « La main de Gaulois » : la grande porte (29 novembre 2026, demande du pilote : « 5 fonds différents dans le
 * thème arène en blanc avec des nuances de rouge et bleu (France) pour le duel », la planche et le décor autour ; il a
 * choisi la troisième des cinq maquettes). Elle remplace la carte du front, à la même géométrie (`carte-du-front.ts`) :
 * du sable blanc ratissé, la moitié de la machine teintée de rouge et la tienne de bleu, chacune bordée d'une ligne peinte ;
 * les camps de pose en palissade de pieux blanchis aux tours d'angle ; un muret de pierres blanches sur le front, la rouelle
 * au milieu ; les emplacements au filet d'ardoise ; un cadre de pierre aux coins d'or. Autour, sur tout l'écran : un mur de
 * château blanc, des braseros, de grands étendards et des fenêtres. Peint en cases sur une `Planche` du kit ; aucun motif
 * repris d'un autre jeu.
 */
import { Planche } from "../../../lib/jeu/planche";
import { BH, BW, FRONT_Y, SH, SW, Z, type Zone } from "./carte-du-front";

type Rvb = readonly [number, number, number];
const hx = (c: string): Rvb => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mel = (a: Rvb, b: Rvb, t: number): Rvb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Le hasard fixe du dessin : la même arène à chaque fois. */
const grain = (x: number, y: number): number => (Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663)) >>> 0;

const BLANC = hx("#ffffff");
const ENCRE = hx("#0a1230");
const ARDOISE = hx("#4a5578");
const PIERRE = hx("#eef1f7");
const JOINT = hx("#d5dbe6");
const GRIS = hx("#9aa4b8");
const BORD = hx("#6b7590");
const OR = hx("#d9a521");
const OR_CLAIR = hx("#f2cd5c");
const OR_FONCE = hx("#9c7210");
/** Les deux camps : 0 la machine, en rouge ; 1 toi, en bleu. */
const CAMP = [
  { base: hx("#d22a3a"), clair: hx("#ec5260"), fonce: hx("#9e1a28"), pale: hx("#f6d3d8") },
  { base: hx("#1f4fa8"), clair: hx("#3d6fd0"), fonce: hx("#163a80"), pale: hx("#d3e0f6") },
] as const;
const campDe = (y: number): 0 | 1 => (y < FRONT_Y ? 0 : 1);
/** La teinte d'un camp de pose : entre le pâle et le clair. */
const moyen = (camp: 0 | 1): Rvb => mel(CAMP[camp].pale, CAMP[camp].clair, 0.28);

type Poser = (x: number, y: number, c: Rvb) => void;

function poseur(p: Planche, boucle: boolean): Poser {
  const d = p.data;
  const L = p.width;
  const H = p.height;
  return (x, y, c) => {
    x = Math.round(x);
    y = Math.round(y);
    if (boucle) {
      x = ((x % L) + L) % L;
      y = ((y % H) + H) % H;
    } else if (x < 0 || y < 0 || x >= L || y >= H) return;
    const i = (y * L + x) * 4;
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = 255;
  };
}

/** Une grille de lettres posée à (x, y) : « . » laisse la case. */
function grille(pose: Poser, x: number, y: number, lignes: readonly string[], couleurs: Readonly<Record<string, Rvb>>): void {
  lignes.forEach((ligne, j) => {
    for (let i = 0; i < ligne.length; i++) {
      const c = couleurs[ligne[i]!];
      if (c) pose(x + i, y + j, c);
    }
  });
}

/** Le sable blanc et son grain. */
function sable(x: number, y: number): Rvb {
  const g = grain(x, y);
  return g % 11 === 0 ? hx("#e7e1d5") : g % 17 === 0 ? hx("#fbf9f5") : hx("#f3efe8");
}

/** La planche, à la taille de la table : 634 × 324 cases, les places de `carte-du-front.ts`. */
export function dessinerLArene(): Planche {
  const p = new Planche(BW, BH);
  const pose = poseur(p, false);

  // le sable ratissé, teinté par moitié ; la ligne peinte de chaque moitié, à 11 cases du bord
  for (let y = 0; y < BH; y++)
    for (let x = 0; x < BW; x++) {
      const camp = campDe(y);
      let c = mel(sable(x, y), CAMP[camp].pale, 0.4);
      if ((y + Math.round(2 * Math.sin(x * 0.05))) % 7 === 0) c = mel(c, hx("#ddd5c6"), 0.6);
      const e = Math.min(x, y, BW - 1 - x, BH - 1 - y);
      if (e === 11 || e === 12) c = CAMP[camp].base;
      pose(x, y, c);
    }

  // le muret du front : des pierres blanches, liseré de rouge côté machine, de bleu côté toi
  for (let x = 0; x < BW; x++)
    for (let dy = -9; dy <= 9; dy++) {
      let c: Rvb;
      if (dy === -9) c = CAMP[0].base;
      else if (dy === 9) c = CAMP[1].base;
      else if (dy === -8 || dy === 8) c = hx("#b9c3d6");
      else {
        const assise = Math.floor((dy + 7) / 5);
        const joint = (dy + 7) % 5 === 4 || (x + assise * 6) % 12 === 11;
        c = joint ? JOINT : (dy + 7) % 5 === 0 ? BLANC : PIERRE;
      }
      pose(x, FRONT_Y + dy, c);
    }

  // les camps de pose : une palissade de pieux blanchis, pointes à la couleur du camp, des tours aux coins
  [Z.machine.tapis, Z.moi.tapis].forEach((t, i) => {
    const camp = i as 0 | 1;
    for (let y = t.y; y < t.y + t.h; y++)
      for (let x = t.x; x < t.x + t.l; x++) {
        const e = Math.min(x - t.x, y - t.y, t.x + t.l - 1 - x, t.y + t.h - 1 - y);
        if (e < 3) {
          const k = y < t.y + 3 || y >= t.y + t.h - 3 ? x - t.x : y - t.y;
          pose(x, y, e === 0 ? CAMP[camp].fonce : k % 3 === 2 ? GRIS : e === 1 ? hx("#f6f8fc") : hx("#dde3ee"));
        } else pose(x, y, mel(sable(x, y), moyen(camp), 0.7));
      }
    for (const [x0, y0] of [
      [t.x - 2, t.y - 2],
      [t.x + t.l - 5, t.y - 2],
      [t.x - 2, t.y + t.h - 5],
      [t.x + t.l - 5, t.y + t.h - 5],
    ] as const)
      for (let j = 0; j < 7; j++)
        for (let k = 0; k < 7; k++) pose(x0 + k, y0 + j, k === 0 || j === 0 || k === 6 || j === 6 ? BORD : j <= 2 ? CAMP[camp].base : (k + j) % 2 ? BLANC : hx("#dfe5f0"));
  });

  // la rouelle, au milieu du front : ses pointes rouges vers la machine, bleues vers toi
  for (let y = -24; y <= 24; y++)
    for (let x = -24; x <= 24; x++) {
      const d = Math.hypot(x, y);
      if (d > 24) continue;
      const a = Math.atan2(y, x);
      const rayon = Math.abs(Math.sin(3 * a)) < 0.13 && d < 18;
      const pointe = d > 18.5 && d < 23 && Math.abs(Math.sin(2 * a)) < 0.12;
      const c = d > 23 ? ENCRE : pointe ? (y < 0 ? CAMP[0].base : CAMP[1].base) : d > 19.5 ? PIERRE : d > 17.2 || rayon || d < 3.6 ? ARDOISE : BLANC;
      pose(BW / 2 + x, FRONT_Y + y, c);
    }

  // les emplacements : un filet d'ardoise, des hachures pâles, des crochets à la couleur du camp
  const zones: Zone[] = [Z.machine, Z.moi].flatMap((c) => [...c.pose, c.pioche, c.defausse]);
  for (const z of zones) {
    const camp = campDe(z.y);
    const fond = hx("#f7f4ee");
    for (let y = z.y - 1; y <= z.y + SH; y++)
      for (let x = z.x - 1; x <= z.x + SW; x++) {
        const bord = x === z.x - 1 || y === z.y - 1 || x === z.x + SW || y === z.y + SH;
        pose(x, y, bord ? ARDOISE : (x - y + 400) % 6 === 0 ? mel(fond, CAMP[camp].pale, 0.8) : fond);
      }
    for (const [x, y, sx, sy] of [
      [z.x - 4, z.y - 4, 1, 1],
      [z.x + SW + 3, z.y - 4, -1, 1],
      [z.x - 4, z.y + SH + 3, 1, -1],
      [z.x + SW + 3, z.y + SH + 3, -1, -1],
    ] as const)
      for (let k = 0; k < 6; k++) {
        pose(x + sx * k, y, CAMP[camp].base);
        pose(x, y + sy * k, CAMP[camp].base);
      }
  }

  // le cadre de pierre blanche, un liseré à la couleur de chaque moitié, des coins d'or
  for (let y = 0; y < BH; y++)
    for (let x = 0; x < BW; x++) {
      const b = Math.min(x, y, BW - 1 - x, BH - 1 - y);
      if (b >= 7) continue;
      const k = y === b || BH - 1 - y === b ? x : y;
      pose(x, y, b === 0 ? BORD : b === 6 ? GRIS : b === 4 ? CAMP[campDe(y)].base : k % 16 === 15 ? JOINT : b === 1 ? BLANC : PIERRE);
    }
  for (const [x0, y0] of [
    [0, 0],
    [BW - 14, 0],
    [0, BH - 14],
    [BW - 14, BH - 14],
  ] as const)
    for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) pose(x0 + x, y0 + y, x === 0 || y === 0 ? OR_CLAIR : x === 13 || y === 13 ? OR_FONCE : (x + y) % 5 === 0 ? OR_CLAIR : OR);
  return p;
}

/** Un brasero allumé, posé par le milieu de sa vasque. */
function brasero(pose: Poser, x: number, y: number): void {
  grille(
    pose,
    x - 5,
    y - 12,
    ["....r......", "...rr..r...", "...rro.rr..", "..rrooorr..", "..roooyorr.", ".rrooyyorr.", ".rooyyyoor.", "..royyyyor.", "...........", "kOOOOOOOOOk", ".kkkkkkkkk.", "...kkkkk...", "....kkk....", "...kkkkk..."],
    { r: CAMP[0].base, o: hx("#f2703f"), y: hx("#ffd36b"), O: OR, k: ARDOISE },
  );
}

/**
 * Le décor de tout l'écran pendant le jeu : un mur de château blanc, des braseros, de grands étendards rouges et bleus,
 * des fenêtres. 320 × 200 cases qui se répètent sans couture (une case vaut 2 pixels, `28-jeu-main.css`).
 */
export function decorDeLArene(): Planche {
  const L = 320;
  const H = 200;
  const p = new Planche(L, H);
  const pose = poseur(p, true);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const assise = Math.floor(y / 8);
      const joint = y % 8 === 7 || (x + (assise % 2) * 10) % 20 === 19;
      pose(x, y, joint ? hx("#dfe4ee") : grain(x, y) % 29 === 0 ? hx("#e9edf4") : hx("#f2f4f9"));
    }
  for (let i = 0; i < 4; i++) {
    const x = 40 + i * 80;
    brasero(pose, x, 40);
    for (let j = 0; j < 6; j++) for (let k = 0; k < 5; k++) pose(x - 2 + k, 41 + j, ARDOISE);
    grille(pose, x - 3, 140, [".ooooo.", "obbbbbo", "obbbbbo", "obbbbbo", "obbbbbo", "obbbbbo", "ooooooo"], { o: hx("#c9d3e6"), b: hx("#2a3b6e") });
  }
  for (let i = 0; i < 4; i++) {
    const xm = i * 80;
    const c = CAMP[i % 2]!;
    for (let k = -9; k < 9; k++) for (let j = 0; j < 2; j++) pose(xm + k, 70 + j, OR);
    for (let y = 72; y < 126; y++)
      for (let dx = -8; dx < 8; dx++) {
        const q = y - 118;
        if (q >= 0 && Math.abs(dx + 0.5) < q + 1) continue;
        let col: Rvb = dx === -8 ? c.clair : dx === 7 ? c.fonce : c.base;
        if (y === 76 || y === 112) col = BLANC;
        if (Math.abs(dx + 0.5) + Math.abs(y - 94) <= 5) col = BLANC;
        pose(xm + dx, y, col);
      }
  }
  return p;
}
