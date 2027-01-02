/**
 * /ranger (docs/direction/21-3-ranger-le-serveur.md) : le robot range les salons du Discord du clan, et un bouton remet tout.
 * Maquette « Le Discord rangé » validée par le pilote le 1er janvier 2027. Le plan se calcule dans `rangement.ts`.
 *
 * - Pour les admins et le fondateur du site seulement, vérifié en SQL à la commande et à chaque clic (`ranger_etat`).
 * - /ranger ne change rien : il montre ce qui changerait. Seul le bouton « Ranger » agit, et il relit le serveur avant.
 * - Comment c'était est gardé AVANT le premier changement (`ranger_commencer`). Si cela échoue, rien ne bouge.
 * - Aucun salon n'est supprimé. « Tout remettre » retire seulement ce que /ranger a créé, et seulement si personne ne s'en est
 *   servi : une catégorie vide, un salon où seul le robot a écrit, le rôle du robot.
 * - À la fin, il note où sont les salons (`salons_lieux_noter`) : le réveil du robot y pose les panneaux, un par minute
 *   (`panneaux.ts`). Dessiner une image coûte trop pour les poser tous d'un coup.
 * - Un salon que Discord refuse de changer est nommé dans la réponse ; relancer reprend là où c'en était, même si seuls les
 *   messages à faire suivre ou la liste des salons du robot manquaient (`resteAFinir`).
 * - Le robot doit être administrateur le temps de ranger : sans cela, Discord ne lui montre pas les salons de l'équipe.
 *
 * N'importe d'`index.ts` que des types : `index.ts` importe ce fichier.
 */
import { lireServeur, type Serveur } from "./bilan.ts";
import type { Deps, DiscordReply } from "./index.ts";
import { CATEGORIES, enReglages, faireLePlan, NEUF, photo, positions, ROLE_DU_ROBOT, type Avant, type Changement, type Lieu, type Plan, type Reglage, type Robot } from "./rangement.ts";
import { oublierLesEffaces } from "./panneaux.ts";
import { lireLesLieux } from "./reponses.ts";
import { PERMISSIONS as P } from "./tickets.ts";

export const RANGER_COMMAND_NAME = "ranger";
export const RANGER_PREFIX = "ranger:";

const EPHEMERAL = 64;
const COMPONENTS_V2 = 32768;
const CATEGORIE = 4;
const ECRIT = 0;
const SNOWFLAKE = /^[0-9]{17,20}$/;
/** Discord accepte 4 000 signes de texte par message. */
const PLACE_DU_TEXTE = 3600;
/** Ce que « Tout remettre » retrouve, en plus des catégories : le rôle du robot, ses salons, et d'où vient un webhook. */
const OUTILS = "outils";
const SALONS_CREES = ["creer", "panel"] as const;
const WEBHOOK = "webhook:";
/** Les droits qu'avait déjà le rôle du robot, s'il existait. */
const DROITS_D_AVANT = "droits:";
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
export const estRange = (plan: Plan): boolean => plan.creer.length + plan.neufs.length + plan.changements.length === 0 && !plan.outils && !plan.ordreAFaire;

/** Les salons sont rangés, mais le robot ne sait pas encore où il travaille : le rangement s'est arrêté avant la fin. */
const resteAFinir = async (plan: Plan, deps: Deps): Promise<boolean> => {
  const notes: Readonly<Record<string, string>> = await lireLesLieux(deps);
  return Object.entries(plan.lieux).some(([lieu, id]) => notes[lieu] !== id);
};

/** Un rôle s'écrit `<@&numéro>` : Discord le montre à sa couleur, et le message ne prévient personne. */
const ROLES_DITS = 10;
const rolesEcrits = (ids: readonly string[]): string => ids.map((id) => `<@&${id}>`).join(" ");
/** Au plus dix rôles, le reste compté. « Voir le détail » dit, salon par salon, ceux qui verront. */
const comptentComme = (qui: string, ids: readonly string[]): string[] =>
  ids.length === 0 ? [] : [`Comptent comme ${qui} : ${rolesEcrits(ids.slice(0, ROLES_DITS))}${ids.length > ROLES_DITS ? ` et ${pluriel(ids.length - ROLES_DITS, "autre", "autres")}` : ""}.`];

