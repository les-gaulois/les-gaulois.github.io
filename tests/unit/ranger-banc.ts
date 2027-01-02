import type { Deps, DiscordCall } from "../../supabase/functions/code-discord/index";

/** Le serveur d'essai de /ranger : les salons du Discord du clan tels que /bilan les a relevés le 29 décembre 2026, avec des numéros et des réglages inventés. */
export const GUILDE = "100000000000000001";
export const ROBOT = "100000000000000777";
export const QUI = "100000000000000900";
export const id = (n: number): string => String(200000000000000000n + BigInt(n));
export const VOIR = 1n << 10n;
export const ECRIRE = 1n << 11n;
export const ADMIN = 1n << 3n;

export const ROLES = { membre: id(1), staff: id(2), moderateur: id(3), fondateur: id(4), gaulois: id(5), draftbot: id(6), openfront: id(7), dev: id(8), age: id(9), muet: id(10), boosteur: id(11), compteur: id(12) } as const;
/** Les robots du serveur d'essai. « compteur » n'a que des accès à lui, salon par salon. */
export const ROBOTS = [ROLES.gaulois, ROLES.draftbot, ROLES.openfront, ROLES.compteur] as const;

interface Reglage {
  id: string;
  type: number;
  allow: string;
  deny: string;
}
export interface FauxSalon {
  id: string;
  type: number;
  name: string;
  position: number;
  parent_id: string | null;
  permission_overwrites: Reglage[];
  topic: string | null;
}
const regle = (role: string, allow: bigint, deny = 0n, type = 0): Reglage => ({ id: role, type, allow: String(allow), deny: String(deny) });
const cacheSauf = (...roles: string[]): Reglage[] => [regle(GUILDE, 0n, VOIR), ...roles.map((r) => regle(r, VOIR))];

/** [nom, type, réglages] : sans réglage, tout le monde voit le salon. */
type Ligne = [nom: string, type?: number, reglages?: Reglage[]];
const MEMBRES = cacheSauf(ROLES.membre, ROLES.staff, ROLES.moderateur);
const EQUIPE = cacheSauf(ROLES.staff, ROLES.moderateur);
const MUET = [regle(GUILDE, 0n, ECRIRE)];
/** Un joueur à qui un réglage est donné en propre, comme Discord le permet. */
export const JOUEUR = id(950);
const CATEGORIES: [nom: string, reglages: Reglage[], salons: Ligne[]][] = [
  ["🌐 → Informations", [], [["・「📰」règlement", 0, MUET], ["・「🔔」annonce", 5, MUET], ["・「🎉」giveaway", 0, [...MEMBRES, regle(ROLES.compteur, VOIR), regle(ROLES.gaulois, VOIR | ECRIRE)]], ["・「🎫」ticket", 0, MUET], ["・「📌」grades"], ["・「👥」rôles"], ["・「👋」nouveaux"], ["・「📋」gal-rapport", 0, MUET], ["・「🛖」village-des-gaulois", 0, [...MUET, regle(JOUEUR, ECRIRE, 0n, 1)]], ["・「💲」marché-des-gaulois"], ["・「🎟️」boosters", 0, [regle(JOUEUR, VOIR, 0n, 1)]]]],
  ["💬 → Textuel", [], [["⚠️〃anti-bot"], ["💬〃général"], ["💬〃général-gal", 0, MEMBRES], ["📷〃média"], ["👾〃route-de-l-infini"], ["👾〃duel-gaulois"], ["🤖〃commandes"], ["🏅〃tracker-victoire"], ["🏆〃classements-points"]]],
  ["opl", EQUIPE, [["annonce-opl", 0, EQUIPE], ["général-opl", 0, EQUIPE]]],
  ["🔊 → Vocal", [], [["🔊│Vocal EVENT", 2], ["🔊│Vocal 1", 2], ["🔊│Vocal 2", 2], ["🔊│Vocal 3", 2], ["🔊│Vocal Duo", 2], ["🔊│Vocal Trio", 2], ["🔊│Vocal Quatuor", 2], ["➕ Créer ton vocal", 2], ["💤│afk +15m", 2]]],
  ["🔒 → staff", EQUIPE, [["info-site-gal", 0, EQUIPE], ["annonce-staff", 0, EQUIPE], ["info-pixel-map", 0, EQUIPE], ["chat-staff", 0, EQUIPE], ["modérateur", 0, cacheSauf(ROLES.moderateur)], ["admin", 0, cacheSauf()], ["dév", 0, cacheSauf(ROLES.dev)], ["commandes-staff", 0, EQUIPE], ["tracker-défaites", 0, EQUIPE], ["historique", 0, cacheSauf()]]],
  ["🎫→Tickets", EQUIPE, [["cmd-bot", 0, EQUIPE], ["logs-tickets", 0, EQUIPE], ["🟠・aide-pseudo-secret", 0, cacheSauf(JOUEUR)], ["ticket-pseudo-secret", 0, cacheSauf(JOUEUR)]]],
  ["📂 → logs", EQUIPE, [["logs-all", 0, EQUIPE], ["logs-message", 0, EQUIPE], ["rôles", 0, EQUIPE], ["membre", 0, EQUIPE], ["vocal", 0, EQUIPE]]],
];

