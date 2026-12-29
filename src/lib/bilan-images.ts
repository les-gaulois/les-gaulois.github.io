/**
 * Les images de /bilan, le bilan du serveur Discord (docs/direction/21-2-le-bilan-du-serveur.md) : maquette validée par le
 * pilote le 29 décembre 2026. Une image animée, quatre huttes dans les blés, chacune gardée par un Gaulois, et une loupe qui
 * va de l'une à l'autre ; puis une image par sujet, à sa couleur, avec le même Gaulois en grand.
 *
 * Aucun chiffre n'est dessiné ici : le site n'en connaît aucun, et ces images sont publiques. Chaque GIF porte le tracé des
 * chiffres et leur place ; la fonction `code-discord` les y écrit pour qui demande le bilan (`bilan-gif.ts`). Les Gaulois sont
 * des exemples sans nom : aucun n'est celui d'un membre.
 */
import sharp, { type OverlayOptions } from "sharp";
import { ecrireGif, rangerTrace, TRANSPARENT, type Place, type Police, type Trace, type Trousse, type VueDeGif } from "../../supabase/functions/code-discord/bilan-gif.ts";
import { NOMS_DES_SUJETS, SUJETS, type Sujet } from "../../supabase/functions/code-discord/bilan.ts";
import { pixelsDuDessin, type DessinPose } from "./achats-image";
import { GAULOIS_HAUTEUR, TENUE_DE_DEPART, type Tenue } from "./gaulois";
import { GazetteFonts, logoLayer, promptParts, type CardText } from "./gazette-image";
import { grandeIcone, type NomDeGrandeIcone } from "./jeu/icones";
import { dessinsDuGaulois, imageDeLaPose, MARGES, MILIEU_DU_GAULOIS, POSE_DE_REPOS } from "./jeu/gestes-armes";
import { paysageEnCases, type Paysage } from "./paysage-cases";

/** Douze pour sept, comme le panneau des rôles : la forme la plus large que Discord montre sans la réduire. */
export const GIF_DU_BILAN = { largeur: 1200, hauteur: 700, ms: 100, parHutte: 12 } as const;
const { largeur: W, hauteur: H, ms: MS, parHutte: PAR } = GIF_DU_BILAN;
const VUES = PAR * SUJETS.length;
const DUREE = VUES * MS;
/** Les dernières vues du paysage se fondent dans celles d'avant la première : la boucle ne saute pas. */
const FONDU = 8;
/** La loupe reste sur sa hutte, puis voyage pendant les dernières vues de son tour. */
const VOYAGE = 4;
const SOL = 640;

const nu = { ...TENUE_DE_DEPART };

interface Hutte { cle: Sujet; mur: string; clair: string; ombre: string; icone: NomDeGrandeIcone | "bulles"; tenue: Tenue; paysage: Paysage }
const HUTTES: Hutte[] = [
  { cle: "securite", mur: "#C41F38", clair: "#EE4A5E", ombre: "#6E0C1E", icone: "rayon-arme", paysage: "p3-falaises", tenue: { ...nu, tete: "casque", haut: "maillot-clan", bas: "braies-carreaux", pieds: "bottes-ecarlates", arme: "bouclier-bois" } },
  { cle: "salons", mur: "#1D5FD8", clair: "#4C8BF8", ombre: "#0E2A80", icone: "bulles", paysage: "p8-lac", tenue: { ...nu, teinte_cheveux: "brun", tete: "dragon-fete", haut: "tunique-etoilee", bas: "pantalon-bouffant", pieds: "bottes-ressorts", arme: "carnyx" } },
  { cle: "roles", mur: "#7A35C9", clair: "#A562F0", ombre: "#3D1470", icone: "rayon-tete", paysage: "p4-sommets", tenue: { ...nu, teinte_cheveux: "noir", cheveux: "crete", haut: "tunique-fete", bas: "braies-flammes", pieds: "bottes-plumes", arme: "epee" } },
  { cle: "arrivee", mur: "#168740", clair: "#36B565", ombre: "#0B4A22", icone: "rayon-pieds", paysage: "p2-foret", tenue: { ...nu, teinte_cheveux: "blond", tete: "nid-oiseau", haut: "deguisement-ours", bas: "braies-loup", pieds: "pantoufles-lapin", arme: "aucune" } },
];

