/**
 * L'image fixe d'un cadre, pour les cartes du défilé du rayon « Cadres » (`src/components/village/Cadres.tsx`) : le cadre
 * à un instant choisi, autour de la bannière du membre ou du fond marine de la carte. Depuis les cadres fins (28 novembre
 * 2026), il est peint à la forme de la carte de cosmétique qui le montre (70 × 98 cases, coins de 3,5 cases), agrandie
 * pour garder le dessin du cadre, juste à l'intérieur de son rebord clair (deux cases, `.cc-rebord`) : son liseré en suit
 * les côtés au lieu d'être coupé en haut et en bas ou caché sous le rebord. Navigateur seulement.
 */
import { INSTANT_DU_CADRE_FIGE, peindreLeCadre, type CadreDeCarte, type FormeDuCadre } from "../fx/cadres-carte";

/** La carte de cosmétique (`CARTE` de `carte-du-cosmetique.ts`, 70 × 98 cases), à 96 cases de large. */
export const CARTE_DE_LA_VIGNETTE: FormeDuCadre = { largeur: 96, hauteur: 134, rayon: 4.8 };
/** Le rebord de la carte de cosmétique, deux de ses cases, soit trois ici (2,7 arrondi au-dessus). */
const REBORD = 3;
/** L'intérieur du rebord, où se peint le cadre : ses coins font une case et demie de la carte de cosmétique. */
const DANS_LE_REBORD: FormeDuCadre = { largeur: 96 - 2 * REBORD, hauteur: 134 - 2 * REBORD, rayon: 2.1 };

export function peindreLaVignetteDuCadre(toile: HTMLCanvasElement, id: CadreDeCarte, banniere: HTMLImageElement | null): void {
  const ctx = toile.getContext("2d");
  if (!ctx) return;
  const { largeur: l, hauteur: h } = CARTE_DE_LA_VIGNETTE;
  ctx.clearRect(0, 0, l, h);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0a1230";
  ctx.fillRect(0, 0, l, h);
  if (banniere && banniere.naturalWidth > 0 && banniere.naturalHeight > 0) {
    // La bannière couvre la carte, centrée, comme sur la carte elle-même.
    const large = Math.min(banniere.naturalWidth, (banniere.naturalHeight * l) / h);
    ctx.drawImage(banniere, (banniere.naturalWidth - large) / 2, 0, large, banniere.naturalHeight, 0, 0, l, h);
  }
  const tampon = document.createElement("canvas");
  tampon.width = DANS_LE_REBORD.largeur;
  tampon.height = DANS_LE_REBORD.hauteur;
  const encre = tampon.getContext("2d");
  if (!encre) return;
  const image = encre.createImageData(DANS_LE_REBORD.largeur, DANS_LE_REBORD.hauteur);
  peindreLeCadre(id, INSTANT_DU_CADRE_FIGE, image.data, 0, 0, DANS_LE_REBORD);
  encre.putImageData(image, 0, 0);
  ctx.drawImage(tampon, REBORD, REBORD);
}
