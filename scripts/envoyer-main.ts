/**
 * Annonce sur Discord, en image, les victoires sur le boss du jour de « La main de Gaulois » et leur plus belle combinaison,
 * toutes les 5 minutes, après les victoires en duel (workflow victoires.yml, lancé par la tâche « Victoires GAL » de
 * cron-job.org).
 *   npm run main:envoyer
 * Le salon des duels, réglé dans Direction > Discord ; sans lui, celui des achats, puis celui des nouvelles. Les victoires se
 * lisent au serveur avec SUPABASE_URL et SUPABASE_SECRET_KEY (main_annonces_a_envoyer), qui note chaque envoi
 * (noter_annonces_main). Le robot garde aussi chaque envoi accepté dans .cache/main-envoi.json, gardé par le cache du
 * workflow et jamais dans data/. Sans lien, sans serveur ou tant que la phase 5 n'est pas collée, ne fait rien. Rien
 * n'entre dans la file tant que le jeu est fermé. Voir src/lib/main-discord.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { clan } from "../config/clan";
import { isWebhookUrl } from "../src/lib/gazette-discord";
import { mainsPass, parseMainsState, sendMain, serveurDesMains, victoireImageAlt, type MainsSendState } from "../src/lib/main-discord";
import { salonLink } from "../src/lib/salon-lien";

const STATE_FILE = ".cache/main-envoi.json";

const { link, warning: linkWarning } = await salonLink("duels");
if (linkWarning) {
  console.log(`::notice::Main de Gaulois : ${linkWarning} ; le salon choisi n'est pas connu, rien n'est envoyé ce passage-ci.`);
  process.exit(0);
}
if (!link) {
  console.log("Pas de lien pour le salon des duels, ni pour ceux des achats et des nouvelles : rien n'est annoncé.");
  process.exit(0);
}
if (!isWebhookUrl(link)) {
  console.log("::warning::Main de Gaulois : le lien Discord n'a pas la forme attendue, rien n'est envoyé.");
  process.exit(1);
}

try {
  const gardee = parseMainsState(existsSync(STATE_FILE) ? readFileSync(STATE_FILE, "utf8") : null);
  if (gardee.warning) console.log(`::warning::Main de Gaulois : ${gardee.warning}.`);
  const result = await mainsPass({
    serveur: serveurDesMains(),
    stored: gardee.state,
    now: new Date(),
    note: (state: MainsSendState) => {
      mkdirSync(dirname(STATE_FILE), { recursive: true });
      writeFileSync(STATE_FILE, `${JSON.stringify(state)}\n`);
    },
    send: (victoire) =>
      sendMain({
        link,
        victoire,
        // Chargé seulement au moment d'envoyer : si le dessin ne marche pas, le message part quand même, en texte.
        renderImage: async (v) => {
          const { GazetteFonts } = await import("../src/lib/gazette-image");
          const { mainCard, renderMainCard } = await import("../src/lib/main-image");
          const root = process.cwd();
          const fonts = new GazetteFonts(root);
          const card = mainCard(v, fonts.width, (char) => fonts.draws(char, "strong"));
          return { png: await renderMainCard(card, fonts, root), alt: victoireImageAlt(v) };
        },
        siteUrl: clan.links.site,
        fetch,
        log: console.log,
      }),
    log: console.log,
  });
  if (result.failed) process.exitCode = 1;
} catch (e) {
  // Le message d'une erreur ne contient jamais le lien : seul l'appel à Discord le reçoit.
  console.log(`::warning::Main de Gaulois : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
