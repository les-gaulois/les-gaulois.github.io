/**
 * Un Gaulois qui porte une carte au bout d'une hampe, comme un étendard, en huit dessins de marche côte à côte (accueil, 29 décembre
 * 2026) : c'est le Gaulois du jeu, avec son bras plié du jeu, jamais étiré (demande du pilote). La hanche suit le corps, le pied posé
 * reste au sol pendant que le corps avance. Une feuille d'images, que le CSS fait défiler.
 */
import { changerObjet, type Tenue } from "../gaulois";
import { vignetteDuFamilier } from "../village/ecran-familiers";
import { familierAPoser, type Familier } from "../../../supabase/functions/code-discord/familiers/familier";
import { MARGES, POSE_DE_REPOS, dessinsDuGaulois, imageDeLaPose } from "./gestes-armes";

/** La hampe est au milieu de l'image : elle tient la carte par son milieu. */
export const PORTEUR = { largeur: 92, hauteur: 72, images: 8 } as const;
const JAMBES = 51;
const HAUT = 8;
/** Où passe la hampe dans la grille du Gaulois : au creux du poing levé ; un Gaulois unique garde le bras baissé, elle passe dans sa main. */
const POING_LEVE = { x: 42, y: 34 };
const MAIN_BAISSEE = { x: 37, y: 47 };

const BOIS = "#2f1a10";
/** Une rangée de la hampe de bois, cerclée d'or : quatre cases. */
const rangeeDeHampe = (y: number): string[] => {
  const or = y < -HAUT + 3 || y % 19 === 9;
  return [BOIS, or ? "#ffd95e" : "#a87040", or ? "#b97b1a" : "#7c4c26", BOIS];
};

export function feuilleDuPorteur(tenue: Tenue): HTMLCanvasElement {
  const dessins = dessinsDuGaulois(changerObjet(tenue, "arme", "aucune"));
  const main = dessins.brasMobiles ? POING_LEVE : MAIN_BAISSEE;
  const im = imageDeLaPose(dessins, { ...POSE_DE_REPOS, bras: "plie" });
  const lu = (x: number, y: number): string | null => im.cases[(y + MARGES.haut) * im.largeur + x + MARGES.gauche] ?? null;
  const c = document.createElement("canvas");
  c.width = PORTEUR.largeur * PORTEUR.images;
  c.height = PORTEUR.hauteur;
  const x = c.getContext("2d")!;
  for (let f = 0; f < PORTEUR.images; f++) {
    const X0 = f * PORTEUR.largeur + PORTEUR.largeur / 2 - main.x - 1;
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
    // La hampe, puis le poing refermé dessus.
    for (let y = -HAUT; y < 58; y++) rangeeDeHampe(y).forEach((v, i) => poser(main.x - 1 + i, y, v));
    for (let y = main.y - 3; y < main.y + 3; y++) for (let X = main.x - 4; X < main.x + 6; X++) corps(X, y);
  }
  return c;
}

/** Les familiers qui savent porter : assez grands pour qu'on les voie, assez bas pour laisser voir la hampe. */
export const saitPorter = (familier: Familier): boolean => {
  const v = vignetteDuFamilier(familier);
  return v !== null && v.hauteur >= 18 && v.hauteur <= 48 && v.largeur >= 16;
};

/**
 * Un familier qui porte la carte (demande du pilote, 29 décembre 2026) : la hampe est sanglée sur son dos par une corde. Ses pattes
 * se lèvent l'une après l'autre ; celui qui vole monte et descend. Dessiné vers la gauche au catalogue, il est retourné ici : comme
 * le Gaulois, la feuille avance vers la droite.
 */
export function feuilleDuFamilier(familier: Familier): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = PORTEUR.largeur * PORTEUR.images;
  c.height = PORTEUR.hauteur;
  const pose = familierAPoser(familier);
  if (!pose) return c;
  const { largeur: l, hauteur: h } = pose;
  const lu = (X: number, y: number): string | null => pose.cases[y * l + (l - 1 - X)] ?? null;
  const vole = !pose.auSol;
  const milieu = l >> 1;
  let dos = 0;
  while (dos < h - 1 && !lu(milieu, dos)) dos++;
  // Les pattes : les morceaux séparés de la dernière rangée, chacun avec les colonnes les plus proches de lui.
  const pieds: number[] = [];
  for (let X = 0; X < l; X++) if (lu(X, h - 1) && !lu(X - 1, h - 1)) pieds.push(X);
  const patte = (X: number): number => pieds.reduce((n, p, i) => (p <= X + 2 ? i : n), 0);
  const jambes = vole || pieds.length < 2 ? h : h - Math.max(3, Math.round(h * 0.16));
  const x = c.getContext("2d")!;
  for (let f = 0; f < PORTEUR.images; f++) {
    const X0 = f * PORTEUR.largeur + (PORTEUR.largeur >> 1) - milieu;
    const saut = vole ? Math.round(1.5 + 1.5 * Math.sin((f / PORTEUR.images) * 2 * Math.PI)) : f % 4 < 2 ? 0 : 1;
    const Y0 = HAUT + pose.haut - saut;
    const poser = (X: number, y: number, v: string): void => {
      x.fillStyle = v;
      x.fillRect(X0 + X, y, 1, 1);
    };
    const hampe = (de: number, a: number): void => {
      for (let y = de; y < a; y++) rangeeDeHampe(y - HAUT).forEach((v, i) => poser(milieu - 2 + i, y, v));
    };
    hampe(0, Y0 + dos + 2);
    // Deux rangées de plus, sous le corps : rien ne se sépare quand il se lève.
    for (let y = Math.min(h, jambes - (jambes < h ? 2 : 0)); y < h; y++)
      for (let X = 0; X < l; X++) {
        const v = lu(X, y);
        if (v) poser(X, Y0 + saut + y - ((f >> 1) % 2 === patte(X) % 2 ? 2 : 0), v);
      }
    for (let y = 0; y < jambes; y++)
      for (let X = 0; X < l; X++) {
        const v = lu(X, y);
        if (v) poser(X, Y0 + y, v);
      }
    // La corde, nouée autour de la hampe sur le dos.
    const noeud = Y0 + dos;
    hampe(noeud - 4, noeud + 3);
    for (const [y, large] of [[noeud - 1, 3], [noeud + 1, 4]] as const) for (let i = -large; i < large; i++) poser(milieu + i, y, i === -large || i === large - 1 ? BOIS : (i + y) % 2 ? "#e6c681" : "#a0753d");
  }
  return c;
}
