/**
 * Le GIF du salut du salon général (27 décembre 2026, demande du pilote : « améliorer l'image, le mettre en gif style »,
 * maquette validée). Un paysage animé du jeu en plein fond, de jour ou de nuit (`ambianceDe`), l'en-tête de l'image d'avant,
 * deux panneaux animés, et cinq Gaulois de membres en grand, dans leur tenue du moment avec leur familier : chacun son tour
 * lève les bras, saute et dit un mot d'accueil différent.
 *
 * Deux panneaux : « Viens sur le site », au bord bleu blanc rouge qui tourne, sa porte qui s'ouvre et sa flèche vers le
 * bouton ; « Viens en vocal », son feu qui danse et ses braises. Rien ne clignote. La première vue dit déjà tout : c'est elle
 * que montre Discord à qui a coupé les GIF.
 *
 * Dessiné vue par vue avec sharp, sans navigateur. L'image fixe d'avant (`arrivees-general-image.ts`) reste le secours.
 */
import sharp, { type OverlayOptions } from "sharp";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";
import { ECHELLE_DU_GAULOIS, poseSurLaCarte } from "./carte-familier-pose";
import { calqueDuFamilier, empiler, gauloisEtSonFamilier, type Ensemble } from "./gaulois-et-familier";
import { pixelsDuDessin, type DessinPose } from "./achats-image";
import type { Ambiance, GeneralTip } from "./arrivees-general";
import { enTeteSvg, GENERAL_GAULOIS_MAX, GENERAL_HEIGHT, GENERAL_WIDTH, photoDuNouveau, pseudoOf } from "./arrivees-general-image";
import type { WarriorAssets } from "./arrivees-image";
import { flammeQuiDanse, VUES_DE_LA_FLAMME } from "./flamme-serie";
import { casesDuGaulois, GAULOIS_HAUTEUR, lireTenue, type Tenue } from "./gaulois";
import { fitted, type CardText, type GazetteFonts, type Measure } from "./gazette-image";
import { dessinsDuGaulois, imageDeLaPose, MARGES, MILIEU_DU_GAULOIS, POSE_DE_REPOS, type DessinsDuGaulois } from "./jeu/gestes-armes";
import { paysageEnCases } from "./paysage-cases";

const W = GENERAL_WIDTH;
const H = GENERAL_HEIGHT;

/** Trente vues de 120 millisecondes : la flamme y fait cinq tours justes, et chaque Gaulois a six vues pour lui. */
export const GIF_DU_SALUT = { vues: 5 * VUES_DE_LA_FLAMME, ms: 120 } as const;
const VUES = GIF_DU_SALUT.vues;
const DUREE = VUES * GIF_DU_SALUT.ms;
/** Les vues d'un Gaulois : cinq qui bougent, puis une pause. */
const VUES_PAR_GAULOIS = 6;
/** Les dernières vues du paysage se fondent dans celles d'avant la première : la boucle ne saute pas. */
const FONDU = 6;

export interface GauloisDuGif {
  nom: string;
  tenue: Tenue;
  /** L'identifiant de son familier, ou `null`. */
  familier: string | null;
}

export interface SalutAnime {
  /** Le nom tel qu'il se dessine : voir `drawnName` (`arrivees.ts`). */
  name: string;
  tips: readonly GeneralTip[];
  ambiance: Ambiance;
  gaulois: readonly GauloisDuGif[];
  /** Un mot par Gaulois (`motsDAccueil`). */
  mots: readonly string[];
}

const NUIT = "#050B22";
const CREME = "#F6E8C8";
const ENCRE = "#2B1A0C";

/* ---------- Les panneaux ---------- */

export const PANNEAU = { width: 384, height: 158, y: 246, gauche: 206, droite: 610 } as const;
const P = PANNEAU;
/** Le texte, à droite de l'icône : son départ et sa largeur. */
export const TEXTE_DU_PANNEAU = { x: 106, width: P.width - 122 } as const;

export interface LignesDuPanneau {
  titre: { text: string; size: number };
  lignes: { text: string; size: number }[];
}

