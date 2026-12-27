/**
 * Le panneau des rôles en GIF (maquette validée par le pilote le 27 décembre 2026 : « c'est tout en bleu, c'est moche, je
 * veux que tu le fasses en GIF, le plus grand possible »). L'en-tête du robot se fond dans la forêt du jeu ; un étendard par
 * rôle, à la couleur de son bouton (`PANEL_ROLES` de la fonction) et juste au-dessus de lui ; dessous, les quatre premiers
 * de la vitrine (`premiers-vitrine.ts`), dans leur tenue du moment, avec leur familier. Chacun son tour, l'étendard
 * s'éclaire et le Gaulois se sert de son arme ; celui du giveaway ouvre un cadeau. Rien ne clignote, et la première vue dit
 * déjà tout : c'est elle que voit qui a coupé les GIF.
 *
 * Dessiné vue par vue avec sharp, sans navigateur, à la construction du site. L'image fixe (`roles-discord.ts`) reste le
 * secours. Le GIF posté est joint au message : il garde les Gaulois du jour où /roles a été tapée.
 */
import { createHash } from "node:crypto";
import sharp, { type OverlayOptions } from "sharp";
import { familierAPoser } from "../../supabase/functions/code-discord/familiers/familier.ts";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";
import { pixelsDuDessin, type DessinPose } from "./achats-image";
import { GAULOIS_HAUTEUR, TENUE_DE_DEPART, type Tenue } from "./gaulois";
import { fitted, GazetteFonts, logoLayer, promptParts, type CardText, type Measure } from "./gazette-image";
import { COTE_DE_L_ICONE, traceDeLIcone, type IconeDeRole } from "./icones-roles";
import { dessinsDuGaulois, dureeDuGeste, familleDeLArme, imageDeLaPose, imageDuProjectile, MARGES, MILIEU_DU_GAULOIS, POSE_DE_REPOS, poseDuGeste, type DessinsDuGaulois, type FamilleDArme, type Pose } from "./jeu/gestes-armes";
import { paysageEnCases } from "./paysage-cases";
import { premiersDuCache, type PremierDeLaVitrine } from "./premiers-vitrine";
import { PANEL_ROLES, ROLES_HOW, ROLES_TITLE, rolesImageAlt } from "./roles-discord";
import { shownAddress } from "./salon-discord";

/** Discord limite la hauteur d'une image : douze pour sept, la forme la plus large qu'il montre sans la réduire. */
export const GIF_DES_ROLES = { width: 1200, height: 700, ms: 100, parRole: 12 } as const;
const { width: W, height: H, ms: MS, parRole: PAR } = GIF_DES_ROLES;
const VUES = PAR * PANEL_ROLES.length;
const DUREE = VUES * MS;
/** Les dernières vues du paysage se fondent dans celles d'avant la première : la boucle ne saute pas. */
const FONDU = 8;
const SOL = 658;
const ECHELLE = 4;

/** Quatre boutons de même largeur, à 8 pixels l'un de l'autre sous une image de 600 : ici, tout est au double. */
const PAS_DES_ROLES = 304;
export const axeDuRole = (i: number): number => 144 + i * PAS_DES_ROLES;
export const ETENDARD = { y: 146, width: 280, height: 242 } as const;

interface Scene {
  icone: IconeDeRole;
  /** Ce que dit l'étendard, en deux lignes. */
  lignes: readonly [string, string];
  /** Son fond, le même éclairé quand vient son tour, et son bas sombre. */
  fond: string;
  clair: string;
  sombre: string;
  /** Un Gaulois sans nom, quand le classement ne se lit pas. */
  secours: Tenue;
}

