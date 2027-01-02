/**
 * Qui est en vocal sur le Discord du clan, pour le site (28 décembre 2026, demande du pilote, maquette validée).
 *
 * `POST …/code-discord/vocaux/tic` : la base l'appelle quand un visiteur regarde les vocaux et que le relevé a plus de deux
 * minutes. Sans secret : la base seule dit si un relevé est à faire (`vocaux_prendre`), un au plus toutes les deux minutes.
 *
 * Discord ne donne la liste de tous ceux qui sont en vocal que par sa passerelle (« Gateway ») : le robot s'y présente, reçoit
 * l'état du serveur (`GUILD_CREATE` : les salons, les rôles, les états vocaux et les membres en vocal) et repart aussitôt. Il
 * ne lit aucun message et ne demande que deux intentions ordinaires. Il se présente invisible : il ne paraît pas « en ligne ».
 *
 * LE DANGER : au-delà de 1 000 présentations en 24 heures, Discord réinitialise le jeton du robot, et tout le robot s'arrête.
 * Deux gardes : la base (720 par jour au plus) et le compte de Discord lui-même (`/gateway/bot`), lu avant chaque présentation.
 *
 * Seuls les salons que @everyone peut voir et rejoindre sont montrés (`salons-publics.ts`). Migration
 * `20261228000100_vocaux_du_clan.sql`. N'importe d'`index.ts` que des types.
 */
import type { Deps } from "./index.ts";
import { permissionsDeTous, salonsVocauxPublics } from "./salons-publics.ts";

export const VOCAUX_TIC = "/vocaux/tic";
const REVEIL_PATH = `/functions/v1/code-discord${VOCAUX_TIC}`;
/** Sous ce reste, le robot ne se présente plus : le jeton vaut mieux que la liste. */
export const RESTE_MIN = 250;
const DELAI_MS = 12_000;
const PASSERELLE = "wss://gateway.discord.gg/?v=10&encoding=json";
/** GUILDS et GUILD_VOICE_STATES : deux intentions ordinaires. */
const INTENTIONS = (1 << 0) | (1 << 7);

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const liste = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(record).filter((x) => x !== null) : []);
const nombre = (v: unknown): number => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : 0);

/* ---------- La passerelle ---------- */

/** Ce dont la lecture se sert d'un `WebSocket` : les tests en donnent un faux. */
export interface Prise {
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: { code: number }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  send(data: string): void;
  close(code?: number): void;
}

/**
 * L'état du serveur `guildId` tel que la passerelle le donne à l'arrivée, ou `null` (jeton refusé, délai, coupure : la raison
 * au journal, jamais le jeton). Une seule présentation, sans reprise.
 */
export function lirePasserelle(token: string, guildId: string, ouvrir: (url: string) => Prise, log: (message: string) => void, delaiMs = DELAI_MS): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    let fini = false;
    let presente = false;
    let prise: Prise | null = null;
    const finir = (guilde: Record<string, unknown> | null, raison = ""): void => {
      if (fini) return;
      fini = true;
      clearTimeout(minuterie);
      if (raison) log(`passerelle : ${raison}`);
      try {
        prise?.close(1000);
      } catch {
        // Déjà fermée.
      }
      resolve(guilde);
    };
    const minuterie = setTimeout(() => finir(null, "délai dépassé"), delaiMs);
    try {
      prise = ouvrir(PASSERELLE);
    } catch {
      finir(null, "injoignable");
      return;
    }
    prise.onerror = () => finir(null, "erreur");
    prise.onclose = (e) => finir(null, `fermée (${e.code})`);
    prise.onmessage = (e) => {
      let m: Record<string, unknown> | null = null;
      try {
        m = typeof e.data === "string" ? record(JSON.parse(e.data)) : null;
      } catch {
        m = null;
      }
      if (!m || fini) return;
      if (m["op"] === 10 && !presente) {
        presente = true;
        prise?.send(
          JSON.stringify({
            op: 2,
            d: { token, intents: INTENTIONS, properties: { os: "linux", browser: "gal", device: "gal" }, presence: { since: null, activities: [], status: "invisible", afk: false } },
          }),
        );
      } else if (m["op"] === 9) finir(null, "présentation refusée");
      else if (m["op"] === 0 && m["t"] === "GUILD_CREATE") {
        const d = record(m["d"]);
        if (d?.["id"] === guildId) finir(d["unavailable"] === true ? null : d, d["unavailable"] === true ? "serveur indisponible" : "");
      }
    };
  });
}

/* ---------- Le relevé ---------- */

export interface MembreEnVocal {
  /** Sert au serveur à retrouver son Gaulois ; il ne le garde pas. */
  discord: string;
  nom: string;
  /** Il partage son écran (« En direct » sur Discord). */
  direct: boolean;
}
export interface SalonVocal {
  id: string;
  nom: string;
  /** Le nombre de places ; 0 : sans limite. */
  places: number;
  /** Le salon des absents : ceux qui y sont ne comptent pas. */
  afk: boolean;
  membres: MembreEnVocal[];
}

