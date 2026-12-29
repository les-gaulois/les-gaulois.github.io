/**
 * Un Gaulois qui porte une carte au bout d'une hampe, comme un étendard, en huit dessins de marche côte à côte (accueil, 29 décembre
 * 2026) : c'est le Gaulois du jeu, avec son bras plié du jeu, jamais étiré (demande du pilote). La hanche suit le corps, le pied posé
 * reste au sol pendant que le corps avance. Une feuille d'images, que le CSS fait défiler.
 */
import { changerObjet, type Tenue } from "../gaulois";
import { MARGES, POSE_DE_REPOS, dessinsDuGaulois, imageDeLaPose } from "./gestes-armes";

/** La hampe est au milieu de l'image : elle tient la carte par son milieu. */
export const PORTEUR = { largeur: 92, hauteur: 72, images: 8 } as const;
const JAMBES = 51;
const HAUT = 8;
/** Où passe la hampe dans la grille du Gaulois : au creux du poing levé. */
const HAMPE = 42;

export function feuilleDuPorteur(tenue: Tenue): HTMLCanvasElement {
  const im = imageDeLaPose(dessinsDuGaulois(changerObjet(tenue, "arme", "aucune")), { ...POSE_DE_REPOS, bras: "plie" });
  const lu = (x: number, y: number): string | null => im.cases[(y + MARGES.haut) * im.largeur + x + MARGES.gauche] ?? null;
  const c = document.createElement("canvas");
  c.width = PORTEUR.largeur * PORTEUR.images;
  c.height = PORTEUR.hauteur;
  const x = c.getContext("2d")!;
  for (let f = 0; f < PORTEUR.images; f++) {
    const X0 = f * PORTEUR.largeur + PORTEUR.largeur / 2 - HAMPE - 1;
    const bas = f % 4 < 2 ? 1 : 0;
    const poser = (X: number, Y: number, v: string): void => {
      x.fillStyle = v;
      x.fillRect(X0 + X, HAUT + Y, 1, 1);
    };
    const corps = (X: number, y: number): void => {
      const v = lu(X, y);
      if (v) poser(X, y + bas, v);
    };
    for (const q of [1, 0]) {
      const u = (f / PORTEUR.images + q * 0.5) % 1;
      const pas = u < 0.5 ? 5 * (1 - u * 4) : 5 * ((u - 0.5) * 4 - 1);
      const leve = u < 0.5 ? 0 : Math.round(Math.sin((u - 0.5) * 2 * Math.PI) * 3);
      for (let y = JAMBES - 1; y < 64; y++) {
        const s = Math.max(0, Math.min(1, (y - JAMBES + 1) / 9));
        for (let X = 0; X < 48; X++) {
          const v = (q ? X >= 24 : X < 24) ? lu(X, y) : null;
          if (v) poser(X + Math.round(pas * s), y + Math.round(bas * (1 - s) - leve * s), v);
        }
      }
    }
    for (let y = -HAUT; y < JAMBES; y++) for (let X = 0; X < 48; X++) corps(X, y);
    // La hampe de bois, cerclée d'or, puis le poing refermé dessus.
    for (let y = -HAUT; y < 58; y++) {
      const or = y < -HAUT + 3 || y % 19 === 9;
      ["#2f1a10", or ? "#ffd95e" : "#a87040", or ? "#b97b1a" : "#7c4c26", "#2f1a10"].forEach((v, i) => poser(HAMPE - 1 + i, y, v));
    }
    for (let y = 31; y < 37; y++) for (let X = 38; X < 48; X++) corps(X, y);
  }
  return c;
}
