/**
 * L'affiche d'une victoire sur Discord, et son GIF (choix du pilote sur maquettes, 26 décembre 2026 : « Oui, mets le GIF »).
 *
 * L'affiche : la carte de fin de la partie rejouée, sur toute l'image ; chaque Gaulois du village et son familier debout sur
 * leur territoire, avec le nom porté dans la partie et la part des terres ; les constructions de l'équipe, chacune son signe ;
 * les clans en face ; les chiffres de la partie au pied ; à droite, les points gagnés de chacun sur 30 jours (`bilan-30-jours.ts`) ;
 * le suivi des défaites, lui, montre aussi les perdus et le total. Le GIF : l'affiche d'abord (ce qu'on voit si Discord n'anime pas
 * l'image), la partie du début à la fin, puis l'affiche plus longtemps.
 *
 * Seuls les membres du clan que nomme déjà la victoire (`Victory.postes`) ont leur nom sur l'affiche : jamais un porteur du tag
 * hors du clan. Pendant le GIF, les autres joueurs aussi (demande du pilote, 28 décembre 2026 : « comme si je jouais »), sous
 * leur pseudo filtré par `pseudos-affichables.ts`. Les icônes sont celles du jeu, CC BY-SA 4.0 (`icones-du-jeu.ts`). Le
 * terrain vient des cartes du jeu (CC BY-SA 4.0) : l'image porte tout le crédit, comme celle d'avant (`victoires-image.ts`),
 * qui reste le secours. Voir NOTICE.md.
 */
import { AGES_EXPLOSION, chargerIconesDuJeu, type IconesDuJeu } from "./icones-du-jeu";
import sharp, { type OverlayOptions, type Sharp } from "sharp";
import type { Familier } from "../../supabase/functions/code-discord/familiers/familier.ts";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";
import { octetsDeLaCouleur } from "./banniere-image";
import { JOURS_DU_BILAN, type Bilan30Jours } from "./bilan-30-jours";
import { ECHELLE_DU_GAULOIS } from "./carte-familier-pose";
import { COULEUR_GAULOIS, couleursDesJoueurs, mele, ouverteSurLaMer, type BatimentFinal, type EtatFinal, type Rgb } from "./carte-finale";
import type { FamiliersParJoueur } from "./familiers-joueurs";
import { casesDuGaulois, type Tenue } from "./gaulois";
import { gauloisEtSonFamilier, type Ensemble } from "./gaulois-et-familier";
import { fmtCount, fmtDec1, fmtInt, fmtScore } from "./format";
import type { GauloisParJoueur } from "./gaulois-joueurs";
import { BUST_CUT, placeSprite, spritePixels, tenueOf } from "./gaulois-sprite";
import { fitted, logoLayer, type CardFont, type CardText, type GazetteFonts } from "./gazette-image";
import { mapLabel } from "./map-names";
import type { FilmBrutLu } from "./rejeu/film-brut";
import { formatLabel } from "./results";
import { shownAddress } from "./salon-discord";
import { stateresDeVictoire } from "./stateres";
import { AFFICHE, cadrer, equipeGagnante, nuances, palette, peindre, poserBlocs, territoires, tramer, type Boite, type Trame, type Vue } from "./victoire-carte";
import type { Victory } from "./victoires";
import { countedWords, OPENFRONT_CREDIT, rivalTag, victoryTitle } from "./victoires-discord";
import { coinRects, creditAddresses, FINAL_NOTE, STATERES_SUR_LES_VICTOIRES, tileLength, victoryImageAlt, victoryWhen } from "./victoires-image";

