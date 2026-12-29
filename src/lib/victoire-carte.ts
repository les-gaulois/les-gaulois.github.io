/**
 * La carte de l'affiche d'une victoire (choix du pilote, 26 décembre 2026 : une image « plus précise », puis « mets le GIF ») :
 * où regarder la carte, comment peindre ses territoires, où poser chaque Gaulois. Des calculs seuls, sans police ni fichier ;
 * l'affiche et le GIF sont dans `victoire-affiche.ts`.
 *
 * Les couleurs et le bord des territoires viennent de `carte-dessin.ts`, repris d'OpenFront : voir son en-tête et NOTICE.md.
 * © OpenFront and Contributors.
 */
import { COULEUR_EQUIPE, COULEUR_GAULOIS, couleurBord, couleurDeFond, estTerre, HORS_CARTE, mele, MER_FINALE, ouverteSurLaMer, sature, type EtatFinal, type Rgb } from "./carte-finale";

/** L'affiche : la forme du cadre où Discord montre une image (550 sur 350), et ce que l'en-tête et le pied couvrent. */
export const AFFICHE = { largeur: 1600, hauteur: 1018, haut: 150, bas: 172 } as const;
/** Ce que l'en-tête et le pied couvrent ; `carte` : la hauteur d'une carte montrée en entier, qui passe un peu dessous. */
export interface Cadre {
  haut: number;
  bas: number;
  carte: number;
}
const CADRE: Cadre = { haut: AFFICHE.haut, bas: AFFICHE.bas, carte: 750 };
/** Une victoire a un en-tête et un pied plus bas (maquette du 29 décembre 2026) : la carte y gagne. */
export const CADRE_DE_VICTOIRE: Cadre = { haut: 140, bas: 118, carte: 770 };
/** Au plus cinq pixels par case : au-delà, il n'y aurait plus que de gros carrés. */
const ZOOM_MAX = 5;
/** La part des territoires laissée de côté à chaque bord : un îlot lointain ne doit pas empêcher de regarder de près. */
const ILOTS = 0.004;

/** Ce que l'affiche montre de la carte : la case du coin haut gauche, et les cases par pixel. */
export interface Vue {
  x: number;
  y: number;
  ech: number;
  /** La largeur que rien ne couvre, en pixels : celle de l'affiche, moins le panneau des points. */
  largeur: number;
  /** La carte est montrée en entier. */
  entiere: boolean;
}

/** Le cadre : là où est l'équipe gagnante, ou la carte entière si elle est presque partout. `place` : la largeur libre. */
export function cadrer(etat: Pick<EtatFinal, "largeur" | "hauteur" | "proprio">, nous: ReadonlySet<number>, place: number = AFFICHE.largeur, cadre: Cadre = CADRE): Vue {
  const { largeur, hauteur, proprio } = etat;
  const colonnes = new Uint32Array(largeur);
  const lignes = new Uint32Array(hauteur);
  let total = 0;
  for (let y = 0, i = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++, i++) {
      if (proprio[i] === 0 || !nous.has(proprio[i]!)) continue;
      colonnes[x]!++;
      lignes[y]!++;
      total++;
    }
  }
  const libre = AFFICHE.hauteur - cadre.haut - cadre.bas;
  const entiere = Math.max(largeur / place, hauteur / cadre.carte);
  const toute: Vue = { x: (largeur - place * entiere) / 2, y: (hauteur - libre * entiere) / 2 - cadre.haut * entiere, ech: entiere, largeur: place, entiere: true };
  if (total === 0) return toute;
  const borne = (comptes: Uint32Array, part: number) => {
    let somme = 0;
    for (let i = 0; i < comptes.length; i++) if ((somme += comptes[i]!) >= total * part) return i;
    return comptes.length - 1;
  };
  const [x0, x1] = [borne(colonnes, ILOTS), borne(colonnes, 1 - ILOTS) + 1];
  const [y0, y1] = [borne(lignes, ILOTS), borne(lignes, 1 - ILOTS) + 1];
  const ech = Math.max(((x1 - x0) * 1.12) / place, ((y1 - y0) * 1.12) / libre, 1 / ZOOM_MAX);
  if (ech >= entiere) return toute;
  // Au milieu de l'équipe, sans sortir de la carte tant qu'elle est plus grande que la place.
  const caler = (milieu: number, vu: number, max: number) => (vu >= max ? (max - vu) / 2 : Math.min(Math.max(0, milieu - vu / 2), max - vu));
  return { x: caler((x0 + x1) / 2, place * ech, largeur), y: caler((y0 + y1) / 2, libre * ech, hauteur) - cadre.haut * ech, ech, largeur: place, entiere: false };
}