export const SCENES: Readonly<Record<string, Scene>> = {
  rassemblement: { icone: "cor", lignes: ["Quand un Gaulois", "cherche des joueurs"], fond: "#B0142C", clair: "#DE2843", sombre: "#5F0817", secours: { ...TENUE_DE_DEPART, cheveux: "longs", arme: "carnyx" } },
  giveaway: { icone: "cadeau", lignes: ["Quand un giveaway", "commence"], fond: "#126B34", clair: "#168740", sombre: "#0B4A22", secours: { ...TENUE_DE_DEPART, cheveux: "boucles", teinte_cheveux: "blond", arme: "aucune" } },
  tournois: { icone: "epees", lignes: ["Quand un tournoi", "s'annonce"], fond: "#343A49", clair: "#566079", sombre: "#1A1D27", secours: { ...TENUE_DE_DEPART, cheveux: "crete", teinte_cheveux: "noir", arme: "epee" } },
  membre: { icone: "bouclier", lignes: ["Pour les annonces", "du clan"], fond: "#1D4ED8", clair: "#2F66EE", sombre: "#0E2A80", secours: { ...TENUE_DE_DEPART, teinte_cheveux: "chatain", arme: "bouclier-bois" } },
};

/* ---------- Qui tient quel rôle ---------- */

const FAMILLES_DU_ROLE: Readonly<Record<string, readonly FamilleDArme[]>> = {
  rassemblement: ["son"],
  tournois: ["lame", "masse", "hampe", "tir"],
  membre: ["bouclier"],
};

/** Ce que vaut un Gaulois à la place d'un rôle : son arme qui va avec, puis le premier du classement au cadeau. */
function convient(role: string, premier: PremierDeLaVitrine, rang: number): number {
  if (role === "giveaway") return rang === 0 ? 1 : 0;
  return FAMILLES_DU_ROLE[role]?.includes(familleDeLArme(premier.tenue["arme"])) ? 4 : 0;
}

/** Place les premiers sous les quatre rôles, au mieux de leur arme, dans l'ordre des boutons. `null` : personne. */
export function placerLesPremiers(premiers: readonly PremierDeLaVitrine[]): (PremierDeLaVitrine | null)[] {
  const n = PANEL_ROLES.length;
  let meilleur: { points: number; places: number[] } = { points: -1, places: [] };
  const essayer = (places: number[], points: number): void => {
    if (places.length === n) {
      if (points > meilleur.points) meilleur = { points, places };
      return;
    }
    const role = PANEL_ROLES[places.length]!.key;
    for (let rang = 0; rang < n; rang++) {
      if (places.includes(rang)) continue;
      const premier = premiers[rang];
      essayer([...places, rang], points + (premier ? convient(role, premier, rang) : 0));
    }
  };
  essayer([], 0);
  return meilleur.places.map((rang) => premiers[rang] ?? null);
}

/* ---------- Les dessins ---------- */

const carre = (x: number, y: number, w: number, h: number, fill: string, opacite = 1): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${opacite < 1 ? ` fill-opacity="${opacite}"` : ""}/>`;
const net = (corps: string): string => `<g shape-rendering="crispEdges">${corps}</g>`;
const calque = (corps: string): OverlayOptions => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${corps}</svg>`), left: 0, top: 0 });

const NUIT = "#050B22";
const BLEU_CLAIR = "#9DBCFF";
const GAUCHE = 146;

/** L'en-tête du robot : l'invite, le titre, comment s'en servir, l'adresse du site. */
export function textesDeLEnTete(siteUrl: string, measure: Measure): CardText[] {
  return [
    ...promptParts("/roles", GAUCHE, 39, 20, measure).texts,
    { text: shownAddress(siteUrl, ""), x: W - 24, y: 39, size: 20, font: "monoStrong", color: BLEU_CLAIR, anchor: "end" },
    { text: ROLES_TITLE, x: GAUCHE, y: 97, size: 50, font: "cases", color: "#FFFFFF", lettrine: "#FF1A2E" },
    { text: ROLES_HOW, x: GAUCHE, y: 124, size: 23, font: "strong", color: BLEU_CLAIR },
  ];
}

