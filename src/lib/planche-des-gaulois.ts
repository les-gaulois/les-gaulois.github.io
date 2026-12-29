/**
 * Quatorze Gaulois en tenues gratuites, pour les scènes de « Tout le clan » (page Records) : les fiches des parties ne disent
 * pas qui y était, ils ne représentent donc personne. Une seule image, calculée à la construction, écrite dans la page.
 */
import sharp from "sharp";
import { tenueAuHasard } from "./gaulois";
import { dessinsDuGaulois, imageDeLaPose, MARGES, POSE_DE_REPOS } from "./jeu/gestes-armes";
import { COLONNE, NOMBRE_DE_GAULOIS, RANGEE } from "./scenes-des-records";

let planche: Promise<string> | null = null;

/** Une colonne par Gaulois, tous au repos. */
export function plancheDesGaulois(): Promise<string> {
  return (planche ??= (async () => {
    let graine = 7;
    const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
    const large = COLONNE * NOMBRE_DE_GAULOIS;
    const pixels = Buffer.alloc(large * RANGEE * 4);
    for (let n = 0; n < NOMBRE_DE_GAULOIS; n++) {
      const dessins = dessinsDuGaulois(tenueAuHasard(hasard));
      const image = imageDeLaPose(dessins, POSE_DE_REPOS);
      image.cases.forEach((couleur, i) => {
        if (!couleur) return;
        const x = (i % image.largeur) - MARGES.gauche + 24;
        const y = Math.floor(i / image.largeur) - MARGES.haut + 35;
        if (x < 0 || y < 0 || x >= COLONNE || y >= RANGEE) return;
        const o = (y * large + n * COLONNE + x) * 4;
        pixels.set([1, 3, 5].map((p) => parseInt(couleur.slice(p, p + 2), 16)), o);
        pixels[o + 3] = 255;
      });
    }
    const png = await sharp(pixels, { raw: { width: large, height: RANGEE, channels: 4 } }).png({ compressionLevel: 9, palette: true }).toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  })());
}
