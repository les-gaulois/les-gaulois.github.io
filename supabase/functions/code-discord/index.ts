/**
 * Se connecter sans lier son compte Discord (docs/DIRECTION.md, « Se connecter avec un code ») : dans le serveur Discord du
 * clan, le joueur tape /code ; ce robot lui montre un code, à lui seul ; il le tape sur le site, qui ouvre sa session.
 * Une fonction serveur de Supabase (Deno), à trois portes :
 *
 * - `POST …/code-discord/discord` : l'adresse des interactions de l'application Discord. Discord y envoie chaque commande,
 *   signée de sa clé. La fonction vérifie la signature et l'heure, que la commande vient du serveur du clan, garde
 *   l'empreinte d'un nouveau code (`discord_code_issue`), et répond au seul joueur qui l'a tapée.
 * - `POST …/code-discord/session` : le site y envoie le code tapé. S'il est bon (`discord_code_redeem`), la fonction
 *   retrouve le compte de ce Discord par son seul identifiant, ou le crée, marqué de cet identifiant dans ses métadonnées
 *   d'application, avec une adresse tirée au sort, puis lui donne son identifiant (`discord_code_attach`). Elle demande
 *   ensuite à Supabase de quoi ouvrir sa session : un lien magique qui n'est envoyé nulle part, dont elle vérifie qu'il
 *   ouvre bien ce compte, et dont le navigateur échange l'empreinte contre sa session (`verifyOtp`).
 * - `GET …/code-discord/etat` : dit si les réglages sont posés, sans en montrer aucun, si le moteur sait vérifier une
 *   signature (essayé sur l'exemple de la RFC 8032), si les fiches et l'index des commandes du site se lisent, si la
 *   fonction SQL de /moi est installée, si Discord accepte le jeton du robot (`robot`), et si les commandes du serveur
 *   Discord sont celles du code (`inscription`).
 *
 * La porte de Discord répond aussi à /fiche (docs/DIRECTION.md, « La commande /fiche ») : pendant que le joueur tape un
 * pseudo, la fonction propose ceux des membres qui ont une fiche, lus dans `/fiches.json`, que le site publie avec ses pages
 * (`src/lib/fiches-discord.ts`) ; à l'envoi, elle montre à tout le salon l'image de la fiche, en grand, et un bouton vers sa
 * page. Elle ne lit rien d'autre, n'écrit rien, et ne connaît aucun membre sans pseudo : le site ne publie pas leur
 * identifiant.
 *
 * Et aux commandes du robot (« Les commandes du robot ») : /clan, /records, /carte, /guide et /rival montrent une image que
 * le site dessine à chaque construction, lue dans `/commandes.json` (`src/lib/commandes-discord.ts`) ; /moi demande au
 * serveur le pseudo du membre validé lié au Discord de qui la tape (`discord_moi`, clé de service), puis montre sa fiche.
 *
 * Et au panneau des rôles (« Les rôles sur Discord ») : /roles, réservée à qui peut gérer les rôles, poste dans le salon
 * l'image du panneau et ses boutons ; chaque bouton donne son rôle au membre qui clique, ou le lui retire, et le lui dit à lui
 * seul. Seuls les rôles écrits ici (`PANEL_ROLES`) se donnent. Il y faut le jeton du robot (`BOT_TOKEN_SECRET`).
 *
 * Et aux tickets d'assistance (« Les tickets d'assistance », `tickets.ts`) : /tickets pose le guichet, ses boutons et ses
 * formulaires ouvrent un salon privé par demande, puis le ferment, avec le même jeton (`deps.discord`).
 *
 * Et aux concours (« Les concours sur Discord », `concours.ts`) : /concours, ses boutons et son formulaire. Une autre
 * porte, `POST …/code-discord/concours/tic`, sert à la base, qui la réveille chaque minute quand un concours a besoin du
 * robot. Et `GET …/code-discord/concours/billet/17.png` (ou `gagnant`) donne à Discord l'image d'un billet de la tombola,
 * sans secret ni donnée : un numéro posé sur le fond que publie le site (`billets.ts`).
 *
 * Et aux boosters (« Les boosters sur Discord », `boosters.ts`) : /boosters pose leur panneau ; la porte
 * `POST …/code-discord/rappels/tic`, que la base réveille le lundi soir, envoie le message privé de qui l'a demandé.
 *
 * Et au marché des Gaulois (`marche.ts`) : `POST …/code-discord/marche/annonce`, avec la clé de service, poste une image par
 * objet en vente ; son bouton « Acheter » l'achète ; `POST …/code-discord/marche/tic` efface ce qui n'est plus en vente.
 * Et au suivi des joueurs, réservé à l'équipe gauloise (`suivi.ts`) : `POST …/code-discord/suivi/dossier` et `suivi/bilan`.
 * Et à « Qui est en vocal » (`vocaux.ts`) : `POST …/code-discord/vocaux/tic` relève les salons vocaux ouverts à tous.
 * Et à la Direction (`direction.ts`) : `POST …/code-discord/direction/tic` relit les salons, ouvre celui qu'on choisit, corrige un message.
 *
 * Et aux commandes elles-mêmes (`inscription.ts`) : la fonction met à jour sur le serveur du clan celles que décrit
 * `definitions.ts`, au premier appel de chaque instance (une neuve après chaque mise en ligne), avec le jeton du robot. Une
 * nouvelle commande ne demande donc plus de « Reset Token » : seulement la mise en ligne de la fonction.
 *
 * Le coffre du druide, le jeu /coffre où Claude jouait un druide, est arrêté (décision du pilote du 19 novembre 2026, « Le
 * coffre du druide » de docs/DIRECTION.md) : ses commandes sont retirées du serveur du clan (`RETIRED_COMMANDS`,
 * `inscription.ts`), et la fonction n'appelle plus Claude.
 *
 * Réglages : le jeton du robot « Le Gaulois », dans le secret `LE_GAULOIS_BOT_TOKEN` (`BOT_TOKEN_SECRET`), pour les rôles,
 * les tickets et les concours ; sans lui, tout le reste marche. Le serveur du clan, l'application et sa clé publique sont écrits plus bas,
 * publics tous trois ; les secrets `DISCORD_GUILD_ID`, `DISCORD_APPLICATION_ID` et `DISCORD_PUBLIC_KEY` les remplacent
 * s'ils sont posés. Supabase donne lui-même `SUPABASE_URL` et la clé de service. Déployée sans vérification de jeton
 * (`verify_jwt = false`, `supabase/config.toml`) : Discord n'en envoie pas, et la fonction vérifie elle-même chaque appel.
 * Elle ne note jamais un code, une adresse ni un jeton dans ses journaux.
 *
 * Entre autres fichiers, `index.ts`, `tickets.ts`, `concours.ts`, `marche.ts`, `billets.ts`, `emojis.ts`, `definitions.ts` et `inscription.ts`,
 * que la commande `supabase functions deploy` envoie ensemble ; les tests du dépôt les lisent avec Node
 * (`tests/unit/code-discord.test.ts`, `tests/unit/tickets-discord.test.ts`, `tests/unit/concours-discord.test.ts`,
 * `tests/unit/billets-tombola.test.ts`, `tests/unit/emojis-discord.test.ts`, `tests/unit/inscription-commandes.test.ts`).
 */
import { newSyncState, syncCommands, type SyncState } from "./inscription.ts";
import { RETIRED_COMMANDS } from "./definitions.ts";
import { lirePaysage, type NomDePaysage, type Paysage } from "./atelier/paysage.ts";

import { BOOSTERS_COMMAND_NAME, BOOSTERS_PREFIX, boostersCommand, boostersInteraction, RAPPELS_TIC, rappelsTic } from "./boosters.ts";
import { BILAN_COMMAND_NAME, BILAN_PREFIX, bilanCommand, bilanInteraction } from "./bilan.ts";
import { RANGER_COMMAND_NAME, RANGER_PREFIX, rangerCommand, rangerInteraction } from "./ranger.ts";
import { TICKET_PREFIX, TICKETS_COMMAND_NAME, ticketInteraction, ticketsCommand } from "./tickets.ts";
import { CONCOURS_COMMAND_NAME, CONCOURS_PREFIX, concoursCommand, concoursImage, concoursInteraction, concoursTic } from "./concours.ts";
import { MARCHE_PREFIX, marcheAnnonce, marcheInteraction, marcheTic } from "./marche.ts";
import { SUIVI_PREFIX, suiviBilan, suiviDossier, suiviInteraction } from "./suivi.ts";
import { DIRECTION_TIC, directionTic } from "./direction.ts";
import { lirePasserelle, VOCAUX_TIC, vocauxTic, type Prise } from "./vocaux.ts";
import { buttonEmoji, ensureEmojis, vignetteUrl, type EmojiIds } from "./emojis.ts";
import { decrireGaulois, decrireLaScene, lireTenue, pngDuGaulois, type Tenue } from "./gaulois.ts";
import { insignesDeLaScene } from "./insignes.ts";
import { familierAPoser } from "./familiers/familier.ts";
import { familierDe } from "./familiers/index.ts";
import { banniereParId, dessinDeLaBanniere, type Banniere } from "./bannieres/index.ts";
import { sceneDuGaulois, type Scene } from "./scene.ts";
import { FEU_COMMAND, FEU_FILE, MONDE_PATH, parseMonde, releveEnMots, reponseDuFeu, type MondeLu } from "./feu.ts";
import { CARTES_PATH, carteGifUrl, carteMessage, descriptionDeLaCarte, MACARTE_COMMAND, macarteMessage, macartePasPrete, parseCartes, type CartesLues } from "./macarte.ts";

/** Le nom de la commande, tel que le joueur la tape. `definitions.ts` la décrit ; la fonction la crée sur le serveur du clan (`inscription.ts`). */
export const COMMAND_NAME = "code";
/** Sans les signes qui se confondent (0 et O, 1, I et L) : 31 signes, et plus de 850 milliards de codes de huit signes. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;
/** Le site, où l'on tape le code. */
export const SITE_URL = "https://les-gaulois.github.io";
/**
 * Le serveur Discord du clan et la clé publique de l'application de la connexion, « Le Gaulois » : publics tous deux, lus le
 * 12 novembre 2026, le premier dans l'invitation du clan (`config/clan.ts`), la seconde dans les informations publiques de
 * l'application (`/applications/1473059048546107434/rpc`). Les secrets DISCORD_GUILD_ID et DISCORD_PUBLIC_KEY de la fonction
 * les remplacent s'ils sont posés, pour une autre application ou un autre serveur.
 */
export const GAL_GUILD_ID = "1350905494600024094";
export const APP_PUBLIC_KEY = "d9d55bd88a96ebd72728cfd0a87b494065dd9b094f1a9254e24640ee02441855";
/**
 * Le numéro de l'application « Le Gaulois », public lui aussi (celui de `src/lib/discord-commande.ts`) : c'est aussi celui de
 * son robot. Le jeton gardé pour les tickets doit être le sien, sinon `/etat` dit `"robot":false`. Le secret
 * DISCORD_APPLICATION_ID le remplace.
 */
export const GAL_APPLICATION_ID = "1473059048546107434";
/** Discord date chaque commande qu'il signe : au-delà de cinq minutes d'écart, elle ne vaut plus. */
const MAX_SKEW_SECONDS = 300;
/** Une réponse que seul le joueur voit. */
const EPHEMERAL = 64;

/* ---------- Le robot : ses appels à l'API de Discord ---------- */

/** L'API de Discord, version 10. */
export const DISCORD_API = "https://discord.com/api/v10";
/** Ce que les règles de Discord demandent qu'un robot dise de lui à chaque appel. */
const DISCORD_USER_AGENT = `DiscordBot (${SITE_URL}, 1.0)`;
/**
 * Le secret de la fonction qui garde le jeton du robot « Le Gaulois » : les tickets s'en servent pour ouvrir et fermer des
 * salons. À ne pas confondre avec le secret GitHub DISCORD_BOT_TOKEN, qui est celui d'une autre application, « Bienvenue
 * Gaulois », le robot des images de bienvenue.
 */
export const BOT_TOKEN_SECRET = "LE_GAULOIS_BOT_TOKEN";
/** Le délai d'un appel à Discord, faute d'autre : dans une tâche de fond, rien ne presse. */
const DISCORD_TIMEOUT_MS = 8000;
/** Au plus une fois toutes les dix minutes, `/etat` demande à Discord s'il accepte le jeton : la page est publique. */
const BOT_CHECK_MS = 10 * 60_000;
/** Ce que `/etat` attend la comparaison des commandes : au-delà, il dit `"inscription":false`, et elle continue. */
const ETAT_SYNC_WAIT_MS = 15_000;

/** Une réponse de l'API de Discord : son statut, et son corps lu en JSON (`null` s'il est vide ou illisible). */
export interface DiscordReply {
  status: number;
  body: unknown;
}

/** Un fichier joint à un message : son nom, son type et ses octets. */
export interface DiscordFile {
  name: string;
  type: string;
  bytes: Uint8Array<ArrayBuffer>;
}

/** Les options d'un appel à l'API de Discord. */
export interface DiscordCall {
  /** Envoyé en JSON ; avec des fichiers joints, dans la partie `payload_json`. */
  body?: unknown;
  /** Des fichiers joints : l'appel part alors en plusieurs parties, le n-ième fichier sous `files[n]`. */
  files?: DiscordFile[];
  /** La raison écrite au journal d'audit du serveur Discord, 512 signes au plus. */
  reason?: string;
  /** Le délai, en millisecondes : huit secondes sans autre précision. Avant une réponse due en trois secondes, bien moins. */
  timeoutMs?: number;
}