const { largeur: W, hauteur: H, haut: HAUT, bas: BAS } = AFFICHE;
const MARGE = 36;
const NUIT = "#06102E";
const BLANC = "#FFFFFF";
const CLAIR = "#C9D6F5";
const PALE = "#AFC0E8";
const BLEU = "#8FB4FF";
const ROUGE = "#FF8A93";
/** La raison d'un bilan absent, « en rouge vive » (le pilote, 27 décembre 2026) : contraste de 5,3 sur le marine du panneau. */
export const ALERTE = "#FF4050";
export const SANS_PSEUDO = "Pas de pseudo public sur OpenFront";
/** L'orange d'une perte, déjà celui d'une baisse sur les images du robot. */
export const PERTE = "#FF9A4A";
/** Les points gagnés, à la demande du pilote (26 décembre 2026) ; leur signe « + » les dit aussi. */
export const GAIN = "#7BE495";
/** La couleur d'un nombre de points : gagnés, perdus, ou zéro. */
const couleurDesPoints = (n: number, zero = BLANC) => (n > 0 ? GAIN : n < 0 ? PERTE : zero);
/** La largeur du panneau des points, à droite. */
export const PANNEAU = 430;
/** Au-delà, les lignes seraient trop petites pour se lire. */
const LIGNES_MAX = 10;
const LOGO = { x: 32, y: 26, cote: 112 } as const;

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(",")})`;
const nbre = (n: number) => Math.round(n * 10) / 10;
const nb = (n: number) => String(nbre(n));

/** Le milieu d'une case de la carte, en pixels de l'affiche. */
export const surLaVue = (vue: Pick<Vue, "x" | "y" | "ech">, x: number, y: number) => [(x + 0.5 - vue.x) / vue.ech, (y + 0.5 - vue.y) / vue.ech] as const;

/* ---------- Les constructions ---------- */

/** Dans l'ordre de `BATIMENTS` de scripts/rejeu-openfront/entree.ts, et des premières `UNITES_DU_FILM`. */
export const BATIMENTS = [
  ["ville", "villes"],
  ["port", "ports"],
  ["usine", "usines"],
  ["défense", "défenses"],
  ["SAM", "SAM"],
  ["silo", "silos"],
  ["navire", "navires"],
] as const;
/** Dans `UNITES_DU_FILM` : après les constructions et les navires, les transports (7), puis les bombes en vol. */
const PREMIERE_BOMBE = 8;
const BOMBE_H = 9;
/** Un contour par genre, autour de zéro ; la ville est un rond. */
const CONTOURS: readonly (readonly (readonly [number, number])[] | null)[] = [
  null,
  [[0, -1.1], [1.1, 0], [0, 1.1], [-1.1, 0]],
  [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]],
  [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.2], [0, 1.15], [-0.9, 0.2]],
  [[-0.55, -1], [0.55, -1], [1.1, 0], [0.55, 1], [-0.55, 1], [-1.1, 0]],
  [[0, -1.1], [1.1, 0.9], [-1.1, 0.9]],
  [[-1.25, -0.3], [1.25, -0.3], [0.7, 0.6], [-0.7, 0.6]],
];
export function signe(genre: number, x: number, y: number, r: number, fond: string): string {
  const trait = `fill="${fond}" stroke="${BLANC}" stroke-width="${nb(r * 0.26)}" stroke-linejoin="round"`;
  const contour = CONTOURS[genre];
  return contour ? `<polygon ${trait} points="${contour.map(([a, b]) => `${nb(x + a * r)},${nb(y + b * r)}`).join(" ")}"/>` : `<circle ${trait} cx="${nb(x)}" cy="${nb(y)}" r="${nb(r * 0.92)}"/>`;
}

/** Combien de constructions finies de chaque genre tient l'équipe. */
export function compterBatiments(batiments: readonly BatimentFinal[], nous: ReadonlySet<number>): number[] {
  const comptes = BATIMENTS.map(() => 0);
  for (const [genre, , , n, , chantier] of batiments) if (nous.has(n) && !chantier) comptes[genre]!++;
  return comptes;
}

/** L'or de la couronne du jeu. */
const OR_COURONNE = "#FEEA4F";
/** Le côté d'une ville sur la carte, en pixels de l'affiche. */
const COTE_ICONE = { grand: 36, serre: 28 } as const;
/** À partir de tant de constructions à la fin, elles se dessinent plus petites : elles couvriraient la carte. */
const FOULE = 220;
/** Une carte entière qui prend moins que cette part du cadre, dans un sens, ne se lit plus. */
const PART_LISIBLE = 0.45;
/** L'océan du jeu (`oceanColor` de render-settings.json d'OpenFront), sans dégradé. */
const MER_DU_JEU: Rgb = [71, 133, 181];
/** Ce qui passe devant quand la place manque, du premier plan au dernier. */
const DEVANT: readonly number[] = [0, 1, 2, 3, 6, 4, 5];
/** Une unité qui bouge : bateau de troupes ou bombe, son code dans `UNITES`. */
export interface Mobile {
  code: number;
  x: number;
  y: number;
  joueur: number;
}

/* ---------- Les Gaulois ---------- */

/** Deux pixels par case : à trois, ils prenaient « beaucoup de place » (le pilote, 26 décembre 2026). */
const CASE = 2;
/** Au-delà, en buste : tous doivent tenir sur la carte. */
const EN_PIED_MAX = 6;
const CONTOUR = 3;
/** Pixels par case de la carte du membre : le familier garde à côté du Gaulois la taille qu'il a sur sa carte. */
const PAR_CASE_DE_CARTE = CASE / ECHELLE_DU_GAULOIS;
/** En buste, le Gaulois ne montre que le haut du corps : son familier rétrécit d'autant. */
const EN_BUSTE = 0.6;

export interface Autocollant {
  png: Buffer;
  largeur: number;
  hauteur: number;
}

/** Un dessin en cases, bordé de nuit : il se détache de toutes les couleurs de la carte. */
async function autocollant(points: Uint8Array, largeur: number, hauteur: number): Promise<Autocollant> {
  const w = largeur + 2 * CONTOUR;
  const h = hauteur + 2 * CONTOUR;
  const out = Buffer.alloc(w * h * 4);
  const nuit = [...octetsDeLaCouleur(NUIT), 255];
  const plein = (x: number, y: number) => x >= 0 && y >= 0 && x < largeur && y < hauteur && points[(y * largeur + x) * 4 + 3]! > 0;
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      if (!plein(x, y)) continue;
      for (let dy = 0; dy <= 2 * CONTOUR; dy++) for (let dx = 0; dx <= 2 * CONTOUR; dx++) out.set(nuit, ((y + dy) * w + x + dx) * 4);
    }
  }
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) if (plein(x, y)) out.set(points.subarray((y * largeur + x) * 4, (y * largeur + x + 1) * 4), ((y + CONTOUR) * w + x + CONTOUR) * 4);
  return { png: await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer(), largeur: w, hauteur: h };
}

/** Le Gaulois d'un membre avec son familier, monté, à côté ou derrière, prêt à poser. Vide : pas de Gaulois. Un familier qui échoue est seulement absent. */
export async function personnages(id: string | null, gaulois: GauloisParJoueur, familiers: FamiliersParJoueur, enBuste: boolean): Promise<Autocollant[]> {
  try {
    const tenue = tenueOf(gaulois, id);
    const place = tenue && placeSprite(tenue, { axis: 0, bottom: 0, scale: CASE, ...(enBuste ? { cut: BUST_CUT } : {}) });
    if (!tenue || !place || !id) return [];
    const familier = familierDe(familiers.get(id) ?? "");
    const ensemble = familier ? avecSonFamilier(tenue, familier, enBuste) : null;
    if (ensemble) return [await autocollant(ensemble.points, ensemble.largeur, ensemble.hauteur)];
    const { data, width, height } = spritePixels(place);
    return [await autocollant(data, width, height)];
  } catch {
    return [];
  }
}

function avecSonFamilier(tenue: Tenue, familier: Familier, enBuste: boolean): Ensemble | null {
  try {
    return gauloisEtSonFamilier(casesDuGaulois(tenue), familier, PAR_CASE_DE_CARTE, enBuste ? { coupe: BUST_CUT, partDuFamilier: EN_BUSTE } : {});
  } catch {
    return null;
  }
}

/* ---------- Les pseudos pendant la partie ---------- */

/** À chaque image, un nom fait cette part du chemin vers sa nouvelle place : il glisse au lieu de sauter. */
const GLISSE = 0.4;

/**
 * Où écrire le nom de chaque joueur à chaque image du film : au milieu du plus grand carré de son territoire, sans couvrir un
 * autre nom. À appeler une fois par image, dans l'ordre. Un joueur sans terre, ou hors du cadre, n'y est pas.
 */
export function suivreLesTerritoires(film: Pick<FilmBrutLu, "film" | "terrain">, vue: Pick<Vue, "x" | "y" | "ech" | "largeur">, tailles: ReadonlyMap<number, { w: number; h: number }>, zone: Boite, pris: readonly Boite[] = []): (proprio: Int32Array) => Map<number, Boite> {
  const { facteur, largeur, hauteur } = film.film;
  const vueDuFilm = { x: vue.x / facteur, y: vue.y / facteur, ech: vue.ech / facteur, largeur: vue.largeur };
  const joueurs = new Set(tailles.keys());
  const qui = new Uint16Array(largeur * hauteur);
  const milieux = new Map<number, { cx: number; cy: number }>();
  return (proprio) => {
    for (let c = 0; c < qui.length; c++) qui[c] = proprio[c]! >> 1;
    const terres = territoires({ largeur, hauteur, proprio: qui, terrain: film.terrain }, joueurs, vueDuFilm);
    const presents: number[] = [];
    for (const n of joueurs) {
      const centre = terres.get(n)?.centre;
      if (!centre) {
        milieux.delete(n);
        continue;
      }
      const [cx, cy] = [(centre.x - vueDuFilm.x) / vueDuFilm.ech, (centre.y - vueDuFilm.y) / vueDuFilm.ech];
      const avant = milieux.get(n);
      milieux.set(n, avant ? { cx: avant.cx + (cx - avant.cx) * GLISSE, cy: avant.cy + (cy - avant.cy) * GLISSE } : { cx, cy });
      presents.push(n);
    }
    // Toujours dans le même ordre : c'est toujours le même nom qui cède la place à l'autre.
    const boites = poserBlocs(presents.map((n) => ({ ...milieux.get(n)!, ...tailles.get(n)! })), zone, pris);
    return new Map(presents.map((n, i) => [n, boites[i]!]));
  };
}

/* ---------- L'affiche ---------- */

export interface AfficheDeps {
  etat: EtatFinal;
  /** La victoire, ses noms déjà réduits à ce que les polices savent dessiner. */
  victoire: Victory;
  tag: string;
  siteUrl: string;
  fonts: GazetteFonts;
  root: string;
  gaulois: GauloisParJoueur;
  familiers: FamiliersParJoueur;
  /** Les points sur 30 jours, par identifiant public. Vide : pas de panneau, la carte prend sa place. */
  bilans?: ReadonlyMap<string, Bilan30Jours>;
  /** Le plus utile de la partie (ou les, à égalité), par identifiant en partie : la couronne du jeu est à lui. Vide : personne. */
  plusUtiles?: ReadonlySet<string>;
  /** Le nom des autres joueurs, par identifiant en partie, déjà filtrés (`pseudos-affichables.ts`) : écrits pendant le GIF seulement. */
  autres?: ReadonlyMap<string, string>;
}

export interface Affiche {
  /** L'affiche fixe, en PNG. */
  fixe: Buffer;
  /** Le GIF de la partie, `largeur` pixels de large. Lève une erreur si le film ne se lit pas, ou passé l'heure `jusqua`. */
  conquete: (film: FilmBrutLu, largeur: number, jusqua?: number) => Promise<Buffer>;
  /** Ce que l'affiche ajoute à la description de la carte de fin : les parts des terres et les points, pour `n` Gaulois au plus. */
  mots: (n: number) => string;
}

/** « 25,9 % des terres » ; une part trop petite pour s'écrire n'est pas dite nulle. */
export const partDite = (part: number) => (part > 0 && part < 0.0005 ? "moins de 0,1 % des terres" : `${fmtDec1(part * 100)} % des terres`);

const DEGRADE = `<defs><linearGradient id="nuit" x2="0" y2="1"><stop offset="0" stop-color="#0A1230" stop-opacity=".97"/><stop offset=".62" stop-color="#0A1230" stop-opacity=".82"/><stop offset="1" stop-color="#0A1230" stop-opacity="0"/></linearGradient><linearGradient id="panneau"><stop offset="0" stop-color="#0A1230" stop-opacity="0"/><stop offset=".15" stop-color="#0A1230" stop-opacity=".97"/></linearGradient></defs>`;

/** Un calque de la taille de l'affiche, avec le dégradé de nuit de l'en-tête et du pied. */
export const calqueSvg = (dedans: string): OverlayOptions => ({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${DEGRADE}${dedans}</svg>`) });