const axe = (i: number): number => 150 + i * 300;
const FENETRE = { dx: -42, y: 516 } as const;

const r = (x: number, y: number, w: number, h: number, c: string, o = 1): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity="${o}"/>`;
const net = (s: string): string => `<g shape-rendering="crispEdges">${s}</g>`;
const calque = (s: string): OverlayOptions => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${s}</svg>`), left: 0, top: 0 });

/* ---------- Les dessins ---------- */

/** Deux bulles de discussion, sur 24 cases. */
function bulles(): string {
  const q = (x: number, y: number, w: number, h: number, c: string) => r(x, y, w, h, c);
  const b = (x: number, y: number, w: number, h: number, c: string, o: string) => q(x + 1, y, w - 2, h, "#1E0F08") + q(x, y + 1, w, h - 2, "#1E0F08") + q(x + 1, y + 1, w - 2, h - 2, c) + q(x + 1, y + h - 2, w - 2, 1, o);
  return b(7, 9, 16, 11, "#FFC93C", "#C98A12") + q(17, 19, 4, 3, "#1E0F08") + q(18, 18, 2, 3, "#FFC93C") + b(1, 2, 17, 12, "#FFFFFF", "#B9C6E4") + q(4, 13, 4, 4, "#1E0F08") + q(5, 12, 2, 4, "#FFFFFF") + q(5, 7, 2, 2, "#1D5FD8") + q(9, 7, 2, 2, "#1D5FD8") + q(13, 7, 2, 2, "#1D5FD8");
}

async function icone(nom: NomDeGrandeIcone | "bulles", cx: number, cy: number, cote: number): Promise<OverlayOptions> {
  const place = { left: Math.round(cx - cote / 2), top: Math.round(cy - cote / 2) };
  if (nom === "bulles") return { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cote}" height="${cote}" viewBox="0 0 24 24" shape-rendering="crispEdges">${bulles()}</svg>`), ...place };
  const p = grandeIcone(nom);
  return { input: await sharp(Buffer.from(p.data), { raw: { width: p.width, height: p.height, channels: 4 } }).resize(cote, cote, { kernel: "nearest" }).png().toBuffer(), ...place };
}

/** Un dessin en cases, agrandi sans lissage, rogné à l'image. */
async function poser(decor: DessinPose["decor"], left: number, top: number, e: number): Promise<OverlayOptions> {
  const { data, width, height } = pixelsDuDessin({ decor, x: 0, y: 0, echelle: e });
  const [x0, y0] = [Math.max(0, -left), Math.max(0, -top)];
  const [w, h] = [Math.min(width, W - left) - x0, Math.min(height, H - top) - y0];
  return { input: await sharp(data, { raw: { width, height, channels: 4 } }).extract({ left: x0, top: y0, width: w, height: h }).png().toBuffer(), left: left + x0, top: top + y0 };
}
/** Une hutte : toit de chaume en marches, murs peints, une fenêtre pour le chiffre. */
function hutte(i: number, actif: boolean): string {
  const h = HUTTES[i]!, x = axe(i), c = 6, haut = 262;
  let s = r(x - 126, 640, 252, 12, "#000", 0.4) + r(x - 114, 400, 228, 242, "#1E0F08") + r(x - 108, 400, 216, 236, actif ? h.clair : h.mur) + r(x + 78, 400, 30, 236, h.ombre, 0.55);
  for (const px of [-108, 96]) s += r(x + px, 400, 12, 236, "#6E3B17") + r(x + px, 400, 4, 236, "#A8642C");
  s += r(x - 108, 624, 216, 12, "#8B8478") + r(x - 108, 624, 216, 4, "#C6BFAF");
  const rangs = 25;
  for (let k = 0; k < rangs; k++) {
    const l = 30 + Math.round((k * 112) / rangs / c) * c, y = haut + k * c;
    s += r(x - l - 6, y, 2 * l + 12, c, "#1E0F08") + r(x - l, y, 2 * l, c, k % 5 === 4 ? "#B57C1C" : "#E8B64A") + r(x - l, y, Math.round(l / 2 / c) * c, c, "#FFDF85", k % 5 === 4 ? 0.25 : 0.7) + r(x + l - 24, y, 24, c, "#8A5A1C", 0.6);
  }
  s += r(x - 142, 412, 284, 12, "#1E0F08") + r(x - 136, 412, 272, 6, "#B57C1C") + r(x - 36, haut - 6, 72, 6, "#1E0F08");
  // la fenêtre
  s += r(x - 98, 446, 112, 136, "#1E0F08") + r(x - 92, 452, 100, 124, actif ? "#FFF3B8" : "#FFD868") + r(x - 92, 452, 100, 10, "#fff", 0.5) + r(x - 104, 582, 124, 10, "#6E3B17");
  return net(s);
}

