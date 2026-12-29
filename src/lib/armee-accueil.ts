/**
 * L'armée du haut de l'accueil, « La charge du clan » (maquette validée par le pilote le 29 décembre 2026) : une planche
 * d'images et ses mesures, fabriquées à la construction du site avec les vrais dessins du jeu. À pied, les Gaulois des
 * membres au pseudo public, les plus victorieux d'abord ; en selle, les membres qui montrent une monture sur leur carte,
 * puis des cavaliers sans nom de joueur (`anonyme`), dits « Une monture du jeu ». Aucun identifiant de joueur n'y entre.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { BOSS } from "../../supabase/functions/code-discord/duel/contenu/boss";
import { cadreDuFamilier } from "../../supabase/functions/code-discord/familiers/familier";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index";
import { CLE_MODELE, changerObjet } from "../../supabase/functions/code-discord/gaulois";
import { MONTURES } from "./carte-familier-pose";
import { TENUE_DE_DEPART, casesDuGaulois, type Tenue } from "./gaulois";
import * as G from "./jeu/gestes-armes";
import { beteSellee, gauloisMonte } from "./monture";

export interface MembreDeLArmee {
  nom: string;
  victoires: number | null;
  tenue: Tenue;
  familier: string | null;
  /** Son arme s'anime quand il frappe : quatorze dessins de plus. */
  geste: boolean;
}
/** Un Gaulois de la planche. Les noms sont courts : la page en porte plusieurs dizaines. */
export interface SoldatDeLArmee {
  n: string;
  /** Ses victoires sous le tag ; `null` : inconnues, ou pas un joueur. */
  v: number | null;
  /** L'axe et le bas du dessin, puis son image de repos, suivie de huit images de course. */
  ax: number;
  b: number;
  i: number;
  /** Le geste : première image, durée, instant du coup, nombre d'images, axe et bas. */
  g?: number;
  du?: number;
  imp?: number;
  gn?: number;
  gax?: number;
  gb?: number;
  /** Un cavalier : taille d'un point, à terre (1) ou en vol (2), sa place, et sa taille sous la souris. */
  k?: number;
  cav?: 1 | 2;
  id?: string;
  anonyme?: 1;
  w?: number;
  hh?: number;
}
export interface DonneesDeLArmee {
  L: number;
  H: number;
  f: [number, number, number, number][];
  gens: SoldatDeLArmee[];
  boss: { id: string; titre: string; pal: string[]; c: string; nu: string }[];
}
interface Dessin {
  w: number;
  h: number;
  d: Uint8ClampedArray;
}

const COURSE = 8;
const GESTE = 14;
const LARGEUR = 2048;
/** Une planche plus haute ne tiendrait pas dans la mémoire d'image de certains téléphones. */
const HAUTEUR_MAX = 4096;
const A_PIED = 52;
const CASES = 48;
const RANGEES = 64;
const pi2 = Math.PI * 2;
const borne = (v: number): number => Math.max(0, Math.min(1, v));

/** Les boss de la scène, dans l'ordre où ils se relèvent. */
export const BOSS_DE_L_ACCUEIL = ["dragon", "givre", "magma", "ovni", "squelette"] as const;

/** Les places en selle, avec la tenue du cavalier sans nom qui la garde tant qu'aucun membre ne la prend. */
const PLACES: readonly [monture: string, tenue: Record<string, string>][] = [
  ["dragon-rouge", { tete: "heaume-couronne", haut: "armure-dragon", bas: "jambieres-ecailles", pieds: "bottes-ecarlates", arme: "epee-flamboyante", barbe: "tressee", teinte_cheveux: "roux" }],
  ["griffon", { tete: "casque-or", haut: "armure-doree", bas: "jupe-guerre-or", pieds: "bottes-or", arme: "lance-ceremonie", barbe: "grande" }],
  ["cerf-aux-bois-d-or", { tete: "casque-soleil", haut: "manteau-hermine", bas: "braies-or", pieds: "bottes-or", arme: "epee-or", barbe: "grande", teinte_cheveux: "noir" }],
  ["bison-des-forets", { tete: "casque-apparat", haut: "cape-chef", bas: "braies-or", pieds: "bottes-soleil", arme: "masse-ailettes", barbe: "grande", teinte_cheveux: "roux" }],
  ["taureau-noir-aux-cornes-de-bronze", { tete: "casque-criniere", haut: "armure-os", bas: "braies-flammes", pieds: "bottes-ecarlates", arme: "trident", barbe: "grande", teinte_cheveux: "noir" }],
  ["loup-gris", { tete: "casque-crete", haut: "cape-chef", bas: "jambieres-bronze", pieds: "bottes-neige", arme: "epee-bronze", barbe: "courte" }],
  ["loup-de-brume", { tete: "couronne-givre", haut: "cape-etoilee", bas: "jambieres-bronze", pieds: "bottes-neige", arme: "epee-bronze", barbe: "tressee", teinte_cheveux: "guede" }],
  ["cerf-blanc", { tete: "couronne", haut: "manteau-hermine", bas: "braies-royales", pieds: "bottes-couronnees", arme: "epee-or", barbe: "courte" }],
  ["cheval-de-trait", { tete: "casque-crete", haut: "cuirasse-bronze", bas: "jambieres-bronze", pieds: "bottes-or", arme: "etendard", barbe: "moustache" }],
  ["licorne", { tete: "chapeau-panache", haut: "torque-or", bas: "braies-royales", pieds: "bottes-plumes", arme: "trident", barbe: "tressee" }],
];
const EN_VOL = new Set(["dragon-rouge", "griffon"]);

