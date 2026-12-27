/**
 * Le suivi des joueurs, dans un salon privé de l'équipe gauloise : après chaque partie, un dossier pour un joueur qui ne rapporte
 * presque rien au clan, ou à inviter en team. Lancé par `.github/workflows/defaites.yml`, après l'envoi des défaites.
 *   npm run suivi:envoyer
 * Seulement avec le lien réglé dans Direction > Discord, salon du suivi (lu avec SUPABASE_URL et SUPABASE_SECRET_KEY) : ni secret
 * GitHub ni salon de repli. Ce lien ne sert qu'à connaître le salon : « Le Gaulois » y poste lui-même, à cause des boutons.
 * Le premier passage ne note que les parties du moment. État : `.cache/suivi-envoi.json`, gardé par le cache du workflow.
 * Le journal de l'Action est public : ni nom ni identifiant de joueur. Voir src/lib/suivi-passage.ts et src/lib/suivi-joueurs.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { clan } from "../config/clan";
import { lireListeOfficielle } from "../src/lib/bilan-30-jours";
import { loadMembers, loadSessions, unreadableSessionFiles } from "../src/lib/data";
import { isWebhookUrl } from "../src/lib/gazette-discord";
import { GazetteFonts } from "../src/lib/gazette-image";
import { salonDuLien } from "../src/lib/marche-robot";
import { ApiClient } from "../src/lib/pipeline";
import { parseNoted } from "../src/lib/salon-discord";
import { salonLink } from "../src/lib/salon-lien";
import type { StoredSession } from "../src/lib/schemas";
import { descriptionDuDossier, renderDossier } from "../src/lib/suivi-image";
import { somme } from "../src/lib/suivi-joueurs";
import { EtatSuivi, FICHIER_ETAT, passerLeSuivi } from "../src/lib/suivi-passage";
import { robotDuSuivi } from "../src/lib/suivi-robot";
import { isClanMember, passSessions, readRecentSessions, readVictoryGame } from "../src/lib/victoires";

const jusqua = Date.now() + 3 * 60_000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const url = process.env["SUPABASE_URL"]?.trim();
const key = process.env["SUPABASE_SECRET_KEY"]?.trim();

const { link, warning } = await salonLink("suivi");
if (warning) console.log("Suivi : liens de la Direction illisibles à ce passage.");
if (!link || !url || !key) {
  console.log("Pas de lien pour le salon du suivi dans la Direction : rien n'est regardé.");
  process.exit(0);
}
const salon = isWebhookUrl(link) ? await salonDuLien(link, fetch) : null;
if (!salon) {
  console.log("::warning::Suivi : Discord ne dit pas quel est le salon de ce lien, rien n'est envoyé.");
  process.exit(1);
}

try {
  const now = new Date();
  const root = process.cwd();
  // Il faut les sessions du mois entier : sans elles, pas de dossier plutôt qu'un dossier faux.
  const collected = unreadableSessionFiles().length > 0 ? null : loadSessions();
  const api = new ApiClient({ fetch, sleep, delayMs: 300 });
  let fresh: StoredSession[] | null = null;
  try {
    fresh = await readRecentSessions(api, clan.tag, now);
  } catch {
    console.log("Suivi : sessions des dernières heures illisibles.");
  }
  if (!collected) {
    console.log("::warning::Suivi : sessions gardées illisibles, rien n'est regardé.");
    process.exit(1);
  }
  const noted = parseNoted(EtatSuivi, existsSync(FICHIER_ETAT) ? readFileSync(FICHIER_ETAT, "utf8") : null, "les parties du moment servent de départ, sans rien envoyer");
  if (noted.warning) console.log(`::warning::Suivi : ${noted.warning}.`);
  const fonts = new GazetteFonts(root);
  const robot = robotDuSuivi({ url, key, salon, fetch });
  const fini = await passerLeSuivi({
    etat: noted.state,
    sessions: passSessions(collected, fresh).sessions ?? collected,
    members: loadMembers(),
    tag: clan.tag,
    now,
    jusqua,
    lirePartie: (id) => readVictoryGame(id, fetch, sleep),
    estMembre: async (id) => (await isClanMember(api, id, clan.tag)) !== false,
    lireListe: (id, depuis) => lireListeOfficielle(api, id, depuis, jusqua + 60_000),
    robot,
    poster: async (d) => {
      const { total, parties } = somme(d.parties);
      return robot.poster({ joueur: d.id, nom: d.nom, sorte: d.sorte, points: total, parties, alt: descriptionDuDossier(d) }, await renderDossier(d, fonts, root));
    },
    noter: (etat) => {
      mkdirSync(dirname(FICHIER_ETAT), { recursive: true });
      writeFileSync(FICHIER_ETAT, `${JSON.stringify(etat)}\n`);
    },
    log: console.log,
  });
  if (!fini) process.exitCode = 1;
} catch (e) {
  console.log(`::warning::Suivi : ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
