/**
 * L'affiche d'une victoire sur Discord, et son GIF (choix du pilote sur maquettes, 26 décembre 2026 : « Oui, mets le GIF »).
 *
 * L'affiche : la carte de fin de la partie rejouée, dans l'habillage de `victoire-decor.ts` ; chaque Gaulois du village et son familier debout sur
 * leur territoire, avec le nom porté dans la partie et la part des terres ; les constructions de l'équipe, chacune son signe ;
 * les clans en face ; les chiffres de la partie au pied ; à droite, les points gagnés de chacun sur 30 jours (`bilan-30-jours.ts`) ;
 * le suivi des défaites, lui, montre aussi les perdus et le total. Le GIF : l'affiche d'abord (ce qu'on voit si Discord n'anime pas
 * l'image), la partie du début à la fin, l'affiche encore, puis le plus utile au milieu de la carte (`victoire-finale.ts`).
 *
 * Seuls les membres du clan que nomme déjà la victoire (`Victory.postes`) ont leur nom sur l'affiche : jamais un porteur du tag
 * hors du clan. Pendant le GIF, les autres joueurs aussi (demande du pilote, 28 décembre 2026 : « comme si je jouais »), sous
 * leur pseudo filtré par `pseudos-affichables.ts`. Les icônes sont celles du jeu, CC BY-SA 4.0 (`icones-du-jeu.ts`). Le
 * terrain vient des cartes du jeu (CC BY-SA 4.0) : l'image porte tout le crédit, comme celle d'avant (`victoires-image.ts`),
 * qui reste le secours. Voir NOTICE.md.
 */
import { AGES_EXPLOSION, chargerIconesDuJeu } from "./icones-du-jeu";
import sharp, { type OverlayOptions, type Sharp } from "sharp";
import type { Familier } from "../../supabase/functions/code-discord/familiers/familier.ts";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";
import { octetsDeLaCouleur } from "./banniere-image";
import { JOURS_DU_BILAN, type Bilan30Jours } from "./bilan-30-jours";
import { ECHELLE_DU_GAULOIS } from "./carte-familier-pose";
import { couleursDesJoueurs, mele, ouverteSurLaMer, type BatimentFinal, type EtatFinal, type Rgb } from "./carte-finale";
import type { FamiliersParJoueur } from "./familiers-joueurs";
import { casesDuGaulois, type Tenue } from "./gaulois";
import { gauloisEtSonFamilier, type Ensemble } from "./gaulois-et-familier";
import { fmtDec1, fmtScore } from "./format";
import type { GauloisParJoueur } from "./gaulois-joueurs";
import { BUST_CUT, tenueOf } from "./gaulois-sprite";
import { fitted, logoLayer, type CardFont, type CardText, type GazetteFonts } from "./gazette-image";
import type { FilmBrutLu } from "./rejeu/film-brut";
import { AFFICHE, cadrer, CADRE_DE_VICTOIRE, equipeGagnante, nuances, palette, peindre, poserBlocs, territoires, tramer, type Boite, type Trame, type Vue } from "./victoire-carte";
import { BLANC, css, decorDeVictoire, NUIT, PANNEAU, SANS_PSEUDO, type LigneDuPanneau } from "./victoire-decor";
import { casesInconnues, finaleDeVictoire, gauloisSeul, ROIS_MAX, type ImageDuGif, type Roi } from "./victoire-finale";
import type { Poste, Victory } from "./victoires";
import { countedWords } from "./victoires-discord";
import { victoryImageAlt } from "./victoires-image";

export { ALERTE, GAIN, PANNEAU, SANS_PSEUDO } from "./victoire-decor";