/** Le numéro du robot : le premier morceau de son jeton, écrit en base64. "" si le jeton n'a pas cette forme. */
export function botIdOf(token: string): string {
  const parts = token.split(".");
  const [first = ""] = parts;
  if (parts.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(first)) return "";
  try {
    const id = atob(first.replace(/-/g, "+").replace(/_/g, "/"));
    return /^[0-9]{17,20}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

/**
 * Un chemin de l'API tel que le journal l'écrit : sans le jeton d'une interaction, qui ouvre ses réponses pendant quinze
 * minutes, ni le numéro d'un joueur (un rôle donné ou retiré : « /guilds/…/members/<membre>/roles/… » ; un compte ; ses
 * droits dans un salon : « /channels/…/permissions/<joueur> »). Règle commune aux rôles, aux tickets et au concours.
 */
export const pathForLog = (path: string): string =>
  path
    .replace(/^(\/webhooks\/[0-9]+\/)[^/?]+/, "$1…")
    .replace(/\/(members|users|permissions)\/[0-9]{17,20}/g, "/$1/…")
    .split("?")[0] ?? "";

/** Ce dont la fonction a besoin du monde : remplacé dans les tests. */
export interface Deps {
  publicKey: string;
  guildId: string;
  serviceReady: boolean;
  nowSeconds(): number;
  randomBytes(n: number): Uint8Array<ArrayBuffer>;
  /** Une fonction SQL avec la clé de service : sa réponse, ou `null` si le serveur ne répond pas. */
  rpc(name: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null>;
  /**
   * Cette clé est-elle une clé de service de ce projet ? Le serveur le dit : elle seule peut lire `marche_message_voir`.
   * `null` : le serveur n'a pas répondu. Absent des tests qui n'en parlent pas.
   */
  cleDeService?(cle: string): Promise<boolean | null>;
  /** Crée le compte d'un joueur au code, son identifiant Discord dans ses métadonnées d'application. Son numéro, ou `null`. */
  createUser(email: string, discordId: string): Promise<string | null>;
  deleteUser(id: string): Promise<void>;
  /** L'empreinte du lien magique du compte à cette adresse, et le numéro de ce compte, ou `null`. Rien n'est envoyé. */
  magicLink(email: string): Promise<{ tokenHash: string; userId: string } | null>;
  /** Les fiches que publie le site (`FICHES_URL`), ou `null` s'il ne répond pas et qu'il ne reste aucune lecture de moins de deux heures. */
  fiches(): Promise<FicheList | null>;
  /** L'index des commandes que publie le site (`COMMANDES_URL`), aux mêmes conditions que les fiches. */
  commandes(): Promise<CommandIndex | null>;
  /** Une image PNG du site, par son chemin : ses octets, ou `null` si le site ne la donne pas. */
  siteImage(path: string): Promise<Uint8Array<ArrayBuffer> | null>;
  /** Un PNG joint à un message, lu sur les serveurs de fichiers de Discord et eux seuls. Absent des tests qui n'en parlent pas. */
  fichierDiscord?(url: string): Promise<Uint8Array<ArrayBuffer> | null>;
  /**
   * L'état du monde du village que publie le site (`MONDE_URL`), pour /feu, aux mêmes conditions que les fiches. Absent des
   * tests qui n'en parlent pas : /feu dit alors que le site ne répond pas, et `/etat` dit `"feu":false`.
   */
  monde?(): Promise<MondeLu | null>;
  /**
   * Les cartes en GIF que publie le site (`CARTES_URL`), pour /macarte, aux mêmes conditions que les fiches. Absent des
   * tests qui n'en parlent pas : /macarte dit alors que le site ne répond pas.
   */
  cartes?(): Promise<CartesLues | null>;
  /**
   * Un paysage du jeu, pour les images que le robot dessine (`reponses.ts`) : lu une fois sur le site, puis gardé. Absent des
   * tests qui n'en parlent pas : les messages partent alors sans image.
   */
  paysage?(nom: NomDePaysage): Promise<Paysage | null>;
  log(message: string): void;
  /** Le numéro du robot, lu dans son jeton (`BOT_TOKEN_SECRET`) ; "" sans jeton lisible. */
  botId: string;
  /**
   * Un appel à l'API de Discord avec le jeton du robot : `path` commence par « / », sans « /api/v10 » (« /guilds/… »).
   * `null` : pas de jeton, Discord injoignable ou délai dépassé. Si Discord demande d'attendre (429) cinq secondes au plus,
   * l'appel repart une fois. Le jeton ne s'écrit jamais dans les journaux.
   */
  discord(method: string, path: string, call?: DiscordCall): Promise<DiscordReply | null>;
  /**
   * Un appel au webhook d'une interaction, sans le jeton du robot : `path` commence par « /webhooks/<application>/<jeton de
   * l'interaction> ». Il modifie la réponse (`/messages/@original`) ou envoie une suite, dans les quinze minutes.
   */
  webhook(method: string, path: string, call?: DiscordCall): Promise<DiscordReply | null>;
  /**
   * Discord accepte-t-il le jeton du robot, et est-ce bien celui de « Le Gaulois » ? Demandé au plus une fois toutes les dix
   * minutes ; `false` sans jeton, ou avec celui d'un autre robot.
   */
  botAccepted(): Promise<boolean>;
  /**
   * Les commandes du serveur Discord du clan sont-elles celles du code ? Les compare et met à jour celles qui diffèrent
   * (`inscription.ts`), au premier appel de l'instance, puis au plus toutes les six heures (cinq minutes après un échec).
   * Absent des tests qui n'en parlent pas : `/etat` dit alors `"inscription":false`.
   */
  commandSync?(): Promise<boolean>;
  /**
   * L'état du serveur du clan par la passerelle de Discord (`vocaux.ts`), ou `null`. Chaque appel compte dans les 1 000
   * présentations par jour du robot : `vocauxTic` seul s'en sert. Absent sans jeton, et des tests qui n'en parlent pas.
   */
  passerelle?(): Promise<Record<string, unknown> | null>;
  /** Fait durer une tâche après la réponse à Discord (`EdgeRuntime.waitUntil`). Ses erreurs vont au journal. */
  background(task: Promise<unknown>): void;
  sleep(ms: number): Promise<void>;
  /** L'adresse du projet Supabase (`SUPABASE_URL`) : les concours y trouvent les images de l'inventaire et l'adresse de leur réveil. */
  projectUrl?: string;
}

/* ---------- Le code ---------- */

export function newCode(randomBytes: (n: number) => Uint8Array): string {
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of randomBytes(16)) {
      // 248 = 8 × 31 : au-delà, le reste de la division favoriserait les premiers signes.
      if (byte < 248 && code.length < CODE_LENGTH) code += CODE_ALPHABET.charAt(byte % CODE_ALPHABET.length);
    }
  }
  return code;
}

/** Le code tel que le joueur l'a tapé : minuscules, espaces et tiret acceptés. `null` s'il ne peut pas être un code. */
export function normalizeCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  for (const c of code) if (!CODE_ALPHABET.includes(c)) return null;
  return code;
}

export const formatCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;

/**
 * L'adresse e-mail d'un compte ouvert avec un code : Supabase en veut une, Discord n'en donne pas par ce chemin. Le domaine
 * .invalid n'existe nulle part (RFC 2606) : aucun message n'y part. Sa fin est tirée au sort : personne ne peut prendre
 * d'avance l'adresse d'un autre joueur.
 */
export function codeAccountEmail(discordId: string, randomBytes: (n: number) => Uint8Array): string {
  const tail = [...randomBytes(8)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `discord-${discordId}-${tail}@code.gal.invalid`;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---------- La signature de Discord ---------- */

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** La clé publique Ed25519 dans son enveloppe SPKI, pour un moteur qui n'importe pas la clé brute. */
export function ed25519Spki(raw: Uint8Array): Uint8Array<ArrayBuffer> {
  const prefix = [0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];
  const spki = new Uint8Array(prefix.length + raw.length);
  spki.set(prefix);
  spki.set(raw, prefix.length);
  return spki;
}

async function verifyEd25519(key: Uint8Array<ArrayBuffer>, signature: Uint8Array<ArrayBuffer>, message: Uint8Array<ArrayBuffer>): Promise<boolean> {
  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey("raw", key, { name: "Ed25519" }, false, ["verify"]);
  } catch {
    cryptoKey = await crypto.subtle.importKey("spki", ed25519Spki(key), { name: "Ed25519" }, false, ["verify"]);
  }
  return crypto.subtle.verify({ name: "Ed25519" }, cryptoKey, signature, message);
}

/** Discord signe l'heure suivie du corps de la requête, en Ed25519, avec la clé de l'application. */
export async function verifyDiscordSignature(publicKeyHex: string, signatureHex: string, timestamp: string, body: string): Promise<boolean> {
  const key = hexToBytes(publicKeyHex);
  const signature = hexToBytes(signatureHex);
  if (!key || key.length !== 32 || !signature || signature.length !== 64 || timestamp === "") return false;
  try {
    return await verifyEd25519(key, signature, new TextEncoder().encode(timestamp + body));
  } catch {
    return false;
  }
}

/** Le premier exemple de la RFC 8032 (section 7.1) : une clé publique, et sa signature d'un message vide. */
const RFC8032_KEY = "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a";
const RFC8032_SIGNATURE = "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b";

/** Le moteur qui fait tourner la fonction sait-il vérifier une signature Ed25519 ? Essayé sur l'exemple de la RFC. */
export async function signatureWorks(): Promise<boolean> {
  try {
    return await verifyEd25519(hexToBytes(RFC8032_KEY) ?? new Uint8Array(0), hexToBytes(RFC8032_SIGNATURE) ?? new Uint8Array(0), new Uint8Array(0));
  } catch {
    return false;
  }
}

/* ---------- Les réponses ---------- */

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });

const ephemeral = (content: string): Response => json({ type: 4, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } } });

/** Le message du code, que Discord écrit à l'heure et dans la langue de chacun (`<t:…:t>`, `<t:…:R>`). */
export function codeMessage(code: string, expiresAt: number): string {
  return [
    `Votre code pour le site du clan : \`${formatCode(code)}\``,
    `Tapez-le sur ${SITE_URL}/compte#code avant <t:${expiresAt}:t> (<t:${expiresAt}:R>). Il ne sert qu'une fois.`,
    "Ne le donnez à personne : l'encadrement ne vous le demandera jamais.",
  ].join("\n");
}

export const MESSAGES = {
  wrongPlace: "Tapez /code dans le serveur Discord du clan.",
  tooMany: "Vous avez demandé cinq codes en dix minutes : attendez un peu avant le suivant.",
  down: "Le site ne répond pas pour l'instant. Réessayez dans un moment.",
  failed: "Le code n'a pas pu être créé. Réessayez dans un moment.",
  unknown: "Cette commande n'existe pas.",
  retired: "Le coffre du druide est fermé. Les mises et les lettres achetées encore dans la cagnotte ont été rendues à ceux qui les avaient payées.",
};

/* ---------- Les portes ---------- */

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/* ---------- La fiche d'un membre : /fiche ---------- */

/** La commande qui montre la fiche d'un membre, et son option. `definitions.ts` les décrit ; la fonction les crée sur le serveur du clan. */
export const FICHE_COMMAND_NAME = "fiche";
export const FICHE_OPTION = "pseudo";
/** Les fiches que le site publie avec ses pages : une par membre avec pseudo (`src/lib/fiches-discord.ts`). */
export const FICHES_URL = `${SITE_URL}/fiches.json`;
/**
 * La fenêtre d'OpenFront où un joueur choisit son nom d'utilisateur, qui est son pseudo public dans la liste du clan
 * (`src/lib/pseudo-openfront.ts` : la même adresse, un test compare les deux).
 */
export const CHOOSE_NAME_URL = "https://openfront.io/#modal=change-username";
/** Discord montre 25 propositions au plus pendant la saisie. */
export const MAX_CHOICES = 25;
/** Un message « Components V2 » : l'image en grand, comme celle qu'enverrait un membre. */
const COMPONENTS_V2 = 32768;
/** Le temps laissé au site pour donner ses fiches : Discord attend une réponse en trois secondes, démarrage compris. */
const FICHES_TIMEOUT_MS = 1500;
/**
 * Des fiches lues servent cinq minutes. Si le site ne répond plus, celles d'avant servent encore deux heures, pas plus : un
 * membre parti, devenu anonyme ou dont le compte est supprimé ne doit pas rester proposé plus longtemps que sur le site. Après
 * un échec, la fonction ne réessaie pas avant trente secondes : chaque frappe n'attend pas le délai.
 */
export const FICHES_FRESH_MS = 5 * 60_000;
export const FICHES_STALE_MS = 2 * 60 * 60_000;
export const FICHES_RETRY_MS = 30_000;

export interface Fiche {
  /** L'identifiant public du membre, celui de l'adresse de sa fiche et de son image. */
  id: string;
  pseudo: string;
  /** La description de l'image, lue aux lecteurs d'écran ; `null` : pas d'image, le message part en texte. */
  alt: string | null;
  /** La version de l'image, tirée de son dessin par le site : `null` s'il ne la donne pas (voir `ficheImageUrl`). */
  v: string | null;
  /** Le niveau du compte OpenFront, tout le jeu, pour l'emblème de /gaulois : `null` si le site ne le donne pas. */
  niveau: { level: number; prestige: number; legend: boolean } | null;
  /** La flamme de série (5 victoires d'affilée et plus), pour /gaulois : `null` sans flamme. */
  flamme: { victoires: number; auMoins: boolean; dates: string; doree: boolean; releve: string } | null;
}

export interface FicheList {
  /** L'heure de la liste des membres, que l'image écrit. */
  listedAt: string;
  fiches: Fiche[];
}

/** L'identifiant public d'un membre : des lettres et des chiffres, huit au 12 novembre 2026. */
const FICHE_ID = /^[A-Za-z0-9]{1,32}$/;
/** La version d'une image, comme celles des images des commandes : des chiffres et des lettres minuscules. */
const FICHE_VERSION = /^[0-9a-z]{1,32}$/;

const entier = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/** Le niveau d'une fiche, relu sans confiance : `null` s'il manque ou n'a pas la forme attendue. */
function niveauDeLaFiche(value: unknown): Fiche["niveau"] {
  const n = record(value);
  return n && entier(n["level"], 1, 9999) && entier(n["prestige"], 0, 99) && typeof n["legend"] === "boolean" ? { level: n["level"], prestige: n["prestige"], legend: n["legend"] } : null;
}

/** La flamme d'une fiche, relue sans confiance : `null` si elle manque, est sous 5, ou n'a pas la forme attendue. */
function flammeDeLaFiche(value: unknown): Fiche["flamme"] {
  const f = record(value);
  const dates = f?.["dates"];
  const releve = f?.["releve"];
  // Sans heure de relevé lisible, pas de flamme : elle ne se montre jamais sans dire de quand elle date.
  return f &&
    entier(f["victoires"], 5, 99999) &&
    typeof f["auMoins"] === "boolean" &&
    typeof dates === "string" &&
    dates.trim() !== "" &&
    dates.length <= 80 &&
    typeof f["doree"] === "boolean" &&
    typeof releve === "string" &&
    Number.isFinite(Date.parse(releve))
    ? { victoires: f["victoires"], auMoins: f["auMoins"], dates, doree: f["doree"], releve }
    : null;
}

/** Le fichier du site, relu sans lui faire confiance : `null` s'il n'a pas la forme attendue. Une fiche mal formée est écartée. */
export function parseFiches(value: unknown): FicheList | null {
  const body = record(value);
  const listedAt = body?.["listedAt"];
  const list = body?.["fiches"];
  if (typeof listedAt !== "string" || !Number.isFinite(Date.parse(listedAt)) || !Array.isArray(list)) return null;
  const fiches: Fiche[] = [];
  for (const item of list) {
    const entry = record(item);
    const id = entry?.["id"];
    const pseudo = entry?.["pseudo"];
    const alt = entry?.["alt"];
    const v = entry?.["v"];
    if (typeof id !== "string" || !FICHE_ID.test(id) || typeof pseudo !== "string" || pseudo.trim() === "" || pseudo.length > 64) continue;
    fiches.push({
      id,
      pseudo,
      alt: typeof alt === "string" && alt.trim() !== "" ? alt.slice(0, 1024) : null,
      v: typeof v === "string" && FICHE_VERSION.test(v) ? v : null,
      niveau: niveauDeLaFiche(entry?.["niveau"]),
      flamme: flammeDeLaFiche(entry?.["flamme"]),
    });
  }
  return { listedAt, fiches };
}

/** Deux pseudos se comparent sans accents ni majuscules, espaces autour retirés. */
export const foldName = (text: string): string => text.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/**
 * Un pseudo sans le nombre que le jeu ajoute à certains noms, comme dans « Brennos.1234 » : la forme numérotée d'un nom
 * gratuit, ou d'un nom déjà pris par un abonné (src/client/components/UsernamePanel.ts du jeu, commit aac56bb).
 */
const baseName = (pseudo: string): string => pseudo.replace(/\.\d+$/, "");

/** Les propositions pendant la saisie : les pseudos qui commencent par ce qui est tapé, puis ceux qui le contiennent. */
export function ficheChoices(list: FicheList, typed: string): { name: string; value: string }[] {
  const query = foldName(typed);
  const ranked = list.fiches.flatMap((fiche) => {
    const name = foldName(fiche.pseudo);
    const rank = name.startsWith(query) ? 0 : name.includes(query) ? 1 : -1;
    return rank < 0 ? [] : [{ fiche, rank }];
  });
  ranked.sort((a, b) => a.rank - b.rank || a.fiche.pseudo.localeCompare(b.fiche.pseudo, "fr"));
  return ranked.slice(0, MAX_CHOICES).map(({ fiche }) => ({ name: fiche.pseudo.slice(0, 100), value: fiche.id }));
}