/** Le titre et la phrase, coupée en deux lignes au plus. Un test vérifie que rien n'est coupé ni réduit sous 23 pixels. */
export function lignesDuPanneau(tip: GeneralTip, measure: Measure): LignesDuPanneau {
  const { width } = TEXTE_DU_PANNEAU;
  const mots = tip.texte.split(" ");
  let k = mots.length;
  while (k > 1 && measure(mots.slice(0, k).join(" "), "body", 26) > width) k--;
  const lignes = [mots.slice(0, k).join(" "), mots.slice(k).join(" ")].filter((l) => l !== "");
  return { titre: fitted(tip.titre, "strong", 33, 23, width, measure), lignes: lignes.map((l) => fitted(l, "body", 26, 23, width, measure)) };
}

const svg = (corps: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${corps}</svg>`;
const carre = (x: number, y: number, w: number, h: number, fill: string, opacite = 1): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${opacite < 1 ? ` fill-opacity="${opacite.toFixed(2)}"` : ""}/>`;

function panneauFixe(x: number, fond: string, textes: LignesDuPanneau, paths: (t: CardText) => string): string {
  const tx = x + TEXTE_DU_PANNEAU.x;
  return (
    `<g shape-rendering="crispEdges">${carre(x + 4, P.y + 8, P.width, P.height, "#000000", 0.45)}${carre(x, P.y, P.width, P.height, "#2A190C")}${carre(x + 11, P.y + 11, P.width - 22, P.height - 22, fond)}${carre(x + 11, P.y + 11, P.width - 22, 5, "#ffffff", 0.16)}</g>` +
    paths({ ...textes.titre, x: tx, y: P.y + 56, font: "strong", color: "#FFFFFF" }) +
    textes.lignes.map((l, i) => paths({ ...l, x: tx, y: P.y + 93 + i * 33, font: "body", color: "#E6ECFF" })).join("")
  );
}

/** Le bord du panneau : trois couleurs qui en font le tour, d'un motif par boucle. */
function bordTricolore(x: number, vue: number): string {
  const tour = 2 * (P.width - 17 + (P.height - 17));
  const trait = tour / 24;
  return ["#0A2FA8", "#FFFFFF", "#FF1A2E"]
    .map((c, i) => `<rect x="${x + 8.5}" y="${P.y + 8.5}" width="${P.width - 17}" height="${P.height - 17}" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="${trait} ${2 * trait}" stroke-dashoffset="${(-trait * (i + (3 * vue) / VUES)).toFixed(2)}"/>`)
    .join("");
}

/** Combien de cases la porte laisse voir, de 0 (fermée) à 6 (ouverte). */
export function ouvertureDeLaPorte(vue: number): number {
  if (vue < 6 || vue >= 28) return 0;
  if (vue < 12) return vue - 5;
  return vue < 22 ? 6 : 28 - vue;
}

/** La porte de la palissade, en cases de 5 pixels : son battant se replie sur la lumière du village. */
function porteQuiSOuvre(x: number, y: number, vue: number): string {
  const c = 5;
  const libre = ouvertureDeLaPorte(vue);
  const pieu = (i: number, haut: number) => carre(x + i * c, y + haut * c, c, (13 - haut) * c, i % 2 === 0 ? "#ffffff" : "#CFE0FF");
  return (
    `<g shape-rendering="crispEdges">${pieu(0, 2)}${pieu(1, 1)}${pieu(11, 1)}${pieu(12, 2)}${carre(x + 2 * c, y + c, 9 * c, 2 * c, "#ffffff")}` +
    carre(x + 2 * c, y + 3 * c, 9 * c, 10 * c, "#FFC84A") +
    carre(x + 4 * c, y + 6 * c, 5 * c, 7 * c, "#FFE9A8") +
    carre(x + 2 * c, y + 3 * c, (9 - libre) * c, 10 * c, "#7FB0FF") +
    carre(x + (10 - libre) * c, y + 3 * c, c, 10 * c, "#4F86EE") +
    (libre < 4 ? carre(x + (8 - libre) * c, y + 8 * c, c, c, "#ffffff") : "") +
    `</g>`
  );
}

/** La flèche vers le bouton, sous l'image : elle descend et remonte doucement. */
function fleche(x: number, y: number, vue: number): string {
  const dy = [0, 1, 3, 5, 6, 6, 5, 3, 1, 0][vue % 10]!;
  const c = 5;
  return `<g shape-rendering="crispEdges">${carre(x + 2 * c, y + dy, c, 3 * c, "#ffffff")}${[5, 3, 1].map((l, i) => carre(x + ((5 - l) / 2) * c, y + dy + (3 + i) * c, l * c, c, "#ffffff")).join("")}</g>`;
}

/** Les braises du feu : le décalage dans la boucle, la place et la couleur de chacune. */
const BRAISES = [
  { d: 0, x: 20, c: "#FFC61A" },
  { d: 5, x: 44, c: "#FF9A3C" },
  { d: 10, x: 31, c: "#FFF1A8" },
] as const;

/** Le feu de camp : ses bûches, sa flamme (celle des séries du site) et trois braises qui montent. */
function feuQuiDanse(x: number, y: number, vue: number): string {
  const f = flammeQuiDanse(vue);
  const c = 5;
  let flamme = "";
  f.cases.forEach((couleur, i) => {
    if (couleur) flamme += carre(x + 5 + (i % f.largeur) * c, y + Math.floor(i / f.largeur) * c, c, c, couleur);
  });
  const pied = y + f.hauteur * c;
  const braises = BRAISES.map((b) => {
    const pas = (vue + b.d) % 15;
    return pas > 9 ? "" : carre(x + b.x + (pas % 4 < 2 ? 0 : 3), y + 8 - pas * 4, 4, 4, b.c, 1 - pas / 10);
  }).join("");
  return `<g shape-rendering="crispEdges">${carre(x - 1, pied - 4, 67, 6, "#7B4F2C")}${carre(x + 6, pied + 2, 53, 5, "#4B2E18")}${flamme}${braises}</g>`;
}

/** Le bord du panneau du feu : sa lueur respire, une fois par boucle. */
function bordDeBraise(x: number, vue: number): string {
  const force = 0.72 + 0.28 * Math.cos((2 * Math.PI * vue) / VUES);
  return `<rect x="${x + 8.5}" y="${P.y + 8.5}" width="${P.width - 17}" height="${P.height - 17}" fill="none" stroke="#FF9A3C" stroke-width="5" stroke-opacity="${force.toFixed(3)}"/>`;
}

/* ---------- Les Gaulois ---------- */

const SOL = 748;
/** Pixels par case des Gaulois, tous à la même taille : trois dès que l'un d'eux est monté, pour que sa tête reste sous les pseudos. */
const ECHELLE = 4;
const ECHELLE_MONTEE = 3;
const ECART = 224;
/** Un familier s'arrête sous les pseudos. */
const FAMILIER_HAUT_MAX = 262;
/** Un familier à côté est un peu resserré : les Gaulois sont côte à côte. */
const RESSERRE = 0.86;
/** Le Gaulois est-il au-dessus de son familier, monté ou debout sur lui ? Ils font alors un seul dessin. */
const perche = (id: string | null): boolean => {
  const familier = id ? familierDe(id) : null;
  const pose = familier ? poseSurLaCarte(familier) : null;
  return pose !== null && (pose.monture || pose.sol > 0);
};
const PSEUDO = { y: 474, size: 25, width: 196 } as const;
const BULLE = { y: 410, height: 38, size: 26 } as const;

/** Le milieu de chaque Gaulois, côte à côte et centrés. */
export const axesDesGaulois = (combien: number): number[] => Array.from({ length: combien }, (_, i) => W / 2 + (i - (combien - 1) / 2) * ECART);

/** Celui qui salue à cette vue, et où il en est de son saut ; `null` pendant une pause ou sans Gaulois. */
export function quiSalue(vue: number, combien: number): { rang: number; pas: number } | null {
  const rang = Math.floor(vue / VUES_PAR_GAULOIS);
  const pas = vue % VUES_PAR_GAULOIS;
  return rang < combien && pas < 5 ? { rang, pas } : null;
}

interface Pret {
  pseudo: { text: string; size: number };
  dessins: DessinsDuGaulois;
  compagnie: Compagnie | null;
  echelle: number;
}

/** Un dessin en cases, agrandi sans lissage, rogné à l'image. */
async function poser(d: DessinPose["decor"], left: number, top: number, echelle: number): Promise<OverlayOptions | null> {
  const { data, width, height } = pixelsDuDessin({ decor: d, x: 0, y: 0, echelle });
  const [x0, y0] = [Math.max(0, -left), Math.max(0, -top)];
  const [w, h] = [Math.min(width, W - left) - x0, Math.min(height, H - top) - y0];
  if (w <= 0 || h <= 0) return null;
  const input = await sharp(data, { raw: { width, height, channels: 4 } }).extract({ left: x0, top: y0, width: w, height: h }).raw().toBuffer();
  return { input, raw: { width: w, height: h, channels: 4 }, left: left + x0, top: top + y0 };
}

interface Compagnie {
  /** Le familier seul, ou le Gaulois et lui en un seul dessin quand il le monte. */
  dessin: OverlayOptions | null;
  /** Le même, un peu plus haut à chaque pas du saut : la monture saute avec son cavalier. */
  sauts: (OverlayOptions | null)[] | null;
  devant: boolean;
  /** De combien le Gaulois se pousse à droite, en pixels. */
  decale: number;
}

/**
 * Le familier d'un Gaulois, à la taille et à la place qu'il a sur la carte du membre (`carte-familier-pose.ts`), un peu
 * resserré ; rien ne monte jusqu'aux pseudos. S'il est monté dessus, ils font un seul dessin.
 */
async function compagnieDe(id: string | null, tenue: Tenue, axe: number, echelle: number): Promise<Compagnie | null> {
  const familier = id ? familierDe(id) : null;
  const debout = casesDuGaulois(tenue);
  const pose = familier ? poseSurLaCarte(familier) : null;
  if (!familier || !pose) return null;
  const parCase = echelle / ECHELLE_DU_GAULOIS;
  if (perche(id)) {
    const e = gauloisEtSonFamilier(debout, familier, parCase);
    if (!e) return null;
    const a = (saut: number) => calquePose(e, axe + pose.decale * parCase - e.axe, SOL - saut * echelle);
    return { dessin: await a(0), sauts: await Promise.all(SAUT.map((s) => a(-s))), devant: false, decale: 0 };
  }
  const essai = calqueDuFamilier(familier, pose, 1);
  if (!essai) return null;
  const reduit = Math.min(parCase * RESSERRE, FAMILIER_HAUT_MAX / (essai.bas + essai.hauteur));
  const calque = calqueDuFamilier(familier, pose, reduit)!;
  const e = empiler([calque]);
  return { dessin: await calquePose(e, axe - e.axe, SOL), sauts: null, devant: !pose.derriere, decale: Math.round(pose.decale * parCase * RESSERRE) };
}

/** Un dessin déjà en pixels, son bas sur le sol, rogné à l'image. */
async function calquePose({ points, largeur, hauteur }: Ensemble, x: number, sol: number): Promise<OverlayOptions | null> {
  const left = Math.round(x);
  const [x0, w] = [Math.max(0, -left), Math.min(largeur, W - left)];
  if (w - x0 <= 0) return null;
  const input = await sharp(points, { raw: { width: largeur, height: hauteur, channels: 4 } }).extract({ left: x0, top: 0, width: w - x0, height: hauteur }).raw().toBuffer();
  return { input, raw: { width: w - x0, height: hauteur, channels: 4 }, left: left + x0, top: sol - hauteur };
}

/** Un Gaulois dont le pseudo ne s'écrit pas, ou dont la tenue ne se lit pas, n'est pas posé. */
async function preparer(gaulois: readonly GauloisDuGif[], fonts: GazetteFonts): Promise<Pret[]> {
  const lisibles = gaulois
    .flatMap((g) => {
      const pseudo = pseudoOf(g.nom, (char) => fonts.draws(char, "strong"));
      if (!pseudo) return [];
      try {
        const tenue = lireTenue(g.tenue);
        return tenue ? [{ pseudo: fitted(pseudo, "strong", PSEUDO.size, 21, PSEUDO.width, fonts.width), dessins: dessinsDuGaulois(tenue), tenue, id: g.familier }] : [];
      } catch {
        return [];
      }
    })
    .slice(0, GENERAL_GAULOIS_MAX);
  const axes = axesDesGaulois(lisibles.length);
  const echelle = lisibles.some((g) => perche(g.id)) ? ECHELLE_MONTEE : ECHELLE;
  return Promise.all(lisibles.map(async ({ pseudo, dessins, tenue, id }, i) => ({ pseudo, dessins, echelle, compagnie: await compagnieDe(id, tenue, axes[i]!, echelle).catch(() => null) })));
}

const SAUT = [-1, -4, -5, -3, 0] as const;

function gauloisPose(g: Pret, i: number, axe: number, vue: number, combien: number): Promise<OverlayOptions | null> {
  const salue = quiSalue(vue, combien);
  const actif = salue?.rang === i ? salue : null;
  // En selle, il ne fait qu'un avec sa monture : elle saute quand il salue.
  if (g.compagnie?.sauts) return Promise.resolve(actif ? (g.compagnie.sauts[actif.pas] ?? null) : g.compagnie.dessin);
  // Au repos, il respire : la tête descend d'une case, chacun à son moment.
  const souffle = !actif && (vue + i * 4) % 15 >= 8 ? 1 : 0;
  const image = imageDeLaPose(g.dessins, { ...POSE_DE_REPOS, saut: actif ? SAUT[actif.pas]! : 0, bras: actif ? "garde" : "repos", tete: { x: 0, y: souffle } });
  return poser(image, Math.round(axe + (g.compagnie?.decale ?? 0) - MILIEU_DU_GAULOIS * g.echelle), SOL - (MARGES.haut + GAULOIS_HAUTEUR) * g.echelle, g.echelle);
}

/* ---------- Le GIF ---------- */

/** Le voile marine derrière l'en-tête : plus dense de jour, pour que le nom et le titre se lisent. */
function voile(nuit: boolean): string {
  const [haut, milieu] = nuit ? [0.82, 0.55] : [0.94, 0.8];
  return `<defs><linearGradient id="v" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${NUIT}" stop-opacity="${haut}"/><stop offset=".72" stop-color="${NUIT}" stop-opacity="${milieu}"/><stop offset="1" stop-color="${NUIT}" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="290" fill="url(#v)"/>`;
}

/** Dessine le GIF. `avatar` : la photo de profil telle que Discord la donne, ou `null` pour l'initiale du nom. */
export async function renderSalutGif(salut: SalutAnime, fonts: GazetteFonts, warrior: WarriorAssets, avatar: Buffer | null, root: string): Promise<Buffer> {
  const paths = (t: CardText) => fonts.paths(t);
  const [rejoindre, vocal] = salut.tips;
  if (!rejoindre || !vocal) throw new Error("salut : il faut deux conseils");
  const assets = { ...(await warrior.load()), avatar: await photoDuNouveau(avatar) };
  const crowd = await preparer(salut.gaulois, fonts);
  const axes = axesDesGaulois(crowd.length);
  const calque = (corps: string): OverlayOptions => ({ input: Buffer.from(svg(corps)), left: 0, top: 0 });

  // Ce qui ne bouge pas, assemblé une seule fois.
  const fixe = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      calque(voile(salut.ambiance.nuit)),
      { input: Buffer.from(enTeteSvg(salut.name, fonts, assets)), left: 0, top: 0 },
      calque(
        panneauFixe(P.gauche, "#0B5FFF", lignesDuPanneau(rejoindre, fonts.width), paths) +
          panneauFixe(P.droite, "#9B1B33", lignesDuPanneau(vocal, fonts.width), paths) +
          axes.map((x, i) => `<ellipse cx="${x + (crowd[i]?.compagnie?.decale ?? 0)}" cy="${SOL}" rx="66" ry="10" fill="#000" fill-opacity=".5"/>`).join(""),
      ),
    ])
    .raw()
    .toBuffer();

  // Le paysage, en cases de cinq pixels. Un peu plus haut que l'image : son horizon descend sous les panneaux.
  const taille = { largeur: W / 5, hauteur: 176 };
  const paysage = paysageEnCases(root, salut.ambiance.lieu, { ...taille, nuit: salut.ambiance.nuit, boucle: DUREE });
  const depart = 6 * DUREE;
  const fond = (vue: number): Buffer => {
    const a = paysage(depart + vue * GIF_DU_SALUT.ms);
    const k = (vue - (VUES - FONDU - 1)) / (FONDU + 1);
    if (k <= 0) return a;
    const b = paysage(depart + (vue - VUES) * GIF_DU_SALUT.ms);
    return Buffer.from(a.map((v, i) => Math.round(v * (1 - k) + b[i]! * k)));
  };

  const familiers = (devant: boolean) => crowd.flatMap(({ compagnie: c }) => (c?.dessin && !c.sauts && c.devant === devant ? [c.dessin] : []));
  const vues: Buffer[] = [];
  for (let vue = 0; vue < VUES; vue++) {
    const debout = await Promise.all(crowd.map((g, i) => gauloisPose(g, i, axes[i]!, vue, crowd.length)));
    const salue = quiSalue(vue, crowd.length);
    const noms = crowd
      .map(({ pseudo }, i) => {
        const large = Math.round(fonts.width(pseudo.text, "strong", pseudo.size)) + 24;
        return carre(axes[i]! - large / 2, PSEUDO.y - 25, large, 34, NUIT, 0.72) + paths({ ...pseudo, x: axes[i]!, y: PSEUDO.y, font: "strong", color: salue?.rang === i ? "#FFFFFF" : "#C9D4F5", anchor: "middle" });
      })
      .join("");
    const mot = salue ? salut.mots[salue.rang] : undefined;
    let bulle = "";
    if (salue && mot) {
      const large = Math.round(fonts.width(mot, "strong", BULLE.size)) + 36;
      const x = Math.max(8, Math.min(W - large - 8, Math.round(axes[salue.rang]! - large / 2)));
      bulle = carre(x, BULLE.y, large, BULLE.height, CREME) + paths({ text: mot, x: x + large / 2, y: BULLE.y + 28, size: BULLE.size, font: "strong", color: ENCRE, anchor: "middle" });
    }
    const anime =
      bordTricolore(P.gauche, vue) + porteQuiSOuvre(P.gauche + 26, P.y + 46, vue) + fleche(P.gauche + P.width - 46, P.y + 104, vue) + bordDeBraise(P.droite, vue) + feuQuiDanse(P.droite + 26, P.y + 44, vue);
    const dessous = await sharp(fond(vue), { raw: { width: taille.largeur, height: taille.hauteur, channels: 4 } })
      .extract({ left: 0, top: 0, width: taille.largeur, height: H / 5 })
      .resize(W, H, { kernel: "nearest" })
      .raw()
      .toBuffer();
    vues.push(
      await sharp(dessous, { raw: { width: W, height: H, channels: 4 } })
        .composite([
          { input: fixe, raw: { width: W, height: H, channels: 4 }, left: 0, top: 0 },
          ...familiers(false),
          ...debout.filter((o) => o !== null),
          ...familiers(true),
          calque(anime + noms + bulle),
        ])
        .removeAlpha()
        .png({ compressionLevel: 1 })
        .toBuffer(),
    );
  }
  return sharp(vues, { join: { animated: true } }).gif({ delay: vues.map(() => GIF_DU_SALUT.ms), loop: 0, effort: 5, colours: 160, dither: 0.3, interFrameMaxError: 4 }).toBuffer();
}
