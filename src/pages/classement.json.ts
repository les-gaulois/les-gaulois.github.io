import { classementPublie } from "../lib/classement-discord";
import { loadMemberResultsOnce, loadMembers, loadMeta, loadSessionIndex, unreadableSessionFiles } from "../lib/data";

/**
 * Le classement du salon « classement » de Discord, lu par la fonction `code-discord` (src/lib/classement-discord.ts) : les
 * membres au pseudo public, l'identifiant de leur fiche et leurs points, que le site montre déjà. Sans parties lues, ou avec un
 * mois de sessions illisible : `null`, plutôt que des totaux trop courts, et la fonction garde le classement d'avant.
 */
export function GET() {
  const classement =
    unreadableSessionFiles().length === 0
      ? classementPublie({ membres: loadMembers(), resultats: loadMemberResultsOnce(), sessions: loadSessionIndex(), coveredUntil: loadMeta().sessions.coveredUntil })
      : null;
  return new Response(JSON.stringify(classement), { headers: { "Content-Type": "application/json" } });
}
