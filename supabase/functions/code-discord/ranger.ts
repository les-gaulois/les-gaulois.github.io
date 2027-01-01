/**
 * /ranger (docs/direction/21-3-ranger-le-serveur.md) : le robot range les salons du Discord du clan, et un bouton remet tout.
 * Maquette « Le Discord rangé » validée par le pilote le 1er janvier 2027. Le plan se calcule dans `rangement.ts`.
 *
 * - Pour les admins et le fondateur du site seulement, vérifié en SQL à la commande et à chaque clic (`ranger_etat`).
 * - /ranger ne change rien : il montre ce qui changerait. Seul le bouton « Ranger » agit, et il relit le serveur avant.
 * - Comment c'était est gardé AVANT le premier changement (`ranger_commencer`). Si cela échoue, rien ne bouge.
 * - Aucun salon n'est supprimé. « Tout remettre » retire seulement les catégories que /ranger a créées, et seulement vides.
 * - Un salon que Discord refuse de changer est nommé dans la réponse ; relancer reprend là où c'en était.
 * - Le robot doit être administrateur le temps de ranger : sans cela, Discord ne lui montre pas les salons de l'équipe.
 *
 * N'importe d'`index.ts` que des types : `index.ts` importe ce fichier.
 */
import { lireServeur, type Serveur } from "./bilan.ts";
import type { Deps, DiscordReply } from "./index.ts";
import { CATEGORIES, enReglages, faireLePlan, photo, positions, type Avant, type Changement, type Lieu, type Plan, type Reglage } from "./rangement.ts";
import { PERMISSIONS as P } from "./tickets.ts";

export const RANGER_COMMAND_NAME = "ranger";
export const RANGER_PREFIX = "ranger:";

const EPHEMERAL = 64;
const COMPONENTS_V2 = 32768;
const CATEGORIE = 4;
const SNOWFLAKE = /^[0-9]{17,20}$/;
/** Discord accepte 4 000 signes de texte par message. */
const PLACE_DU_TEXTE = 3600;
/** Écrite au journal d'audit du serveur Discord. */
const RAISON = "/ranger";

export const RANGER_MESSAGES = {
  wrongPlace: "Le rangement ne se demande que dans le serveur Discord du clan.",
  forbidden: "Le rangement est réservé aux admins et au fondateur du site.",
  down: "Discord ou le site ne répond pas pour l'instant. Rien n'a changé. Réessayez dans un moment.",
  stale: "Ce bouton ne sert plus. Retapez /ranger.",
  busy: "Un rangement est déjà en cours. Attendez qu'il finisse, puis retapez /ranger.",
  nothing: "Rien à remettre : le serveur est déjà comme avant.",
  rights:
    "**Le robot ne voit pas tous les salons**\nDans Paramètres du serveur, Rôles, ouvrez le rôle du robot « Le Gaulois » et activez « Administrateur ». Vous pourrez le retirer juste après le rangement.",
  tidying: "**Rangement en cours**\nEnviron une demi-minute.",
  restoring: "**Remise en place en cours**\nEnviron une demi-minute.",
} as const;

type Loose = Record<string, unknown>;
const record = (v: unknown): Loose | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : null);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const pluriel = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;
/** Le nom d'un salon sans sa décoration de tête. */
const simple = (nom: string): string => nom.replace(/^[^\p{L}\p{N}]+/u, "") || nom;
const reussi = (r: DiscordReply | null): boolean => r !== null && r.status >= 200 && r.status < 300;

/* ---------- Les messages ---------- */

const bouton = (style: number, label: string, suite: string, disabled = false): Loose => ({ type: 2, style, label, custom_id: `${RANGER_PREFIX}${suite}`, disabled });
const message = (content: string, boutons: Loose[] = []): Loose => ({
  flags: COMPONENTS_V2,
  components: [{ type: 10, content }, ...(boutons.length > 0 ? [{ type: 1, components: boutons }] : [])],
  allowed_mentions: { parse: [] },
});