const neuf = (w: number, h: number): Dessin => ({ w, h, d: new Uint8ClampedArray(w * h * 4) });
const teindre = (im: Dessin, x: number, y: number, couleur: string): void => {
  const n = parseInt(couleur.slice(1), 16);
  im.d.set([n >> 16, (n >> 8) & 255, n & 255, 255], (y * im.w + x) * 4);
};
const copier = (vers: Dessin, x: number, y: number, de: Dessin, i: number, j: number): void => {
  if (x < 0 || y < 0 || x >= vers.w || y >= vers.h) return;
  const s = (j * de.w + i) * 4;
  if (de.d[s + 3]! > 127) vers.d.set(de.d.subarray(s, s + 4), (y * vers.w + x) * 4);
};
const deCases = (cases: readonly (string | null)[], w: number, h: number): Dessin => {
  const o = neuf(w, h);
  cases.forEach((c, k) => c && teindre(o, k % w, Math.floor(k / w), c));
  return o;
};

/** Une image de course : les jambes passent l'une devant l'autre, le corps monte et descend. */
function courir(im: Dessin, ax: number, f: number): Dessin {
  const marge = 8, o = neuf(im.w + 2 * marge, im.h + 3), genou = im.h - 13, bas = f % 4 < 2 ? 1 : 0, avance = 2;
  for (const jambe of [1, 0]) {
    const u = (f / COURSE + jambe * 0.5) % 1, pose = u < 0.5;
    const pas = pose ? 5 * (1 - u * 4) : 5 * ((u - 0.5) * 4 - 1), leve = pose ? 0 : Math.round(Math.sin((u - 0.5) * pi2) * 4);
    for (let y = genou - 1; y < im.h; y++) {
      const s = borne((y - genou + 1) / 9), dx = Math.round(avance * (1 - s) + pas * s), dy = Math.round(bas * (1 - s) - leve * s);
      for (let x = 0; x < im.w; x++) if (Math.abs(x - ax) <= 15 && (jambe ? x < ax : x >= ax)) copier(o, x + dx + marge, y + dy + 2, im, x, y);
    }
  }
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (y < genou || Math.abs(x - ax) > 15) copier(o, x + avance + marge, y + bas + 2, im, x, y);
  return o;
}

