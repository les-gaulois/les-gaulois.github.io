/**
 * Les paysages du jeu, rangés pour les images du robot : `public/salons/p1j.bin` (le paysage 1, de jour), faits par
 * `scripts/fabriquer-paysages-discord.ts`. Une palette, puis 13 vues de 400 cases sur 238 ; la première est entière, les
 * suivantes ne gardent que le rectangle qui change, `INCHANGE` où rien ne bouge. La boucle va et vient : 24 images.
 */
import { comprimer, decomprimer } from "../bilan-gif.ts";

export const PAYSAGE = { largeur: 400, hauteur: 238, vues: 13 } as const;
/** Le reste des 255 couleurs d'un GIF va au ruban, aux lettres et aux Gaulois. */
export const COULEURS_DU_PAYSAGE = 128;
const INCHANGE = 255;
const MARQUE = "GALPAYS1";

/** `p` et le numéro du paysage (1 camp, 2 forêt, 3 falaises, 4 sommets, 5 plaine, 6 oppidum, 7 nuages, 8 lac), `j` ou `n`. */
export type NomDePaysage = `p${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}${"j" | "n"}`;
export const NOMS_DES_PAYSAGES: readonly NomDePaysage[] = ([1, 2, 3, 4, 5, 6, 7, 8] as const).flatMap((k) => [`p${k}j`, `p${k}n`] as const);

export interface Paysage {
  /** Une couleur par numéro, 0xRRVVBB. */
  couleurs: Int32Array;
  /** Une vue : un numéro de couleur par case. */
  vues: Uint8Array[];
}

const court = (n: number): [number, number] => [n & 255, n >> 8];

export function ecrirePaysage(couleurs: readonly number[], vues: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const { largeur: W, hauteur: H } = PAYSAGE;
  const blocs: Uint8Array[] = [new TextEncoder().encode(MARQUE), Uint8Array.from([couleurs.length, vues.length]), Uint8Array.from(couleurs.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255]))];
  vues.forEach((vue, i) => {
    const avant = vues[i - 1];
    let [x0, y0, x1, y1] = avant ? [W, H, 0, 0] : [0, 0, W, H];
    if (avant)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (vue[y * W + x] !== avant[y * W + x]) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
    if (x1 <= x0) [x0, y0, x1, y1] = [0, 0, 1, 1];
    const points = new Uint8Array((x1 - x0) * (y1 - y0));
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const c = vue[y * W + x]!;
        points[(y - y0) * (x1 - x0) + x - x0] = avant && avant[y * W + x] === c ? INCHANGE : c;
      }
    blocs.push(Uint8Array.from([...court(x0), ...court(y0), ...court(x1 - x0), ...court(y1 - y0)]), comprimer(points));
  });
  const tout = new Uint8Array(blocs.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of blocs) {
    tout.set(b, o);
    o += b.length;
  }
  return tout;
}

/** Relit un paysage. Lève une erreur si le fichier n'a pas cette forme : l'appelant répond alors sans image. */
export function lirePaysage(f: Uint8Array): Paysage {
  const { largeur: W, hauteur: H } = PAYSAGE;
  if (new TextDecoder().decode(f.subarray(0, 8)) !== MARQUE) throw new Error("paysage : forme inattendue");
  const [n, combien] = [f[8]!, f[9]!];
  const couleurs = Int32Array.from({ length: n }, (_, i) => (f[10 + i * 3]! << 16) | (f[11 + i * 3]! << 8) | f[12 + i * 3]!);
  let o = 10 + n * 3;
  const mot = (i: number): number => f[i]! | (f[i + 1]! << 8);
  const vues: Uint8Array[] = [];
  for (let i = 0; i < combien; i++) {
    const [x0, y0, w, h] = [mot(o), mot(o + 2), mot(o + 4), mot(o + 6)];
    if (x0 + w > W || y0 + h > H) throw new Error("paysage : vue hors du cadre");
    const { points, fin } = decomprimer(f, o + 8, w * h);
    o = fin;
    const vue = vues[i - 1]?.slice() ?? new Uint8Array(W * H);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = points[y * w + x]!;
        if (c !== INCHANGE) vue[(y0 + y) * W + x0 + x] = c;
      }
    vues.push(vue);
  }
  return { couleurs, vues };
}
