/**
 * Remplace les messages d'arrivée du serveur Discord du clan par une image de bienvenue, et salue le nouveau venu dans le
 * salon général (src/lib/arrivees-general.ts). Lancé par la GitHub Action
 * `.github/workflows/victoires.yml`, toutes les 5 minutes, avant l'envoi des victoires.
 *   npm run arrivees:accueillir
 * Avec le jeton du robot des arrivées, dans le secret DISCORD_BOT_TOKEN de GitHub. Sans lui, ne fait rien. Ce robot est une
 * application Discord à part, pas celle de la connexion : voir « Les arrivées sur le serveur Discord » dans le README. Le
 * serveur est celui de src/lib/discord-commande.ts, sauf DISCORD_GUILD_ID ; le salon, celui de src/lib/arrivees-discord.ts.
 * Rien n'est gardé ni noté : voir src/lib/arrivees.ts. Pour voir les images sans rien envoyer : npm run arrivees:apercu.
 */
import { clan } from "../config/clan";
import { ARRIVALS_CHANNEL_ID, arrivalsPass, looksLikeToken } from "../src/lib/arrivees-discord";
import { GUILD_ID, isSnowflake } from "../src/lib/discord-commande";

// Le jeton seul : s'il a été collé avec « Bot » devant, comme dans un en-tête, ce mot part.
const token = (process.env["DISCORD_BOT_TOKEN"] ?? "").trim().replace(/^Bot\s+/i, "");
if (token === "") {
  console.log("Pas de jeton du robot (secret DISCORD_BOT_TOKEN) : aucun message d'arrivée remplacé.");
  process.exit(0);
}
const guildId = (process.env["DISCORD_GUILD_ID"] ?? "").trim() || GUILD_ID;
if (!isSnowflake(guildId) || !isSnowflake(ARRIVALS_CHANNEL_ID)) {
  console.log("::warning::Arrivées : le numéro du serveur ou du salon Discord n'a pas la forme attendue, rien n'est fait.");
  process.exit(1);
}
// Un secret qui n'a pas la forme d'un jeton de robot : le passage essaie quand même, et Discord tranchera, mais le journal
// dit où chercher. Le secret lui-même n'est jamais écrit.
if (!looksLikeToken(token)) {
  console.log("::warning::Arrivées : le secret DISCORD_BOT_TOKEN n'a pas la forme d'un jeton de robot. Ce n'est ni le « Client Secret » ni la « Public Key » : portail développeur, application du robot des arrivées, onglet « Bot », « Reset Token », puis « Copy ».");
}

try {
  // Chargés seulement ici : sans jeton, le passage ne lit ni police ni logo.
  const { GazetteFonts } = await import("../src/lib/gazette-image");
  const { arrivalAlt, renderArrival, WarriorAssets } = await import("../src/lib/arrivees-image");
  const { ambianceDe, GENERAL_TIPS, generalAlt, greeters, motsDAccueil } = await import("../src/lib/arrivees-general");
  const { GENERAL_GAULOIS_MAX, renderGeneral } = await import("../src/lib/arrivees-general-image");
  const { renderSalutGif } = await import("../src/lib/arrivees-general-gif");
  const { lireFamiliersDesJoueurs } = await import("../src/lib/familiers-joueurs");
  const { avecOuSansGaulois, gauloisDuPassage } = await import("../src/lib/gaulois-envois");
  const { leRobotSalue } = await import("../src/lib/arrivees-robot");
  const { loadMembers } = await import("../src/lib/data");
  const root = process.cwd();
  const fonts = new GazetteFonts(root);
  const warrior = new WarriorAssets(root);
  // Les Gaulois du village qui saluent dans le salon général : les membres au pseudo public de la liste du clan, dont le
  // serveur du site rend la tenue (avec SUPABASE_URL et SUPABASE_SECRET_KEY ; sans eux, l'image part sans Gaulois). Une seule
  // lecture par passage, au premier salut ; un passage sans arrivée ne lit rien.
  const villageois = (loadMembers()?.members ?? []).flatMap((m) => (m.username && m.publicId ? [{ id: m.publicId, nom: m.username }] : []));
  const gauloisDe = gauloisDuPassage();
  const serveur = { url: (process.env["SUPABASE_URL"] ?? "").trim(), key: (process.env["SUPABASE_SECRET_KEY"] ?? "").trim() };
  // Depuis /ranger (2 janvier 2027), « Le Gaulois » salue lui-même dans le salon général, avec ses boutons et le parrain : deux saluts se gêneraient.
  const robotSalue = await leRobotSalue(serveur.url, serveur.key);
  if (robotSalue) console.log("Salon général : salué par « Le Gaulois ».");
  const result = await arrivalsPass({
    token,
    guildId,
    channelId: ARRIVALS_CHANNEL_ID,
    fetch,
    now: Date.now(),
    // Le nom s'écrit dans la police des titres : seuls les caractères qu'elle dessine restent.
    draws: (char) => fonts.draws(char, "name"),
    render: (drawing, avatar) => renderArrival(drawing, clan.links.site, fonts, warrior, avatar),
    alt: (phrase, fullName) => arrivalAlt(phrase, fullName, clan.tag),
    log: console.log,
    // La page du secret, pour l'avertissement d'un jeton refusé : le dépôt du site, public.
    secretUrl: `${clan.links.source}/settings/secrets/actions/DISCORD_BOT_TOKEN`,
    // Le salut du salon général : une autre image que celle de « nouveaux », avec le même nom et la même photo, et les conseils.
    ...(robotSalue ? {} : { general: {
      render: async (drawing, avatar, seed, avant) => {
        // Le GIF, puis, s'il ne se dessine pas, l'image fixe. Le dessin refait sans Gaulois, s'il échoue avec eux, n'en propose plus aucun : la description suit.
        let gaulois = 0;
        const tenuesDuVillage = await gauloisDe(villageois.map((v) => v.id));
        const image = await avecOuSansGaulois(tenuesDuVillage, async (tenues) => {
          const choisis = greeters(villageois, tenues, seed, GENERAL_GAULOIS_MAX);
          gaulois = choisis.length;
          try {
            const { familiers, warning } = await lireFamiliersDesJoueurs(choisis.map((c) => c.id), serveur.url, serveur.key);
            if (warning) console.log(`Salon général : ${warning}.`);
            const debout = choisis.map((c) => ({ nom: c.nom, tenue: c.tenue, familier: familiers.get(c.id) ?? null }));
            return await renderSalutGif({ name: drawing.name, tips: GENERAL_TIPS, ambiance: ambianceDe(seed, avant), gaulois: debout, mots: motsDAccueil(seed, debout.length) }, fonts, warrior, avatar, root);
          } catch (e) {
            // Le type de l'erreur seulement : le journal est public.
            console.log(`::warning::Salon général : le GIF ne s'est pas dessiné (${e instanceof Error ? e.name : "erreur inconnue"}), l'image fixe le remplace.`);
          }
          return renderGeneral({ name: drawing.name, decor: drawing.decor, tips: GENERAL_TIPS, siteUrl: clan.links.site, gaulois: choisis }, fonts, warrior, avatar);
        });
        return { image, gaulois };
      },
      alt: (fullName, gaulois, anime) => generalAlt(fullName, clan.tag, gaulois, anime),
      siteUrl: clan.links.site,
    } }),
  });
  if (result.failed) process.exitCode = 1;
} catch (e) {
  // Le message d'une erreur ne contient jamais le jeton : seul l'appel à Discord le reçoit, et rien ne sort de cet appel.
  console.log(`::warning::Arrivées : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
