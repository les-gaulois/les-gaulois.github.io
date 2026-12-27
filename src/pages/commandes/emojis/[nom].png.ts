import type { APIRoute, GetStaticPaths } from "astro";
import sharp from "sharp";
import { tousLesEmojis } from "../../../lib/emojis-discord";

/**
 * Les émojis du robot sur Discord, en PNG de 128 pixels (src/lib/emojis-discord.ts) : la fonction `code-discord` les lit
 * ici, par leur adresse dans /commandes.json, et les dépose chez Discord la première fois qu'elle en a besoin.
 */
export const getStaticPaths = (() => tousLesEmojis().map(({ name, svg }) => ({ params: { nom: name }, props: { svg } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const png = await sharp(Buffer.from((props as { svg: string }).svg)).png({ compressionLevel: 9 }).toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
