/**
 * Envoie chaque nouvelle victoire du clan sur le salon des victoires, avec l'image de la carte, lancé par le workflow
 * `.github/workflows/victoires.yml`, toutes les 5 minutes.
 *   npm run victoires:envoyer
 * Avec le lien du salon des victoires, réglé dans Direction > Discord (lu avec SUPABASE_URL et SUPABASE_SECRET_KEY), sinon le
 * secret DISCORD_WEBHOOK_VICTOIRES. Sans lien, ne fait rien, et ne note rien.
 * Les sessions des dernières heures sont lues sur l'API, plus fraîches que celles de la collecte horaire, qui servent aussi.
 * Après l'envoi, elles sont gardées dans .cache/sessions-du-passage.json pour l'étape des statères qui suit, dans le même job :
 * elle n'a pas à les relire. Une erreur d'écriture est seulement notée. Voir src/lib/sessions-du-passage.ts.
 * Les victoires passées sont notées dans data/victoires-envoi.json, enregistré sur main par le workflow, et dans
 * .cache/victoires-envoi.json, gardé par le cache du workflow : si l'enregistrement sur main échoue, rien ne repart.
 * Les victoires de config/victoires-rattrapage.json repartent une fois, même déjà notées : pour un salon qui ne les a pas reçues.
 * Voir src/lib/victoires.ts.
 * Le Gaulois du village de chaque membre nommé, sur sa pastille : lus au serveur une seule fois par passage, à la première
 * image, pour tous les membres au pseudo public de la liste ; chaque image ne porte que ceux de sa partie. Sans lecture, les
 * images partent comme avant. Voir src/lib/gaulois-envois.ts.
 * La carte de fin de chaque victoire, laissée dans .cache/cartes-finales/ par le job du rejeu (scripts/rejouer-victoires.ts),
 * qui n'a aucun secret : relue et vérifiée ici comme une donnée venue de l'extérieur. Sans elle, la vignette de la carte. Une
 * victoire que ce rejeu n'a pas vue attend le passage suivant, s'il vient encore dans les 10 minutes après la fin de la partie
 * (waitsForFinalMap). Voir src/lib/carte-finale.ts.
 * Avec la carte de fin et le film de la partie, l'image est l'affiche de la victoire en GIF (choix du pilote, 26 décembre 2026) ;
 * sans film, l'affiche fixe ; si l'affiche ne se dessine pas, l'image d'avant. Voir src/lib/victoire-affiche.ts.
 * Une seconde après chaque victoire, le score d'utilité de ses Gaulois, dans le même salon : la même fiche de la partie, et les
 * dons que le même rejeu a notés. Sans rejeu, pas de score. Un score qui n'est pas parti est retenté aux passages suivants.
 * Voir src/lib/victoires-utilite.ts.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { clan } from "../config/clan";
import { loadGames, loadLeaderboard, loadMembers, loadMeta, loadSessions, unreadableSessionFiles } from "../src/lib/data";
import { lireEtatFinal, MAX_OCTETS_CASES, MAX_OCTETS_DESCRIPTION, type EtatFinal } from "../src/lib/carte-finale";
import { lireBilans30Jours } from "../src/lib/bilan-30-jours";
import { avecOuSansGaulois, gauloisDuPassage, idsAuPseudoPublic } from "../src/lib/gaulois-envois";
import { AUCUN_FAMILIER, journalDesFamiliers, lireFamiliersDesJoueurs, type FamiliersParJoueur } from "../src/lib/familiers-joueurs";
import { AUCUNE_BANNIERE, journalDesBannieres, lireBannieresDesJoueurs, type BannieresParJoueur } from "../src/lib/bannieres-joueurs";
import { isWebhookUrl } from "../src/lib/gazette-discord";
import { ApiClient } from "../src/lib/pipeline";
import { FICHIER_PASSAGE, fichiersDeLaPartie, lirePassage } from "../src/lib/rejeu-openfront";
import { MAX_OCTETS_FILM_BRUT_GZ, ouvrirFilmBrut } from "../src/lib/rejeu/film-brut";
import { parseNoted } from "../src/lib/salon-discord";
import { salonLink } from "../src/lib/salon-lien";
import type { StoredSession } from "../src/lib/schemas";
import { garderSessionsDuPassage, SESSIONS_DU_PASSAGE } from "../src/lib/sessions-du-passage";
import { isClanMember, mergeStates, parseResend, passSessions, readRecentSessions, readVictoryGame, usableOfficialTags, VictoryState, victoryPass, waitsForFinalMap, type VictoryState as State } from "../src/lib/victoires";
import { sendVictory } from "../src/lib/victoires-discord";
import { nomsDesAutres } from "../src/lib/pseudos-affichables";
import { bilanDeLaVictoire, lignesDUtilite, plusUtilesDeLaVictoire, sendUtility, type LigneDUtilite } from "../src/lib/victoires-utilite";

const STATE_FILE = "data/victoires-envoi.json";
const CACHED_STATE_FILE = ".cache/victoires-envoi.json";
const RESEND_FILE = "config/victoires-rattrapage.json";

/** Passé ce temps, un passage ne commence plus de GIF : l'étape a 6 minutes pour envoyer toutes ses victoires. */
const MS_POUR_LES_GIFS = 180_000;
const finGifs = Date.now() + MS_POUR_LES_GIFS;