/** Prépare l'affiche d'une victoire : la carte cadrée, les Gaulois posés, l'image fixe dessinée ; le GIF se fait à la demande. */
export async function preparerAffiche({ etat, victoire: v, tag, siteUrl, fonts, root, gaulois, familiers, bilans, plusUtiles, autres: autresNoms }: AfficheDeps): Promise<Affiche> {
  const camps = couleursDesJoueurs(etat.joueurs, new Set(v.clients ?? []), v.team ?? null);
  const nous = equipeGagnante(camps);
  const couleurs = nuances(camps, nous, etat);
  const encres = palette(couleurs, nous);
  const lignes = [
    ...(v.postes ?? []).flatMap((p) => (p.id && bilans?.has(p.id) ? [{ name: p.name, bilan: bilans.get(p.id)! }] : [])).sort((a, b) => b.bilan.gagnes - a.bilan.gagnes || (a.name < b.name ? -1 : 1)),
    // Sans pseudo public, pas de points, et la raison en rouge : le joueur sait quoi faire pour les voir.
    ...(bilans ? (v.postes ?? []).filter((p) => p.sansPseudo).map((p) => ({ name: p.name, bilan: null, sansPseudo: true })) : []),
  ];
  const icones = await chargerIconesDuJeu(root);
  const vue = cadrer(etat, nous, lignes.length > 0 ? W - PANNEAU : W);
  const enPixels = (x: number, y: number) => surLaVue(vue, x, y);

  const texte = (t: Partial<CardText> & { text: string; x: number; y: number; size: number }) => fonts.paths({ font: "strong", color: BLANC, ...t });
  const large = (t: string, font: CardFont, size: number) => fonts.width(t, font, size);

  /* Les Gaulois : du plus grand territoire au plus petit. */
  const numeros = new Map(etat.joueurs.flatMap((j) => (j.client ? [[j.client, j.n] as const] : [])));
  const postes = (v.postes ?? []).flatMap((p) => (p.client !== null && numeros.has(p.client) ? [{ ...p, client: p.client, n: numeros.get(p.client)! }] : []));
  const terres = territoires(etat, new Set(postes.map((p) => p.n)), vue);
  const surLaCarte = postes
    .flatMap((p) => {
      const t = terres.get(p.n);
      return t?.centre ? [{ ...p, part: t.part, centre: t.centre }] : [];
    })
    .sort((a, b) => b.part - a.part || a.n - b.n);
  const aPoser = await Promise.all(
    surLaCarte.map(async (p) => {
      const dessins = await personnages(p.id, gaulois, familiers, surLaCarte.length > EN_PIED_MAX);
      const taille = Math.max(23, Math.min(40, (p.centre.cote / vue.ech) * 0.3));
      const roi = plusUtiles?.has(p.client) ?? false;
      const lignes: { text: string; size: number; color?: string }[] = [fitted(p.name, "strong", taille, 18, 340, fonts.width), { text: partDite(p.part), size: taille * 0.66 }, ...(roi ? [{ text: "Le plus utile", size: taille * 0.72, color: OR_COURONNE }] : [])];
      const tete = roi ? 44 : 0;
      const largeurDessins = dessins.reduce((s, d) => s + d.largeur, 0) + Math.max(0, dessins.length - 1) * 2;
      const hauteurDessins = Math.max(0, ...dessins.map((d) => d.hauteur));
      const [cx, cy] = enPixels(p.centre.x - 0.5, p.centre.y - 0.5);
      return { ...p, tete, dessins, taille, lignes, largeurDessins, hauteurDessins, cx, cy, w: Math.max(largeurDessins, ...lignes.map((l) => large(l.text, "strong", l.size))) + 10, h: tete + hauteurDessins + taille * (lignes.length) + 6 };
    }),
  );

  /* La petite carte entière, en haut à droite, quand l'affiche n'en montre qu'une partie. */
  const mini = vue.entiere || vue.largeur * vue.ech >= etat.largeur * 0.8 ? null : await petiteCarte(etat, vue, encres);
  const zone: Boite = { x: 12, y: HAUT - 4, w: vue.largeur - 24, h: H - HAUT - BAS - 4 };
  const boites = poserBlocs(aPoser, zone, mini ? [mini.boite] : []);

  /** Une ligne écrite sur la carte, bordée de nuit pour se lire sur toutes les couleurs. */
  const cernee = (t: { text: string; x: number; y: number; size: number; color?: string }) => {
    const ligne = { ...t, anchor: "middle" as const };
    const contour = fonts.paths({ font: "strong", color: NUIT, ...ligne }).replaceAll("<path ", '<path vector-effect="non-scaling-stroke" ');
    return `<g stroke="${NUIT}" stroke-width="${nb(t.size * 0.28)}" stroke-linejoin="round">${contour}</g>${texte(ligne)}`;
  };
  let dessinDesGaulois = "";
  aPoser.forEach((p, i) => {
    const b = { ...boites[i]!, y: boites[i]!.y + p.tete };
    if (p.tete) dessinDesGaulois += icones.couronne(b.x + b.w / 2, b.y - 2, 50);
    const milieu = b.x + b.w / 2;
    let x = Math.round(milieu - p.largeurDessins / 2);
    for (const d of p.dessins) {
      dessinDesGaulois += `<image x="${x}" y="${Math.round(b.y + p.hauteurDessins - d.hauteur)}" width="${d.largeur}" height="${d.hauteur}" href="data:image/png;base64,${d.png.toString("base64")}"/>`;
      x += d.largeur + 2;
    }
    let base = b.y + p.hauteurDessins + p.taille * 0.86;
    for (const l of p.lignes) {
      dessinDesGaulois += cernee({ text: l.text, x: milieu, y: Math.round(base * 10) / 10, size: l.size, ...(l.color ? { color: l.color } : {}) });
      base += p.taille * 0.9;
    }
  });

  /** Les signes des constructions de l'équipe, dans la vue, sauf sous un Gaulois ou la petite carte. */
  const cote = (etat.batiments?.length ?? 0) > FOULE ? COTE_ICONE.serre : COTE_ICONE.grand;
  const signes = (batiments: readonly BatimentFinal[], caches: readonly Boite[], ou: Pick<Vue, "x" | "y" | "ech"> = vue, mobiles: readonly Mobile[] = []) => {
    const dedans = (px: number, py: number) => px > 0 && py > HAUT - 10 && px < vue.largeur && py < H - BAS + 10;
    const poses: [number, number][] = [];
    const dessins: string[] = [];
    // Les plus rares d'abord ; une icône presque sous une autre ne se dessine pas. Les premières posées passent devant.
    for (const [genre, x, y, n, niveau, chantier] of [...batiments].sort((a, b) => DEVANT.indexOf(b[0]) - DEVANT.indexOf(a[0]) || b[4] - a[4])) {
      const couleur = couleurs.get(n);
      const [px, py] = surLaVue(ou, x, y);
      if (!couleur || !dedans(px, py) || caches.some((o) => px > o.x - 4 && px < o.x + o.w + 4 && py > o.y - 4 && py < o.y + o.h + 4)) continue;
      if (poses.some(([a, b]) => Math.hypot(a - px, b - py) < cote * 0.62)) continue;
      poses.push([px, py]);
      const niveauDit = niveau > 1 && genre < 6 ? cernee({ text: String(niveau), x: nbre(px), y: nbre(py - cote * 0.38), size: 15 }) : "";
      dessins.push(icones.poser(genre, px, py, cote, couleur, chantier === 1) + niveauDit);
    }
    const enVol = mobiles.map((m) => {
      const [px, py] = surLaVue(ou, m.x, m.y);
      const couleur = couleurs.get(m.joueur);
      return couleur && dedans(px, py) ? icones.poser(m.code, px, py, m.code === 7 ? 30 : cote, couleur) : "";
    });
    return icones.defs + dessins.reverse().join("") + enVol.join("");
  };

  /* L'en-tête, le pied et leurs chiffres. */
  const comptesFinaux = compterBatiments(etat.batiments ?? [], nous);
  const decor = habiller({ icones, v, tag, siteUrl, comptesFinaux, lignes, horsCarte: [...(v.postes ?? []).filter((p) => !surLaCarte.some((q) => q.client === p.client)).map((p) => p.name), ...countedWords(v)], texte, fonts });

  const logo = await logoLayer(root, LOGO.cote);
  const calques: OverlayOptions[] = [...(mini ? [{ input: mini.png, left: mini.boite.x, top: mini.boite.y }] : []), ...(logo ? [{ input: logo, left: LOGO.x, top: LOGO.y }] : [])];

  /* L'image fixe : la carte peinte au double, puis réduite. */
  const fine = tramer(etat, { ...vue, ech: vue.ech / 2 }, W * 2, H * 2);
  mettreLaMer(fine, etat, MER_DU_JEU);
  const qui = new Uint16Array(fine.cases.length);
  const retombees = new Uint8Array(fine.cases.length);
  fine.cases.forEach((t, p) => {
    if (t < 0) return;
    qui[p] = etat.proprio[t]!;
    retombees[p] = etat.retombees[t]!;
  });
  const fond = await sharp(peindre(fine, qui, retombees, encres, 2), { raw: { width: W * 2, height: H * 2, channels: 3 } })
    .resize(W, H)
    .png({ compressionLevel: 1 })
    .toBuffer();
  const dessus = signes(etat.batiments ?? [], [...boites, ...(mini ? [mini.boite] : [])]);
  const fixe = await sharp(fond)
    .composite([calqueSvg(dessus + decor(v.seconds, comptesFinaux) + dessinDesGaulois), ...calques])
    .png()
    .toBuffer();

  /**
   * Le GIF, comme si on regardait la partie dans le jeu (demandes du pilote sur maquettes, 28 décembre 2026) : la carte
   * entière, le pseudo de chacun à la taille de son territoire, les constructions et les navires de tous, les explosions.
   */
  const conquete = (film: FilmBrutLu, largeur: number, jusqua = Infinity): Promise<Buffer> => {
    const place = vue.largeur;
    const libre = H - HAUT - BAS;
    const ech = Math.max(etat.largeur / place, etat.hauteur / (libre + 60));
    const entiere: Vue = { x: (etat.largeur - place * ech) / 2, y: (etat.hauteur - libre * ech) / 2 - HAUT * ech, ech, largeur: place, entiere: true };
    // Un long fleuve montré en entier ne serait plus qu'un trait : le GIF garde alors le cadre de l'affiche.
    const lisible = Math.min(etat.largeur / ech / place, etat.hauteur / ech / libre) >= PART_LISIBLE;
    const toute = lisible ? entiere : vue;
    const reserve = !lisible && mini ? [mini.boite] : [];
    const { facteur, largeur: gl, hauteur: gh } = film.film;
    const vueDuFilm = { x: toute.x / facteur, y: toute.y / facteur, ech: toute.ech / facteur, largeur: place };
    const nosNoms = new Map(postes.map((p) => [p.n, p.name] as const));
    const tousLesNoms = new Map([...[...(autresNoms ?? [])].flatMap(([client, nom]) => (numeros.has(client) ? [[numeros.get(client)!, nom] as const] : [])), ...nosNoms]);
    const qui = new Uint16Array(gl * gh);
    const suivis = new Map<number, { cx: number; cy: number; size: number }>();
    const visibles = new Set<number>();
    const rois = new Set(postes.filter((p) => plusUtiles?.has(p.client)).map((p) => p.n));
    // Deux fois plus d'images : chacune fait deux fois moins de chemin.
    const GLISSE_FINE = 0.23;
    const ecrire = (t: { text: string; x: number; y: number; size: number }, color: string, bord: string) => {
      const ligne = { ...t, anchor: "middle" as const, font: "strong" as const };
      const contour = fonts.paths({ ...ligne, color: bord }).replaceAll("<path ", '<path vector-effect="non-scaling-stroke" ');
      return `<g stroke="${bord}" stroke-width="${nb(t.size * 0.26)}" stroke-linejoin="round">${contour}</g>${fonts.paths({ ...ligne, color })}`;
    };
    const dessus = ({ secondes, debout, mobiles, explosions, proprio }: InstantDuFilm) => {
      for (let c = 0; c < qui.length; c++) qui[c] = proprio[c]! >> 1;
      const terresDuMoment = territoires({ largeur: gl, hauteur: gh, proprio: qui, terrain: film.terrain }, new Set(tousLesNoms.keys()), vueDuFilm);
      const presents: { n: number; text: string; cx: number; cy: number; size: number; w: number; h: number; gaulois: boolean }[] = [];
      for (const [n, text] of tousLesNoms) {
        const centre = terresDuMoment.get(n)?.centre;
        if (!centre) {
          suivis.delete(n);
          visibles.delete(n);
          continue;
        }
        const gaulois = nosNoms.has(n);
        const unite = large(text, "strong", 100) / 100;
        // Comme dans le jeu : le nom remplit le plus grand carré du territoire, et déborde un peu.
        const voulue = Math.min(46, ((centre.cote / vueDuFilm.ech) * 1.75) / unite);
        const but = { cx: (centre.x - vueDuFilm.x) / vueDuFilm.ech, cy: (centre.y - vueDuFilm.y) / vueDuFilm.ech, size: gaulois ? Math.max(24, voulue) : voulue };
        const avant = suivis.get(n);
        const la = avant ? { cx: avant.cx + (but.cx - avant.cx) * GLISSE_FINE, cy: avant.cy + (but.cy - avant.cy) * GLISSE_FINE, size: avant.size + (but.size - avant.size) * GLISSE_FINE } : but;
        // Un nom ne reste jamais sur une terre que son joueur a perdue, et rétrécit aussitôt avec elle.
        const [gx, gy] = [Math.floor(vueDuFilm.x + la.cx * vueDuFilm.ech), Math.floor(vueDuFilm.y + la.cy * vueDuFilm.ech)];
        if (qui[gy * gl + gx] !== n) Object.assign(la, { cx: but.cx, cy: but.cy });
        la.size = Math.min(la.size, but.size);
        suivis.set(n, la);
        // Un nom paraît à 17 pixels et ne s'efface qu'à 14 : il ne clignote pas.
        if (!gaulois && la.size < (visibles.has(n) ? 14 : 17)) {
          visibles.delete(n);
          continue;
        }
        presents.push({ n, text, ...la, w: unite * la.size + 8, h: la.size * 1.2, gaulois });
      }
      const nousLa = presents.filter((p) => p.gaulois);
      // La couronne du plus utile compte dans la place de son nom : aucun autre nom ne passe dessous.
      const couronneDe = (p: { n: number; size: number }) => (rois.has(p.n) ? Math.max(40, p.size * 1.25) : 0);
      const blocs = [...nousLa].sort((a, b) => couronneDe(b) - couronneDe(a));
      const poses = poserBlocs(blocs.map((p) => ({ ...p, cy: p.cy - couronneDe(p) * 0.4, h: p.h + couronneDe(p) * 0.8 })), zone, reserve);
      const boitesNous = nousLa.map((p) => poses[blocs.indexOf(p)]!);
      let ecrits = "";
      const prises: Boite[] = [...boitesNous, ...reserve];
      for (const p of presents.filter((q) => !q.gaulois).sort((a, b) => Number(visibles.has(b.n)) - Number(visibles.has(a.n)) || b.size - a.size)) {
        const b = { x: Math.max(zone.x, Math.min(zone.x + zone.w - p.w, p.cx - p.w / 2)), y: p.cy - p.h / 2, w: p.w, h: p.h };
        if (prises.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)) {
          visibles.delete(p.n);
          continue;
        }
        visibles.add(p.n);
        prises.push(b);
        const teinte = couleurs.get(p.n);
        ecrits += ecrire({ text: p.text, x: nbre(b.x + b.w / 2), y: nbre(b.y + b.h * 0.76), size: nbre(p.size) }, teinte ? css(mele(teinte, [255, 255, 255], 0.78)) : BLANC, teinte ? css(mele(teinte, [4, 10, 40], 0.82)) : NUIT);
      }
      nousLa.forEach((p, i) => {
        const haut = couronneDe(p) * 0.8;
        const b = { ...boitesNous[i]!, y: boitesNous[i]!.y + haut, h: p.h };
        if (haut) ecrits += icones.couronne(b.x + b.w / 2, b.y + p.size * 0.12, couronneDe(p));
        ecrits += ecrire({ text: p.text, x: nbre(b.x + b.w / 2), y: nbre(b.y + b.h * 0.76), size: nbre(p.size) }, BLANC, NUIT);
      });
      const eclats = explosions.map((e) => {
        const [x, y] = surLaVue(toute, e.x, e.y);
        return x > 0 && x < place && y > HAUT && y < H - BAS ? icones.explosion(x, y, Math.min(260, Math.max(90, (e.rayon * 3) / toute.ech)), e.age) : "";
      }).join("");
      return signes(debout, prises, toute, mobiles) + eclats + decor(secondes, compterBatiments(debout, nous)) + ecrits;
    };
    return animer({ film, largeur, jusqua, etat, vue: toute, encres, fixe, duree: v.seconds, fluide: true, calques: lisible && mini ? calques.slice(1) : calques, mer: MER_DU_JEU, dessus });
  };

  const autres = [
    ...(etat.joueurs.some((j) => couleurs.has(j.n) && !nous.has(j.n) && j.type !== "BOT") ? ["dans d'autres couleurs celles des adversaires"] : []),
    ...(etat.joueurs.some((j) => j.type === "BOT") ? ["en gris celles des robots"] : []),
  ];
  const debut = ["La carte montre la fin de la partie, rejouée par le moteur du jeu à partir de sa fiche publique : en nuances de bleu les terres de l'équipe des Gaulois", ...autres].join(", ");
  const parts = surLaCarte
    .map((p) => {
      const bilan = p.id ? bilans?.get(p.id) : undefined;
      return `${p.name}, ${partDite(p.part)}${p.client && plusUtiles?.has(p.client) ? ", le plus utile" : ""}${bilan ? `, ${pointsSignes(bilan.gagnes)} ${bilan.gagnes < 2 ? "point gagné" : "points gagnés"} sur ${JOURS_DU_BILAN} jours` : bilans && p.sansPseudo ? `, ${SANS_PSEUDO.toLowerCase().replace("openfront", "OpenFront")}` : ""}`;
    });
  const mots = (n: number) => `${debut}.${n > 0 && parts.length > 0 ? ` À la fin : ${parts.slice(0, n).join(" ; ")}.` : ""}`;
  return { fixe, conquete, mots };
}