export type FicheMatch = { kind: "one"; fiche: Fiche } | { kind: "many" } | { kind: "none" };

/**
 * Le membre demandé. Une proposition choisie porte son identifiant ; un pseudo tapé en entier se reconnaît sans accents ni
 * majuscules, ou sans le nombre que le jeu ajoute à certains noms. Si deux pseudos conviennent, la commande demande de choisir.
 */
export function findFiche(list: FicheList, typed: string): FicheMatch {
  const value = typed.trim();
  const byId = list.fiches.find((fiche) => fiche.id === value);
  if (byId) return { kind: "one", fiche: byId };
  const query = foldName(value);
  if (query === "") return { kind: "none" };
  for (const same of [(fiche: Fiche) => foldName(fiche.pseudo) === query, (fiche: Fiche) => foldName(baseName(fiche.pseudo)) === query]) {
    const [first, second] = list.fiches.filter(same);
    if (first && !second) return { kind: "one", fiche: first };
    if (second) return { kind: "many" };
  }
  return { kind: "none" };
}

/** Un texte tapé par un joueur, redit dans une réponse : sur une ligne, court, sans mise en forme ni lien possibles. */
export const escapeDiscord = (text: string): string =>
  text
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .replace(/[\\*_~`|>#\-[\]():/<@]/g, "\\$&");

/** La page de la fiche, comme dans les autres messages du robot (`profileUrl`, src/lib/paliers-franchis-discord.ts). */
export const ficheUrl = (id: string): string => `${SITE_URL}/membres/${encodeURIComponent(id)}/`;

/**
 * L'image de la fiche, dessinée à la construction du site. Sa version est celle que le site tire de son dessin (`v`) : quand
 * l'image change, chiffres ou style, l'adresse change, et Discord ne montre pas celle qu'il a gardée. Sans `v` (un site
 * d'avant le 12 novembre 2026), elle suit la liste des membres, relue une fois par jour.
 */
export const ficheImageUrl = (id: string, listedAt: string, v: string | null = null): string =>
  `${SITE_URL}/generated/fiches/${encodeURIComponent(id)}.png?v=${v ?? Date.parse(listedAt).toString(36)}`;

/** Ce que voit tout le salon : l'image de la fiche en grand et un bouton vers sa page. Sans image, une ligne de texte. */
export function ficheMessage(fiche: Fiche, listedAt: string): Record<string, unknown> {
  const button = { type: 1, components: [{ type: 2, style: 5, label: `Voir la fiche de ${fiche.pseudo}`.slice(0, 80), url: ficheUrl(fiche.id) }] };
  if (fiche.alt === null) return { content: `La fiche de ${escapeDiscord(fiche.pseudo)} :`, components: [button], allowed_mentions: { parse: [] } };
  return {
    flags: COMPONENTS_V2,
    components: [{ type: 12, items: [{ media: { url: ficheImageUrl(fiche.id, listedAt, fiche.v) }, description: fiche.alt }] }, button],
    allowed_mentions: { parse: [] },
  };
}

export const FICHE_MESSAGES = {
  wrongPlace: "Tapez /fiche dans le serveur Discord du clan.",
  down: "La liste des fiches ne répond pas pour l'instant. Réessayez dans un moment.",
  many: (typed: string): string => `Plusieurs pseudos s'écrivent « ${escapeDiscord(typed)} » : choisissez le bon dans la liste qui s'ouvre pendant que vous tapez.`,
  // Les adresses entre chevrons : Discord ne les déplie pas en cartes d'aperçu.
  none: (typed: string): string =>
    [
      `Aucune fiche à ce nom : « ${escapeDiscord(typed)} ».`,
      `Un membre sans pseudo public n'en a pas. Pour choisir le sien, avec le compte qui est dans le clan : <${CHOOSE_NAME_URL}>`,
      `Le site relit la liste des membres une fois par jour : <${SITE_URL}/liste/>`,
    ].join("\n"),
};

const choicesReply = (choices: { name: string; value: string }[]): Response => json({ type: 8, data: { choices } });

/** La valeur d'une option de la commande, telle que Discord l'envoie. */
function optionValue(data: Record<string, unknown>, name: string): string {
  const options = data["options"];
  if (!Array.isArray(options)) return "";
  for (const option of options) {
    const entry = record(option);
    const value = entry?.["value"];
    if (entry?.["name"] === name && typeof value === "string") return value.slice(0, 100);
  }
  return "";
}

/** /fiche : les propositions pendant la saisie (type 4), puis la fiche à l'envoi (type 2). Rien n'est écrit nulle part. */
async function ficheRoute(interaction: Record<string, unknown>, data: Record<string, unknown>, deps: Deps): Promise<Response> {
  const typing = interaction["type"] === 4;
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId) return typing ? choicesReply([]) : ephemeral(FICHE_MESSAGES.wrongPlace);
  const typed = optionValue(data, FICHE_OPTION);
  const list = await deps.fiches();
  if (typing) return choicesReply(list ? ficheChoices(list, typed) : []);
  if (!list) return ephemeral(FICHE_MESSAGES.down);
  const found = findFiche(list, typed);
  if (found.kind === "one") return json({ type: 4, data: ficheMessage(found.fiche, list.listedAt) });
  return ephemeral(found.kind === "many" ? FICHE_MESSAGES.many(typed) : FICHE_MESSAGES.none(typed));
}

/* ---------- Les commandes du robot : /clan, /records, /carte, /guide, /rival, /moi ---------- */

/** Leurs noms et leurs options, tels que `definitions.ts` les décrit : un test le vérifie. */
export const CLAN_COMMAND = "clan";
export const RECORDS_COMMAND = "records";
export const CARTE_COMMAND = "carte";
export const GUIDE_COMMAND = "guide";
export const GUIDE_OPTION = "chapitre";
export const RIVAL_COMMAND = "rival";
export const RIVAL_OPTION = "clan";
export const MOI_COMMAND = "moi";
export const GAULOIS_COMMAND = "gaulois";
const ROBOT_COMMANDS: ReadonlySet<string> = new Set([FICHE_COMMAND_NAME, CLAN_COMMAND, RECORDS_COMMAND, CARTE_COMMAND, GUIDE_COMMAND, RIVAL_COMMAND, MOI_COMMAND, GAULOIS_COMMAND, FEU_COMMAND, MACARTE_COMMAND]);
/** L'index des commandes que le site publie avec ses pages (`src/lib/commandes-discord.ts`). */
export const COMMANDES_URL = `${SITE_URL}/commandes.json`;
/** L'état du monde du village que le site publie avec ses pages, pour /feu (`src/pages/village/monde.json.ts`). */
export const MONDE_URL = `${SITE_URL}${MONDE_PATH}`;
/** La liste des cartes en GIF que le site publie après ses pages, pour /macarte (`scripts/filmer-cartes.ts`). */
export const CARTES_URL = `${SITE_URL}${CARTES_PATH}`;

export interface CommandEntry {
  /** L'adresse de l'image depuis la racine du site, avec sa version. */
  image: string;
  /** Sa description, lue aux lecteurs d'écran. */
  alt: string;
  /** La page du site où mène le bouton. */
  page: string;
}

export interface CommandIndex {
  clan: CommandEntry | null;
  records: CommandEntry | null;
  carte: CommandEntry | null;
  /** L'image du guichet des tickets, que pose /tickets (`tickets.ts`). */
  guichet: CommandEntry | null;
  guide: (CommandEntry & { id: string; court: string })[];
  rivaux: (CommandEntry & { tag: string; rank: number })[];
  /** L'image du panneau des rôles (/roles) et sa version animée (`gif`, décrite par `altGif`), sans page : ses boutons donnent les rôles. */
  roles: (PanelEntry & { gif?: string | null; altGif?: string | null }) | null;
  /** L'image du panneau des boosters (/boosters), sa version animée (`gif`), et les fonds du message privé du lundi, un par nombre de boosters (`boosters.ts`). */
  boosters?: (PanelEntry & { gif?: string | null }) | null;
  rappels?: (PanelEntry & { nombre: number })[];
  /** Les objets que donnent les boosters, par « genre/objet » : leur nom et l'adresse de leur image (`boosters.ts`). */
  objets?: Record<string, { nom: string; image: string }>;
  /** Les émojis du robot, que la fonction dépose chez Discord (`ensureEmojis`) : leur nom et l'adresse de leur PNG. */
  emojis: IconImage[];
  /** Les vignettes des rôles et des demandes de ticket : le nom de l'icône et l'adresse de son PNG. */
  vignettes: IconImage[];
}

export interface PanelEntry {
  image: string;
  alt: string;
}

/** Une image d'icône du site, par son nom : un émoji (« gal_role_cor ») ou une vignette (« epees »). */
export interface IconImage {
  name: string;
  image: string;
}

/** Les noms d'émojis et d'icônes que lit la fonction : des minuscules et des tirets bas, comme Discord les accepte. */
const ICON_NAME = /^[a-z_]{2,32}$/;

function parseIcons(value: unknown): IconImage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const name = record(item)?.["name"];
    const image = sitePath(record(item)?.["image"]);
    return typeof name === "string" && ICON_NAME.test(name) && image ? [{ name, image }] : [];
  });
}