/** Un cavalier, tourné vers le boss : au repos, puis huit images de galop ou de battement d'ailes. Deux points par case. */
function enSelle(monture: string, tenue: Tenue): { dessins: Dessin[]; w: number; hh: number; nom: string } | null {
  const f = familierDe(monture), m = MONTURES[monture], bete = f && beteSellee(f), cadre = f && cadreDuFamilier(f), g = f && gauloisMonte(casesDuGaulois(tenue), f);
  if (!f || !m || !bete || !cadre || !g) return null;
  const vol = EN_VOL.has(monture), dragon = monture === "dragon-rouge";
  const laBete = (x: number, y: number): string | null => (x < cadre.gauche || x > cadre.droite || y < cadre.haut || y > cadre.bas ? null : (bete.cases[(y - cadre.haut) * bete.largeur + x - cadre.gauche] ?? null));
  const bas = cadre.bas + 1, ventre = Math.min(bas - 7, m.y + Math.round(13 / m.g) + 4), milieu = m.x - 1;
  const pose = (n: number): (string | null)[] => {
    const o = new Array<string | null>(64 * 70).fill(null), ph = (n / COURSE) * pi2;
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const c = laBete(x, y);
        if (!c) continue;
        if (vol || n === 0 || y < ventre) {
          o[(y + 3) * 64 + x] = c;
          continue;
        }
        const devant = x < milieu, s = (y - ventre + 1) / (bas - ventre), q = ph + (devant ? 0 : Math.PI * 0.85) + (((devant ? x - cadre.gauche : x - milieu) >> 3) % 2 ? 0.8 : 0);
        const dx = Math.round((Math.sin(q) * 6 * s) / m.g), dy = -Math.round(((Math.max(0, Math.cos(q)) * 4) / m.g) * s);
        o[(y + dy + 3) * 64 + Math.max(0, Math.min(63, x + dx))] = c;
      }
    return o;
  };
  const x0 = vol ? -84 : Math.min((cadre.gauche - m.x) * m.g - 6, -25), x1 = vol ? 84 : Math.max((cadre.droite + 1 - m.x) * m.g + 6, 25);
  const y0 = vol ? -92 : Math.min((cadre.haut - 3 - m.y) * m.g, -(52 - g.haut) - 1), y1 = (bas - m.y) * m.g + 1;
  const w = Math.ceil((x1 - x0) * 2), h = Math.ceil((y1 - y0) * 2);
  // Les ailes, ouvertes des deux côtés : la même aile du dessin, tournée
  const aile = (ux: number, uy: number, n: number): string | null => {
    const attache = dragon ? [40, 37] : [27, 31], bout = dragon ? [62, 2] : [47, 1], e = m.g * (dragon ? 2.15 : 2.5), an = 0.1 + 0.5 * Math.sin((n / COURSE) * pi2);
    for (const cote of [1, -1]) {
      const wx = ux * cote - 5, wy = uy + 14, rx = wx * Math.cos(an) + wy * Math.sin(an), ry = -wx * Math.sin(an) + wy * Math.cos(an);
      const x = Math.floor(attache[0]! + rx / e), y = Math.floor(attache[1]! + ry / (e * (0.86 + 0.14 * Math.cos((n / COURSE) * pi2))));
      if (rx < 0 || x > bout[0]! || y < bout[1]! || y > attache[1]!) continue;
      const c = laBete(x, y);
      if (c) return c;
    }
    return null;
  };
  const dessins = Array.from({ length: COURSE + 1 }, (_, n) => {
    const corps = pose(n), im = neuf(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const ux = x0 + (x + 0.5) / 2, uy = y0 + (y + 0.5) / 2, u = Math.floor((ux + 24) * 4), v = Math.floor((uy + 52 - g.haut) * 4);
        let c = u >= 0 && u < 192 && v >= 0 && v < g.hauteur * 4 ? (g.cases[v * 192 + u] ?? null) : null;
        const X = Math.floor(m.x + ux / m.g), Y = Math.floor(m.y + uy / m.g) + 3;
        if (!c && X >= 0 && X < 64 && Y >= 0 && Y < 70 && !(dragon && X >= 40 && Y - 3 < m.y)) c = corps[Y * 64 + X] ?? null;
        if (!c && vol) c = aile(ux, uy, n);
        if (c) teindre(im, w - 1 - x, y, c);
      }
    return im;
  });
  return { dessins, w: Math.round((x1 - x0) / 2), hh: Math.round(y1 - y0), nom: f.nom };
}

/** Qui monte quoi : un membre prend la place de sa monture, sinon la première place à terre encore sans nom. */
export function placerLesCavaliers(membres: readonly MembreDeLArmee[]): Map<string, MembreDeLArmee> {
  const prises = new Map<string, MembreDeLArmee>();
  const montes = membres.filter((m) => m.familier && MONTURES[m.familier]);
  for (const m of montes) if (PLACES.some(([p]) => p === m.familier) && !prises.has(m.familier!)) prises.set(m.familier!, m);
  for (const m of montes) {
    if ([...prises.values()].includes(m) || EN_VOL.has(m.familier!)) continue;
    const libre = PLACES.find(([p]) => !EN_VOL.has(p) && !prises.has(p));
    if (libre) prises.set(libre[0], m);
  }
  return prises;
}

function lesBoss(): DonneesDeLArmee["boss"] {
  const emplacements = ["arme", "tete", "haut", "pieds", "bas"] as const;
  return BOSS_DE_L_ACCUEIL.map((id) => {
    const b = BOSS.find((x) => x.id === id);
    if (!b) throw new Error(`Boss inconnu : ${id}`);
    let tenue: Tenue = { ...TENUE_DE_DEPART, [CLE_MODELE]: id };
    b.main.forEach((objet, i) => {
      tenue = changerObjet(tenue, emplacements[i]!, objet);
    });
    const cases = casesDuGaulois(tenue), sansArme = casesDuGaulois(changerObjet(tenue, "arme", "aucune"));
    const pal = [...new Set(cases.filter((c) => c !== null))];
    return { id, titre: b.titre, pal, c: cases.map((c) => (c === null ? "." : String.fromCharCode(48 + pal.indexOf(c)))).join(""), nu: sansArme.map((c) => (c ? "1" : "0")).join("") };
  });
}

