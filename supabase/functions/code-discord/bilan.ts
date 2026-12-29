/**
 * /bilan (docs/direction/21-2-le-bilan-du-serveur.md) : ce qui peut être amélioré sur le serveur Discord du clan. Demande du
 * pilote, 29 décembre 2026, maquette validée : une image animée, quatre huttes et une loupe, puis une image par sujet.
 *
 * - Pour les admins et le fondateur du site seulement (`discord_est_admin`, vérifié en SQL à la commande et à chaque clic).
 *   Discord ne la propose qu'à qui peut « Gérer le serveur », mais ce droit seul ne l'ouvre pas.
 * - Le robot lit la liste des salons, leurs réglages et les rôles. Il ne lit aucune conversation : la date du dernier message
 *   vient de son numéro, que Discord donne avec le salon. Il ne change rien, ne garde rien, ne nomme aucun membre.
 * - La réponse n'est vue que de qui la demande. Chaque clic relit le serveur : le bilan est toujours celui du moment.
 *
 * N'importe d'`index.ts` que des types : `index.ts` importe ce fichier.
 */
import { poserLesChiffres } from "./bilan-gif.ts";
import type { Deps, DiscordFile } from "./index.ts";
import { channelPermissions, everyoneCanView, parseChannel, parseRoles, PERMISSIONS as P, rolesThatView, snowflakeSeconds, TICKET_MARKS, type GuildChannel, type Role } from "./tickets.ts";

export const BILAN_COMMAND_NAME = "bilan";
export const BILAN_PREFIX = "bilan:";

export const SUJETS = ["securite", "salons", "roles", "arrivee"] as const;
export type Sujet = (typeof SUJETS)[number];
export const NOMS_DES_SUJETS: Readonly<Record<Sujet, string>> = { securite: "Sécurité", salons: "Salons", roles: "Rôles", arrivee: "Arrivée" };
/** Les images sans chiffre que publie le site (`src/pages/commandes/`). */
export const cheminDuGif = (vue: Sujet | "resume"): string => `/commandes/bilan-${vue}.gif`;

/* ---------- Les seuils ---------- */

/** Un salon où personne n'a écrit depuis plus de jours que cela dort. */
export const JOURS_DE_SOMMEIL = 60;
/** Au-delà, un nouveau s'y perd. */
export const SALONS_A_L_ARRIVEE = 15;
/** Les règles doivent être parmi les premiers salons que voit un nouveau. */
export const RANG_DES_REGLES = 3;
/** Au-delà, une catégorie est trop longue pour s'y retrouver. */
export const SALONS_PAR_CATEGORIE = 15;
/** Au-delà, trop de rôles peuvent tout faire. */
export const ROLES_ADMINISTRATEURS = 2;
/** Au-delà, les salons qui dorment se comptent en un seul point : la liste entière est dans le relevé. */
export const DORMEURS_NOMMES = 10;
/** Une hutte a la place de deux chiffres ; les points sont regroupés pour ne pas y arriver. */
const MAXIMUM = 99;

const EPHEMERAL = 64;
const COMPONENTS_V2 = 32768;

/** Ce qu'un rôle donné à tout le monde ne doit jamais permettre, avec son nom dans Discord en français. */
const DROITS_SENSIBLES: readonly [bigint, string][] = [
  [P.ADMINISTRATOR, "Administrateur"],
  [P.MANAGE_GUILD, "Gérer le serveur"],
  [P.MANAGE_ROLES, "Gérer les rôles"],
  [P.MANAGE_CHANNELS, "Gérer les salons"],
  [1n << 29n, "Gérer les webhooks"],
  [1n << 13n, "Gérer les messages"],
  [1n << 1n, "Expulser des membres"],
  [1n << 2n, "Bannir des membres"],
  [P.MENTION_EVERYONE, "Mentionner @everyone"],
];
/** Qui a l'un de ces droits modère : pouvoir prévenir tout le monde va avec. */
const MODERE = P.ADMINISTRATOR | P.MANAGE_GUILD | P.MANAGE_ROLES | P.MANAGE_CHANNELS | (1n << 13n) | (1n << 1n) | (1n << 2n) | (1n << 40n);

/* ---------- Lire le serveur ---------- */

const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const SNOWFLAKE = /^[0-9]{17,20}$/;

