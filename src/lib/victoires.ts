/**
 * Les victoires du clan, une par message, dans un salon Discord à part : demandées par le pilote le 11 novembre 2026, « pareil
 * que ce bot » (OpenFront BotAPP, qui annonce chaque victoire de [GAL]), « dans la même ADN que nos webhooks, avec l'image de
 * la carte », puis le même soir : chaque Gaulois nommé comme il s'appelle dans la partie, tous les membres, et « au maximum
 * 10 min après la victoire ». Le message et son image : `victoires-discord.ts` et `victoires-image.ts`.
 *
 * - Une victoire est une session du clan gagnée (`hasWon`), lue sur l'API dans les dernières heures, et dans `data/sessions/`.
 *   Une partie jouée seul contre des robots (`totalPlayerCount` < 2) n'en est pas une, comme dans les records du clan.
 * - L'envoi a son workflow (`.github/workflows/victoires.yml`), lancé toutes les 5 minutes par cron-job.org, et à chaque passage
 *   du workflow du site, en secours : chaque victoire part au passage qui suit la fin de la partie, jour et nuit, dans l'ordre
 *   des débuts. Au plus `MAX_PER_PASS` messages par passage, les autres au suivant. Une victoire commencée depuis plus de
 *   `WINDOW_MS` n'est plus annoncée : un envoi arrêté quelques heures ne déverse pas son retard dans le salon.
 * - Au premier passage, les victoires du moment servent de départ : rien n'est envoyé.
 * - Une victoire déjà notée ne repart pas, sauf si `config/victoires-rattrapage.json` la demande : elle repart alors une seule
 *   fois, jusqu'à `FORGET_MS` après son début. Pour un salon qui ne l'a pas reçue : le 12 novembre 2026, le lien du salon des
 *   victoires était mal réglé, et les deux victoires de la nuit étaient parties ailleurs.
 * - Les Gaulois cités sont les membres du clan qui ont des stats dans la partie (comme `clanPlayerCount`), sous le nom qu'ils y
 *   portaient, anonymes compris. Un membre avec pseudo est reconnu dans la liste du clan par son identifiant public, et relié à
 *   sa fiche. Les autres porteurs du tag sont vérifiés un par un dans leur fiche publique d'OpenFront (`clans`) : le jeu retire
 *   le tag d'un vrai clan à qui n'en est pas membre, sauf quand sa liste des tags ne se charge pas. Un joueur non vérifié est
 *   seulement compté. Ni nom ni identifiant ne sont écrits dans `data/`.
 * - Les clans en face, demandés par le pilote le 13 novembre 2026 (« des cases rouges avec le nom des clans rencontrés lors de
 *   la partie gagnée ») : un clan de la liste officielle du classement, avec au moins un joueur qui a des stats, dans une autre
 *   équipe que celle du clan, d'après `digestGame`, le calcul des équipes du journal des parties. Un joueur seul compte, lu comme
 *   « chaque clan croisé » : sur la partie de la capture jointe à la demande, les seuls clans officiels en face, [UN] et [AST],
 *   n'avaient qu'un joueur chacun. Le journal et les face-à-face en demandent deux, parce qu'en dessous un tag peut désigner une
 *   seule personne. Ici, un tag du classement officiel ne peut pas être une injure, mais il n'est pas forcément enregistré comme
 *   clan : un joueur seul peut le porter sans en être, et rien ne le vérifie. Un tag hors de la liste officielle n'est jamais
 *   écrit : les tags libres contiennent des injures. Si les équipes ne concordent pas avec les vainqueurs, sans liste
 *   officielle, ou si le journal des parties ne dit plus qui jouait contre qui (`usableOfficialTags`), aucun clan n'est écrit :
 *   rien n'est deviné. Sur la page Dernières parties, la ligne de la même partie peut donc citer moins de clans que l'image.
 * - La carte de fin, demandée par le pilote le 15 novembre 2026 (« l'image de la map en fin game », comme OFStats) : un job
 *   sans secret rejoue d'abord chaque victoire à annoncer avec le moteur du jeu (`scripts/rejouer-victoires.ts`), dans le même
 *   ordre (`victoriesToAnnounce`). Une victoire que ce rejeu n'a pas encore vue attend le passage suivant, au plus
 *   `WAIT_FINAL_MS` après la fin de la partie, puis part avec la vignette de la carte. Voir `carte-finale.ts`.
 * - Le score d'utilité des Gaulois de la partie, demandé par le pilote le 17 novembre 2026 : un second message, une seconde
 *   après celui de la victoire (`UTILITY_PAUSE_MS`), « toujours bien envoyé ». Il est noté dû (`utility` de l'état) dès que
 *   la victoire est partie, avant même d'être tenté : un passage coupé entre les deux messages le reprend. Refusé par
 *   Discord, il est retenté tout de suite une fois, puis au début de chaque passage suivant, la partie étant rejouée de
 *   nouveau pour lui (`utilitiesToRetry`) ; de même si le rejeu n'avait pas encore vu la partie. Au bout de
 *   `MAX_UTILITY_TRIES` passages, il est abandonné, avec un avertissement. Une partie sans score (rejeu impossible, un seul
 *   Gaulois) n'a pas de second message : rien n'est inventé. Voir `victoires-utilite.ts`.
 */
