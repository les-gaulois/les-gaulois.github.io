/** Les boosters, le bouclier et la coupe, ouverts une fois par passage (`objets-traces.ts`). */
import { decomprimer } from "../bilan-gif.ts";
import { OBJETS } from "./objets-traces.ts";
import { VIDE, type Dessin } from "./toile.ts";

export type NomDObjet = keyof typeof OBJETS;
const ouverts = new Map<NomDObjet, Dessin>();

export function objet(nom: NomDObjet): Dessin {
  let o = ouverts.get(nom);
  if (!o) {
    const [w, h, palette, trace] = OBJETS[nom];
    const { points } = decomprimer(Uint8Array.from(atob(trace), (c) => c.charCodeAt(0)), 0, w * h);
    const couleurs = (palette.match(/.{6}/g) ?? []).map((c) => parseInt(c, 16));
    o = { w, h, d: Int32Array.from(points, (n) => (n === 0 ? VIDE : couleurs[n - 1]!)) };
    ouverts.set(nom, o);
  }
  return o;
}

/** La bande à déchirer d'un booster : ses dix premières rangées, en quatre morceaux de 15 cases. */
const BANDE = 10;
const extrait = (s: Dessin, x: number, y: number, w: number, h: number): Dessin => ({ w, h, d: Int32Array.from({ length: w * h }, (_, i) => s.d[(y + Math.floor(i / w)) * s.w + x + (i % w)]!) });
export const corpsDuBooster = (s: Dessin): Dessin => extrait(s, 0, BANDE, s.w, s.h - BANDE);
export const bandeDuBooster = (s: Dessin): Dessin[] => [0, 1, 2, 3].map((i) => extrait(s, i * 15, 0, 15, BANDE));
