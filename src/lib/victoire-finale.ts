/**
 * La fin du GIF d'une victoire (maquettes validées par le pilote, 29 décembre 2026) : le plus utile de la partie quitte ses
 * terres, grandit jusqu'au milieu de la carte, sa bannière se déroule derrière lui et, sous une pluie de papiers,
 * il cligne des yeux comme dans « Mon Gaulois ». Sans bannière, la carte assombrie. Aucun mot ne dit qu'il est le plus
 * utile : l'image du score, qui suit, le dit déjà (le pilote). Ni rayon, ni halo, ni
 * couronne au-dessus de lui.
 *
 * Tout est posé en vrais pixels du GIF, à un nombre entier de pixels par case : une image en cases réduite devient floue.
 */
import sharp, { type Sharp } from "sharp";
import { dessinSansCadre } from "../../supabase/functions/code-discord/bannieres/index.ts";
import { HAUTEUR as BANNIERE_H, LARGEUR as BANNIERE_L } from "../../supabase/functions/code-discord/decors/commun.ts";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";
import { octetsDeLaCouleur } from "./banniere-image";
import { ECHELLE_DU_GAULOIS } from "./carte-familier-pose";
import type { Rgb } from "./carte-finale";
import type { FamiliersParJoueur } from "./familiers-joueurs";
import { fmtInt } from "./format";
import { casesDuGaulois, GAULOIS_HAUTEUR, GAULOIS_LARGEUR, TENUE_DE_DEPART } from "./gaulois";
import { empiler, gauloisEtSonFamilier, type Ensemble } from "./gaulois-et-familier";
import type { GauloisParJoueur } from "./gaulois-joueurs";
import { BUST_CUT, tenueOf } from "./gaulois-sprite";
import { fitted, type GazetteFonts } from "./gazette-image";
import { AFFICHE, CADRE_DE_VICTOIRE } from "./victoire-carte";
import { BLANC, CLAIR, LIGNE, NUIT, onglet } from "./victoire-decor";

const { largeur: W, hauteur: H } = AFFICHE;
/** La bande du nom, sous ses pieds, dans les mesures de l'affiche. */
const BANDE = 120;
const [HAUT, SOL] = [CADRE_DE_VICTOIRE.haut + 4, H - CADRE_DE_VICTOIRE.bas - 4 - BANDE];

/* ---------- Le Gaulois inconnu ---------- */

const POINT = [".###.", "#...#", "....#", "..##.", "..#..", ".....", "..#.."];
const estUnPoint = (u: number, v: number) => POINT[v]?.[u] === "#";
/**
 * Un membre sans Gaulois connu (pas de pseudo public, ou pas encore de Gaulois) : un Gaulois en gris rempli de points
 * d'interrogation, un seul grand en buste (idée du pilote). Des cases, comme `casesDuGaulois`.
 */
