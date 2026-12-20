/**
 * Les affiches des Gaulois sur Discord (20 décembre 2026, maquettes validées par le pilote : « que ça pète davantage aux
 * yeux », puis « Oui, construis ») : trois annonces qui mettent un membre en avant.
 *
 * - L'affiche d'un membre (`afficheCard`, `renderAffiche`) : sa bannière en plein fond, son Gaulois en grand à droite dans un
 *   halo, un gros chiffre à gauche. Elle sert au bout du pass (image fixe) et à la flamme de série, qui part en GIF
 *   (`renderAfficheGif`) : la flamme danse et des braises montent, le reste ne bouge pas.
 * - Le podium de la loterie (`loterieCard`, `renderLoterie`) : les trois gagnants devant leur bannière, l'or au milieu, plus
 *   grand et plus haut. En GIF (`renderLoterieGif`), ils arrivent un par un : le bronze, l'argent, puis l'or, l'ordre du tirage
 *   à l'envers, puis l'image reste.
 *
 * Même en-tête, mêmes polices et même pied que les autres images du robot (`gazette-image.ts`). Les GIF sont faits ici,
 * vue par vue, sans navigateur : rien ne clignote, et une animation ne change aucune valeur. Sans Gaulois (un membre qui
 * n'en a pas créé), la place reste à sa bannière ; sans bannière, le décor de /gaulois.
 */
import sharp, { type OverlayOptions } from "sharp";
import { dessinDeLaBanniere } from "../../supabase/functions/code-discord/bannieres/index.ts";
import { casesDeLaScene, casesDuDecor, casesDuGaulois, type Tenue } from "../../supabase/functions/code-discord/gaulois.ts";
import { pixelsDuDessin, type DessinPose } from "./achats-image";
import { flammeQuiDanse, VUES_DE_LA_FLAMME } from "./flamme-serie";
import { CARD_COLORS as C, cardSvg, fitted, LOGO, MARGIN, pageFoot, pageHead, renderGazetteCard, type CardRect, type CardText, type GazetteCard, type GazetteFonts, type Measure } from "./gazette-image";
import { shownAddress } from "./salon-discord";

export const AFFICHE = { width: 1200, height: 660 } as const;
/** Les couleurs des annonces : l'or du pass et du premier lot, l'argent, le bronze, l'orange de la flamme. */
export const TEINTES = { or: "#F2C24B", argent: "#D3DAE8", bronze: "#DB915A", feu: "#FF9A3C" } as const;

/** Le décor de /gaulois et ses bannières : 124 cases sur 80. */
const SCENE = { largeur: 124, hauteur: 80 } as const;
/** Où commence le Gaulois de l'affiche, son haut, et le côté d'une de ses cases. */
const GAULOIS = { x: 724, y: 54, echelle: 9 } as const;
/** La flamme de l'affiche : son coin haut gauche et le côté d'une case. */
const FLAMME = { x: 548, y: 196, echelle: 14 } as const;

/** L'ombre du Gaulois sur le décor de /gaulois, quand il n'a pas de bannière. */
const OMBRE_DU_DECOR = "#070d24";

type Cases = { largeur: number; hauteur: number; cases: readonly (string | null)[] };

/** `#abc` devient `#aabbcc` : `pixelsDuDessin` ne lit que l'écriture longue. */
const longue = (c: string | null): string | null => (c && /^#[0-9a-f]{3}$/i.test(c) ? `#${[...c.slice(1)].map((x) => x + x).join("")}` : c);

/** Une fenêtre dans un dessin en cases. */
export function fenetre(d: Cases, x0: number, y0: number, largeur: number, hauteur: number): Cases {
  const cases: (string | null)[] = [];
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) cases.push(d.cases[(y0 + y) * d.largeur + x0 + x] ?? null);
  return { largeur, hauteur, cases };
}