export interface Salon extends GuildChannel {
  position: number;
  sujet: string;
  dernier: string | null;
}
export interface Serveur {
  id: string;
  roles: Role[];
  salons: Salon[];
  regles: string | null;
  /** Le niveau de vérification des nouveaux, de 0 (aucun) à 4. */
  verification: number;
  /** Les modérateurs doivent-ils avoir la double authentification ? */
  double: boolean;
}

export function lireServeur(guilde: unknown, salons: unknown): Serveur | null {
  const g = record(guilde);
  const id = text(g?.["id"]);
  if (!g || !SNOWFLAKE.test(id) || !Array.isArray(g["roles"]) || !Array.isArray(salons)) return null;
  const regles = text(g["rules_channel_id"]);
  return {
    id,
    roles: parseRoles(g["roles"]),
    salons: salons.flatMap((brut): Salon[] => {
      const c = record(brut);
      const lu = parseChannel(brut);
      const dernier = text(c?.["last_message_id"]);
      return lu ? [{ ...lu, position: typeof c?.["position"] === "number" ? c["position"] : 0, sujet: text(c?.["topic"]).trim(), dernier: SNOWFLAKE.test(dernier) ? dernier : null }] : [];
    }),
    regles: SNOWFLAKE.test(regles) ? regles : null,
    verification: typeof g["verification_level"] === "number" ? g["verification_level"] : -1,
    double: g["mfa_level"] === 1,
  };
}

/** Un nom sans accent, émoji ni décoration : le même mot, écrit autrement, se reconnaît. */
export const cle = (nom: string): string => nom.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const CATEGORIE = 4;
const estEcrit = (c: GuildChannel): boolean => c.type === 0 || c.type === 5;
const estVocal = (c: GuildChannel): boolean => c.type === 2 || c.type === 13;

/** Le salon d'un ticket porte le pseudo d'un joueur : le bilan n'en parle pas, et le relevé ne le nomme pas. */
export function estUnTicket(c: Salon, salons: readonly Salon[]): boolean {
  if (c.type === CATEGORIE) return false;
  const parent = salons.find((p) => p.id === c.parentId);
  return Object.values(TICKET_MARKS).some((m) => c.name.startsWith(m)) || /^ticket/.test(cle(c.name)) || c.sujet.startsWith("Ticket de <@") || (parent !== undefined && /ticket/.test(cle(parent.name)));
}

/** Les salons dans l'ordre où Discord les montre : hors catégorie d'abord, puis par catégorie ; les vocaux après les écrits. */
export function dansLOrdre(salons: readonly Salon[]): Salon[] {
  const tri = (a: Salon, b: Salon): number => Number(estVocal(a)) - Number(estVocal(b)) || a.position - b.position || (a.id < b.id ? -1 : 1);
  const dans = (parent: string | null) => salons.filter((c) => c.type !== CATEGORIE && c.parentId === parent).sort(tri);
  return [...dans(null), ...salons.filter((c) => c.type === CATEGORIE).sort(tri).flatMap((c) => [c, ...dans(c.id)])];
}

/* ---------- Les points à voir ---------- */

export interface Point {
  emoji: string;
  titre: string;
  detail: string;
}
export interface Bilan {
  points: Record<Sujet, Point[]>;
  /** Combien de salons (sans les catégories) et de rôles ont été regardés. */
  salons: number;
  roles: number;
}