/* ---------- Le GIF ---------- */

/** Une image du film, pour ce qui se dessine par-dessus la carte. */
export interface InstantDuFilm {
  /** Le rang de l'image dans le film. */
  rang: number;
  /** Le temps de partie écoulé, arrondi à la minute, vers le bas. */
  secondes: number;
  debout: readonly BatimentFinal[];
  /** Les bombes en vol, déjà dessinées. */
  bombes: string;
  mobiles: readonly Mobile[];
  explosions: readonly (Explosion & { age: number })[];
  /** Les cases de la grille du film : voir `FilmBrutLu.images`. À lire tout de suite. */
  proprio: Int32Array;
}
/** L'impact d'une bombe : le milieu et le rayon des cases que ses retombées viennent de toucher, sur la carte. */
export interface Explosion {
  x: number;
  y: number;
  rayon: number;
}
const vieillir = (eclats: readonly (Explosion & { age: number })[]) => eclats.map((e) => ({ ...e, age: e.age + 1 })).filter((e) => e.age < AGES_EXPLOSION);
/**
 * Les impacts entre deux images du film : les cases qui viennent de prendre des retombées, réunies par taches. Une bombe
 * arrêtée par un SAM n'en laisse aucune : elle n'explose pas à l'écran.
 */
export function impacts(avant: Uint8Array, proprio: Int32Array, largeur: number, facteur: number): Explosion[] {
  const nouvelles = new Set<number>();
  for (let c = 0; c < avant.length; c++) if (proprio[c]! & 1 && !avant[c]) nouvelles.add(c);
  const out: Explosion[] = [];
  for (const depart of nouvelles) {
    nouvelles.delete(depart);
    const tache = [depart];
    for (let i = 0; i < tache.length; i++) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const x = (tache[i]! % largeur) + dx;
          const c = tache[i]! + dy * largeur + dx;
          if (x >= 0 && x < largeur && nouvelles.delete(c)) tache.push(c);
        }
      }
    }
    // Une ou deux cases seules : un bord de tache qui bouge, pas un impact.
    if (tache.length < 4) continue;
    const x = tache.reduce((s, c) => s + (c % largeur), 0) / tache.length;
    const y = tache.reduce((s, c) => s + Math.floor(c / largeur), 0) / tache.length;
    out.push({ x: (x + 0.5) * facteur, y: (y + 0.5) * facteur, rayon: Math.sqrt(tache.length / Math.PI) * facteur });
  }
  return out;
}
export interface Animation {
  film: FilmBrutLu;
  largeur: number;
  /** L'heure après laquelle le dessin s'arrête, par une erreur. */
  jusqua?: number;
  etat: EtatFinal;
  vue: Pick<Vue, "x" | "y" | "ech">;
  encres: ReturnType<typeof palette>;
  /** L'affiche, première et dernière image du GIF. */
  fixe: Buffer;
  /** La durée de la partie, en secondes. */
  duree: number;
  calques: readonly OverlayOptions[];
  /** La couleur de la mer. Sans elle : la mer de nuit de la carte de fin. */
  mer?: Rgb;
  /** Deux fois plus d'images par seconde, et les explosions. */
  fluide?: boolean;
  dessus: (instant: InstantDuFilm) => string;
}