import { z } from "zod";
import { digestGame, faceOffs } from "./games";
import { API_BASE, type ApiClient, fetchSessionsBetween } from "./pipeline";
import { ApiPlayerClans, ApiVictoryGame, type StoredGame, type StoredMembers, type StoredSession } from "./schemas";
import { mergeSessions } from "./sessions";

/** Au-delà, une victoire n'est plus annoncée. Une partie dure rarement plus de deux heures. */
export const WINDOW_MS = 6 * 3_600_000;
/** Une victoire reste notée un jour : bien après qu'elle ne peut plus être annoncée. */
export const FORGET_MS = 24 * 3_600_000;
/** Au plus tant de messages par passage. Jusqu'à onze victoires commencent dans une même heure : le reste part au passage suivant. */
export const MAX_PER_PASS = 10;
/** Entre deux messages, loin de la limite de Discord, cinq envois en deux secondes par webhook. */
export const PAUSE_MS = 2_000;
/**
 * Une victoire que le rejeu n'a pas encore vue attend sa carte de fin, mais jamais au-delà de tant après la fin de la partie :
 * les 10 minutes au plus que demande le pilote (« au maximum 10 min après la victoire »). Voir `waitsForFinalMap`.
 */
export const WAIT_FINAL_MS = 10 * 60_000;
/** Entre le message d'une victoire et celui du score d'utilité de ses Gaulois : la seconde que demande le pilote. */
export const UTILITY_PAUSE_MS = 1_000;
/** Avant de retenter, dans le même passage, un score d'utilité que Discord n'a pas accepté. */
export const UTILITY_RETRY_MS = 3_000;
/** Le nombre de passages où un score d'utilité est tenté avant d'être abandonné : une demi-heure, à un passage toutes les 5 minutes. */
export const MAX_UTILITY_TRIES = 6;
/** Entre deux passages du workflow des victoires, lancé toutes les 5 minutes par la tâche « Victoires GAL » de cron-job.org. */
export const PASS_MS = 5 * 60_000;

/**
 * La victoire attend-elle sa carte de fin au passage suivant ? Seulement si le rejeu de ce passage est allé au bout
 * (`seenByReplay`, `null` sinon), ne l'a pas vue (apparue après sa lecture), et si le passage suivant arrive encore dans les
 * `WAIT_FINAL_MS` après la fin de la partie (`end`) : sinon elle part tout de suite, avec la vignette.
 * `renvoi` : une victoire à renvoyer attend son rejeu sans cette limite, elle a déjà été annoncée une fois et rien ne presse (le
 * 26 décembre 2026, un renvoi publié pendant un passage est reparti avec la vignette).
 */
export function waitsForFinalMap(seenByReplay: ReadonlySet<string> | null, gameId: string, end: number, now: number, renvoi = false): boolean {
  if (seenByReplay === null || seenByReplay.has(gameId)) return false;
  return renvoi || now - end + PASS_MS <= WAIT_FINAL_MS;
}
/** Un nom de partie plus long est coupé : le jeu en limite la taille, et un message reste lisible. */
const NAME_MAX = 40;

/** Une victoire notée : [partie, début]. */
const Noted = z.tuple([z.string().min(1), z.iso.datetime()]);
/**
 * Le score d'utilité d'une victoire annoncée : [partie, début, passages où il a été tenté sans partir, réglé]. Réglé : parti,
 * sans objet (la partie n'a pas de score), ou abandonné. Les deux copies de l'état se réunissent sans jamais revenir en
 * arrière : réglé l'emporte, et le plus grand nombre d'essais.
 */
const UtilityNoted = z.tuple([z.string().min(1), z.iso.datetime(), z.number().int().min(0), z.boolean()]);
type UtilityNoted = z.infer<typeof UtilityNoted>;

export const VictoryState = z.object({
  /** Les victoires passées, annoncées ou déjà là au premier passage : [partie, début]. Oubliées au bout de `FORGET_MS`. */
  done: z.array(Noted),
  /** Les victoires renvoyées à la demande de `config/victoires-rattrapage.json`, oubliées de même. Absent : aucun renvoi. */
  resent: z.array(Noted).optional(),
  /** Les scores d'utilité des victoires annoncées, dus ou réglés, oubliés de même. Absent : aucun. */
  utility: z.array(UtilityNoted).optional(),
});
export type VictoryState = z.infer<typeof VictoryState>;

