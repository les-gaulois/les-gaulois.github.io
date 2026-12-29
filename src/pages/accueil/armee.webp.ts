import type { APIRoute } from "astro";
import { armeeDuSite } from "../../lib/armee-du-site";

/** La planche des Gaulois du haut de l'accueil (src/lib/armee-accueil.ts). */
export const GET: APIRoute = async () => new Response(new Uint8Array((await armeeDuSite()).planche), { headers: { "Content-Type": "image/webp" } });