export function casesInconnues(enBuste: boolean): (string | null)[] {
  const corps = casesDuGaulois({ ...TENUE_DE_DEPART, arme: "aucune" });
  const plein = (x: number, y: number) => x >= 0 && x < GAULOIS_LARGEUR && !!corps[y * GAULOIS_LARGEUR + x];
  const haut = Math.floor(corps.findIndex(Boolean) / GAULOIS_LARGEUR);
  const axe = GAULOIS_LARGEUR / 2;
  const point = (x: number, y: number) => {
    if (enBuste) return estUnPoint(Math.floor((x - axe + 8) / 3), Math.floor((y - haut - 4) / 3));
    const depuis = y - haut - 3;
    if (depuis < 0) return false;
    // Une rangée sur deux est décalée, et la première colonne tombe toujours avant le bord gauche.
    const u = Math.floor((x - axe + 82.5 + (Math.floor(depuis / 9) % 2) * 4) % 8);
    const v = depuis % 9;
    if (!estUnPoint(u, v)) return false;
    // Seulement des points entiers : un signe coupé par le bord ne se lit plus.
    return POINT.every((rangee, b) => [...rangee].every((c, a) => c !== "#" || (plein(x - u + a - 1, y - v + b) && plein(x - u + a + 1, y - v + b))));
  };
  return corps.map((couleur, i) => {
    if (!couleur) return null;
    if (point(i % GAULOIS_LARGEUR, Math.floor(i / GAULOIS_LARGEUR))) return "#F0F4FF";
    const [r, v, b] = octetsDeLaCouleur(couleur);
    const gris = 62 + Math.round((0.3 * r + 0.59 * v + 0.11 * b) * 0.36);
    return `#${[gris, gris + 6, gris + 22].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  });
}

/** Un Gaulois seul, à `parCase` pixels par case, ses pieds (ou la coupe du buste) au bas de l'image. */
export function gauloisSeul(cases: readonly (string | null)[], parCase: number, enBuste: boolean): Ensemble {
  const pieds = Math.floor(cases.findLastIndex(Boolean) / GAULOIS_LARGEUR) + 1;
  const rangees = Math.min(pieds, enBuste ? BUST_CUT : GAULOIS_HAUTEUR);
  return empiler([{ cases: cases.slice(0, rangees * GAULOIS_LARGEUR), colonnes: GAULOIS_LARGEUR, rangees, gauche: (-GAULOIS_LARGEUR / 2) * parCase, bas: 0, largeur: GAULOIS_LARGEUR * parCase, hauteur: rangees * parCase }]);
}

/* ---------- Les images en vrais pixels ---------- */

/** Rouge, vert, bleu, opacité. */
interface Image {
  points: Uint8Array;
  largeur: number;
  hauteur: number;
}
interface Personnage extends Image {
  /** La colonne de l'axe du corps. */
  axe: number;
}

function poser(sur: Image, dessin: Image, x0: number, y0: number, opacite = 1): void {
  const [gauche, haut] = [Math.round(x0), Math.round(y0)];
  for (let y = Math.max(0, -haut); y < dessin.hauteur && y + haut < sur.hauteur; y++) {
    for (let x = Math.max(0, -gauche); x < dessin.largeur && x + gauche < sur.largeur; x++) {
      const s = (y * dessin.largeur + x) * 4;
      const a = (dessin.points[s + 3]! / 255) * opacite;
      if (a === 0) continue;
      const d = ((y + haut) * sur.largeur + x + gauche) * 4;
      for (let k = 0; k < 3; k++) sur.points[d + k] = Math.round(sur.points[d + k]! * (1 - a) + dessin.points[s + k]! * a);
    }
  }
}

/** Le même dessin, bordé de nuit : il se détache de tout ce qui est derrière. */
function border({ points, largeur, hauteur, axe }: Ensemble, trait: number): Personnage {
  const [w, h] = [largeur + 2 * trait, hauteur + 2 * trait];
  const out: Personnage = { points: new Uint8Array(w * h * 4), largeur: w, hauteur: h, axe: axe + trait };
  const nuit = [...octetsDeLaCouleur(NUIT), 255];
  const plein = (x: number, y: number) => x >= 0 && y >= 0 && x < largeur && y < hauteur && points[(y * largeur + x) * 4 + 3]! > 0;
  const biais = trait - 1;
  const autour = [[trait, 0], [-trait, 0], [0, trait], [0, -trait], [biais, biais], [-biais, biais], [biais, -biais], [-biais, -biais]] as const;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [sx, sy] = [x - trait, y - trait];
      if (plein(sx, sy)) out.points.set(points.subarray((sy * largeur + sx) * 4, (sy * largeur + sx + 1) * 4), (y * w + x) * 4);
      else if (autour.some(([dx, dy]) => plein(sx + dx, sy + dy))) out.points.set(nuit, (y * w + x) * 4);
    }
  }
  return out;
}

/** Le plus utile et son familier, à `parCase` pixels par case. `yeuxFermes` : `null` pour un inconnu, qui ne cligne pas. */
function personnage(id: string | null, gaulois: GauloisParJoueur, familiers: FamiliersParJoueur, parCase: number, yeuxFermes = false): Personnage | null {
  const tenue = tenueOf(gaulois, id);
  if (!tenue || !id) return yeuxFermes ? null : border(gauloisSeul(casesInconnues(false), parCase, false), Math.min(4, parCase));
  const cases = casesDuGaulois(tenue, { yeuxFermes });
  const familier = familierDe(familiers.get(id) ?? "");
  let ensemble: Ensemble | null = null;
  try {
    ensemble = familier && gauloisEtSonFamilier(cases, familier, parCase / ECHELLE_DU_GAULOIS);
  } catch {
    // Un familier qui ne se dessine pas est seulement absent.
  }
  return border(ensemble ?? gauloisSeul(cases, parCase, false), Math.min(4, parCase));
}

/** Une bannière sans son cadre, qui remplit `largeur` sur `hauteur` à un nombre entier de pixels par case : son bas et son milieu restent. */
export function banniereEnGrand(id: string, largeur: number, hauteur: number): Image | null {
  const dessin = dessinSansCadre(id);
  if (!dessin) return null;
  const e = Math.max(1, Math.ceil(Math.max(largeur / BANNIERE_L, hauteur / BANNIERE_H)));
  const [gauche, haut] = [Math.floor((BANNIERE_L * e - largeur) / 2), BANNIERE_H * e - hauteur];
  const couleurs = dessin.cases.map(octetsDeLaCouleur);
  const points = new Uint8Array(largeur * hauteur * 4);
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) points.set([...couleurs[Math.floor((y + haut) / e) * BANNIERE_L + Math.floor((x + gauche) / e)]!, 255], (y * largeur + x) * 4);
  return { points, largeur, hauteur };
}

/* ---------- La pluie de papiers ---------- */

/** Bleu, blanc, rouge : la face et le dos. */
const TEINTES = [["#5B96FF", "#2459D6"], ["#FFFFFF", "#AFC0E8"], ["#FF4356", "#A81F31"]].map((t) => t.map(octetsDeLaCouleur));
/** Chaque papier tombe à sa vitesse, se balance et se retourne. Le tirage est fixe : la même victoire donne la même image. */
function pluieDePapiers(largeur: number, haut: number, bas: number, milieux: readonly number[]) {
  let graine = 11;
  const tirer = () => (graine = (graine * 16_807) % 2_147_483_647) / 2_147_483_647;
  for (let i = 0; i < 9; i++) tirer();
  const papiers = Array.from({ length: Math.round(largeur / 9) }, (_, i) => {
    const loin = i % 3 === 0;
    const x = tirer() * largeur;
    // Devant lui, seulement sur les côtés : jamais sur son visage.
    const devant = i % 5 === 2 && milieux.every((m) => Math.abs(x - m) > 190);
    return { x, y: -20 - tirer() * 330, chute: (loin ? 9 : 13) + tirer() * 4, ecart: 8 + tirer() * 14, phase: tirer() * 6.28, balance: 0.16 + tirer() * 0.14, tour: 0.35 + tirer() * 0.35, w: loin ? 10 : 18, h: loin ? 6 : 10, opacite: loin ? 0.75 : 1, teinte: TEINTES[i % 3]!, devant };
  });
  return (sur: Image, t: number, devant: boolean) => {
    for (const p of papiers) {
      if (p.devant !== devant) continue;
      const [x, y] = [Math.round(p.x + Math.sin(p.phase + t * p.balance) * p.ecart), Math.round(haut + p.y + p.chute * t)];
      if (y < haut || y + p.h > bas || x < 0 || x + p.w > largeur) continue;
      const tour = Math.cos(p.phase + t * p.tour);
      const w = Math.max(4, 2 * Math.round((p.w * Math.abs(tour)) / 2));
      const couleur = p.teinte[tour > 0 ? 0 : 1]!;
      for (let b = y; b < y + p.h; b++) for (let a = x + (p.w - w) / 2, fin = a + w; a < fin; a++) for (let k = 0; k < 3; k++) sur.points[(b * sur.largeur + a) * 4 + k] = Math.round(sur.points[(b * sur.largeur + a) * 4 + k]! * (1 - p.opacite) + couleur[k]! * p.opacite);
    }
  };
}

/* ---------- La fin ---------- */

export interface Roi {
  name: string;
  id: string | null;
  /** La couleur de ses terres. */
  couleur: Rgb | undefined;
  /** Sa bannière ; sans elle, la carte assombrie. */
  banniere: string | null;
  /** Où il se tenait, ses pieds, dans les mesures de l'affiche. `null` : il n'avait plus de terre. */
  depart: { x: number; y: number } | null;
}
export interface FinaleDeps {
  /** L'affiche à la taille du GIF, sans les plus utiles. */
  sansRois: Buffer;
  largeur: number;
  /** La largeur de la carte, dans les mesures de l'affiche : sans le panneau des points. */
  place: number;
  fonts: GazetteFonts;
  gaulois: GauloisParJoueur;
  familiers: FamiliersParJoueur;
  /** Le plus utile, ou les plus utiles à égalité, `ROIS_MAX` au plus. */
  rois: readonly Roi[];
  /** Leur score d'utilité, le même pour tous. */
  utilite: number | null;
}
export interface ImageDuGif {
  png: Buffer;
  ms: number;
}

const VOL = 10;
const PLUIE = 52;
/** Les yeux clos : deux images de la pluie, puis une dernière fois à l'arrêt. Le même instant que dans « Mon Gaulois ». */
const CLIGNE_SOUS_LA_PLUIE = new Set([14, 15, 42, 43]);
const MS_YEUX_CLOS = 170;
/** Au-delà, chacun serait trop petit : les suivants gardent leur couronne sur la carte. */
export const ROIS_MAX = 3;
const doux = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export async function finaleDeVictoire({ sansRois, largeur, place, fonts, gaulois, familiers, rois, utilite }: FinaleDeps): Promise<ImageDuGif[]> {
  const k = largeur / W;
  const hauteur = Math.round(largeur * (H / W));
  // Une vraie copie : `slice` d'un Buffer partage sa mémoire, et chaque image se dessinerait sur la précédente.
  const lire = async (image: Sharp): Promise<Image> => ({ points: new Uint8Array(await image.ensureAlpha().raw().toBuffer()), largeur, hauteur });
  /** Un dessin écrit dans les mesures de l'affiche, à la taille du GIF. */
  const calque = (svg: string) => lire(sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}" viewBox="0 0 ${W} ${hauteur / k}">${svg}</svg>`)));
  const carte = await lire(sharp(sansRois));
  // La carte s'arrête au filet du panneau.
  const bord = place < W ? place - 4 : place;
  const [droite, haut, sol] = [Math.round(bord * k), Math.round(HAUT * k), Math.round(SOL * k)];
  const colonne = droite / rois.length;
  const milieux = rois.map((_, i) => (i + 0.5) * colonne);

  /* Derrière chacun : sa bannière. */
  const bannieres = rois.map((r, i) => (r.banniere ? banniereEnGrand(r.banniere, Math.round((i + 1) * colonne) - Math.round(i * colonne), sol - haut) : null));
  /** La carte assombrie, et les bannières déroulées jusqu'à la part `deroule`. */
  const fond = (ombre: number, deroule: number): Image => {
    const image = { ...carte, points: carte.points.slice() };
    for (let y = haut; y < Math.round((SOL + BANDE) * k); y++) {
      for (let x = 0; x < droite; x++) {
        const p = (y * largeur + x) * 4;
        [5, 11, 34].forEach((c, n) => (image.points[p + n] = Math.round(image.points[p + n]! * (1 - ombre) + c * ombre)));
      }
    }
    bannieres.forEach((b, i) => {
      const rangees = b ? Math.round(b.hauteur * deroule) : 0;
      if (b && rangees > 0) poser(image, { ...b, hauteur: rangees }, Math.round(i * colonne), haut);
    });
    return image;
  };

  /* Chacun, de deux pixels par case jusqu'au plus grand qui tienne : il grandit sans jamais devenir flou. */
  const libre = { w: rois.length > 1 ? colonne * 0.94 : droite * 0.7, h: sol - haut - 84 * k };
  const petit = Math.max(1, Math.round((2 * largeur) / 1_100));
  const tailles = rois.map((r) => {
    const vus: Personnage[] = [];
    let parCase = petit;
    for (; parCase <= 8; parCase++) {
      const p = personnage(r.id, gaulois, familiers, parCase)!;
      if (vus.length > 0 && (p.hauteur > libre.h || p.largeur > libre.w)) break;
      vus.push(p);
    }
    return { vus, clos: personnage(r.id, gaulois, familiers, parCase - 1, true) };
  });

  /* La bande : la même matière que les lignes du panneau. */
  const score = utilite === null ? 0 : Math.max(fonts.width(fmtInt(utilite), "title", 72), fonts.width("d'utilité", "strong", 28));
  const nom = fitted(rois.map((r) => r.name).join(" et "), "title", 84, 34, bord - 130 - score, fonts.width);
  const bande = await calque(
    `<rect y="${SOL - 4}" width="${bord}" height="4" fill="${NUIT}"/><rect y="${SOL}" width="${bord}" height="${BANDE}" fill="${LIGNE}"/>${onglet(0, SOL, BANDE, rois[0]!.couleur, 20)}` +
      fonts.paths({ font: "title", ...nom, x: 52, y: SOL + BANDE / 2 + nom.size * 0.35, color: BLANC }) +
      (utilite === null ? "" : fonts.paths({ font: "title", text: fmtInt(utilite), x: bord - 34, y: SOL + 68, size: 72, color: BLANC, anchor: "end" }) + fonts.paths({ font: "strong", text: "d'utilité", x: bord - 34, y: SOL + 104, size: 28, color: CLAIR, anchor: "end" })),
  );
  const pluie = pluieDePapiers(droite, haut, sol, milieux);

  const images: ImageDuGif[] = [];
  const garder = async (image: Image, ms: number) => images.push({ png: await sharp(image.points, { raw: { width: largeur, height: hauteur, channels: 4 } }).removeAlpha().png({ compressionLevel: 1 }).toBuffer(), ms });

  for (let i = 1; i <= VOL; i++) {
    const image = fond(0.64 * Math.min(1, i / 5), doux(i / VOL));
    rois.forEach((r, n) => {
      const t = r.depart ? doux(i / VOL) : 1;
      const { vus } = tailles[n]!;
      const lui = vus[Math.round((vus.length - 1) * t)]!;
      const [bx, by] = [milieux[n]!, (SOL + 4) * k];
      const [x, y] = r.depart ? [r.depart.x * k + (bx - r.depart.x * k) * t, r.depart.y * k + (by - r.depart.y * k) * t - Math.sin(Math.PI * t) * 27] : [bx, by];
      poser(image, lui, x - lui.axe, y - lui.hauteur);
    });
    await garder(image, 80);
  }

  /* Arrivé : rien ne bouge plus que les papiers et ses yeux. */
  const scene = fond(0.64, 1);
  const arrivee = (o: { bande?: number; pluie?: number; clos?: boolean }) => {
    const image = { ...scene, points: scene.points.slice() };
    if (o.pluie !== undefined) pluie(image, o.pluie, false);
    poser(image, bande, 0, 0, o.bande ?? 1);
    tailles.forEach(({ vus, clos }, n) => {
      const lui = (o.clos && clos) || vus.at(-1)!;
      poser(image, lui, milieux[n]! - lui.axe, (SOL + 4) * k - lui.hauteur);
    });
    if (o.pluie !== undefined) pluie(image, o.pluie, true);
    return image;
  };
  await garder(arrivee({ bande: 0.5 }), 100);
  await garder(arrivee({}), 100);
  for (let t = 1; t <= PLUIE; t++) await garder(arrivee({ pluie: t, clos: CLIGNE_SOUS_LA_PLUIE.has(t) }), 90);
  await garder(arrivee({}), 1_100);
  if (tailles.some((t) => t.clos)) await garder(arrivee({ clos: true }), MS_YEUX_CLOS);
  await garder(arrivee({}), 1_400);
  return images;
}
