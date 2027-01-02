import { loadMeta, loadSessions } from "../lib/data";
import { heuresDuSoir } from "../lib/quand-jouer";
import { buildHeatmap } from "../lib/sessions";

/** L'heure du soir où le clan joue le plus, du lundi au dimanche : le robot l'écrit dans créer-ton-vocal (`vocal.ts`). */
export function GET() {
  const heures = heuresDuSoir(buildHeatmap(loadSessions(), loadMeta().sessions.coveredUntil));
  return new Response(JSON.stringify({ heures }), { headers: { "Content-Type": "application/json" } });
}