/** Une nuance par joueur dans la couleur de son camp, pour les autres équipes. */
const NUANCES = [0, 0.24, -0.2, 0.4, -0.34, 0.12];
/**
 * Les bleus de l'équipe des Gaulois, du plus foncé au presque blanc et du turquoise au bleu roi (le pilote, 26 décembre 2026 :
 * « des nuances de bleu plus prononcé qu'on arrive bien a distinguer les terres de chaque joueurs »). Ni violet ni vert : ce
 * sont les couleurs d'autres équipes et des retombées.
 */
export const BLEUS: readonly Rgb[] = [
  [20, 84, 255],
  [150, 214, 255],
  [16, 44, 150],
  [0, 176, 232],
  [214, 236, 255],
  [62, 110, 170],
  [98, 146, 255],
  [0, 116, 160],
];
/** Deux bleus plus éloignés que cela se distinguent d'un coup d'œil : au-delà, on préfère le moins employé. */
const ECART_FRANC = 130;
const ecart = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * La couleur de chaque joueur : dans l'équipe `nous`, du plus grand territoire au plus petit, le bleu le plus éloigné de ceux
 * de ses voisins ; chez les autres, une nuance de la couleur de leur équipe.
 */
export function nuances(couleurs: ReadonlyMap<number, Rgb>, nous: ReadonlySet<number>, carte: Pick<EtatFinal, "largeur" | "proprio">): Map<number, Rgb> {
  const rangs = new Map<Rgb, number>();
  const out = new Map<number, Rgb>();
  for (const [n, c] of couleurs) {
    if (nous.has(n)) continue;
    const rang = rangs.get(c) ?? 0;
    rangs.set(c, rang + 1);
    const t = NUANCES[rang % NUANCES.length]!;
    out.set(n, mele(c, t > 0 ? [255, 255, 255] : [4, 10, 40], Math.abs(t)));
  }
  const tailles = new Map<number, number>([...nous].map((n) => [n, 0]));
  const voisins = new Map<number, Set<number>>([...nous].map((n) => [n, new Set()]));
  const { largeur, proprio } = carte;
  for (let i = 0; i < proprio.length; i++) {
    const n = proprio[i]!;
    if (n === 0 || !nous.has(n)) continue;
    tailles.set(n, tailles.get(n)! + 1);
    for (const m of [(i + 1) % largeur ? proprio[i + 1]! : 0, proprio[i + largeur] ?? 0]) {
      if (m === n || m === 0 || !nous.has(m)) continue;
      voisins.get(n)!.add(m);
      voisins.get(m)!.add(n);
    }
  }
  const emplois = BLEUS.map(() => 0);
  for (const n of [...nous].sort((a, b) => tailles.get(b)! - tailles.get(a)! || a - b)) {
    const poses = [...voisins.get(n)!].map((m) => out.get(m)).filter((c): c is Rgb => c !== undefined);
    let mieux = { franc: -1, emplois: Infinity, k: 0 };
    BLEUS.forEach((bleu, k) => {
      const franc = Math.min(ECART_FRANC, ...poses.map((c) => ecart(bleu, c)));
      if (franc > mieux.franc || (franc === mieux.franc && emplois[k]! < mieux.emplois)) mieux = { franc, emplois: emplois[k]!, k };
    });
    emplois[mieux.k]!++;
    out.set(n, BLEUS[mieux.k]!);
  }
  return out;
}

/** L'équipe gagnante : les joueurs peints dans le bleu des Gaulois ou de leur équipe. */
export const equipeGagnante = (couleurs: ReadonlyMap<number, Rgb>): Set<number> => new Set([...couleurs].filter(([, c]) => c === COULEUR_GAULOIS || c === COULEUR_EQUIPE).map(([n]) => n));

