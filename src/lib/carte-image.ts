/**
 * La carte d'un objet, telle que « Mon Gaulois » la montre (`CarteDeCosmetique.tsx`, `24-cartes.css`), peinte sans navigateur
 * pour les images du robot (27 décembre 2026, demande du pilote : la carte au lieu du petit dessin). Les mêmes planches
 * (`jeu/carte-du-cosmetique.ts`), les mêmes couches et les mêmes mélanges de lumière, posés en SVG ; la lumière est arrêtée
 * en haut à droite. Les petites cartes des images d'achats, sans écritures, ont leur propre peintre (`cartes-robot.ts`). Une case vaut `u` pixels, un nombre entier : le dessin reste net.
 */
import sharp from "sharp";
import { CARTE, CONTOURS, etoilesDuDivin, RAYON_DE_LA_ROUELLE, REBORDS, contourDe, devant, estLisse, finitionDe, flottantDe, graineDe, hachures, motDeLaChose, placerLaChose, plancheDe, rareteDeLaCarte, rouelle, sceneDeLaCarte, spirales, tonsDe, type ImageEnCases, type Pose } from "./jeu/carte-du-cosmetique";
import { iconeDeRarete } from "./jeu/icones-de-rarete";
import type { Planche } from "./jeu/planche";
import { FONDS_DES_RARETES } from "./boosters-objets";
import { RARETES_DES_OBJETS, vignetteDeLObjet, type Emplacement, type RareteDObjet } from "./gaulois";
import type { CardFont, FondDeTable, GazetteFonts } from "./gazette-image";
import { accentDeLaChose, cleDeLObjet } from "./village/fonds-objets";
import { mentionDInspiration } from "./village/inspirations";

export interface ObjetEnCarte {
  emplacement: Emplacement;
  objet: string;
  nom: string;
  rarete: RareteDObjet;
}
/** Une chose qui n'est pas de la garde-robe (un familier, un Gaulois unique) : la clé de son fond, son dessin et sa pose. */
export interface ChoseEnCarte {
  cle: string;
  dessin: ImageEnCases;
  nom: string;
  rarete: RareteDObjet;
  pose: Pose;
}

/** Le fond de chaque rareté : celui des boosters, sauf le commun, en ardoise, que son bleu confondait avec le peu commun. */
export const FONDS_DU_MARCHE: Readonly<Record<RareteDObjet, FondDeTable>> = { ...FONDS_DES_RARETES, commun: { haut: "#4F5B70", bas: "#222A38", halo: "#8291AB" } };
/** L'écriture sur ces fonds : lisible sur le plus clair d'entre eux. */
export const ECRITURE_DU_MARCHE = "#F4F1FF";
/** Une carte posée sur une image : sa chose, son coin en pixels, les pixels d'une case. */
export interface CartePosee {
  objet: ObjetEnCarte | ChoseEnCarte;
  x: number;
  y: number;
  case: number;
}

/** La lumière arrêtée : sa place sur la carte, de 0 à 1, et sa force. */
const LUMIERE = { x: 0.62, y: 0.3, o: 0.6 } as const;

/** Le début des écritures, en cases : un peu de jour après le rebord. */
const GAUCHE = 4;
const W = CARTE.largeur;
const H = CARTE.hauteur;
export const tailleDeLaCarte = (u: number): { width: number; height: number } => ({ width: W * u, height: H * u });

const n = (v: number): string => String(Math.round(v * 100) / 100);
const voile = (hex: string, a: number): string => `stop-color="${hex}" stop-opacity="${a}"`;