/** Peint l'eau d'une seule couleur ; hors de la carte aussi, sauf autour d'une carte fermée par la terre. */
function mettreLaMer(trame: Pick<Trame, "cases" | "fond" | "terre">, etat: EtatFinal, mer: Rgb): void {
  const ouverte = ouverteSurLaMer(etat.terrain, etat.largeur, etat.hauteur);
  for (let p = 0; p < trame.terre.length; p++) if (!trame.terre[p] && (trame.cases[p]! >= 0 || ouverte)) trame.fond.set(mer, p * 3);
}

/** Le GIF d'une partie : l'affiche, la partie du début à la fin, puis l'affiche. Partagé par les victoires et les défaites. */
export async function animer({ film, largeur, jusqua = Infinity, etat, vue, encres, fixe, duree, calques, mer, fluide = false, dessus }: Animation): Promise<Buffer> {
  const { film: grille } = film;
  const trame = tramer(etat, vue, W, H);
  if (mer) mettreLaMer(trame, etat, mer);
  const cellules = trame.cases.map((t) => (t < 0 ? -1 : Math.floor(Math.floor(t / etat.largeur) / grille.facteur) * grille.largeur + Math.floor((t % etat.largeur) / grille.facteur)));
  const { montrees, ms } = rythmeDuGif(duree, grille.images, fluide);
  const hauteur = Math.round((largeur * H) / W);
  // Chaque image est réduite avant d'être réunie aux autres : réduire le film réuni n'en garderait qu'une.
  const reduire = (image: Sharp) => image.png({ compressionLevel: 1 }).toBuffer().then((b) => sharp(b).resize(largeur, hauteur).png({ compressionLevel: 1 }).toBuffer());
  const finale = await reduire(sharp(fixe));
  const images = [finale];
  const delais = [MS_AFFICHE_AVANT];
  const unites = new Map<number, BatimentFinal | { bombe: number; x: number; y: number }>();
  const mobiles = new Map<number, Mobile>();
  const sous = new Uint16Array(trame.cases.length);
  const vertes = new Uint8Array(trame.cases.length);
  // En retard sur le temps donné, le GIF saute une image sur deux : il est moins fluide, mais il part. La précédente dure le double.
  const debutDuDessin = Date.now();
  let [vues, sautee] = [0, false];
  const enRetard = () => jusqua !== Infinity && vues > 4 && (Date.now() - debutDuDessin) / (jusqua - debutDuDessin) > (0.9 * vues) / montrees.size;
  const vertesAvant = new Uint8Array(grille.largeur * grille.hauteur);
  let eclats: (Explosion & { age: number })[] = [];
  let k = 0;
  // Le film est lu jusqu'au bout, même après la dernière image montrée : ses contrôles vont jusqu'à son dernier octet.
  for (const { proprio, unites: changees } of film.images()) {
    for (const { id, unite: u } of changees) {
      if (u && u.code < BATIMENTS.length) unites.set(id, [u.code, u.x, u.y, u.joueur, u.niveau, u.chantier ? 1 : 0]);
      else if (u) mobiles.set(id, { code: u.code, x: u.x, y: u.y, joueur: u.joueur });
      else mobiles.delete(id);
      if (u && u.code < BATIMENTS.length) continue;
      if (u && u.code >= PREMIERE_BOMBE) unites.set(id, { bombe: u.code, x: u.x, y: u.y });
      else unites.delete(id);
    }
    if (fluide) {
      for (const e of impacts(vertesAvant, proprio, grille.largeur, grille.facteur)) eclats.push({ ...e, age: 0 });
      for (let c = 0; c < vertesAvant.length; c++) vertesAvant[c] = proprio[c]! & 1;
    }
    if (montrees.has(k++)) {
      if (Date.now() > jusqua) throw new Error("trop long à dessiner");
      vues++;
      if (fluide && !sautee && vues < montrees.size && enRetard()) {
        sautee = true;
        delais[delais.length - 1]! += ms;
        eclats = vieillir(eclats);
        continue;
      }
      sautee = false;
      const cases = jusquAuxCotes(proprio, film.terrain, grille.largeur);
      for (let p = 0; p < cellules.length; p++) {
        const valeur = cellules[p]! < 0 ? 0 : cases[cellules[p]!]!;
        sous[p] = valeur >> 1;
        vertes[p] = valeur & 1;
      }
      const debout: BatimentFinal[] = [];
      let bombes = "";
      for (const u of unites.values()) {
        if (Array.isArray(u)) debout.push(u);
        else {
          const [x, y] = surLaVue(vue, u.x, u.y);
          bombes += `<circle cx="${nb(x)}" cy="${nb(y)}" r="${u.bombe === BOMBE_H ? 13 : 9}" fill="#FF5A1F" stroke="#FFE9A8" stroke-width="4"/>`;
        }
      }
      // Le temps écoulé est arrondi vers le bas : il ne dépasse jamais la durée de la partie.
      const secondes = Math.min(duree, Math.floor(((k - 1) * grille.pas) / 600) * 60);
      images.push(
        await reduire(
          sharp(peindre(trame, sous, vertes, encres, 2), { raw: { width: W, height: H, channels: 3 } }).composite([
            calqueSvg(dessus({ rang: k - 1, secondes, debout, bombes, mobiles: [...mobiles.values()], explosions: eclats, proprio })),
            ...calques,
          ]),
        ),
      );
      delais.push(ms);
      eclats = vieillir(eclats);
    }
  }
  images.push(finale);
  delais.push(MS_AFFICHE_APRES);
  return sharp(images, { join: { animated: true } }).gif({ delay: delais, loop: 0, effort: 6, colours: 160, dither: 0, interFrameMaxError: 5 }).toBuffer();
}