const vers = (plan: Plan, lieu: Lieu): Changement[] => plan.changements.filter((c) => c.lieu === lieu && c.vers !== undefined);
export const estRange = (plan: Plan): boolean => plan.creer.length === 0 && plan.changements.length === 0 && !plan.ordreAFaire;

/** Ce que dit /ranger avant de toucher à quoi que ce soit. */
export function resumeDuPlan(plan: Plan): string {
  const reserves = [
    ...plan.manques,
    ...plan.doubles.map((nom) => `Deux salons « ${simple(nom)} » : aucun des deux ne bouge`),
    ...plan.interdits.map((nom) => `« ${simple(nom)} » ne se cache pas : un rôle y est interdit exprès, et le ranger le lui ouvrirait`),
  ].map((l) => `⚠️ ${l}.`);
  if (estRange(plan)) return ["✅ **Le serveur est rangé**", ...reserves].join("\n");
  const archives = vers(plan, "archives").length;
  const clan = vers(plan, "clan").length;
  const caches = plan.changements.filter((c) => c.cache).length;
  const { avant, apres } = plan.comptes;
  return [
    ...(archives > 0 ? [`📦 **${pluriel(archives, "salon part", "salons partent")} aux archives**, que seule l'équipe voit.`] : []),
    ...(clan > 0 ? [`🛖 **${pluriel(clan, "salon va", "salons vont")} dans « ${CATEGORIES.clan.dit} »**.`] : []),
    ...(caches > 0 ? [`👁️ **${pluriel(caches, "salon ne se montre", "salons ne se montrent")} plus qu'aux membres**.`] : []),
    ...(archives + clan + caches === 0 ? ["🧹 **Il reste des noms ou un ordre à reprendre**."] : []),
    `Un visiteur verra ${apres.nouveau} salons au lieu de ${avant.nouveau}, un membre ${apres.membre} au lieu de ${avant.membre}.`,
    "Aucun salon n'est supprimé.",
    ...reserves,
  ].join("\n");
}

/** La liste, salon par salon. Un salon s'écrit `<#numéro>` : Discord le montre et l'ouvre d'un clic. */
export function detailDuPlan(plan: Plan): string {
  const liste = (changements: readonly Changement[]): string => changements.map((c) => `<#${c.id}>`).join(" ");
  const partie = (titre: string, contenu: string): string[] => (contenu === "" ? [] : [`**${titre}**\n${contenu}`]);
  const lieux = Object.keys(CATEGORIES) as Lieu[];
  const texte = [
    ...lieux.flatMap((l) => partie(`Dans « ${CATEGORIES[l].dit} »`, liste(vers(plan, l)))),
    ...partie("Seulement pour les membres", liste(plan.changements.filter((c) => c.cache))),
    ...partie(
      "Nouveaux noms",
      plan.changements
        .filter((c) => c.nom !== undefined)
        .map((c) => `${simple(c.avant.nom)} devient ${simple(c.nom!)}`)
        .join("\n"),
    ),
  ].join("\n\n");
  return texte === "" ? resumeDuPlan(plan) : texte.slice(0, PLACE_DU_TEXTE);
}

export const planMessage = (plan: Plan, aRemettre: boolean, detail: boolean): Loose =>
  message(detail ? detailDuPlan(plan) : resumeDuPlan(plan), [
    bouton(3, "Ranger", "faire", estRange(plan)),
    detail ? bouton(2, "Retour", "voir") : bouton(2, "Voir le détail", "detail", estRange(plan)),
    bouton(4, "Tout remettre", "remettre", !aRemettre),
  ]);