/** Le marine se fond dans la forêt, comme sur le GIF de bienvenue du salon général. */
function enTete(siteUrl: string, fonts: GazetteFonts): string {
  const arrets = [[0, 0.97], [0.36, 0.9], [0.6, 0.6], [1, 0]].map(([o, a]) => `<stop offset="${o}" stop-color="${NUIT}" stop-opacity="${a}"/>`).join("");
  const filet = ["#0B5FFF", "#FFFFFF", "#FF1A2E"].map((c, i) => carre(GAUCHE + i * 33, 12, 30, 5, c)).join("");
  const curseur = promptParts("/roles", GAUCHE, 39, 20, fonts.width).rects.map((r) => carre(r.x, r.y, r.width, r.height, r.color)).join("");
  return (
    `<defs><linearGradient id="v" x1="0" x2="0" y1="0" y2="1">${arrets}</linearGradient></defs><rect width="${W}" height="400" fill="url(#v)"/>` +
    net(filet + curseur) +
    textesDeLEnTete(siteUrl, fonts.width).map((t) => fonts.paths(t)).join("")
  );
}

/** Les textes d'un étendard posé à la hauteur `y`. */
export function textesDeLEtendard(i: number, y: number, measure: Measure): CardText[] {
  const role = PANEL_ROLES[i]!;
  const base = { x: axeDuRole(i), anchor: "middle", font: "strong" } as const;
  return [
    { ...base, ...fitted(role.label, "strong", 38, 28, ETENDARD.width - 26, measure), y: y + 141, color: "#FFFFFF" },
    ...SCENES[role.key]!.lignes.map((text, k): CardText => ({ ...base, text, y: y + 171 + k * 28, size: 25, color: "#FFFFFF" })),
  ];
}

const DESCENTE = [0, 5, 10, 10, 5, 5, 5, 5, 5, 5, 0, 0] as const;
/** Un étendard, le bas en pointe par marches. À son tour (`pas`), il s'éclaire, descend un peu, et son icône grandit. */
function etendard(i: number, pas: number | null, fonts: GazetteFonts): string {
  const s = SCENES[PANEL_ROLES[i]!.key]!;
  const { width: l, height: h } = ETENDARD;
  const x = axeDuRole(i) - l / 2;
  const y = ETENDARD.y + (pas === null ? 0 : DESCENTE[pas]!);
  const marches = Array.from({ length: 7 }, (_, k) => {
    const haut = y + h - 30 + k * 5;
    return carre(x + k * 18, haut, l - k * 36, 5, "#F2C24B") + (k < 6 ? carre(x + k * 18 + 10, haut, l - k * 36 - 20, 5, s.sombre) : "");
  }).join("");
  const cote = pas !== null && pas > 0 && pas < 10 ? 7 : 6;
  const icone = `<g transform="translate(${axeDuRole(i) - Math.floor((COTE_DE_L_ICONE * cote) / 2)} ${y + 59 - Math.floor((COTE_DE_L_ICONE * cote) / 2)}) scale(${cote})">${traceDeLIcone(s.icone, s.sombre)}</g>`;
  return (
    net(
      carre(x + 8, y + 8, l, h - 20, "#000000", 0.35) +
        marches +
        carre(x, y, l, h - 30, "#F2C24B") +
        carre(x + 6, y + 6, l - 12, h - 36, pas === null ? s.fond : s.clair) +
        carre(x + 6, y + 6, l - 12, 6, "#FFFFFF", 0.25) +
        carre(x + 6, y + h - 34, l - 12, 4, s.sombre) +
        icone,
    ) + textesDeLEtendard(i, y, fonts.width).map((t) => fonts.paths(t)).join("")
  );
}

