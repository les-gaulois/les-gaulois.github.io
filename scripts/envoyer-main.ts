/**
 * Annonce sur Discord, en image, les victoires sur le boss du jour de « La main de Gaulois » et leur plus belle combinaison,
 * toutes les 5 minutes, après les victoires en duel (workflow victoires.yml, lancé par la tâche « Victoires GAL » de
 * cron-job.org). L'image est un GIF au style de la cinématique du duel (src/lib/main-film.ts), filmé dans un navigateur
 * sans écran (scripts/film-de-la-main.ts), ouvert à la première victoire du passage seulement ; si le film ne se fait pas
 * (pas de navigateur, boss inconnu, GIF trop lourd), l'image fixe part à sa place (src/lib/main-image.ts).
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
import { mainsPass, parseMainsState, sendMain, serveurDesMains, victoireImageAlt, type ImageDeLaVictoire, type MainsSendState, type VictoireSurLeBoss } from "../src/lib/main-discord";
import type { FilmDeLaMain } from "./film-de-la-main";
import { mentionsDuPassage } from "../src/lib/mentions-discord";
import { salonLink } from "../src/lib/salon-lien";

const STATE_FILE = ".cache/main-envoi.json";
const enMo = (octets: number): string => (octets / 1_048_576).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** Le navigateur du film, ouvert à la première victoire du passage et gardé pour les suivantes ; fermé à la fin. */
let film: Promise<FilmDeLaMain> | null = null;
const root = process.cwd();

async function imageDeLaVictoire(v: VictoireSurLeBoss): Promise<ImageDeLaVictoire> {
  // Chargé seulement au moment d'envoyer : si le dessin ne marche pas, le message part quand même, en texte.
  const { GazetteFonts } = await import("../src/lib/gazette-image");
  const { enTeteDuFilm, mainCard, renderMainCard } = await import("../src/lib/main-image");
  const fonts = new GazetteFonts(root);
  const draws = (char: string) => fonts.draws(char, "strong");
  const alt = victoireImageAlt(v);
  try {
    const debut = Date.now();
    const { POIDS_MAX_DU_GIF, fichierDuFilm } = await import("../src/lib/main-film");
    film ??= import("./film-de-la-main").then((m) => m.ouvrirLeFilm(root));
    const lu = await film;
    const gif = await lu.filmer(v, await renderMainCard(enTeteDuFilm(v, fonts.width, draws), fonts, root));
    if (gif.length > POIDS_MAX_DU_GIF) throw new Error(`GIF trop lourd, ${enMo(gif.length)} Mo`);
    console.log(`Main de Gaulois : victoire n° ${v.id} filmée en GIF (${fichierDuFilm(v)}, ${enMo(gif.length)} Mo, ${Math.round((Date.now() - debut) / 1000)} s, ${lu.navigateur}).`);
    return { png: gif, alt, format: "gif" };
  } catch (e) {
    const raison = (e instanceof Error ? e.message : String(e)).split(/\r?\n/)[0];
    console.log(`::notice::Main de Gaulois : pas de GIF pour la victoire n° ${v.id} (${raison}), l'image fixe part à sa place.`);
  }
  const card = mainCard(v, fonts.width, draws);
  return { png: await renderMainCard(card, fonts, root), alt };
}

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
  const mentionsDe = mentionsDuPassage();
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
        renderImage: imageDeLaVictoire,
        mentions: mentionsDe("mains", [victoire.id]),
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
} finally {
  // `film` n'est posé que pendant l'envoi : TypeScript ne le voit pas d'ici.
  const ouvert = film as Promise<FilmDeLaMain> | null;
  if (ouvert) await ouvert.then((f) => f.fermer(), () => undefined).catch(() => undefined);
}
