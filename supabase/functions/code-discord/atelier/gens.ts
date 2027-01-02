/**
 * Les Gaulois et les pièces des images du robot, tels qu'au jeu : case pour case, jamais adoucis (demande du pilote,
 * 29 décembre 2026). Qui n'a pas de Gaulois est une ombre grise marquée « ??? ».
 */
import { casesDuGaulois, changerObjet, GAULOIS_LARGEUR, TENUE_DE_DEPART, type Emplacement, type Tenue } from "../gaulois.ts";
import { casesDuStatere, type TailleStatere } from "../statere.ts";
import { reduire } from "./couleurs.ts";
import { mot, titre } from "./lettres.ts";
import { dessinDeCases, VIDE, type Dessin, type Toile } from "./toile.ts";

const habiller = (...objets: [Emplacement, string][]): Tenue => objets.reduce<Tenue>((t, [ou, quoi]) => changerObjet(t, ou, quoi), TENUE_DE_DEPART);

/** Les Gaulois des images qui ne parlent de personne en particulier. */
export const FIGURANTS = {
  chef: habiller(["tete", "casque-apparat"], ["haut", "manteau-hermine"], ["bas", "braies-royales"], ["pieds", "bottes-or"], ["arme", "lance-ceremonie"]),
  garde: habiller(["tete", "casque-criniere"], ["haut", "armure-dragon"], ["bas", "cuissards"], ["pieds", "bottes-fer"], ["arme", "epee-or"]),
  veilleur: habiller(["tete", "chapeau-panache"], ["haut", "gilet-brocart"], ["bas", "braies-cuir"], ["arme", "lanterne"]),
  plumet: habiller(["tete", "casque-plumet"], ["haut", "armure-doree"], ["bas", "jupe-guerre-or"], ["pieds", "bottes-soleil"], ["arme", "epee-or"]),
  dore: habiller(["tete", "casque-or"], ["haut", "armure-doree"], ["bas", "braies-royales"], ["pieds", "bottes-or"], ["arme", "epee-or"]),
  barde: habiller(["tete", "bois-cerf"], ["haut", "manteau-hermine"], ["bas", "cuissards"], ["pieds", "bottes-fer"], ["arme", "harpe-or"]),
  heaume: habiller(["tete", "heaume-couronne"], ["haut", "armure-dragon"], ["bas", "jupe-guerre-or"], ["pieds", "bottes-soleil"], ["arme", "lance-ceremonie"]),
  simple: TENUE_DE_DEPART,
} as const satisfies Record<string, Tenue>;

export const gaulois = (tenue: Tenue): Dessin => dessinDeCases(casesDuGaulois(tenue), GAULOIS_LARGEUR);

/** L'ombre de qui n'a pas encore de Gaulois. */
export const OMBRE: Dessin = (() => {
  const g = gaulois(TENUE_DE_DEPART);
  return {
    ...g,
    d: g.d.map((c) => {
      if (c === VIDE) return VIDE;
      const l = (((c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) * 0.62) | 0;
      return ((l + 15) << 16) | ((l + 17) << 8) | (l + 23);
    }),
  };
})();

export const piece = (taille: TailleStatere): Dessin => dessinDeCases(casesDuStatere(taille), taille);

const SOMBRE = "#0a0f26";
/** Le souffle d'un Gaulois debout : une case, deux fois par boucle. */
export const souffle = (u: number, ecart = 0): number => (Math.sin(u * Math.PI * 4 + ecart) > 0.3 ? 1 : 0);

/**
 * Un Gaulois debout, deux fois sa taille, les pieds sur la rangée `sol`. `null` : l'ombre et ses « ??? ». `fete` : il saute.
 */
export function debout(t: Toile, u: number, g: Dessin | null, x: number, sol: number, o: { rang?: number; fete?: boolean } = {}): void {
  const s = g ?? OMBRE;
  const rang = o.rang ?? 0;
  const monte = o.fete ? Math.round(Math.max(0, Math.sin(u * Math.PI * 4 + rang * 2)) * 6) : souffle(u, rang * 1.7);
  const y = sol - s.h * 2 + 1 - monte;
  t.r(x - 24, sol - 3, 48, 3, "#1a1838").pose(s, Math.round(x - s.w), y, { k: 2 });
  if (!g) titre(t, mot("???", "#ffffff"), x - 17, y + 61, 2, SOMBRE, 2);
}

/** Le côté de la photo sur l'étendard, en cases, et ses couleurs : la palette d'un GIF est courte. */
const COTE_DE_LA_PHOTO = 72;
const COULEURS_DE_LA_PHOTO = 40;

/** La photo de profil d'un joueur, en cases : chaque case prend la moyenne de ce qu'elle couvre, le fond vide devient marine. */
export function photoEnCases(image: { largeur: number; hauteur: number; rgba: Uint8Array }): Dessin {
  const n = COTE_DE_LA_PHOTO;
  const rvb = new Uint8Array(n * n * 3);
  const cote = Math.min(image.largeur, image.hauteur);
  const [gauche, haut] = [(image.largeur - cote) >> 1, (image.hauteur - cote) >> 1];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const [x0, y0] = [Math.floor((x * cote) / n), Math.floor((y * cote) / n)];
      const [x1, y1] = [Math.max(x0 + 1, Math.floor(((x + 1) * cote) / n)), Math.max(y0 + 1, Math.floor(((y + 1) * cote) / n))];
      const somme = [0, 0, 0];
      for (let b = y0; b < y1; b++)
        for (let a = x0; a < x1; a++) {
          const i = ((haut + b) * image.largeur + gauche + a) * 4;
          const opacite = image.rgba[i + 3]! / 255;
          [20, 35, 92].forEach((fond, k) => (somme[k]! += image.rgba[i + k]! * opacite + fond * (1 - opacite)));
        }
      const combien = (x1 - x0) * (y1 - y0);
      for (let k = 0; k < 3; k++) rvb[(y * n + x) * 3 + k] = Math.round(somme[k]! / combien);
    }
  const { couleurs, points } = reduire(rvb, COULEURS_DE_LA_PHOTO);
  return { w: n, h: n, d: Int32Array.from(points, (p) => couleurs[p]!) };
}