const COUVERCLE = [0, 0, 2, 5, 8, 9, 9, 9, 8, 5, 2, 0] as const;
/** Les étoiles qui sortent du cadeau : leur élan de côté, vers le haut, leur couleur. */
const ETOILES = [
  [-1, 1, "#FFC61A"],
  [1, 1.1, "#FFFFFF"],
  [-0.55, 1.45, "#7CE3FF"],
  [0.6, 1.5, "#FF8AC2"],
  [0.1, 1.2, "#FFE98A"],
] as const;
/** Le cadeau, en cases de cinq pixels : son couvercle se soulève, une lumière et des étoiles en sortent. */
function cadeau(x: number, sol: number, pas: number): string {
  const c = 5;
  const haut = COUVERCLE[pas] ?? 0;
  const y = sol - 11 * c;
  const v = y - (4 + haut) * c;
  const p = (cx: number, cy: number, w: number, h: number, fill: string, o = 1) => carre(x + cx * c, cy, w * c, h * c, fill, o);
  let s = p(-1, y - c, 18, 12, "#1A0B05") + p(0, y, 16, 10, "#D21F3C") + p(0, y, 16, 2, "#8E0F26") + p(6, y, 4, 10, "#FFC61A") + p(9, y, 1, 10, "#D9921A") + p(14, y + 2 * c, 2, 8, "#A81630");
  if (haut > 1) s += p(1, y - 3 * c, 14, 3, "#FFE98A", 0.8) + p(3, y - 6 * c, 10, 3, "#FFE98A", 0.4);
  s += p(-2, v - c, 20, 5, "#1A0B05") + p(-1, v, 18, 3, "#F0395A") + p(6, v, 4, 3, "#FFC61A");
  s += p(3, v - 4 * c, 10, 4, "#1A0B05") + p(4, v - 3 * c, 3, 2, "#FFC61A") + p(9, v - 3 * c, 3, 2, "#FFC61A") + p(7, v - 2 * c, 2, 2, "#FFE98A");
  if (pas >= 3 && pas <= 10) {
    const q = pas - 3;
    for (const [cote, elan, couleur] of ETOILES) {
      const ex = Math.round((x + 38 + cote * q * 13) / c) * c;
      const ey = Math.round((y - 30 - elan * q * 17 + q * q * 1.6) / c) * c;
      if (ey > 400) s += carre(ex, ey - c, c, 3 * c, couleur) + carre(ex - c, ey, 3 * c, c, couleur);
    }
  }
  return net(s);
}

/** Un dessin en cases, agrandi sans lissage, rogné à l'image. */
async function poser(decor: DessinPose["decor"], left: number, top: number, echelle: number): Promise<OverlayOptions | null> {
  const { data, width, height } = pixelsDuDessin({ decor, x: 0, y: 0, echelle });
  const [x0, y0] = [Math.max(0, -left), Math.max(0, -top)];
  const [w, h] = [Math.min(width, W - left) - x0, Math.min(height, H - top) - y0];
  if (w <= 0 || h <= 0) return null;
  const input = await sharp(data, { raw: { width, height, channels: 4 } }).extract({ left: x0, top: y0, width: w, height: h }).raw().toBuffer();
  return { input, raw: { width: w, height: h, channels: 4 }, left: left + x0, top: top + y0 };
}

/** Combien chaque Gaulois se tient à gauche de son étendard : la place du cadeau, celle du coup d'épée. */
const RECUL: Readonly<Record<string, number>> = { giveaway: 40, tournois: 60 };
const recul = (i: number): number => RECUL[PANEL_ROLES[i]!.key] ?? 0;

interface Debout {
  dessins: DessinsDuGaulois;
  famille: FamilleDArme;
  arme: string;
  pseudo: { text: string; size: number } | null;
  familier: ReturnType<typeof familierAPoser>;
}

const SAUT = [0, 0, -2, -5, -6, -5, -2, 0, -2, -1, 0, 0] as const;
/** La pose d'un Gaulois : au repos, il respire ; à son tour, le geste de son arme, ou les bras levés devant le cadeau. */
function poseDe(g: Debout, i: number, vue: number, pas: number | null): Pose {
  if (pas === null) return { ...POSE_DE_REPOS, tete: { x: 0, y: (vue + i * 5) % 16 >= 8 ? 1 : 0 } };
  if (PANEL_ROLES[i]!.key === "giveaway") return { ...POSE_DE_REPOS, bras: pas > 1 && pas < 11 ? "garde" : "repos", saut: SAUT[pas]! };
  return { ...poseDuGeste(g.famille, (pas / (PAR - 1)) * dureeDuGeste(g.famille, g.arme), { arme: g.arme }), elan: 0 };
}

