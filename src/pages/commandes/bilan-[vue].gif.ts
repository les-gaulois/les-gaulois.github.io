import type { APIRoute, GetStaticPaths } from "astro";
import type { Sujet } from "../../../supabase/functions/code-discord/bilan.ts";
import { dessinerLeBilan, VUES_DU_BILAN } from "../../lib/bilan-images";
import { GazetteFonts } from "../../lib/gazette-image";

/** Les images de /bilan, sans aucun chiffre : la fonction `code-discord` y écrit les siens (src/lib/bilan-images.ts). */
export const getStaticPaths = (() => VUES_DU_BILAN.map((vue) => ({ params: { vue } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const root = process.cwd();
  return new Response(await dessinerLeBilan(params["vue"] as Sujet | "resume", root, new GazetteFonts(root)), { headers: { "Content-Type": "image/gif" } });
};