/** Au plus tant de parties à renvoyer : un peu plus que la plus grosse journée du clan, 78 victoires. */
export const MAX_RESEND = 100;

/**
 * `config/victoires-rattrapage.json` : les victoires à renvoyer une fois, bien qu'elles soient notées comme parties, avec la
 * raison. Un identifiant de partie du jeu : des lettres et des chiffres.
 */
export const VictoryResend = z.object({
  pourquoi: z.string().min(1),
  parties: z
    .array(z.string().regex(/^[A-Za-z0-9]{4,20}$/))
    .max(MAX_RESEND)
    .refine((ids) => new Set(ids).size === ids.length, "une partie est écrite deux fois"),
});

/** Les parties à renvoyer. Sans fichier, aucune. Un fichier illisible n'en donne aucune, avec un avertissement : rien ne part au hasard. */
export function parseResend(raw: string | null): { games: ReadonlySet<string>; warning: string | null } {
  if (raw === null) return { games: new Set(), warning: null };
  try {
    const parsed = VictoryResend.safeParse(JSON.parse(raw));
    if (parsed.success) return { games: new Set(parsed.data.parties), warning: null };
  } catch {
    // Même suite qu'un fichier au mauvais format.
  }
  return { games: new Set(), warning: "config/victoires-rattrapage.json est illisible, aucune victoire n'est renvoyée" };
}

export interface CrewMember {
  /** Le nom porté dans la partie. */
  name: string;
  /** L'identifiant public d'un membre avec pseudo, pour le lien vers sa fiche, déjà publique. `null` : pas de fiche. */
  id: string | null;
}
/** Un membre posé sur l'affiche. `client` : son identifiant dans la partie ; `sansPseudo` : sa fiche dit qu'il n'a pas de pseudo public. */
export type Poste = CrewMember & { client: string | null; sansPseudo?: true };

export interface Victory {
  id: string;
  /** Le début de la partie. */
  start: string;
  /** La carte, comme le jeu la nomme. */
  map: string;
  seconds: number;
  /** `playerTeams` de la session : « 4 », « Trios »… */
  format: string | null;
  /** Joueurs du clan et joueurs de la partie, avec des stats, selon la session. */
  gaulois: number;
  players: number;
  /** Ce que la partie a ajouté au score du clan. `null` : la session n'en donne pas de positifs. */
  points: number | null;
  /** Les membres du clan dans la partie, par ordre alphabétique de leur nom en partie. */
  crew: CrewMember[];
  /** Les membres dont le nom ne se lit pas : seulement comptés. */
  unnamed: number;
  /**
   * Les porteurs du tag hors du clan : leur fiche d'OpenFront ne donne pas le clan, ou ils jouent sans compte. Seulement comptés,
   * jamais nommés. Un membre dont la fiche ne se lit pas n'est jamais rangé ici : sa victoire attend le passage suivant.
   */
  outsiders: number;
  /**
   * Les tags des clans en face, dans l'ordre du classement officiel : de la liste officielle, avec au moins un joueur, dans
   * une autre équipe. Vide : aucun, ou les équipes ne se déduisent pas.
   */
  rivals: string[];
  /**
   * Les identifiants en partie des membres du clan de la partie, nommés ou seulement comptés comme Gaulois : leurs territoires
   * se dessinent en bleu sur la carte de fin. Jamais écrits, ni sur l'image ni ailleurs.
   */
  clients?: string[];
  /** Ceux que `crew` nomme, avec leur identifiant dans la partie : leur Gaulois et leur nom se posent sur leur territoire. */
  postes?: Poste[];
  /** L'équipe gagnante, celle du clan (`winner` de la partie) ; `null` dans une partie sans équipes. */
  team?: string | null;
}

/**
 * Les clans en face : ceux de la liste officielle (`official`, dans son ordre), avec au moins un joueur qui a des stats, dans une
 * autre équipe que celle de `tag`, d'après le calcul des équipes du journal. Aucun si les équipes ne concordent pas avec les
 * vainqueurs : `digestGame` ne les donne alors pas.
 */
export function rivalsOf(session: StoredSession, game: ApiVictoryGame, tag: string, official: readonly string[]): string[] {
  if (official.length === 0) return [];
  const { win, clans } = digestGame(game, session, tag, 1);
  const ours = clans.find(([t]) => t === tag);
  if (win === null || !ours) return [];
  const facing = new Set(clans.filter(([t, , team]) => t !== tag && team !== ours[2]).map(([t]) => t));
  return official.filter((t, i) => facing.has(t) && official.indexOf(t) === i);
}

/**
 * Les tags qui peuvent être écrits comme clans en face : la liste officielle, si le calcul des équipes concorde encore avec les
 * résultats récents (`faceOffs`, comme le journal des parties). Sinon, aucun : la règle de placement du jeu a sans doute changé.
 */