export function salonsDuClan(): FauxSalon[] {
  let n = 100;
  const salons: FauxSalon[] = [{ id: id(99), type: 2, name: "Membres [GAL] : 731", position: 0, parent_id: null, permission_overwrites: [], topic: null }];
  CATEGORIES.forEach(([nom, reglages, lignes], rang) => {
    const categorie = id(n++);
    salons.push({ id: categorie, type: 4, name: nom, position: rang, parent_id: null, permission_overwrites: reglages, topic: null });
    lignes.forEach(([name, type = 0, propres = []], position) => salons.push({ id: id(n++), type, name, position, parent_id: categorie, permission_overwrites: propres, topic: null }));
  });
  return structuredClone(salons);
}

export const guilde = (robotAdministre = true) => ({
  id: GUILDE,
  rules_channel_id: null,
  verification_level: 2,
  mfa_level: 1,
  roles: [
    { id: GUILDE, name: "@everyone", permissions: String(VOIR | ECRIRE), managed: false },
    { id: ROLES.membre, name: "🪖 - Membres [GAL]", permissions: "0", managed: false },
    { id: ROLES.staff, name: "Staff", permissions: "0", managed: false },
    { id: ROLES.moderateur, name: "Modérateur", permissions: String(1n << 13n), managed: false },
    { id: ROLES.fondateur, name: "Fondateur", permissions: String(ADMIN), managed: false },
    { id: ROLES.gaulois, name: "Le Gaulois", permissions: String((1n << 13n) | (robotAdministre ? ADMIN : 0n)), managed: true, tags: { bot_id: ROBOT } },
    { id: ROLES.draftbot, name: "DraftBot", permissions: String(ADMIN), managed: true, tags: { bot_id: id(960) } },
    { id: ROLES.openfront, name: "OpenFront Bot", permissions: "0", managed: true, tags: { bot_id: id(961) } },
    { id: ROLES.compteur, name: "Statistiques", permissions: "0", managed: true, tags: { bot_id: id(962) } },
    // Géré par Discord, mais ce n'est pas un robot : ceux qui boostent le serveur.
    { id: ROLES.boosteur, name: "Serveur Booster", permissions: "0", managed: true, tags: { premium_subscriber: null } },
    { id: ROLES.muet, name: "Muet", permissions: "0", managed: false },
    { id: ROLES.dev, name: "Développeur", permissions: "0", managed: false },
    { id: ROLES.age, name: "+18", permissions: "0", managed: false },
  ],
});

/** L'état du serveur, à comparer : un réglage vide ou dans un autre ordre est le même. */
export const etatDes = (salons: readonly FauxSalon[]) =>
  Object.fromEntries(
    salons.map((c) => [c.id, { nom: c.name, parent: c.parent_id, position: c.position, reglages: c.permission_overwrites.filter((r) => r.allow !== "0" || r.deny !== "0").map((r) => `${r.type}:${r.id}:${r.allow}:${r.deny}`).sort() }]),
  );

