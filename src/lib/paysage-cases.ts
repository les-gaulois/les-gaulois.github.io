/**
 * Les huit paysages animés de « Mon Gaulois » (`public/paysages/`), dessinés sans navigateur, pour le GIF de bienvenue du
 * salon général (`arrivees-general-gif.ts`). Ces scripts, écrits pour une page, ne demandent à la toile que des carrés pleins
 * et des images posées sans lissage : une toile minimale leur suffit ici. Ce sont des fichiers du dépôt, rien d'autre n'y passe.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

/** Les paysages, par le nom de leur fichier. */
export const PAYSAGES = ["p1-camp", "p2-foret", "p3-falaises", "p4-sommets", "p5-plaine", "p6-oppidum", "p7-nuages", "p8-lac"] as const;
export type Paysage = (typeof PAYSAGES)[number];

class Toile {
  points = new Uint8ClampedArray(0);
  private w = 0;
  private h = 0;
  private readonly crayon = new Crayon(this);
  get width(): number {
    return this.w;
  }
  set width(v: number) {
    this.w = Math.max(0, Math.round(v));
    this.vider();
  }
  get height(): number {
    return this.h;
  }
  set height(v: number) {
    this.h = Math.max(0, Math.round(v));
    this.vider();
  }
  vider(): void {
    this.points = new Uint8ClampedArray(this.w * this.h * 4);
  }
  getContext(): Crayon {
    return this.crayon;
  }
}

class Crayon {
  globalAlpha = 1;
  fillStyle = "#000000";
  imageSmoothingEnabled = false;
  constructor(private readonly toile: Toile) {}
  createImageData(width: number, height: number): { width: number; height: number; data: Uint8ClampedArray } {
    return { width, height, data: new Uint8ClampedArray(width * height * 4) };
  }
  putImageData(image: { data: Uint8ClampedArray }): void {
    this.toile.points.set(image.data);
  }
  private poser(x: number, y: number, r: number, g: number, b: number, a: number): void {
    const { width, height, points } = this.toile;
    if (a <= 0 || x < 0 || y < 0 || x >= width || y >= height) return;
    const at = (y * width + x) * 4;
    if (a >= 1) {
      points[at] = r;
      points[at + 1] = g;
      points[at + 2] = b;
      points[at + 3] = 255;
      return;
    }
    const dessous = (points[at + 3]! / 255) * (1 - a);
    const total = a + dessous;
    points[at] = (r * a + points[at]! * dessous) / total;
    points[at + 1] = (g * a + points[at + 1]! * dessous) / total;
    points[at + 2] = (b * a + points[at + 2]! * dessous) / total;
    points[at + 3] = total * 255;
  }
  fillRect(x: number, y: number, largeur: number, hauteur: number): void {
    const c = this.fillStyle.length === 4 ? `#${[...this.fillStyle.slice(1)].map((l) => l + l).join("")}` : this.fillStyle;
    if (!/^#[0-9a-f]{6}$/i.test(c)) throw new Error("paysage : couleur inattendue");
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
    for (let j = Math.round(y); j < Math.round(y + hauteur); j++) for (let i = Math.round(x); i < Math.round(x + largeur); i++) this.poser(i, j, r, g, b, this.globalAlpha);
  }
  drawImage(image: Toile, ...a: number[]): void {
    const [sx, sy, w, h, dx, dy] = a.length === 2 ? [0, 0, image.width, image.height, a[0]!, a[1]!] : [a[0]!, a[1]!, a[2]!, a[3]!, a[4]!, a[5]!];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const at = ((sy + j) * image.width + sx + i) * 4;
        this.poser(Math.round(dx) + i, Math.round(dy) + j, image.points[at]!, image.points[at + 1]!, image.points[at + 2]!, (image.points[at + 3]! / 255) * this.globalAlpha);
      }
    }
  }
}

interface Fond {
  monter: (o: { largeur: number; hauteur: number; sombre: boolean; echelle: number }) => void;
  dessiner: (ctx: Crayon, t: number, souris: { x: number; y: number }) => void;
}

/**
 * Ce qui changerait d'un coup quand une boucle de `boucle` millisecondes recommence : les nuages du camp restent en place, et
 * les ailes du moulin font juste un quart de tour, donc retombent sur elles-mêmes. Un test vérifie que chaque passage existe.
 */
export const pourLaBoucle = (boucle: number): Readonly<Partial<Record<Paysage, readonly [string, string]>>> => ({
  "p1-camp": ["t * 0.0035", "0"],
  "p5-plaine": ["t / 9000", `t / ${boucle}`],
});

export interface OptionsDuPaysage {
  largeur: number;
  hauteur: number;
  nuit: boolean;
  boucle: number;
}

/** Prépare un paysage, puis rend ses points (rouge, vert, bleu, opacité) à l'instant voulu, en millisecondes. */
export function paysageEnCases(root: string, nom: Paysage, o: OptionsDuPaysage): (t: number) => Buffer {
  const passage = pourLaBoucle(o.boucle)[nom];
  const source = readFileSync(join(root, "public", "paysages", `${nom}.js`), "utf8");
  const window: { FONDS?: Fond[] } = {};
  vm.runInNewContext(passage ? source.replace(passage[0], () => passage[1]) : source, { window, document: { createElement: () => new Toile() } }, { timeout: 20_000 });
  const fond = window.FONDS?.[0];
  if (!fond) throw new Error("paysage : dessin introuvable");
  fond.monter({ largeur: o.largeur, hauteur: o.hauteur, sombre: o.nuit, echelle: 5 });
  return (t) => {
    const toile = new Toile();
    toile.width = o.largeur;
    toile.height = o.hauteur;
    fond.dessiner(toile.getContext(), t, { x: 0, y: 0 });
    return Buffer.from(toile.points);
  };
}
