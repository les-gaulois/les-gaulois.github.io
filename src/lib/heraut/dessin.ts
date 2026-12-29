/**
 * Le héraut des plaques de nouveautés de « Mon Gaulois » (PlaquesDeNouveautes.astro) : le Gaulois de départ, un carnyx en
 * main, en quatre poses. Rien n'est dessiné ici : les poses sont celles du village (`src/lib/village/poses.ts`), à partir
 * des cases de `casesDuGaulois`. Peint à la construction du site (`src/pages/village/heraut.png.ts`) : ne pas l'importer
 * depuis un script du navigateur, il porte tout le dessin du Gaulois.
 */
import { GAULOIS_HAUTEUR, GAULOIS_LARGEUR, TENUE_DE_DEPART, casesDuGaulois, type Tenue } from "../gaulois";
import { casesDesPieds, poseDeMarche, sansArme } from "../village/poses";

export interface Planche {
  largeur: number;
  hauteur: number;
  images: readonly (string | null)[][];
}

/** Debout, pied gauche levé, pied droit levé, yeux fermés : l'ordre que montre 37-jeu-plaques.css. */
export function dessinDuHeraut(): Planche {
  const tenue: Tenue = { ...TENUE_DE_DEPART, arme: "carnyx" };
  const debout = casesDuGaulois(tenue);
  const pieds = casesDesPieds(tenue);
  const sansSonArme = casesDuGaulois(sansArme(tenue));
  return {
    largeur: GAULOIS_LARGEUR,
    hauteur: GAULOIS_HAUTEUR,
    images: [debout, poseDeMarche(debout, "gauche", pieds, sansSonArme), poseDeMarche(debout, "droite", pieds, sansSonArme), casesDuGaulois(tenue, { yeuxFermes: true })],
  };
}

/** Une planche en pixels RGBA : ses images côte à côte, une case par pixel, transparent là où la case est vide. */
export function rgbaDeLaPlanche(planche: Planche): Uint8Array {
  const largeur = planche.largeur * planche.images.length;
  const rgba = new Uint8Array(largeur * planche.hauteur * 4);
  planche.images.forEach((cases, rang) => {
    cases.forEach((couleur, i) => {
      if (!couleur) return;
      const o = (Math.floor(i / planche.largeur) * largeur + rang * planche.largeur + (i % planche.largeur)) * 4;
      rgba[o] = parseInt(couleur.slice(1, 3), 16);
      rgba[o + 1] = parseInt(couleur.slice(3, 5), 16);
      rgba[o + 2] = parseInt(couleur.slice(5, 7), 16);
      rgba[o + 3] = 255;
    });
  });
  return rgba;
}