function loupe(cx: number, cy: number): string {
  return `<g><path d="M${cx + 62} ${cy + 62}l74 74" stroke="#1E0F08" stroke-width="40" stroke-linecap="square"/><path d="M${cx + 62} ${cy + 62}l72 72" stroke="#A8642C" stroke-width="26" stroke-linecap="square"/><path d="M${cx + 60} ${cy + 54}l72 72" stroke="#E5A561" stroke-width="7"/><circle cx="${cx}" cy="${cy}" r="96" fill="#1E0F08"/><circle cx="${cx}" cy="${cy}" r="90" fill="#F2C24B"/><circle cx="${cx}" cy="${cy}" r="76" fill="#1E0F08"/><circle cx="${cx}" cy="${cy}" r="71" fill="#EAF6FF"/><path d="M${cx - 54} ${cy - 16}a56 56 0 0 1 40 -40" stroke="#fff" stroke-width="12" fill="none"/></g>`;
}

const GAUCHE = 182;
/** Le coin uni où s'écrit le titre. */
export const TITRE_FIXE = { w: 850, h: 184 } as const;
/** L'invite, le filet du clan et le fondu sombre ; le titre s'écrit au moment du bilan. */
function enTete(fonts: GazetteFonts): string {
  const inv = promptParts("/bilan", GAUCHE, 48, 22, fonts.width);
  const nuit = "#1B0B16";
  const { w, h } = TITRE_FIXE;
  const fondu = (id: string, forme: string): string => `<${forme}><stop offset="0" stop-color="${nuit}"/><stop offset="1" stop-color="${nuit}" stop-opacity="0"/></${id}>`;
  return (
    `<defs><linearGradient id="v" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${nuit}" stop-opacity=".96"/><stop offset=".55" stop-color="${nuit}" stop-opacity=".78"/><stop offset="1" stop-color="${nuit}" stop-opacity="0"/></linearGradient>` +
    fondu("linearGradient", 'linearGradient id="droite" x1="0" x2="1"') + fondu("linearGradient", 'linearGradient id="bas" x1="0" x2="0" y1="0" y2="1"') + fondu("radialGradient", 'radialGradient id="coin" cx="0" cy="0" r="1"') +
    `</defs><rect width="${W}" height="280" fill="url(#v)"/>` +
    // Rien ne bouge derrière le titre : un nuage qui passe l'effacerait.
    `<rect width="${w}" height="${h}" fill="${nuit}"/><rect x="${w}" width="240" height="${h}" fill="url(#droite)"/><rect y="${h}" width="${w}" height="80" fill="url(#bas)"/><rect x="${w}" y="${h}" width="240" height="80" fill="url(#coin)"/>` +
    net(["#0B5FFF", "#FFFFFF", "#FF1A2E"].map((c, i) => r(GAUCHE + i * 33, 18, 30, 5, c)).join("") + inv.rects.map((q) => r(q.x, q.y, q.width, q.height, q.color)).join("")) +
    inv.texts.map((t) => fonts.paths(t)).join("")
  );
}

/** Le paysage, sur 240 cases pour 140, à l'instant voulu. */
const fondDe = (cases: Buffer): Promise<Buffer> =>
  sharp(cases, { raw: { width: W / 5, height: 150, channels: 4 } }).extract({ left: 0, top: 10, width: W / 5, height: H / 5 }).resize(W, H, { kernel: "nearest" }).png({ compressionLevel: 1 }).toBuffer();

