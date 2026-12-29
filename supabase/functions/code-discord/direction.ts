/**
 * Les salons de la Direction (29 décembre 2026, demande du pilote : « que le bot reconnaisse tous les salons […] et arrêter de
 * devoir le mettre manuellement »).
 *
 * `POST …/code-discord/direction/tic` : la base l'appelle quand un admin ouvre les salons, en choisit un ou corrige un message.
 * Sans secret : la base seule dit ce qu'il y a à faire (`direction_prendre`), et le reçoit (`direction_noter`) ; un appel venu
 * d'ailleurs ne fait rien de plus. Un relevé des salons par minute au plus.
 *
 * Le robot fait quatre choses : relire les salons, les vocaux et les rôles ; dire où mène chaque webhook déjà réglé ; ouvrir un
 * webhook à lui dans le salon choisi (il lui faut « Gérer les webhooks ») ; corriger un message (PATCH, que pg_net ne sait pas
 * envoyer). Il ne lit aucun message. Migration `20261229000500_direction_messages_et_salons.sql`. N'importe d'`index.ts` que des
 * types.
 */
import type { Deps } from "./index.ts";
import { ADMINISTRATEUR, permissionsDeTous, salonsVocauxPublics, TYPE_CATEGORIE, TYPES_VOCAUX, VOIR_LE_SALON } from "./salons-publics.ts";

export const DIRECTION_TIC = "/direction/tic";
const GERER_LES_WEBHOOKS = 1n << 29n;
/** Les salons où l'on écrit : ordinaire (0) et d'annonces (5). Un forum demanderait un titre de fil. */
const TYPES_ECRITS: readonly number[] = [0, 5];
const NOM_DU_WEBHOOK = "Les Gaulois";
const LOGO = "/brand/badge.png";
const LIEN = /^https:\/\/discord\.com\/api(\/webhooks\/([0-9]{17,20})\/[A-Za-z0-9_-]{20,100}(?:\/messages\/[0-9]{17,20})?)$/;
const NUMERO = /^[0-9]{17,20}$/;

type Objet = Record<string, unknown>;
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const objet = (v: unknown): Objet | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Objet) : null);
const liste = (v: unknown): Objet[] => (Array.isArray(v) ? v.map(objet).filter((x) => x !== null) : []);
const bits = (v: unknown): bigint => (typeof v === "string" && /^[0-9]{1,30}$/.test(v) ? BigInt(v) : 0n);
const encodeBase64 = (octets: Uint8Array): string => {
  let t = "";
  for (let i = 0; i < octets.length; i += 0x8000) t += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(t);
};
const rang = (s: Objet): number => (typeof s["position"] === "number" ? s["position"] : 0);
const nom = (s: Objet): string => (typeof s["name"] === "string" ? [...s["name"]].slice(0, 100).join("") : "");

/** Les droits d'un membre dans un salon, dans l'ordre de Discord : @everyone, ses rôles ensemble, puis lui seul. */
export function droitsDansLeSalon(salon: Objet, guildId: string, roles: readonly Objet[], membre: { id: string; roles: readonly string[] }): bigint {
  const siens = new Set([guildId, ...membre.roles]);
  let d = roles.reduce((t, r) => (siens.has(String(r["id"])) ? t | bits(r["permissions"]) : t), 0n);
  if ((d & ADMINISTRATEUR) !== 0n) return ~0n;
  const reglages = liste(salon["permission_overwrites"]);
  const poser = (l: Objet[]): void => {
    d = (d & ~l.reduce((t, r) => t | bits(r["deny"]), 0n)) | l.reduce((t, r) => t | bits(r["allow"]), 0n);
  };
  poser(reglages.filter((r) => r["id"] === guildId));
  poser(reglages.filter((r) => r["id"] !== guildId && siens.has(String(r["id"]))));
  poser(reglages.filter((r) => r["id"] === membre.id));
  return d;
}

export interface ServeurLu {
  id: string;
  canaux: { id: string; nom: string; groupe: string; ouvre: boolean }[];
  vocaux: { id: string; nom: string; places: number }[];
  roles: { id: string; nom: string }[];
}

/** Les salons écrits que le robot voit, dans l'ordre de Discord ; les vocaux ouverts à tous ; les rôles. `null` : illisible. */
export function lireServeur(salons: unknown, rolesLus: unknown, membre: unknown, guildId: string, robot: string): ServeurLu | null {
  if (!Array.isArray(salons) || !Array.isArray(rolesLus) || !objet(membre)) return null;
  const [tousLesSalons, roles] = [liste(salons), liste(rolesLus)];
  const siens = objet(membre)?.["roles"];
  const lui = { id: robot, roles: Array.isArray(siens) ? siens.map(String) : [] };
  const publics = salonsVocauxPublics(salons, guildId, permissionsDeTous(roles.find((r) => r["id"] === guildId), guildId)) ?? new Set<string>();
  const parents = new Map(tousLesSalons.filter((s) => s["type"] === TYPE_CATEGORIE).map((s) => [s["id"], s]));
  const parent = (s: Objet): Objet | undefined => parents.get(s["parent_id"]);
  const ranges = tousLesSalons
    .filter((s) => NUMERO.test(String(s["id"])))
    .sort((a, b) => (parent(a) ? rang(parent(a)!) : -1) - (parent(b) ? rang(parent(b)!) : -1) || rang(a) - rang(b) || (String(a["id"]) < String(b["id"]) ? -1 : 1));
  return {
    id: guildId,
    canaux: ranges
      .filter((s) => TYPES_ECRITS.includes(s["type"] as number))
      .map((s) => ({ s, d: droitsDansLeSalon(s, guildId, roles, lui) }))
      .filter(({ d }) => (d & VOIR_LE_SALON) !== 0n)
      .map(({ s, d }) => ({ id: String(s["id"]), nom: nom(s), groupe: parent(s) ? nom(parent(s)!) : "", ouvre: (d & GERER_LES_WEBHOOKS) !== 0n })),
    vocaux: ranges
      .filter((s) => TYPES_VOCAUX.includes(s["type"] as number) && publics.has(String(s["id"])) && !/^afk$/i.test(nom(s).trim()))
      .map((s) => ({ id: String(s["id"]), nom: nom(s), places: typeof s["user_limit"] === "number" ? s["user_limit"] : 0 })),
    roles: roles
      .filter((r) => r["id"] !== guildId && r["managed"] !== true && NUMERO.test(String(r["id"])))
      .sort((a, b) => rang(b) - rang(a))
      .map((r) => ({ id: String(r["id"]), nom: nom(r) })),
  };
}