/** Un chemin du site, sans hôte, sans « .. » et sans rien d'autre qu'une version et une ancre : un bouton ne mène que sur le site. */
const SITE_PATH = /^\/(?!\/)[A-Za-z0-9/_.-]*(\?v=[0-9a-z]{1,32})?(#[A-Za-z0-9_-]{1,80})?$/;
const sitePath = (value: unknown): string | null => (typeof value === "string" && SITE_PATH.test(value) && !value.includes("..") ? value : null);

function parseEntry(value: unknown): CommandEntry | null {
  const entry = record(value);
  const image = sitePath(entry?.["image"]);
  const page = sitePath(entry?.["page"]);
  const alt = entry?.["alt"];
  if (!image || !page || typeof alt !== "string" || alt.trim() === "") return null;
  return { image, page, alt: alt.slice(0, 1024) };
}

/** Les objets des boosters, « genre/objet » : [nom, version de l'image]. Une entrée douteuse est écartée. */
function parseObjets(value: unknown): Record<string, { nom: string; image: string }> {
  return Object.fromEntries(
    Object.entries(record(value) ?? {}).flatMap(([cle, item]) => {
      const [nom, version] = Array.isArray(item) ? (item as unknown[]) : [];
      if (!/^[a-z]+\/[a-z0-9-]{1,60}$/.test(cle) || typeof nom !== "string" || nom === "" || nom.length > 100 || typeof version !== "string" || !/^[0-9a-f]{12}$/.test(version)) return [];
      return [[cle, { nom, image: `/commandes/objet-${cle.replace("/", "-")}.png?v=${version}` }]];
    }),
  );
}

/** L'index du site, relu sans lui faire confiance : `null` s'il n'a pas la forme attendue ; une entrée mal formée est écartée. */
export function parseCommandes(value: unknown): CommandIndex | null {
  const body = record(value);
  const guideList = body?.["guide"];
  const rivalList = body?.["rivaux"];
  if (!body || !Array.isArray(guideList) || !Array.isArray(rivalList)) return null;
  const guide = guideList.flatMap((item) => {
    const entry = parseEntry(item);
    const id = record(item)?.["id"];
    const court = record(item)?.["court"];
    return entry && typeof id === "string" && /^[0-9]{2}-[a-z0-9-]{1,60}$/.test(id) && typeof court === "string" && court.trim() !== "" && court.length <= 60 ? [{ ...entry, id, court }] : [];
  });
  const rivaux = rivalList.flatMap((item) => {
    const entry = parseEntry(item);
    const tag = record(item)?.["tag"];
    const rank = record(item)?.["rank"];
    return entry && typeof tag === "string" && /^[A-Z0-9]{1,10}$/.test(tag) && typeof rank === "number" && Number.isInteger(rank) && rank >= 1 ? [{ ...entry, tag, rank }] : [];
  });
  return {
    clan: parseEntry(body["clan"]),
    records: parseEntry(body["records"]),
    carte: parseEntry(body["carte"]),
    guichet: parseEntry(body["guichet"]),
    guide,
    rivaux,
    roles: parseRoles(body["roles"]),
    boosters: parseAnimated(body["boosters"]),
    objets: parseObjets(body["objets"]),
    rappels: (Array.isArray(body["rappels"]) ? body["rappels"] : []).flatMap((item) => {
      const panel = parsePanel(item);
      const nombre = record(item)?.["nombre"];
      return panel && typeof nombre === "number" && Number.isInteger(nombre) && nombre >= 0 ? [{ ...panel, nombre }] : [];
    }),
    emojis: parseIcons(body["emojis"]),
    vignettes: parseIcons(body["vignettes"]),
  };
}

function parsePanel(value: unknown): PanelEntry | null {
  const entry = record(value);
  const image = sitePath(entry?.["image"]);
  const alt = entry?.["alt"];
  if (!image || typeof alt !== "string" || alt.trim() === "") return null;
  return { image, alt: alt.slice(0, 1024) };
}

/** Un panneau animé (les rôles, les boosters) : son image fixe, et l'adresse de son GIF s'il y en a un. */
function parseAnimated(value: unknown): (PanelEntry & { gif: string | null }) | null {
  const panel = parsePanel(value);
  return panel && { ...panel, gif: sitePath(record(value)?.["gif"]) };
}

/** Celui des rôles : la description de son GIF nomme aussi les membres qu'on y voit. */
function parseRoles(value: unknown): CommandIndex["roles"] {
  const panel = parseAnimated(value);
  const altGif = record(value)?.["altGif"];
  return panel && { ...panel, altGif: typeof altGif === "string" && altGif.trim() !== "" ? altGif.slice(0, 1024) : null };
}

/** Ce que voit tout le salon : l'image du site en grand et un bouton vers sa page. */
export function commandImageMessage(entry: CommandEntry, label: string): Record<string, unknown> {
  return {
    flags: COMPONENTS_V2,
    components: [
      { type: 12, items: [{ media: { url: `${SITE_URL}${entry.image}` }, description: entry.alt }] },
      { type: 1, components: [{ type: 2, style: 5, label: label.slice(0, 80), url: `${SITE_URL}${entry.page}` }] },
    ],
    allowed_mentions: { parse: [] },
  };
}

const rankWords = (rank: number): string => `${rank}${rank === 1 ? "er" : "e"}`;

/** Les chapitres proposés pendant la saisie : ceux dont le nom contient ce qui est tapé, dans l'ordre du guide. */
export function guideChoices(index: CommandIndex, typed: string): { name: string; value: string }[] {
  const query = foldName(typed);
  return index.guide
    .filter((c) => foldName(c.court).includes(query) || c.id.includes(query))
    .slice(0, MAX_CHOICES)
    .map((c) => ({ name: c.court.slice(0, 100), value: c.id }));
}

/** Le chapitre demandé : la proposition choisie porte son identifiant ; un nom tapé se reconnaît s'il ne désigne qu'un chapitre. */
export function findChapter(index: CommandIndex, typed: string): CommandIndex["guide"][number] | null {
  const value = typed.trim();
  const query = foldName(value);
  const exact = index.guide.find((c) => c.id === value) ?? index.guide.find((c) => foldName(c.court) === query);
  if (exact) return exact;
  if (query === "") return null;
  const [first, second] = index.guide.filter((c) => foldName(c.court).includes(query) || c.id.includes(query));
  return first && !second ? first : null;
}

/** Un tag tapé, avec ou sans crochets. */
const tagOf = (typed: string): string => typed.trim().replace(/^\[|\]$/g, "").trim().toUpperCase();

/** Les clans proposés pendant la saisie : les tags qui commencent par ce qui est tapé, puis ceux qui le contiennent, par rang. */
export function rivalChoices(index: CommandIndex, typed: string): { name: string; value: string }[] {
  const query = tagOf(typed);
  const ranked = index.rivaux.flatMap((r) => {
    const order = r.tag.startsWith(query) ? 0 : r.tag.includes(query) ? 1 : -1;
    return order < 0 ? [] : [{ r, order }];
  });
  ranked.sort((a, b) => a.order - b.order || a.r.rank - b.r.rank);
  return ranked.slice(0, MAX_CHOICES).map(({ r }) => ({ name: `[${r.tag}], ${rankWords(r.rank)} au classement`, value: r.tag }));
}

export const findRival = (index: CommandIndex, typed: string): CommandIndex["rivaux"][number] | null => index.rivaux.find((r) => r.tag === tagOf(typed)) ?? null;

export const COMMAND_MESSAGES = {
  wrongPlace: "Tapez cette commande dans le serveur Discord du clan.",
  down: "Le site ne répond pas pour l'instant. Réessayez dans un moment.",
  missing: "Pas de données pour l'instant : le site n'a pas encore cette image.",
  guideNone: (typed: string): string => `Aucun chapitre du guide à ce nom : « ${escapeDiscord(typed)} ». Choisissez dans la liste qui s'ouvre pendant que vous tapez.`,
  rivalNone: (typed: string): string => `Aucun clan de la liste officielle, en dehors du nôtre, n'a ce tag : « ${escapeDiscord(typed)} ». Le classement : <${SITE_URL}/classement>`,
  notMember: `Le site ne sait pas encore qui vous êtes dans le clan. Connectez-vous sur <${SITE_URL}/compte> et faites-vous reconnaître : un officier confirme ensuite que c'est bien vous. En attendant, /fiche montre la fiche de n'importe quel membre.`,
  noPseudo: `Votre compte OpenFront n'a pas de pseudo public, donc pas de fiche. Pour en choisir un, avec le compte qui est dans le clan : <${CHOOSE_NAME_URL}>`,
  sharedPseudo: "Deux membres du clan portent votre pseudo : le site ne sait pas laquelle des deux fiches est la vôtre. Utilisez /fiche et choisissez-la dans la liste.",
  noFiche: "Votre fiche n'est pas encore sur le site : il relit la liste des membres une fois par jour.",
};

const entryReply = (entry: CommandEntry | null, label: string): Response => (entry ? json({ type: 4, data: commandImageMessage(entry, label) }) : ephemeral(COMMAND_MESSAGES.missing));

/**
 * /moi : le serveur donne le pseudo du membre validé lié à ce Discord, d'après la liste du clan qu'il relit (`discord_moi`,
 * clé de service seulement) ; la fiche vient ensuite du site, comme pour /fiche. L'identifiant Discord vient de la commande
 * signée par Discord, jamais d'autre chose.
 */
async function moiRoute(discordId: string, deps: Deps): Promise<Response> {
  const found = await deps.rpc("discord_moi", { p_discord_id: discordId });
  if (!found) return ephemeral(COMMAND_MESSAGES.down);
  if (found["ok"] !== true) {
    const error = found["error"];
    return ephemeral(error === "no_pseudo" ? COMMAND_MESSAGES.noPseudo : error === "shared_pseudo" ? COMMAND_MESSAGES.sharedPseudo : COMMAND_MESSAGES.notMember);
  }
  const pseudo = found["pseudo"];
  if (typeof pseudo !== "string") return ephemeral(COMMAND_MESSAGES.down);
  const list = await deps.fiches();
  if (!list) return ephemeral(COMMAND_MESSAGES.down);
  // Une seule fiche à ce pseudo, sinon celle d'un autre membre pourrait partir dans le salon.
  const [fiche, other] = list.fiches.filter((f) => foldName(f.pseudo) === foldName(pseudo));
  if (other) return ephemeral(COMMAND_MESSAGES.sharedPseudo);
  return fiche && fiche.pseudo === pseudo ? json({ type: 4, data: ficheMessage(fiche, list.listedAt) }) : ephemeral(COMMAND_MESSAGES.noFiche);
}

/**
 * /macarte : la carte du membre en GIF (`macarte.ts`). Le membre se reconnaît comme pour /moi (`discord_moi`, puis sa
 * fiche, seule à son pseudo) ; le GIF est celui que le site a filmé et publié, la fonction n'en donne que l'adresse.
 */
async function macarteRoute(discordId: string, deps: Deps): Promise<Response> {
  const [found, list, cartes] = await Promise.all([deps.rpc("discord_moi", { p_discord_id: discordId }), deps.fiches(), deps.cartes ? deps.cartes() : Promise.resolve(null)]);
  if (!found) return ephemeral(COMMAND_MESSAGES.down);
  if (found["ok"] !== true) {
    const error = found["error"];
    return ephemeral(error === "no_pseudo" ? COMMAND_MESSAGES.noPseudo : error === "shared_pseudo" ? COMMAND_MESSAGES.sharedPseudo : COMMAND_MESSAGES.notMember);
  }
  if (!list || !cartes) return ephemeral(COMMAND_MESSAGES.down);
  const fiche = ficheDuMembre(found, list);
  if (!fiche) return ephemeral(COMMAND_MESSAGES.noFiche);
  const v = cartes.cartes.get(fiche.id);
  return v ? json({ type: 4, data: macarteMessage(SITE_URL, fiche, v, COMPONENTS_V2) }) : ephemeral(macartePasPrete(SITE_URL));
}

/** Ce que /gaulois dit au seul joueur qui la tape, quand il n'y a pas de Gaulois à montrer. */
export const GAULOIS_MESSAGES = {
  none: `Vous n'avez pas encore de Gaulois. Habillez-le sur la page « Mon Gaulois » du site : <${SITE_URL}/village>. Connectez-vous avec Discord, ou avec un code que donne /code ici.`,
  unreadable: `Votre Gaulois n'a pas pu être dessiné. Enregistrez de nouveau sa tenue sur la page « Mon Gaulois » du site : <${SITE_URL}/village>`,
};

/** Le nom de l'image de /gaulois, jointe à la réponse. */
export const GAULOIS_FILE = "gaulois.png";

/** Le niveau d'un compte en mots, comme sur le site : copie de `accountLabel` (`src/lib/niveau.ts`), gardée identique par un test. */
export const niveauEnMots = (n: { level: number; prestige: number; legend: boolean }): string =>
  n.legend ? "Légende" : n.prestige > 0 ? `Prestige ${n.prestige} · Niveau ${n.level}` : `Sans prestige · Niveau ${n.level}`;

/**
 * Ce que disent les insignes de /gaulois, pour la description de l'image (conception de Claude Fable 5.2) : le niveau, tout
 * le jeu, puis la série en cours, ses dates, et « C'est son record. » quand la flamme est dorée. Vide sans insigne.
 */
export function phrasesDesInsignes(fiche: Pick<Fiche, "niveau" | "flamme"> | null): string {
  const phrases: string[] = [];
  if (fiche?.niveau) phrases.push(`Son compte OpenFront, tout le jeu : ${niveauEnMots(fiche.niveau)}.`);
  const f = fiche?.flamme;
  if (f) phrases.push(`Série en cours au relevé du ${releveEnMots(f.releve)} : ${f.auMoins ? "au moins " : ""}${f.victoires} victoires d'affilée sous le tag, ${f.dates}, sans défaite depuis.${f.doree ? " C'est son record." : ""}`);
  return phrases.join(" ");
}

/** La mention d'OpenFront, quand l'emblème de niveau est sur l'image : ses couleurs de prestige viennent du jeu (NOTICE.md). */
export const MENTION_DU_NIVEAU = "Niveau du compte OpenFront : tout le jeu. Couleurs © OpenFront and Contributors";

/**
 * La ligne sous l'image, quand elle porte un insigne : l'heure du relevé de la flamme (rien n'est du temps réel), puis,
 * avec l'emblème, « tout le jeu » et la mention d'OpenFront. `null` sans insigne : le message d'avant.
 */
export function ligneSousLImage(fiche: Pick<Fiche, "niveau" | "flamme"> | null): string | null {
  const parts = [...(fiche?.flamme ? [`Série au relevé du ${releveEnMots(fiche.flamme.releve)}.`] : []), ...(fiche?.niveau ? [MENTION_DU_NIVEAU] : [])];
  return parts.length > 0 ? `-# ${parts.join(" ")}` : null;
}

/**
 * Ce que voit tout le salon après /gaulois : le Gaulois en grand (avec son familier s'il en montre un), et un bouton vers
 * « Mon Gaulois » pour l'habiller. `fiche` : celle du membre au pseudo public, avec son niveau et sa flamme
 * (`/fiches.json`), pour les insignes ; `null` : l'image d'avant. `familier` : le nom du familier montré, pour le texte de
 * remplacement ; `banniere` : la bannière qu'il montre (15 novembre 2026), qui remplace son lieu dans ce texte.
 */
export function gauloisMessage(
  tenue: Tenue,
  scene?: Scene,
  fiche: Pick<Fiche, "niveau" | "flamme"> | null = null,
  familier: string | null = null,
  banniere: Pick<Banniere, "nom" | "description"> | null = null,
): Record<string, unknown> {
  const phrases = scene ? phrasesDesInsignes(fiche) : "";
  const base = scene ? decrireLaScene(tenue, scene, familier, banniere) : decrireGaulois(tenue);
  // Les phrases des insignes passent toujours : la description de la tenue, plus longue, est coupée avant elles.
  const description = phrases ? `${base.slice(0, 1024 - phrases.length - 1)} ${phrases}` : base.slice(0, 1024);
  return {
    flags: COMPONENTS_V2,
    components: [
      { type: 12, items: [{ media: { url: `attachment://${GAULOIS_FILE}` }, description }] },
      ...(scene && ligneSousLImage(fiche) ? [{ type: 10, content: ligneSousLImage(fiche)! }] : []),
      { type: 1, components: [{ type: 2, style: 5, label: "Habiller mon Gaulois", url: `${SITE_URL}/village` }] },
    ],
    attachments: [{ id: 0, filename: GAULOIS_FILE, description }],
    allowed_mentions: { parse: [] },
  };
}

/** Une réponse à l'interaction avec un fichier joint : en plusieurs parties, comme Discord le demande pour un envoi de fichier. */
function fileReply(data: Record<string, unknown>, file: DiscordFile): Response {
  const form = new FormData();
  form.append("payload_json", JSON.stringify({ type: 4, data }));
  form.append("files[0]", new Blob([file.bytes], { type: file.type }), file.name);
  return new Response(form);
}

/**
 * /gaulois : le serveur donne la tenue du compte lié à ce Discord (`discord_gaulois`, clé de service seulement), la fonction
 * dessine le Gaulois et le montre à tout le salon. Sans compte ni Gaulois, elle dit au seul joueur où l'habiller.
 * Depuis le 17 novembre 2026, quand le site a filmé la carte du membre en paysage, c'est ce GIF qui part, et l'image
 * dessinée ici reste pour les autres (pas de pseudo public, carte pas encore filmée, site muet).
 * L'identifiant Discord vient de la commande signée par Discord, jamais d'autre chose.
 */
async function gauloisRoute(discordId: string, deps: Deps): Promise<Response> {
  // La tenue, et, en même temps, le pseudo public du membre (`discord_moi`, celle de /moi) et les fiches du site : son niveau
  // et sa flamme. Une panne de ces deux-là ne retient jamais le Gaulois : l'image part sans insigne.
  // Et les cartes en GIF du site (17 novembre 2026) : si celle du membre est filmée en paysage, elle part à la place de l'image.
  const [found, moi, fiches, cartes] = await Promise.all([
    deps.rpc("discord_gaulois", { p_discord_id: discordId }),
    deps.rpc("discord_moi", { p_discord_id: discordId }).catch(() => null),
    deps.fiches().catch(() => null),
    deps.cartes ? deps.cartes().catch(() => null) : Promise.resolve(null),
  ]);
  if (!found) return ephemeral(COMMAND_MESSAGES.down);
  if (found["ok"] !== true) {
    const error = found["error"];
    return ephemeral(error === "no_account" || error === "no_gaulois" ? GAULOIS_MESSAGES.none : COMMAND_MESSAGES.down);
  }
  const tenue = lireTenue(found["tenue"]);
  if (!tenue) return ephemeral(GAULOIS_MESSAGES.unreadable);
  // Le décor : là où la place du village met ce Gaulois, au moment de la journée à Paris (scene.ts).
  const scene = sceneDuGaulois(found, new Date(deps.nowSeconds() * 1000));
  const fiche = ficheDuMembre(moi, fiches);
  // Sa carte animée, en paysage, avec son niveau et sa flamme (`macarte.ts`) : le GIF que le site a filmé sur sa fiche.
  // Dessous, la même ligne que sous l'image fixe : l'heure du relevé de la série, et la mention d'OpenFront.
  const paysage = fiche ? cartes?.paysages.get(fiche.id) : undefined;
  if (fiche && paysage) {
    const gif = { url: carteGifUrl(SITE_URL, fiche.id, paysage, true), description: `${descriptionDeLaCarte(fiche.pseudo)} ${phrasesDesInsignes(fiche)}`.trim() };
    const boutons = [
      { label: "Habiller mon Gaulois", url: `${SITE_URL}/village` },
      { label: `Voir la fiche de ${fiche.pseudo}`, url: ficheUrl(fiche.id) },
    ];
    return json({ type: 4, data: carteMessage(gif, ligneSousLImage(fiche), boutons, COMPONENTS_V2) });
  }
  const insignes = insignesDeLaScene({ niveau: fiche?.niveau ?? null, serie: fiche?.flamme ? { victoires: fiche.flamme.victoires, doree: fiche.flamme.doree } : null });
  // Son familier, s'il en montre un (migration 20261115000800) ; un familier inconnu de ce dessin ne se montre pas.
  const familier = familierDe(found["familier"]);
  const pose = familier ? familierAPoser(familier) : null;
  // Sa bannière, s'il en montre une (migration 20261115000900) : elle prend la place du décor de son lieu. Une bannière
  // inconnue de ce dessin (le serveur en avance sur la fonction) laisse le décor du lieu.
  const banniere = banniereParId(typeof found["banniere"] === "string" ? found["banniere"] : null);
  const fond = banniere ? dessinDeLaBanniere(banniere.id) : null;
  return fileReply(gauloisMessage(tenue, scene, fiche, pose ? (familier?.nom ?? null) : null, fond ? banniere : null), {
    name: GAULOIS_FILE,
    type: "image/png",
    bytes: await pngDuGaulois(tenue, scene, insignes, pose, fond),
  });
}

/**
 * La fiche du membre qui tape /gaulois, pour ses insignes : celle de son pseudo public (`discord_moi`), seule à ce pseudo,
 * comme pour /moi. `null` : pas de pseudo public, pseudo partagé, pas de fiche, ou une panne : l'image part sans insigne.
 */
export function ficheDuMembre(moi: Record<string, unknown> | null, list: FicheList | null): Fiche | null {
  const pseudo = moi?.["ok"] === true ? moi["pseudo"] : null;
  if (typeof pseudo !== "string" || !list) return null;
  const [fiche, other] = list.fiches.filter((f) => foldName(f.pseudo) === foldName(pseudo));
  return fiche && !other && fiche.pseudo === pseudo ? fiche : null;
}

/**
 * /feu : le grand feu du village, d'après l'état du monde que publie le site (`feu.ts`), devant la place au moment de la
 * journée à Paris. Sans état lisible ni feu récent, une phrase au seul joueur qui la tape, sans image.
 */
async function feuRoute(deps: Deps): Promise<Response> {
  const monde = deps.monde ? await deps.monde() : null;
  const reponse = await reponseDuFeu(monde, new Date(deps.nowSeconds() * 1000), SITE_URL, COMMAND_MESSAGES.down);
  return reponse.image ? fileReply(reponse.message, { name: FEU_FILE, type: "image/png", bytes: reponse.png }) : ephemeral(reponse.texte);
}

/** Les commandes du robot : les propositions pendant la saisie (type 4), puis la réponse à l'envoi (type 2). */
async function robotRoute(name: string, interaction: Record<string, unknown>, data: Record<string, unknown>, deps: Deps): Promise<Response> {
  if (name === FICHE_COMMAND_NAME) return ficheRoute(interaction, data, deps);
  const typing = interaction["type"] === 4;
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId) return typing ? choicesReply([]) : ephemeral(COMMAND_MESSAGES.wrongPlace);
  if (name === MOI_COMMAND || name === GAULOIS_COMMAND || name === MACARTE_COMMAND) {
    const user = record(record(interaction["member"])?.["user"]);
    const id = user?.["id"];
    if (typing || user?.["bot"] === true || typeof id !== "string" || !/^[0-9]{17,20}$/.test(id)) return typing ? choicesReply([]) : ephemeral(COMMAND_MESSAGES.wrongPlace);
    return name === MOI_COMMAND ? moiRoute(id, deps) : name === MACARTE_COMMAND ? macarteRoute(id, deps) : gauloisRoute(id, deps);
  }
  if (name === FEU_COMMAND) return typing ? choicesReply([]) : feuRoute(deps);
  const index = await deps.commandes();
  if (typing) {
    if (!index) return choicesReply([]);
    if (name === GUIDE_COMMAND) return choicesReply(guideChoices(index, optionValue(data, GUIDE_OPTION)));
    if (name === RIVAL_COMMAND) return choicesReply(rivalChoices(index, optionValue(data, RIVAL_OPTION)));
    return choicesReply([]);
  }
  if (!index) return ephemeral(COMMAND_MESSAGES.down);
  switch (name) {
    case CLAN_COMMAND:
      return entryReply(index.clan, "Voir le classement");
    case RECORDS_COMMAND:
      return entryReply(index.records, "Voir les records");
    case CARTE_COMMAND:
      return entryReply(index.carte, "Voir la carte");
    case GUIDE_COMMAND: {
      const typed = optionValue(data, GUIDE_OPTION);
      const chapter = findChapter(index, typed);
      return chapter ? entryReply(chapter, "Rejoindre le clan") : ephemeral(COMMAND_MESSAGES.guideNone(typed));
    }
    case RIVAL_COMMAND: {
      const typed = optionValue(data, RIVAL_OPTION);
      const rival = findRival(index, typed);
      return rival ? entryReply(rival, "Comparer sur le site") : ephemeral(COMMAND_MESSAGES.rivalNone(typed));
    }
    default:
      return ephemeral(MESSAGES.unknown);
  }
}

