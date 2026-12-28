/**
 * Le Gaulois sur sa monture (demande du pilote, 28 décembre 2026 : « des montures genre dragon », « deux jambes », « jolie,
 * sensé et logique »). Deux dessins : la bête, avec son tapis de selle et l'ombre des jambes, et le Gaulois assis, dont ce
 * que l'encolure cache est déjà effacé. Posés l'un sur l'autre par `carte-familier-pose.ts`, ils s'ajustent. Sans image ni
 * navigateur : sert aux cartes du site, à « Mon Gaulois » et aux images de Discord.
 */
import { FAMILIER_HAUTEUR, FAMILIER_LARGEUR, cadreDuFamilier, casesDuFamilier, type Familier } from "../../supabase/functions/code-discord/familiers/familier.ts";
import { MONTURES, RANGEE_DE_L_ASSISE, type Monture } from "./carte-familier-pose";
import { GAULOIS_HAUTEUR, GAULOIS_LARGEUR, TENUE_DE_DEPART, casesDuGaulois } from "./gaulois";

export type Cases = (string | null)[];
/** Le Gaulois assis est dessiné quatre fois plus fin : la bête n'a pas le même grain que lui, sa découpe doit la suivre. */
export const FINESSE = 4;
const L = GAULOIS_LARGEUR;
const H = GAULOIS_HAUTEUR;

/** La monture de ce familier, ou `null` s'il ne se monte pas. */
export const montureDe = (id: string | null | undefined): Monture | null => (id && Object.hasOwn(MONTURES, id) ? MONTURES[id]! : null);

const ton = (couleur: string, k: number): string =>
  k === 1 ? couleur : "#" + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(couleur.slice(i, i + 2), 16) * k)).toString(16).padStart(2, "0")).join("");

/** La première rangée dessinée du Gaulois : le haut de sa tête ou de sa coiffe. */
export const hautDuGaulois = (cases: readonly (string | null)[]): number => Math.max(0, Math.floor(cases.findIndex((c) => c !== null) / L));

/**
 * Les jambes assises, face à nous, rangée par rangée depuis la 47e : la rangée du Gaulois debout qu'on y reprend, l'écart
 * des genoux, la lumière. Hanches, genoux qui avancent (éclairés), dessous des cuisses (à l'ombre), tibias, bottes.
 */
const PREMIERE = 47;
const RANGS: readonly (readonly [source: number, ecart: number, lumiere: number])[] = [
  [47, 0, 1], [48, 0, 1], [49, 0, 1], [50, 0, 1], [51, 1, 1.12], [52, 2, 1.16], [53, 2, 1.12], [53, 2, 1], [54, 2, 0.62],
  [55, 2, 0.8], [56, 2, 0.85], [57, 2, 0.9], [58, 2, 1], [60, 2, 1], [61, 2, 1], [62, 2, 1], [63, 2, 1],
];
export function jambesAssises(debout: readonly (string | null)[]): Cases {
  const jambes: Cases = new Array<string | null>(L * H).fill(null);
  RANGS.forEach(([source, ecart, lumiere], r) => {
    for (let x = 14; x < 34; x++) {
      if (source < 51 && (x < 15 || x > 32)) continue;
      // Entre les jambes, rien : on y voit la selle.
      if (ecart && (x === 23 || x === 24)) continue;
      const c = debout[source * L + x];
      if (c) jambes[(PREMIERE + r) * L + (x < 24 ? x - ecart + 1 : x + ecart - 1)] = ton(c, lumiere);
    }
  });
  return jambes;
}

/** Ce qui dépasse du dos passe derrière le Gaulois. */
const derriere = (m: Monture, x: number, y: number): boolean => y < m.y && x >= m.cou;

