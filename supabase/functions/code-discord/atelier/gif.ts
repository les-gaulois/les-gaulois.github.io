/**
 * Une image animée du robot : un paysage qui vit, ce qu'on peint par-dessus en cases, et des textes fins posés une fois.
 * Le même code sert au site, à sa construction, et à la fonction Supabase, qui n'a que deux secondes de calcul par appel :
 * les vues se comparent en cases, et chaque vue n'écrit que le rectangle qui change.
 */
import { comprimer } from "../bilan-gif.ts";
import { poserLesEcrits, type Ecrit } from "./encre.ts";
import { PAYSAGE, type NomDePaysage, type Paysage } from "./paysage.ts";
import { Toile, VIDE } from "./toile.ts";

/** Une case fait trois points : 1 200 points de large. */
export const ECHELLE = 3;
export const LARGEUR = PAYSAGE.largeur;
const TRANSPARENT = 255;

export interface ImageAnimee {
  /** En cases ; un paysage a 238 rangées, au-delà son bas se replie. */
  h: number;
  paysage: NomDePaysage;
  /** La première rangée du paysage à montrer ; en dessous de zéro, le ciel se replie. */
  haut?: number;
  /** Retourne le paysage : autour de cette colonne, ou d'un bord à l'autre pour « tout ». */
  miroir?: number | "tout";
  /** Peint une vue par-dessus le paysage. `u` va de 0 à 1 sur la boucle. */
  peindre(t: Toile, u: number): void;
  ecrits?: readonly Ecrit[];
}

const VUES = 24;
/** En centièmes de seconde. */
const DUREE = 15;
const court = (n: number): [number, number] => [n & 255, n >> 8];

function peindreLePaysage(t: Toile, p: Paysage, image: ImageAnimee, vue: number): void {
  const { largeur: W, hauteur: H, vues: N } = PAYSAGE;
  const cases = p.vues[vue < N ? vue : 2 * (N - 1) - vue]!;
  const colonnes = Array.from({ length: W }, (_, x) => (image.miroir === undefined ? x : image.miroir === "tout" ? W - 1 - x : Math.abs(x - image.miroir)));
  // Le tout bas d'un paysage est sombre : replié là, il ferait un trait en travers de l'image.
  const pli = t.h + (image.haut ?? 0) > H ? H - 6 : H;
  for (let y = 0; y < t.h; y++) {
    const b = y + (image.haut ?? 0);
    const rangee = (b < 0 ? -1 - b : b < pli ? b : 2 * pli - 1 - b) * W;
    for (let x = 0; x < W; x++) t.d[y * W + x] = p.couleurs[cases[rangee + colonnes[x]!]!]!;
  }
}

/** La palette : chaque couleur à son tour, puis, une fois les 255 places prises, la plus proche. */
class Palette {
  readonly couleurs: number[] = [];
  private readonly numeros = new Map<number, number>();
  numero(c: number): number {
    const connu = this.numeros.get(c);
    if (connu !== undefined) return connu;
    let n = this.couleurs.length;
    if (n < TRANSPARENT) this.couleurs.push(c);
    else {
      let ecart = Infinity;
      this.couleurs.forEach((d, i) => {
        const e = ((c >> 16) - (d >> 16)) ** 2 * 2 + (((c >> 8) & 255) - ((d >> 8) & 255)) ** 2 * 4 + ((c & 255) - (d & 255)) ** 2 * 3;
        if (e < ecart) [ecart, n] = [e, i];
      });
    }
    this.numeros.set(c, n);
    return n;
  }
  octets(): Uint8Array {
    const o = new Uint8Array(768);
    this.couleurs.forEach((c, i) => o.set([c >> 16, (c >> 8) & 255, c & 255], i * 3));
    return o;
  }
}

/** Dessine l'image et l'écrit en GIF. `vues` à 1 : une image fixe, pour les aperçus et les tests. */
export function animer(image: ImageAnimee, paysage: Paysage, vues: number = VUES): Uint8Array<ArrayBuffer> {
  const [W, H] = [LARGEUR, image.h];
  const [PW, PH] = [W * ECHELLE, H * ECHELLE];
  const palette = new Palette();
  const encre = image.ecrits?.length ? poserLesEcrits(image.ecrits, PW, PH) : null;
  if (encre) for (const c of new Set(encre)) if (c !== VIDE) palette.numero(c);
  const blocs: Uint8Array[] = [];
  let avant: Int32Array | null = null;
  const t = new Toile(W, H);
  for (let v = 0; v < vues; v++) {
    peindreLePaysage(t, paysage, image, v);
    image.peindre(t, v / VUES);
    let [x0, y0, x1, y1] = avant ? [W, H, 0, 0] : [0, 0, W, H];
    if (avant)
      for (let y = 0, i = 0; y < H; y++)
        for (let x = 0; x < W; x++, i++)
          if (t.d[i] !== avant[i]) {
            if (x < x0) x0 = x;
            if (y < y0) y0 = y;
            if (x >= x1) x1 = x + 1;
            if (y >= y1) y1 = y + 1;
          }
    if (x1 <= x0) [x0, y0, x1, y1] = [0, 0, 1, 1];
    const w = (x1 - x0) * ECHELLE;
    const points = new Uint8Array(w * (y1 - y0) * ECHELLE).fill(TRANSPARENT);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const c = t.d[y * W + x]!;
        if (avant && avant[y * W + x] === c) continue;
        const n = palette.numero(c);
        for (let b = 0; b < ECHELLE; b++) {
          const o = ((y - y0) * ECHELLE + b) * w + (x - x0) * ECHELLE;
          const e = (y * ECHELLE + b) * PW + x * ECHELLE;
          for (let a = 0; a < ECHELLE; a++) {
            const ecrit = encre === null ? VIDE : encre[e + a]!;
            if (ecrit === VIDE) points[o + a] = n;
            else if (!avant) points[o + a] = palette.numero(ecrit);
          }
        }
      }
    blocs.push(Uint8Array.from([0x21, 0xf9, 4, 0b101, ...court(DUREE), TRANSPARENT, 0, 0x2c, ...court(x0 * ECHELLE), ...court(y0 * ECHELLE), ...court(w), ...court((y1 - y0) * ECHELLE), 0]), comprimer(points));
    avant = t.d.slice();
  }
  const texte = (s: string): Uint8Array => new TextEncoder().encode(s);
  const tete = [texte("GIF89a"), Uint8Array.from([...court(PW), ...court(PH), 0xf7, 0, 0]), palette.octets()];
  const boucle = vues > 1 ? [Uint8Array.from([0x21, 0xff, 11]), texte("NETSCAPE2.0"), Uint8Array.from([3, 1, 0, 0, 0])] : [];
  const morceaux = [...tete, ...boucle, ...blocs, Uint8Array.from([0x3b])];
  const tout = new Uint8Array(morceaux.reduce((s, m) => s + m.length, 0));
  let o = 0;
  for (const m of morceaux) {
    tout.set(m, o);
    o += m.length;
  }
  return tout;
}