/** Une planche agrandie au plus proche, en adresse d'image. `blanc` : sa seule forme, pour un masque. */
async function adresse(p: Planche, largeur: number, hauteur: number, blanc = false): Promise<string> {
  const data = Buffer.from(p.data);
  if (blanc) for (let i = 0; i < data.length; i += 4) data.fill(255, i, i + 3);
  const png = await sharp(data, { raw: { width: p.width, height: p.height, channels: 4 } })
    .resize(Math.round(largeur), Math.round(hauteur), { kernel: "nearest", fit: "fill" })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** La carte, en PNG de 70 sur 98 cases de `u` pixels. */
export async function peindreLaCarte(o: ObjetEnCarte | ChoseEnCarte, u: number, fonts: Pick<GazetteFonts, "paths" | "width">): Promise<Buffer> {
  const dessin = "dessin" in o ? o.dessin : vignetteDeLObjet(o.emplacement, o.objet);
  if (!dessin) throw new Error("objet sans dessin");
  const { width, height } = tailleDeLaCarte(u);
  const rarete = rareteDeLaCarte(o.rarete);
  const cle = "cle" in o ? o.cle : cleDeLObjet(o.emplacement, o.objet);
  const place = placerLaChose(dessin.largeur, dessin.hauteur, "pose" in o ? o.pose : "centre");
  const tons = tonsDe(rarete);
  const { finition, devant: sorte } = finitionDe(rarete);
  const graine = graineDe(cle);
  const defs: string[] = [];
  const corps: string[] = [];

  const image = async (p: Planche, x: number, y: number, l: number, h: number, extra = "") => `<image x="${n(x * u)}" y="${n(y * u)}" width="${n(l * u)}" height="${n(h * u)}" href="${await adresse(p, l * u, h * u)}" ${extra}/>`;
  /** Un dégradé à l'angle d'une feuille de style, sur une boîte en pixels. */
  const degrade = (id: string, angle: number, b: { x: number; y: number; w: number; h: number }, stops: string) => {
    const a = (angle * Math.PI) / 180;
    const demi = (Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a))) / 2;
    const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
    defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(cx - Math.sin(a) * demi)}" y1="${n(cy + Math.cos(a) * demi)}" x2="${n(cx + Math.sin(a) * demi)}" y2="${n(cy - Math.cos(a) * demi)}">${stops}</linearGradient>`);
  };
  const stop = (offset: number, style: string) => `<stop offset="${n(Math.min(1, Math.max(0, offset)))}" ${style}/>`;
  const [lx, ly] = [LUMIERE.x * width, LUMIERE.y * height];
  const rayon = Math.hypot(Math.max(lx, width - lx), Math.max(ly, height - ly));
  /** Un masque rond autour de la lumière. */
  const rond = (id: string, stops: string) => defs.push(`<radialGradient id="${id}-g" gradientUnits="userSpaceOnUse" cx="${n(lx)}" cy="${n(ly)}" r="${n(rayon)}">${stops}</radialGradient><mask id="${id}"><rect width="${width}" height="${height}" fill="url(#${id}-g)"/></mask>`);
  const plein = `width="${width}" height="${height}"`;
  const tout = { x: 0, y: 0, w: width, h: height };
  const melange = (mode: string, opacite: number) => `style="mix-blend-mode:${mode}" opacity="${n(opacite)}"`;

  corps.push(await image(plancheDe(sceneDeLaCarte(cle, rarete, accentDeLaChose(cle, dessin), place)), 0, 0, W, H));
  if (finition === "dorure") {
    corps.push(`<rect ${plein} fill="#f7c94a" ${melange("multiply", 0.18)}/>`);
    degrade("dorure", 165, tout, stop(0, voile("#fff1a6", 1)) + stop(0.45, voile("#e9b53c", 1)) + stop(0.75, voile("#b98212", 1)) + stop(1, voile("#ffe08a", 1)));
    corps.push(`<rect ${plein} fill="url(#dorure)" ${melange("color", 0.62)}/>`);
    const c = LUMIERE.x * 1.3;
    defs.push(`<pattern id="spirales" patternUnits="userSpaceOnUse" width="${24 * u}" height="${24 * u}"><image width="${24 * u}" height="${24 * u}" href="${await adresse(spirales(), 24 * u, 24 * u)}"/></pattern>`);
    degrade("spirales-g", 115, tout, stop(c - 0.5, voile("#fff", 0)) + stop(c - 0.15, voile("#fff", 1)) + stop(c + 0.2, voile("#fff", 0)));
    defs.push(`<mask id="spirales-m"><rect ${plein} fill="url(#spirales-g)"/></mask>`);
    corps.push(`<g ${melange("screen", 0.55 + LUMIERE.o * 0.45)}><rect ${plein} fill="url(#spirales)" mask="url(#spirales-m)"/></g>`);
    degrade("eclat", 115, tout, stop(c - 0.4, voile("#fff6c8", 0)) + stop(c - 0.15, voile("#fff6c8", 1)) + stop(c + 0.1, voile("#fff6c8", 0)));
    corps.push(`<rect ${plein} fill="url(#eclat)" ${melange("overlay", 0.25 + LUMIERE.o * 0.6)}/>`);
  }
  if (finition === "rouelle") {
    const R = RAYON_DE_LA_ROUELLE;
    const [x, y] = [Math.round(W / 2) - R, Math.round(place.y + place.h / 2) - R];
    rond("email", stop(0, voile("#fff", 1)) + stop(0.25, voile("#fff", 1)) + stop(0.65, voile("#fff", 0.35)));
    corps.push(await image(rouelle(false), x, y, 2 * R + 1, 2 * R + 1, `opacity="0.7"`));
    corps.push(`<g mask="url(#email)" opacity="${n(0.35 + LUMIERE.o * 0.65)}">${await image(rouelle(true), x, y, 2 * R + 1, 2 * R + 1)}</g>`);
  }
  if (finition === "gravure") {
    defs.push(`<pattern id="gravure" patternUnits="userSpaceOnUse" width="${4 * u}" height="${4 * u}"><image width="${4 * u}" height="${4 * u}" href="${await adresse(hachures(), 4 * u, 4 * u)}"/></pattern>`);
    rond("gravure-m", stop(0.12, voile("#fff", 1)) + stop(0.42, voile("#fff", 0)));
    corps.push(`<g ${melange("overlay", 0.3 + LUMIERE.o * 0.7)}><rect ${plein} fill="url(#gravure)" mask="url(#gravure-m)"/></g>`);
  }
  if (finition === "prisme") {
    degrade("prisme", 135, tout, ["#ff8a8f", "#ffd84a", "#c4f9cb", "#9cc2ff", "#d8c9ff", "#ff8a8f"].map((c, i) => stop(i / 5, voile(c, 1))).join(""));
    corps.push(`<rect ${plein} fill="url(#prisme)" ${melange("multiply", 0.18 + LUMIERE.o * 0.32)}/>`);
  }
  if (!estLisse(rarete)) {
    defs.push(`<radialGradient id="lueur" gradientUnits="userSpaceOnUse" cx="${n(lx)}" cy="${n(ly)}" r="${n(rayon)}">${stop(0, voile("#fff", 1))}${stop(0.48, voile("#fff", 0))}</radialGradient>`);
    corps.push(`<rect ${plein} fill="url(#lueur)" ${melange("soft-light", 0.35 + LUMIERE.o * 0.5)}/>`);
  }

  // La chose, son reflet, son contour d'une case.
  corps.push(await image(plancheDe(dessin), place.x, place.y, place.l, place.h));
  const reflets: Partial<Record<typeof rarete, [string, string, string]>> = { epique: ["#c9b8ff", "#ffffff", "#9fe7ff"], mystique: ["#ff8a8f", "#ffe3c2", "#ffc61a"], legendaire: ["#ffd84a", "#fffbe6", "#f2b632"], saison: ["#ffd84a", "#fffbe6", "#f2b632"], divin: ["#ff8a8f", "#c4f9cb", "#9cc2ff"] };
  const reflet = reflets[rarete];
  if (reflet) {
    const b = { x: place.x * u, y: place.y * u, w: place.l * u, h: place.h * u };
    const grand = { x: b.x - 1.6 * b.w * LUMIERE.x, y: b.y - 1.6 * b.h * LUMIERE.y, w: 2.6 * b.w, h: 2.6 * b.h };
    degrade("reflet", 100 + (LUMIERE.x - 0.5) * 70, grand, stop(0.28, voile(reflet[0], 0)) + stop(0.4, voile(reflet[0], 1)) + stop(0.5, voile(reflet[1], 1)) + stop(0.58, voile(reflet[2], 1)) + stop(0.72, voile(reflet[2], 0)));
    defs.push(`<mask id="forme"><image x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" href="${await adresse(plancheDe(dessin), b.w, b.h, true)}"/></mask>`);
    // Un familier ou un Gaulois unique garde ses couleurs : arrêté, le plein reflet les teindrait.
    corps.push(`<g ${melange("hard-light", "pose" in o && o.pose === "sol" ? 0.16 : 0.2 + LUMIERE.o * 0.7)}><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="url(#reflet)" mask="url(#forme)"/></g>`);
  }
  corps.push(await image(contourDe(dessin, CONTOURS[rarete]), place.x - place.k, place.y - place.k, place.l + 2 * place.k, place.h + 2 * place.k));

  // Le devant semé.
  if (sorte === "etoiles") {
    defs.push(`<pattern id="etoiles" patternUnits="userSpaceOnUse" width="${24 * u}" height="${24 * u}"><image width="${24 * u}" height="${24 * u}" href="${await adresse(etoilesDuDivin(), 24 * u, 24 * u)}"/></pattern>`);
    rond("etoiles-m", stop(0.22, voile("#fff", 1)) + stop(0.62, voile("#fff", 0)));
    corps.push(`<rect ${plein} fill="url(#etoiles)" mask="url(#etoiles-m)" opacity="${n(0.3 + LUMIERE.o * 0.7)}"/>`);
  }
  if (sorte === "eclats" || sorte === "feuilles" || sorte === "email") {
    const seme = await image(devant(sorte, graine), -4, -4, W + 8, H + 8);
    if (sorte === "eclats") {
      rond("eclats", stop(0.2, voile("#fff", 1)) + stop(0.6, voile("#fff", 0)));
      corps.push(`<g mask="url(#eclats)" opacity="${n(0.25 + LUMIERE.o * 0.75)}">${seme}</g>`);
    } else corps.push(`<g opacity="${n((sorte === "feuilles" ? 0.7 : 0.65) + LUMIERE.o * 0.3)}">${seme}</g>`);
  }

  // Les écritures : la tête et le pied, sur le bandeau de leur rareté, cernées de clair quand elles flottent sur l'image.
  const flottant = flottantDe(rarete);
  const cerne = (texte: string, taille: number, police: CardFont, x: number, y: number, ancre?: "end" | "middle", tracking?: number) => {
    const t = { text: texte, font: police, size: taille * u, x: x * u, y: y * u, color: tons.encre, ...(ancre ? { anchor: ancre } : {}), ...(tracking ? { tracking } : {}) };
    return (flottant ? `<g stroke="${tons.haut}" stroke-width="${n(0.9 * u)}" stroke-linejoin="round">${fonts.paths(t, tons.haut)}</g>` : "") + fonts.paths(t);
  };
  const tient = (texte: string, taille: number) => fonts.width(texte, "carte", taille * u) <= (W - 2 * GAUCHE) * u;
  let corpsDuNom = 6.4;
  while (!tient(o.nom, corpsDuNom) && corpsDuNom > 3.6) corpsDuNom -= 0.2;
  const lignes = [o.nom];
  if (!tient(o.nom, corpsDuNom)) {
    corpsDuNom = 4.4;
    const mots = o.nom.split(" ");
    let i = mots.length - 1;
    while (i > 1 && !tient(mots.slice(0, i).join(" "), corpsDuNom)) i--;
    lignes.splice(0, 1, mots.slice(0, i).join(" "), mots.slice(i).join(" "));
  }
  const inspire = mentionDInspiration(cle);
  const interligne = corpsDuNom * (lignes.length > 1 ? 0.95 : 0.9);
  const hauteurDuTitre = interligne * lignes.length + 0.3 + 2.1;
  const depart = inspire ? 2.5 : 1.6 + (10.4 - hauteurDuTitre) / 2;
  const tete = inspire ? Math.max(12, depart + hauteurDuTitre + 0.3 + 2 + 1) : 12;
  const bandeaux: Record<string, { haut: [number, number]; bas: [number, number]; filet: number }> = { plein: { haut: [0.55, 0], bas: [0, 0.55], filet: 0 }, voile: { haut: [0.58, 0.22], bas: [0.22, 0.58], filet: 0 }, verre: { haut: [0.78, 0.52], bas: [0.55, 0.8], filet: 0.55 }, bande: { haut: [0.96, 0.82], bas: [0.82, 0.96], filet: 1 } };
  const bandeau = bandeaux[flottant ?? "bande"]!;
  const couleurDuPied = flottant === "plein" ? tons.haut : tons.bas;
  defs.push(`<linearGradient id="tete" x1="0" y1="0" x2="0" y2="1">${stop(0, voile(tons.haut, bandeau.haut[0]))}${stop(1, voile(tons.haut, bandeau.haut[1]))}</linearGradient>`);
  defs.push(`<linearGradient id="pied" x1="0" y1="0" x2="0" y2="1">${stop(0, voile(couleurDuPied, bandeau.bas[0]))}${stop(1, voile(couleurDuPied, bandeau.bas[1]))}</linearGradient>`);
  corps.push(`<rect width="${width}" height="${n(tete * u)}" fill="url(#tete)"/><rect y="${(H - 11) * u}" width="${width}" height="${11 * u}" fill="url(#pied)"/>`);
  if (bandeau.filet > 0) corps.push(`<rect y="${n(tete * u)}" width="${width}" height="${n(0.5 * u)}" fill="${tons.bord}" opacity="${bandeau.filet}"/>`);
  lignes.forEach((l, i) => corps.push(cerne(l, corpsDuNom, "carte", GAUCHE, depart + interligne * (i + 0.5) + corpsDuNom * 0.31)));
  const type = depart + interligne * lignes.length + 0.3 + 1.8;
  corps.push(cerne(motDeLaChose(cle).toLocaleUpperCase("fr"), 2.1, "strong", GAUCHE, type, undefined, 0.06));
  if (inspire) corps.push(cerne(inspire, 1.8, "strong", GAUCHE, type + 2.3));
  const base = H - 11 / 2 + 0.75;
  const icone = iconeDeRarete(o.rarete);
  corps.push(await image(icone, 4, H - 5.5 - 1.8, (3.6 * icone.width) / icone.height, 3.6));
  corps.push(cerne(RARETES_DES_OBJETS[o.rarete].nom.toLocaleUpperCase("fr"), 2.1, "strong", 4 + 3.6 + 0.8, base, undefined, 0.06));
  corps.push(cerne(motDeLaChose(cle).toLocaleUpperCase("fr"), 2.1, "strong", W - 4, base, "end", 0.06));

  // Le rebord : deux cases claires, un fil plus soutenu à l'intérieur.
  const r = 3.5 * u;
  corps.push(`<rect x="${2.25 * u}" y="${2.25 * u}" width="${width - 4.5 * u}" height="${height - 4.5 * u}" rx="${1.3 * u}" fill="none" stroke="${tons.bord}" stroke-width="${0.5 * u}"/>`);
  corps.push(`<rect x="${u}" y="${u}" width="${width - 2 * u}" height="${height - 2 * u}" rx="${2.5 * u}" fill="none" stroke="${REBORDS[rarete]}" stroke-width="${2 * u}"/>`);
  defs.push(`<clipPath id="carte"><rect ${plein} rx="${r}"/></clipPath>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${plein} viewBox="0 0 ${width} ${height}"><defs>${defs.join("")}</defs><g clip-path="url(#carte)" style="isolation:isolate">${corps.join("")}</g></svg>`;
  return sharp(Buffer.from(svg), { unlimited: true }).png().toBuffer();
}