/** La bête et son tapis, sur sa grille entière, sans l'ombre des jambes. */
function avecTapis(familier: Familier, m: Monture): Cases {
  const bete = casesDuFamilier(familier);
  if (m.nue) return bete;
  const selle = [...bete];
  const demi = Math.round(12.5 / m.g);
  const bas = m.y + Math.round(13 / m.g) + 3;
  for (let x = m.x - demi; x < m.x + demi; x++) {
    let dos = m.y - 3;
    while (dos < FAMILIER_HAUTEUR && !bete[dos * FAMILIER_LARGEUR + x]) dos++;
    const bord = x === m.x - demi || x === m.x + demi - 1;
    for (let y = Math.max(dos, m.y - 2); dos < FAMILIER_HAUTEUR && y <= bas; y++) {
      selle[y * FAMILIER_LARGEUR + x] = y === bas || bord ? "#4a1016" : y === bas - 2 ? "#f2d878" : y >= bas - 3 ? "#e6b93c" : x < m.x ? "#b3263a" : "#98202f";
    }
  }
  return selle;
}

/** Les jambes de la tenue de départ : l'ombre portée est la même pour toutes les tenues. */
let jambesDeBase: Cases | null = null;

/** La bête prête à être montée, rognée comme `familierAPoser` ; `null` si elle ne se monte pas. */
export function beteSellee(familier: Familier): { largeur: number; hauteur: number; cases: Cases } | null {
  const m = montureDe(familier.id);
  const cadre = cadreDuFamilier(familier);
  if (!m || !cadre) return null;
  const selle = avecTapis(familier, m);
  const ombre = new Set<number>();
  (jambesDeBase ??= jambesAssises(casesDuGaulois(TENUE_DE_DEPART))).forEach((c, i) => {
    const rangee = Math.floor(i / L);
    if (!c || rangee < RANGEE_DE_L_ASSISE) return;
    const x = Math.round(m.x + ((i % L) - L / 2) / m.g);
    const y = Math.round(m.y + (rangee - RANGEE_DE_L_ASSISE) / m.g);
    for (const [dx, dy] of [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2]] as const) if (!derriere(m, x + dx, y + dy)) ombre.add((y + dy) * FAMILIER_LARGEUR + x + dx);
  });
  for (const i of ombre) if (selle[i]) selle[i] = ton(selle[i], 0.62);
  const cases: Cases = [];
  for (let y = cadre.haut; y <= cadre.bas; y++) for (let x = cadre.gauche; x <= cadre.droite; x++) cases.push(selle[y * FAMILIER_LARGEUR + x] ?? null);
  return { largeur: cadre.droite - cadre.gauche + 1, hauteur: cadre.bas - cadre.haut + 1, cases };
}

/**
 * Le Gaulois assis sur sa monture, sans elle : `cases` est FINESSE fois plus fin que `largeur` sur `hauteur`, qui restent en
 * cases du Gaulois. La grille garde toute sa largeur et ses pieds ; seules les rangées vides du haut sont ôtées.
 */
export function gauloisMonte(debout: readonly (string | null)[], familier: Familier): { largeur: number; hauteur: number; haut: number; cases: Cases } | null {
  const m = montureDe(familier.id);
  if (!m) return null;
  const bete = avecTapis(familier, m);
  const jambes = jambesAssises(debout);
  const haut = hautDuGaulois(debout);
  const cases: Cases = [];
  for (let v = haut * FINESSE; v < H * FINESSE; v++) {
    for (let u = 0; u < L * FINESSE; u++) {
      const [cx, cy] = [Math.floor(u / FINESSE), Math.floor(v / FINESSE)];
      const jambe = jambes[cy * L + cx];
      if (jambe) {
        cases.push(jambe);
        continue;
      }
      const buste = cy < RANGEE_DE_L_ASSISE + 5 ? (debout[cy * L + cx] ?? null) : null;
      const x = Math.floor(m.x + ((u + 0.5) / FINESSE - L / 2) / m.g);
      const y = Math.floor(m.y + ((v + 0.5) / FINESSE - RANGEE_DE_L_ASSISE) / m.g);
      const cache = x >= 0 && x < FAMILIER_LARGEUR && y >= 0 && y < FAMILIER_HAUTEUR && !derriere(m, x, y) && Boolean(bete[y * FAMILIER_LARGEUR + x]);
      cases.push(cache ? null : buste);
    }
  }
  return { largeur: L, hauteur: H - haut, haut, cases };
}
