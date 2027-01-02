/**
 * La toile des images du robot, en cases : une couleur 0xRRVVBB par case, `VIDE` où rien n'est peint. Une case fait trois
 * points à l'écran (`gif.ts`). Le site, à sa construction, et la fonction se servent du même dessin. Aucun import.
 */
export const VIDE = -1;

/** Un dessin à poser. `haut` : les rangées de plus au-dessus de sa ligne (l'accent d'une capitale). */
export interface Dessin {
  w: number;
  h: number;
  d: Int32Array;
  haut?: number;
}

export const couleur = (hexa: string): number => {
  const c = hexa.length === 4 ? [...hexa.slice(1)].map((x) => x + x).join("") : hexa.slice(1, 7);
  return parseInt(c, 16);
};

export class Toile {
  readonly d: Int32Array;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.d = new Int32Array(w * h).fill(VIDE);
  }

  point(x: number, y: number, c: number): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
  }

  lire(x: number, y: number): number {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x]! : VIDE;
  }

  /** Un rectangle plein. */
  r(x: number, y: number, w: number, h: number, hexa: string): this {
    const c = couleur(hexa);
    const [x0, y0] = [Math.trunc(x), Math.trunc(y)];
    for (let j = Math.max(0, y0); j < Math.min(this.h, y0 + h); j++) for (let i = Math.max(0, x0); i < Math.min(this.w, x0 + w); i++) this.d[j * this.w + i] = c;
    return this;
  }

  /** Une forme, donnée par ce qui est dedans, entre ces bornes. */
  forme(dedans: (x: number, y: number) => boolean, hexa: string, [x0, y0, x1, y1]: readonly [number, number, number, number]): this {
    const c = couleur(hexa);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (dedans(x + 0.5, y + 0.5)) this.point(x, y, c);
    return this;
  }

  /** Un losange, comme les clous dorés d'un ruban. */
  losange(cx: number, cy: number, rayon: number, hexa: string): this {
    return this.forme((x, y) => Math.abs(x - cx) + Math.abs(y - cy) < rayon, hexa, [Math.floor(cx - rayon), Math.floor(cy - rayon), Math.ceil(cx + rayon), Math.ceil(cy + rayon)]);
  }

  /** Pose un dessin, agrandi `k` fois sans lissage ; d'une seule couleur si `c` est donné. */
  pose(s: Dessin, x: number, y: number, o: { k?: number; c?: string } = {}): this {
    const k = o.k ?? 1;
    const seule = o.c === undefined ? null : couleur(o.c);
    const [x0, y0] = [Math.trunc(x), Math.trunc(y) - (s.haut ?? 0) * k];
    for (let j = 0; j < s.h; j++)
      for (let i = 0; i < s.w; i++) {
        const c = s.d[j * s.w + i]!;
        if (c === VIDE) continue;
        for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) this.point(x0 + i * k + a, y0 + j * k + b, seule ?? c);
      }
    return this;
  }
}

/** Un dessin à partir de cases « #rrggbb » ou `null`, rangée par rangée. */
export const dessinDeCases = (cases: readonly (string | null)[], w: number): Dessin => ({
  w,
  h: cases.length / w,
  d: Int32Array.from(cases, (c) => (c === null ? VIDE : couleur(c))),
});