export function usableOfficialTags(sessions: readonly StoredSession[], games: readonly StoredGame[], tag: string, officialTags: readonly string[], coveredUntil: string | null): string[] {
  return faceOffs(sessions, games, tag, officialTags, coveredUntil)?.reliable ? [...officialTags] : [];
}

/** Une victoire à annoncer : gagnée, et pas seul contre des robots. */
export const isVictory = (s: StoredSession) => s.hasWon && s.totalPlayerCount >= 2;

const ageOf = (s: StoredSession, now: Date) => now.getTime() - Date.parse(s.gameStart);
const byStart = (a: StoredSession, b: StoredSession) => a.gameStart.localeCompare(b.gameStart) || a.gameId.localeCompare(b.gameId);

/** Le nom d'un joueur dans la partie, sans un tag écrit devant, sur une ligne, coupé s'il est trop long. Vide : illisible. */
export function crewName(raw: string | null): string {
  const name = (raw ?? "").replace(/\s+/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/^(\s*\[[^\]]*\]\s*)+/u, "").trim();
  const chars = [...name];
  return chars.length > NAME_MAX ? `${chars.slice(0, NAME_MAX - 1).join("").trim()}…` : name;
}

/** Les membres avec pseudo de la liste du clan : identifiant public et pseudo. */
function namedMembers(members: StoredMembers | null): Map<string, string> {
  const known = new Map<string, string>();
  for (const m of members?.members ?? []) if (m.publicId && m.username) known.set(m.publicId, m.username);
  return known;
}

/** Les porteurs du tag avec des stats que la liste du clan ne reconnaît pas : leur appartenance est à vérifier une par une. */
export function toVerify(game: ApiVictoryGame, members: StoredMembers | null, tag: string): string[] {
  const known = namedMembers(members);
  const ids = new Set<string>();
  for (const p of game.info.players) if (p.clanTag === tag && p.hasStats && p.publicID && !known.has(p.publicID)) ids.add(p.publicID);
  return [...ids];
}

/**
 * Le message d'une victoire : la session, et le détail de la partie pour la carte, la durée et les membres qui y ont joué.
 * `confirmed` : les identifiants hors de la liste du clan dont l'appartenance au clan vient d'être vérifiée. `official` : les
 * tags du classement officiel, dans son ordre, pour les clans en face. `anonymes` : ceux de `confirmed` sans pseudo public.
 */
export function victoryOf(session: StoredSession, game: ApiVictoryGame, members: StoredMembers | null, tag: string, confirmed: ReadonlySet<string> = new Set(), official: readonly string[] = [], anonymes: ReadonlySet<string> = new Set()): Victory {
  const known = namedMembers(members);
  const crew: CrewMember[] = [];
  const linked = new Set<string>();
  const clients: string[] = [];
  const postes: Poste[] = [];
  let unnamed = 0;
  let outsiders = 0;
  for (const p of game.info.players) {
    if (p.clanTag !== tag || !p.hasStats) continue;
    const pseudo = p.publicID ? known.get(p.publicID) : undefined;
    if (pseudo === undefined && !(p.publicID && confirmed.has(p.publicID))) {
      outsiders++;
      continue;
    }
    if (p.clientID) clients.push(p.clientID);
    // Une fiche par membre : un même compte deux fois dans la partie n'est relié qu'une fois.
    const id = p.publicID && pseudo !== undefined && !linked.has(p.publicID) ? p.publicID : null;
    if (id) linked.add(id);
    const name = crewName(p.username) || (pseudo ? crewName(pseudo) : "");
    if (name) {
      crew.push({ name, id });
      postes.push({ name, id, client: p.clientID ?? null, ...(p.publicID && anonymes.has(p.publicID) ? { sansPseudo: true as const } : {}) });
    } else unnamed++;
  }
  const winner = game.info.winner;
  return {
    id: session.gameId,
    start: session.gameStart,
    map: game.info.config.gameMap,
    seconds: Math.round(game.info.duration),
    format: session.playerTeams,
    gaulois: session.clanPlayerCount,
    players: session.totalPlayerCount,
    points: session.score > 0 ? session.score : null,
    crew: crew.sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }) || a.name.localeCompare(b.name) || (a.id ?? "").localeCompare(b.id ?? "")),
    unnamed,
    outsiders,
    rivals: rivalsOf(session, game, tag, official),
    clients,
    postes,
    team: winner?.[0] === "team" && typeof winner[1] === "string" && winner[1] ? winner[1] : null,
  };
}

/**
 * Lit le détail d'une partie, en deux essais. Lève une erreur sans réponse lisible : la victoire attend alors le passage suivant.
 * `raw` reçoit la réponse entière, telle que l'API la donne, quand elle convient : le score d'utilité y lit les stats des
 * joueurs, que `ApiVictoryGame` ne garde pas (`victoires-utilite.ts`).
 */