/** Ce que dit /ranger avant de toucher à quoi que ce soit. */
export function resumeDuPlan(plan: Plan, aFinir = false): string {
  const reserves = [
    ...plan.manques,
    ...plan.doubles.map((nom) => `Deux salons « ${simple(nom)} » : aucun des deux ne bouge`),
    ...plan.interdits.map((nom) => `« ${simple(nom)} » ne se cache pas : un rôle y est interdit exprès, et le ranger le lui ouvrirait`),
  ].map((l) => `⚠️ ${l}.`);
  if (estRange(plan)) return [aFinir ? "🔧 **Les salons sont rangés, mais le robot ne sait pas encore où poser ses panneaux**. Cliquez « Ranger » pour finir." : "✅ **Le serveur est rangé**", ...reserves].join("\n");
  const archives = vers(plan, "archives").length;
  const clan = vers(plan, "clan").filter((c) => !c.sort).length;
  const sortis = plan.changements.filter((c) => c.sort);
  const redevenus = plan.changements.filter((c) => c.redevient);
  const caches = plan.changements.filter((c) => c.cache === "membres").length;
  const { avant, apres } = plan.comptes;
  return [
    ...(archives > 0 ? [`📦 **${pluriel(archives, "salon part", "salons partent")} aux archives**, cachées aux membres.`] : []),
    ...(clan > 0 ? [`🛖 **${pluriel(clan, "salon va", "salons vont")} dans « ${CATEGORIES.clan.dit} »**.`] : []),
    ...(sortis.length > 0 ? [`📤 **${pluriel(sortis.length, "salon sort", "salons sortent")} des archives** : ${sortis.map((c) => simple(c.nom ?? c.avant.nom)).join(", ")}.`] : []),
    ...redevenus.map((c) => `✏️ **${simple(c.avant.nom)} redevient ${simple(c.nom!)}**.`),
    ...(caches > 0 ? [`👁️ **${pluriel(caches, "salon se cache", "salons se cachent")} aux visiteurs**, pas aux membres.`] : []),
    ...(plan.neufs.length > 0 ? [`✨ **${pluriel(plan.neufs.length, "salon naît", "salons naissent")}** : ${plan.neufs.map((n) => simple(n.nom)).join(", ")}.`] : []),
    ...(archives + clan + sortis.length + redevenus.length + caches + plan.neufs.length === 0 ? ["🧹 **Il reste des noms, un ordre ou des droits à reprendre**."] : []),
    ...(plan.outils ? [`🔧 Le robot reçoit le rôle « ${ROLE_DU_ROBOT} », pour continuer sans « Administrateur ».`] : []),
    `Un visiteur verra ${apres.nouveau} salons au lieu de ${avant.nouveau}, un membre ${apres.membre} au lieu de ${avant.membre}.`,
    ...comptentComme("membres", plan.roles.membres),
    ...comptentComme("équipe", plan.roles.equipe),
    "Aucun salon n'est supprimé.",
    ...reserves,
  ].join("\n");
}

/** La liste, salon par salon. Un salon s'écrit `<#numéro>` : Discord le montre et l'ouvre d'un clic. */
export function detailDuPlan(plan: Plan): string {
  const liste = (changements: readonly Changement[]): string => changements.map((c) => `<#${c.id}>`).join(" ");
  const salon = (id: string): string => (id.startsWith(NEUF) ? simple(plan.neufs.find((n) => `${NEUF}${n.lieu}` === id)?.nom ?? "") : `<#${id}>`);
  const partie = (titre: string, contenu: string): string[] => (contenu === "" ? [] : [`**${titre}**\n${contenu}`]);
  const lieux = Object.keys(CATEGORIES) as Lieu[];
  const texte = [
    // D'abord ce qui se vérifie avant de cliquer : un message trop long se coupe par la fin.
    ...partie("Qui verra quoi, en plus des administrateurs, des robots et des accès donnés à une personne", plan.acces.map((a) => `${a.salons.map(salon).join(" ")} : ${a.roles.length > 0 ? rolesEcrits(a.roles) : "aucun rôle"}`).join("\n")),
    ...lieux.flatMap((l) => partie(`Dans « ${CATEGORIES[l].dit} »`, liste(vers(plan, l)))),
    ...partie("Ouvert à tous les soirs d'événement", liste(plan.changements.filter((c) => c.cache === "equipe" && c.lieu === "vocal"))),
    ...partie(
      "Nouveaux noms",
      plan.changements
        .filter((c) => c.nom !== undefined && simple(c.nom) !== simple(c.avant.nom))
        .map((c) => `${simple(c.avant.nom)} devient ${simple(c.nom!)}`)
        .join("\n"),
    ),
  ].join("\n\n");
  if (texte === "") return resumeDuPlan(plan);
  // Coupé entre deux lignes : une moitié de numéro ne dirait rien.
  return texte.length <= PLACE_DU_TEXTE ? texte : `${texte.slice(0, texte.lastIndexOf("\n", PLACE_DU_TEXTE)).trimEnd()}\n⚠️ La suite ne tient pas dans ce message.`;
}

