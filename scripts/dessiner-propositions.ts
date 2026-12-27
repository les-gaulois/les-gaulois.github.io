/**
 * L'image animée de l'annonce « Une idée ? » du salon général (27 décembre 2026, demande du pilote) : au coucher du soleil, une
 * grosse boîte à idées en bois ; quatre Gaulois y lancent chacun leur tour leur parchemin, et l'ampoule s'allume. La première
 * vue dit déjà tout, rien ne clignote. Polices et invite des autres messages du robot. Rien n'est envoyé d'ici.
 *   npx tsx scripts/dessiner-propositions.ts
 * Les Gaulois sont des exemples sans nom : aucun n'est celui d'un membre.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { pixelsDuDessin, type DessinPose } from "../src/lib/achats-image";
import { GAULOIS_HAUTEUR, TENUE_DE_DEPART, type Tenue } from "../src/lib/gaulois";
import { GazetteFonts, logoLayer, promptParts, type CardText } from "../src/lib/gazette-image";
import { dessinsDuGaulois, imageDeLaPose, MARGES, MILIEU_DU_GAULOIS, POSE_DE_REPOS } from "../src/lib/jeu/gestes-armes";
import { paysageEnCases } from "../src/lib/paysage-cases";

const OUT = join("test-results", "propositions");
const root = process.cwd();
const fonts = new GazetteFonts(root);
const [W, H, MS, PAR, FONDU, SOL] = [1200, 700, 100, 15, 8, 676];
const NUIT = "#1B0B16";

interface Lanceur { axe: number; lignes: [string, string]; bande: string; tenue: Tenue }
const nu = { ...TENUE_DE_DEPART, arme: "aucune" };
const LANCEURS: Lanceur[] = [
  { axe: 124, lignes: ["Un nouveau jeu", "sur le site"], bande: "#D21F3C", tenue: { ...nu, tete: "casque", haut: "maillot-clan", bas: "braies-carreaux", pieds: "bottes-ecarlates" } },
  { axe: 1076, lignes: ["Un salon", "sur le Discord"], bande: "#5865C8", tenue: { ...nu, teinte_cheveux: "brun", peau: "mate", tete: "bocal-poisson", haut: "tunique-etoilee", bas: "pantalon-bouffant", pieds: "bottes-ressorts" } },
  { axe: 356, lignes: ["Un familier", "pour Mon Gaulois"], bande: "#168740", tenue: { ...nu, tete: "nid-oiseau", haut: "deguisement-ours", bas: "braies-loup", pieds: "pantoufles-lapin" } },
  { axe: 844, lignes: ["Une soirée", "entre Gaulois"], bande: "#C2571A", tenue: { ...nu, teinte_cheveux: "noir", tete: "dragon-fete", haut: "tunique-fete", bas: "braies-flammes", pieds: "bottes-plumes" } },
];
const VUES = PAR * LANCEURS.length;
const DUREE = VUES * MS;

const carre = (x: number, y: number, w: number, h: number, c: string, o = 1): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity="${o}"/>`;
const net = (s: string): string => `<g shape-rendering="crispEdges">${s}</g>`;
const calque = (s: string): OverlayOptions => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${s}</svg>`), left: 0, top: 0 });

/* ---------- La boîte et l'ampoule ---------- */