/** Le fond d'une vue, calculé une fois : la case sous chaque pixel (-1 hors de la carte), sa couleur sans territoire, et si c'est une terre. */
export interface Trame {
  largeur: number;
  hauteur: number;
  cases: Int32Array;
  fond: Uint8Array;
  terre: Uint8Array;
}
export function tramer(etat: Pick<EtatFinal, "largeur" | "hauteur" | "terrain">, vue: Pick<Vue, "x" | "y" | "ech">, largeur: number, hauteur: number): Trame {
  const cases = new Int32Array(largeur * hauteur);
  const fond = new Uint8Array(largeur * hauteur * 3);
  const terre = new Uint8Array(largeur * hauteur);
  const dehors = ouverteSurLaMer(etat.terrain, etat.largeur, etat.hauteur) ? MER_FINALE : HORS_CARTE;
  for (let y = 0, p = 0; y < hauteur; y++) {
    const ty = Math.floor(vue.y + (y + 0.5) * vue.ech);
    for (let x = 0; x < largeur; x++, p++) {
      const tx = Math.floor(vue.x + (x + 0.5) * vue.ech);
      const dedans = tx >= 0 && ty >= 0 && tx < etat.largeur && ty < etat.hauteur;
      const t = dedans ? ty * etat.largeur + tx : -1;
      cases[p] = t;
      const octet = dedans ? etat.terrain[t]! : 0;
      if (estTerre(octet)) terre[p] = 1;
      fond.set(dedans ? couleurDeFond(octet) : dehors, p * 3);
    }
  }
  return { largeur, hauteur, cases, fond, terre };
}

/** Les couleurs prêtes à peindre, par petit numéro. */
export interface Palette {
  plein: Float32Array;
  bord: Float32Array;
  /** 0 : pas de couleur ; 1 : un autre joueur ; 2 : l'équipe gagnante. */
  camp: Uint8Array;
}
export function palette(couleurs: ReadonlyMap<number, Rgb>, nous: ReadonlySet<number>): Palette {
  const n = Math.max(0, ...couleurs.keys()) + 1;
  const p: Palette = { plein: new Float32Array(n * 3), bord: new Float32Array(n * 3), camp: new Uint8Array(n) };
  for (const [k, c] of couleurs) {
    p.plein.set(sature(c), k * 3);
    p.bord.set(couleurBord(couleurBord(c)), k * 3);
    p.camp[k] = nous.has(k) ? 2 : 1;
  }
  return p;
}

/** Les territoires de l'équipe gagnante ressortent ; ceux des autres laissent voir un peu plus le terrain. */
const OPACITE_EQUIPE = 0.8;
const OPACITE_AUTRES = 0.66;
/** Le front : là où l'équipe gagnante touche une terre qui n'est pas à elle. */
const FRONT: Rgb = [240, 246, 255];
/** Un vert plus doux que celui de la vignette (`COULEUR_RETOMBEES`) : en grand, il couvrait les territoires. */
const RETOMBEES: Rgb = [70, 200, 90];
const OPACITE_RETOMBEES = 0.42;
const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/**
 * Peint les territoires sur la trame, trois octets par pixel. `qui` : le petit numéro du propriétaire sous chaque pixel ;
 * `retombees` : 1 là où il y en a ; `epaisseur` : celle des bords, en pixels.
 */
export function peindre(trame: Trame, qui: Uint16Array, retombees: Uint8Array, couleurs: Palette, epaisseur: number): Uint8Array {
  const { largeur, hauteur, terre } = trame;
  const { plein, bord, camp } = couleurs;
  const out = trame.fond.slice();
  const campDe = (n: number) => camp[n] ?? 0;
  for (let y = 0, p = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++, p++) {
      if (!terre[p]) continue;
      const n = qui[p]!;
      const mien = campDe(n);
      if (mien !== 0) {
        let auBord = false;
        let front = false;
        for (let d = 1; d <= epaisseur; d++) {
          for (const [dx, dy] of VOISINS) {
            const vx = x + dx * d;
            const vy = y + dy * d;
            if (vx < 0 || vy < 0 || vx >= largeur || vy >= hauteur) continue;
            const q = vy * largeur + vx;
            if (qui[q] === n && terre[q]) continue;
            auBord = true;
            if (mien === 2 && terre[q] && campDe(qui[q]!) !== 2) front = true;
          }
        }
        const a = auBord ? 1 : mien === 2 ? OPACITE_EQUIPE : OPACITE_AUTRES;
        for (let k = 0; k < 3; k++) {
          const c = front ? FRONT[k]! : auBord ? bord[n * 3 + k]! : plein[n * 3 + k]!;
          out[p * 3 + k] = Math.round(out[p * 3 + k]! * (1 - a) + c * a);
        }
      }
      if (retombees[p]) for (let k = 0; k < 3; k++) out[p * 3 + k] = Math.round(out[p * 3 + k]! * (1 - OPACITE_RETOMBEES) + RETOMBEES[k]! * OPACITE_RETOMBEES);
    }
  }
  return out;
}