/** Assez large pour lire les noms une fois l'image ouverte ; Discord la montre à 550 pixels. */
export const LARGEUR_DU_GIF = 1_100;
/** Discord refuse un fichier joint de plus de 10 Mo : un GIF qui s'en approche laisse sa place à l'affiche. */
export const MAX_OCTETS_GIF = 8_000_000;
/** Le temps laissé aux images d'un GIF, avant sa compression. */
const MS_PAR_GIF = 75_000;

/**
 * Le GIF, sinon l'affiche fixe : pas de film, film refusé, trop long à dessiner, trop lourd. `finGifs` : l'heure après
 * laquelle le passage n'en commence plus, pour que toutes ses victoires partent à temps.
 */
export async function gifOuAffiche(affiche: Pick<Affiche, "fixe" | "conquete">, lireFilm: () => FilmBrutLu | null, partie: string, finGifs: number, log: (ligne: string) => void = console.log, quoi = "Victoires"): Promise<{ png: Uint8Array; gif: boolean }> {
  const debut = Date.now();
  try {
    if (debut > finGifs) throw new Error("plus le temps à ce passage");
    const film = lireFilm();
    if (!film) throw new Error("pas de film de la partie");
    const gif = await affiche.conquete(film, LARGEUR_DU_GIF, debut + MS_PAR_GIF);
    if (gif.length > MAX_OCTETS_GIF) throw new Error(`GIF trop lourd, ${fmtDec1(gif.length / 1e6)} Mo`);
    log(`${quoi} : GIF de la partie ${partie} fait en ${Math.round((Date.now() - debut) / 1000)} s, ${fmtDec1(gif.length / 1e6)} Mo.`);
    return { png: gif, gif: true };
  } catch (e) {
    log(`::warning::${quoi} : pas de GIF pour la partie ${partie} (${e instanceof Error ? e.message : String(e)}), l'affiche fixe part à sa place.`);
    return { png: affiche.fixe, gif: false };
  }
}

/** L'affiche d'abord, pour qui ne voit que la première image ; puis la partie ; l'affiche encore, le temps de la lire. */
const MS_AFFICHE_AVANT = 1_500;
const MS_AFFICHE_APRES = 5_000;
/**
 * Une minute de partie dure 1,25 seconde (réglé avec le pilote, 26 décembre 2026 : six secondes pour toute partie allait trop
 * vite, deux secondes par minute étaient trop longues). Au-delà de vingt minutes, le GIF accélère : 25 secondes au plus.
 */
const MS_PAR_MINUTE = 1_250;
const MS_PARTIE = { min: 6_000, max: 25_000 } as const;
/** Au moins un quart de seconde par image, et 80 images au plus : le temps de les dessiner, et le poids que Discord accepte. */
const MS_PAR_IMAGE_MIN = 250;
const IMAGES_DU_GIF = 80;
/** Un GIF fluide montre deux fois plus d'images par seconde ; au-delà de ce nombre, elles durent un peu plus. */
const IMAGES_FLUIDES = 130;