const { largeur: W, hauteur: H } = AFFICHE;
const { haut: HAUT, bas: BAS } = CADRE_DE_VICTOIRE;
const BLEU = "#8FB4FF";
/** L'orange d'une perte, déjà celui d'une baisse sur les images du robot. */
export const PERTE = "#FF9A4A";
const LOGO = { x: 32, y: 26, cote: 112 } as const;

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
/** Combien de constructions finies de chaque genre tient l'équipe. */
export function compterBatiments(batiments: readonly BatimentFinal[], nous: ReadonlySet<number>): number[] {
  const comptes = BATIMENTS.map(() => 0);
  for (const [genre, , , n, , chantier] of batiments) if (nous.has(n) && !chantier) comptes[genre]!++;
  return comptes;
}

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
/** Sur l'affiche d'une victoire, dessinée plus grand que le GIF : deux pixels une fois réduite. */
const CASE_DE_L_AFFICHE = 3;
/** Au-delà, en buste : tous doivent tenir sur la carte. */
const EN_PIED_MAX = 6;
const CONTOUR = 3;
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

/**
 * Le Gaulois d'un membre avec son familier, monté, à côté ou derrière, prêt à poser. Un familier qui échoue est seulement
 * absent. Sans Gaulois : rien, ou avec `inconnu` un Gaulois gris au point d'interrogation. `parCase` : pixels par case.
 */
export async function personnages(id: string | null, gaulois: GauloisParJoueur, familiers: FamiliersParJoueur, enBuste: boolean, { parCase = CASE, inconnu = false }: { parCase?: number; inconnu?: boolean } = {}): Promise<Autocollant[]> {
  try {
    const tenue = tenueOf(gaulois, id);
    if (!tenue || !id) {
      if (!inconnu) return [];
      const lui = gauloisSeul(casesInconnues(enBuste), parCase, enBuste);
      return [await autocollant(lui.points, lui.largeur, lui.hauteur)];
    }
    const familier = familierDe(familiers.get(id) ?? "");
    const { points, largeur, hauteur } = (familier && avecSonFamilier(tenue, familier, enBuste, parCase)) || gauloisSeul(casesDuGaulois(tenue), parCase, enBuste);
    return [await autocollant(points, largeur, hauteur)];
  } catch {
    return [];
  }
}