export interface Echec {
  nom: string;
  /** Discord ne laisse changer le nom d'un salon que deux fois par dix minutes. */
  attendre: boolean;
}
/** La fin : ce qui est fait, ce que Discord a refusé, et ce qui reste à faire à la main. */
export function finMessage(remis: boolean, faits: number, echecs: readonly Echec[], suite: readonly string[]): Loose {
  const noms = [...new Set(echecs.map((e) => simple(e.nom)))];
  const titre = echecs.length === 0 ? (remis ? "✅ **Tout est remis comme avant**" : "✅ **Le serveur est rangé**") : `⚠️ **${remis ? "Pas encore tout remis" : "Pas encore tout rangé"}**`;
  const texte = [
    titre,
    `${pluriel(faits, "salon changé", "salons changés")}.`,
    ...(noms.length > 0 ? [`Discord a refusé : ${noms.join(", ")}.`, echecs.some((e) => e.attendre) ? "Il demande d'attendre : relancez dans dix minutes." : "Relancez : le robot reprend où il en est."] : []),
    ...suite,
  ].join("\n");
  return message(texte.slice(0, PLACE_DU_TEXTE), remis ? [bouton(2, echecs.length > 0 ? "Réessayer" : "Revoir le plan", echecs.length > 0 ? "remettre" : "voir")] : [...(echecs.length > 0 ? [bouton(3, "Réessayer", "faire")] : []), bouton(4, "Tout remettre", "remettre")]);
}

/* ---------- Discord ---------- */

interface Lu {
  serveur: Serveur;
  /** Le robot a le droit « Administrateur » : il voit et change tous les salons. */
  administre: boolean;
}
async function lire(deps: Deps): Promise<Lu | null> {
  const [guilde, salons, moi] = await Promise.all([
    deps.discord("GET", `/guilds/${deps.guildId}`),
    deps.discord("GET", `/guilds/${deps.guildId}/channels`),
    deps.discord("GET", `/guilds/${deps.guildId}/members/${deps.botId}`),
  ]);
  const serveur = guilde?.status === 200 && salons?.status === 200 ? lireServeur(guilde.body, salons.body) : null;
  const roles = moi?.status === 200 ? record(moi.body)?.["roles"] : null;
  if (!serveur || !Array.isArray(roles)) return null;
  return { serveur, administre: serveur.roles.some((r) => (r.id === serveur.id || roles.includes(r.id)) && (r.permissions & P.ADMINISTRATOR) !== 0n) };
}

/**
 * Change un salon. Le nom part à part : Discord le limite à deux fois par dix minutes, et son refus ne doit pas empêcher le
 * salon de changer de place.
 */
async function changer(deps: Deps, id: string, nomActuel: string, place: Loose, nom: string | undefined): Promise<Echec | null> {
  if (Object.keys(place).length > 0) {
    const r = await deps.discord("PATCH", `/channels/${id}`, { body: place, reason: RAISON });
    if (!reussi(r)) return { nom: nomActuel, attendre: r?.status === 429 };
  }
  if (nom !== undefined) {
    const r = await deps.discord("PATCH", `/channels/${id}`, { body: { name: nom }, reason: RAISON });
    if (!reussi(r)) return { nom: nomActuel, attendre: r?.status === 429 };
  }
  return null;
}

/** Une note au serveur, essayée deux fois. */
async function noter(deps: Deps, nom: string, args: Loose): Promise<boolean> {
  if ((await deps.rpc(nom, args))?.["ok"] === true) return true;
  await deps.sleep(1000);
  const ok = (await deps.rpc(nom, args))?.["ok"] === true;
  if (!ok) deps.log(`ranger : ${nom} n'a pas répondu`);
  return ok;
}