type Rpc = (nom: string, args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
interface Options {
  robotAdministre?: boolean;
  /** Change les salons de départ. */
  salons?: (salons: FauxSalon[]) => void;
  /** Les messages d'un salon, à son nom : ceux qui n'y sont pas n'en ont aucun. */
  lettres?: Readonly<Record<string, unknown[]>>;
  /** Les webhooks du serveur : leur numéro, et le nom du salon où ils écrivent au départ. */
  webhooks?: Readonly<Record<string, string>>;
  /** Le statut que Discord rend à la place de répondre ou d'accepter, ou rien. */
  refuser?: (methode: string, chemin: string, body: Record<string, unknown>) => number | undefined;
}

/** Un faux Discord qui retient ce qu'on lui demande, et applique chaque changement. */
export function fauxDiscord(rpc: Rpc, options: Options = {}) {
  let salons = salonsDuClan();
  options.salons?.(salons);
  let neuf = 800;
  const ecrits: { methode: string; chemin: string; body: Record<string, unknown> }[] = [];
  const lus: string[] = [];
  const roles = guilde(options.robotAdministre).roles as { id: string; name: string; permissions: string; managed: boolean }[];
  const siens: string[] = [ROLES.gaulois];
  const webhooks = new Map(Object.entries(options.webhooks ?? {}).map(([w, nom]) => [w, salons.find((c) => c.name === nom)!.id]));
  const messages: Record<string, unknown>[] = [];
  const journal: string[] = [];
  const taches: Promise<unknown>[] = [];
  const reponse = (status: number, body: unknown = null) => ({ status, body: structuredClone(body) });
  const discord = async (methode: string, chemin: string, call: DiscordCall = {}) => {
    const body = (call.body ?? {}) as Record<string, unknown>;
    const refus = options.refuser?.(methode, chemin, body);
    if (refus !== undefined) return reponse(refus, { message: "refusé" });
    if (methode === "GET") {
      lus.push(chemin);
      if (chemin.endsWith("/channels")) return reponse(200, salons);
      const salon = salons.find((c) => chemin.startsWith(`/channels/${c.id}/`));
      if (salon && chemin.endsWith("/webhooks")) return reponse(200, [...webhooks].filter(([, ou]) => ou === salon.id).map(([w]) => ({ id: w })));
      if (salon) return reponse(200, options.lettres?.[salon.name] ?? []);
      return reponse(200, chemin.includes("/members/") ? { roles: siens } : { ...guilde(options.robotAdministre), roles });
    }
    ecrits.push({ methode, chemin, body });
    const role = new RegExp(`^/guilds/${GUILDE}/roles(?:/([0-9]+))?$`).exec(chemin);
    if (role) {
      const deja = roles.find((r) => r.id === role[1]);
      if (role[1] !== undefined && !deja) return reponse(404);
      if (methode === "DELETE") return roles.splice(roles.indexOf(deja!), 1), reponse(204);
      const un = Object.assign(deja ?? { id: id(neuf++), managed: false }, body) as (typeof roles)[number];
      if (!deja) roles.push(un);
      return reponse(200, un);
    }
    const donne = new RegExp(`^/guilds/${GUILDE}/members/${ROBOT}/roles/([0-9]+)$`).exec(chemin);
    if (donne) return siens.push(donne[1]!), reponse(204);
    const hook = /^\/webhooks\/([0-9]+)$/.exec(chemin)?.[1];
    if (hook !== undefined) return webhooks.has(hook) ? (webhooks.set(hook, String(body["channel_id"])), reponse(200, {})) : reponse(404);
    if (methode === "POST") {
      const cree = { id: id(neuf++), type: 4, position: 99, parent_id: null, topic: null, permission_overwrites: [], ...body } as unknown as FauxSalon;
      salons.push(cree);
      return reponse(201, cree);
    }
    if (chemin === `/guilds/${GUILDE}/channels`) {
      for (const { id: cible, position } of body as unknown as { id: string; position: number }[]) salons.find((c) => c.id === cible)!.position = position;
      return reponse(204);
    }
    const cible = salons.find((c) => chemin === `/channels/${c.id}`);
    if (!cible) return reponse(404);
    if (methode === "DELETE") {
      salons = salons.filter((c) => c !== cible);
      // Un webhook part avec son salon.
      for (const [w, ou] of webhooks) if (ou === cible.id) webhooks.delete(w);
    }
    else Object.assign(cible, structuredClone(body));
    return reponse(200, cible);
  };
  const deps = {
    guildId: GUILDE,
    botId: ROBOT,
    rpc,
    discord,
    webhook: async (_: string, __: string, call: DiscordCall) => (messages.push(call.body as Record<string, unknown>), { status: 200, body: null }),
    background: (t: Promise<unknown>) => void taches.push(t),
    sleep: async () => undefined,
    log: (l: string) => void journal.push(l),
  } as unknown as Deps;
  return {
    deps,
    ecrits,
    lus,
    messages,
    journal,
    salons: () => salons,
    roles: () => roles,
    siens: () => siens,
    /** Le nom du salon où écrit ce webhook. */
    ou: (webhook: string) => salons.find((c) => c.id === webhooks.get(webhook))?.name,
    /** Le salon de ce nom, ou qui finit par lui. */
    salon: (nom: string) => salons.find((c) => c.name.endsWith(nom))!,
    dernier: () => JSON.stringify(messages.at(-1)),
    fini: async () => void (await Promise.all(taches.splice(0))),
  };
}

export const interaction = (plus = {}) => ({ guild_id: GUILDE, application_id: id(901), token: "jeton", member: { user: { id: QUI } }, ...plus });
