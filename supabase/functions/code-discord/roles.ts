/**
 * Les rôles que les membres se donnent eux-mêmes (docs/direction/20-les-roles-sur-discord.md) : un panneau, un bouton par
 * rôle. Un clic donne le rôle ou le retire, et la réponse, que le joueur est seul à voir, le montre en image avec son propre
 * Gaulois (maquette « Le Discord rangé », validée le 1er janvier 2027). `/panneau` le pose, /ranger aussi (`panneaux.ts`).
 */
import { etat, panneau } from "./atelier/images.ts";
import { FIGURANTS, gaulois } from "./atelier/gens.ts";
import { bouton, direSeul, gauloisDUn, record, repondre, tropTard, type Clic, type Page, type Teinte } from "./reponses.ts";
import type { NomDePaysage } from "./atelier/paysage.ts";
import type { Deps, DiscordReply } from "./index.ts";

/** Le début du numéro de chaque bouton : « roles:tournois » sur le panneau, « roles:tournois:1 » (donner) ou « :0 » (retirer) dessous la réponse. */
export const ROLES_PREFIX = "roles:";
/** Ce que le journal des actions du serveur écrit à côté de chaque rôle donné ou retiré. */
export const ROLE_AUDIT_REASON = "Panneau des rôles : clic du membre";

/**
 * Les rôles que donnent et retirent les boutons du panneau, et eux seuls : leur numéro est écrit ici, côté serveur, jamais lu
 * dans le bouton ni dans un fichier du site. Numéros donnés par le pilote le 12 novembre 2026. `teinte`, la couleur du
 * bouton ; `dit`, ce que le rôle change pour qui le prend ; `lieu`, le paysage de la réponse, de jour donné, de nuit retiré.
 */
export const PANEL_ROLES: readonly { key: string; id: string; label: string; teinte: Teinte; lieu: "p1" | "p3" | "p4" | "p8"; dit: string }[] = [
  { key: "rassemblement", id: "1353811132766224414", label: "Rassemblement", teinte: "rouge", lieu: "p1", dit: "Tu es prévenu quand un Gaulois cherche des joueurs." },
  { key: "giveaway", id: "1358882521986629793", label: "Giveaway", teinte: "vert", lieu: "p3", dit: "Tu es prévenu quand un giveaway commence." },
  { key: "tournois", id: "1516822966845968507", label: "Tournois", teinte: "gris", lieu: "p4", dit: "Tu es prévenu quand un tournoi s'annonce." },
  { key: "membre", id: "1350921119871402166", label: "Membre GAL", teinte: "bleu", lieu: "p8", dit: "Tu es prévenu des annonces du clan." },
];

const RIGHTS = { administrator: 1n << 3n, manageRoles: 1n << 28n } as const;
/** Un champ de droits de Discord, écrit en chiffres ; aucun droit s'il ne l'est pas. */
export const permissionBits = (value: unknown): bigint => (typeof value === "string" && /^[0-9]{1,30}$/.test(value) ? BigInt(value) : 0n);
/** Un administrateur a tous les droits. */
export const allows = (granted: bigint, bit: bigint): boolean => (granted & RIGHTS.administrator) !== 0n || (granted & bit) !== 0n;
const mention = (id: string): string => `<@&${id}>`;
const quoted = (labels: readonly string[]): string => labels.map((label) => `« ${label} »`).join(", ");

export const ROLE_MESSAGES = {
  wrongPlace: "Ces boutons ne servent que sur le serveur Discord du clan.",
  oldButton: "Ce bouton ne sert plus : préviens le staff.",
  notReady: "Les boutons des rôles ne sont pas encore branchés : le staff finit leur installation.",
  off: "Tu ne reçois plus ces messages.",
  held: (ids: readonly string[]): string => `Tes rôles : ${ids.length === 0 ? "aucun" : ids.map(mention).join(" ")}`,
  noRight: (id: string): string => `Le robot n'a pas le droit de donner ${mention(id)}. Préviens le staff : il lui faut le droit « Gérer les rôles », et un rôle placé plus haut que celui-ci dans la liste des rôles.`,
  badToken: "Le robot ne peut plus donner de rôles : son jeton a changé. Préviens le staff.",
  unknownRole: "Ce rôle n'existe plus sur le serveur. Préviens le staff.",
  busy: "Discord demande d'attendre un peu : réessaie dans quelques secondes.",
  down: "Discord ne répond pas pour l'instant : réessaie dans un moment.",
  /** Discord n'a pas répondu à temps : le rôle a pu changer quand même. Recliquer tout de suite pourrait le défaire. */
  unsure: "Discord n'a pas répondu à temps : le rôle a peut-être changé. Regarde tes rôles sur ton profil avant de recliquer.",
  /** Le clic est arrivé après les trois secondes de Discord, qui a déjà affiché un échec : rien n'est changé. */
  late: "Le clic est arrivé trop tard : rien n'a changé. Reclique.",
  wrongBot: "Les boutons des rôles sont mal branchés : préviens le staff.",
  ready: "Les rôles du panneau sont prêts : essaie un bouton.",
  setupUnknown: "Le contrôle des droits du robot n'a pas pu se faire : essaie un bouton.",
  setupManage: "Attention : le robot n'a pas le droit « Gérer les rôles » sur le serveur. Donne-lui un rôle qui l'a (Paramètres du serveur, puis Rôles) : les boutons ne donnent rien avant.",
  setupMissing: (labels: readonly string[]): string =>
    labels.length > 1
      ? `Attention : ${quoted(labels)} n'existent pas sur ce serveur, ou ne peuvent pas se donner : ces boutons ne donnent rien.`
      : `Attention : ${quoted(labels)} n'existe pas sur ce serveur, ou ne peut pas se donner : ce bouton ne donne rien.`,
  setupTooHigh: (ids: readonly string[]): string => `Attention : le plus haut rôle du robot doit passer au-dessus de ${ids.map(mention).join(", ")} dans la liste des rôles (Paramètres du serveur, puis Rôles, en le faisant glisser) : sinon ces boutons ne donnent rien.`,
};