/** Fait le plan. Les catégories d'abord : sans sa catégorie, un salon ne bouge pas. */
async function ranger(deps: Deps, plan: Plan): Promise<{ faits: number; echecs: Echec[] }> {
  const echecs: Echec[] = [];
  const crees: Partial<Record<Lieu, string>> = {};
  for (const c of plan.creer) {
    const r = await deps.discord("POST", `/guilds/${deps.guildId}/channels`, { body: { name: c.nom, type: CATEGORIE, permission_overwrites: enReglages(c.reglages) }, reason: RAISON });
    const id = text(record(r?.body)?.["id"]);
    if (!reussi(r) || !SNOWFLAKE.test(id)) {
      echecs.push({ nom: c.nom, attendre: r?.status === 429 });
      continue;
    }
    // Notée avant de s'en servir : « Tout remettre » doit la connaître. Pas notée, elle repart, encore vide.
    if (await noter(deps, "ranger_noter", { p_crees: { [c.lieu]: id } })) crees[c.lieu] = id;
    else {
      await deps.discord("DELETE", `/channels/${id}`, { reason: RAISON });
      echecs.push({ nom: c.nom, attendre: false });
    }
  }
  let faits = 0;
  for (const c of plan.changements) {
    const parent = c.vers === undefined ? undefined : "id" in c.vers ? c.vers.id : crees[c.vers.creer];
    if (c.vers !== undefined && parent === undefined) continue;
    const echec = await changer(deps, c.id, c.avant.nom, { ...(parent === undefined ? {} : { parent_id: parent }), ...(c.reglages ? { permission_overwrites: enReglages(c.reglages) } : {}) }, c.nom);
    if (echec) echecs.push(echec);
    else faits++;
  }
  const ordre = await deps.discord("PATCH", `/guilds/${deps.guildId}/channels`, { body: positions(plan, crees), reason: RAISON });
  if (!reussi(ordre)) echecs.push({ nom: "l'ordre des salons", attendre: ordre?.status === 429 });
  return { faits, echecs };
}

/** Ce que le serveur avait gardé, relu sans lui faire confiance. */
export function lireAvant(v: unknown): { salons: Map<string, Avant>; positions: Map<string, number> } | null {
  const o = record(v);
  const salons = record(o?.["salons"]);
  const rangs = record(o?.["positions"]);
  if (!salons || !rangs) return null;
  const lus = new Map<string, Avant>();
  for (const [id, brut] of Object.entries(salons)) {
    const a = record(brut);
    const parent = a?.["parent"];
    const reglages = a?.["reglages"];
    if (!a || !SNOWFLAKE.test(id) || text(a["nom"]) === "" || !Array.isArray(reglages) || (parent !== null && !SNOWFLAKE.test(text(parent)))) return null;
    lus.set(id, {
      nom: text(a["nom"]),
      parent: parent === null ? null : text(parent),
      position: typeof a["position"] === "number" ? a["position"] : 0,
      reglages: reglages.flatMap((r): Reglage[] => {
        const l = record(r);
        return l && SNOWFLAKE.test(text(l["id"])) && (l["type"] === 0 || l["type"] === 1) ? [{ id: text(l["id"]), type: l["type"], allow: text(l["allow"]) || "0", deny: text(l["deny"]) || "0" }] : [];
      }),
    });
  }
  return { salons: lus, positions: new Map(Object.entries(rangs).flatMap(([id, n]) => (SNOWFLAKE.test(id) && typeof n === "number" ? [[id, n] as const] : []))) };
}

const empreinte = (l: readonly Reglage[]): string => l.map((r) => `${r.type}:${r.id}:${r.allow}:${r.deny}`).sort().join();

