/**
 * Les cartes des cosmétiques sur les images du robot (27 décembre 2026, demande du pilote : « ajouter les couleurs de rareté
 * comme sur le marché », maquette B choisie, sans rayons de lumière) : la carte debout du site (`CarteDeCosmetique.tsx`), au
 * repos, dessinée sans navigateur. Les mêmes calculs (`jeu/carte-du-cosmetique.ts`, `fonds-objets`) : la scène de la chose, la
 * finition de sa rareté (dorure, rouelle, gravure, prisme), le contour de la chose, le rebord. La chose elle-même se pose
 * par-dessus, avec les écritures (`achats-image.ts`).
 *
 * Une case vaut quatre, cinq ou six pixels (`echelle`) : la plus grande carte que l'image peut porter. Une bannière a une carte plus large, de la même hauteur, pour se voir presque en entier.
 */
import sharp from "sharp";
import { contourDe, devant, etoilesDuDivin, finitionDe, graineDe, hachures, prolongerLaScene, rareteDeLaCarte, REBORDS, CONTOURS, rouelle, RAYON_DE_LA_ROUELLE, sceneQuiCouvre, spirales, tonsDe, type ImageEnCases, type Pose } from "./jeu/carte-du-cosmetique";
import type { RareteDObjet } from "./gaulois";
import { accentDeLaChose, fondSeul } from "./village/fonds-objets";

/** La carte en cases : sa largeur debout ou pour une bannière, sa hauteur, ses bandeaux. */
export const CARTE_ROBOT = { largeur: 70, large: 124, hauteur: 98, haut: 17, bas: 13 } as const;
/** Les rangées de l'image, entre les deux bandeaux et leurs filets. */
const ZONE = [CARTE_ROBOT.haut + 1, CARTE_ROBOT.hauteur - CARTE_ROBOT.bas - 2] as const;
/** Une scène ne se peint pas plus haute (`TAILLE_MAX` des fonds d'objets) : le reste se prolonge. */
const SCENE_AU_PLUS = 88;

/** Une carte sur l'image : son coin haut gauche en pixels, sa largeur en cases, ce qu'elle montre. */
export interface CarteDuRobot {
  x: number;
  y: number;
  largeur: number;
  /** Les pixels d'une case. */
  echelle: number;
  rarete: RareteDObjet;
  /** La clé du fond de la chose (`cleDeLObjet`, `cleDuFamilier`, `cleDuModele`). */
  cle: string;
  dessin: ImageEnCases | null;
  /** Une bannière : son dessin est la scène même de la carte. */
  scene: boolean;
  /** La chose dans la carte, en cases ; `null` : aucune à poser (une bannière, un dessin manquant). */
  place: PlaceSurLaCarte | null;
}

/** La chose posée : son coin en cases, les cases d'écran par case de dessin (une fraction pour une vignette fine). */
export interface PlaceSurLaCarte {
  x: number;
  y: number;
  k: number;
}

/**
 * Où poser la chose : au milieu, ou contre le bas de l'image (un familier au sol, un Gaulois unique), agrandie de 1 à 3 fois.
 * `null` : elle ne tient pas. Une finition de carte (48 × 80), trop haute, garde un nombre entier
 * de pixels par case : trois sur une carte de quatre pixels par case, quatre au-delà.
 */
export function placerSurLaCarte(dessin: ImageEnCases, largeur: number, pose: Pose, echelle: number): PlaceSurLaCarte | null {
  const [z0, z1] = ZONE;
  const haut = z1 - z0 + 1;
  // Une case de jour tout autour, pour le contour ; un peu plus dès que la chose peut être agrandie.
  const entier = Math.min(3, Math.floor((largeur - 12) / dessin.largeur), Math.floor((haut - 8) / dessin.hauteur));
  const k = entier >= 1 ? entier : dessin.largeur <= largeur - 6 && dessin.hauteur <= haut - 2 ? 1 : Math.floor(Math.min((largeur - 6) / dessin.largeur, (haut - 2) / dessin.hauteur) * echelle) / echelle;
  if (!k) return null;
  const l = dessin.largeur * k;
  const h = dessin.hauteur * k;
  return { k, x: Math.round((largeur - l) / 2), y: pose === "centre" ? Math.round(z0 + (haut - h) / 2) : Math.floor(z1 - h) };
}