/** Aucun signe de mise en forme de Discord n'agit dans un nom. */
const brut = (t: string): string => t.replace(/\s+/g, " ").replace(/[\\*_~`|>#[\]()<:@-]/g, "\\$&");
const salon = (c: Salon): string => `<#${c.id}>`;
const role = (r: Role): string => `« ${brut(r.name)} »`;
const pluriel = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;
/** Les premiers, puis combien d'autres. */
function quelques(noms: readonly string[], combien = 5): string {
  const reste = noms.length - combien;
  return reste > 0 ? `${noms.slice(0, combien).join(", ")} et ${pluriel(reste, "autre", "autres")}` : noms.join(", ");
}
const parGroupe = <T>(items: readonly T[], par: (item: T) => string): T[][] => {
  const groupes = new Map<string, T[]>();
  for (const item of items) groupes.set(par(item), [...(groupes.get(par(item)) ?? []), item]);
  return [...groupes.values()].filter((g) => g.length > 1);
};
const jours = (id: string, maintenant: number): number => Math.floor((maintenant - snowflakeSeconds(id)) / 86_400);

export function faireLeBilan(s: Serveur, maintenant: number): Bilan {
  const points: Record<Sujet, Point[]> = { securite: [], salons: [], roles: [], arrivee: [] };
  const noter = (sujet: Sujet, emoji: string, titre: string, detail: string) => points[sujet].push({ emoji, titre, detail });
  const tous = s.roles.find((r) => r.id === s.id) ?? null;
  const vrais = s.roles.filter((r) => r.id !== s.id);
  const salons = s.salons.filter((c) => c.type !== CATEGORIE);
  const utiles = dansLOrdre(s.salons).filter((c) => c.type !== CATEGORIE && !estUnTicket(c, s.salons));
  const categories = s.salons.filter((c) => c.type === CATEGORIE);
  const publique = (c: Salon): boolean => everyoneCanView(s.id, s.roles, c);
  const droitsDeTous = (c: Salon): bigint => channelPermissions(s.id, s.roles, [], "", c.overwrites);

  // Sécurité.
  const trop = tous ? DROITS_SENSIBLES.filter(([bit]) => (tous.permissions & bit) !== 0n).map(([, nom]) => nom) : [];
  if (trop.length > 0) noter("securite", "🚨", "Tout le monde a trop de droits", `À retirer au rôle @\u200beveryone : ${quelques(trop)}.`);
  const sonnent = vrais.filter((r) => !r.managed && (r.permissions & P.MENTION_EVERYONE) !== 0n && (r.permissions & MODERE) === 0n);
  for (const r of sonnent) noter("securite", "🔔", `Le rôle ${role(r)} peut prévenir tout le monde`, "Un seul message fait sonner tout le serveur.");
  const ouverts = utiles.filter((c) => {
    const parent = categories.find((p) => p.id === c.parentId);
    return parent !== undefined && !publique(parent) && publique(c);
  });
  if (ouverts.length > 0) noter("securite", "🔓", ouverts.length > 1 ? "Des salons ouverts dans une catégorie privée" : "Un salon ouvert dans une catégorie privée", `Tout le monde voit ${quelques(ouverts.map(salon))}.`);
  if (trop.length === 0) {
    const bruyants = utiles.filter((c) => estEcrit(c) && publique(c) && (droitsDeTous(c) & P.MENTION_EVERYONE) !== 0n && (droitsDeTous(c) & P.SEND_MESSAGES) !== 0n);
    if (bruyants.length > 0) noter("securite", "📣", "Des salons où chacun peut prévenir tout le monde", `${quelques(bruyants.map(salon))}.`);
  }
  const chefs = vrais.filter((r) => (r.permissions & P.ADMINISTRATOR) !== 0n);
  const robots = chefs.filter((r) => r.managed);
  const humains = chefs.filter((r) => !r.managed);
  if (robots.length > 0) noter("securite", "🤖", robots.length > 1 ? `${robots.length} robots peuvent tout faire` : "Un robot peut tout faire", `${quelques(robots.map(role))} : le droit « Administrateur » est rarement utile à un robot.`);
  if (humains.length > ROLES_ADMINISTRATEURS) noter("securite", "👑", `${humains.length} rôles peuvent tout faire`, `${quelques(humains.map(role))} ont le droit « Administrateur ».`);
  if (!s.double) noter("securite", "🔑", "Les modérateurs n'ont pas à prouver que c'est eux", "La double authentification peut être exigée dans les réglages de modération.");
  if (s.verification === 0) noter("securite", "🚪", "Aucune vérification des nouveaux", "Un compte créé à l'instant peut écrire aussitôt.");

  // Salons. Un salon où les membres n'écrivent pas (annonces, règles) ne dort pas : il attend.
  const onYEcrit = (c: Salon): boolean => {
    const lecteurs = rolesThatView(s.id, s.roles, c).filter((r) => !r.managed && (r.permissions & MODERE) === 0n);
    const droits = [...(publique(c) ? [droitsDeTous(c)] : []), ...lecteurs.map((r) => channelPermissions(s.id, s.roles, [r.id], "", c.overwrites))];
    return droits.length === 0 || droits.some((d) => (d & P.SEND_MESSAGES) !== 0n);
  };
  const dorment = utiles
    .filter((c) => c.type === 0 && onYEcrit(c))
    .map((c) => ({ c, depuis: jours(c.dernier ?? c.id, maintenant) }))
    .filter((d) => d.depuis > JOURS_DE_SOMMEIL)
    .sort((a, b) => b.depuis - a.depuis);
  for (const { c, depuis } of dorment.slice(0, DORMEURS_NOMMES)) noter("salons", "💤", `${salon(c)} dort`, c.dernier ? `Dernier message il y a ${depuis} jours.` : `Créé il y a ${depuis} jours, jamais un message.`);
  const autres = dorment.slice(DORMEURS_NOMMES).map((d) => salon(d.c));
  if (autres.length > 0) noter("salons", "💤", autres.length > 1 ? `${autres.length} autres salons dorment` : "Un autre salon dort", `${quelques(autres)}.`);
  for (const g of parGroupe(utiles.filter((c) => cle(c.name) !== ""), (c) => `${estVocal(c) ? "v" : "e"}${cle(c.name)}`)) noter("salons", "👯", `${g.length} salons ont le même nom`, `${quelques(g.map(salon))}.`);
  const muets = utiles.filter((c) => estEcrit(c) && publique(c) && c.sujet === "");
  if (muets.length > 0) noter("salons", "❓", muets.length > 1 ? `${muets.length} salons sans description` : "Un salon sans description", `Rien ne dit à quoi ${muets.length > 1 ? "servent" : "sert"} ${quelques(muets.map(salon))}.`);
  // La catégorie des tickets est vide dès qu'aucune demande n'est ouverte : la retirer casserait le guichet.
  const vides = categories.filter((p) => !/ticket/.test(cle(p.name)) && !s.salons.some((c) => c.parentId === p.id));
  if (vides.length > 0) noter("salons", "📦", vides.length > 1 ? `${vides.length} catégories vides` : "Une catégorie vide", `${quelques(vides.map((c) => `« ${brut(c.name)} »`))}.`);
  for (const p of categories) {
    const n = utiles.filter((c) => c.parentId === p.id).length;
    if (n > SALONS_PAR_CATEGORIE) noter("salons", "📏", `La catégorie « ${brut(p.name)} » est très longue`, `${n} salons à parcourir.`);
  }

  // Rôles. Deux rôles sans droit de plus que tout le monde servent à prévenir ou à décorer : les comparer ne dirait rien.
  const aLaMain = vrais.filter((r) => !r.managed);
  for (const g of parGroupe(aLaMain.filter((r) => cle(r.name) !== ""), (r) => cle(r.name))) noter("roles", "👯", `${g.length} rôles ont le même nom`, `${quelques(g.map(role))}.`);
  const reglages = (r: Role): string => s.salons.flatMap((c) => c.overwrites.filter((o) => o.type === 0 && o.id === r.id).map((o) => `${c.id}:${o.allow}:${o.deny}`)).sort().join(",");
  const base = tous?.permissions ?? 0n;
  for (const g of parGroupe(aLaMain.filter((r) => (r.permissions & ~base) !== 0n), (r) => `${r.permissions}|${reglages(r)}`)) noter("roles", "🪞", "Des rôles donnent exactement les mêmes droits", `${quelques(g.map(role))}.`);
  const neufs = aLaMain.filter((r) => ["nouveaurole", "newrole"].includes(cle(r.name)));
  if (neufs.length > 0) noter("roles", "🏷️", neufs.length > 1 ? `${neufs.length} rôles n'ont pas de vrai nom` : "Un rôle n'a pas de vrai nom", "Discord l'a nommé tout seul.");

  // Arrivée : ce que voit un membre sans aucun rôle.
  const vus = utiles.filter(publique);
  if (vus.length > SALONS_A_L_ARRIVEE) noter("arrivee", "🌊", `Un nouveau voit ${vus.length} salons d'un coup`, `Sur ${salons.length} en tout.`);
  if (vus.length === 0) noter("arrivee", "🌑", "Un nouveau ne voit aucun salon", "Il lui faut un rôle pour voir quelque chose.");
  const regles = utiles.find((c) => c.id === s.regles) ?? utiles.find((c) => estEcrit(c) && /^(les)?(regle|reglement|rule)/.test(cle(c.name)));
  if (!regles) noter("arrivee", "📜", "Aucun salon des règles trouvé", "Ni dans les réglages du serveur, ni par son nom.");
  else if (!publique(regles)) noter("arrivee", "📜", "Un nouveau ne voit pas les règles", `${salon(regles)} lui est fermé.`);
  else {
    const rang = vus.indexOf(regles) + 1;
    if (rang > RANG_DES_REGLES) noter("arrivee", "📜", `Les règles arrivent en ${rang}e position`, `${rang - 1} salons passent avant ${salon(regles)}.`);
  }
  if (vus.length > 0 && !vus.some((c) => c.type === 0 && (droitsDeTous(c) & P.SEND_MESSAGES) !== 0n)) noter("arrivee", "🤐", "Un nouveau ne peut écrire nulle part", "Il lui faut un rôle pour dire bonjour.");
  return { points, salons: salons.length, roles: vrais.length };
}

/* ---------- Le relevé entier ---------- */

const NOMS_DES_TYPES: Readonly<Record<number, string>> = { 0: "écrit", 2: "vocal", 5: "annonces", 13: "conférence", 14: "annuaire", 15: "forum", 16: "médias" };

/** Le relevé en texte : les points, puis chaque salon et chaque rôle. Aucun membre n'y est nommé. */
export function releve(s: Serveur, b: Bilan, maintenant: number): string {
  const noms = new Map(s.salons.map((c) => [c.id, c.name]));
  const clair = (t: string): string => t.replace(/<#([0-9]+)>/g, (_, id: string) => `« ${noms.get(id) ?? "salon"} »`).replace(/\\(.)/g, "$1").replace(/\u200b/g, "");
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(maintenant * 1000));
  const lignes = [`Bilan du serveur Discord, ${date}`, `${b.salons} salons et ${b.roles} rôles vérifiés`];
  for (const sujet of SUJETS) {
    lignes.push("", `${NOMS_DES_SUJETS[sujet].toUpperCase()} : ${b.points[sujet].length}`);
    for (const p of b.points[sujet]) lignes.push(`- ${clair(p.titre)}. ${clair(p.detail)}`);
  }
  lignes.push("", "LES SALONS, dans l'ordre");
  let tickets = 0;
  for (const c of dansLOrdre(s.salons)) {
    if (c.type === CATEGORIE) {
      lignes.push(`[${c.name}]${everyoneCanView(s.id, s.roles, c) ? "" : " privée"}`);
      continue;
    }
    if (estUnTicket(c, s.salons)) {
      tickets++;
      continue;
    }
    const dernier = !estEcrit(c) ? "" : c.dernier ? `, dernier message il y a ${pluriel(Math.max(0, jours(c.dernier, maintenant)), "jour", "jours")}` : ", aucun message";
    lignes.push(`  ${c.name} : ${NOMS_DES_TYPES[c.type] ?? "autre"}, ${everyoneCanView(s.id, s.roles, c) ? "public" : "privé"}${dernier}${estEcrit(c) && c.sujet === "" ? ", sans description" : ""}`);
  }
  if (tickets > 0) lignes.push(`  Salons des tickets, non détaillés : ${tickets}`);
  lignes.push("", "LES RÔLES");
  for (const r of s.roles) {
    const droits = DROITS_SENSIBLES.filter(([bit]) => (r.permissions & bit) !== 0n).map(([, nom]) => nom);
    lignes.push(`  ${r.id === s.id ? "Tout le monde" : r.name}${r.managed ? " (robot)" : ""} : ${droits.length > 0 ? droits.join(", ") : "aucun droit sensible"}`);
  }
  return `${lignes.join("\n")}\n`;
}

/* ---------- La réponse ---------- */

export const BILAN_MESSAGES = {
  wrongPlace: "Le bilan ne se demande que dans le serveur Discord du clan.",
  forbidden: "Le bilan est réservé aux admins et au fondateur du site.",
  down: "Discord ou le site ne répond pas pour l'instant. Réessayez dans un moment.",
  stale: "Ce bouton ne sert plus. Retapez /bilan.",
} as const;

const STYLES: Readonly<Record<Sujet, number>> = { securite: 4, salons: 1, roles: 2, arrivee: 3 };
/** Discord accepte 4 000 signes de texte par message. */
const PLACE_DU_TEXTE = 3600;

type Vue = Sujet | "resume";
const nombre = (n: number): string => String(Math.min(n, MAXIMUM));
const total = (b: Bilan): number => SUJETS.reduce((t, s) => t + b.points[s].length, 0);
const aVoir = (n: number): string => `${n > 1 ? "points" : "point"} à voir`;

/** Ce que disent les images : les noms sont ceux de la trousse (`src/lib/bilan-images.ts`). */
export function textesDeLImage(b: Bilan, vue: Vue): Record<string, string> {
  if (vue !== "resume") return { nombre: nombre(b.points[vue].length), point: b.points[vue].length > 1 ? "points" : "point" };
  return {
    titre: `${total(b)} ${aVoir(total(b))}`,
    verifies: `${b.salons} ${b.salons > 1 ? "salons" : "salon"} et ${b.roles} ${b.roles > 1 ? "rôles vérifiés" : "rôle vérifié"}`,
    ...Object.fromEntries(SUJETS.map((s) => [s, nombre(b.points[s].length)])),
  };
}

export const descriptionDeLImage = (b: Bilan, vue: Vue): string =>
  vue === "resume"
    ? `${total(b)} ${aVoir(total(b))}, ${b.salons} salons et ${b.roles} rôles vérifiés. ${SUJETS.map((s) => `${NOMS_DES_SUJETS[s]} : ${b.points[s].length}`).join(", ")}.`
    : `${NOMS_DES_SUJETS[vue]} : ${b.points[vue].length} ${aVoir(b.points[vue].length)}.`;

export function lignesDuSujet(points: readonly Point[]): string {
  if (points.length === 0) return "✅ **Rien à signaler**";
  const lignes: string[] = [];
  let taille = 0;
  for (const [i, p] of points.entries()) {
    const ligne = `${p.emoji} **${p.titre}**\n${p.detail}`;
    if (taille + ligne.length > PLACE_DU_TEXTE) {
      lignes.push(`Et ${pluriel(points.length - i, "autre", "autres")}, dans le relevé entier.`);
      break;
    }
    lignes.push(ligne);
    taille += ligne.length + 2;
  }
  return lignes.join("\n\n");
}

const nomDuFichier = (vue: Vue): string => `bilan-${vue}.gif`;
/** Le message entier. `image` : l'image est jointe ; sans elle, les chiffres s'écrivent. */
export function bilanMessage(b: Bilan, vue: Vue, image: boolean): Record<string, unknown> {
  const description = descriptionDeLImage(b, vue);
  const texte = [...(image ? [] : [`**${description}**`]), ...(vue === "resume" ? [] : [lignesDuSujet(b.points[vue])])].join("\n\n");
  return {
    flags: COMPONENTS_V2,
    components: [
      ...(image ? [{ type: 12, items: [{ media: { url: `attachment://${nomDuFichier(vue)}` }, description }] }] : []),
      ...(texte === "" ? [] : [{ type: 10, content: texte }]),
      { type: 1, components: SUJETS.map((s) => ({ type: 2, style: STYLES[s], label: NOMS_DES_SUJETS[s], custom_id: `${BILAN_PREFIX}${s}`, disabled: s === vue })) },
      { type: 1, components: [...(vue === "resume" ? [] : [{ type: 2, style: 2, label: "Retour au bilan", custom_id: `${BILAN_PREFIX}resume` }]), { type: 2, style: 2, label: "Relevé entier", custom_id: `${BILAN_PREFIX}releve` }] },
    ],
    // La liste des fichiers gardés : celui de la vue d'avant s'en va.
    attachments: image ? [{ id: 0, filename: nomDuFichier(vue), description }] : [],
    allowed_mentions: { parse: [] },
  };
}

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });
const ephemeral = (content: string): Response => json({ type: 4, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } } });
const seulement = (content: string): Record<string, unknown> => ({ flags: COMPONENTS_V2, components: [{ type: 10, content }], attachments: [], allowed_mentions: { parse: [] } });