export async function readVictoryGame(gameId: string, get: typeof fetch, sleep: (ms: number) => Promise<void>, raw?: (body: unknown) => void): Promise<ApiVictoryGame> {
  let last = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(3_000);
    try {
      const response = await get(`${API_BASE}/game/${encodeURIComponent(gameId)}?turns=false`, { headers: { "User-Agent": "GAL-clan-site/1.0" }, signal: AbortSignal.timeout(20_000) });
      if (response.ok) {
        const body: unknown = await response.json();
        const game = ApiVictoryGame.parse(body);
        raw?.(body);
        return game;
      }
      last = `HTTP ${response.status}`;
      // Une partie inconnue ne le sera pas moins trois secondes plus tard.
      if (response.status !== 429 && response.status < 500) break;
    } catch (e) {
      last = e instanceof z.ZodError ? "réponse au mauvais format" : e instanceof Error ? e.message : String(e);
      if (e instanceof z.ZodError) break;
    }
  }
  throw new Error(last.slice(0, 160));
}

/**
 * Le joueur est-il membre du clan, d'après sa fiche publique d'OpenFront ? Seuls les tags de ses clans sont lus. Un compte
 * inconnu (404, par exemple supprimé) n'est pas membre. « anonyme » : membre, et la fiche dit qu'il n'a pas de pseudo public. Lève une erreur si la fiche ne se lit pas : la victoire attend.
 */
export async function isClanMember(api: ApiClient, publicID: string, tag: string): Promise<boolean | "anonyme"> {
  try {
    const { clans, username } = await api.get(`/player/${encodeURIComponent(publicID)}`, ApiPlayerClans);
    const membre = clans.some((c) => c.tag.toUpperCase() === tag.toUpperCase());
    return membre && username === null ? "anonyme" : membre;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("HTTP 404 ")) return false;
    // Le message de l'API contient le chemin, donc l'identifiant : il n'en sort pas.
    throw new Error("fiche du joueur illisible");
  }
}

/** Les sessions du clan commencées dans les `WINDOW_MS` dernières heures, lues sur l'API : plus fraîches que `data/sessions/`. */
export function readRecentSessions(api: ApiClient, tag: string, now: Date): Promise<StoredSession[]> {
  const start = new Date(now.getTime() - WINDOW_MS).toISOString();
  return fetchSessionsBetween(api, tag, start, now.toISOString(), "des dernières heures");
}

/**
 * Les sessions d'un passage : celles de la dernière collecte et celles des dernières heures, lues à l'instant, chaque partie une
 * fois. L'une sans l'autre suffit : la lecture de l'API couvre toute la fenêtre d'annonce. Sans aucune des deux, `null`.
 */
export function passSessions(collected: readonly StoredSession[] | null, fresh: readonly StoredSession[] | null): { sessions: StoredSession[] | null; warning: string | null } {
  if (collected === null && fresh === null) return { sessions: null, warning: "ni la collecte ni l'API ne donnent de sessions lisibles, rien n'est envoyé" };
  const warning = fresh === null ? "les sessions des dernières heures ne se lisent pas sur l'API, seules celles de la dernière collecte servent" : collected === null ? "un mois de sessions de la collecte est illisible, seules celles des dernières heures servent" : null;
  return { sessions: mergeSessions(collected ?? [], fresh ?? []), warning };
}

/** Des listes notées réunies, chaque partie une fois, dans l'ordre des débuts. */
function unionNoted(lists: readonly (readonly (readonly [string, string])[])[]): [string, string][] {
  const byId = new Map<string, string>();
  for (const list of lists) for (const [id, start] of list) if (!byId.has(id)) byId.set(id, start);
  return [...byId].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
}

/** L'état à écrire : sans renvoi ni score d'utilité, le fichier garde sa forme d'avant eux. */
const stateOf = (done: [string, string][], resent: [string, string][], utility: readonly UtilityNoted[] = []): VictoryState => ({
  done: [...done],
  ...(resent.length > 0 ? { resent: [...resent] } : {}),
  ...(utility.length > 0 ? { utility: utility.map((u): UtilityNoted => [...u]) } : {}),
});

/** Les scores d'utilité de plusieurs états, chaque partie une fois, dans l'ordre des débuts : réglé l'emporte, et le plus d'essais. */
function unionUtility(lists: readonly (readonly UtilityNoted[])[]): UtilityNoted[] {
  const byId = new Map<string, UtilityNoted>();
  for (const list of lists) {
    for (const [id, start, tries, settled] of list) {
      const known = byId.get(id);
      byId.set(id, known ? [id, known[1], Math.max(known[2], tries), known[3] || settled] : [id, start, tries, settled]);
    }
  }
  return [...byId.values()].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
}

