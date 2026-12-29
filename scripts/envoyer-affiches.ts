/**
 * Annonce sur Discord le podium de la loterie du mardi (en GIF : les gagnants arrivent un par un) et chaque membre arrivé au
 * bout du pass (en image), et la première victoire d'un nouveau avec le clan (en image, 27 décembre 2026), toutes les 5 minutes, avec les victoires (workflow victoires.yml).
 *   npm run affiches:envoyer
 * La loterie et le pass : le salon des achats du village, réglé dans Direction > Discord ; sans lui, celui des nouvelles.
 * La première victoire : le salon des nouvelles, #gal-rapport (29 décembre 2026, demande du pilote) ; sans lui, celui des achats. Tout se lit au serveur avec
 * SUPABASE_URL et SUPABASE_SECRET_KEY (affiches_a_envoyer), qui note chaque envoi (noter_affiches). Le robot garde aussi
 * chaque envoi accepté dans .cache/affiches-envoi.json, gardé par le cache du workflow et jamais dans data/. Sans lien, sans
 * serveur ou tant que la migration n'est pas collée, ne fait rien. Voir src/lib/affiches-discord.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { clan } from "../config/clan";
import { afficheDeLaPremiere, afficheDuPass, affichesPass, loterieDeLImage, loterieImageAlt, parseAffichesState, passImageAlt, premiereImageAlt, sendLoterie, sendPass, sendPremiere, serveurDesAffiches, type AffichesSendState } from "../src/lib/affiches-discord";
import { isWebhookUrl } from "../src/lib/gazette-discord";
import { mentionsDuPassage } from "../src/lib/mentions-discord";
import { salonLink } from "../src/lib/salon-lien";

const CACHED_STATE_FILE = ".cache/affiches-envoi.json";
const readText = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null);

const { link, warning: achatsWarning } = await salonLink("achats");
const { link: lienDesNouvelles, warning: nouvellesWarning } = await salonLink("nouvelles");
const linkWarning = achatsWarning ?? nouvellesWarning;
if (linkWarning) {
  console.log(`::notice::Affiches : ${linkWarning} ; le salon choisi n'est pas connu, rien n'est envoyé ce passage-ci.`);
  process.exit(0);
}
if (!link) {
  console.log("Pas de lien pour le salon des achats ni pour celui des nouvelles : aucune affiche envoyée.");
  process.exit(0);
}
const lienDesPremieres = lienDesNouvelles ?? link;
if (!isWebhookUrl(link) || !isWebhookUrl(lienDesPremieres)) {
  console.log("::warning::Affiches : le lien Discord n'a pas la forme attendue, rien n'est envoyé.");
  process.exit(1);
}

try {
  const mentionsDe = mentionsDuPassage();
  const { state: stored, warning } = parseAffichesState(readText(CACHED_STATE_FILE));
  if (warning) console.log(`::warning::Affiches : ${warning}.`);
  const envoi = { link, siteUrl: clan.links.site, fetch, log: console.log };
  const site = clan.links.site;
  const root = process.cwd();
  // Chargé seulement au moment d'envoyer : si le dessin ne marche pas, le message part quand même, en texte.
  const outils = async () => {
    const { GazetteFonts } = await import("../src/lib/gazette-image");
    const image = await import("../src/lib/affiches-image");
    const fonts = new GazetteFonts(root);
    // Un caractère qu'aucune police ne sait dessiner devient « ? » sur l'image ; sa description garde le nom entier.
    return { image, fonts, nom: (nom: string) => fonts.drawable(nom, "strong") };
  };
  const result = await affichesPass({
    serveur: serveurDesAffiches(),
    stored,
    now: new Date(),
    sendLoterie: (loterie) =>
      sendLoterie({ ...envoi, mentions: mentionsDe("affiches", [loterie.ref]) }, loterie, async (l) => {
        const { image, fonts, nom } = await outils();
        const dessin = loterieDeLImage(l);
        const aDessiner = { ...dessin, gagnants: dessin.gagnants.map((g) => ({ ...g, nom: nom(g.nom) })) };
        const alt = loterieImageAlt(l);
        try {
          return { png: await image.renderLoterieGif(aDessiner, site, fonts, root), alt, format: "gif" as const };
        } catch (e) {
          console.log(`Affiches : le GIF de la loterie ne se fait pas (${e instanceof Error ? e.message : String(e)}), l'image fixe part à sa place.`);
          return { png: await image.renderLoterie(aDessiner, site, fonts, root), alt, format: "png" as const };
        }
      }),
    sendPass: (pass) =>
      sendPass({ ...envoi, mentions: mentionsDe("affiches", [pass.ref]) }, pass, async (p) => {
        const { image, fonts, nom } = await outils();
        return { png: await image.renderAffiche(afficheDuPass(p, nom(p.nom)), site, fonts, root), alt: passImageAlt(p), format: "png" as const };
      }),
    sendPremiere: (premiere) =>
      sendPremiere({ ...envoi, link: lienDesPremieres, mentions: mentionsDe("affiches", [premiere.ref]) }, premiere, async (v) => {
        const { image, fonts, nom } = await outils();
        return { png: await image.renderAffiche(afficheDeLaPremiere(v, nom(v.nom)), site, fonts, root), alt: premiereImageAlt(v), format: "png" as const };
      }),
    note: (state: AffichesSendState) => {
      mkdirSync(dirname(CACHED_STATE_FILE), { recursive: true });
      writeFileSync(CACHED_STATE_FILE, `${JSON.stringify(state)}\n`);
    },
    log: console.log,
  });
  if (result.failed) process.exitCode = 1;
} catch (e) {
  // Le message d'une erreur ne contient jamais le lien : seul l'appel à Discord le reçoit.
  console.log(`::warning::Affiches : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