function original(interaction: Record<string, unknown>): string | null {
  const app = text(interaction["application_id"]);
  const token = text(interaction["token"]);
  return SNOWFLAKE.test(app) && /^[A-Za-z0-9._-]{1,500}$/.test(token) ? `/webhooks/${app}/${token}/messages/@original` : null;
}

/** Écrit la réponse ; une seconde fois si Discord ne la connaît pas encore (404), tombe (5xx) ou ne répond pas. */
async function repondre(deps: Deps, hook: string, body: Record<string, unknown>, files: DiscordFile[] = []): Promise<number> {
  const call = files.length > 0 ? { body, files } : { body };
  const premier = await deps.webhook("PATCH", hook, call);
  if (premier !== null && premier.status !== 404 && premier.status < 500) return premier.status;
  await deps.sleep(1000);
  return (await deps.webhook("PATCH", hook, call))?.status ?? 0;
}

async function preparer(deps: Deps, hook: string, qui: string, quoi: Vue | "releve"): Promise<void> {
  // L'accès d'abord : rien n'est lu chez Discord pour qui n'y a pas droit.
  const acces = await deps.rpc("discord_est_admin", { p_discord: qui });
  if (acces?.["ok"] !== true) return void (await repondre(deps, hook, seulement(BILAN_MESSAGES.down)));
  if (acces["admin"] !== true) return void (await repondre(deps, hook, seulement(BILAN_MESSAGES.forbidden)));
  const [guilde, salons, fond] = await Promise.all([
    deps.discord("GET", `/guilds/${deps.guildId}`),
    deps.discord("GET", `/guilds/${deps.guildId}/channels`),
    quoi === "releve" ? null : deps.siteImage(cheminDuGif(quoi)),
  ]);
  const serveur = guilde?.status === 200 && salons?.status === 200 ? lireServeur(guilde.body, salons.body) : null;
  if (!serveur) return void (await repondre(deps, hook, seulement(BILAN_MESSAGES.down)));
  const maintenant = deps.nowSeconds();
  const bilan = faireLeBilan(serveur, maintenant);
  if (quoi === "releve") {
    const bytes = new TextEncoder().encode(`\ufeff${releve(serveur, bilan, maintenant)}`);
    const nom = "bilan-complet.txt";
    await repondre(deps, hook, { content: "Le relevé entier du serveur.", attachments: [{ id: 0, filename: nom }], allowed_mentions: { parse: [] } }, [{ name: nom, type: "text/plain; charset=utf-8", bytes }]);
    return;
  }
  let image: Uint8Array<ArrayBuffer> | null = null;
  try {
    image = fond ? poserLesChiffres(fond, textesDeLImage(bilan, quoi)) : null;
  } catch (e) {
    deps.log(`bilan : image impossible (${e instanceof Error ? e.message : "erreur"}), réponse en texte`);
  }
  if (image) {
    const statut = await repondre(deps, hook, bilanMessage(bilan, quoi, true), [{ name: nomDuFichier(quoi), type: "image/gif", bytes: image }]);
    if (statut >= 200 && statut < 300) return;
    deps.log(`bilan : image refusée (${statut}), réponse en texte`);
  }
  await repondre(deps, hook, bilanMessage(bilan, quoi, false));
}

