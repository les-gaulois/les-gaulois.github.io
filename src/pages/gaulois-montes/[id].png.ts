import type { APIRoute, GetStaticPaths } from "astro";
import { FAMILIERS_MEMBRES_FILE, familiersDuCache } from "../../lib/familiers-joueurs";
import { gauloisDuSite, pngDuGauloisMonte, portraitDeCarte } from "../../lib/gaulois-site";

/**
 * L'image du Gaulois assis de chaque membre au pseudo public qui montre une monture, pour sa carte
 * (src/lib/gaulois-site.ts, `portraitDeCarte`). Sans Gaulois ni familier relevés avant la construction, aucune image.
 */
export const getStaticPaths = (() =>
  [...familiersDuCache(FAMILIERS_MEMBRES_FILE, gauloisDuSite().keys())].flatMap(([id, familier]) => (portraitDeCarte(id, familier)?.monte ? [{ params: { id }, props: { familier } }] : []))) satisfies GetStaticPaths;

export const GET: APIRoute<{ familier: string }> = async ({ params, props }) => {
  const png = await pngDuGauloisMonte(params["id"] ?? "", props.familier);
  if (!png) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
