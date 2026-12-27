/**
 * Envoie la dernière gazette sur un salon Discord, lancé par la GitHub Action après la collecte.
 *   npm run gazette:envoyer
 * Avec le lien du salon des nouvelles, réglé dans Direction > Discord (lu avec SUPABASE_URL et SUPABASE_SECRET_KEY), sinon
 * le secret DISCORD_WEBHOOK_GAZETTE. Sans lien, ne fait rien. La dernière édition envoyée est notée dans data/gazette-envoi.json.
 * Le Gaulois du village des joueurs du podium, derrière leur marche : lus au serveur au moment de dessiner l'image, une fois.
 * Sans lecture, l'image part comme avant. Ils ne changent pas le format noté (`MESSAGE_FORMAT`) : aucune édition déjà
 * envoyée ne repart pour eux. Voir src/lib/gaulois-envois.ts.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { clan } from "../config/clan";
import { loadHistory, loadMembers, loadMemberWeeks, loadMeta, loadSessions, loadTerritoryReadings, unreadableSessionFiles } from "../src/lib/data";
import { avecOuSansGaulois, gauloisDuPassage } from "../src/lib/gaulois-envois";
import { gazetteEditions } from "../src/lib/gazette";
import { GazetteSendState, lastSentEdition, sendLatestGazette } from "../src/lib/gazette-discord";
import { mentionsDuPassage } from "../src/lib/mentions-discord";
import { salonLink } from "../src/lib/salon-lien";

const STATE_FILE = "data/gazette-envoi.json";

function readState(): GazetteSendState | null {
  if (!existsSync(STATE_FILE)) return null;
  const parsed = GazetteSendState.safeParse(JSON.parse(readFileSync(STATE_FILE, "utf8")));
  // Un fichier illisible pourrait faire renvoyer une édition : mieux vaut ne rien envoyer et le signaler.
  if (!parsed.success) throw new Error(`${STATE_FILE} est invalide.`);
  return parsed.data;
}

// Le lien réglé dans la Direction, sinon le secret DISCORD_WEBHOOK_GAZETTE : voir src/lib/salon-lien.ts.
const { link: webhook, warning: linkWarning } = await salonLink("nouvelles");
if (linkWarning) console.log(`Gazette : ${linkWarning}.`);
if (!webhook) {
  console.log("Pas de lien pour le salon des nouvelles, ni dans la Direction ni dans DISCORD_WEBHOOK_GAZETTE : rien à envoyer.");
  process.exit(0);
}

try {
  const mentionsDe = mentionsDuPassage();
  const members = loadMembers();
  const editions = gazetteEditions({
    sessions: loadSessions(),
    history: loadHistory(),
    territory: loadTerritoryReadings(),
    weekTops: loadMemberWeeks().tops,
    members,
    archiveStart: clan.archiveStart,
    completeThrough: loadMeta().sessions.completeThrough,
  });
  const gauloisDe = gauloisDuPassage();
  const result = await sendLatestGazette({
    webhook,
    editions,
    unreadable: unreadableSessionFiles(),
    // Chargé seulement au moment d'envoyer : si le dessin ne marche pas, le message part quand même, en texte.
    renderImage: async (edition) => {
      const { GazetteFonts, gazetteCard, gazetteImageAlt, renderGazetteCard } = await import("../src/lib/gazette-image");
      const root = process.cwd();
      const fonts = new GazetteFonts(root);
      // Un caractère qu'aucune police ne sait dessiner devient « ? » sur l'image ; sa description garde le pseudo entier.
      const drawn = edition.players ? { ...edition, players: edition.players.map((p) => ({ ...p, username: fonts.drawable(p.username, "strong") })) } : edition;
      const gaulois = await gauloisDe((edition.players ?? []).map((p) => p.id));
      const png = await avecOuSansGaulois(gaulois, (g) => renderGazetteCard(gazetteCard(drawn, clan.tag, clan.links.site, fonts.width, g), fonts, root));
      return { png, alt: gazetteImageAlt(edition, clan.tag) };
    },
    mentions: (edition) => mentionsDe("joueurs", (edition.players ?? []).map((p) => p.id)),
    lastSent: lastSentEdition(readState()),
    tag: clan.tag,
    siteUrl: clan.links.site,
    now: new Date(),
    fetch,
    log: console.log,
  });
  if (result.status === "sent") writeFileSync(STATE_FILE, `${JSON.stringify(result.state)}\n`);
  if (result.status === "failed" || result.status === "invalid") process.exitCode = 1;
} catch (e) {
  // Le message d'une erreur ne contient jamais le lien : seul l'appel à Discord le reçoit, et `sendLatestGazette` ne laisse rien sortir de cet appel.
  console.log(`::warning::Gazette : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