const SAUT_DU_FAMILIER = [0, 0, 0, 0, 4, 8, 8, 4, 0, 0, 0, 0] as const;
function familierPose(g: Debout, i: number, pas: number | null): Promise<OverlayOptions | null> {
  const f = g.familier;
  if (!f) return Promise.resolve(null);
  const e = Math.max(2, Math.min(3, Math.floor(Math.min(100 / f.largeur, 130 / f.hauteur))));
  const x = Math.max(2, Math.round(axeDuRole(i) - recul(i) - 78 - (f.largeur * e) / 2));
  return poser(f, x, SOL + 6 - f.hauteur * e - (pas === null ? 0 : SAUT_DU_FAMILIER[pas]!) - (f.auSol ? 0 : 40), e);
}

/** Un pseudo que les polices du site ne savent pas écrire garde ses autres signes, comme ailleurs sur les images. */
function preparer(places: readonly (PremierDeLaVitrine | null)[], fonts: GazetteFonts): Debout[] {
  return PANEL_ROLES.map((role, i): Debout => {
    const premier = places[i] ?? null;
    const tenue = premier?.tenue ?? SCENES[role.key]!.secours;
    const arme = tenue["arme"] ?? "aucune";
    const familier = premier?.familier ? familierDe(premier.familier) : null;
    return {
      dessins: dessinsDuGaulois(tenue),
      famille: familleDeLArme(arme),
      arme,
      pseudo: premier ? fitted(fonts.drawable(premier.pseudo, "strong"), "strong", 25, 20, ETENDARD.width - 28, fonts.width) : null,
      familier: familier ? familierAPoser(familier) : null,
    };
  });
}

function plaques(gaulois: readonly Debout[], tour: number, fonts: GazetteFonts): string {
  return gaulois
    .map(({ pseudo }, i) => {
      if (!pseudo) return "";
      const large = Math.round(fonts.width(pseudo.text, "strong", pseudo.size)) + 28;
      const x = Math.round(axeDuRole(i) - large / 2);
      return net(carre(x, 662, large, 34, "#050B1F", 0.88) + carre(x, 662, large, 3, "#4C86F5")) + fonts.paths({ ...pseudo, x: axeDuRole(i), y: 688, font: "strong", color: i === tour ? "#FFE98A" : "#FFFFFF", anchor: "middle" });
    })
    .join("");
}

