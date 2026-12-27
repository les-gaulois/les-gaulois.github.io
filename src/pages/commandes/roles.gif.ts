import type { APIRoute } from "astro";
import { clan } from "../../../config/clan";
import { rolesGifDuSite } from "../../lib/roles-gif";

/** Le panneau des rôles en GIF, que pose /roles sur Discord (src/lib/roles-gif.ts). */
export const GET: APIRoute = async () => new Response(new Uint8Array((await rolesGifDuSite(clan.links.site)).gif), { headers: { "Content-Type": "image/gif" } });
