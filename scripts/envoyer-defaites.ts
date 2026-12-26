/**
 * Envoie chaque nouvelle défaite du clan dans le salon privé de l'équipe gauloise, en GIF, lancé par
 * `.github/workflows/defaites.yml` après chaque passage des victoires.
 *   npm run defaites:envoyer
 * Seulement avec le lien réglé dans Direction > Discord, salon des défaites (lu avec SUPABASE_URL et SUPABASE_SECRET_KEY) : ni
 * secret GitHub ni salon de repli. Sans lien, ne fait rien et ne note rien ; branché, le premier passage note les défaites du
 * moment sans les envoyer. Les défaites passées sont notées dans `.cache/defaites-envoi.json`, gardé par le cache du workflow.
 * La partie rejouée est laissée dans `.cache/cartes-finales/` par le job du rejeu, qui n'a aucun secret : relue et vérifiée ici.
 * Le journal de l'Action est public : ni nom ni identifiant de joueur. Voir src/lib/defaites.ts et src/lib/defaite-affiche.ts.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { clan } from "../config/clan";
import { lireBilans30Jours } from "../src/lib/bilan-30-jours";
import { lireEtatFinal, MAX_OCTETS_CASES, MAX_OCTETS_DESCRIPTION } from "../src/lib/carte-finale";
import { loadGames, loadLeaderboard, loadMembers, loadMeta, loadSessions, unreadableSessionFiles } from "../src/lib/data";
import { descriptionDeDefaite, messageDeDefaite, preparerDefaite } from "../src/lib/defaite-affiche";
import { attendSonRejeu, EtatDefaites, FICHIER_ETAT, passerLesDefaites, type Defaite } from "../src/lib/defaites";
import { postWithImage } from "../src/lib/discord-post";
import { AUCUN_FAMILIER, lireFamiliersDesJoueurs } from "../src/lib/familiers-joueurs";
import { gauloisDuPassage, idsAuPseudoPublic } from "../src/lib/gaulois-envois";
import { isWebhookUrl } from "../src/lib/gazette-discord";
import { GazetteFonts } from "../src/lib/gazette-image";
import { ApiClient } from "../src/lib/pipeline";
import { FICHIER_PASSAGE, fichiersDeLaPartie, lirePassage } from "../src/lib/rejeu-openfront";
import { MAX_OCTETS_FILM_BRUT_GZ, ouvrirFilmBrut } from "../src/lib/rejeu/film-brut";
import { parseNoted } from "../src/lib/salon-discord";
import { salonLink } from "../src/lib/salon-lien";
import type { StoredSession } from "../src/lib/schemas";
import { gifOuAffiche } from "../src/lib/victoire-affiche";
import { isClanMember, passSessions, readRecentSessions, readVictoryGame, usableOfficialTags } from "../src/lib/victoires";

/** L'étape a 9 minutes : passé 5, une défaite part avec l'affiche fixe. */
const finGifs = Date.now() + 5 * 60_000;
const readText = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const { link, warning } = await salonLink("defaites");
if (warning) console.log("Défaites : liens de la Direction illisibles à ce passage.");
if (!link) {
  console.log("Pas de lien pour le salon des défaites dans la Direction : rien n'est envoyé.");
  process.exit(0);
}
if (!isWebhookUrl(link)) {
  console.log("::warning::Défaites : le lien Discord n'a pas la forme attendue, rien n'est envoyé.");
  process.exit(1);
}