type Rvb = [number, number, number];
const rvb = (c: string): Rvb => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const parCanal = (a: Rvb, b: Rvb, f: (x: number, y: number) => number): Rvb => [f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2])];
const entre = (a: Rvb, b: Rvb, part: number): Rvb => parCanal(a, b, (x, y) => x + (y - x) * part);
const multiplier = (a: Rvb, b: Rvb): Rvb => parCanal(a, b, (x, y) => (x * y) / 255);
const eclaircir = (a: Rvb, b: Rvb): Rvb => parCanal(a, b, (x, y) => 255 - ((255 - x) * (255 - y)) / 255);
const incruster = (a: Rvb, b: Rvb): Rvb => parCanal(a, b, (x, y) => (x < 128 ? (2 * x * y) / 255 : 255 - (2 * (255 - x) * (255 - y)) / 255));
const clarte = (c: Rvb): number => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
/** La couleur de `teinte` à la clarté de `fond` : le mode « color » d'une feuille de style. */
function teinter(fond: Rvb, teinte: Rvb): Rvb {
  const ecart = clarte(fond) - clarte(teinte);
  const c = teinte.map((v) => v + ecart) as Rvb;
  const l = clarte(c);
  const bas = Math.min(...c);
  const haut = Math.max(...c);
  const borner = (v: number): number => (bas < 0 ? l + ((v - l) * l) / (l - bas) : haut > 255 ? l + ((v - l) * (255 - l)) / (haut - l) : v);
  return c.map(borner) as Rvb;
}
/** La couleur d'un dégradé à cette hauteur, de 0 à 1. */
function degrade(arrets: readonly (readonly [number, Rvb])[], t: number): Rvb {
  for (let i = 1; i < arrets.length; i++) {
    const [avant, a] = arrets[i - 1]!;
    const [apres, b] = arrets[i]!;
    if (t <= apres) return entre(a, b, (t - avant) / (apres - avant));
  }
  return arrets.at(-1)![1];
}

/** Les dégradés des finitions du légendaire et du divin, ceux de `24-cartes.css`. */
const DORURE = [[0, rvb("#fff1a6")], [0.45, rvb("#e9b53c")], [0.75, rvb("#b98212")], [1, rvb("#ffe08a")]] as const;
const OR_CHAUD = rvb("#f7c94a");
const PRISME = ["#ff8a8f", "#ffd84a", "#c4f9cb", "#9cc2ff", "#d8c9ff", "#ff8a8f"].map((c, i) => [i / 5, rvb(c)] as const);
const OMBRE = rvb("#0a1230");

interface PlancheLue {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

/** Une toile opaque, en cases. */
class Toile {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly largeur: number,
    readonly hauteur: number,
    cases: readonly (string | null)[],
  ) {
    this.data = new Uint8ClampedArray(largeur * hauteur * 3);
    cases.forEach((c, i) => this.data.set(rvb(c ?? "#eef2fa"), i * 3));
  }
  /** Mélange une case : `part` de 0 à 1, `couleur` d'après celle qui est dessous. */
  poser(x: number, y: number, part: number, couleur: (fond: Rvb) => Rvb): void {
    if (x < 0 || y < 0 || x >= this.largeur || y >= this.hauteur || part <= 0) return;
    const i = (y * this.largeur + x) * 3;
    const fond: Rvb = [this.data[i]!, this.data[i + 1]!, this.data[i + 2]!];
    this.data.set(entre(fond, couleur(fond), part), i);
  }
  partout(part: number | ((x: number, y: number) => number), couleur: (fond: Rvb, x: number, y: number) => Rvb): void {
    for (let y = 0; y < this.hauteur; y++) for (let x = 0; x < this.largeur; x++) this.poser(x, y, typeof part === "number" ? part : part(x, y), (f) => couleur(f, x, y));
  }
  /** Une planche posée en (ox, oy), ou répétée sur toute la toile. */
  planche(p: PlancheLue, ox: number, oy: number, { part = 1, mode = (_: Rvb, c: Rvb): Rvb => c, repetee = false }: { part?: number | ((x: number, y: number) => number); mode?: (fond: Rvb, c: Rvb) => Rvb; repetee?: boolean } = {}): void {
    const largeur = repetee ? this.largeur : p.width;
    const hauteur = repetee ? this.hauteur : p.height;
    for (let y = 0; y < hauteur; y++)
      for (let x = 0; x < largeur; x++) {
        const i = ((y % p.height) * p.width + (x % p.width)) * 4;
        const opacite = p.data[i + 3]! / 255;
        if (!opacite) continue;
        const c: Rvb = [p.data[i]!, p.data[i + 1]!, p.data[i + 2]!];
        this.poser(x + ox, y + oy, opacite * (typeof part === "number" ? part : part(x + ox, y + oy)), (f) => mode(f, c));
      }
  }
}