async function couche(d: Cases, x: number, y: number, echelle: number): Promise<OverlayOptions> {
  const { data, width, height } = pixelsDuDessin({ decor: { largeur: d.largeur, hauteur: d.hauteur, cases: d.cases.map(longue) } as DessinPose["decor"], x, y, echelle });
  return { input: await sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer(), left: x, top: y };
}
const svg = (width: number, height: number, corps: string): OverlayOptions => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${corps}</svg>`), left: 0, top: 0 });

/** Le fond d'un membre : sa bannière, sinon le décor de /gaulois. */
function fondDe(banniere: string | null): Cases {
  const dessin = dessinDeLaBanniere(banniere);
  return { ...SCENE, cases: dessin ? dessin.cases : casesDuDecor() };
}

/* ---------- L'affiche d'un membre ---------- */

export interface Affiche {
  /** Le nom du membre, tel qu'il s'écrit sur l'image. */
  titre: string;
  /** Ce que l'affiche annonce, sous le nom. */
  kicker: string;
  /** Le jour, ou le jour et l'heure. */
  period: string;
  /** Au-dessus du gros chiffre : « Palier », « Série en cours ». */
  libelle: string;
  /** Le gros chiffre : jamais plus de quatre signes. */
  chiffre: string;
  /** Sous le chiffre, en grand : « victoires d'affilée », le nom de l'objet. */
  suite: string;
  /** La dernière ligne, dans la couleur de l'affiche. */
  detail: string;
  teinte: string;
  /** La tenue du Gaulois du membre ; `null` s'il n'en a pas créé. */
  tenue: Tenue | null;
  /** L'identifiant de la bannière qu'il montre ; `null` sans bannière. */
  banniere: string | null;
  /** Avec la flamme de série à côté de lui. */
  flamme?: boolean;
  /** La page du site où mène l'image. */
  path: string;
}

/** Quoi écrire et où : se teste sans police. Le dessin en pixels (fond, Gaulois, flamme) s'ajoute dans `renderAffiche`. */
export function afficheCard(a: Affiche, siteUrl: string, measure: Measure): GazetteCard {
  const { width, height } = AFFICHE;
  // Le nom s'arrête avant le Gaulois.
  const head = pageHead({ path: a.path, title: a.titre, name: true, titleMin: 22, kicker: a.kicker, kickerColor: a.teinte, period: a.period }, measure, a.tenue ? width - MARGIN - (GAULOIS.x - 24) : 0);
  const large = (a.tenue ? GAULOIS.x : width - MARGIN) - MARGIN - 24;
  const texts: CardText[] = [
    ...head.texts,
    { text: a.libelle.toUpperCase(), x: MARGIN, y: 286, size: 23, font: "monoStrong", color: C.MUTED, tracking: 0.08 },
    { text: a.chiffre.slice(0, 4), x: MARGIN - 4, y: 438, size: 170, font: "cases", color: a.teinte, glow: true },
    { ...fitted(a.suite, "strong", 44, 24, large, measure), x: MARGIN, y: 502, font: "strong", color: C.WHITE },
    { ...fitted(a.detail, "strong", 26, 17, large, measure), x: MARGIN, y: 544, font: "strong", color: a.teinte },
    ...pageFoot(shownAddress(siteUrl, a.path), "", height - 24, measure).texts,
  ];
  return { width, height, rects: [...head.rects], texts, logo: LOGO };
}

/** Le voile marine à gauche pour le texte, le halo derrière le Gaulois, son ombre, et le filet de couleur du bord. */
function voile(a: Affiche): OverlayOptions {
  const { width, height } = AFFICHE;
  const cx = GAULOIS.x + 216;
  return svg(
    width,
    height,
    `<defs><linearGradient id="v" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${C.NAVY}" stop-opacity=".97"/><stop offset=".5" stop-color="${C.NAVY}" stop-opacity=".86"/><stop offset=".82" stop-color="${C.NAVY}" stop-opacity=".1"/><stop offset="1" stop-color="${C.NAVY}" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="b" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.NAVY}" stop-opacity="0"/><stop offset="1" stop-color="${C.NAVY}" stop-opacity=".9"/></linearGradient>` +
      `<radialGradient id="h"><stop offset="0" stop-color="${a.teinte}" stop-opacity=".8"/><stop offset=".6" stop-color="${a.teinte}" stop-opacity=".25"/><stop offset="1" stop-color="${a.teinte}" stop-opacity="0"/></radialGradient></defs>` +
      `<rect width="${width}" height="${height}" fill="url(#v)"/><rect y="${height - 120}" width="${width}" height="120" fill="url(#b)"/>` +
      (a.tenue ? `<ellipse cx="${cx}" cy="330" rx="330" ry="330" fill="url(#h)"/><ellipse cx="${cx}" cy="626" rx="170" ry="16" fill="#000" fill-opacity=".45"/>` : "") +
      `<rect x="0" y="0" width="8" height="${height}" fill="${a.teinte}"/>`,
  );
}

/** Les cinq braises du GIF : chacune part du haut de la flamme, monte de dix pixels par vue en s'effaçant, puis repart. */
const BRAISES = [
  { x: 566, d: 0, c: "#ffc61a" },
  { x: 640, d: 5, c: "#f5760f" },
  { x: 604, d: 8, c: "#fff1a8" },
  { x: 688, d: 2, c: "#f5760f" },
  { x: 540, d: 10, c: "#ffc61a" },
] as const;
/** Le nombre de vues du GIF de la flamme, et leur durée : une boucle de 1,8 seconde. */
export const GIF_DE_LA_FLAMME = { vues: 2 * VUES_DE_LA_FLAMME, ms: 150 } as const;

function braises(vue: number): OverlayOptions {
  const { vues } = GIF_DE_LA_FLAMME;
  return svg(
    AFFICHE.width,
    AFFICHE.height,
    BRAISES.map((b) => {
      const pas = (vue + b.d) % vues;
      return `<rect x="${b.x + (pas % 2) * 7}" y="${186 - pas * 10}" width="14" height="14" fill="${b.c}" fill-opacity="${Math.max(0, 1 - pas / 5).toFixed(2)}"/>`;
    }).join(""),
  );
}

/** L'affiche sans sa flamme : le fond, le voile, le Gaulois, puis les textes et le logo par-dessus. */
async function fondDeLAffiche(a: Affiche, siteUrl: string, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const card = afficheCard(a, siteUrl, fonts.width);
  const layers: OverlayOptions[] = [
    // La bannière en plein fond : 120 cases sur 66, de dix pixels.
    await couche(fenetre(fondDe(a.banniere), 2, 9, 120, 66), 0, 0, 10),
    voile(a),
  ];
  if (a.tenue) layers.push(await couche({ largeur: 48, hauteur: 64, cases: casesDuGaulois(a.tenue) }, GAULOIS.x, GAULOIS.y, GAULOIS.echelle));
  // Les textes une seconde fois, par-dessus le fond : `renderGazetteCard` les pose d'abord, sous les couches.
  layers.push({ input: Buffer.from(cardSvg(card, fonts, { table: false })), left: 0, top: 0 });
  return renderGazetteCard(card, fonts, root, layers);
}

const flamme = (vue: number): Promise<OverlayOptions> => couche(flammeQuiDanse(vue), FLAMME.x, FLAMME.y, FLAMME.echelle);

/** L'affiche en PNG. Avec `flamme`, la flamme telle qu'elle est sur le site, sans braise. */
export async function renderAffiche(a: Affiche, siteUrl: string, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const fond = await fondDeLAffiche(a, siteUrl, fonts, root);
  if (!a.flamme) return fond;
  return sharp(fond)
    .composite([await flamme(0)])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const enGif = (vues: Buffer[], delay: number | number[]): Promise<Buffer> => sharp(vues, { join: { animated: true } }).gif({ delay, loop: 0, effort: 7, colours: 128, dither: 0.6, interFrameMaxError: 6 }).toBuffer();

/** L'affiche de la flamme en GIF : la flamme danse, des braises montent. Douze vues, en boucle. */
export async function renderAfficheGif(a: Affiche, siteUrl: string, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const fond = await fondDeLAffiche(a, siteUrl, fonts, root);
  const vues: Buffer[] = [];
  for (let v = 0; v < GIF_DE_LA_FLAMME.vues; v++) {
    vues.push(
      await sharp(fond)
        .composite([await flamme(v), braises(v)])
        .png()
        .toBuffer(),
    );
  }
  return enGif(vues, GIF_DE_LA_FLAMME.ms);
}

/* ---------- Le podium de la loterie ---------- */

export interface GagnantDeLImage {
  rang: 1 | 2 | 3;
  nom: string;
  /** « 3 000 statères ». */
  lot: string;
  /** « et 5 boosters offerts », ou vide. */
  boosters: string;
  tenue: Tenue | null;
  banniere: string | null;
}
export interface LoterieDeLImage {
  /** « Mardi 22 décembre 2026, 21 h 30 ». */
  period: string;
  gagnants: readonly GagnantDeLImage[];
  path: string;
}

export const LOTERIE = { width: 1200, height: 760 } as const;
/** La case de chaque rang : l'or au milieu, plus large et plus haut. Les côtés montrent 78 cases de la bannière sur 124. */
const CASES_DU_PODIUM = {
  1: { x: MARGIN + 316, y: 216, width: 496, couleur: TEINTES.or },
  2: { x: MARGIN, y: 252, width: 312, couleur: TEINTES.argent },
  3: { x: MARGIN + 816, y: 270, width: 312, couleur: TEINTES.bronze },
} as const;
const SOL = 606;
const ECHELLE_DU_PODIUM = 4;
export const TITRE_DE_LA_LOTERIE = "Loterie du mardi";
export const NOTE_DE_LA_LOTERIE = "Prochain tirage mardi, 21 h 30.";

/** `montres` : les rangs déjà arrivés sur le podium (le GIF) ; sans lui, tous. */
export function loterieCard(l: LoterieDeLImage, siteUrl: string, measure: Measure, montres: readonly number[] = [1, 2, 3]): GazetteCard & { dessus: { rects: CardRect[]; texts: CardText[] } } {
  const { width, height } = LOTERIE;
  const n = l.gagnants.length;
  const head = pageHead({ path: l.path, title: TITRE_DE_LA_LOTERIE, kicker: n === 1 ? "Le gagnant du tirage" : `Les ${n === 2 ? "deux" : "trois"} gagnants du tirage`, period: l.period }, measure);
  const rects = [...head.rects];
  const texts = [...head.texts];
  const dessus = { rects: [] as CardRect[], texts: [] as CardText[] };
  for (const g of l.gagnants) {
    const p = CASES_DU_PODIUM[g.rang];
    const haut = SCENE.hauteur * ECHELLE_DU_PODIUM;
    // La marche, toujours là ; le gagnant, son rang et son lot seulement une fois arrivé.
    rects.push({ x: p.x, y: p.y + haut, width: p.width, height: SOL - p.y - haut, radius: 0, color: p.couleur });
    if (!montres.includes(g.rang)) {
      rects.push({ x: p.x, y: p.y, width: p.width, height: haut, radius: 0, color: C.SURFACE, to: C.SURFACE_2, stroke: C.LINE });
      continue;
    }
    dessus.rects.push({ x: p.x, y: p.y, width: 64, height: 64, radius: 0, color: p.couleur });
    dessus.texts.push({ text: String(g.rang), x: p.x + 32, y: p.y + 48, size: 44, font: "onciale", color: C.NAVY, anchor: "middle" });
    const milieu = p.x + p.width / 2;
    const premier = g.rang === 1;
    texts.push({ ...fitted(g.nom, "strong", premier ? 36 : 28, 16, p.width, measure), x: milieu, y: SOL + 36, font: "strong", color: C.WHITE, anchor: "middle" });
    texts.push({ ...fitted(g.lot, "strong", premier ? 28 : 23, 15, p.width, measure), x: milieu, y: SOL + 66, font: "strong", color: p.couleur, anchor: "middle" });
    if (g.boosters) texts.push({ ...fitted(g.boosters, "body", 20, 14, p.width, measure), x: milieu, y: SOL + 90, font: "body", color: C.MUTED, anchor: "middle" });
  }
  texts.push(...pageFoot(shownAddress(siteUrl, l.path), NOTE_DE_LA_LOTERIE, height - 16, measure).texts);
  return { width, height, rects, texts, logo: LOGO, dessus };
}

async function loterieEnPng(l: LoterieDeLImage, siteUrl: string, fonts: GazetteFonts, root: string, montres: readonly number[]): Promise<Buffer> {
  const { width, height } = LOTERIE;
  const card = loterieCard(l, siteUrl, fonts.width, montres);
  const layers: OverlayOptions[] = [];
  // Le halo d'or, une fois l'or arrivé.
  if (montres.includes(1) && l.gagnants.some((g) => g.rang === 1)) {
    layers.push(svg(width, height, `<defs><radialGradient id="h"><stop offset="0" stop-color="${TEINTES.or}" stop-opacity=".8"/><stop offset="1" stop-color="${TEINTES.or}" stop-opacity="0"/></radialGradient></defs><ellipse cx="600" cy="380" rx="640" ry="330" fill="url(#h)"/>`));
  }
  for (const g of l.gagnants) {
    if (!montres.includes(g.rang)) continue;
    const p = CASES_DU_PODIUM[g.rang];
    // Sans bannière, le décor de /gaulois, et son ombre.
    const fond = dessinDeLaBanniere(g.banniere) ?? { cases: casesDuDecor(), ombre: OMBRE_DU_DECOR };
    const scene: Cases = { ...SCENE, cases: g.tenue ? casesDeLaScene(g.tenue, fond) : fond.cases };
    const cols = p.width / ECHELLE_DU_PODIUM;
    layers.push(await couche(fenetre(scene, (SCENE.largeur - cols) / 2, 0, cols, SCENE.hauteur), p.x, p.y, ECHELLE_DU_PODIUM));
  }
  layers.push({ input: Buffer.from(cardSvg({ ...card, rects: card.dessus.rects, texts: card.dessus.texts }, fonts, { table: false })), left: 0, top: 0 });
  return renderGazetteCard(card, fonts, root, layers);
}

/** Le podium en PNG, les gagnants tous là. */
export const renderLoterie = (l: LoterieDeLImage, siteUrl: string, fonts: GazetteFonts, root: string): Promise<Buffer> => loterieEnPng(l, siteUrl, fonts, root, [1, 2, 3]);

/** La durée de chaque vue du GIF de la loterie : le podium vide, le bronze, l'argent, puis l'or, qui reste. */
export const GIF_DE_LA_LOTERIE = { vide: 900, arrivee: 1100, fin: 6000 } as const;

/** Le podium en GIF : les gagnants arrivent un par un, le troisième d'abord, puis l'image reste six secondes. */
export async function renderLoterieGif(l: LoterieDeLImage, siteUrl: string, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const rangs = l.gagnants.map((g) => g.rang).sort((a, b) => b - a);
  const etapes: number[][] = [[], ...rangs.map((_, i) => rangs.slice(0, i + 1))];
  const vues: Buffer[] = [];
  for (const montres of etapes) vues.push(await loterieEnPng(l, siteUrl, fonts, root, montres));
  const { vide, arrivee, fin } = GIF_DE_LA_LOTERIE;
  return enGif(
    vues,
    etapes.map((_, i) => (i === 0 ? vide : i === etapes.length - 1 ? fin : arrivee)),
  );
}