const BOITE = { x: 480, y: 474, w: 240, h: 198 } as const;
/** La boîte, en cases de six pixels ; `ecrase` : elle s'aplatit d'autant de cases quand un parchemin tombe dedans. */
function boite(ecrase: number, lueur: number): string {
  const c = 6;
  const { x, w } = BOITE;
  const y = BOITE.y + ecrase * c;
  const h = BOITE.h - ecrase * c;
  let s = carre(x - c, y - c, w + 2 * c, h + 2 * c, "#1E0F08") + carre(x, y, w, h, "#A8642C");
  for (let k = 1; k < 5; k++) s += carre(x, y + Math.round((h * k) / 5 / c) * c, w, c, "#6E3B17") + carre(x, y + Math.round((h * k) / 5 / c) * c + c, w, c, "#C67F3E");
  // Les montants ferrés, et leurs clous.
  for (const mx of [x, x + w - 5 * c]) {
    s += carre(mx, y, 5 * c, h, "#F2C24B") + carre(mx, y, c, h, "#FFE98A") + carre(mx + 4 * c, y, c, h, "#B57C1C");
    for (let k = 0; k < 4; k++) s += carre(mx + 2 * c, y + 5 * c + k * 7 * c, c, c, "#6E3B17");
  }
  // Le couvercle et sa fente, éclairée de l'intérieur.
  s += carre(x - 3 * c, y - 5 * c, w + 6 * c, 6 * c, "#1E0F08") + carre(x - 2 * c, y - 4 * c, w + 4 * c, 4 * c, "#C67F3E") + carre(x - 2 * c, y - 4 * c, w + 4 * c, c, "#E5A561");
  s += carre(x + 8 * c, y - 3 * c, w - 16 * c, 2 * c, "#2A0F05") + carre(x + 9 * c, y - 3 * c, w - 18 * c, 2 * c, "#FFD45A", 0.35 + 0.65 * lueur);
  // L'écriteau.
  s += carre(x + 6 * c, y + 9 * c, w - 12 * c, 15 * c, "#1E0F08") + carre(x + 7 * c, y + 10 * c, w - 14 * c, 13 * c, "#FFF3D2");
  const texte = { anchor: "middle", font: "cases", color: "#5A1020", x: x + w / 2 } as const;
  return net(s) + fonts.paths({ ...texte, text: "Boîte", y: y + 91, size: 35 }) + fonts.paths({ ...texte, text: "à idées", y: y + 127, size: 35 });
}

/** L'ampoule, douze cases de large ; `feu` de 0 (en veille) à 1 (l'idée est là). */
function ampoule(cx: number, cy: number, feu: number): string {
  const c = 8;
  const rangs = [3, 4, 5, 6, 6, 6, 6, 5, 4, 3];
  const [bord, corps, clair] = feu > 0.5 ? ["#E08A12", "#FFE066", "#FFFFFF"] : ["#8A5A1C", "#F0C766", "#FFF1C4"];
  let s = "";
  rangs.forEach((r, j) => {
    const y = cy - 52 + j * c;
    s += carre(cx - (r + 1) * c, y, 2 * (r + 1) * c, c, "#1E0F08") + carre(cx - r * c, y, 2 * r * c, c, bord) + carre(cx - (r - 1) * c, y, 2 * (r - 1) * c, c, corps);
  });
  s = carre(cx - 3 * c, cy - 60, 6 * c, c, "#1E0F08") + s + carre(cx - 4 * c, cy - 28, 2 * c, 3 * c, clair) + carre(cx - 3 * c, cy - 36, 2 * c, c, clair);
  s += carre(cx - 4 * c, cy + 28, 8 * c, 4 * c, "#1E0F08") + carre(cx - 3 * c, cy + 28, 6 * c, c, "#DCE4F2") + carre(cx - 3 * c, cy + 36, 6 * c, c, "#8E99AF") + carre(cx - 3 * c, cy + 44, 6 * c, c, "#DCE4F2") + carre(cx - 2 * c, cy + 52, 4 * c, c, "#5B6478");
  // Les rayons s'écartent quand l'idée arrive.
  let rayons = "";
  if (feu > 0) {
    const d = 78 + Math.round((feu * 26) / 4) * 4;
    for (const [dx, dy] of [[-1, 0], [1, 0], [-0.75, -0.72], [0.75, -0.72], [0, -1]] as const) rayons += carre(cx + dx * d - 6, cy - 14 + dy * d - 6, 12, 12, "#FFF1A8", feu);
  }
  return `<circle cx="${cx}" cy="${cy - 10}" r="${120 + 60 * feu}" fill="url(#lueur)" fill-opacity="${0.45 + 0.55 * feu}"/>` + net(rayons + s);
}

/* ---------- Les parchemins ---------- */