export const planMessage = (plan: Plan, aRemettre: boolean, detail: boolean, aFinir = false): Loose =>
  message(detail ? detailDuPlan(plan) : resumeDuPlan(plan, aFinir), [
    bouton(3, "Ranger", "faire", estRange(plan) && !aFinir),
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
  robot: Robot;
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
  const robot = { id: deps.botId, roles: roles.map(text) };
  return { serveur, robot, administre: serveur.roles.some((r) => (r.id === serveur.id || roles.includes(r.id)) && (r.permissions & P.ADMINISTRATOR) !== 0n) };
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

/** Le rôle du robot, créé ou complété, puis donné. Il doit l'avoir avant que « Administrateur » lui soit retiré. */
async function donnerLeRole(deps: Deps, outils: NonNullable<Plan["outils"]>): Promise<Echec | null> {
  const rate = (r: DiscordReply | null): Echec => ({ nom: `le rôle « ${ROLE_DU_ROBOT} »`, attendre: r?.status === 429 });
  const body = { name: ROLE_DU_ROBOT, permissions: String(outils.droits) };
  if (outils.id !== null && outils.avant !== undefined && !(await noter(deps, "ranger_noter", { p_crees: { [`${DROITS_D_AVANT}${outils.id}`]: String(outils.avant) } }))) return rate(null);
  const r = outils.id === null ? await deps.discord("POST", `/guilds/${deps.guildId}/roles`, { body, reason: RAISON }) : await deps.discord("PATCH", `/guilds/${deps.guildId}/roles/${outils.id}`, { body, reason: RAISON });
  const id = text(record(r?.body)?.["id"]);
  if (!reussi(r) || !SNOWFLAKE.test(id)) return rate(r);
  if (outils.id === null && !(await noter(deps, "ranger_noter", { p_crees: { [OUTILS]: id } }))) {
    await deps.discord("DELETE", `/guilds/${deps.guildId}/roles/${id}`, { reason: RAISON });
    return rate(null);
  }
  const donne = await deps.discord("PUT", `/guilds/${deps.guildId}/members/${deps.botId}/roles/${id}`, { reason: RAISON });
  return reussi(donne) ? null : rate(donne);
}

/** Ce qui écrit dans un salon écrit désormais dans un autre : ses webhooks déménagent. « Tout remettre » les ramène. */
async function demenager(deps: Deps, webhook: string, de: string, vers: string): Promise<boolean> {
  if (!(await noter(deps, "ranger_noter", { p_crees: { [`${WEBHOOK}${webhook}`]: de } }))) return false;
  return reussi(await deps.discord("PATCH", `/webhooks/${webhook}`, { body: { channel_id: vers }, reason: RAISON }));
}

/** Les annonces d'opl suivent dans opl, les demandes d'adhésion et les sauvegardes dans panel. Ce qui n'a pas pu se dit. */
async function demenagerLesMessages(deps: Deps, plan: Plan, lieux: Readonly<Record<string, string>>): Promise<string[]> {
  const suite: string[] = [];
  const { opl, panel } = lieux;
  if (plan.annonceOpl && opl) {
    const la = await deps.discord("GET", `/channels/${plan.annonceOpl}/webhooks`);
    let rate = la?.status !== 200;
    for (const w of Array.isArray(la?.body) ? la.body.map((x) => text(record(x)?.["id"])).filter((id) => SNOWFLAKE.test(id)) : []) if (!(await demenager(deps, w, plan.annonceOpl, opl))) rate = true;
    if (rate) suite.push(`Si un webhook écrit dans annonce-opl, déplacez-le vers <#${opl}> : Modifier le salon, Intégrations, Webhooks.`);
  }
  if (panel) {
    const d = await deps.rpc("ranger_demandes", {});
    const [webhook, canal] = [text(d?.["webhook"]), text(d?.["canal"])];
    const fait = d?.["ok"] === true && (d["webhook"] === null || canal === panel || (SNOWFLAKE.test(webhook) && SNOWFLAKE.test(canal) && (await demenager(deps, webhook, canal, panel))));
    if (!fait || d["partage"] === true) suite.push(`Pour recevoir les demandes dans <#${panel}>, choisissez ce salon dans la Direction du site, onglet Discord.`);
  }
  return suite;
}

/** Fait le plan. Le rôle du robot et les catégories d'abord : sans sa catégorie, un salon ne bouge pas. */
async function ranger(deps: Deps, plan: Plan): Promise<{ faits: number; echecs: Echec[]; suite: string[] }> {
  const echecs: Echec[] = [];
  const crees: Record<string, string> = {};
  const sansRole = plan.outils ? await donnerLeRole(deps, plan.outils) : null;
  if (sansRole) echecs.push(sansRole);
  const creer = async (lieu: string, nom: string, body: Loose): Promise<void> => {
    const r = await deps.discord("POST", `/guilds/${deps.guildId}/channels`, { body: { name: nom, ...body }, reason: RAISON });
    const id = text(record(r?.body)?.["id"]);
    if (!reussi(r) || !SNOWFLAKE.test(id)) return void echecs.push({ nom, attendre: r?.status === 429 });
    // Noté avant de s'en servir : « Tout remettre » doit le connaître. Pas noté, il repart, encore vide.
    if (await noter(deps, "ranger_noter", { p_crees: { [lieu]: id } })) crees[lieu] = id;
    else {
      await deps.discord("DELETE", `/channels/${id}`, { reason: RAISON });
      echecs.push({ nom, attendre: false });
    }
  };
  for (const c of plan.creer) await creer(c.lieu, c.nom, { type: CATEGORIE, permission_overwrites: enReglages(c.reglages) });
  for (const n of plan.neufs) await creer(n.lieu, n.nom, { type: ECRIT, parent_id: n.parent, topic: n.sujet, permission_overwrites: enReglages(n.reglages) });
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
  const lieux = Object.fromEntries(
    Object.entries(plan.lieux).flatMap(([lieu, id]) => {
      const vrai = id.startsWith(NEUF) ? crees[id.slice(NEUF.length)] : id;
      return vrai === undefined ? [] : [[lieu, vrai]];
    }),
  );
  const suite = await demenagerLesMessages(deps, plan, lieux);
  await oublierLesEffaces(deps);
  // En dernier : un rangement arrêté avant cette ligne se voit (`resteAFinir`) et se finit en relançant.
  if (!(await noter(deps, "salons_lieux_noter", { p_lieux: lieux }))) echecs.push({ nom: "la liste des salons du robot", attendre: false });
  return { faits, echecs, suite };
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
async function remettre(deps: Deps, s: Serveur, avant: NonNullable<ReturnType<typeof lireAvant>>, crees: Readonly<Record<string, string>>): Promise<{ faits: number; echecs: Echec[]; gardees: string[] }> {
  const echecs: Echec[] = [];
  // Le robot s'arrête d'abord : plus de salut, de panneau ni de vocal dans des salons qui repartent.
  if (!(await noter(deps, "salons_lieux_noter", { p_lieux: {} }))) echecs.push({ nom: "la liste des salons du robot", attendre: false });
  const existe = new Map(s.salons.map((c) => [c.id, c]));
  // Un webhook part avec son salon : il revient chez lui avant. Disparu, il n'y a rien à ramener ; son salon d'avant supprimé à
  // la main (info-site-gal, 2 janvier 2027), il reste dans le panel, qui reste avec lui.
  let sansRetour = false;
  for (const [cle, de] of Object.entries(crees)) {
    if (!cle.startsWith(WEBHOOK)) continue;
    if (!existe.has(de)) {
      sansRetour = true;
      continue;
    }
    const r = await deps.discord("PATCH", `/webhooks/${cle.slice(WEBHOOK.length)}`, { body: { channel_id: de }, reason: RAISON });
    if (!reussi(r) && r?.status !== 404) echecs.push({ nom: "un webhook", attendre: r?.status === 429 });
  }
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
  const presentes = Object.keys(CATEGORIES).flatMap((l) => (crees[l] && existe.get(crees[l])?.type === CATEGORIE ? [crees[l]] : []));
  const apres = presentes.length > 0 ? (await lire(deps))?.serveur.salons : [];
  const gardees: string[] = [];
  for (const lieu of SALONS_CREES) {
    const c = existe.get(crees[lieu] ?? "");
    if (!c) continue;
    if (sansRetour && lieu === "panel") {
      gardees.push(`« ${simple(c.name)} » reste : les demandes d'adhésion y arrivent.`);
      continue;
    }
    const lus = await deps.discord("GET", `/channels/${c.id}/messages?limit=100`);
    // Un message d'un autre que le robot (un joueur, une demande d'adhésion), ou trop pour tout lire : il reste.
    if (lus?.status !== 200 || !Array.isArray(lus.body) || echecs.some((e) => e.nom === "un webhook")) echecs.push({ nom: c.name, attendre: false });
    else if (lus.body.length >= 100 || lus.body.some((m) => text(record(record(m)?.["author"])?.["id"]) !== deps.botId)) gardees.push(`« ${simple(c.name)} » reste : il y a des messages dedans.`);
    else {
      const r = await deps.discord("DELETE", `/channels/${c.id}`, { reason: RAISON });
      if (!reussi(r) && r?.status !== 404) echecs.push({ nom: c.name, attendre: r?.status === 429 });
    }
  }
  if (crees[OUTILS] && s.roles.some((r) => r.id === crees[OUTILS])) {
    const r = await deps.discord("DELETE", `/guilds/${deps.guildId}/roles/${crees[OUTILS]}`, { reason: RAISON });
    if (!reussi(r) && r?.status !== 404) echecs.push({ nom: `le rôle « ${ROLE_DU_ROBOT} »`, attendre: r?.status === 429 });
  }
  for (const [cle, droits] of Object.entries(crees)) {
    const id = cle.slice(DROITS_D_AVANT.length);
    if (!cle.startsWith(DROITS_D_AVANT) || crees[OUTILS] === id || !s.roles.some((r) => r.id === id)) continue;
    const r = await deps.discord("PATCH", `/guilds/${deps.guildId}/roles/${id}`, { body: { permissions: droits }, reason: RAISON });
    if (!reussi(r)) echecs.push({ nom: `le rôle « ${ROLE_DU_ROBOT} »`, attendre: r?.status === 429 });
  }
  for (const id of presentes) {
    const nom = existe.get(id)!.name;
    // Pas relue ou pas retirée : tout reste gardé, et « Réessayer » la reprendra.
    if (!apres) echecs.push({ nom, attendre: false });
    else if (apres.some((c) => c.parentId === id)) {
      // Un salon que Discord a refusé de ressortir est déjà dans les échecs : seul un salon de l'équipe fait garder la catégorie.
      if (apres.some((c) => c.parentId === id && !avant.salons.has(c.id))) gardees.push(`« ${simple(nom)} » reste : un autre salon y a été mis depuis.`);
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
const A_RETIRER = "Il reste à retirer « Administrateur » au rôle du robot « Le Gaulois ».";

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
    const crees = Object.fromEntries(Object.entries(record(repris["crees"]) ?? {}).map(([cle, id]) => [cle, text(id)]).filter(([cle, id]) => (cle!.startsWith(DROITS_D_AVANT) ? /^[0-9]{1,20}$/ : SNOWFLAKE).test(id!)));
    if (!avant) {
      deps.log("ranger : le rangement gardé est illisible");
      await deps.rpc("ranger_finir", { p_discord: qui, p_remis: false, p_salons: 0 });
      return dire(RANGER_MESSAGES.down);
    }
    await dire(RANGER_MESSAGES.restoring);
    const { faits, echecs, gardees } = await remettre(deps, lu.serveur, avant, crees);
    await noter(deps, "ranger_finir", { p_discord: qui, p_remis: echecs.length === 0, p_salons: faits });
    return repondre(deps, hook, finMessage(true, faits, echecs, [...gardees, ...(echecs.length === 0 ? [A_RETIRER] : [])]));
  }

  const plan = faireLePlan(lu.serveur, lu.robot, lireAvant(etat["avant"])?.salons);
  const aFinir = estRange(plan) && (await resteAFinir(plan, deps));
  if (quoi !== "faire" || (estRange(plan) && !aFinir)) return repondre(deps, hook, planMessage(plan, etat["a_remettre"] === true, quoi === "detail", aFinir));
  const commence = await deps.rpc("ranger_commencer", { p_discord: qui, p_avant: photo(lu.serveur, plan) });
  if (commence?.["ok"] !== true) return dire(refus(commence?.["error"]));
  await dire(RANGER_MESSAGES.tidying);
  const { faits, echecs, suite } = await ranger(deps, plan);
  await noter(deps, "ranger_finir", { p_discord: qui, p_remis: false, p_salons: faits });
  return repondre(deps, hook, finMessage(false, faits, echecs, [...suite, ...(echecs.length === 0 ? ["Les panneaux arrivent dans leurs salons, un par minute.", A_RETIRER] : [])]));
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
