import type { APIRoute } from "astro";
import { armeeDuSite } from "../../lib/armee-du-site";

/** Où est chaque Gaulois sur la planche, son pseudo public et ses victoires, et les cases des boss. */
export const GET: APIRoute = async () => new Response(JSON.stringify((await armeeDuSite()).donnees), { headers: { "Content-Type": "application/json" } });