const P = { w: 200, h: 88, y: 296 } as const;
function parchemin(l: Lanceur, cx: number, cy: number, e: number, angle: number): string {
  const { w, h } = P;
  const t = { x: 0, anchor: "middle", font: "strong", color: "#2B1A0C" } as const;
  const corps =
    net(
      carre(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, "#1E0F08") + carre(-w / 2, -h / 2, w, h, "#FFF3D2") + carre(-w / 2, -h / 2, w, 10, l.bande) + carre(-w / 2, h / 2 - 6, w, 6, "#E2C48C") +
        carre(-w / 2 - 12, -h / 2 - 9, 12, 24, "#1E0F08") + carre(-w / 2 - 8, -h / 2 - 5, 8, 16, l.bande) + carre(w / 2, -h / 2 - 9, 12, 24, "#1E0F08") + carre(w / 2, -h / 2 - 5, 8, 16, l.bande),
    ) +
    fonts.paths({ ...t, text: l.lignes[0], y: 4, size: 25 }) + fonts.paths({ ...t, text: l.lignes[1], y: 32, size: 21, color: "#6B3A14" });
  return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${e.toFixed(3)})">${corps}</g>`;
}
/** Où en est le parchemin de `l` au pas `pas` de son tour : il se lève, vole en cloche jusqu'à la fente, puis un neuf se déroule. */
function parcheminAuPas(l: Lanceur, pas: number | null): string {
  if (pas === null || pas < 2) return parchemin(l, l.axe, P.y - (pas === 1 ? 10 : 0), 1, 0);
  if (pas <= 7) {
    const u = (pas - 1) / 6;
    return parchemin(l, l.axe + (600 - l.axe) * u, P.y - 10 + (440 - P.y) * u * u - 130 * Math.sin(Math.PI * u), 1 - 0.72 * u, (l.axe < 600 ? 1 : -1) * 25 * Math.sin(Math.PI * u));
  }
  if (pas < 11) return "";
  return parchemin(l, l.axe, P.y, [0.35, 0.7, 0.92, 1][pas - 11]!, 0);
}

function enTete(): string {
  const G = 178;
  const arrets = [[0, 0.95], [0.5, 0.8], [1, 0]].map(([o, a]) => `<stop offset="${o}" stop-color="${NUIT}" stop-opacity="${a}"/>`).join("");
  const invite = promptParts("/conseil", G, 48, 21, fonts.width);
  const textes: CardText[] = [
    ...invite.texts,
    { text: "Une idée ?", x: G, y: 128, size: 68, font: "cases", color: "#FFFFFF", lettrine: "#FF3B4E" },
    { text: "Glisse-la dans la boîte !", x: G, y: 170, size: 34, font: "strong", color: "#FFD45A" },
  ];
  return (
    `<defs><linearGradient id="v" x1="0" x2="0" y1="0" y2="1">${arrets}</linearGradient></defs><rect width="${W}" height="270" fill="url(#v)"/>` +
    net(["#0B5FFF", "#FFFFFF", "#FF1A2E"].map((c, i) => carre(G + i * 33, 18, 30, 5, c)).join("") + invite.rects.map((r) => carre(r.x, r.y, r.width, r.height, r.color)).join("")) +
    textes.map((t) => fonts.paths(t)).join("")
  );
}

async function poser(decor: DessinPose["decor"], left: number, top: number, e: number): Promise<OverlayOptions> {
  const { data, width, height } = pixelsDuDessin({ decor, x: 0, y: 0, echelle: e });
  const [x0, y0] = [Math.max(0, -left), Math.max(0, -top)];
  const [w, h] = [Math.min(width, W - left) - x0, Math.min(height, H - top) - y0];
  const input = await sharp(data, { raw: { width, height, channels: 4 } }).extract({ left: x0, top: y0, width: w, height: h }).raw().toBuffer();
  return { input, raw: { width: w, height: h, channels: 4 }, left: left + x0, top: top + y0 };
}

