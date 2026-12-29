import type { APIRoute } from "astro";
import sharp from "sharp";
import { dessinDuHeraut, rgbaDeLaPlanche } from "../../lib/heraut/dessin";

/** Le héraut des plaques de nouveautés, peint à la construction du site : quatre poses en une planche, une case par pixel. */
export const GET: APIRoute = async () => {
  const planche = dessinDuHeraut();
  const png = await sharp(rgbaDeLaPlanche(planche), { raw: { width: planche.largeur * planche.images.length, height: planche.hauteur, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