/* ---------- Les rôles du serveur : /roles et les boutons du panneau ---------- */

/** La commande qui poste le panneau des rôles dans le salon où on la tape. `definitions.ts` la décrit ; la fonction la crée. */
export const ROLES_COMMAND = "roles";
/** Le début du numéro de chaque bouton du panneau, suivi du rôle (« roles:tournois ») ou de `ROLE_SHOW`. */
export const ROLE_BUTTON = "roles:";
/** « Mes rôles », bouton des panneaux postés avant le 27 décembre 2026 : il montre encore ses rôles au membre qui clique. */
export const ROLE_SHOW = "voir";
/** L'image du panneau, jointe au message : Discord la garde, et le panneau ne dépend plus du site. */
export const PANEL_FILE = "roles.png";
/** La même, animée (`src/lib/roles-gif.ts`) : c'est elle qui part, l'image fixe en secours. */
export const PANEL_GIF = "roles.gif";
/** Le GIF pèse près d'un mégaoctet : Discord a plus de temps pour le recevoir. */
const PANEL_TIMEOUT_MS = 25_000;
/** Ce que le journal des actions du serveur écrit à côté de chaque rôle donné ou retiré. */
export const ROLE_AUDIT_REASON = "Panneau des rôles : clic du membre";

/**
 * Les rôles que donnent et retirent les boutons du panneau, et eux seuls : leur numéro est écrit ici, côté serveur, jamais lu
 * dans le bouton ni dans un fichier du site. Numéros donnés par le pilote le 12 novembre 2026. Le nom est celui du bouton ;
 * `pixel`, l'émoji du robot sur ce bouton (`emojis.ts`), et `icone`, sa vignette ; `emoji`, l'émoji ordinaire qui le
 * remplace tant que celui du robot n'est pas déposé ; `style`, la couleur du bouton chez Discord (1 bleu, 2 gris, 3 vert,
 * 4 rouge), celle de son étendard sur le GIF ; `marge`, voir `buttonLabel`. L'image du panneau (`src/lib/roles-discord.ts`) écrit les mêmes noms
 * dans le même ordre, avec les mêmes icônes : un test le vérifie.
 */
export const PANEL_ROLES: readonly { key: string; id: string; label: string; emoji: string; pixel: string; icone: string; style: 1 | 2 | 3 | 4; marge: string }[] = [
  { key: "rassemblement", id: "1353811132766224414", label: "Rassemblement", emoji: String.fromCodePoint(0x1f4ef), pixel: "gal_role_cor", icone: "cor", style: 4, marge: "" },
  { key: "giveaway", id: "1358882521986629793", label: "Giveaway", emoji: String.fromCodePoint(0x1f381), pixel: "gal_role_cadeau", icone: "cadeau", style: 3, marge: String.fromCodePoint(0x2800, 0x2002, 0x2006) },
  { key: "tournois", id: "1516822966845968507", label: "Tournois", emoji: String.fromCodePoint(0x2694, 0xfe0f), pixel: "gal_role_epees", icone: "epees", style: 2, marge: String.fromCodePoint(0x2800, 0x2002, 0x2004) },
  { key: "membre", id: "1350921119871402166", label: "Membre GAL", emoji: String.fromCodePoint(0x1f6e1, 0xfe0f), pixel: "gal_role_bouclier", icone: "bouclier", style: 1, marge: String.fromCodePoint(0x2800) },
];
/**
 * Le nom d'un bouton, élargi des deux côtés d'espaces invisibles pour que les quatre boutons aient à peu près la largeur de
 * « Rassemblement », chacun sous son étendard (demande du pilote, 27 décembre 2026). Discord retire les espaces ordinaires
 * aux bouts d'un nom : le premier et le dernier signe sont donc le braille vide, que Discord garde. Réglé sur une
 * capture du pilote : la ligne a 600 pixels, écarts de 8 compris, et un pixel de trop envoie le dernier bouton dessous.
 * D'où des noms un peu plus étroits que « Rassemblement » (144), pour un total d'environ 595.
 */
export const buttonLabel = ({ label, marge }: { label: string; marge: string }): string => `${marge}${label}${[...marge].reverse().join("")}`;
/** Tous les émojis du panneau, déposés avant qu'il parte. */
export const PANEL_EMOJIS: readonly string[] = PANEL_ROLES.map((role) => role.pixel);
/** Le bord des cartes que voit le membre qui clique : le bleu du site, comme les tickets. */
const CARD_ACCENT = 0x0b5fff;

const SNOWFLAKE = /^[0-9]{17,20}$/;

/** Les droits de Discord dont le panneau a besoin. */
const RIGHTS = {
  administrator: 1n << 3n,
  viewChannel: 1n << 10n,
  sendMessages: 1n << 11n,
  attachFiles: 1n << 15n,
  manageRoles: 1n << 28n,
} as const;

/** Ce qu'il faut au robot dans le salon pour y poster le panneau, et le nom de chaque droit dans Discord en français. */
export const PANEL_RIGHTS: readonly { bit: bigint; label: string }[] = [
  { bit: RIGHTS.viewChannel, label: "Voir le salon" },
  { bit: RIGHTS.sendMessages, label: "Envoyer des messages" },
  { bit: RIGHTS.attachFiles, label: "Joindre des fichiers" },
];

/** Un champ de droits de Discord, écrit en chiffres ; aucun droit s'il ne l'est pas. */
export const permissionBits = (value: unknown): bigint => (typeof value === "string" && /^[0-9]{1,30}$/.test(value) ? BigInt(value) : 0n);

/** Un administrateur a tous les droits. */
const allows = (granted: bigint, bit: bigint): boolean => (granted & RIGHTS.administrator) !== 0n || (granted & bit) !== 0n;

const mention = (id: string): string => `<@&${id}>`;
const quoted = (labels: readonly string[]): string => labels.map((label) => `« ${label} »`).join(", ");

/** Un rôle changé : le titre de la carte, puis ce que fera le clic suivant. Le texte de secours dit les mêmes mots. */
const ROLE_CHANGE = {
  added: { title: (id: string): string => `Rôle ajouté : ${mention(id)}`, next: "Un second clic sur le même bouton le retire." },
  removed: { title: (id: string): string => `Rôle retiré : ${mention(id)}`, next: "Un clic sur le même bouton le redonne." },
} as const;

export const ROLE_MESSAGES = {
  wrongPlace: "Ces boutons ne servent que sur le serveur Discord du clan.",
  commandWrongPlace: "Tapez /roles dans un salon du serveur Discord du clan.",
  oldButton: "Ce bouton ne sert plus : l'encadrement peut reposter le panneau avec /roles.",
  notReady: "Les boutons des rôles ne sont pas encore branchés : l'encadrement finit leur installation.",
  added: (id: string): string => `${ROLE_CHANGE.added.title(id)}. ${ROLE_CHANGE.added.next}`,
  removed: (id: string): string => `${ROLE_CHANGE.removed.title(id)}. ${ROLE_CHANGE.removed.next}`,
  held: (ids: readonly string[]): string => (ids.length === 0 ? "Vous n'avez aucun rôle du panneau." : `Vos rôles du panneau : ${ids.map(mention).join(", ")}.`),
  noRight: (id: string): string => `Le robot n'a pas le droit de donner ${mention(id)}. Prévenez l'encadrement : il lui faut le droit « Gérer les rôles », et un rôle placé plus haut que celui-ci dans la liste des rôles.`,
  badToken: "Le robot ne peut plus donner de rôles : son jeton a changé. Prévenez l'encadrement.",
  unknownRole: "Ce rôle n'existe plus sur le serveur. Prévenez l'encadrement.",
  busy: "Discord demande d'attendre un peu : réessayez dans quelques secondes.",
  down: "Discord ne répond pas pour l'instant : réessayez dans un moment.",
  /** Discord n'a pas répondu à temps : le rôle a pu changer quand même. Recliquer tout de suite pourrait le défaire. */
  unsure: "Discord n'a pas répondu à temps : le rôle a peut-être changé. Vérifiez vos rôles sur votre profil avant de recliquer.",
  /** Le clic est arrivé après les trois secondes de Discord, qui a déjà affiché un échec : rien n'est changé. */
  late: "Le clic est arrivé trop tard : rien n'a changé. Recliquez.",
  wrongBot: "Les boutons des rôles sont mal branchés : prévenez l'encadrement.",
  notStaff: "Seul l'encadrement, avec le droit « Gérer les rôles », peut poster le panneau des rôles.",
  noToken: `Le robot n'a pas encore son jeton dans Supabase (secret ${BOT_TOKEN_SECRET}) : le panneau ne peut pas partir.`,
  otherBotToken: `Le jeton du secret ${BOT_TOKEN_SECRET} n'est pas celui de « Le Gaulois » : recollez celui de « Le Gaulois » (portail développeur, onglet Bot), puis relancez /roles.`,
  postForbidden: (code: string): string => `Discord refuse au robot de poster dans ce salon${code}, alors qu'il en a les droits : regardez si le salon n'est pas un fil fermé, ou si une permission du robot n'y est pas refusée ailleurs, puis relancez /roles.`,
  channelRights: (labels: readonly string[]): string =>
    `Il manque au robot, dans ce salon : ${quoted(labels)}. ${labels.length > 1 ? "Donnez-les-lui" : "Donnez-le-lui"} (Modifier le salon, puis Permissions), puis relancez /roles.`,
  noImage: "L'image du panneau ne se lit pas sur le site pour l'instant : relancez /roles dans un moment.",
  postToken: `Discord ne reconnaît pas le jeton du robot : recollez-le dans Supabase (secret ${BOT_TOKEN_SECRET}), puis relancez /roles.`,
  postBusy: "Discord demande d'attendre : relancez /roles dans une minute.",
  postRefused: (status: number): string => `Discord a refusé le panneau, avec le code d'erreur ${status} : rien n'est parti. Relancez /roles dans un moment ; si le refus revient, notez ce code pour le signaler.`,
  posted: "Panneau posté dans ce salon.",
  ready: "Les rôles du panneau sont prêts : essayez un bouton.",
  setupUnknown: "Le contrôle des droits du robot n'a pas pu se faire : essayez un bouton.",
  setupManage: "Attention : le robot n'a pas le droit « Gérer les rôles » sur le serveur. Donnez-lui un rôle qui l'a (Paramètres du serveur, puis Rôles) : les boutons ne donnent rien avant.",
  setupMissing: (labels: readonly string[]): string =>
    labels.length > 1
      ? `Attention : ${quoted(labels)} n'existent pas sur ce serveur, ou ne peuvent pas se donner : ces boutons ne donnent rien.`
      : `Attention : ${quoted(labels)} n'existe pas sur ce serveur, ou ne peut pas se donner : ce bouton ne donne rien.`,
  setupTooHigh: (ids: readonly string[]): string => `Attention : le plus haut rôle du robot doit passer au-dessus de ${ids.map(mention).join(", ")} dans la liste des rôles (Paramètres du serveur, puis Rôles, en le faisant glisser) : sinon ces boutons ne donnent rien.`,
};

/** Ses rôles du panneau, dans l'ordre des boutons. */
const heldIds = (held: ReadonlySet<string>): string[] => PANEL_ROLES.filter((role) => held.has(role.id)).map((role) => role.id);
const heldText = (held: ReadonlySet<string>): string => ROLE_MESSAGES.held(heldIds(held));

/** Une réponse au membre qui clique : la carte (Components V2), et le même texte en secours si Discord la refuse. */
export interface RoleReply {
  card: Record<string, unknown> | null;
  text: string;
}

/**
 * La carte d'un rôle donné ou retiré : à gauche ce qui a changé, à droite la vignette du rôle si le site la donne, puis,
 * sous un filet, ses rôles du panneau. Le bord est le bleu du site. Personne n'est mentionné.
 */
export function roleCard(title: string, detail: string, held: ReadonlySet<string>, thumbnail: { url: string; description: string } | null): Record<string, unknown> {
  const head = { type: 10, content: `**${title}**\n-# ${detail}` };
  const top = thumbnail ? { type: 9, components: [head], accessory: { type: 11, media: { url: thumbnail.url }, description: thumbnail.description } } : head;
  return {
    flags: COMPONENTS_V2,
    components: [{ type: 17, accent_color: CARD_ACCENT, components: [top, { type: 14, divider: true, spacing: 1 }, { type: 10, content: heldText(held) }] }],
    allowed_mentions: { parse: [] },
  };
}