/** La planche et ses mesures. */
export async function fabriquerLArmee(membres: readonly MembreDeLArmee[]): Promise<{ planche: Buffer; donnees: DonneesDeLArmee }> {
  const dessins: Dessin[] = [], gens: SoldatDeLArmee[] = [], enselles = placerLesCavaliers(membres), assis = new Set(enselles.values());
  for (const m of membres.filter((x) => !assis.has(x)).slice(0, A_PIED)) {
    const cases = casesDuGaulois(m.tenue);
    // Rogné à ce qui est dessiné, avec la place de courir
    let gauche = CASES, droite = 0;
    cases.forEach((c, k) => {
      if (!c) return;
      gauche = Math.min(gauche, k % CASES);
      droite = Math.max(droite, k % CASES);
    });
    if (gauche > droite) continue;
    const plein = deCases(cases, CASES, RANGEES), im = neuf(droite - gauche + 1, RANGEES), ax = CASES / 2 - gauche;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) copier(im, x, y, plein, x + gauche, y);
    const s: SoldatDeLArmee = { n: m.nom, v: m.victoires, ax: ax + 8, b: 2, i: dessins.length };
    const repos = neuf(im.w + 16, im.h + 3);
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) copier(repos, x + 8, y + 2, im, x, y);
    // Au repos, les pieds sont une rangée plus haut que l'image : même bas que la course
    dessins.push(repos);
    for (let f = 0; f < COURSE; f++) dessins.push(courir(im, ax, f));
    if (m.geste) {
      const corps = G.dessinsDuGaulois(m.tenue), arme = m.tenue["arme"] ?? "aucune", famille = G.familleDeLArme(arme), duree = G.dureeDuGeste(famille, arme);
      Object.assign(s, { g: dessins.length, du: duree, imp: G.instantDeLImpact(famille, arme) ?? 450, gn: GESTE, gax: G.MILIEU_DU_GAULOIS, gb: G.IMAGE_DU_GESTE.hauteur - G.MARGES.haut - RANGEES });
      for (let k = 0; k < GESTE; k++) {
        const i = G.imageDeLaPose(corps, G.poseDuGeste(famille, ((k + 0.5) / GESTE) * duree, { arme }));
        dessins.push(deCases(i.cases, i.largeur, i.hauteur));
      }
    }
    gens.push(s);
  }
  for (const [place, tenue] of PLACES) {
    const m = enselles.get(place), c = enSelle(m?.familier ?? place, m?.tenue ?? { ...TENUE_DE_DEPART, ...tenue });
    if (!c) continue;
    gens.push({ n: m?.nom ?? c.nom, v: m?.victoires ?? null, ax: Math.round(c.dessins[0]!.w / 2), b: 2, i: dessins.length, k: 0.5, cav: EN_VOL.has(place) ? 2 : 1, id: place, ...(m ? {} : { anonyme: 1 as const }), w: c.w, hh: c.hh });
    dessins.push(...c.dessins);
  }
  // Du plus haut au plus petit, en rangées
  const f: DonneesDeLArmee["f"] = dessins.map((d) => [0, 0, d.w, d.h]);
  let x = 1, y = 1, rangee = 0;
  for (const i of dessins.map((_, k) => k).sort((a, b) => dessins[b]!.h - dessins[a]!.h)) {
    const d = dessins[i]!;
    if (x + d.w + 2 > LARGEUR) {
      x = 1;
      y += rangee + 2;
      rangee = 0;
    }
    f[i] = [x, y, d.w, d.h];
    x += d.w + 2;
    rangee = Math.max(rangee, d.h);
  }
  const H = y + rangee + 1;
  if (H > HAUTEUR_MAX) throw new Error(`La planche de l'accueil est trop haute : ${H}`);
  const pixels = Buffer.alloc(LARGEUR * H * 4);
  dessins.forEach((d, i) => {
    for (let j = 0; j < d.h; j++) Buffer.from(d.d.buffer, j * d.w * 4, d.w * 4).copy(pixels, ((f[i]![1] + j) * LARGEUR + f[i]![0]) * 4);
  });
  const planche = await sharp(pixels, { raw: { width: LARGEUR, height: H, channels: 4 } }).webp({ lossless: true, effort: 6 }).toBuffer();
  return { planche, donnees: { L: LARGEUR, H, f, gens, boss: lesBoss() } };
}

/** L'adresse change avec ce que la planche montre : un Gaulois rhabillé ne reste pas dans le cache du navigateur. */
export const versionDeLArmee = (planche: Buffer, donnees: DonneesDeLArmee): string => createHash("sha256").update(planche).update(JSON.stringify(donnees)).digest("hex").slice(0, 10);