/** La finition d'une rareté, au repos, entre la scène et la chose. */
function poserLaFinition(t: Toile, { rarete, cle }: Pick<CarteDuRobot, "rarete" | "cle">, milieu: { x: number; y: number }): void {
  const { largeur: W, hauteur: H } = t;
  const { finition, devant: seme } = finitionDe(rareteDeLaCarte(rarete));
  if (finition === "dorure") {
    t.partout(0.18, (f) => multiplier(f, OR_CHAUD));
    t.partout(0.62, (f, _, y) => teinter(f, degrade(DORURE, y / H)));
    t.planche(spirales(), 0, 0, { part: (x, y) => 0.75 * Math.max(0, 1 - Math.abs(x / W + (y / H) * 0.45 - 0.72) / 0.42), mode: eclaircir, repetee: true });
  } else if (finition === "rouelle") {
    const r = RAYON_DE_LA_ROUELLE;
    t.planche(rouelle(false, r), milieu.x - r, milieu.y - r, { part: 0.7 });
    t.planche(rouelle(true, r), milieu.x - r, milieu.y - r, { part: 0.55 });
  } else if (finition === "gravure") {
    t.planche(hachures(), 0, 0, { part: (x, y) => 0.75 * Math.max(0, 1 - Math.hypot(x - W * 0.5, y - H * 0.4) / (0.6 * W)), mode: incruster, repetee: true });
  } else if (finition === "prisme") {
    t.partout(0.35, (f, x, y) => multiplier(f, degrade(PRISME, (x / W + y / H) / 2)));
  }
  // Les éclats, feuilles d'or, perles ou étoiles restent derrière la chose : rien ne la couvre sur une image fixe.
  if (seme === "etoiles") t.planche(etoilesDuDivin(), 0, 0, { part: 0.8, repetee: true });
  else if (seme) t.planche(devant(seme, graineDe(cle), W, H), -4, -4, { part: 0.8 });
}

/** La carte sans sa chose ni ses écritures, en cases : trois octets par case. */
export function casesDeLaCarte(carte: CarteDuRobot): { largeur: number; hauteur: number; data: Uint8ClampedArray } {
  const { largeur: W, cle, dessin, place } = carte;
  const H = CARTE_ROBOT.hauteur;
  const rarete = rareteDeLaCarte(carte.rarete);
  const tons = tonsDe(rarete);
  const l = dessin && place ? Math.ceil(dessin.largeur * place.k) : 20;
  const h = dessin && place ? Math.ceil(dessin.hauteur * place.k) : 20;
  const x = place?.x ?? Math.round((W - l) / 2);
  const y = place?.y ?? Math.round((ZONE[0] + ZONE[1] - h) / 2);
  const sol = ZONE[1];
  const scene =
    carte.scene && dessin
      ? sceneQuiCouvre(dessin, W, H)
      : prolongerLaScene(fondSeul(cle, { largeur: W, hauteur: SCENE_AU_PLUS, rarete, accent: accentDeLaChose(cle, dessin), zone: { x, y, largeur: l, hauteur: Math.max(1, sol - y) }, sol }), W, H, 0, 0);
  const t = new Toile(W, H, scene.cases);
  // Une bannière se montre telle qu'elle est : sa finition est déjà dans son dessin.
  if (!carte.scene) poserLaFinition(t, carte, { x: Math.round(W / 2), y: Math.round(y + h / 2) });
  if (dessin && place && Number.isInteger(place.k)) {
    const { k } = place;
    for (let b = 0; b < h; b++) for (let a = 0; a < l; a++) if (dessin.cases[Math.floor(b / k) * dessin.largeur + Math.floor(a / k)]) t.poser(x + a + 1, y + b + 2, 0.22, () => OMBRE);
    const contour = contourDe(dessin, CONTOURS[rarete]);
    for (let b = 0; b < contour.height; b++) for (let a = 0; a < contour.width; a++) if (contour.data[(b * contour.width + a) * 4 + 3]) for (let q = 0; q < k * k; q++) t.poser(x + (a - 1) * k + (q % k), y + (b - 1) * k + Math.floor(q / k), 1, () => rvb(CONTOURS[rarete]));
  }
  // Les deux bandeaux, leurs filets, puis le rebord.
  const { haut, bas } = CARTE_ROBOT;
  t.partout((_, r) => (r < haut || r >= H - bas ? 0.92 : r === haut || r === H - bas - 1 ? 1 : 0), (_, __, r) => rvb(r < haut ? tons.haut : r >= H - bas ? tons.bas : tons.bord));
  const bord = (a: number, r: number): number => Math.min(a, r, W - 1 - a, H - 1 - r);
  t.partout((a, r) => (bord(a, r) < 2 ? 1 : 0), (_, a, r) => rvb(bord(a, r) === 0 ? tons.bord : REBORDS[rarete]));
  return { largeur: W, hauteur: H, data: t.data };
}

/** La carte en image, ses coins arrondis, chaque case un carré plein. */
export async function peindreLaCarte(carte: CarteDuRobot): Promise<Buffer> {
  const { largeur, hauteur, data } = casesDeLaCarte(carte);
  const width = largeur * carte.echelle;
  const height = hauteur * carte.echelle;
  const grande = await sharp(Buffer.from(data), { raw: { width: largeur, height: hauteur, channels: 3 } })
    .resize(width, height, { kernel: "nearest" })
    .png()
    .toBuffer();
  const coins = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${3.5 * carte.echelle}"/></svg>`);
  return sharp(grande)
    .composite([{ input: coins, blend: "dest-in" }])
    .png()
    .toBuffer();
}