/** La commande et ses boutons : une réponse d'attente que seul le demandeur voit, puis le bilan. */
function lancer(interaction: Record<string, unknown>, deps: Deps, quoi: Vue | "releve", attente: Record<string, unknown>): Response {
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId) return ephemeral(BILAN_MESSAGES.wrongPlace);
  const qui = text(record(record(interaction["member"])?.["user"])?.["id"]);
  const hook = original(interaction);
  if (!SNOWFLAKE.test(qui) || !hook) return ephemeral(BILAN_MESSAGES.wrongPlace);
  deps.background(preparer(deps, hook, qui, quoi));
  return json(attente);
}

const ATTENTE = { type: 5, data: { flags: EPHEMERAL } };
export const bilanCommand = (interaction: Record<string, unknown>, deps: Deps): Response => lancer(interaction, deps, "resume", ATTENTE);

export function bilanInteraction(interaction: Record<string, unknown>, customId: string, deps: Deps): Response {
  const quoi = customId.slice(BILAN_PREFIX.length);
  // Le relevé vient à part, sous le bilan ; une autre vue prend la place de celle d'avant (6 : rien ne change en attendant).
  if (quoi === "releve") return lancer(interaction, deps, quoi, ATTENTE);
  if (quoi === "resume" || (SUJETS as readonly string[]).includes(quoi)) return lancer(interaction, deps, quoi as Vue, { type: 6 });
  return ephemeral(BILAN_MESSAGES.stale);
}