/** Un webhook neuf, avec le nom et le logo du clan. */
async function creer(canal: string, deps: Deps): Promise<Objet | null> {
  const logo = await deps.siteImage(LOGO);
  const avatar = logo ? `data:image/png;base64,${encodeBase64(logo)}` : undefined;
  return objet((await deps.discord("POST", `/channels/${canal}/webhooks`, { body: { name: NOM_DU_WEBHOOK, ...(avatar ? { avatar } : {}) }, reason: "Salon choisi dans la Direction du site" }))?.body);
}

/** Le webhook du robot dans un salon : le sien s'il y est déjà, sinon un nouveau. */
async function ouvrir(canal: string, deps: Deps): Promise<Objet> {
  const la = await deps.discord("GET", `/channels/${canal}/webhooks`);
  const deja = liste(la?.body).find((w) => w["application_id"] === deps.botId && typeof w["token"] === "string");
  const w = deja ?? (la?.status === 200 ? await creer(canal, deps) : objet(la?.body));
  const url = w && typeof w["token"] === "string" ? `https://discord.com/api/webhooks/${String(w["id"])}/${w["token"]}` : "";
  if (LIEN.test(url)) return { canal, url };
  const code = w?.["code"];
  return { canal, erreur: la === null ? "injoignable" : la.status === 403 || code === 50013 || code === 50001 ? "droit" : la.status === 404 ? "disparu" : code === 30007 ? "plein" : "refus" };
}

const corpsVide = { content: null, embeds: [], components: [] };

export async function directionTic(deps: Deps): Promise<Response> {
  if (!deps.serviceReady || deps.botId === "") return json({ ok: false, error: "robot" }, 503);
  const aFaire = await deps.rpc("direction_prendre", {});
  if (aFaire?.["ok"] !== true) return json({ ok: false, error: "serveur" }, 503);

  const lire = async (): Promise<ServeurLu | null> => {
    if (aFaire["relever"] !== true) return null;
    const [s, r, m] = await Promise.all([
      deps.discord("GET", `/guilds/${deps.guildId}/channels`),
      deps.discord("GET", `/guilds/${deps.guildId}/roles`),
      deps.discord("GET", `/guilds/${deps.guildId}/members/${deps.botId}`),
    ]);
    const lu = s?.status === 200 && r?.status === 200 && m?.status === 200 ? lireServeur(s.body, r.body, m.body, deps.guildId, deps.botId) : null;
    if (lu === null) deps.log("direction : salons illisibles");
    return lu;
  };
  const suivre = async (l: Objet): Promise<Objet | null> => {
    const lien = LIEN.exec(String(l["url"]));
    const rep = lien ? await deps.webhook("GET", lien[1]!) : null;
    if (!lien || !rep || (rep.status !== 200 && rep.status !== 404)) return null;
    const canal = objet(rep.body)?.["channel_id"];
    return { cle: l["cle"], webhook: lien[2], canal: typeof canal === "string" ? canal : null, statut: rep.status };
  };
  const corriger = async (c: Objet): Promise<Objet> => {
    const lien = LIEN.exec(String(c["url"]));
    const corps = objet(c["corps"]) ?? {};
    // Un message d'images en grand n'accepte ni texte ni carte ; pour les autres, ce qui n'est plus là doit être vidé.
    const grand = typeof corps["flags"] === "number" && (corps["flags"] & 32768) !== 0;
    const rep = lien ? await deps.webhook("PATCH", `${lien[1]}?with_components=true`, { body: grand ? corps : { ...corpsVide, ...corps } }) : null;
    return { id: c["id"], status: rep?.status ?? 0, erreur: rep && rep.status >= 400 ? JSON.stringify(rep.body).slice(0, 300) : null };
  };

  const [serveur, liens, ouverts, corriges] = await Promise.all([
    lire(),
    Promise.all(liste(aFaire["liens"]).map(suivre)),
    Promise.all((Array.isArray(aFaire["ouvrir"]) ? aFaire["ouvrir"] : []).filter((c): c is string => typeof c === "string" && NUMERO.test(c)).map((c) => ouvrir(c, deps))),
    Promise.all(liste(aFaire["corriger"]).map(corriger)),
  ]);
  const note = await deps.rpc("direction_noter", { p_serveur: serveur, p_liens: liens.filter((l) => l !== null), p_ouverts: ouverts, p_corriges: corriges });
  return note?.["ok"] === true ? json({ ok: true, releve: serveur !== null }) : json({ ok: false, error: "serveur" }, 503);
}