/** Le rythme du GIF d'une partie de `duree` secondes filmée en `images` images : les images montrées, du début à la fin, et leur durée. */
export function rythmeDuGif(duree: number, images: number, fluide = false): { montrees: Set<number>; ms: number } {
  const total = Math.min(MS_PARTIE.max, Math.max(MS_PARTIE.min, (duree / 60) * MS_PAR_MINUTE));
  const n = Math.min(images, fluide ? IMAGES_FLUIDES : IMAGES_DU_GIF, Math.round(total / (MS_PAR_IMAGE_MIN / (fluide ? 2 : 1))));
  const montrees = new Set(Array.from({ length: n }, (_, i) => (n === 1 ? 0 : Math.round((i * (images - 1)) / (n - 1)))));
  // Un GIF compte ses durées en centièmes de seconde.
  return { montrees, ms: Math.round(total / n / 10) * 10 };
}

/**
 * Les cases d'eau de la grille réduite prennent le territoire voisin, deux cases loin : la vraie carte, plus fine, décide où
 * est la côte, et sans cela une bande de terre sans couleur y resterait.
 */
export function jusquAuxCotes(proprio: Int32Array, terrain: Uint8Array, largeur: number): Int32Array {
  let cases = proprio;
  for (let tour = 0; tour < 2; tour++) {
    const avant = cases;
    cases = avant.slice();
    for (let c = 0; c < cases.length; c++) {
      if (avant[c] !== 0 || terrain[c]! & 0x80) continue;
      const x = c % largeur;
      cases[c] = (x > 0 ? avant[c - 1]! : 0) || (x < largeur - 1 ? avant[c + 1]! : 0) || (avant[c - largeur] ?? 0) || (avant[c + largeur] ?? 0);
    }
  }
  return cases;
}

/* ---------- La petite carte ---------- */