/** Deux états notés (dans `data/` et dans le cache du workflow), réunis : une victoire notée ou renvoyée dans l'un ne repart pas. */
export function mergeStates(...states: readonly (VictoryState | null)[]): VictoryState | null {
  const present = states.filter((s): s is VictoryState => s !== null);
  if (present.length === 0) return null;
  return stateOf(
    unionNoted(present.map((s) => s.done)),
    unionNoted(present.map((s) => s.resent ?? [])),
    unionUtility(present.map((s) => s.utility ?? [])),
  );
}

export interface VictoryPassDeps {
  /** L'état noté au passage précédent. `null` : premier passage. */
  stored: VictoryState | null;
  /** Les sessions du clan. `null` : aucune source lisible, une victoire pourrait manquer ou repartir. */
  sessions: readonly StoredSession[] | null;
  /** La liste des membres, pour les fiches. `null` : illisible, chaque porteur du tag est vérifié un par un. */
  members: StoredMembers | null;
  tag: string;
  /** Les tags du classement officiel, dans son ordre, pour les clans en face. Vide ou absent : aucun clan n'est écrit. */
  official?: readonly string[];
  now: Date;
  readGame: (gameId: string) => Promise<ApiVictoryGame>;
  /** Vérifie qu'un porteur du tag est membre du clan. Lève une erreur sans réponse lisible : la victoire attend le passage suivant. */
  isMember: (publicID: string) => Promise<boolean | "anonyme">;
  send: (victory: Victory) => Promise<boolean>;
  pause: (ms: number) => Promise<void>;
  /** Après chaque message accepté, l'état à écrire tout de suite : un passage coupé en route ne renverra pas ce qui est parti. */
  progress?: (state: VictoryState) => void;
  log: (line: string) => void;
  /** Les parties à renvoyer une fois, même déjà notées : `config/victoires-rattrapage.json`. */
  resend?: ReadonlySet<string>;
  /**
   * La victoire doit-elle attendre le passage suivant, pour sa carte de fin ? `end` : la fin de la partie, en millisecondes.
   * Absent : rien n'attend.
   */
  waitFor?: (gameId: string, end: number) => boolean;
  /**
   * Envoie le score d'utilité des Gaulois de la partie, après le message de sa victoire. Absent : pas de second message, et
   * rien n'est noté pour lui. Ne lève pas d'erreur attendue ; une erreur compte comme un refus de Discord.
   */
  sendUtility?: (session: UtilitySession, game: ApiVictoryGame) => Promise<UtilityOutcome>;
}

/** Ce que le score d'utilité sait de la partie : son identifiant et son début, que l'état noté porte déjà. */
export type UtilitySession = Pick<StoredSession, "gameId" | "gameStart">;

/**
 * Ce qu'il advient du score d'utilité d'une victoire : `sent`, parti ; `none`, la partie n'a pas de score, pour de bon ;
 * `later`, le rejeu n'a pas encore vu la partie ; `failed`, Discord ne l'a pas accepté. Les deux derniers se retentent.
 */
export type UtilityOutcome = "sent" | "none" | "later" | "failed";

/** Ce qu'un passage fait de chaque victoire : les notées gardées, celles trop vieilles pour partir, celles à annoncer. */
function passPlan(stored: VictoryState, wins: readonly StoredSession[], now: Date, resend: ReadonlySet<string>) {
  const recent = (s: StoredSession) => ageOf(s, now) <= FORGET_MS;
  const kept = ([, start]: readonly [string, string]) => now.getTime() - Date.parse(start) <= FORGET_MS;
  const done = stored.done.filter(kept);
  const resent = (stored.resent ?? []).filter(kept);
  const utility = (stored.utility ?? []).filter(([, start]) => kept(["", start])).map((u): UtilityNoted => [...u]);
  const seen = new Set(done.map(([id]) => id));
  const seenAgain = new Set(resent.map(([id]) => id));
  // Demandée par le fichier des renvois, pas encore renvoyée, et commencée il y a moins d'un jour.
  const again = (s: StoredSession) => resend.has(s.gameId) && !seenAgain.has(s.gameId) && recent(s);
  const late = wins.filter((s) => !seen.has(s.gameId) && recent(s) && ageOf(s, now) > WINDOW_MS && !again(s));
  const todo = wins.filter((s) => again(s) || (!seen.has(s.gameId) && ageOf(s, now) <= WINDOW_MS)).sort(byStart);
  return { done, resent, utility, seen, again, late, todo };
}

/** Un score d'utilité encore dû : ni réglé, ni tenté `MAX_UTILITY_TRIES` fois. */
const utilityDue = ([, , tries, settled]: UtilityNoted) => !settled && tries < MAX_UTILITY_TRIES;