/** Dessine le GIF. `premiers` : les premiers de la vitrine, du plus haut au plus bas ; il en manque : un Gaulois sans nom. */
export async function dessinerLePanneauDesRoles(premiers: readonly PremierDeLaVitrine[], siteUrl: string, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const gaulois = preparer(placerLesPremiers(premiers), fonts);
  const logo = await logoLayer(root, 108);
  const ombres = gaulois.map((_, i) => `<ellipse cx="${axeDuRole(i) - recul(i)}" cy="${SOL}" rx="70" ry="11" fill="#000" fill-opacity=".45"/>`).join("");
  const fixe = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([calque(ombres + enTete(siteUrl, fonts)), ...(logo ? [{ input: logo, left: 18, top: 16 }] : [])])
    .raw()
    .toBuffer();

  // La forêt du jeu, de jour, en cases de cinq pixels. Un peu plus haute que l'image : son sol reste en bas.
  const taille = { largeur: W / 5, hauteur: 150 };
  const paysage = paysageEnCases(root, "p2-foret", { ...taille, nuit: false, boucle: DUREE });
  const depart = 6 * DUREE;
  const fond = (vue: number): Buffer => {
    const a = paysage(depart + vue * MS);
    const k = (vue - (VUES - FONDU - 1)) / (FONDU + 1);
    if (k <= 0) return a;
    const b = paysage(depart + (vue - VUES) * MS);
    return Buffer.from(a.map((v, i) => Math.round(v * (1 - k) + b[i]! * k)));
  };

  const onde = imageDuProjectile("onde", 90);
  const vues: Buffer[] = [];
  for (let vue = 0; vue < VUES; vue++) {
    const tour = Math.floor(vue / PAR);
    const pasDe = (i: number): number | null => (i === tour ? vue % PAR : null);
    const calques: (OverlayOptions | null)[] = [{ input: fixe, raw: { width: W, height: H, channels: 4 }, left: 0, top: 0 }, calque(PANEL_ROLES.map((_, i) => etendard(i, pasDe(i), fonts)).join(""))];
    for (const [i, g] of gaulois.entries()) {
      const pas = pasDe(i);
      calques.push(await poser(imageDeLaPose(g.dessins, poseDe(g, i, vue, pas)), Math.round(axeDuRole(i) - recul(i) - MILIEU_DU_GAULOIS * ECHELLE), SOL - (MARGES.haut + GAULOIS_HAUTEUR) * ECHELLE, ECHELLE));
      if (PANEL_ROLES[i]!.key === "giveaway") calques.push(calque(cadeau(axeDuRole(i) + 38, SOL + 6, pas ?? 0)));
      calques.push(await familierPose(g, i, pas));
      // Le son de l'instrument, en deux ondes.
      if (pas !== null && g.famille === "son" && PANEL_ROLES[i]!.key !== "giveaway") {
        for (const q of [pas - 4, pas - 6]) if (q >= 0 && q < 5) calques.push(await poser(onde, axeDuRole(i) + 84 + q * 14, 406 - q * 3, ECHELLE));
      }
    }
    calques.push(calque(plaques(gaulois, tour, fonts)));
    const dessous = await sharp(fond(vue), { raw: { width: taille.largeur, height: taille.hauteur, channels: 4 } })
      .extract({ left: 0, top: taille.hauteur - H / 5, width: taille.largeur, height: H / 5 })
      .resize(W, H, { kernel: "nearest" })
      .raw()
      .toBuffer();
    vues.push(
      await sharp(dessous, { raw: { width: W, height: H, channels: 4 } })
        .composite(calques.filter((c) => c !== null))
        .removeAlpha()
        .png({ compressionLevel: 1 })
        .toBuffer(),
    );
  }
  return sharp(vues, { join: { animated: true } }).gif({ delay: vues.map(() => MS), loop: 0, effort: 6, colours: 200, dither: 0.3, interFrameMaxError: 4 }).toBuffer();
}

/* ---------- À la construction du site ---------- */

/** La description du GIF : celle du panneau, et les membres qu'on y voit. */
export function altDuGif(premiers: readonly PremierDeLaVitrine[], siteUrl: string): string {
  const noms = placerLesPremiers(premiers).flatMap((p) => (p ? [p.pseudo] : []));
  return `${rolesImageAlt(siteUrl)}${noms.length > 0 ? ` Sous les étendards, les premiers de la vitrine : ${noms.join(", ")}.` : ""}`.slice(0, 1024);
}

let construit: Promise<{ gif: Buffer; adresse: string; alt: string }> | null = null;
/** Le GIF de la construction, dessiné une fois pour les deux pages qui s'en servent, son adresse versionnée et sa description. */
export function rolesGifDuSite(siteUrl: string): Promise<{ gif: Buffer; adresse: string; alt: string }> {
  construit ??= (async () => {
    const root = process.cwd();
    const fonts = new GazetteFonts(root);
    let premiers = premiersDuCache();
    let gif: Buffer;
    try {
      gif = await dessinerLePanneauDesRoles(premiers, siteUrl, fonts, root);
    } catch (e) {
      if (premiers.length === 0) throw e;
      // Une tenue qui ne se dessine pas n'arrête pas la construction du site : le panneau part avec des Gaulois sans nom.
      console.log("Panneau des rôles : les premiers de la vitrine ne se dessinent pas, Gaulois sans nom.");
      premiers = [];
      gif = await dessinerLePanneauDesRoles(premiers, siteUrl, fonts, root);
    }
    return { gif, adresse: `/commandes/roles.gif?v=${createHash("sha256").update(gif).digest("hex").slice(0, 12)}`, alt: altDuGif(premiers, siteUrl) };
  })();
  return construit;
}
