/**
 * La flamme de série, en pixels : elle brûle près du Gaulois d'un membre tant que sa série de victoires en équipe sous le
 * tag dure, à partir de 5 d'affilée, et s'éteint à la première défaite. Elle se pose sur l'image de la fiche (fond marine)
 * et sur la page de la fiche (page blanche) : son contour sombre la tient sur les deux. Onze cases sur quinze, une langue
 * à droite, un cœur clair en bas. Toujours décorative : le nombre de victoires d'affilée s'écrit en mots à côté.
 * Dessinée case par case pour ce site, sans emprunt à une œuvre existante.
 * Design : Claude Fable 5.2, 15 novembre 2026.
 */
import { type Decor, Planche } from "./village/decor";

/** Du bord au cœur : le contour, la braise, l'orange, le jaune, le cœur. */
const FEU = {
  contour: "#4a1206",
  braise: "#d92d0f",
  orange: "#f5760f",
  jaune: "#ffc61a",
  coeur: "#fff1a8",
};

const LIGNES = [
  "....o......",
  "...oro.....",
  "...orro....",
  "...orero...",
  "..oreero.o.",
  "..oreeeroro",
  ".oreejeerro",
  ".orejjeeero",
  "oreejjjeero",
  "orejjcjjero",
  "orejccjjero",
  "orejcccjero",
  ".orejcjero.",
  "..orrrrro..",
  "...ooooo...",
] as const;

/** La flamme : 11 cases de large, 15 de haut, le pied au milieu de la dernière rangée. */
export const FLAMME: Decor = (() => {
  const planche = new Planche(LIGNES[0].length, LIGNES.length);
  planche.lettres(0, 0, LIGNES, {
    o: FEU.contour,
    r: FEU.braise,
    e: FEU.orange,
    j: FEU.jaune,
    c: FEU.coeur,
  });
  return planche.decor();
})();

/** Les couleurs des lettres du dessin. */
const LETTRES = { o: FEU.contour, r: FEU.braise, e: FEU.orange, j: FEU.jaune, c: FEU.coeur };

/** De combien de cases glisse chacune des quatre rangées du haut, vue par vue : la pointe penche, puis revient. */
const PENCHE = [
  [0, 0, 0, 0],
  [1, 0, 0, 0],
  [1, 1, 0, 0],
  [0, 0, 0, 0],
  [-1, 0, 0, 0],
  [-1, -1, 0, 0],
] as const;
const glisse = (ligne: string, de: number): string => (de > 0 ? ".".repeat(de) + ligne.slice(0, -de) : de < 0 ? ligne.slice(-de) + ".".repeat(-de) : ligne);

/** Le nombre de vues de la flamme qui danse avant qu'elle ne reprenne. */
export const VUES_DE_LA_FLAMME = 6;

/**
 * La flamme qui danse, pour le GIF de l'annonce sur Discord (`affiches-image.ts`, 20 décembre 2026) : la même forme, dont
 * la pointe penche d'une case, le cœur clair monte une vue sur deux, et la langue de droite se couche une vue sur trois.
 * La vue 0 est `FLAMME`, case pour case. Mouvement lent, sans clignotement.
 */
export function flammeQuiDanse(vue: number): Decor {
  const v = ((Math.trunc(vue) % VUES_DE_LA_FLAMME) + VUES_DE_LA_FLAMME) % VUES_DE_LA_FLAMME;
  const lignes = LIGNES.map((ligne, i) => (i < 4 ? glisse(ligne, PENCHE[v]![i]!) : ligne));
  if (v % 2 === 1) lignes[8] = "oreejcjeero";
  if (v % 3 === 2) {
    lignes[4] = "..oreero...";
    lignes[5] = "..oreeero..";
  }
  const planche = new Planche(LIGNES[0].length, LIGNES.length);
  planche.lettres(0, 0, lignes, LETTRES);
  return planche.decor();
}

/** L'or du record personnel, du bord au cœur : le contour, le vieil or, l'or, l'or clair, l'éclat. Ni rouge ni orange. */
const OR = {
  contour: "#3a2606",
  vieilOr: "#9c6a0c",
  or: "#d9a21b",
  clair: "#ffd84a",
  eclat: "#fffbe6",
};

/**
 * La flamme dorée : la même forme, case pour case, quand la série en cours bat l'ancien record du membre, qui avait lui-même
 * eu sa flamme (5 victoires d'affilée et plus ; `RecordPersonnel.doree`). L'or ne dit rien seul : « son record » s'écrit en
 * mots à côté.
 * Design : Claude Fable 5.2, 15 novembre 2026.
 */
export const FLAMME_DOREE: Decor = (() => {
  const planche = new Planche(LIGNES[0].length, LIGNES.length);
  planche.lettres(0, 0, LIGNES, {
    o: OR.contour,
    r: OR.vieilOr,
    e: OR.or,
    j: OR.clair,
    c: OR.eclat,
  });
  return planche.decor();
})();