function avecSonFamilier(tenue: Tenue, familier: Familier, enBuste: boolean, parCase: number): Ensemble | null {
  try {
    return gauloisEtSonFamilier(casesDuGaulois(tenue), familier, parCase / ECHELLE_DU_GAULOIS, enBuste ? { coupe: BUST_CUT, partDuFamilier: EN_BUSTE } : {});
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
  siteUrl: string;
  fonts: GazetteFonts;
  root: string;
  gaulois: GauloisParJoueur;
  familiers: FamiliersParJoueur;
  /** Les points sur 30 jours, par identifiant public. Vide : pas de panneau, la carte prend sa place. */
  bilans?: ReadonlyMap<string, Bilan30Jours>;
  /** Le plus utile de la partie (ou les, à égalité), par identifiant en partie : la couronne du jeu est à lui. Vide : personne. */
  plusUtiles?: ReadonlySet<string>;
  /** Son score d'utilité, pour la fin du GIF. `null` : pas de score. */
  utilite?: number | null;
  /** Les bannières des membres (`bannieres-joueurs.ts`), par identifiant public : celle du plus utile se déroule derrière lui. */
  bannieres?: ReadonlyMap<string, { id: string }>;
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
export async function preparerAffiche({ etat, victoire: v, siteUrl, fonts, root, gaulois, familiers, bilans, plusUtiles, utilite = null, bannieres, autres: autresNoms }: AfficheDeps): Promise<Affiche> {
  const camps = couleursDesJoueurs(etat.joueurs, new Set(v.clients ?? []), v.team ?? null);
  const nous = equipeGagnante(camps);
  const couleurs = nuances(camps, nous, etat);
  const encres = palette(couleurs, nous);
  const numeros = new Map(etat.joueurs.flatMap((j) => (j.client ? [[j.client, j.n] as const] : [])));
  /** Sa ligne au panneau, avec la couleur de ses terres. */
  const ligneDe = (p: Poste, bilan: Bilan30Jours | null): LigneDuPanneau => ({ name: p.name, bilan, couleur: p.client === null ? undefined : couleurs.get(numeros.get(p.client) ?? -1), roi: p.client !== null && (plusUtiles?.has(p.client) ?? false) });
  const lignes: LigneDuPanneau[] = [
    ...(v.postes ?? []).flatMap((p) => (p.id && bilans?.has(p.id) ? [{ ...ligneDe(p, null), bilan: bilans.get(p.id)! }] : [])).sort((a, b) => b.bilan.gagnes - a.bilan.gagnes || (a.name < b.name ? -1 : 1)),
    // Sans pseudo public, pas de points, et la raison en rouge : le joueur sait quoi faire pour les voir.
    ...(bilans ? (v.postes ?? []).filter((p) => p.sansPseudo).map((p) => ({ ...ligneDe(p, null), sansPseudo: true })) : []),
  ];
  const icones = await chargerIconesDuJeu(root);
  const vue = cadrer(etat, nous, lignes.length > 0 ? W - PANNEAU : W, CADRE_DE_VICTOIRE);
  const enPixels = (x: number, y: number) => surLaVue(vue, x, y);

  const texte = (t: Partial<CardText> & { text: string; x: number; y: number; size: number }) => fonts.paths({ font: "strong", color: BLANC, ...t });
  const large = (t: string, font: CardFont, size: number) => fonts.width(t, font, size);

  /* Les Gaulois : du plus grand territoire au plus petit. */
  const postes = (v.postes ?? []).flatMap((p) => (p.client !== null && numeros.has(p.client) ? [{ ...p, client: p.client, n: numeros.get(p.client)! }] : []));
  const terres = territoires(etat, new Set(postes.map((p) => p.n)), vue, CADRE_DE_VICTOIRE);
  const surLaCarte = postes
    .flatMap((p) => {
      const t = terres.get(p.n);
      return t?.centre ? [{ ...p, part: t.part, centre: t.centre }] : [];
    })
    .sort((a, b) => b.part - a.part || a.n - b.n);
  const enBuste = surLaCarte.length > EN_PIED_MAX;
  const aPoser = await Promise.all(
    surLaCarte.map(async (p) => {
      const dessins = await personnages(p.id, gaulois, familiers, enBuste, { parCase: CASE_DE_L_AFFICHE, inconnu: true });
      const taille = Math.max(27, Math.min(46, (p.centre.cote / vue.ech) * 0.3));
      const roi = plusUtiles?.has(p.client) ?? false;
      const lignes = [fitted(p.name, "strong", taille, 18, 340, fonts.width), { text: partDite(p.part), size: taille * 0.72 }];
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
  const cernee = (t: { text: string; x: number; y: number; size: number }) => {
    const ligne = { ...t, anchor: "middle" as const };
    const contour = fonts.paths({ font: "strong", color: NUIT, ...ligne }).replaceAll("<path ", '<path vector-effect="non-scaling-stroke" ');
    return `<g stroke="${NUIT}" stroke-width="${nb(t.size * 0.28)}" stroke-linejoin="round">${contour}</g>${texte(ligne)}`;
  };
  /** Le nom de chacun, sa part, sa couronne ; `dessins` : lui aussi. Le GIF le pose après coup, en vrais pixels, pour qu'il reste net. */
  const gauloisDebout = aPoser.map((p, i) => {
    let [dessins, mots] = ["", ""];
    const b = { ...boites[i]!, y: boites[i]!.y + p.tete };
    if (p.tete) mots += icones.couronne(b.x + b.w / 2, b.y - 2, 50);
    const milieu = b.x + b.w / 2;
    let x = Math.round(milieu - p.largeurDessins / 2);
    for (const d of p.dessins) {
      dessins += `<image x="${x}" y="${Math.round(b.y + p.hauteurDessins - d.hauteur)}" width="${d.largeur}" height="${d.hauteur}" href="data:image/png;base64,${d.png.toString("base64")}"/>`;
      x += d.largeur + 2;
    }
    let base = b.y + p.hauteurDessins + p.taille * 0.86;
    for (const l of p.lignes) {
      mots += cernee({ text: l.text, x: milieu, y: nbre(base), size: l.size });
      base += p.taille * 0.9;
    }
    return { dessins, mots, pieds: { x: milieu, y: b.y + p.hauteurDessins } };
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
  const decor = decorDeVictoire({ icones, v, siteUrl, comptesFinaux, lignes, horsCarte: [...(v.postes ?? []).filter((p) => !surLaCarte.some((q) => q.client === p.client)).map((p) => p.name), ...countedWords(v)], fonts });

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
  const alAffiche = (gaulois: string) => sharp(fond).composite([calqueSvg(dessus + decor(v.seconds, comptesFinaux) + gaulois), ...calques]);
  const fixe = await alAffiche(gauloisDebout.map((g) => g.dessins + g.mots).join("")).png().toBuffer();

  /**
   * Le GIF, comme si on regardait la partie dans le jeu (demandes du pilote sur maquettes, 28 décembre 2026) : la carte
   * entière, le pseudo de chacun à la taille de son territoire, les constructions et les navires de tous, les explosions.
   */
  const conquete = async (film: FilmBrutLu, largeur: number, jusqua = Infinity): Promise<Buffer> => {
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
      const terresDuMoment = territoires({ largeur: gl, hauteur: gh, proprio: qui, terrain: film.terrain }, new Set(tousLesNoms.keys()), vueDuFilm, CADRE_DE_VICTOIRE);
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

    /* L'affiche à la taille du GIF : les Gaulois y sont posés après la réduction, à un nombre entier de pixels par case. */
    const k = largeur / W;
    const nets = await Promise.all(aPoser.map((p) => personnages(p.id, gaulois, familiers, enBuste, { parCase: Math.max(1, Math.round((CASE * largeur) / LARGEUR_DU_GIF)), inconnu: true })));
    const nette = async (garde: (n: number) => boolean) => {
      const gardes = aPoser.flatMap((p, i) => (garde(p.n) ? [i] : []));
      const reduite = await sharp(await alAffiche(gardes.map((i) => gauloisDebout[i]!.mots).join("")).png({ compressionLevel: 1 }).toBuffer()).resize(largeur, Math.round((largeur * H) / W)).png({ compressionLevel: 1 }).toBuffer();
      const poses = gardes.flatMap((i) => nets[i]!.map((d) => ({ input: d.png, left: Math.max(0, Math.round(gauloisDebout[i]!.pieds.x * k - d.largeur / 2)), top: Math.max(0, Math.round(gauloisDebout[i]!.pieds.y * k - d.hauteur)) })));
      return sharp(reduite).composite(poses).png({ compressionLevel: 1 }).toBuffer();
    };
    const grandis = postes.filter((p) => rois.has(p.n)).slice(0, ROIS_MAX);
    const lesRois = grandis.map((p): Roi => ({ name: p.name, id: p.id, couleur: couleurs.get(p.n), banniere: (p.id && bannieres?.get(p.id)?.id) || null, depart: gauloisDebout[aPoser.findIndex((q) => q.n === p.n)]?.pieds ?? null }));
    let fin: ImageDuGif[] = [];
    if (lesRois.length > 0) {
      try {
        fin = await finaleDeVictoire({ sansRois: await nette((n) => !grandis.some((p) => p.n === n)), largeur, place, fonts, gaulois, familiers, rois: lesRois, utilite });
      } catch (e) {
        console.log(`::warning::Victoires : la fin du GIF ne se dessine pas (${e instanceof Error ? e.message : String(e)}), il finit sur l'affiche.`);
      }
    }
    return animer({ film, largeur, jusqua, etat, vue: toute, encres, fixe: await nette(() => true), fin, couleurs: 256, duree: v.seconds, fluide: true, calques: lisible && mini ? calques.slice(1) : calques, mer: MER_DU_JEU, dessus });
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
  /** L'affiche, première et dernière image du GIF ; réduite s'il le faut. */
  fixe: Buffer;
  /** Ce qui suit la dernière affiche. */
  fin?: readonly ImageDuGif[];
  /** Le nombre de couleurs de chaque image. */
  couleurs?: number;
  /** Au-delà, le GIF est refait plus léger. */
  maxOctets?: number;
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

/** Le GIF d'une partie : l'affiche, la partie du début à la fin, puis l'affiche, et ce qui la suit. Partagé par les victoires et les défaites. */
export async function animer({ film, largeur, jusqua = Infinity, etat, vue, encres, fixe, fin = [], couleurs = COULEURS_SOBRES, maxOctets = MAX_OCTETS_GIF, duree, calques, mer, fluide = false, dessus }: Animation): Promise<Buffer> {
  const { film: grille } = film;
  const trame = tramer(etat, vue, W, H);
  if (mer) mettreLaMer(trame, etat, mer);
  const cellules = trame.cases.map((t) => (t < 0 ? -1 : Math.floor(Math.floor(t / etat.largeur) / grille.facteur) * grille.largeur + Math.floor((t % etat.largeur) / grille.facteur)));
  const { montrees, ms } = rythmeDuGif(duree, grille.images, fluide);
  const hauteur = Math.round((largeur * H) / W);
  // Chaque image est réduite avant d'être réunie aux autres : réduire le film réuni n'en garderait qu'une.
  const reduire = (image: Sharp) => image.png({ compressionLevel: 1 }).toBuffer().then((b) => sharp(b).resize(largeur, hauteur).png({ compressionLevel: 1 }).toBuffer());
  const finale = await reduire(sharp(fixe));
  const images: Buffer[] = [finale];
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
  images.push(finale, ...fin.map((i) => i.png));
  delais.push(fin.length > 0 ? MS_AVANT_LA_FIN : MS_AFFICHE_APRES, ...fin.map((i) => i.ms));
  const reunir = (n: number, colours: number, delay = delais.slice(0, n)) => sharp(images.slice(0, n), { join: { animated: true } }).gif({ delay, loop: 0, effort: 6, colours, dither: 0, interFrameMaxError: 5 }).toBuffer();
  let gif = await reunir(images.length, couleurs);
  // Trop lourd pour Discord : moins de couleurs, puis sans sa fin, plutôt que pas de GIF du tout.
  if (gif.length > maxOctets && couleurs > COULEURS_SOBRES) gif = await reunir(images.length, COULEURS_SOBRES);
  const sansFin = images.length - fin.length;
  if (gif.length > maxOctets && fin.length > 0) gif = await reunir(sansFin, COULEURS_SOBRES, [...delais.slice(0, sansFin - 1), MS_AFFICHE_APRES]);
  return gif;
}

/** Assez large pour lire les noms une fois l'image ouverte ; Discord la montre à 550 pixels. */
export const LARGEUR_DU_GIF = 1_100;
/** Discord refuse un fichier joint de plus de 10 Mo : un GIF qui s'en approche laisse sa place à l'affiche. */
export const MAX_OCTETS_GIF = 8_000_000;
/** Le nombre de couleurs d'une image de GIF, sauf demande contraire. */
const COULEURS_SOBRES = 160;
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
/** Suivie de la fin, l'affiche dure moins. */
const MS_AVANT_LA_FIN = 2_000;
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

/* ---------- Les points, en mots ---------- */

/** « +12,34 », « −0,22 », « 0 ». */
export const pointsSignes = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${n === 0 ? "0" : fmtScore(Math.abs(n))}`;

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
