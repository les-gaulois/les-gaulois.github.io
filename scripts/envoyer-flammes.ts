/**
 * Annonce sur Discord, en GIF, la flamme de série d'un membre : quand il atteint 5 victoires d'affilée en équipe sous le tag,
 * puis chaque dizaine. Lancé par la GitHub Action après la collecte (site.yml).
 *   npm run flammes:envoyer
 * Le salon des nouvelles, #gal-rapport, réglé dans Direction > Discord, comme la première victoire (29 décembre 2026, demande
 * du pilote ; celui des achats du village la veille, celui des victoires avant). Sans lien, ne fait rien, et ne note rien.
 * Les séries viennent des données de l'API (src/lib/serie-en-cours.ts) ; le Gaulois et la bannière du
 * membre se lisent au serveur avec SUPABASE_URL et SUPABASE_SECRET_KEY : sans eux, l'affiche part avec le décor seul.
 * Le premier passage note où en est chacun, sans rien annoncer. L'état est dans data/flammes-envoi.json : voir
 * src/lib/affiches-discord.ts.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { clan } from "../config/clan";
import { afficheDeLaFlamme, flammeImageAlt, flammesPass, parseFlammesState, sendFlamme } from "../src/lib/affiches-discord";
import { lireBannieresDesJoueurs } from "../src/lib/bannieres-joueurs";
import { loadMembers, loadSeriesEnCours } from "../src/lib/data";
import { gauloisDuPassage } from "../src/lib/gaulois-envois";
import { isWebhookUrl } from "../src/lib/gazette-discord";
import { mentionsDuPassage } from "../src/lib/mentions-discord";
import { salonLink } from "../src/lib/salon-lien";

const STATE_FILE = "data/flammes-envoi.json";
const readText = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null);

// Sans lecture de la Direction, rien ne part dans un autre salon que celui choisi : le passage suivant réessaie.
const { link, warning: linkWarning } = await salonLink("nouvelles");
if (linkWarning) {
  console.log(`::notice::Flammes : ${linkWarning} ; le salon choisi n'est pas connu, rien n'est envoyé ce passage-ci.`);
  process.exit(0);
}
if (!link) {
  console.log("Pas de lien pour le salon des nouvelles, ni dans la Direction ni dans DISCORD_WEBHOOK_GAZETTE : aucune flamme annoncée.");
  process.exit(0);
}
if (!isWebhookUrl(link)) {
  console.log("::warning::Flammes : le lien Discord n'a pas la forme attendue, rien n'est envoyé.");
  process.exit(1);
}

try {
  const mentionsDe = mentionsDuPassage();
  const { state: stored, warning } = parseFlammesState(readText(STATE_FILE));
  if (warning) console.log(`::warning::Flammes : ${warning}.`);
  const noms = new Map((loadMembers()?.members ?? []).flatMap((m) => (m.username && m.publicId ? [[m.publicId, m.username] as const] : [])));
  const gauloisDe = gauloisDuPassage();
  const result = await flammesPass({
    stored,
    series: loadSeriesEnCours(),
    noms,
    send: (flamme) =>
      sendFlamme({ link, mentions: mentionsDe("joueurs", [flamme.id]), siteUrl: clan.links.site, fetch, log: console.log }, flamme, clan.tag, async (f) => {
        // Chargé seulement au moment d'envoyer : si le dessin ne marche pas, le message part quand même, en texte.
        const { GazetteFonts } = await import("../src/lib/gazette-image");
        const { renderAffiche, renderAfficheGif } = await import("../src/lib/affiches-image");
        const root = process.cwd();
        const fonts = new GazetteFonts(root);
        const tenue = (await gauloisDe([f.id])).get(f.id) ?? null;
        const bannieres = await lireBannieresDesJoueurs([f.id], process.env["SUPABASE_URL"], process.env["SUPABASE_SECRET_KEY"]);
        const affiche = afficheDeLaFlamme(f, clan.tag, tenue, bannieres.bannieres.get(f.id)?.id ?? null, fonts.drawable(f.username, "strong"));
        const alt = flammeImageAlt(f, clan.tag);
        try {
          return { png: await renderAfficheGif(affiche, clan.links.site, fonts, root), alt, format: "gif" as const };
        } catch (e) {
          console.log(`Flammes : le GIF ne se fait pas (${e instanceof Error ? e.message : String(e)}), l'image fixe part à sa place.`);
          return { png: await renderAffiche(affiche, clan.links.site, fonts, root), alt, format: "png" as const };
        }
      }),
    note: (state) => writeFileSync(STATE_FILE, `${JSON.stringify(state)}\n`),
    log: console.log,
  });
  if (result.state) writeFileSync(STATE_FILE, `${JSON.stringify(result.state)}\n`);
  if (result.failed) process.exitCode = 1;
} catch (e) {
  // Le message d'une erreur ne contient jamais le lien : seul l'appel à Discord le reçoit.
  console.log(`::warning::Flammes : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
