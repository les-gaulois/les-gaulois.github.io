import { useMemo } from "preact/hooks";
import { PAL } from "../../../lib/jeu/palette";
import { trait, type CaseDeCourbe } from "../../../lib/village/cours-du-marche";

/**
 * Une courbe en cases, au trait du kit en pixels (maquette du marché, 29 novembre 2026) : chaque case est un carré net,
 * chaque trait a son cerne d'encre, comme les icônes et les panneaux du jeu. Le fond reste clair dans les deux thèmes, comme
 * les cases d'objets de la boutique : les couleurs des raretés s'y lisent pareil. Décorative pour les lecteurs d'écran, qui
 * entendent `titre` ; les chiffres sont écrits à côté.
 */

const ENCRE = PAL.k;
const FOND = "#fbf8ee";
const GRILLE = "#f0eadb";
const BANDE = "#e4ecfb";

/** Une couleur mêlée au fond de la planche : `part` de la couleur, le reste du fond. */
function teinte(couleur: string, part: number): string {
  const n = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(couleur, i) * part + n(FOND, i) * (1 - part)).toString(16).padStart(2, "0")).join("")}`;
}

export interface TraitDeCourbe {
  /** Les points du trait, en cases, de gauche à droite : ils sont reliés par des traits droits. */
  points: readonly CaseDeCourbe[];
  couleur: string;
  /** Deux cases d'épaisseur au lieu d'une. */
  epais?: boolean;
  /** Le dessous du trait rempli d'une teinte claire de sa couleur, jusqu'au bas de la planche. */
  aire?: boolean;
}

export interface ProprietesDeLaCourbe {
  largeur: number;
  hauteur: number;
  titre: string;
  /** Les colonnes couvertes d'une bande claire (les semaines où l'objet était en rayon à la boutique). */
  bandes?: readonly { de: number; a: number }[];
  /** Des lignes de part en part : le prix de la boutique, ce que rend la revente au jeu. */
  lignes?: readonly { rangee: number; couleur: string; pointille?: boolean }[];
  /** Des barres qui montent du bas : le nombre de ventes d'un jour. */
  barres?: readonly { colonne: number; rangee: number; couleur: string; large?: number }[];
  traits?: readonly TraitDeCourbe[];
  /** Les ventes, en pièces de 3 cases sur 3. */
  pieces?: readonly CaseDeCourbe[];
  /** La dernière vente, en pièce de 5 cases sur 5. */
  grandePiece?: CaseDeCourbe | null;
  /** Le quadrillage léger, toutes les `grille` rangées. */
  grille?: number;
  /** Sans fond ni quadrillage : une petite courbe posée sur une ligne de la cote. */
  nue?: boolean;
  class?: string;
}

/** Les cases peintes, couche après couche ; la dernière couleur posée sur une case l'emporte. */
function peindre(p: ProprietesDeLaCourbe): Map<number, string> {
  const { largeur: L, hauteur: H } = p;
  const cases = new Map<number, string>();
  const poser = (x: number, y: number, couleur: string) => {
    if (x >= 0 && y >= 0 && x < L && y < H) cases.set(y * L + x, couleur);
  };
  if (!p.nue) {
    for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) poser(x, y, FOND);
    if (p.grille) for (let y = H - 1; y >= 0; y -= p.grille) for (let x = 0; x < L; x++) poser(x, y, GRILLE);
  }
  for (const b of p.bandes ?? []) for (let x = b.de; x <= b.a; x++) for (let y = 0; y < H; y++) poser(x, y, BANDE);
  // Les corps des traits d'abord : leur aire se peint sous les lignes, eux par-dessus.
  const corpsDesTraits = (p.traits ?? []).map((t) => {
    const corps = new Set<number>();
    for (let i = 0; i < t.points.length; i++) {
      const [x0, y0] = t.points[i]!;
      const [x1, y1] = t.points[Math.min(i + 1, t.points.length - 1)]!;
      for (const [x, y] of trait(x0, y0, x1, y1)) {
        corps.add(y * L + x);
        if (t.epais) corps.add((y + 1) * L + x);
      }
    }
    return { t, corps };
  });
  for (const { t, corps } of corpsDesTraits) {
    if (!t.aire) continue;
    const bas = new Map<number, number>();
    for (const c of corps) bas.set(c % L, Math.max(bas.get(c % L) ?? 0, Math.floor(c / L)));
    const clair = teinte(t.couleur, 0.22);
    for (const [x, y] of bas) for (let yy = y + 2; yy < H; yy++) poser(x, yy, clair);
  }
  for (const l of p.lignes ?? []) for (let x = 0; x < L; x++) if (!l.pointille || x % 4 < 2) poser(x, l.rangee, l.couleur);
  for (const b of p.barres ?? []) {
    const large = b.large ?? 2;
    for (let x = b.colonne - 1; x <= b.colonne + large; x++) for (let y = b.rangee - 1; y < H; y++) poser(x, y, ENCRE);
    for (let x = b.colonne; x < b.colonne + large; x++) for (let y = b.rangee; y < H - 1; y++) poser(x, y, b.couleur);
  }
  for (const { t, corps } of corpsDesTraits) {
    // Le cerne d'encre d'abord, tout autour du trait, puis le trait.
    for (const c of corps) {
      const x = c % L;
      const y = Math.floor(c / L);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) if (!corps.has((y + dy) * L + x + dx)) poser(x + dx, y + dy, ENCRE);
    }
    for (const c of corps) poser(c % L, Math.floor(c / L), t.couleur);
  }
  for (const [x, y] of p.pieces ?? []) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 4) poser(x + dx, y + dy, ENCRE);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) poser(x + dx, y + dy, PAL.O);
    poser(x - 1, y - 1, PAL.Y);
    poser(x, y, PAL.y);
  }
  if (p.grandePiece) {
    const [x, y] = p.grandePiece;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (Math.abs(dx) + Math.abs(dy) < 6) poser(x + dx, y + dy, ENCRE);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 4) poser(x + dx, y + dy, PAL.O);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) poser(x + dx, y + dy, PAL.y);
    poser(x - 1, y - 1, PAL.Y);
    poser(x - 2, y, PAL.Y);
  }
  return cases;
}

/** Les cases en rectangles : une rangée de cases voisines de la même couleur fait un seul rectangle. */
function enRectangles(cases: Map<number, string>, L: number, H: number): { x: number; y: number; l: number; c: string }[] {
  const sortie: { x: number; y: number; l: number; c: string }[] = [];
  for (let y = 0; y < H; y++) {
    let x = 0;
    while (x < L) {
      const c = cases.get(y * L + x);
      if (!c) {
        x++;
        continue;
      }
      let l = 1;
      while (x + l < L && cases.get(y * L + x + l) === c) l++;
      sortie.push({ x, y, l, c });
      x += l;
    }
  }
  return sortie;
}

export function CourbeEnCases(p: ProprietesDeLaCourbe) {
  const rectangles = useMemo(() => enRectangles(peindre(p), p.largeur, p.hauteur), [p]);
  return (
    <svg class={`courbe-en-cases ${p.class ?? ""}`} viewBox={`0 0 ${p.largeur} ${p.hauteur}`} preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label={p.titre} style={`aspect-ratio:${p.largeur}/${p.hauteur}`}>
      {rectangles.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.l} height={1} fill={r.c} />
      ))}
    </svg>
  );
}