/** La carte de « Mes rôles », sur un ancien panneau, que seul le membre voit : ses rôles du panneau, ou aucun. */
export function heldCard(held: ReadonlySet<string>): Record<string, unknown> {
  const ids = heldIds(held);
  const content = ids.length === 0 ? ROLE_MESSAGES.held(ids) : `**Vos rôles du panneau**\n${ids.map(mention).join(" ")}`;
  return { flags: COMPONENTS_V2 | EPHEMERAL, components: [{ type: 17, accent_color: CARD_ACCENT, components: [{ type: 10, content }] }], allowed_mentions: { parse: [] } };
}

/**
 * Le message du panneau : l'image en grand, jointe, puis un bouton par rôle, tous sur une ligne, chacun avec l'émoji du robot
 * s'il est déposé (`emojis`), sinon un émoji ordinaire. Pas de « Mes rôles » : la réponse à chaque clic liste déjà les rôles
 * du membre. `alt` : la description de l'image ; `file` : le nom du fichier joint, le GIF ou l'image fixe.
 */
export function panelMessage(alt: string, emojis: EmojiIds = new Map(), file: string = PANEL_FILE): Record<string, unknown> {
  return {
    flags: COMPONENTS_V2,
    components: [
      { type: 12, items: [{ media: { url: `attachment://${file}` }, description: alt }] },
      {
        type: 1,
        components: PANEL_ROLES.map((role) => ({ type: 2, style: role.style, label: buttonLabel(role), ...buttonEmoji(role.pixel, emojis, role.emoji), custom_id: `${ROLE_BUTTON}${role.key}` })),
      },
    ],
    attachments: [{ id: 0, filename: file, description: alt }],
    allowed_mentions: { parse: [] },
  };
}

export interface RoleSetup {
  /** Le robot a « Gérer les rôles » sur le serveur. */
  manageRoles: boolean;
  /** Les rôles du panneau placés à la hauteur du plus haut rôle du robot, ou au-dessus : il ne peut pas les donner. */
  tooHigh: string[];
  /** Les rôles du panneau absents du serveur, ou tenus par une intégration : personne ne peut les donner. */
  missing: string[];
}

/**
 * Ce que Discord laisse faire au robot avec les rôles du panneau, d'après les rôles du serveur et les siens : il lui faut
 * « Gérer les rôles », et un rôle placé plus haut que chacun d'eux. `null` : une liste illisible.
 */
export function roleSetup(guildRoles: unknown, botRoles: unknown, guildId: string): RoleSetup | null {
  if (!Array.isArray(guildRoles) || !Array.isArray(botRoles)) return null;
  const roles = new Map<string, { position: number; permissions: bigint; managed: boolean }>();
  for (const item of guildRoles) {
    const role = record(item);
    const id = role?.["id"];
    const position = role?.["position"];
    if (typeof id === "string" && typeof position === "number") roles.set(id, { position, permissions: permissionBits(role?.["permissions"]), managed: role?.["managed"] === true });
  }
  let granted = roles.get(guildId)?.permissions ?? 0n;
  let top = 0;
  for (const id of botRoles) {
    const role = typeof id === "string" ? roles.get(id) : undefined;
    if (!role) continue;
    granted |= role.permissions;
    top = Math.max(top, role.position);
  }
  const tooHigh: string[] = [];
  const missing: string[] = [];
  for (const wanted of PANEL_ROLES) {
    const role = roles.get(wanted.id);
    if (!role || role.managed) missing.push(wanted.id);
    else if (role.position >= top) tooHigh.push(wanted.id);
  }
  return { manageRoles: allows(granted, RIGHTS.manageRoles), tooHigh, missing };
}

/** Ce que la réponse à /roles ajoute sous « Panneau posté » : ce qui empêcherait encore les boutons de marcher. */
export function setupLines(setup: RoleSetup | null): string[] {
  if (!setup) return [ROLE_MESSAGES.setupUnknown];
  const lines: string[] = [];
  if (!setup.manageRoles) lines.push(ROLE_MESSAGES.setupManage);
  const missing = PANEL_ROLES.filter((role) => setup.missing.includes(role.id)).map((role) => role.label);
  if (missing.length > 0) lines.push(ROLE_MESSAGES.setupMissing(missing));
  if (setup.tooHigh.length > 0) lines.push(ROLE_MESSAGES.setupTooHigh(setup.tooHigh));
  return lines.length > 0 ? lines : [ROLE_MESSAGES.ready];
}

const discordCode = (reply: DiscordReply): unknown => record(reply.body)?.["code"];

/**
 * Ce que dit au membre un clic que Discord a refusé. 50013 : droit manquant, ou rôle plus haut que celui du robot. Sans
 * réponse à temps, Discord a pu changer le rôle quand même : la phrase le dit, pour qu'un nouveau clic ne le défasse pas.
 */
function clickRefusal(reply: DiscordReply | null, roleId: string): string {
  if (!reply) return ROLE_MESSAGES.unsure;
  if (reply.status === 401) return ROLE_MESSAGES.badToken;
  if (reply.status === 403) return ROLE_MESSAGES.noRight(roleId);
  if (reply.status === 404 && discordCode(reply) === 10011) return ROLE_MESSAGES.unknownRole;
  if (reply.status === 429) return ROLE_MESSAGES.busy;
  return ROLE_MESSAGES.down;
}

/**
 * Ce que dit à l'encadrement un panneau que Discord a refusé. `rightsShown` : Discord a joint à la commande les droits du
 * robot dans le salon, et les trois y étaient ; un refus vient alors d'ailleurs, et la réponse ne les redemande pas.
 */
function postRefusal(reply: DiscordReply | null, rightsShown: boolean): string {
  if (!reply) return ROLE_MESSAGES.down;
  if (reply.status === 401) return ROLE_MESSAGES.postToken;
  if (reply.status === 403) {
    const code = discordCode(reply);
    return rightsShown ? ROLE_MESSAGES.postForbidden(typeof code === "number" ? ` (code d'erreur ${code})` : "") : ROLE_MESSAGES.channelRights(PANEL_RIGHTS.map((right) => right.label));
  }
  if (reply.status === 429) return ROLE_MESSAGES.postBusy;
  return ROLE_MESSAGES.postRefused(reply.status);
}

/** Une seconde avant de réessayer de remplacer la réponse d'attente : le temps que Discord ait noté cette réponse. */
const REPLACE_RETRY_MS = 1000;

/**
 * Remplace la réponse d'attente d'une interaction par `text`, que seule la personne qui a cliqué ou tapé la commande voit.
 * Le jeton de l'interaction suffit, pas celui du robot. La tâche part avant que Discord ait reçu la réponse d'attente :
 * s'il ne la connaît pas encore (404), ne répond pas, ou tombe en panne, une seconde tentative part une seconde plus tard.
 * `label` commence la ligne du journal si Discord refuse encore.
 */
async function replaceWaiting(applicationId: string, token: string, reply: RoleReply, label: string, deps: Deps): Promise<void> {
  const path = `/webhooks/${applicationId}/${encodeURIComponent(token)}/messages/@original`;
  const plain = { body: { content: reply.text, allowed_mentions: { parse: [] } } };
  const call = reply.card ? { body: reply.card } : plain;
  let edited = await deps.webhook("PATCH", path, call);
  if (!edited || edited.status === 404 || edited.status >= 500) {
    await deps.sleep(REPLACE_RETRY_MS);
    edited = await deps.webhook("PATCH", path, call);
  }
  // Une carte refusée (si Discord ne laisse pas une réponse d'attente devenir une carte) : le même texte, en clair.
  if (reply.card && edited?.status === 400) edited = await deps.webhook("PATCH", path, plain);
  if (!edited || edited.status >= 300) deps.log(`${label} : la réponse d'attente n'a pas pu être remplacée`);
}

/**
 * Discord donne trois secondes pour répondre, envoi compris ; l'heure signée de l'interaction, à la seconde, dit quand il l'a
 * envoyée. À quatre secondes ou plus, il a déjà affiché un échec : mieux vaut ne rien changer qu'un rôle changé en silence.
 */
const LATE_SECONDS = 4;
const tooLate = (sentAt: number, deps: Deps): boolean => deps.nowSeconds() - sentAt >= LATE_SECONDS;

/**
 * Le rôle donné ou retiré, et la phrase qui le dit. Il l'a : le robot le retire ; il ne l'a pas : le robot le donne. Deux
 * clics trop rapprochés voient les mêmes rôles et demandent la même chose : rien ne se croise. Si Discord demande d'attendre
 * quelques secondes, l'appel repart une fois (`deps.discord`).
 */
async function toggleRole(role: (typeof PANEL_ROLES)[number], userId: string, held: Set<string>, deps: Deps): Promise<RoleReply> {
  const had = held.has(role.id);
  const reply = await deps.discord(had ? "DELETE" : "PUT", `/guilds/${deps.guildId}/members/${userId}/roles/${role.id}`, { reason: ROLE_AUDIT_REASON });
  if (reply && reply.status >= 200 && reply.status < 300) {
    if (had) held.delete(role.id);
    else held.add(role.id);
    const change = had ? ROLE_CHANGE.removed : ROLE_CHANGE.added;
    const text = `${had ? ROLE_MESSAGES.removed(role.id) : ROLE_MESSAGES.added(role.id)}\n${heldText(held)}`;
    // La vignette du rôle, si l'index du site la donne : sinon, la carte part sans elle.
    const url = vignetteUrl(await deps.commandes(), role.icone, SITE_URL);
    return { card: roleCard(change.title(role.id), change.next, held, url ? { url, description: `L'icône de ${role.label}` } : null), text };
  }
  const code = reply ? discordCode(reply) : null;
  deps.log(`bouton ${role.key} : ${reply ? `${reply.status}${typeof code === "number" ? ` (code ${code})` : ""}` : "Discord ne répond pas"}`);
  return { card: null, text: clickRefusal(reply, role.id) };
}

/**
 * Un clic sur un bouton du panneau. Le membre et ses rôles viennent de l'interaction signée par Discord ; le rôle, de la
 * liste écrite ici. « Mes rôles » répond tout de suite. Un rôle à changer demande Discord, qui peut tarder au-delà des trois
 * secondes qu'il laisse, démarrage de la fonction compris : la fonction répond d'abord « en cours », à lui seul, puis
 * remplace cette réponse par le résultat. Sans cela, un rôle pourrait changer pendant que Discord affiche un échec. Le jeton
 * gardé dans Supabase doit être celui de l'application qui a posté le panneau : le numéro de son robot est celui de
 * l'application. `sentAt` : l'heure signée de l'interaction.
 */
async function roleButton(interaction: Record<string, unknown>, customId: string, sentAt: number, deps: Deps): Promise<Response> {
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId) return ephemeral(ROLE_MESSAGES.wrongPlace);
  const member = record(interaction["member"]);
  const user = record(member?.["user"]);
  const userId = user?.["id"];
  if (!member || user?.["bot"] === true || typeof userId !== "string" || !SNOWFLAKE.test(userId)) return ephemeral(ROLE_MESSAGES.wrongPlace);
  const list = member["roles"];
  const held = new Set(Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : []);
  const key = customId.slice(ROLE_BUTTON.length);
  if (key === ROLE_SHOW) return json({ type: 4, data: heldCard(held) });
  const role = PANEL_ROLES.find((r) => r.key === key);
  if (!role) return ephemeral(ROLE_MESSAGES.oldButton);
  if (deps.botId === "") return ephemeral(ROLE_MESSAGES.notReady);
  const applicationId = interaction["application_id"];
  const token = interaction["token"];
  if (typeof applicationId !== "string" || !SNOWFLAKE.test(applicationId) || typeof token !== "string" || token === "") return ephemeral(ROLE_MESSAGES.wrongPlace);
  if (deps.botId !== applicationId) {
    deps.log("bouton : le jeton du secret n'est pas celui de cette application");
    return ephemeral(ROLE_MESSAGES.wrongBot);
  }
  if (tooLate(sentAt, deps)) return ephemeral(ROLE_MESSAGES.late);
  deps.background(toggleRole(role, userId, held, deps).then((reply) => replaceWaiting(applicationId, token, reply, `bouton ${role.key}`, deps)));
  return json({ type: 5, data: { flags: EPHEMERAL } });
}

/**
 * Le panneau posté par le robot dans le salon, l'image jointe ; en même temps, le contrôle de ses droits sur les rôles. La
 * réponse pour l'encadrement : posté ou non, et ce qui manque encore. Ne lève jamais d'erreur.
 */
async function postPanel(guildId: string, channelId: string, rightsShown: boolean, deps: Deps): Promise<string> {
  try {
    const index = await deps.commandes();
    const panel = index?.roles ?? null;
    // Le GIF d'abord ; l'image fixe s'il ne se lit pas, ou si Discord le refuse.
    const gif = panel?.gif ? await deps.siteImage(panel.gif) : null;
    const image = panel && !gif ? await deps.siteImage(panel.image) : null;
    const animated = gif ? { name: PANEL_GIF, type: "image/gif", bytes: gif } : null;
    const still = image ? { name: PANEL_FILE, type: "image/png", bytes: image } : null;
    const file = animated ?? still;
    if (!panel || !file) return ROLE_MESSAGES.noImage;
    // Les émojis du robot, déposés chez Discord la première fois : sans eux, les boutons gardent leurs émojis ordinaires.
    const emojis = await ensureEmojis(PANEL_EMOJIS, index, deps);
    const describe = (name: string): string => (name === PANEL_GIF ? (panel.altGif ?? panel.alt) : panel.alt);
    let used = emojis;
    const postPanelWith = (ids: EmojiIds, joined = file) => deps.discord("POST", `/channels/${channelId}/messages`, { body: panelMessage(describe(joined.name), ids, joined.name), files: [joined], timeoutMs: PANEL_TIMEOUT_MS });
    const [roles, me, first] = await Promise.all([deps.discord("GET", `/guilds/${guildId}/roles`), deps.discord("GET", `/guilds/${guildId}/members/${deps.botId}`), postPanelWith(emojis)]);
    let posted = first;
    // Refusé avec les émojis du robot (400) : le panneau repart avec les émojis ordinaires.
    if (posted?.status === 400 && PANEL_EMOJIS.some((name) => emojis.has(name))) {
      deps.log("panneau des rôles : refusé avec les émojis du robot (400), reposté sans");
      used = new Map();
      posted = await postPanelWith(used);
    }
    // Le GIF refusé, ou trop lourd pour ce serveur : l'image fixe le remplace.
    if (animated && (posted?.status === 400 || posted?.status === 413)) {
      deps.log(`panneau des rôles : GIF refusé (${posted.status}), image fixe à la place`);
      const bytes = await deps.siteImage(panel.image);
      if (bytes) posted = await postPanelWith(used, { name: PANEL_FILE, type: "image/png", bytes });
    }
    if (!posted || posted.status < 200 || posted.status >= 300) {
      const code = posted ? discordCode(posted) : null;
      deps.log(`panneau des rôles : ${posted ? `${posted.status}${typeof code === "number" ? ` (code ${code})` : ""}` : "Discord ne répond pas"}`);
      return postRefusal(posted, rightsShown);
    }
    const setup = roles?.status === 200 && me?.status === 200 ? roleSetup(roles.body, record(me.body)?.["roles"], guildId) : null;
    return [ROLE_MESSAGES.posted, ...setupLines(setup)].join("\n");
  } catch (e) {
    deps.log(`panneau des rôles : ${e instanceof Error ? e.message : String(e)}`);
    return ROLE_MESSAGES.down;
  }
}