const readText = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const writeState = (state: State) => {
  const text = `${JSON.stringify(state)}\n`;
  writeFileSync(STATE_FILE, text);
  mkdirSync(dirname(CACHED_STATE_FILE), { recursive: true });
  writeFileSync(CACHED_STATE_FILE, text);
};

// Le lien réglé dans la Direction, sinon le secret DISCORD_WEBHOOK_VICTOIRES : voir src/lib/salon-lien.ts.
const { link, warning: linkWarning } = await salonLink("victoires");
if (linkWarning) console.log(`Victoires : ${linkWarning}.`);
if (!link) {
  console.log("Pas de lien pour le salon des victoires, ni dans la Direction ni dans DISCORD_WEBHOOK_VICTOIRES : aucune victoire envoyée.");
  process.exit(0);
}
if (!isWebhookUrl(link)) {
  console.log("::warning::Victoires : le lien Discord n'a pas la forme attendue, rien n'est envoyé.");
  process.exit(1);
}

// Les sessions lues sur l'API à ce passage, gardées pour l'étape des statères une fois l'envoi fini.
let lues: { sessions: StoredSession[]; lecture: Date } | null = null;
try {
  // Les deux copies réunies : une victoire notée dans l'une ne repart pas, même si l'enregistrement sur main a échoué. Une copie
  // illisible est ignorée ; sans aucune, les victoires du moment servent de départ.
  const cached = parseNoted(VictoryState, readText(CACHED_STATE_FILE), "elle est ignorée");
  if (cached.warning) console.log("Victoires : copie en cache de l'état illisible, elle est ignorée.");
  const noted = parseNoted(VictoryState, readText(STATE_FILE), cached.state ? "sa copie gardée en cache sert" : "les victoires du moment servent de départ, sans rien envoyer");
  if (noted.warning) console.log(`::warning::Victoires : ${noted.warning}.`);
  const stored = mergeStates(noted.state, cached.state);
  const { games: resend, warning: resendWarning } = parseResend(readText(RESEND_FILE));
  if (resendWarning) console.log(`::warning::Victoires : ${resendWarning}.`);
  const now = new Date();
  const api = new ApiClient({ fetch, sleep, delayMs: 300 });
  let fresh: StoredSession[] | null = null;
  try {
    fresh = await readRecentSessions(api, clan.tag, now);
    lues = { sessions: fresh, lecture: now };
  } catch (e) {
    console.log(`Victoires : sessions des dernières heures illisibles (${e instanceof Error ? e.message : String(e)}).`);
  }
  const collected = unreadableSessionFiles().length > 0 ? null : loadSessions();
  const { sessions, warning: sessionsWarning } = passSessions(collected, fresh);
  if (sessionsWarning) console.log(`::warning::Victoires : ${sessionsWarning}.`);
  // Les clans en face ne s'écrivent que s'ils sont dans la liste officielle, et tant que le calcul des équipes concorde avec les
  // résultats récents, comme dans le journal des parties : sinon, aucun.
  const officialTags = loadLeaderboard()?.clans.map((c) => c.clanTag) ?? [];
  const official = collected ? usableOfficialTags(collected, loadGames(), clan.tag, officialTags, loadMeta().sessions.coveredUntil) : [];
  if (officialTags.length > 0 && official.length === 0) console.log("Victoires : les clans en face ne sont pas écrits (sessions de la collecte illisibles, ou calcul des équipes en doute).");
  const root = process.cwd();
  // Chargés une seule fois, et seulement au premier message : si le dessin ne marche pas, le message part quand même, en texte.
  const drawing = (async () => {
    const [{ GazetteFonts }, image] = await Promise.all([import("../src/lib/gazette-image"), import("../src/lib/victoires-image")]);
    return { fonts: new GazetteFonts(root), image };
  })();
  drawing.catch(() => {});
  // Une même carte revient souvent dans la soirée : sa vignette n'est lue qu'une fois par passage.
  const thumbnails = new Map<string, Promise<import("../src/lib/victoires-image").Thumbnail | null>>();
  // La carte de fin laissée par le rejeu, relue et vérifiée : un fichier qui ne passe pas est écarté, l'image garde la vignette.
  const finalMap = (gameId: string): EtatFinal | null => {
    const files = fichiersDeLaPartie(gameId);
    if (!files || !existsSync(files.meta) || !existsSync(files.cases)) return null;
    try {
      if (statSync(files.meta).size > MAX_OCTETS_DESCRIPTION || statSync(files.cases).size > MAX_OCTETS_CASES) throw new Error("fichiers trop lourds");
      return lireEtatFinal(readFileSync(files.meta, "utf8"), readFileSync(files.cases), gameId);
    } catch (e) {
      console.log(`::warning::Victoires : la carte de fin de la partie ${gameId} est écartée (${e instanceof Error ? e.message : String(e)}), l'image garde la vignette.`);
      return null;
    }
  };
  // Les parties que le rejeu a vues à ce passage. Sans liste lisible (rejeu en panne), rien n'attend.
  const seenByReplay = lirePassage(readText(FICHIER_PASSAGE));
  if (!seenByReplay) console.log("Victoires : pas de liste du rejeu, les victoires partent sans attendre leur carte de fin.");
  const members = loadMembers();
  // Les Gaulois du village : une seule lecture par passage, à la première image, pour tous ceux qu'une pastille peut nommer.
  const gauloisDe = gauloisDuPassage({ tous: () => idsAuPseudoPublic(members) });
  // Leurs familiers, pour l'affiche : une lecture par passage aussi, qui ne lève jamais.
  let familiers: Promise<FamiliersParJoueur> | null = null;
  const familiersDuPassage = () =>
    (familiers ??= lireFamiliersDesJoueurs(idsAuPseudoPublic(members), process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY).then(
      (lecture) => {
        const ligne = journalDesFamiliers(lecture);
        if (ligne) console.log(ligne);
        return lecture.familiers;
      },
      () => AUCUN_FAMILIER,
    ));
  // Leurs bannières, pour la fin du GIF : de même.
  let bannieres: Promise<BannieresParJoueur> | null = null;
  const bannieresDuPassage = () =>
    (bannieres ??= lireBannieresDesJoueurs(idsAuPseudoPublic(members), process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY).then(
      (lecture) => {
        const ligne = journalDesBannieres(lecture);
        if (ligne) console.log(ligne);
        return lecture.bannieres;
      },
      () => AUCUNE_BANNIERE,
    ));
  // Les points des Gaulois d'une victoire sur 30 jours. Il y faut les sessions du mois : sans la collecte, pas de bilan.
  const parPartie = new Map((sessions ?? []).map((s) => [s.gameId, s]));
  const bilansDe = async (gameId: string, ids: readonly string[]) => {
    const partie = parPartie.get(gameId);
    return collected && partie ? lireBilans30Jours(ids, partie, { api, sessions: parPartie, tag: clan.tag, jusqua: Math.min(finGifs, Date.now() + 30_000) }) : undefined;
  };
  // Le film laissé par le rejeu, vérifié en le lisant : voir src/lib/rejeu/film-brut.ts.
  const filmDe = (gameId: string) => {
    const files = fichiersDeLaPartie(gameId);
    if (!files || !existsSync(files.meta) || !existsSync(files.film)) return null;
    if (statSync(files.meta).size > MAX_OCTETS_DESCRIPTION || statSync(files.film).size > MAX_OCTETS_FILM_BRUT_GZ) throw new Error("film trop lourd");
    return ouvrirFilmBrut(readFileSync(files.meta, "utf8"), readFileSync(files.film), gameId);
  };
  // La fiche de chaque partie lue à ce passage, telle que l'API la donne : le score d'utilité y lit les stats des joueurs.
  const fiches = new Map<string, unknown>();
  /**
   * Les lignes du score d'utilité d'une partie, d'après sa fiche et la description laissée par son rejeu, relue et vérifiée
   * comme la carte de fin. `later` : le rejeu de ce passage n'a pas vu la partie ; `none` : elle n'a pas de score.
   */
  const utilityOf = (gameId: string): LigneDUtilite[] | "later" | "none" => {
    const files = fichiersDeLaPartie(gameId);
    if (!files || !existsSync(files.meta)) return files && (seenByReplay === null || !seenByReplay.has(gameId)) ? "later" : "none";
    try {
      if (statSync(files.meta).size > MAX_OCTETS_DESCRIPTION) throw new Error("fichier trop lourd");
      const bilan = bilanDeLaVictoire(readFileSync(files.meta, "utf8"), fiches.get(gameId), gameId, members, clan.tag, officialTags);
      return (bilan && lignesDUtilite(bilan, members)) ?? "none";
    } catch (e) {
      console.log(`::warning::Utilité : le score de la partie ${gameId} est écarté (${e instanceof Error ? e.message : String(e)}).`);
      return "none";
    }
  };
  /** Le plus utile de la partie, pour sa couronne : sans score lisible, personne ne la porte. */
  const plusUtilesDe = (gameId: string): Set<string> => {
    try {
      return plusUtilesDeLaVictoire(readFileSync(fichiersDeLaPartie(gameId)!.meta, "utf8"), fiches.get(gameId), gameId, members, clan.tag, officialTags);
    } catch (e) {
      console.log(`Victoires : pas de couronne pour la partie ${gameId} (${e instanceof Error ? e.message : String(e)}).`);
      return new Set();
    }
  };
  const result = await victoryPass({
    stored,
    sessions,
    members,
    tag: clan.tag,
    official,
    now,
    readGame: (gameId) => readVictoryGame(gameId, fetch, sleep, (body) => fiches.set(gameId, body)),
    sendUtility: async (session, game) => {
      const lignes = utilityOf(session.gameId);
      if (lignes === "later") return "later";
      if (lignes === "none") {
        console.log(`Utilité : la partie ${session.gameId} n'a pas de score (pas de rejeu, pas de dons notés, ou un seul Gaulois).`);
        return "none";
      }
      const partie = { id: session.gameId, start: session.gameStart, map: game.info.config.gameMap };
      const accepted = await sendUtility({
        link,
        partie,
        lignes,
        renderImage: async () => {
          const { fonts, image: victoire } = await drawing;
          const image = await import("../src/lib/victoires-utilite-image");
          // Comme pour les pastilles de la victoire : un caractère qu'aucune police ne sait dessiner devient « ? » sur l'image.
          const drawn = lignes.map((l) => ({ ...l, nom: l.nom === null ? null : fonts.drawable(l.nom, "strong") }));
          const gaulois = await gauloisDe(lignes.map((l) => l.id));
          const png = await avecOuSansGaulois(gaulois, (g) => image.renderUtilityCard(victoire.auCadreDeDiscord((width) => image.utilityCard(partie, drawn, clan.tag, clan.links.site, fonts.width, g, width)), fonts, root));
          return { png, alt: image.utilityImageAlt(partie, lignes, clan.tag) };
        },
        tag: clan.tag,
        siteUrl: clan.links.site,
        fetch,
        log: console.log,
      });
      return accepted ? "sent" : "failed";
    },
    isMember: (publicID) => isClanMember(api, publicID, clan.tag),
    send: (victory) =>
      sendVictory({
        link,
        victory,
        renderImage: async (v) => {
          const { fonts, image } = await drawing;
          // Un caractère qu'aucune police ne sait dessiner devient « ? » sur l'image ; sa description garde le nom entier.
          const drawn = { ...v, crew: v.crew.map((p) => ({ ...p, name: fonts.drawable(p.name, "strong") })), postes: v.postes?.map((p) => ({ ...p, name: fonts.drawable(p.name, "strong") })), rivals: v.rivals.map((t) => fonts.drawable(t, "strong")) };
          // Seuls les membres au pseudo public de la partie ont un identifiant (`victoryOf`) : les autres n'ont jamais de Gaulois.
          const gaulois = await gauloisDe(v.crew.map((p) => p.id));
          const etat = finalMap(v.id);
          if (etat) {
            try {
              const { descriptionDeLAffiche, gifOuAffiche, preparerAffiche } = await import("../src/lib/victoire-affiche");
              const plusUtiles = plusUtilesDe(v.id);
              // Le score du premier, le même pour tous ceux qui portent la couronne.
              const scores = plusUtiles.size > 0 ? utilityOf(v.id) : "none";
              const affiche = await preparerAffiche({
                plusUtiles,
                utilite: Array.isArray(scores) ? (scores[0]?.utilite ?? null) : null,
                bannieres: plusUtiles.size > 0 ? await bannieresDuPassage() : AUCUNE_BANNIERE,
                autres: nomsDesAutres(fiches.get(v.id), new Set(v.postes?.flatMap((p) => (p.client ? [p.client] : []))), official, clan.tag, (nom) => fonts.drawable(nom, "strong")),
                etat,
                victoire: drawn,
                siteUrl: clan.links.site,
                fonts,
                root,
                gaulois,
                familiers: await familiersDuPassage(),
                bilans: await bilansDe(v.id, v.crew.flatMap((p) => (p.id ? [p.id] : []))),
              });
              const jointe = await gifOuAffiche(affiche, () => filmDe(v.id), v.id, finGifs);
              return { ...jointe, alt: descriptionDeLAffiche(v, clan.tag, affiche, jointe.gif) };
            } catch (e) {
              console.log(`::warning::Victoires : l'affiche de la partie ${v.id} ne se dessine pas (${e instanceof Error ? e.message : String(e)}), l'image d'avant part à sa place.`);
            }
            try {
              return await avecOuSansGaulois(gaulois, async (g) => {
                const card = image.auCadreDeDiscord((width) => image.victoryCard(drawn, clan.tag, clan.links.site, fonts.width, image.finalMapShape(etat), undefined, g, width));
                if (!card.map) throw new Error("pas de place pour la carte");
                const final = await image.renderFinalMap(etat, v, card.map);
                return { png: await image.renderVictoryCard(card, fonts, root, final), alt: image.victoryImageAlt(v, clan.tag, true, undefined, image.finalMapWords(etat, v)) };
              });
            } catch (e) {
              console.log(`::warning::Victoires : la carte de fin de la partie ${v.id} ne se dessine pas (${e instanceof Error ? e.message : String(e)}), l'image garde la vignette.`);
            }
          }
          let thumbnail = thumbnails.get(v.map);
          if (!thumbnail) {
            thumbnail = image.readThumbnail(v.map, fetch).catch((e: unknown) => {
              console.log(`Victoires : pas de vignette pour la carte ${v.map} (${e instanceof Error ? e.message : String(e)}), l'image se dessine sans elle.`);
              return null;
            });
            thumbnails.set(v.map, thumbnail);
          }
          const thumb = await thumbnail;
          return avecOuSansGaulois(gaulois, async (g) => {
            // `undefined` : les statères gardent leur réglage.
            const card = image.auCadreDeDiscord((width) => image.victoryCard(drawn, clan.tag, clan.links.site, fonts.width, thumb, undefined, g, width));
            return { png: await image.renderVictoryCard(card, fonts, root, thumb), alt: image.victoryImageAlt(v, clan.tag, card.map !== null) };
          });
        },
        tag: clan.tag,
        siteUrl: clan.links.site,
        fetch,
        log: console.log,
      }),
    pause: sleep,
    // Noté après chaque message : si l'étape est coupée en route, ce qui est parti ne repart pas.
    progress: writeState,
    log: console.log,
    resend,
    waitFor: (gameId, end) => waitsForFinalMap(seenByReplay, gameId, end, now.getTime(), resend.has(gameId)),
  });
  if (result.state) writeState(result.state);
  if (result.failed) process.exitCode = 1;
} catch (e) {
  // Le message d'une erreur ne contient jamais le lien : seul l'appel à Discord le reçoit, et `postWithImage` ne laisse rien sortir de cet appel.
  console.log(`::warning::Victoires : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  // Après l'envoi, jamais avant : l'écriture ne retarde aucune image, et une erreur d'écriture est seulement notée.
  if (lues) {
    garderSessionsDuPassage({
      ecrire: (texte) => {
        mkdirSync(dirname(SESSIONS_DU_PASSAGE), { recursive: true });
        writeFileSync(SESSIONS_DU_PASSAGE, texte);
      },
      ...lues,
      log: console.log,
    });
  }
}