/** Le panneau : un Gaulois, « Mes rôles » sur le ruban, un bouton par rôle. */
export const pageDesRoles = (): Page => ({
  blocs: [
    { image: panneau({ titre: "Mes rôles", paysage: "p5j", gaulois: gaulois(FIGURANTS.heaume) }), alt: "Mes rôles. Un Gaulois casqué au bord d'un lac. Chaque bouton te donne un rôle, ou te le retire." },
    { boutons: PANEL_ROLES.map((r) => bouton(r.teinte, r.label, `${ROLES_PREFIX}${r.key}`)), egaux: true },
  ],
});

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

/** Ce que la réponse à /panneau ajoute : ce qui empêcherait encore les boutons des rôles de marcher. */
export function setupLines(setup: RoleSetup | null): string[] {
  if (!setup) return [ROLE_MESSAGES.setupUnknown];
  const lines: string[] = [];
  if (!setup.manageRoles) lines.push(ROLE_MESSAGES.setupManage);
  const missing = PANEL_ROLES.filter((role) => setup.missing.includes(role.id)).map((role) => role.label);
  if (missing.length > 0) lines.push(ROLE_MESSAGES.setupMissing(missing));
  if (setup.tooHigh.length > 0) lines.push(ROLE_MESSAGES.setupTooHigh(setup.tooHigh));
  return lines.length > 0 ? lines : [ROLE_MESSAGES.ready];
}

/** Le contrôle des droits du robot sur les rôles, en clair. */
export async function controlerLesRoles(deps: Deps): Promise<string[]> {
  const [roles, me] = await Promise.all([deps.discord("GET", `/guilds/${deps.guildId}/roles`), deps.discord("GET", `/guilds/${deps.guildId}/members/${deps.botId}`)]);
  return setupLines(roles?.status === 200 && me?.status === 200 ? roleSetup(roles.body, record(me.body)?.["roles"], deps.guildId) : null);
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
 * Le rôle donné ou retiré, et la page qui le montre. Deux clics trop rapprochés demandent la même chose : rien ne se croise.
 * Si Discord demande d'attendre quelques secondes, l'appel repart une fois (`deps.discord`).
 */
async function changer(role: (typeof PANEL_ROLES)[number], donner: boolean, clic: Clic, deps: Deps): Promise<Page> {
  const [reply, mien] = await Promise.all([deps.discord(donner ? "PUT" : "DELETE", `/guilds/${deps.guildId}/members/${clic.joueur}/roles/${role.id}`, { reason: ROLE_AUDIT_REASON }), gauloisDUn(clic.joueur, deps)]);
  if (!reply || reply.status < 200 || reply.status >= 300) {
    const code = reply ? discordCode(reply) : null;
    deps.log(`bouton ${role.key} : ${reply ? `${reply.status}${typeof code === "number" ? ` (code ${code})` : ""}` : "Discord ne répond pas"}`);
    return { blocs: [{ texte: clickRefusal(reply, role.id) }] };
  }
  const portes = PANEL_ROLES.filter((r) => (r === role ? donner : clic.roles.includes(r.id))).map((r) => r.id);
  const paysage: NomDePaysage = `${role.lieu}${donner ? "j" : "n"}`;
  return {
    blocs: [
      { image: etat({ titre: role.label, etat: donner ? "Activé" : "Enlevé", paysage, gaulois: mien, teinte: donner ? "vert" : "gris", fete: donner }), alt: `${role.label} : ${donner ? "activé" : "enlevé"}` },
      { texte: `${donner ? role.dit : ROLE_MESSAGES.off}\n${ROLE_MESSAGES.held(portes)}` },
      { boutons: [donner ? bouton("gris", "Enlever", `${ROLES_PREFIX}${role.key}:0`) : bouton("vert", "Remettre", `${ROLES_PREFIX}${role.key}:1`)] },
    ],
  };
}

/**
 * Un clic sur un bouton du panneau ou de sa réponse. Le membre et ses rôles viennent de l'interaction signée par Discord ; le
 * rôle, de la liste écrite ici. Le jeton gardé dans Supabase doit être celui de l'application qui a posté le panneau : le
 * numéro de son robot est celui de l'application. `sentAt` : l'heure signée de l'interaction.
 */
export function rolesInteraction(clic: Clic | null, sentAt: number, deps: Deps): Response {
  if (!clic || deps.guildId === "" || clic.guilde !== deps.guildId) return direSeul(ROLE_MESSAGES.wrongPlace);
  const [, key, voulu] = /^roles:([a-z]+)(?::([01]))?$/.exec(clic.id) ?? [];
  const role = PANEL_ROLES.find((r) => r.key === key);
  if (!role) return direSeul(ROLE_MESSAGES.oldButton);
  if (deps.botId === "") return direSeul(ROLE_MESSAGES.notReady);
  if (deps.botId !== clic.application) {
    deps.log("bouton : le jeton du secret n'est pas celui de cette application");
    return direSeul(ROLE_MESSAGES.wrongBot);
  }
  if (tropTard(sentAt, deps)) return direSeul(ROLE_MESSAGES.late);
  const donner = voulu === undefined ? !clic.roles.includes(role.id) : voulu === "1";
  return repondre(clic, voulu === undefined ? "seul" : "place", () => changer(role, donner, clic, deps), deps);
}