/**
 * /roles : le panneau, dans le salon où la commande est tapée, par qui peut gérer les rôles (Discord la cache aux autres, et la
 * fonction le vérifie). Rien ne part s'il manque au robot un droit dans le salon : Discord les joint à la commande. Le
 * panneau et le contrôle prennent plus que les trois secondes de Discord : la fonction répond d'abord « en cours », puis
 * remplace cette réponse. Le jeton gardé dans Supabase doit être celui de cette application : sinon le panneau serait
 * posté par un autre robot, et ses clics iraient à cet autre robot. `sentAt` : l'heure signée de l'interaction.
 */
async function rolesCommand(interaction: Record<string, unknown>, sentAt: number, deps: Deps): Promise<Response> {
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId) return ephemeral(ROLE_MESSAGES.commandWrongPlace);
  const member = record(interaction["member"]);
  if (!member || !allows(permissionBits(member["permissions"]), RIGHTS.manageRoles)) return ephemeral(ROLE_MESSAGES.notStaff);
  const channelId = interaction["channel_id"] ?? record(interaction["channel"])?.["id"];
  const applicationId = interaction["application_id"];
  const token = interaction["token"];
  if (typeof channelId !== "string" || !SNOWFLAKE.test(channelId) || typeof applicationId !== "string" || !SNOWFLAKE.test(applicationId) || typeof token !== "string" || token === "") {
    return ephemeral(ROLE_MESSAGES.commandWrongPlace);
  }
  if (deps.botId === "") return ephemeral(ROLE_MESSAGES.noToken);
  if (deps.botId !== applicationId) return ephemeral(ROLE_MESSAGES.otherBotToken);
  const rightsShown = typeof interaction["app_permissions"] === "string";
  if (rightsShown) {
    const granted = permissionBits(interaction["app_permissions"]);
    const missing = PANEL_RIGHTS.filter((right) => !allows(granted, right.bit)).map((right) => right.label);
    if (missing.length > 0) return ephemeral(ROLE_MESSAGES.channelRights(missing));
  }
  // Discord a déjà affiché un échec : un panneau posté maintenant serait relancé, et posté deux fois.
  if (tooLate(sentAt, deps)) return ephemeral(ROLE_MESSAGES.late);
  deps.background(postPanel(deps.guildId, channelId, rightsShown, deps).then((text) => replaceWaiting(applicationId, token, { card: null, text }, "panneau des rôles", deps)));
  return json({ type: 5, data: { flags: EPHEMERAL } });
}

async function discordRoute(req: Request, deps: Deps): Promise<Response> {
  const body = await req.text();
  const timestamp = req.headers.get("x-signature-timestamp") ?? "";
  const signature = req.headers.get("x-signature-ed25519") ?? "";
  if (deps.publicKey === "" || !(await verifyDiscordSignature(deps.publicKey, signature, timestamp, body))) {
    return new Response("Signature invalide.", { status: 401 });
  }
  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(deps.nowSeconds() - sentAt) > MAX_SKEW_SECONDS) {
    return new Response("Signature trop ancienne.", { status: 401 });
  }
  let interaction: Record<string, unknown> | null;
  try {
    interaction = record(JSON.parse(body));
  } catch {
    interaction = null;
  }
  if (!interaction) return new Response("Requête illisible.", { status: 400 });
  // Discord vérifie l'adresse avant de l'accepter : il attend la même réponse à son « ping ».
  if (interaction["type"] === 1) return json({ type: 1 });
  const data = record(interaction["data"]);
  const name = data?.["name"];
  // Un clic sur un bouton (3) ou l'envoi d'une fenêtre (5) d'un message de l'application, reconnu au début de son numéro.
  if (interaction["type"] === 3 || interaction["type"] === 5) {
    const customId = data?.["custom_id"];
    if (interaction["type"] === 3 && typeof customId === "string" && customId.startsWith(ROLE_BUTTON)) return roleButton(interaction, customId, sentAt, deps);
    if (interaction["type"] === 3 && typeof customId === "string" && customId.startsWith(BOOSTERS_PREFIX)) return boostersInteraction(interaction, sentAt, deps);
    if (typeof customId === "string" && customId.startsWith(TICKET_PREFIX)) return ticketInteraction(interaction, deps);
    if (typeof customId === "string" && customId.startsWith(CONCOURS_PREFIX)) return concoursInteraction(interaction, deps);
    if (interaction["type"] === 3 && typeof customId === "string" && customId.startsWith(MARCHE_PREFIX)) return marcheInteraction(interaction, customId, sentAt, deps);
    if (interaction["type"] === 3 && typeof customId === "string" && customId.startsWith(BILAN_PREFIX)) return bilanInteraction(interaction, customId, deps);
    if (interaction["type"] === 3 && typeof customId === "string" && customId.startsWith(RANGER_PREFIX)) return rangerInteraction(interaction, customId, deps);
    if (typeof customId === "string" && customId.startsWith(SUIVI_PREFIX)) return suiviInteraction(interaction, customId, sentAt, deps);
    return ephemeral(MESSAGES.unknown);
  }
  if (interaction["type"] === 2 && name === ROLES_COMMAND) return rolesCommand(interaction, sentAt, deps);
  if (interaction["type"] === 2 && name === BOOSTERS_COMMAND_NAME) return boostersCommand(interaction, sentAt, deps);
  if (interaction["type"] === 2 && name === BILAN_COMMAND_NAME) return bilanCommand(interaction, deps);
  if (interaction["type"] === 2 && name === RANGER_COMMAND_NAME) return rangerCommand(interaction, deps);
  if (interaction["type"] === 2 && name === TICKETS_COMMAND_NAME) return ticketsCommand(interaction, deps);
  if ((interaction["type"] === 2 || interaction["type"] === 4) && name === CONCOURS_COMMAND_NAME) return concoursCommand(interaction, deps);
  // Le coffre du druide est arrêté : une de ses commandes, tapée avant que Discord l'ait retirée, reçoit cette réponse.
  if (interaction["type"] === 2 && typeof name === "string" && (RETIRED_COMMANDS as readonly string[]).includes(name)) return ephemeral(MESSAGES.retired);
  if (data && typeof name === "string" && ROBOT_COMMANDS.has(name) && (interaction["type"] === 2 || interaction["type"] === 4)) return robotRoute(name, interaction, data, deps);
  if (interaction["type"] !== 2 || name !== COMMAND_NAME) return ephemeral(MESSAGES.unknown);

  const user = record(record(interaction["member"])?.["user"]);
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId || !user) return ephemeral(MESSAGES.wrongPlace);
  const id = user["id"];
  const username = user["username"];
  const interactionId = interaction["id"];
  if (user["bot"] === true || typeof id !== "string" || typeof username !== "string" || typeof interactionId !== "string") {
    return ephemeral(MESSAGES.failed);
  }

  const code = newCode(deps.randomBytes);
  const result = await deps.rpc("discord_code_issue", {
    p_code_hash: await sha256Hex(code),
    p_discord_id: id,
    p_discord_name: username,
    p_interaction_id: interactionId,
  });
  if (!result) return ephemeral(MESSAGES.down);
  if (result["ok"] !== true) {
    deps.log(`code refusé : ${String(result["error"])}`);
    return ephemeral(result["error"] === "too_many_codes" ? MESSAGES.tooMany : MESSAGES.failed);
  }
  const parsed = Date.parse(String(result["expires_at"]));
  const expiresAt = Number.isFinite(parsed) ? Math.floor(parsed / 1000) : deps.nowSeconds() + 300;
  return ephemeral(codeMessage(code, expiresAt));
}

const refuse = (status: number, error: string): Response => json({ ok: false, error }, status, CORS);

async function sessionRoute(req: Request, deps: Deps): Promise<Response> {
  let payload: Record<string, unknown> | null;
  try {
    payload = record(await req.json());
  } catch {
    payload = null;
  }
  const typed = payload?.["code"];
  const code = typeof typed === "string" && typed.length <= 32 ? normalizeCode(typed) : null;
  if (!code) return refuse(400, "code_format");

  const redeemed = await deps.rpc("discord_code_redeem", { p_code_hash: await sha256Hex(code) });
  if (!redeemed) return refuse(503, "code_unavailable");
  if (redeemed["ok"] !== true) {
    return redeemed["error"] === "code_busy" ? refuse(429, "code_busy") : refuse(400, "code_invalid");
  }
  const discordId = redeemed["discord_id"];
  const discordName = redeemed["discord_name"];
  const foundId = redeemed["user_id"];
  const foundEmail = redeemed["email"];
  if (typeof discordId !== "string" || typeof discordName !== "string") return refuse(503, "code_unavailable");

  let userId: string;
  let email: string;
  if (typeof foundId === "string" && typeof foundEmail === "string") {
    // Ce Discord a déjà son compte, ouvert avec Discord ou avec un code.
    userId = foundId;
    email = foundEmail;
  } else if (foundId === null) {
    // Un nouveau joueur : son compte, marqué de son identifiant Discord, puis cet identifiant dans ses liens.
    email = codeAccountEmail(discordId, deps.randomBytes);
    const created = await deps.createUser(email, discordId);
    if (created === null) return refuse(503, "code_unavailable");
    userId = created;
    const attached = await deps.rpc("discord_code_attach", { p_user: created, p_discord_id: discordId, p_discord_name: discordName });
    if (attached?.["ok"] !== true) {
      await deps.deleteUser(created);
      // Ce Discord a eu un compte entre-temps, par un autre code : celui tout juste créé s'efface, la session ouvre l'autre.
      const otherId = attached?.["user_id"];
      const otherEmail = attached?.["email"];
      if (attached?.["error"] !== "discord_taken" || typeof otherId !== "string" || typeof otherEmail !== "string") return refuse(503, "code_unavailable");
      userId = otherId;
      email = otherEmail;
    }
  } else {
    return refuse(503, "code_unavailable");
  }

  // Le lien ouvre le compte attendu, et aucun autre : Supabase le retrouve par son adresse, la fonction vérifie son numéro.
  const link = await deps.magicLink(email);
  if (link === null) return refuse(503, "code_unavailable");
  if (link.userId !== userId) {
    deps.log("le lien de session vise un autre compte : refusé");
    return refuse(503, "code_unavailable");
  }
  return json({ ok: true, token_hash: link.tokenHash }, 200, CORS);
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (path.endsWith("/etat") && req.method === "GET") {
    const discord = deps.publicKey !== "" && deps.guildId !== "";
    // Une empreinte mal formée : la fonction SQL la refuse avant d'écrire quoi que ce soit. Sa réponse prouve à la fois la
    // clé de service et la migration installée.
    const probe = deps.serviceReady ? await deps.rpc("discord_code_redeem", { p_code_hash: "etat" }) : null;
    const service = probe?.["error"] === "invalid_request";
    const fiches = (await deps.fiches()) !== null;
    const commandes = (await deps.commandes()) !== null;
    // De même pour /moi : un identifiant mal formé, refusé sans rien lire, prouve que discord_moi est installée.
    const moi = deps.serviceReady ? (await deps.rpc("discord_moi", { p_discord_id: "etat" }))?.["error"] === "invalid_request" : false;
    // De même pour /gaulois : la migration du village est installée.
    const gaulois = deps.serviceReady ? (await deps.rpc("discord_gaulois", { p_discord_id: "etat" }))?.["error"] === "invalid_request" : false;
    // Le jeton du robot, posé et accepté par Discord : les tickets en ont besoin.
    const robot = await deps.botAccepted();
    // Les concours : un serveur mal formé, refusé sans rien lire, prouve que leur migration est installée.
    const concours = deps.serviceReady ? (await deps.rpc("concours_liste", { p_guild: "etat", p_filtre: null }))?.["error"] === "invalid_request" : false;
    // De même pour les boosters sur Discord : leur migration est installée.
    const boosters = deps.serviceReady ? (await deps.rpc("discord_mes_boosters", { p_discord_id: "etat" }))?.["error"] === "invalid_request" : false;
    // Les commandes du serveur Discord, comparées à celles du code : juste après une mise en ligne, cette page attend la fin
    // de la comparaison, quinze secondes au plus (elle continue en tâche de fond), et dit si elles sont à jour.
    const inscription = deps.commandSync ? await Promise.race([deps.commandSync(), deps.sleep(ETAT_SYNC_WAIT_MS).then(() => false)]) : false;
    // /feu : l'état du monde du village se lit sur le site et a la forme attendue.
    const feu = deps.monde ? (await deps.monde()) !== null : false;
    // L'achat au marché : sa migration est installée.
    const marche = deps.serviceReady ? (await deps.rpc("discord_offre", { p_discord_id: "etat", p_id: 0 }))?.["error"] === "sans_compte" : false;
    // « Mettre en avant » : sa migration est installée.
    const une = deps.serviceReady ? (await deps.rpc("discord_une", { p_discord_id: "etat", p_id: 0 }))?.["error"] === "sans_compte" : false;
    // Le suivi des joueurs : sa migration est installée.
    const suivi = deps.serviceReady ? (await deps.rpc("suivi_voir", { p_id: 0 }))?.["error"] === "inconnu" : false;
    // Les vocaux : un relevé vide de sens, refusé sans rien écrire, prouve que leur migration est installée.
    const vocaux = deps.serviceReady ? (await deps.rpc("vocaux_noter", { p_salons: null, p_en_ligne: null }))?.["error"] === "invalid_request" : false;
    // La Direction : de même.
    const direction = deps.serviceReady ? (await deps.rpc("direction_noter", { p_serveur: null, p_liens: null, p_ouverts: null, p_corriges: null }))?.["error"] === "invalid_request" : false;
    return json({ ok: true, discord, service, signature: await signatureWorks(), fiches, commandes, moi, gaulois, robot, concours, boosters, inscription, feu, marche, une, suivi, vocaux, direction }, 200, CORS);
  }
  if (req.method === "GET" || req.method === "HEAD") {
    const billet = await concoursImage(path, req.method === "HEAD", deps);
    if (billet) return billet;
  }
  if (req.method !== "POST") return new Response("Méthode refusée.", { status: 405 });
  if (path.endsWith(RAPPELS_TIC)) return rappelsTic(deps);
  if (path.endsWith("/concours/tic")) return concoursTic(deps);
  if (path.endsWith("/marche/annonce")) return marcheAnnonce(req, deps);
  if (path.endsWith("/marche/tic")) return marcheTic(deps);
  if (path.endsWith(VOCAUX_TIC)) return vocauxTic(deps);
  if (path.endsWith(DIRECTION_TIC)) return directionTic(deps);
  if (path.endsWith("/suivi/dossier")) return suiviDossier(req, deps);
  if (path.endsWith("/suivi/bilan")) return suiviBilan(req, deps);
  if (path.endsWith("/discord")) return discordRoute(req, deps);
  if (path.endsWith("/session")) return sessionRoute(req, deps);
  return new Response("Adresse inconnue.", { status: 404 });
}

/* ---------- Le vrai monde ---------- */

type Env = { get(name: string): string | undefined };