/** Remet chaque salon touché comme il était. Un salon ou un rôle supprimé depuis est laissé de côté. */
async function remettre(deps: Deps, s: Serveur, avant: NonNullable<ReturnType<typeof lireAvant>>, crees: readonly string[]): Promise<{ faits: number; echecs: Echec[]; gardees: string[] }> {
  const echecs: Echec[] = [];
  const existe = new Map(s.salons.map((c) => [c.id, c]));
  const roles = new Set(s.roles.map((r) => r.id));
  let faits = 0;
  for (const [id, a] of avant.salons) {
    const c = existe.get(id);
    if (!c) continue;
    const reglages = a.reglages.filter((r) => r.type === 1 || roles.has(r.id));
    const place = {
      ...(a.parent !== c.parentId && (a.parent === null || existe.has(a.parent)) ? { parent_id: a.parent } : {}),
      ...(empreinte(reglages) !== empreinte(enReglages(c.overwrites)) ? { permission_overwrites: reglages } : {}),
    };
    const nom = a.nom === c.name ? undefined : a.nom;
    if (Object.keys(place).length === 0 && nom === undefined) continue;
    const echec = await changer(deps, id, c.name, place, nom);
    if (echec) echecs.push(echec);
    else faits++;
  }
  const rangs = [...avant.positions].filter(([id]) => existe.has(id)).map(([id, position]) => ({ id, position }));
  if (rangs.length > 0) {
    const ordre = await deps.discord("PATCH", `/guilds/${deps.guildId}/channels`, { body: rangs, reason: RAISON });
    if (!reussi(ordre)) echecs.push({ nom: "l'ordre des salons", attendre: ordre?.status === 429 });
  }
  // Une catégorie créée par /ranger s'en va si elle est vide, sur une lecture faite après les remises.
  const presentes = crees.filter((id) => existe.get(id)?.type === CATEGORIE);
  const apres = presentes.length > 0 ? (await lire(deps))?.serveur.salons : [];
  const gardees: string[] = [];
  for (const id of presentes) {
    const nom = existe.get(id)!.name;
    // Pas relue ou pas retirée : tout reste gardé, et « Réessayer » la reprendra.
    if (!apres) echecs.push({ nom, attendre: false });
    else if (apres.some((c) => c.parentId === id)) {
      // Un salon que Discord a refusé de ressortir est déjà dans les échecs : seul un salon de l'équipe fait garder la catégorie.
      if (apres.some((c) => c.parentId === id && !avant.salons.has(c.id))) gardees.push(nom);
    }
    else if (apres.some((c) => c.id === id)) {
      const r = await deps.discord("DELETE", `/channels/${id}`, { reason: RAISON });
      if (!reussi(r) && r?.status !== 404) echecs.push({ nom, attendre: r?.status === 429 });
    }
  }
  return { faits, echecs, gardees };
}

/* ---------- La commande et ses boutons ---------- */

type Quoi = "voir" | "detail" | "faire" | "remettre";
const QUOI: readonly Quoi[] = ["voir", "detail", "faire", "remettre"];

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });
const ephemeral = (content: string): Response => json({ type: 4, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } } });

/** Écrit la réponse ; une seconde fois si Discord ne la connaît pas encore (404), tombe (5xx) ou ne répond pas. */
async function repondre(deps: Deps, hook: string, body: Loose): Promise<void> {
  const premier = await deps.webhook("PATCH", hook, { body });
  if (premier !== null && premier.status !== 404 && premier.status < 500) return;
  await deps.sleep(1000);
  await deps.webhook("PATCH", hook, { body });
}

const refus = (error: unknown): string => (error === "forbidden" ? RANGER_MESSAGES.forbidden : error === "en_cours" ? RANGER_MESSAGES.busy : error === "rien" ? RANGER_MESSAGES.nothing : RANGER_MESSAGES.down);

/** Ce que le robot ne fait pas à la place de l'équipe. */
function aFaireEnsuite(plan: Plan): string[] {
  const boosters = plan.changements.some((c) => c.lieu === "archives" && /boosters$/i.test(c.avant.nom));
  return ["Il reste à retirer « Administrateur » au rôle du robot « Le Gaulois ».", ...(boosters ? ["Et à taper /boosters dans mon-gaulois, pour y poser le panneau."] : [])];
}

