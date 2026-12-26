import type { APIRoute } from "astro";
import { panneauGifDuSite } from "../../lib/boosters-gif";

/** Le panneau des boosters en GIF, que pose /boosters sur Discord (src/lib/boosters-gif.ts). */
export const GET: APIRoute = async () => new Response(new Uint8Array((await panneauGifDuSite()).gif), { headers: { "Content-Type": "image/gif" } });