/** La clé de service : la nouvelle (`SUPABASE_SECRET_KEYS`, clé « default »), sinon l'ancienne. */
function serviceKey(env: Env): string {
  try {
    const keys = record(JSON.parse(env.get("SUPABASE_SECRET_KEYS") ?? "{}"));
    const key = keys?.["default"];
    if (typeof key === "string" && key !== "") return key;
  } catch {
    // Illisible : l'ancienne clé, plus bas.
  }
  return env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

/** Ce que la fonction retient d'un fichier du site : sa dernière lecture réussie et son dernier échec. */
interface Kept {
  value: unknown;
  /** L'heure de la dernière lecture réussie. */
  at: number;
  /** L'heure du dernier échec, ou `null`. */
  failedAt: number | null;
}
/** Par moyen de lecture (le `fetch` du moteur en vrai, un faux dans chaque test), puis par adresse. */
const keptFiles = new WeakMap<typeof fetch, Map<string, Kept>>();
/** La dernière réponse de Discord sur le jeton du robot, par moyen de lecture : une fonction neuve sert chaque requête. */
const botChecks = new WeakMap<typeof fetch, { at: number; ok: boolean }>();
/** La dernière comparaison des commandes du serveur avec celles du code, de même par moyen de lecture (`inscription.ts`). */
const commandSyncs = new WeakMap<typeof fetch, SyncState>();

/**
 * Un fichier du site, les fiches ou l'index des commandes : gardé cinq minutes ; si le site ne répond plus, la dernière
 * lecture de moins de deux heures. Après un échec, rien n'est redemandé pendant trente secondes. `label` commence les lignes
 * du journal.
 */
async function readSiteFile<T>(fetcher: typeof fetch, url: string, parse: (value: unknown) => T | null, label: string, log: (message: string) => void): Promise<T | null> {
  const now = Date.now();
  let byUrl = keptFiles.get(fetcher);
  if (!byUrl) {
    byUrl = new Map();
    keptFiles.set(fetcher, byUrl);
  }
  const kept = byUrl.get(url) ?? { value: null, at: 0, failedAt: null };
  if (kept.value !== null && now - kept.at < FICHES_FRESH_MS) return kept.value as T;
  const lastGood = kept.value !== null && now - kept.at < FICHES_STALE_MS ? (kept.value as T) : null;
  if (kept.failedAt !== null && now - kept.failedAt < FICHES_RETRY_MS) return lastGood;
  try {
    const res = await fetcher(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(FICHES_TIMEOUT_MS) });
    if (!res.ok) {
      log(`${label} : ${res.status}`);
    } else {
      // Le délai court aussi pendant la lecture du corps : dépassé, il tombe dans le `catch`, comme un site injoignable.
      const value = parse(await res.json());
      if (value !== null) {
        byUrl.set(url, { value, at: now, failedAt: null });
        return value;
      }
      log(`${label} : fichier illisible`);
    }
  } catch (e) {
    log(e instanceof SyntaxError ? `${label} : fichier illisible` : `${label} injoignables : ${e instanceof Error ? e.message : String(e)}`);
  }
  byUrl.set(url, { ...kept, failedAt: now });
  return lastGood;
}

/** Les images des panneaux : quelques centaines de kilo-octets, moins de quatre mégaoctets pour le GIF des boosters. */
const MAX_PANEL_BYTES = 5_000_000;
/** Le temps laissé au site pour donner l'image : /roles a déjà répondu « en cours », rien ne presse. */
const SITE_IMAGE_TIMEOUT_MS = 8000;

/** Une image du site (le panneau des rôles, le fond d'un billet de la tombola) : un PNG, un GIF si l'adresse le dit, ou `null`, et la raison au journal. */
async function readSiteImage(fetcher: typeof fetch, path: string, log: (message: string) => void): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!sitePath(path)) return null;
  try {
    const res = await fetcher(`${SITE_URL}${path}`, { signal: AbortSignal.timeout(SITE_IMAGE_TIMEOUT_MS) });
    if (!res.ok) {
      log(`image ${path} : ${res.status}`);
      return null;
    }
    const type = res.headers.get("content-type") ?? "";
    const attendu = /\.gif(\?|$)/.test(path) ? "gif" : "png";
    if (!type.startsWith(`image/${attendu}`)) {
      log(`image ${path} : pas un ${attendu.toUpperCase()} (${type.split(";")[0] || "type inconnu"})`);
      return null;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_PANEL_BYTES) {
      log(`image ${path} : ${bytes.length} octets, hors des limites`);
      return null;
    }
    return bytes;
  } catch (e) {
    log(`image ${path} injoignable : ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** Un PNG joint à un message du robot, ou `null`. L'adresse porte une signature : elle ne va pas au journal. */
async function readDiscordFile(fetcher: typeof fetch, adresse: string, log: (message: string) => void): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const url = new URL(adresse);
    if (url.protocol !== "https:" || !["cdn.discordapp.com", "media.discordapp.net"].includes(url.host)) return null;
    const res = await fetcher(url.href, { redirect: "error", signal: AbortSignal.timeout(SITE_IMAGE_TIMEOUT_MS) });
    const bytes = res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
    const png = bytes !== null && bytes.length <= MAX_PANEL_BYTES && [0x89, 0x50, 0x4e, 0x47].every((o, i) => bytes[i] === o);
    if (!png) log(`image jointe à un message : illisible (${res.status})`);
    return png ? bytes : null;
  } catch (e) {
    log(`image jointe à un message injoignable : ${e instanceof Error ? e.name : "erreur"}`);
    return null;
  }
}

/**
 * La lecture des images du site, une par moyen de lecture : `liveDeps` sert chaque requête, et les concours gardent les fonds
 * des billets sous cette fonction (concours.ts, `fondDe`). Une fonction neuve à chaque requête ne les retrouverait jamais.
 */
const siteImages = new WeakMap<typeof fetch, Deps["siteImage"]>();
function siteImageDe(fetcher: typeof fetch, log: (message: string) => void): Deps["siteImage"] {
  let lire = siteImages.get(fetcher);
  if (!lire) {
    lire = (path) => readSiteImage(fetcher, path, log);
    siteImages.set(fetcher, lire);
  }
  return lire;
}

/** Les paysages des images du robot, gardés par l'instance : 50 Ko à lire chacun, toujours les mêmes. */
const paysages = new WeakMap<typeof fetch, Map<NomDePaysage, Paysage>>();
async function lireLePaysage(fetcher: typeof fetch, nom: NomDePaysage, log: (message: string) => void): Promise<Paysage | null> {
  let gardes = paysages.get(fetcher);
  if (!gardes) paysages.set(fetcher, (gardes = new Map()));
  const connu = gardes.get(nom);
  if (connu) return connu;
  try {
    const res = await fetcher(`${SITE_URL}/salons/${nom}.bin`, { signal: AbortSignal.timeout(SITE_IMAGE_TIMEOUT_MS) });
    if (!res.ok) {
      log(`paysage ${nom} : ${res.status}`);
      return null;
    }
    const paysage = lirePaysage(new Uint8Array(await res.arrayBuffer()));
    gardes.set(nom, paysage);
    return paysage;
  } catch (e) {
    log(`paysage ${nom} : ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

export function liveDeps(env: Env, fetcher: typeof fetch = fetch): Deps {
  const url = (env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  const key = serviceKey(env);
  const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
  const log = (message: string): void => console.log(`code-discord : ${message}`);
  const botToken = (env.get(BOT_TOKEN_SECRET) ?? "").trim();
  const botId = botIdOf(botToken);
  const applicationId = (env.get("DISCORD_APPLICATION_ID") ?? "").trim() || GAL_APPLICATION_ID;
  const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  /** Un appel à l'API de Discord ; `auth` : l'en-tête du jeton du robot, ou `null` pour le webhook d'une interaction. */
  async function discordCall(method: string, path: string, call: DiscordCall, auth: string | null): Promise<DiscordReply | null> {
    const callHeaders: Record<string, string> = { "user-agent": DISCORD_USER_AGENT };
    const files = call.files ?? [];
    if (auth !== null) callHeaders["authorization"] = auth;
    // Avec des fichiers joints, `fetch` écrit lui-même le type de contenu, avec la frontière entre les parties.
    if (call.body !== undefined && files.length === 0) callHeaders["content-type"] = "application/json";
    if (call.reason) callHeaders["x-audit-log-reason"] = encodeURIComponent(call.reason.slice(0, 512));
    const payload = (): BodyInit | undefined => {
      if (files.length === 0) return call.body === undefined ? undefined : JSON.stringify(call.body);
      const form = new FormData();
      form.append("payload_json", JSON.stringify(call.body ?? {}));
      files.forEach((file, i) => form.append(`files[${i}]`, new Blob([file.bytes], { type: file.type }), file.name));
      return form;
    };
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetcher(`${DISCORD_API}${path}`, {
          method,
          headers: callHeaders,
          body: payload(),
          signal: AbortSignal.timeout(call.timeoutMs ?? DISCORD_TIMEOUT_MS),
        });
        const text = await res.text();
        let body: unknown = null;
        try {
          body = text === "" ? null : JSON.parse(text);
        } catch {
          body = null;
        }
        const retryAfter = record(body)?.["retry_after"];
        // Une seule reprise, et seulement pour un appel qui a le temps d'attendre.
        if (res.status === 429 && attempt === 0 && (call.timeoutMs ?? DISCORD_TIMEOUT_MS) >= 5000 && typeof retryAfter === "number" && retryAfter >= 0 && retryAfter <= 5) {
          await wait(Math.ceil(retryAfter * 1000));
          continue;
        }
        if (res.status >= 400) log(`Discord ${method} ${pathForLog(path)} : ${res.status}`);
        return { status: res.status, body };
      } catch (e) {
        log(`Discord ${method} ${pathForLog(path)} injoignable : ${e instanceof Error ? e.name : "erreur"}`);
        return null;
      }
    }
  }

  async function call(path: string, init: RequestInit): Promise<{ status: number; body: unknown } | null> {
    try {
      const res = await fetcher(`${url}${path}`, { ...init, headers });
      const text = await res.text();
      let body: unknown = null;
      try {
        body = text === "" ? null : JSON.parse(text);
      } catch {
        body = null;
      }
      return { status: res.status, body };
    } catch (e) {
      log(`${path.split("?")[0]} injoignable : ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  return {
    publicKey: (env.get("DISCORD_PUBLIC_KEY") ?? "").trim() || APP_PUBLIC_KEY,
    guildId: (env.get("DISCORD_GUILD_ID") ?? "").trim() || GAL_GUILD_ID,
    serviceReady: url !== "" && key !== "",
    nowSeconds: () => Math.floor(Date.now() / 1000),
    randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
    log,
    async rpc(name, args) {
      const res = await call(`/rest/v1/rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
      if (!res || res.status !== 200) {
        if (res) log(`${name} : ${res.status}`);
        return null;
      }
      return record(res.body);
    },
    async cleDeService(cle) {
      if (url === "" || !/^[\w.-]{20,}$/.test(cle)) return false;
      try {
        const res = await fetcher(`${url}/rest/v1/rpc/marche_message_voir`, {
          method: "POST",
          headers: { apikey: cle, authorization: `Bearer ${cle}`, "content-type": "application/json" },
          body: JSON.stringify({ p_sorte: "offre", p_id: 0 }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.status === 200) return record(await res.json())?.["ok"] === true;
        // Refusée, ou la migration du marché n'est pas installée (404). Le reste est une panne.
        return [401, 403, 404].includes(res.status) ? false : null;
      } catch {
        return null;
      }
    },
    async createUser(email, discordId) {
      // Les métadonnées d'application ne s'écrivent qu'avec la clé de service : discord_code_attach les exige.
      const res = await call("/auth/v1/admin/users", {
        method: "POST",
        body: JSON.stringify({ email, email_confirm: true, app_metadata: { connexion: "code-discord", discord_id: discordId } }),
      });
      const id = record(res?.body)?.["id"];
      if (!res || res.status >= 300 || typeof id !== "string") {
        log(`création du compte : ${res?.status ?? "injoignable"}`);
        return null;
      }
      return id;
    },
    async deleteUser(id) {
      const res = await call(`/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res || res.status >= 300) log(`effacement du compte : ${res?.status ?? "injoignable"}`);
    },
    async magicLink(email) {
      // La réponse porte le lien et, à côté, le compte qu'il ouvre (`id`).
      const res = await call("/auth/v1/admin/generate_link", { method: "POST", body: JSON.stringify({ type: "magiclink", email }) });
      const body = record(res?.body);
      const tokenHash = body?.["hashed_token"];
      const userId = body?.["id"];
      if (!res || res.status >= 300 || typeof tokenHash !== "string" || typeof userId !== "string") {
        log(`ouverture de session : ${res?.status ?? "injoignable"}`);
        return null;
      }
      return { tokenHash, userId };
    },
    fiches: () => readSiteFile(fetcher, FICHES_URL, parseFiches, "fiches", log),
    commandes: () => readSiteFile(fetcher, COMMANDES_URL, parseCommandes, "commandes", log),
    monde: () => readSiteFile(fetcher, MONDE_URL, parseMonde, "monde", log),
    cartes: () => readSiteFile(fetcher, CARTES_URL, parseCartes, "cartes", log),
    botId,
    discord: (method, path, call = {}) => (botToken !== "" && botId !== "" ? discordCall(method, path, call, `Bot ${botToken}`) : Promise.resolve(null)),
    webhook: (method, path, call = {}) => (path.startsWith("/webhooks/") ? discordCall(method, path, call, null) : Promise.resolve(null)),
    passerelle:
      botToken !== "" && botId !== "" && botId === applicationId
        ? () => lirePasserelle(botToken, (env.get("DISCORD_GUILD_ID") ?? "").trim() || GAL_GUILD_ID, (adresse) => new WebSocket(adresse) as unknown as Prise, log)
        : undefined,
    async botAccepted() {
      if (botToken === "" || botId === "" || botId !== applicationId) return false;
      const kept = botChecks.get(fetcher);
      if (kept && Date.now() - kept.at < BOT_CHECK_MS) return kept.ok;
      const res = await discordCall("GET", "/users/@me", { timeoutMs: 2000 }, `Bot ${botToken}`);
      const ok = res?.status === 200 && record(res.body)?.["id"] === botId;
      botChecks.set(fetcher, { at: Date.now(), ok });
      return ok;
    },
    commandSync() {
      // Seulement avec le jeton de « Le Gaulois » lui-même : celui d'un autre robot inscrirait les commandes à son nom.
      if (botToken === "" || botId === "" || botId !== applicationId) return Promise.resolve(false);
      let state = commandSyncs.get(fetcher);
      if (!state) {
        state = newSyncState();
        commandSyncs.set(fetcher, state);
      }
      const guildId = (env.get("DISCORD_GUILD_ID") ?? "").trim() || GAL_GUILD_ID;
      return syncCommands(state, Date.now(), { applicationId, guildId, discord: (method, path, call) => discordCall(method, path, call ?? {}, `Bot ${botToken}`), log });
    },
    background(task) {
      const kept = task.catch((e: unknown) => log(`tâche de fond : ${e instanceof Error ? e.message : String(e)}`));
      const runtime = (globalThis as unknown as { EdgeRuntime?: { waitUntil?(promise: Promise<unknown>): void } }).EdgeRuntime;
      if (typeof runtime?.waitUntil === "function") runtime.waitUntil(kept);
    },
    sleep: wait,
    siteImage: siteImageDe(fetcher, log),
    paysage: (nom) => lireLePaysage(fetcher, nom, log),
    fichierDiscord: (url) => readDiscordFile(fetcher, url, log),
    projectUrl: url === "" ? undefined : url,
  };
}

const deno = (globalThis as unknown as { Deno?: { serve(handler: (req: Request) => Promise<Response>): unknown; env: Env } }).Deno;
if (deno) {
  deno.serve((req) => {
    const deps = liveDeps(deno.env);
    // Les commandes du serveur suivent celles du code (`inscription.ts`) : comparées en tâche de fond au premier appel de
    // chaque instance (une commande, un clic, le réveil d'un concours, `/etat`), sans faire attendre la réponse.
    if (deps.commandSync) deps.background(deps.commandSync());
    return handle(req, deps);
  });
}