/** Une case de terre qui se conquiert : ni eau, ni bord infranchissable de la carte (magnitude 31). */
export const seConquiert = (octet: number) => estTerre(octet) && (octet & 0x1f) !== 31;

export interface Territoire {
  /** Sa part des terres de la carte, de 0 à 1. */
  part: number;
  /** Le milieu du plus grand carré qu'il tient dans la vue, en cases, et son côté. `null` : rien dans la vue. */
  centre: { x: number; y: number; cote: number } | null;
}
/** La part des terres de chaque joueur demandé, et où se tenir sur son territoire. Un joueur sans terre n'y est pas. */
export function territoires(etat: Pick<EtatFinal, "largeur" | "hauteur" | "proprio" | "terrain">, joueurs: ReadonlySet<number>, vue: Pick<Vue, "x" | "y" | "ech" | "largeur">, cadre: Cadre = CADRE): Map<number, Territoire> {
  const { largeur, hauteur, proprio, terrain } = etat;
  const dansLaVue = (x: number, y: number) => {
    const px = (x - vue.x) / vue.ech;
    const py = (y - vue.y) / vue.ech;
    return px >= 0 && px <= vue.largeur && py >= cadre.haut && py <= AFFICHE.hauteur - cadre.bas;
  };
  let terres = 0;
  const cases = new Map<number, number>();
  const centres = new Map<number, { x: number; y: number; cote: number }>();
  // Le côté du plus grand carré d'un même joueur dont chaque case est le coin bas droit : deux lignes suffisent.
  let avant = new Uint16Array(largeur);
  let ligne = new Uint16Array(largeur);
  for (let y = 0, i = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++, i++) {
      if (seConquiert(terrain[i]!)) terres++;
      const n = proprio[i]!;
      if (n === 0 || !joueurs.has(n) || !seConquiert(terrain[i]!)) {
        ligne[x] = 0;
        continue;
      }
      cases.set(n, (cases.get(n) ?? 0) + 1);
      const cote = x === 0 || y === 0 || proprio[i - 1] !== n || proprio[i - largeur] !== n || proprio[i - largeur - 1] !== n ? 1 : 1 + Math.min(ligne[x - 1]!, avant[x]!, avant[x - 1]!);
      ligne[x] = cote;
      if (cote > (centres.get(n)?.cote ?? 0)) {
        const [cx, cy] = [x + 1 - cote / 2, y + 1 - cote / 2];
        if (dansLaVue(cx, cy)) centres.set(n, { x: cx, y: cy, cote });
      }
    }
    [avant, ligne] = [ligne, avant];
  }
  return new Map([...cases].map(([n, c]) => [n, { part: c / terres, centre: centres.get(n) ?? null }]));
}

export interface Boite {
  x: number;
  y: number;
  w: number;
  h: number;
}
/**
 * Où poser chaque bloc (un Gaulois, son familier, son nom) : au milieu de son territoire, ou au plus près si un autre y est
 * déjà. `blocs` : leur milieu voulu et leur taille, en pixels, les plus importants d'abord ; `zone` : ce qu'aucun ne quitte ;
 * `pris` : ce qu'aucun ne couvre.
 */
export function poserBlocs(blocs: readonly { cx: number; cy: number; w: number; h: number }[], zone: Boite, pris: readonly Boite[] = []): Boite[] {
  const poses: Boite[] = [];
  for (const { cx, cy, w, h } of blocs) {
    let mieux = { cout: Infinity, x: zone.x, y: zone.y };
    for (let dy = -480; dy <= 480; dy += 16) {
      for (let dx = -800; dx <= 800; dx += 20) {
        const x = Math.max(zone.x, Math.min(zone.x + zone.w - w, cx + dx - w / 2));
        const y = Math.max(zone.y, Math.min(zone.y + zone.h - h, cy + dy - h / 2));
        let cout = Math.hypot(x + w / 2 - cx, y + h / 2 - cy);
        for (const o of [...pris, ...poses]) {
          const ix = Math.min(x + w, o.x + o.w) - Math.max(x, o.x);
          const iy = Math.min(y + h, o.y + o.h) - Math.max(y, o.y);
          if (ix > 0 && iy > 0) cout += 2_000 + ix * iy;
        }
        if (cout < mieux.cout) mieux = { cout, x, y };
      }
    }
    poses.push({ x: mieux.x, y: mieux.y, w, h });
  }
  return poses;
}