const MINI = { largeur: 250, hauteur: 160, marge: 28 } as const;
async function petiteCarte(etat: EtatFinal, vue: Vue, encres: ReturnType<typeof palette>): Promise<{ png: Buffer; boite: Boite }> {
  const ech = Math.max(etat.largeur / MINI.largeur, etat.hauteur / MINI.hauteur);
  const w = Math.max(24, Math.round(etat.largeur / ech));
  const h = Math.max(24, Math.round(etat.hauteur / ech));
  const trame = tramer(etat, { x: 0, y: 0, ech }, w, h);
  const qui = Uint16Array.from(trame.cases, (t) => (t < 0 ? 0 : etat.proprio[t]!));
  const cadre = { x: Math.max(1, vue.x / ech), y: Math.max(1, (vue.y + HAUT * vue.ech) / ech) };
  const fin = { x: Math.min(w - 1, (vue.x + vue.largeur * vue.ech) / ech), y: Math.min(h - 1, (vue.y + (H - BAS) * vue.ech) / ech) };
  const png = await sharp(peindre(trame, qui, new Uint8Array(w * h), encres, 0), { raw: { width: w, height: h, channels: 3 } })
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="none" stroke="${BLEU}" stroke-width="2"/><rect x="${nb(cadre.x)}" y="${nb(cadre.y)}" width="${nb(fin.x - cadre.x)}" height="${nb(fin.y - cadre.y)}" fill="none" stroke="${BLANC}" stroke-width="2.5"/></svg>`) }])
    .png()
    .toBuffer();
  return { png, boite: { x: vue.largeur - w - MINI.marge, y: HAUT + 8, w, h } };
}

/* ---------- Le panneau des points ---------- */

/** « +12,34 », « −0,22 », « 0 ». */
export const pointsSignes = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${n === 0 ? "0" : fmtScore(Math.abs(n))}`;

/**
 * Une victoire ne montre que les points gagnés : les points perdus n'enlèvent rien au clan (demande du pilote, 29 décembre 2026).
 * Une défaite (`avecPertes`, salon privé) garde le total, les gagnés et les perdus.
 */
function panneauDesPoints(toutes: Habits["lignes"], texte: Habits["texte"], fonts: GazetteFonts, avecPertes: boolean): string {
  const [gauche, droite] = [W - PANNEAU + 14, W - MARGE];
  const haut = HAUT + 44;
  const montrees = toutes.slice(0, LIGNES_MAX);
  const reste = toutes.length - montrees.length;
  const pas = Math.min(112, (H - BAS - haut - 30 - (reste > 0 ? 34 : 0)) / montrees.length);
  const taille = Math.min(34, pas * 0.36);
  let out = texte({ text: `${avecPertes ? "Leurs points" : "Points gagnés"} sur ${JOURS_DU_BILAN} jours`, x: gauche, y: haut, size: 25, color: CLAIR });
  montrees.forEach(({ name, bilan: b, sansPseudo }, i) => {
    const y = haut + 20 + i * pas;
    const [y1, y2] = [y + pas * 0.44, y + pas * 0.8];
    if (!b) {
      out += `<rect x="${gauche}" y="${nb(y)}" width="${droite - gauche}" height="1.5" fill="${BLANC}" fill-opacity=".22"/>`;
      out += texte({ ...fitted(name, "strong", taille, Math.min(18, taille), droite - gauche, fonts.width), x: gauche, y: y1 }) + texte({ ...fitted(sansPseudo ? SANS_PSEUDO : "ses parties ne se lisent pas", "strong", taille * 0.7, 10, droite - gauche, fonts.width), x: gauche, y: y2, color: sansPseudo ? ALERTE : CLAIR });
      return;
    }
    const grand = avecPertes ? b.total : b.gagnes;
    const total = pointsSignes(grand);
    const place = droite - gauche - fonts.width(total, "title", taille * 1.12) - 16;
    out += `<rect x="${gauche}" y="${nb(y)}" width="${droite - gauche}" height="1.5" fill="${BLANC}" fill-opacity=".22"/>`;
    out += texte({ ...fitted(name, "strong", taille, Math.min(18, taille), place, fonts.width), x: gauche, y: y1 }) + texte({ text: total, x: droite, y: y1, size: taille * 1.12, font: "title", anchor: "end", color: couleurDesPoints(grand) });
    const petit = taille * 0.7;
    out += texte({ text: `${fmtInt(b.victoires)} V  ${fmtInt(b.defaites)} D`, x: gauche, y: y2, size: petit, color: CLAIR });
    if (!avecPertes) return;
    const perdus = pointsSignes(b.perdus);
    out += texte({ text: perdus, x: droite, y: y2, size: petit, anchor: "end", color: couleurDesPoints(b.perdus, CLAIR) }) + texte({ text: pointsSignes(b.gagnes), x: droite - fonts.width(perdus, "strong", petit) - 20, y: y2, size: petit, anchor: "end", color: couleurDesPoints(b.gagnes, CLAIR) });
  });
  if (reste > 0) out += texte({ text: `et ${reste} ${reste > 1 ? "autres" : "autre"}`, x: gauche, y: haut + 20 + montrees.length * pas + 28, size: 22, color: CLAIR });
  return out;
}

/* ---------- L'en-tête et le pied ---------- */

interface Habits {
  icones?: IconesDuJeu | null;
  v: Victory;
  tag: string;
  siteUrl: string;
  comptesFinaux: readonly number[];
  /** Les lignes du panneau des points, dans l'ordre où il les montre. */
  lignes: readonly { name: string; bilan: Bilan30Jours | null; sansPseudo?: boolean }[];
  /** Les Gaulois que la carte ne montre pas (plus de terre, ou hors du cadre), puis ceux qui sont seulement comptés : dans l'en-tête. */
  horsCarte: readonly string[];
  texte: (t: Partial<CardText> & { text: string; x: number; y: number; size: number }) => string;
  fonts: GazetteFonts;
  /** Une défaite (`defaite-affiche.ts`) : ses points, négatifs ou nuls. `comptesFinaux` sont alors ceux de l'équipe au plus fort ; `carte` : elle est dessinée. */
  defaite?: { points: number; carte: boolean };
}

/**
 * Prépare l'en-tête et le pied, et rend de quoi les écrire à un instant de la partie : le temps écoulé et les constructions de
 * l'équipe changent, rien ne bouge, chaque chiffre ayant la place de sa valeur finale.
 */
export function habiller({ icones, v, tag, siteUrl, comptesFinaux, lignes, horsCarte, texte, fonts, defaite }: Habits): (secondes: number, comptes: readonly number[]) => string {
  const large = (t: string, font: CardFont, size: number) => fonts.width(t, font, size);
  let fixe = lignes.length > 0 ? `<rect x="${W - PANNEAU - 60}" width="${PANNEAU + 60}" height="${H}" fill="url(#panneau)"/>` : "";
  fixe += `<rect width="${W}" height="${HAUT + 50}" fill="url(#nuit)"/><g transform="translate(0 ${H}) scale(1 -1)"><rect width="${W}" height="${BAS + 70}" fill="url(#nuit)"/></g>`;

  // À droite : le format et l'heure, les clans en face, ceux qui n'ont plus de terre.
  const droite = [
    { ...fitted(`${v.format ? `${formatLabel(v.format)} · ` : ""}${victoryWhen(v)}`, "strong", 26, 20, 640, fonts.width), color: CLAIR },
    ...(v.rivals.length > 0 ? [{ ...fitted(`contre ${v.rivals.map(rivalTag).join(" ")}`, "strong", 26, 18, 640, fonts.width), color: ROUGE }] : []),
    ...(horsCarte.length > 0 ? [{ ...fitted(`avec ${horsCarte.join(", ")}`, "strong", 24, 18, 640, fonts.width), color: BLEU }] : []),
  ];
  droite.forEach((l, i) => (fixe += texte({ ...l, x: W - MARGE, y: 62 + i * 40, anchor: "end" })));
  const place = W - MARGE - 168 - 30 - Math.max(...droite.map((l) => large(l.text, "strong", l.size)));
  fixe += texte({ text: (defaite ? `Défaite de [${tag}]` : victoryTitle(tag)).toUpperCase(), x: 168, y: defaite ? 54 : 62, size: 26, font: "monoStrong", color: defaite ? PERTE : BLEU, tracking: 0.06 });
  fixe += texte({ ...fitted(mapLabel(v.map), "title", 72, 34, place, fonts.width), x: 166, y: 134, font: "title" });

  // Le panneau : les points de chacun en grand, dessous ses victoires et ses défaites ; pour une défaite, aussi ce qu'il a gagné et perdu.
  if (lignes.length > 0) fixe += panneauDesPoints(lignes, texte, fonts, defaite !== undefined);

  // Au pied : les chiffres de la partie à gauche, les constructions à droite, serrés ensemble si la ligne déborde.
  const stateres = STATERES_SUR_LES_VICTOIRES && !defaite ? stateresDeVictoire(v.points, v.gaulois) : 0;
  const chiffres = [
    ...(defaite ? [{ valeur: pointsSignes(defaite.points), nom: defaite.points > -2 ? "point" : "points", piece: false, duree: false, couleur: couleurDesPoints(defaite.points) }] : []),
    { valeur: fmtInt(v.gaulois), nom: `Gaulois sur ${fmtInt(v.players)}`, piece: false, duree: false },
    ...(v.points === null ? [] : [{ valeur: `+${fmtScore(v.points)}`, nom: v.points < 2 ? "point" : "points", piece: false, duree: false, couleur: couleurDesPoints(v.points) }]),
    { valeur: tileLength(v.seconds), nom: "de partie", piece: false, duree: true },
    ...(stateres > 0 ? [{ valeur: fmtInt(stateres), nom: fmtCount(stateres, "statère").replace(/^\S+\s/, ""), piece: true, duree: false }] : []),
  ];
  const genres = comptesFinaux.flatMap((n, genre) => (n > 0 ? [{ genre, n, nom: BATIMENTS[genre]![n > 1 ? 1 : 0] }] : []));
  const mesurer = (s: number) => ({
    chiffres: chiffres.map((c) => Math.max((c.piece ? 42 : 0) + large(c.valeur, "title", 58 * s), large(c.nom, "strong", 24 * s))),
    genres: genres.map((g) => Math.max(large(g.nom, "strong", 22 * s), 28 * s + large(fmtInt(g.n), "title", 36 * s))),
  });
  const total = (m: ReturnType<typeof mesurer>, s: number) => m.chiffres.reduce((a, b) => a + b + 46 * s, 0) + m.genres.reduce((a, b) => a + b + 28 * s, 0);
  let s = 1;
  while (s > 0.5 && total(mesurer(s), s) > W - 2 * MARGE) s -= 0.05;
  const mesures = mesurer(s);
  const y = H - 112;

  const ecrits: ((secondes: number, comptes: readonly number[]) => string)[] = [];
  let x = MARGE;
  chiffres.forEach((c, i) => {
    const a = x;
    if (c.piece) fixe += coinRects(a, y - 38, 16, 2).map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${r.color}"/>`).join("");
    fixe += texte({ text: c.nom, x: a, y: y + 34, size: 24 * s, color: CLAIR });
    const valeur = (t: string) => texte({ text: t, x: a + (c.piece ? 42 : 0), y, size: 58 * s, font: "title", color: "couleur" in c ? c.couleur : BLANC });
    if (c.duree) ecrits.push((secondes) => valeur(tileLength(secondes)));
    else fixe += valeur(c.valeur);
    x += mesures.chiffres[i]! + 46 * s;
  });
  x = W - MARGE;
  for (let i = genres.length - 1; i >= 0; i--) {
    const { genre, nom } = genres[i]!;
    const a = x - mesures.genres[i]!;
    fixe += (icones ? icones.poser(genre, a + 10 * s, y - 13 * s, 26 * s, COULEUR_GAULOIS) : signe(genre, a + 10 * s, y - 13 * s, 10 * s, css(COULEUR_GAULOIS))) + texte({ text: nom, x: a, y: y + 34, size: 22 * s, color: CLAIR });
    ecrits.push((_, comptes) => texte({ text: fmtInt(comptes[genre] ?? 0), x: a + 28 * s, y, size: 36 * s, font: "title" }));
    x = a - 28 * s;
  }

  // Le crédit d'OpenFront, en entier : la mention, la licence, l'adresse de la source et celle de la licence.
  fixe += texte({ text: defaite ? "Réservé à l'équipe gauloise" : shownAddress(siteUrl, "/parties"), x: MARGE, y: H - 40, size: 21, font: "body", color: PALE });
  fixe += texte({ text: defaite?.carte === false ? `Nom de la carte : ${OPENFRONT_CREDIT}, CC BY-SA 4.0` : FINAL_NOTE, x: W - MARGE, y: H - 42, size: 18, font: "body", color: PALE, anchor: "end" });
  fixe += texte({ text: creditAddresses(v.map, (ligne) => large(ligne, "body", 17) <= W - 2 * MARGE), x: W - MARGE, y: H - 16, size: 17, font: "body", color: PALE, anchor: "end" });
  return (secondes, comptes) => fixe + ecrits.map((e) => e(secondes, comptes)).join("");
}

/* ---------- La description ---------- */

/**
 * La description de l'image, dans la limite de Discord : autant de Gaulois détaillés que la place le permet, pour que le crédit
 * d'OpenFront, à la fin, y soit toujours entier.
 */
export function descriptionDeLAffiche(v: Victory, tag: string, affiche: Pick<Affiche, "mots">, gif: boolean): string {
  let texte = "";
  for (let n = EN_PIED_MAX; n >= 0; n--) {
    texte = victoryImageAlt(v, tag, true, undefined, `${gif ? "Image animée : la partie du début à la fin, puis sa carte de fin. " : ""}${affiche.mots(n)}`);
    if (texte.endsWith("CC BY-SA 4.0.")) break;
  }
  return texte;
}