/** Un nom écrit par un joueur : sans signe invisible ni changement de sens d'écriture, 32 signes au plus, comme sur Discord. */
function nomPropre(...noms: unknown[]): string {
  for (const n of noms) {
    if (typeof n !== "string") continue;
    const propre = [...n.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")].slice(0, 32).join("").trim();
    if (propre !== "") return propre;
  }
  return "Un Gaulois";
}

const rang = (s: Record<string, unknown>): number => (typeof s["position"] === "number" ? s["position"] : 0);

/** Les salons vocaux ouverts à tous, dans l'ordre de Discord, avec ceux qui y sont, robots exceptés. `null` : illisible. */
export function releveDesVocaux(guilde: Record<string, unknown>, guildId: string): SalonVocal[] | null {
  if (!Array.isArray(guilde["voice_states"]) || !Array.isArray(guilde["channels"])) return null;
  const tous = permissionsDeTous(liste(guilde["roles"]).find((r) => r["id"] === guildId), guildId);
  const publics = salonsVocauxPublics(guilde["channels"], guildId, tous);
  if (publics === null) return null;
  const salons = liste(guilde["channels"]);
  const parId = new Map(salons.map((s) => [s["id"], s]));
  const membres = new Map(liste(guilde["members"]).map((m) => [record(m["user"])?.["id"], m]));
  const presents = new Map<string, MembreEnVocal[]>();
  for (const etat of liste(guilde["voice_states"])) {
    const [id, salon] = [etat["user_id"], etat["channel_id"]];
    if (typeof id !== "string" || !/^[0-9]{17,20}$/.test(id) || typeof salon !== "string" || !publics.has(salon)) continue;
    const membre = membres.get(id) ?? record(etat["member"]);
    const user = record(membre?.["user"]);
    if (user?.["bot"] === true) continue;
    presents.set(salon, [...(presents.get(salon) ?? []), { discord: id, nom: nomPropre(membre?.["nick"], user?.["global_name"], user?.["username"]), direct: etat["self_stream"] === true }]);
  }
  const categorie = (s: Record<string, unknown>): number => {
    const parent = parId.get(s["parent_id"]);
    return parent ? rang(parent) : -1;
  };
  return salons
    .filter((s) => publics.has(String(s["id"])))
    .sort((a, b) => categorie(a) - categorie(b) || rang(a) - rang(b) || (String(a["id"]) < String(b["id"]) ? -1 : 1))
    .map((s) => ({
      id: String(s["id"]),
      nom: typeof s["name"] === "string" ? [...s["name"]].slice(0, 100).join("") : "",
      places: nombre(s["user_limit"]),
      afk: s["id"] === guilde["afk_channel_id"],
      membres: (presents.get(String(s["id"])) ?? []).sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    }));
}

/** Ceux qui sont dans chaque vocal du serveur, robots exceptés : pour les vocaux créés (`vocal.ts`), même fermés. */
export function presentsDuServeur(guilde: Record<string, unknown>): Record<string, string[]> {
  const robots = new Set(liste(guilde["members"]).flatMap((m) => (record(m["user"])?.["bot"] === true ? [record(m["user"])?.["id"]] : [])));
  const presents: Record<string, string[]> = {};
  for (const etat of liste(guilde["voice_states"])) {
    const [id, salon] = [etat["user_id"], etat["channel_id"]];
    if (typeof id === "string" && typeof salon === "string" && /^[0-9]{17,20}$/.test(id) && !robots.has(id)) (presents[salon] ??= []).push(id);
  }
  return presents;
}

/**
 * `{ ok: true, releve }` : `false` quand la base dit qu'aucun relevé n'est à faire. `suite` : ce que les vocaux créés font du
 * même relevé, une présentation du robot servant aux deux ; son échec ne retient pas celui du site.
 */
export async function vocauxTic(deps: Deps, suite?: (guilde: Record<string, unknown>) => Promise<void>): Promise<Response> {
  if (!deps.passerelle) return json({ ok: false, error: "robot" }, 503);
  const pris = await deps.rpc("vocaux_prendre", { p_reveil: deps.projectUrl ? `${deps.projectUrl}${REVEIL_PATH}` : null });
  if (pris?.["ok"] !== true) return json({ ok: false, error: "serveur" }, 503);
  if (pris["prendre"] !== true) return json({ ok: true, releve: false });

  const limite = record(record((await deps.discord("GET", "/gateway/bot"))?.body)?.["session_start_limit"]);
  if (typeof limite?.["remaining"] !== "number" || limite["remaining"] < RESTE_MIN) {
    deps.log(`vocaux : pas de présentation, reste ${String(limite?.["remaining"] ?? "inconnu")}`);
    return json({ ok: false, error: "limite" }, 503);
  }
  const [guilde, compte] = await Promise.all([deps.passerelle(), deps.discord("GET", `/guilds/${deps.guildId}?with_counts=true`)]);
  const salons = guilde ? releveDesVocaux(guilde, deps.guildId) : null;
  if (!guilde || !salons) return json({ ok: false, error: "discord" }, 503);
  const enLigne = nombre(record(compte?.body)?.["approximate_presence_count"]);
  const note = await deps.rpc("vocaux_noter", { p_salons: salons, p_en_ligne: enLigne > 0 ? enLigne : null });
  await suite?.(guilde).catch((e: unknown) => deps.log(`vocaux créés : ${e instanceof Error ? e.message : String(e)}`));
  return note?.["ok"] === true ? json({ ok: true, releve: true }) : json({ ok: false, error: "serveur" }, 503);
}