const SAUT = [0, -3, -6, -5, -2, 0];
const FEU = [0, 0, 0, 0, 0, 0, 0, 0.4, 1, 1, 0.9, 0.75, 0.5, 0.3, 0.1];
const ECRASE = [0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0];

async function affiche(): Promise<Buffer> {
  const dessins = LANCEURS.map((l) => dessinsDuGaulois(l.tenue));
  const logo = await logoLayer(root, 128);
  const fixe = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([calque(enTete() + [...LANCEURS.map((l) => l.axe), 600].map((x) => `<ellipse cx="${x}" cy="${SOL}" rx="${x === 600 ? 160 : 72}" ry="12" fill="#000" fill-opacity=".45"/>`).join("")), ...(logo ? [{ input: logo, left: 26, top: 16 }] : [])])
    .png()
    .toBuffer();
  const taille = { largeur: W / 5, hauteur: 150 };
  const paysage = paysageEnCases(root, "p5-plaine", { ...taille, nuit: false, boucle: DUREE });
  const fond = (vue: number): Buffer => {
    const a = Buffer.from(paysage(6 * DUREE + vue * MS));
    const k = (vue - (VUES - FONDU - 1)) / (FONDU + 1);
    if (k <= 0) return a;
    const b = paysage(6 * DUREE + (vue - VUES) * MS);
    return Buffer.from(a.map((v, i) => Math.round(v * (1 - k) + b[i]! * k)));
  };
  const vues = await Promise.all(
    Array.from({ length: VUES }, async (_, vue) => {
      const brut = fond(vue);
      const tour = Math.floor(vue / PAR);
      const pas = vue % PAR;
      const debout = await Promise.all(
        dessins.map((d, i) => {
          const actif = i === tour && pas < SAUT.length;
          const pose = { ...POSE_DE_REPOS, saut: actif ? SAUT[pas]! : 0, bras: actif ? ("garde" as const) : ("repos" as const), tete: { x: 0, y: !actif && (vue + i * 4) % 15 >= 8 ? 1 : 0 } };
          return poser(imageDeLaPose(d, pose), Math.round(LANCEURS[i]!.axe - MILIEU_DU_GAULOIS * 5), SOL - (MARGES.haut + GAULOIS_HAUTEUR) * 5, 5);
        }),
      );
      const devant =
        `<defs><radialGradient id="lueur"><stop offset="0" stop-color="#FFE066" stop-opacity=".85"/><stop offset="1" stop-color="#FFE066" stop-opacity="0"/></radialGradient></defs>` +
        ampoule(600, 336 - Math.round(FEU[pas]! * 3) * 4, FEU[pas]!) + boite(ECRASE[pas]!, FEU[pas]!) + LANCEURS.map((l, i) => (i === tour ? "" : parcheminAuPas(l, null))).join("") + parcheminAuPas(LANCEURS[tour]!, pas);
      const dessous = await sharp(brut, { raw: { width: taille.largeur, height: taille.hauteur, channels: 4 } }).extract({ left: 0, top: 6, width: taille.largeur, height: H / 5 }).resize(W, H, { kernel: "nearest" }).png({ compressionLevel: 1 }).toBuffer();
      return sharp(dessous).composite([{ input: fixe, left: 0, top: 0 }, ...debout, calque(devant)]).removeAlpha().png({ compressionLevel: 1 }).toBuffer();
    }),
  );
  await sharp({ create: { width: W, height: 2 * H, channels: 3, background: "#000" } }).composite([{ input: vues[5]!, left: 0, top: 0 }, { input: vues[PAR + 8]!, left: 0, top: H }]).png().toFile(join(OUT, "vues.png"));
  return sharp(vues, { join: { animated: true } }).gif({ delay: vues.map(() => MS), loop: 0, effort: 6, colours: 220, dither: 0.3, interFrameMaxError: 4 }).toBuffer();
}

mkdirSync(OUT, { recursive: true });
const gif = await affiche();
writeFileSync(join(OUT, "une-idee.gif"), gif);
console.log(`GIF ${Math.round(gif.length / 1024)} Ko`);