async function preparer(deps: Deps, hook: string, qui: string, quoi: Quoi): Promise<void> {
  const dire = (contenu: string, boutons: Loose[] = []): Promise<void> => repondre(deps, hook, message(contenu, boutons));
  // L'accès d'abord : rien n'est lu chez Discord pour qui n'y a pas droit.
  const etat = await deps.rpc("ranger_etat", { p_discord: qui });
  if (etat?.["ok"] !== true) return dire(RANGER_MESSAGES.down);
  if (etat["admin"] !== true) return dire(RANGER_MESSAGES.forbidden);
  if (etat["en_cours"] === true) return dire(RANGER_MESSAGES.busy);
  const lu = await lire(deps);
  if (!lu) return dire(RANGER_MESSAGES.down);
  if (!lu.administre) return dire(RANGER_MESSAGES.rights, [bouton(1, "C'est fait", quoi === "remettre" ? "remettre" : "voir")]);

  if (quoi === "remettre") {
    const repris = await deps.rpc("ranger_reprendre", { p_discord: qui });
    if (repris?.["ok"] !== true) return dire(refus(repris?.["error"]));
    const avant = lireAvant(repris["avant"]);
    const crees = Object.values(record(repris["crees"]) ?? {}).map(text).filter((id) => SNOWFLAKE.test(id));
    if (!avant) {
      deps.log("ranger : le rangement gardé est illisible");
      await deps.rpc("ranger_finir", { p_discord: qui, p_remis: false, p_salons: 0 });
      return dire(RANGER_MESSAGES.down);
    }
    await dire(RANGER_MESSAGES.restoring);
    const { faits, echecs, gardees } = await remettre(deps, lu.serveur, avant, crees);
    await noter(deps, "ranger_finir", { p_discord: qui, p_remis: echecs.length === 0, p_salons: faits });
    const restent = gardees.map((nom) => `« ${simple(nom)} » reste : un autre salon y a été mis depuis.`);
    return repondre(deps, hook, finMessage(true, faits, echecs, [...restent, ...(echecs.length === 0 ? ["Il reste à retirer « Administrateur » au rôle du robot « Le Gaulois »."] : [])]));
  }

  const plan = faireLePlan(lu.serveur);
  if (quoi !== "faire" || estRange(plan)) return repondre(deps, hook, planMessage(plan, etat["a_remettre"] === true, quoi === "detail"));
  const commence = await deps.rpc("ranger_commencer", { p_discord: qui, p_avant: photo(lu.serveur, plan) });
  if (commence?.["ok"] !== true) return dire(refus(commence?.["error"]));
  await dire(RANGER_MESSAGES.tidying);
  const { faits, echecs } = await ranger(deps, plan);
  await noter(deps, "ranger_finir", { p_discord: qui, p_remis: false, p_salons: faits });
  return repondre(deps, hook, finMessage(false, faits, echecs, echecs.length === 0 ? aFaireEnsuite(plan) : []));
}

function lancer(interaction: Loose, deps: Deps, quoi: Quoi, attente: Loose): Response {
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId) return ephemeral(RANGER_MESSAGES.wrongPlace);
  const qui = text(record(record(interaction["member"])?.["user"])?.["id"]);
  const app = text(interaction["application_id"]);
  const token = text(interaction["token"]);
  if (!SNOWFLAKE.test(qui) || !SNOWFLAKE.test(app) || !/^[A-Za-z0-9._-]{1,500}$/.test(token)) return ephemeral(RANGER_MESSAGES.wrongPlace);
  deps.background(preparer(deps, `/webhooks/${app}/${token}/messages/@original`, qui, quoi));
  return json(attente);
}

/** La commande : une réponse d'attente que seul le demandeur voit, puis le plan. Elle ne change rien. */
export const rangerCommand = (interaction: Loose, deps: Deps): Response => lancer(interaction, deps, "voir", { type: 5, data: { flags: EPHEMERAL } });

/** Un bouton du plan : la réponse prend la place du message (6 : rien ne change en attendant). */
export function rangerInteraction(interaction: Loose, customId: string, deps: Deps): Response {
  const quoi = QUOI.find((q) => q === customId.slice(RANGER_PREFIX.length));
  return quoi === undefined ? ephemeral(RANGER_MESSAGES.stale) : lancer(interaction, deps, quoi, { type: 6 });
}