/**
 * Les parties dont le score d'utilité est encore dû, dans l'ordre des débuts : le rejeu les rejoue de nouveau avant l'envoi,
 * après les victoires à annoncer. Aucune sans état.
 */
export function utilitiesToRetry(stored: VictoryState | null, now: Date): string[] {
  if (!stored) return [];
  return (stored.utility ?? []).filter((u) => now.getTime() - Date.parse(u[1]) <= FORGET_MS && utilityDue(u)).map(([id]) => id);
}

/**
 * Les victoires qu'un passage annoncera, dans l'ordre, au plus `MAX_PER_PASS` : ce que le rejeu prépare avant l'envoi. Aucune
 * sans état (premier passage) ni sans sessions.
 */
export function victoriesToAnnounce(stored: VictoryState | null, sessions: readonly StoredSession[] | null, now: Date, resend: ReadonlySet<string> = new Set()): StoredSession[] {
  if (!stored || !sessions) return [];
  return passPlan(stored, mergeSessions([], sessions.filter(isVictory)), now, resend).todo.slice(0, MAX_PER_PASS);
}

/**
 * Un passage. `state` : l'état à écrire, `null` s'il n'a pas changé. Une victoire dont le détail ne se lit pas, ou que Discord
 * refuse, reste à annoncer : le passage suivant réessaie, tant qu'elle a moins de `WINDOW_MS`, ou moins de `FORGET_MS` si elle
 * est à renvoyer.
 */