try {
  const now = new Date();
  const root = process.cwd();
  const noted = parseNoted(EtatDefaites, readText(FICHIER_ETAT), "les défaites du moment servent de départ, sans rien envoyer");
  if (noted.warning) console.log(`::warning::Défaites : ${noted.warning}.`);
  const api = new ApiClient({ fetch, sleep, delayMs: 300 });
  let fresh: StoredSession[] | null = null;
  try {
    fresh = await readRecentSessions(api, clan.tag, now);
  } catch {
    console.log("Défaites : sessions des dernières heures illisibles.");
  }
  const collected = unreadableSessionFiles().length > 0 ? null : loadSessions();
  const { sessions } = passSessions(collected, fresh);
  const members = loadMembers();
  const officialTags = loadLeaderboard()?.clans.map((c) => c.clanTag) ?? [];
  const official = collected ? usableOfficialTags(collected, loadGames(), clan.tag, officialTags, loadMeta().sessions.coveredUntil) : [];
  const parPartie = new Map((sessions ?? []).map((s) => [s.gameId, s]));
  const vues = lirePassage(readText(FICHIER_PASSAGE));
  const fonts = new GazetteFonts(root);
  const gauloisDe = gauloisDuPassage({ tous: () => idsAuPseudoPublic(members) });
  let familiers: ReturnType<typeof lireFamiliersDesJoueurs> | null = null;
  const familiersDuPassage = () => (familiers ??= lireFamiliersDesJoueurs(idsAuPseudoPublic(members), process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY)).then((l) => l.familiers, () => AUCUN_FAMILIER);

  /** Un fichier du rejeu, à la taille attendue. Il vient du code du jeu : rien de lui n'est cru sans contrôle. */
  const lire = (chemin: string, max: number) => {
    if (statSync(chemin).size > max) throw new Error("fichier du rejeu trop lourd");
    return readFileSync(chemin);
  };
  /** La partie rejouée. `null` : pas rejouée, ou des fichiers qui ne passent pas les contrôles. */
  const partieRejouee = (id: string) => {
    const f = fichiersDeLaPartie(id);
    if (!f || !existsSync(f.meta) || !existsSync(f.cases) || !existsSync(f.film)) return null;
    try {
      const meta = lire(f.meta, MAX_OCTETS_DESCRIPTION).toString("utf8");
      const film = lire(f.film, MAX_OCTETS_FILM_BRUT_GZ);
      return { etat: lireEtatFinal(meta, lire(f.cases, MAX_OCTETS_CASES), id), ouvrirFilm: () => ouvrirFilmBrut(meta, film, id) };
    } catch (e) {
      console.log(`::warning::Défaites : le rejeu de la partie ${id} est écarté (${e instanceof Error ? e.message : String(e)}).`);
      return null;
    }
  };

  const dessiner = async (d: Defaite) => {
    const ecrite: Defaite = { ...d, joueurs: d.joueurs.map((j) => ({ ...j, nom: fonts.drawable(j.nom, "strong") })), rivals: d.rivals.map((t) => fonts.drawable(t, "strong")) };
    const commun = { defaite: ecrite, tag: clan.tag, siteUrl: clan.links.site, fonts, root, gaulois: await gauloisDe(d.joueurs.map((j) => j.id)), familiers: await familiersDuPassage() };
    const rejouee = partieRejouee(d.id);
    if (rejouee) {
      try {
        const affiche = await preparerDefaite({ ...commun, ...rejouee });
        const { png, gif } = await gifOuAffiche(affiche, rejouee.ouvrirFilm, d.id, finGifs, console.log, "Défaites");
        return { png, gif, alt: descriptionDeDefaite(d, clan.tag, { gif, carte: affiche.carte }) };
      } catch (e) {
        console.log(`::warning::Défaites : la carte de la partie ${d.id} ne se dessine pas (${e instanceof Error ? e.message : String(e)}), les points partent sans elle.`);
      }
    }
    const { fixe } = await preparerDefaite({ ...commun, etat: null, ouvrirFilm: () => null });
    return { png: fixe, gif: false, alt: descriptionDeDefaite(d, clan.tag, { gif: false, carte: false }) };
  };

  const fini = await passerLesDefaites({
    etat: noted.state,
    sessions,
    members,
    tag: clan.tag,
    official,
    now,
    lirePartie: (id) => readVictoryGame(id, fetch, sleep),
    estMembre: async (id) => (await isClanMember(api, id, clan.tag)) !== false,
    // Il faut les sessions du mois : sans la collecte, pas de bilan plutôt qu'un bilan faux.
    lireBilans: async (ids, session) =>
      collected ? lireBilans30Jours(ids, session, { api, sessions: parPartie, tag: clan.tag, jusqua: Date.now() + 60_000, log: (l) => console.log(l.replace(/^Victoires/, "Défaites")) }) : new Map(),
    envoyer: (d) =>
      postWithImage({
        link,
        label: "Défaites",
        text: messageDeDefaite(d, clan.tag, clan.links.site, null),
        image: async () => {
          const { png, gif, alt } = await dessiner(d);
          const filename = `defaite-${d.id.replace(/[^A-Za-z0-9]/g, "")}.${gif ? "gif" : "png"}`;
          return { payload: messageDeDefaite(d, clan.tag, clan.links.site, { alt, filename }), png, filename };
        },
        fetch,
        log: console.log,
      }),
    pause: sleep,
    noter: (etat) => {
      mkdirSync(dirname(FICHIER_ETAT), { recursive: true });
      writeFileSync(FICHIER_ETAT, `${JSON.stringify(etat)}\n`);
    },
    attend: (id, fin) => attendSonRejeu(vues, id, fin, now.getTime()),
    log: console.log,
  });
  if (!fini) process.exitCode = 1;
} catch (e) {
  // Comme pour les victoires, le message d'une erreur ne contient jamais le lien : seul l'appel à Discord le reçoit.
  console.log(`::warning::Défaites : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
