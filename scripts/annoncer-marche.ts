/**
 * Annonce les nouvelles offres et demandes du marché des Gaulois sur Discord, en image, toutes les 5 minutes, après les achats
 * (workflow victoires.yml, lancé par la tâche « Victoires GAL » de cron-job.org).
 *   npm run marche:annoncer
 * Le salon du marché, réglé dans Direction > Discord (depuis le 20 décembre 2026) ; sans lui, le salon des achats, puis celui des nouvelles (lien de la Direction, sinon le
 * secret DISCORD_WEBHOOK_GAZETTE). Les offres et demandes se lisent au serveur avec SUPABASE_URL et SUPABASE_SECRET_KEY
 * (fonction annonces_du_marche). Sans lien ou sans serveur, ne fait rien, et ne note rien.
 * Le robot « Le Gaulois » poste chaque objet avec son bouton d'achat (src/lib/marche-robot.ts) ; à la fin de chaque passage, il
 * efface ceux qui ne sont plus en vente, si la base ne l'a pas déjà réveillé.
 * Les derniers numéros traités et les annonces parties sont notés dans data/marche-envoi.json, et dans sa copie
 * .cache/marche-envoi.json, gardée par le cache du workflow. Voir src/lib/marche-discord.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { clan } from "../config/clan";
import { isWebhookUrl } from "../src/lib/gazette-discord";
import { DESSIN_DU_MARCHE, lireLeMarche, marchePass, mergeMarcheStates, parseMarcheState, rattraperLeMarche, sendMarche, type ImageDuMarche, type MarcheSendState } from "../src/lib/marche-discord";
import { robotDuMarche, salonDuLien } from "../src/lib/marche-robot";
import { mentionsDuPassage } from "../src/lib/mentions-discord";
import { salonLink } from "../src/lib/salon-lien";

const STATE_FILE = "data/marche-envoi.json";
const CACHED_STATE_FILE = ".cache/marche-envoi.json";

const readText = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null);

// Le salon du marché, sinon celui des achats : sans lecture de la Direction, rien ne part dans un autre ; le passage suivant réessaie.
const { link, warning: linkWarning } = await salonLink("marche");
if (linkWarning) {
  console.log(`::notice::Marché des Gaulois : ${linkWarning} ; le salon choisi n'est pas connu, rien n'est envoyé ce passage-ci.`);
  process.exit(0);
}
if (!link) {
  console.log("Pas de lien pour le salon du marché, celui des achats ni celui des nouvelles, ni dans la Direction ni dans DISCORD_WEBHOOK_GAZETTE : rien n'est annoncé.");
  process.exit(0);
}
if (!isWebhookUrl(link)) {
  console.log("::warning::Marché des Gaulois : le lien Discord n'a pas la forme attendue, rien n'est envoyé.");
  process.exit(1);
}

try {
  const mentionsDe = mentionsDuPassage();
  const cached = parseMarcheState(readText(CACHED_STATE_FILE), "elle est ignorée");
  if (cached.warning) console.log("Marché des Gaulois : copie en cache de l'état illisible, elle est ignorée.");
  const noted = parseMarcheState(readText(STATE_FILE), cached.state ? "sa copie gardée en cache sert" : undefined);
  if (noted.warning) console.log(`::warning::Marché des Gaulois : ${noted.warning}.`);
  const stored = mergeMarcheStates(noted.state, cached.state);
  const now = new Date();
  const ecrire = (state: MarcheSendState) => {
    const text = `${JSON.stringify(state)}\n`;
    writeFileSync(STATE_FILE, text);
    mkdirSync(dirname(CACHED_STATE_FILE), { recursive: true });
    writeFileSync(CACHED_STATE_FILE, text);
  };
  const url = process.env["SUPABASE_URL"]?.trim();
  const key = process.env["SUPABASE_SECRET_KEY"]?.trim();
  // Le salon n'est demandé à Discord qu'au premier envoi du passage.
  let robot: ReturnType<typeof robotDuMarche> | undefined;
  const leRobot = async () => (url && key ? (robot ??= robotDuMarche({ url, key, salon: await salonDuLien(link, fetch), fetch })) : undefined);
  // Chargé seulement au moment d'envoyer : si le dessin ne marche pas, le message part quand même, en texte.
  const renderImage = async (a: ImageDuMarche) => {
    const { GazetteFonts } = await import("../src/lib/gazette-image");
    const { marcheCard, marcheImageAlt, renderMarcheCard } = await import("../src/lib/marche-image");
    const root = process.cwd();
    const fonts = new GazetteFonts(root);
    const card = marcheCard(a, clan.links.site, fonts.width, (char) => fonts.draws(char, "strong"));
    return { png: await renderMarcheCard(card, fonts, root), alt: marcheImageAlt(a) };
  };
  const result = await marchePass({
    stored,
    lire: (offres, demandes) => lireLeMarche(offres, demandes),
    now,
    note: ecrire,
    send: async (image) =>
      sendMarche({
        link,
        image,
        robot: await leRobot(),
        mentions: mentionsDe(image.sorte === "offre" ? "offres" : "demandes", image.annonces.map((a) => a.id)),
        renderImage,
        siteUrl: clan.links.site,
        fetch,
        log: console.log,
      }),
    log: console.log,
  });
  const state = result.state ?? (stored && JSON.stringify(stored) !== JSON.stringify(noted.state) ? stored : null);
  if (state) ecrire(state);
  let etat = state ?? stored;
  if (etat && !etat.rattrape && !result.failed && url && key) {
    const fini = await rattraperLeMarche({
      lire: lireLeMarche,
      poster: async (image) => {
        const dessin = await renderImage(image).catch(() => null);
        const envoi = dessin ? await (await leRobot())!.poster(image.annonces[0]!, dessin.png, dessin.alt) : ({ etat: "refuse", raison: "image impossible à dessiner" } as const);
        if (envoi.etat !== "poste") console.log(`::warning::Marché des Gaulois : rattrapage en attente, ${envoi.raison}.`);
        return envoi.etat;
      },
      log: console.log,
    });
    if (fini) ecrire((etat = { ...etat, rattrape: true }));
  }
  // Le dessin a changé : les images des objets encore au marché sont refaites sur place, une fois.
  if (etat && (etat.dessin ?? 1) < DESSIN_DU_MARCHE && !result.failed && url && key) {
    const fini = await rattraperLeMarche({
      lire: lireLeMarche,
      poster: async (image) => {
        const dessin = await renderImage(image).catch(() => null);
        const mentions = await mentionsDe(image.sorte === "offre" ? "offres" : "demandes", image.annonces.map((a) => a.id))();
        const envoi = dessin ? await (await leRobot())!.refaire(image.annonces[0]!, dessin.png, dessin.alt, mentions) : ({ etat: "refuse", raison: "image impossible à dessiner" } as const);
        if (envoi.etat !== "poste") console.log(`::warning::Marché des Gaulois : image pas encore refaite, ${envoi.raison}.`);
        else if (envoi.introuvable) console.log(`::notice::Marché des Gaulois : une image à refaire n'est plus dans le salon.`);
        return envoi.etat;
      },
      log: console.log,
      fait: "au nouveau dessin",
    });
    if (fini) ecrire({ ...etat, dessin: DESSIN_DU_MARCHE });
  }
  if (url && key && !(await robotDuMarche({ url, key, salon: null, fetch }).ranger())) console.log("::notice::Marché des Gaulois : le robot n'a pas pu ranger les objets vendus, il réessaiera au prochain passage.");
  if (result.failed) process.exitCode = 1;
} catch (e) {
  // Le message d'une erreur ne contient jamais le lien : seul l'appel à Discord le reçoit.
  console.log(`::warning::Marché des Gaulois : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