export async function victoryPass({ stored, sessions, members, tag, official = [], now, readGame, isMember, send, pause, progress, log, resend = new Set(), waitFor, sendUtility }: VictoryPassDeps): Promise<{ state: VictoryState | null; failed: boolean }> {
  if (!sessions) {
    log("::warning::Victoires : aucune session lisible, rien n'est envoyé.");
    return { state: null, failed: false };
  }
  // Une partie ne part qu'une fois, même si les sessions la répétaient.
  const wins = mergeSessions([], sessions.filter(isVictory));
  const recent = (s: StoredSession) => ageOf(s, now) <= FORGET_MS;
  const noted = (s: StoredSession): [string, string] => [s.gameId, s.gameStart];
  if (!stored) {
    // Sans état, on ne sait pas ce qui est déjà parti : les victoires à renvoyer servent de départ elles aussi, sans rien envoyer.
    const done = wins.filter(recent).sort(byStart).map(noted);
    log(`Victoires : premier passage, les victoires du moment servent de départ (${done.length}). Les suivantes partiront.`);
    return { state: stateOf(done, done.filter(([id]) => resend.has(id))), failed: false };
  }
  const { done, resent, utility, seen, again, late, todo } = passPlan(stored, wins, now, resend);
  if (late.length > 0) log(`::warning::Victoires : ${late.length > 1 ? `${late.length} victoires trop anciennes ne seront pas annoncées` : "1 victoire trop ancienne ne sera pas annoncée"}.`);
  for (const s of late) done.push(noted(s));
  const asked = todo.filter(again).length;
  if (asked > 0) log(`Victoires : ${asked > 1 ? `${asked} victoires à renvoyer` : "1 victoire à renvoyer"} (config/victoires-rattrapage.json).`);
  if (todo.length > MAX_PER_PASS) log(`Victoires : ${todo.length - MAX_PER_PASS} de plus attendent le passage suivant.`);
  // Un même joueur revient souvent dans la soirée : il n'est vérifié qu'une fois par passage.
  const checked = new Map<string, boolean | "anonyme">();
  let sent = 0;
  let waiting = 0;
  let failed = false;
  // Un message vient-il de partir ? Le suivant attend alors `PAUSE_MS`.
  let spoke = false;
  let utilityChanged = false;
  const save = () => progress?.(stateOf(done, resent, utility));
  /**
   * Tente le score d'utilité d'une victoire déjà annoncée, et note ce qu'il en advient. `game` : `null` si le détail de la
   * partie ne se lit pas, ce qui compte comme un essai. Un refus de Discord est retenté une fois, tout de suite.
   */
  const tryUtility = async (entry: UtilityNoted, session: UtilitySession, game: ApiVictoryGame | null) => {
    if (!sendUtility) return;
    const attempt = async (): Promise<UtilityOutcome> => {
      try {
        return await sendUtility(session, game!);
      } catch (e) {
        log(`::warning::Utilité : le score de la partie ${session.gameId} ne se prépare pas (${e instanceof Error ? e.message : String(e)}).`);
        return "failed";
      }
    };
    let outcome: UtilityOutcome = game ? await attempt() : "later";
    if (outcome === "failed") {
      await pause(UTILITY_RETRY_MS);
      outcome = await attempt();
    }
    utilityChanged = true;
    if (outcome === "sent" || outcome === "none") {
      entry[3] = true;
      if (outcome === "sent") spoke = true;
    } else {
      entry[2]++;
      if (outcome === "failed") failed = true;
      if (entry[2] >= MAX_UTILITY_TRIES) {
        entry[3] = true;
        log(`::warning::Utilité : le score de la partie ${session.gameId} n'a pas pu partir en ${MAX_UTILITY_TRIES} passages, il est abandonné.`);
      } else log(`Utilité : le score de la partie ${session.gameId} ${outcome === "later" ? "attend son rejeu" : "n'est pas parti"}, nouvel essai au prochain passage.`);
    }
    save();
  };
  // D'abord les scores d'utilité restés dus aux passages d'avant : leur victoire est déjà dans le salon. L'état noté dit la
  // partie et son début : un score dû ne dépend pas des sessions lues à ce passage, qui peuvent manquer. Une victoire à
  // renvoyer à ce passage repart plus bas avec son score : il ne part pas ici en plus.
  if (sendUtility) {
    const resending = new Set(todo.slice(0, MAX_PER_PASS).map((s) => s.gameId));
    for (const entry of utility.filter((u) => utilityDue(u) && !resending.has(u[0]))) {
      const session: UtilitySession = { gameId: entry[0], gameStart: entry[1] };
      let game: ApiVictoryGame | null = null;
      try {
        game = await readGame(session.gameId);
      } catch (e) {
        log(`::warning::Utilité : le détail de la partie ${session.gameId} ne se lit pas (${e instanceof Error ? e.message : String(e)}).`);
      }
      if (spoke) await pause(PAUSE_MS);
      spoke = false;
      await tryUtility(entry, session, game);
    }
  }
  for (const session of todo.slice(0, MAX_PER_PASS)) {
    let game: ApiVictoryGame;
    try {
      game = await readGame(session.gameId);
    } catch (e) {
      log(`::warning::Victoires : le détail de la partie ${session.gameId} ne se lit pas (${e instanceof Error ? e.message : String(e)}). Nouvel essai au prochain passage.`);
      continue;
    }
    // Pas encore rejouée : elle attend sa carte de fin au passage suivant, dans la limite fixée par `waitFor`.
    if (waitFor?.(session.gameId, Date.parse(session.gameStart) + game.info.duration * 1000)) {
      waiting++;
      continue;
    }
    // Les porteurs du tag hors de la liste relue : vérifiés un par un. Si une fiche ne se lit pas, la victoire attend le passage
    // suivant plutôt que de partir avec un Gaulois compté au lieu d'être nommé : un message posté ne se corrige pas.
    const confirmed = new Set<string>();
    const anonymes = new Set<string>();
    let unreadable = false;
    for (const id of toVerify(game, members, tag)) {
      if (!checked.has(id)) {
        try {
          checked.set(id, await isMember(id));
        } catch {
          unreadable = true;
          break;
        }
      }
      const membre = checked.get(id);
      if (membre) confirmed.add(id);
      if (membre === "anonyme") anonymes.add(id);
    }
    if (unreadable) {
      // L'identifiant d'un joueur n'est jamais écrit, même ici.
      log(`::warning::Victoires : un Gaulois de la partie ${session.gameId} n'a pas pu être vérifié sur l'API. Nouvel essai au prochain passage.`);
      continue;
    }
    if (sent > 0 || spoke) await pause(PAUSE_MS);
    spoke = false;
    if (!(await send(victoryOf(session, game, members, tag, confirmed, official, anonymes)))) {
      failed = true;
      break;
    }
    sent++;
    if (!seen.has(session.gameId)) done.push(noted(session));
    // Une victoire demandée qui part, renvoi ou premier envoi, est notée renvoyée : elle ne repartira plus.
    if (resend.has(session.gameId)) resent.push(noted(session));
    // Son score d'utilité est noté dû dans la même écriture, avant d'être tenté : un passage coupé ici le reprendra.
    let owed: UtilityNoted | null = null;
    if (sendUtility) {
      owed = [session.gameId, session.gameStart, 0, false];
      const at = utility.findIndex(([id]) => id === session.gameId);
      if (at >= 0) utility[at] = owed;
      else utility.push(owed);
    }
    save();
    if (owed) {
      await pause(UTILITY_PAUSE_MS);
      await tryUtility(owed, session, game);
    }
  }
  if (waiting > 0) log(`Victoires : ${waiting > 1 ? `${waiting} victoires attendent leur` : "1 victoire attend sa"} carte de fin, au passage suivant.`);
  log(todo.length === 0 ? "Victoires : aucune nouvelle victoire." : `Victoires : ${sent > 1 ? `${sent} victoires annoncées` : `${sent} victoire annoncée`}.`);
  return { state: sent > 0 || late.length > 0 || utilityChanged ? stateOf(done, resent, utility) : null, failed };
}