/* ---------- Les tracés des chiffres ---------- */

const CHIFFRES = [..."0123456789"];
/** Le tracé d'un signe ou d'un bout de phrase. `plein` : des points pleins ou vides, sans bord adouci ; `cerne` : épaissi d'autant. */
async function tracer(fonts: GazetteFonts, text: string, size: number, font: CardText["font"], plein: boolean, cerne = 0): Promise<Trace> {
  const avance = fonts.width(text, font, size);
  const [w, h, ox, oy] = [Math.ceil(avance) + 40, Math.ceil(size * 1.5) + 40, 20, Math.ceil(size * 1.1) + 20];
  const autour = cerne === 0 ? [[0, 0]] : [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2]];
  const corps = autour.map(([dx, dy]) => fonts.paths({ text, x: ox + dx! * cerne, y: oy + dy! * cerne, size, font, color: "#FFFFFF" })).join("");
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${corps}</svg>`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const a = (x: number, y: number): number => (plein ? (data[(y * w + x) * 4 + 3]! >= 128 ? 15 : 0) : Math.round(data[(y * w + x) * 4 + 3]! / 17));
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y) > 0) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  if (x1 <= x0) return { w: 0, h: 0, dx: 0, dy: 0, avance, points: "" };
  const points = new Uint8Array((x1 - x0) * (y1 - y0));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) points[(y - y0) * (x1 - x0) + x - x0] = a(x, y);
  return { w: x1 - x0, h: y1 - y0, dx: x0 - ox, dy: y0 - oy, avance, points: rangerTrace(points) };
}
async function police(fonts: GazetteFonts, bouts: readonly string[], size: number, font: CardText["font"], plein: boolean, cerne = 0): Promise<Police> {
  return Object.fromEntries(await Promise.all(bouts.map(async (b) => [b, await tracer(fonts, b, size, font, plein, cerne)] as const)));
}
const couleur = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/* ---------- La palette ---------- */

/** Une palette de 255 couleurs : celles de `forcees`, puis les plus utiles des points donnés. */
async function paletteDe(points: Buffer, hauteur: number, forcees: readonly string[], dither: number): Promise<{ palette: Uint8Array; reduite: Buffer }> {
  const png = await sharp(points, { raw: { width: W, height: hauteur, channels: 3 } }).png({ palette: true, colours: 255 - forcees.length, dither, effort: 7 }).toBuffer();
  const reduite = await sharp(png).removeAlpha().raw().toBuffer();
  const vues = new Set<number>(forcees.map((c) => parseInt(c.slice(1), 16)));
  for (let i = 0; i < reduite.length; i += 3) vues.add((reduite[i]! << 16) | (reduite[i + 1]! << 8) | reduite[i + 2]!);
  const palette = new Uint8Array(768);
  [...vues].slice(0, TRANSPARENT).forEach((c, i) => palette.set([c >> 16, (c >> 8) & 255, c & 255], i * 3));
  return { palette, reduite };
}
/** Chaque point à sa couleur la plus proche. La même couleur donne toujours le même numéro : ce qui ne bouge pas ne change pas. */
function numeroter(palette: Uint8Array): (points: Buffer) => Uint8Array {
  const deja = new Map<number, number>();
  return (points) => {
    const n = new Uint8Array(points.length / 3);
    for (let i = 0; i < n.length; i++) {
      const [a, b, c] = [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
      const cle = (a << 16) | (b << 8) | c;
      let k = deja.get(cle);
      if (k === undefined) {
        let ecart = Infinity;
        k = 0;
        for (let q = 0; q < TRANSPARENT; q++) {
          const e = (palette[q * 3]! - a) ** 2 + (palette[q * 3 + 1]! - b) ** 2 + (palette[q * 3 + 2]! - c) ** 2;
          if (e < ecart) [ecart, k] = [e, q];
        }
        deja.set(cle, k);
      }
      n[i] = k;
    }
    return n;
  };
}

interface Zone { x: number; y: number; w: number; h: number }
/** Ce qui change d'une vue à la suivante ; `aRepeindre` : une zone repeinte même si rien n'y change, car un chiffre y est écrit. */
export function difference(avant: Uint8Array, apres: Uint8Array, largeur: number, duree: number, aRepeindre: Zone | null = null): VueDeGif {
  const hauteur = avant.length / largeur;
  const peint = new Uint8Array(apres.length).fill(TRANSPARENT);
  let [x0, y0, x1, y1] = [largeur, hauteur, 0, 0];
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const i = y * largeur + x;
      const force = aRepeindre !== null && x >= aRepeindre.x && x < aRepeindre.x + aRepeindre.w && y >= aRepeindre.y && y < aRepeindre.y + aRepeindre.h;
      if (avant[i] === apres[i] && !force) continue;
      peint[i] = apres[i]!;
      if (x < x0) x0 = x;
      if (x >= x1) x1 = x + 1;
      if (y < y0) y0 = y;
      y1 = y + 1;
    }
  }
  if (x1 <= x0) return { x: 0, y: 0, w: 1, h: 1, points: Uint8Array.from([TRANSPARENT]), duree };
  const points = new Uint8Array((x1 - x0) * (y1 - y0));
  for (let y = y0; y < y1; y++) points.set(peint.subarray(y * largeur + x0, y * largeur + x1), (y - y0) * (x1 - x0));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, points, duree };
}

/* ---------- Le bilan animé ---------- */

/** Où est la loupe à cette vue. Après la dernière hutte, elle sort à droite et revient par la gauche. */
export function placeDeLaLoupe(vue: number): { x: number; y: number } {
  const tour = Math.floor(vue / PAR);
  const part = Math.max(0, (vue % PAR) - (PAR - VOYAGE) + 1);
  const depart = axe(tour) + FENETRE.dx;
  if (part === 0) return { x: depart, y: FENETRE.y };
  if (tour === SUJETS.length - 1) return { x: [depart + 130, W + 110, -170, -20][part - 1]!, y: FENETRE.y - 20 };
  const p = part / (VOYAGE + 1);
  const u = p * p * (3 - 2 * p);
  return { x: Math.round(depart + 300 * u), y: Math.round(FENETRE.y - 40 * Math.sin(Math.PI * u)) };
}
const LOUPE = 100;

function trousseDuResume(polices: Trousse["polices"]): Trousse {
  const places: Record<string, Place> = {
    titre: { police: "titre", couleur: couleur("#FFFFFF"), x: GAUCHE, y: 124, centre: false },
    verifies: { police: "verifies", couleur: couleur("#FFD45A"), x: GAUCHE, y: 168, centre: false },
  };
  const premiere = [{ place: "titre", texte: "titre" }, { place: "verifies", texte: "verifies" }];
  const ajouts: Trousse["ajouts"] = [];
  HUTTES.forEach((h, i) => {
    const base = { couleur: couleur(h.mur), x: axe(i) + FENETRE.dx, centre: true };
    places[`fenetre-${h.cle}`] = { ...base, police: "fenetre", y: 556, serre: { police: "fenetre-serre", y: 540 } };
    places[`loupe-${h.cle}`] = { ...base, police: "loupe", y: 566, serre: { police: "loupe-serre", y: 552 } };
    // La loupe est déjà sur la première hutte ; les autres chiffres brillent à leur fenêtre.
    premiere.push({ place: `${i === 0 ? "loupe" : "fenetre"}-${h.cle}`, texte: h.cle });
    if (i > 0) ajouts.push({ apres: i * PAR, place: `loupe-${h.cle}`, texte: h.cle });
    // Le chiffre revient à la fenêtre dès que la loupe en est sortie.
    for (let v = (i + 1) * PAR - VOYAGE; v < (i + 1) * PAR; v++) {
      if (placeDeLaLoupe(v).x - LOUPE > axe(i) + 14) {
        ajouts.push({ apres: v, place: `fenetre-${h.cle}`, texte: h.cle });
        break;
      }
    }
  });
  return { polices, places, premiere, ajouts };
}

async function dessinerLeResume(root: string, fonts: GazetteFonts): Promise<Uint8Array<ArrayBuffer>> {
  const paysage = paysageEnCases(root, "p5-plaine", { largeur: W / 5, hauteur: 150, nuit: false, boucle: DUREE });
  const depart = 6 * DUREE;
  // Dessiné d'avance : le paysage se dessine une vue après l'autre.
  const fonds = Array.from({ length: VUES }, (_, v) => {
    const a = Buffer.from(paysage(depart + v * MS));
    const k = (v - (VUES - FONDU - 1)) / (FONDU + 1);
    if (k <= 0) return a;
    const b = paysage(depart + (v - VUES) * MS);
    return Buffer.from(a.map((q, j) => Math.round(q * (1 - k) + b[j]! * k)));
  });
  const gaulois = HUTTES.map((h) => dessinsDuGaulois(h.tenue));
  const logo = await logoLayer(root, 132);
  const icones = await Promise.all(HUTTES.map((h, i) => icone(h.icone, axe(i), 356, 96)));
  const plaques =
    net(HUTTES.map((h, i) => r(axe(i) - 126, 648, 252, 46, "#1E0F08") + r(axe(i) - 120, 654, 240, 34, h.mur)).join("")) +
    HUTTES.map((h, i) => fonts.paths({ text: NOMS_DES_SUJETS[h.cle], x: axe(i), y: 682, size: 32, font: "strong", color: "#FFFFFF", anchor: "middle" })).join("");
  const vues = await Promise.all(
    fonds.map(async (fond, v) => {
      const tour = Math.floor(v / PAR);
      const pas = v % PAR;
      const pose = pas < PAR - VOYAGE;
      const l = placeDeLaLoupe(v);
      const debout = await Promise.all(
        gaulois.map((d, i) => {
          const actif = i === tour && pose;
          const geste = { ...POSE_DE_REPOS, saut: actif ? [0, -3, -6, -4, -1, 0, 0, 0][pas]! : 0, tete: { x: 0, y: !actif && (v + i * 4) % 16 >= 8 ? 1 : 0 } };
          return poser(imageDeLaPose(d, geste), Math.round(axe(i) + 66 - MILIEU_DU_GAULOIS * 4), SOL + 4 - (MARGES.haut + GAULOIS_HAUTEUR) * 4, 4);
        }),
      );
      return sharp(await fondDe(fond))
        .composite([calque(enTete(fonts) + HUTTES.map((_, i) => hutte(i, i === tour && pose)).join("")), ...(logo ? [{ input: logo, left: 26, top: 18 }] : []), ...icones, ...debout, calque(loupe(l.x, l.y) + plaques)])
        .removeAlpha()
        .raw()
        .toBuffer();
    }),
  );
  const temoins = [0, 9, 14, 26, 38, 45].map((v) => vues[v]!);
  const { palette } = await paletteDe(Buffer.concat(temoins), H * temoins.length, ["#FFFFFF", "#FFD45A", "#FFD868", "#EAF6FF", ...HUTTES.flatMap((h) => [h.mur, h.clair])], 0);
  const numeros = vues.map(numeroter(palette));
  const [titre, verifies, fenetre, fenetreSerre, loupeGrande, loupeSerre] = await Promise.all([
    police(fonts, [...CHIFFRES, " points à voir", " point à voir"], 66, "cases", false),
    police(fonts, [...CHIFFRES, " salons et ", " salon et ", " rôles vérifiés", " rôle vérifié"], 32, "strong", false),
    police(fonts, CHIFFRES, 104, "cases", true),
    police(fonts, CHIFFRES, 64, "cases", true),
    police(fonts, CHIFFRES, 140, "cases", true),
    police(fonts, CHIFFRES, 84, "cases", true),
  ]);
  const trousse = trousseDuResume({ titre: titre!, verifies: verifies!, fenetre: fenetre!, "fenetre-serre": fenetreSerre!, loupe: loupeGrande!, "loupe-serre": loupeSerre! });
  return ecrireGif({
    largeur: W,
    hauteur: H,
    palette,
    trousse,
    vues: numeros.map((n, v) => {
      if (v === 0) return { x: 0, y: 0, w: W, h: H, points: n, duree: MS / 10 };
      // La loupe s'en va : le chiffre écrit dans son verre s'efface avec elle.
      const part = v % PAR === PAR - VOYAGE;
      const l = placeDeLaLoupe(v - 1);
      return difference(numeros[v - 1]!, n, W, MS / 10, part ? { x: l.x - 72, y: l.y - 72, w: 144, h: 144 } : null);
    }),
  });
}

/* ---------- Une image par sujet ---------- */

async function dessinerLeSujet(h: Hutte, root: string, fonts: GazetteFonts): Promise<Uint8Array<ArrayBuffer>> {
  const paysage = paysageEnCases(root, h.paysage, { largeur: W / 5, hauteur: 150, nuit: false, boucle: DUREE });
  const [e, x] = [9, 985];
  const brut = await sharp(await fondDe(Buffer.from(paysage(6 * DUREE))))
    .composite([
      calque(
        `<defs><linearGradient id="c" x1="0" x2="1"><stop offset="0" stop-color="${h.ombre}" stop-opacity=".97"/><stop offset=".5" stop-color="${h.mur}" stop-opacity=".82"/><stop offset="1" stop-color="${h.mur}" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#c)"/><ellipse cx="${x}" cy="664" rx="150" ry="20" fill="#000" fill-opacity=".45"/>` +
          fonts.paths({ text: NOMS_DES_SUJETS[h.cle], x: 60, y: 150, size: 118, font: "cases", color: "#FFFFFF", lettrine: "#FFD45A" }) +
          fonts.paths({ text: "à voir", x: 440, y: 612, size: 76, font: "cases", color: "#FFFFFF" }),
      ),
      await icone(h.icone, 545, 360, 192),
      await poser(imageDeLaPose(dessinsDuGaulois(h.tenue), POSE_DE_REPOS), Math.round(x - MILIEU_DU_GAULOIS * e), 668 - (MARGES.haut + GAULOIS_HAUTEUR) * e, e),
    ])
    .removeAlpha()
    .raw()
    .toBuffer();
  const { palette, reduite } = await paletteDe(brut, H, ["#FFFFFF", "#FFD45A", h.ombre], 1);
  const [grand, contour, serre, contourSerre, point] = await Promise.all([
    police(fonts, CHIFFRES, 470, "cases", true),
    police(fonts, CHIFFRES, 470, "cases", true, 10),
    police(fonts, CHIFFRES, 280, "cases", true),
    police(fonts, CHIFFRES, 280, "cases", true, 8),
    police(fonts, ["points", "point"], 76, "cases", true),
  ]);
  const chiffre = { x: 235, y: 610, centre: true };
  const places: Record<string, Place> = {
    contour: { ...chiffre, police: "contour", couleur: couleur(h.ombre), serre: { police: "contour-serre", y: 560 } },
    nombre: { ...chiffre, police: "grand", couleur: couleur("#FFD45A"), serre: { police: "serre", y: 560 } },
    point: { police: "point", couleur: couleur("#FFFFFF"), x: 440, y: 540, centre: false },
  };
  return ecrireGif({
    largeur: W,
    hauteur: H,
    palette,
    trousse: {
      polices: { grand: grand!, contour: contour!, serre: serre!, "contour-serre": contourSerre!, point: point! },
      places,
      premiere: [{ place: "contour", texte: "nombre" }, { place: "nombre", texte: "nombre" }, { place: "point", texte: "point" }],
      ajouts: [],
    },
    vues: [{ x: 0, y: 0, w: W, h: H, points: numeroter(palette)(reduite), duree: 10 }],
  });
}

export const VUES_DU_BILAN = ["resume", ...SUJETS] as const;
/** Une image de /bilan, sans chiffre, telle que le site la publie. */
export function dessinerLeBilan(vue: Sujet | "resume", root: string, fonts: GazetteFonts): Promise<Uint8Array<ArrayBuffer>> {
  return vue === "resume" ? dessinerLeResume(root, fonts) : dessinerLeSujet(HUTTES.find((h) => h.cle === vue)!, root, fonts);
}
