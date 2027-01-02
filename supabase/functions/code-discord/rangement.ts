/**
 * Le plan de /ranger (docs/direction/21-3-ranger-le-serveur.md) : où va chaque salon du Discord du clan. Maquette « Le Discord
 * rangé » validée par le pilote le 1er janvier 2027, puis rangement fait de sa main le 2 (« je veux ce rangement là ») : c'est
 * lui que ce plan recopie, et sur ce serveur-là il ne change rien.
 *
 * Ce fichier ne fait que calculer : il lit le serveur tel qu'il est, dit ce qui change, et retient comment c'était. Rien n'est
 * envoyé à Discord d'ici (`ranger.ts`). Quatre règles :
 * - aucun salon n'est supprimé : celui qui ne sert plus part dans des archives que seule l'équipe voit ;
 * - personne ne voit un salon qu'il ne voyait pas avant : un salon déjà caché aux visiteurs garde ses réglages ;
 * - un salon que le plan ne reconnaît pas, ou qu'il reconnaît deux fois, ne bouge pas, et le plan le dit ;
 * - le robot garde ce qu'il lui faut une fois « Administrateur » retiré : un rôle à lui (`DROITS_DU_ROBOT`), et un accès en
 *   propre dans les salons où il travaille et qui se cachent.
 */
import { cle, dansLOrdre, estUnTicket, type Salon, type Serveur } from "./bilan.ts";
import type { Lieu as Endroit } from "./reponses.ts";
import { channelPermissions, parseOverwrites, PERMISSIONS as P, type Overwrite, type Role } from "./tickets.ts";
import { DROITS_DES_VOCAUX } from "./vocal.ts";

const ECRIT = 0;
const VOCAL = 2;
const CATEGORIE = 4;
const ANNONCES = 5;

export type Lieu = "informations" | "clan" | "textuel" | "vocal" | "tournois" | "equipe" | "archives";

interface Categorie {
  /** Ses noms sans accent ni décoration (`cle`), le bon d'abord. */
  cles: readonly string[];
  /** Son nom dans une phrase. */
  dit: string;
  /** Le nom qu'elle prend. Sans lui, elle garde le sien. */
  nom?: string;
  /** /ranger la crée si elle n'existe pas. */
  creer?: true;
  /** Renommée par l'équipe, elle se reconnaît au salon qu'elle contient. */
  reperes?: readonly string[];
}
/** Les catégories du plan, dans l'ordre de l'écran. Les archives se mettent tout en bas. */
export const CATEGORIES: Readonly<Record<Lieu, Categorie>> = {
  informations: { cles: ["informations"], dit: "Informations" },
  clan: { cles: ["leclan", "villagedesgaulois"], dit: "Le clan", nom: "🛖 → Le clan", creer: true },
  textuel: { cles: ["textuel", "general"], dit: "Textuel", nom: "💬 → Textuel", reperes: ["media", "commandes"] },
  vocal: { cles: ["vocal"], dit: "Vocal", reperes: ["vocal1", "vocal2"] },
  tournois: { cles: ["tournois", "alademande", "opl"], dit: "Tournois", nom: "🗂️ → Tournois", reperes: ["annonceopl", "generalopl"] },
  equipe: { cles: ["panelstaff", "staff"], dit: "Panel Staff", nom: "🔒 → Panel Staff", reperes: ["chatstaff", "annoncestaff"] },
  archives: { cles: ["archives"], dit: "Archives", nom: "📦 → Archives", creer: true },
};
/** « 🔒 → Panel Staff (5) » : le nombre est écrit par le robot (`panel.ts`), ce n'est pas un autre nom. */
const sansNombre = (nom: string): string => nom.replace(/\s*\([0-9]+\)\s*$/, "");

interface Place {
  /** Le nom du salon sans accent ni décoration (`cle`), aujourd'hui puis une fois rangé : un second passage le reconnaît. */
  cles: readonly string[];
  dans: Lieu;
  /** Son nouveau nom, s'il change. */
  nom?: string;
  /** Un vocal. Les autres sont des salons écrits. */
  vocal?: true;
  /** Caché à qui n'est pas membre du clan, ou pas de l'équipe. */
  pour?: "membres" | "equipe";
  /** Le robot y travaille : sous quel nom il le note, et ce qu'il y fait. */
  robot?: { lieu: Endroit; peut: bigint };
  /** À créer s'il n'existe pas : ce qu'en dit Discord en haut du salon. */
  creer?: string;
}
const CONNECT = 1n << 20n;
const LIRE = P.VIEW_CHANNEL | P.READ_MESSAGE_HISTORY;
const ECRIRE = LIRE | P.SEND_MESSAGES | P.ATTACH_FILES | P.EMBED_LINKS;
/** Ni message ni fil : le panneau reste en bas du salon. */
const SANS_ECRIRE = P.SEND_MESSAGES | (1n << 35n) | (1n << 36n);
const ecritDans = (lieu: Endroit): Pick<Place, "robot"> => ({ robot: { lieu, peut: ECRIRE } });
const aux = (dans: Lieu, ...noms: string[]): Place[] => noms.map((n) => ({ cles: [n], dans }));
const vocalAuxArchives = (n: string): Place => ({ cles: [n], dans: "archives", vocal: true });
export const PLAN: readonly Place[] = [
  ...aux("informations", "reglement", "annonce"),
  { cles: ["roles"], dans: "informations", ...ecritDans("roles") },
  { cles: ["ticket", "tickets"], dans: "informations", ...ecritDans("tickets") },
  ...aux("informations", "grades"),
  { cles: ["nouveaux"], dans: "informations", pour: "membres", robot: { lieu: "nouveaux", peut: LIRE } },
  // Réservés aux membres (2 janvier 2027) : « Salons et rôles » de Discord cachait aux membres un salon public déplacé.
  { cles: ["trackervictoire"], dans: "clan", nom: "・「🏅」tracker-victoire", pour: "membres" },
  { cles: ["classementspoints", "classement"], dans: "clan", nom: "・「🏆」classement", pour: "membres", ...ecritDans("classement") },
  { cles: ["galrapport"], dans: "clan", pour: "membres", ...ecritDans("rapport") },
  { cles: ["villagedesgaulois", "mongaulois"], dans: "clan", nom: "・「🛖」mon-gaulois", pour: "membres" },
  { cles: ["boosters"], dans: "clan", pour: "membres", ...ecritDans("boosters") },
  { cles: ["marchedesgaulois", "marche"], dans: "clan", nom: "・「💲」marché", pour: "membres" },
  ...aux("textuel", "antibot"),
  { cles: ["general"], dans: "textuel", ...ecritDans("general") },
  ...aux("textuel", "generalgal"),
  { cles: ["media"], dans: "textuel", pour: "membres" },
  { cles: ["routedelinfini"], dans: "textuel", pour: "membres" },
  { cles: ["commandes"], dans: "textuel", pour: "membres" },
  { cles: ["creertonvocal"], dans: "vocal", nom: "➕│créer-ton-vocal", creer: "Un vocal à toi en un clic.", ...ecritDans("creer") },
  { cles: ["afk15m"], dans: "vocal", vocal: true, pour: "membres" },
  { cles: ["vocalevent"], dans: "vocal", vocal: true, pour: "equipe", robot: { lieu: "event", peut: P.VIEW_CHANNEL | CONNECT } },
  // Le robot guette les annonces là où elles arrivent (`opl.ts`).
  { cles: ["annonceopl"], dans: "tournois", ...ecritDans("opl") },
  ...aux("tournois", "generalopl", "opl"),
  { cles: ["panel"], dans: "equipe", nom: "🛎️・panel", pour: "equipe", creer: "Les demandes et les tickets.", ...ecritDans("panel") },
  ...aux("equipe", "annoncestaff", "chatstaff", "admin", "dev", "commandesstaff", "moderateur", "infositegal", "trackerdefaites"),
  ...aux("archives", "giveaway", "duelgaulois", "infopixelmap", "historique", "cmdbot"),
  // Le vocal de DraftBot : un texte du même nom prend sa place.
  ...["vocalduo", "vocaltrio", "vocalquatuor", "creertonvocal"].map(vocalAuxArchives),
];
/** Les noms que le plan donne. Un salon qui en porte un l'a peut-être reçu du robot : son premier nom dit alors mieux ce qu'il est. */
const NOMS_DONNES: ReadonlySet<string> = new Set(PLAN.flatMap((p) => (p.nom === undefined ? [] : [cle(p.nom)])));
/** Les catégories où le robot travaille. */
const CATEGORIES_DU_ROBOT: readonly { dans: Lieu; lieu: Endroit; peut: bigint }[] = [
  { dans: "vocal", lieu: "vocaux", peut: DROITS_DES_VOCAUX },
  { dans: "equipe", lieu: "panel_categorie", peut: P.VIEW_CHANNEL | P.MANAGE_CHANNELS },
];
/** Le rôle du robot, sans « Administrateur » : lire le journal du serveur (les grades), les salons, les rôles et les vocaux. */
export const ROLE_DU_ROBOT = "Le Gaulois (outils)";
export const DROITS_DU_ROBOT = ECRIRE | DROITS_DES_VOCAUX | P.MENTION_EVERYONE | (1n << 7n) | (1n << 13n);
/** Le compteur « Membres [GAL] : 731 », un vocal où personne n'entre : son nombre change, son nom ne s'écrit pas ici. */
const COMPTEUR = /^membresgal[0-9]+$/;
/** Le rôle de tout membre du clan, et un salon de l'équipe : leurs réglages servent de modèle. */
const ROLE_MEMBRE = "membresgal";
const SALON_DES_MEMBRES = "generalgal";
const SALON_DE_L_EQUIPE = ["chatstaff", "annoncestaff"] as const;
const ROLE_EQUIPE = "staff";

/** Un salon tel que Discord l'écrit : ce que `PATCH /channels` reprend mot pour mot. */
export interface Reglage {
  id: string;
  type: number;
  allow: string;
  deny: string;
}
export interface Avant {
  nom: string;
  parent: string | null;
  position: number;
  reglages: Reglage[];
}
export interface Changement {
  id: string;
  avant: Avant;
  /** Seulement ce qui change. */
  nom?: string;
  /** Une catégorie qui existe, ou le lieu d'une catégorie à créer. */
  vers?: { id: string } | { creer: Lieu };
  reglages?: Overwrite[];
  lieu: Lieu;
  /** Il se cache : aux visiteurs, ou à tous sauf l'équipe sans partir aux archives. */
  cache?: "membres" | "equipe";
  /** Un rangement d'avant l'avait mis aux archives : il en sort. */
  sort?: true;
  /** Un rangement d'avant l'avait renommé : il reprend son premier nom. */
  redevient?: true;
}
/** Un salon à créer. Dans `ordre`, son numéro est `neuf:` et ce nom. */
export interface Neuf {
  lieu: Endroit;
  nom: string;
  sujet: string;
  /** Sa catégorie, qui existe déjà. */
  parent: string;
  reglages: Overwrite[];
}
export const NEUF = "neuf:";
/** Le robot chez Discord : son numéro et ses rôles. */
export interface Robot {
  id: string;
  roles: readonly string[];
}
export interface Plan {
  /** Les catégories à créer, avec leurs réglages. */
  creer: { lieu: Lieu; nom: string; reglages: Overwrite[] }[];
  neufs: Neuf[];
  /** Le rôle du robot : à créer (`null`), à compléter, ou seulement à lui donner. Absent : il l'a déjà, avec tous ses droits. */
  outils?: { id: string | null; droits: bigint; /** Ceux qu'il avait, s'ils changent. */ avant?: bigint };
  /** Les salons où le robot travaille : leur numéro, ou `neuf:` et leur nom. */
  lieux: Partial<Record<Endroit, string>>;
  changements: Changement[];
  /** L'ordre voulu dans chaque catégorie : les salons du plan, puis les autres comme ils sont. */
  ordre: Record<Lieu, string[]>;
  /** Les catégories dans l'ordre voulu : un numéro, ou un lieu à créer. */
  categories: ({ id: string } | { creer: Lieu })[];
  /** L'ordre des salons ou des catégories n'est pas encore celui du plan. */
  ordreAFaire: boolean;
  /** Reconnu deux fois : rien ne bouge. */
  doubles: string[];
  /** Un rôle n'a exprès pas le droit de les voir : les cacher aux visiteurs les lui ouvrirait. Ils restent visibles ou en place. */
  interdits: string[];
  /** Ce qui manque pour tout faire, en français. */
  manques: string[];
  /** Qui compte comme membre du clan et comme équipe : le numéro de chaque rôle, pour que le plan les nomme avant tout changement. */
  roles: { membres: string[]; equipe: string[] };
  acces: Acces[];
  comptes: { avant: Comptes; apres: Comptes };
}
/** Des salons du plan fermés aux visiteurs une fois rangés, et les rôles qui les verront : calculés sur leurs réglages, pas supposés. */
export interface Acces {
  /** Leur numéro, ou `neuf:` et leur lieu. */
  salons: string[];
  /** Sans les administrateurs, qui voient tout, ni les robots. Vide : les administrateurs seuls. */
  roles: string[];
}
export interface Comptes {
  nouveau: number;
  membre: number;
}

const ecrire = (reglages: readonly Overwrite[]): Reglage[] => reglages.map((o) => ({ id: o.id, type: o.type, allow: String(o.allow), deny: String(o.deny) }));
export const enReglages = ecrire;
const memes = (a: readonly Overwrite[], b: readonly Overwrite[]): boolean => {
  const texte = (l: readonly Overwrite[]) => ecrire(l).filter((o) => o.allow !== "0" || o.deny !== "0").map((o) => `${o.type}:${o.id}:${o.allow}:${o.deny}`).sort().join();
  return texte(a) === texte(b);
};

/** Le même réglage avec ce droit donné, ou refusé ; les autres droits ne bougent pas. `type` : 0 un rôle, 1 un membre. */
function poser(reglages: readonly Overwrite[], id: string, droit: bigint, donne: boolean, type = 0): Overwrite[] {
  const ancien = reglages.find((o) => o.type === type && o.id === id) ?? { id, type, allow: 0n, deny: 0n };
  const neuf = { ...ancien, allow: donne ? ancien.allow | droit : ancien.allow & ~droit, deny: donne ? ancien.deny & ~droit : ancien.deny | droit };
  return [...reglages.filter((o) => !(o.type === type && o.id === id)), neuf];
}

const voit = (s: Serveur, c: Salon, roles: readonly string[]): boolean => (channelPermissions(s.id, s.roles, roles, "", c.overwrites) & P.VIEW_CHANNEL) !== 0n;
/** Ce rôle voit-il le salon sans compter le droit « Administrateur » ? */
const voitSansAdministrer = (s: Serveur, reglages: readonly Overwrite[], role: string): boolean =>
  (channelPermissions(s.id, s.roles.map((r) => ({ ...r, permissions: r.permissions & ~P.ADMINISTRATOR })), [role], "", reglages) & P.VIEW_CHANNEL) !== 0n;
/** Un rôle de robot : celui que Discord lui donne, ou un rôle nommé comme tel. */
const estUnRobot = (r: Role): boolean => r.bot === true || /bot$|^bot|^legaulois(?:outils)?$/.test(cle(r.name));
const administre = (r: Role): boolean => (r.permissions & P.ADMINISTRATOR) !== 0n;

/** Les rôles qui font un membre du clan : ceux qui voient général-gal quand tout le monde ne le voit pas, sinon le rôle « Membres [GAL] ». */
export function rolesDesMembres(s: Serveur): string[] {
  const modele = s.salons.filter((c) => c.type === ECRIT && cle(c.name) === SALON_DES_MEMBRES);
  const [salon] = modele;
  if (modele.length === 1 && salon && !voit(s, salon, [])) {
    const roles = s.roles.filter((r) => r.id !== s.id && !administre(r) && !estUnRobot(r) && voit(s, salon, [r.id])).map((r) => r.id);
    if (roles.length > 0) return roles;
  }
  const nommes = s.roles.filter((r) => cle(r.name) === ROLE_MEMBRE);
  return nommes.length === 1 ? nommes.map((r) => r.id) : [];
}

/** L'équipe, pour les archives : les rôles qui voient chat-staff. Sans ce salon, le rôle « Staff ». */
function rolesDeLEquipe(s: Serveur): string[] {
  const salon = SALON_DE_L_EQUIPE.map((n) => s.salons.filter((c) => c.type === ECRIT && cle(c.name) === n)).find((l) => l.length === 1)?.[0];
  return (salon && !voit(s, salon, []) ? s.roles.filter((r) => r.id !== s.id && !administre(r) && !estUnRobot(r) && voit(s, salon, [r.id])) : s.roles.filter((r) => cle(r.name) === ROLE_EQUIPE)).map((r) => r.id);
}

/** Un membre ordinaire : le rôle « Membres [GAL] » seul, pas ceux de l'équipe qui voient les mêmes salons et d'autres. */
function rolesOrdinaires(s: Serveur, membres: readonly string[]): readonly string[] {
  const ordinaires = membres.filter((id) => s.roles.some((r) => r.id === id && cle(r.name) === ROLE_MEMBRE));
  return ordinaires.length > 0 ? ordinaires : membres;
}

/**
 * Un robot qui voyait ce salon le voit toujours : il y travaille. « Administrateur » ne compte pas, car « Le Gaulois » ne l'a que
 * le temps du rangement : sans réglage à lui, il perdrait le salon dès qu'on le lui retire.
 */
function garderLesRobots(s: Serveur, c: Salon, neufs: Overwrite[]): Overwrite[] {
  let r = neufs;
  for (const role of s.roles) if (role.id !== s.id && estUnRobot(role) && voitSansAdministrer(s, c.overwrites, role.id) && !voitSansAdministrer(s, r, role.id)) r = poser(r, role.id, P.VIEW_CHANNEL, true);
  return r;
}

function pourLesMembres(s: Serveur, c: Salon, membres: readonly string[]): Overwrite[] {
  let r = poser(c.overwrites, s.id, P.VIEW_CHANNEL, false);
  for (const id of membres) if (voit(s, c, [id])) r = poser(r, id, P.VIEW_CHANNEL, true);
  return garderLesRobots(s, c, r);
}

/** Aux archives ou chez l'équipe : elle seule voit encore le salon. Les autres droits et les accès donnés en propre à quelqu'un restent. */
function pourLEquipe(s: Serveur, c: Salon, equipe: readonly string[]): Overwrite[] {
  const robots = new Set(s.roles.filter(estUnRobot).map((r) => r.id));
  let r = poser(c.overwrites, s.id, P.VIEW_CHANNEL, false).map((o) => (o.type === 0 && !robots.has(o.id) ? { ...o, allow: o.allow & ~P.VIEW_CHANNEL } : o));
  for (const id of equipe) r = poser(r, id, P.VIEW_CHANNEL | P.READ_MESSAGE_HISTORY, true);
  return garderLesRobots(s, c, r);
}

/**
 * Un rôle (« Muet », « Prison »…) a-t-il un refus de voir ce salon ? Chez Discord, l'accord donné à un rôle l'emporte sur le refus
 * donné à un autre : ouvrir le salon au rôle des membres le rendrait à un membre puni.
 */
const interditAUnRole = (s: Serveur, c: Salon): boolean =>
  c.overwrites.some((o) => o.type === 0 && o.id !== s.id && (o.deny & P.VIEW_CHANNEL) !== 0n && s.roles.some((r) => r.id === o.id && !administre(r) && !estUnRobot(r)));

/** Le salon doit-il se cacher à quelqu'un ? Déjà caché à ceux que le plan écarte, il garde ses réglages, parfois plus stricts. */
function aCacher(s: Serveur, c: Salon, pour: Place["pour"], membres: readonly string[]): boolean {
  const ouvert = voit(s, c, []);
  if (pour === "equipe") return ouvert || (membres.length > 0 && voit(s, c, rolesOrdinaires(s, membres)));
  return pour === "membres" && membres.length > 0 && ouvert;
}

const bonType = (c: Salon, place: Place): boolean => (place.vocal ? c.type === VOCAL : c.type === ECRIT || c.type === ANNONCES);

/** Le robot avec ses rôles et celui que /ranger lui donne, mais sans « Administrateur » : s'il lui manque un droit ici, il le reçoit en propre. */
function pourLeRobot(s: Serveur, robot: Robot, reglages: Overwrite[], peut: bigint): Overwrite[] {
  const roles = s.roles.map((r) => ({ ...r, permissions: (r.permissions & ~P.ADMINISTRATOR) | (r.id === s.id ? DROITS_DU_ROBOT : 0n) }));
  const manque = peut & ~channelPermissions(s.id, roles, robot.roles, robot.id, reglages);
  return manque === 0n ? reglages : poser(reglages, robot.id, manque, true, 1);
}

function compter(s: Serveur, membres: readonly string[], apres: ReadonlyMap<string, Overwrite[]>, neufs: readonly Neuf[] = []): Comptes {
  const un = rolesOrdinaires(s, membres);
  const nes = neufs.map((n): Salon => ({ id: n.lieu, name: n.nom, type: ECRIT, parentId: null, position: 0, sujet: "", dernier: null, overwrites: n.reglages }));
  const salons = [...nes, ...s.salons.filter((c) => c.type !== CATEGORIE && !estUnTicketOuvert(c, s)).map((c) => ({ ...c, overwrites: apres.get(c.id) ?? c.overwrites }))];
  return { nouveau: salons.filter((c) => voit(s, c, [])).length, membre: salons.filter((c) => voit(s, c, un)).length };
}

/** Les salons du plan que les visiteurs ne verront pas, réunis quand les mêmes rôles les voient. Un accès donné en propre à quelqu'un n'y est pas. */
function quiVoitQuoi(s: Serveur, numeros: readonly string[], apres: ReadonlyMap<string, Overwrite[]>, neufs: readonly Neuf[]): Acces[] {
  const roles = s.roles.filter((r) => r.id !== s.id && !administre(r) && !estUnRobot(r)).map((r) => r.id);
  const groupes = new Map<string, Acces>();
  for (const id of numeros) {
    const reglages = neufs.find((n) => `${NEUF}${n.lieu}` === id)?.reglages ?? apres.get(id) ?? s.salons.find((c) => c.id === id)?.overwrites;
    if (!reglages) continue;
    const ouvertA = (r: readonly string[]): boolean => (channelPermissions(s.id, s.roles, r, "", reglages) & P.VIEW_CHANNEL) !== 0n;
    if (ouvertA([])) continue;
    const eux = roles.filter((r) => ouvertA([r]));
    const groupe = groupes.get(eux.join()) ?? { salons: [], roles: eux };
    groupe.salons.push(id);
    groupes.set(eux.join(), groupe);
  }
  return [...groupes.values()];
}

/** Chaque catégorie du plan telle qu'elle est aujourd'hui : à son nom, sinon au salon qu'elle contient. Une catégorie ne sert qu'un lieu. */
function categoriesDuPlan(s: Serveur, lieux: readonly Lieu[]): Map<Lieu, Salon | null> {
  const toutes = s.salons.filter((c) => c.type === CATEGORIE);
  const prises = new Set<string>();
  const trouvees = new Map<Lieu, Salon | null>();
  const garder = (lieu: Lieu, c: Salon | undefined): void => {
    if (c) prises.add(c.id);
    trouvees.set(lieu, c ?? null);
  };
  for (const lieu of lieux) {
    const parNom = CATEGORIES[lieu].cles.map((n) => toutes.filter((c) => cle(sansNombre(c.name)) === n)).find((l) => l.length > 0) ?? [];
    for (const c of parNom) prises.add(c.id);
    garder(lieu, parNom.length === 1 ? parNom[0] : undefined);
  }
  for (const lieu of lieux) {
    const { cles, reperes = [] } = CATEGORIES[lieu];
    // Deux du même nom : rien ne dit laquelle est la bonne.
    if (trouvees.get(lieu) || toutes.some((c) => cles.includes(cle(sansNombre(c.name))))) continue;
    const parents = reperes.flatMap((n) => s.salons.filter((c) => c.type !== CATEGORIE && cle(c.name) === n && !dansLesLogs(c, s)).map((c) => c.parentId));
    garder(lieu, toutes.find((c) => parents.includes(c.id) && !prises.has(c.id)));
  }
  return trouvees;
}

/**
 * Ce que /ranger ferait maintenant. Tout est déjà rangé : aucun changement. `origines` : comment étaient les salons avant le
 * premier rangement, pour que le plan puisse changer d'avis sur l'un d'eux.
 */
export function faireLePlan(s: Serveur, robot: Robot, origines: ReadonlyMap<string, Avant> = new Map()): Plan {
  const membres = rolesDesMembres(s);
  const equipe = rolesDeLEquipe(s);
  const lieux = Object.keys(CATEGORIES) as Lieu[];
  const parents = categoriesDuPlan(s, lieux);
  const doubles: string[] = [];
  const interdits: string[] = [];
  const manques: string[] = [];
  const changements: Changement[] = [];
  const neufs: Neuf[] = [];
  const duRobot: Plan["lieux"] = {};
  const ordre = Object.fromEntries(lieux.map((l) => [l, [] as string[]])) as Record<Lieu, string[]>;
  const apres = new Map<string, Overwrite[]>();
  const places = new Set<string>();
  const cacheATous: Overwrite[] = [{ id: s.id, type: 0, allow: 0n, deny: P.VIEW_CHANNEL }, ...equipe.map((id) => ({ id, type: 0, allow: P.VIEW_CHANNEL | P.READ_MESSAGE_HISTORY, deny: 0n }))];

  for (const lieu of lieux) {
    const c = parents.get(lieu);
    const { nom } = CATEGORIES[lieu];
    if (!c) continue;
    const ici = CATEGORIES_DU_ROBOT.find((x) => x.dans === lieu);
    if (ici) duRobot[ici.lieu] = c.id;
    const reglages = ici ? pourLeRobot(s, robot, c.overwrites, ici.peut) : c.overwrites;
    const change: Changement = {
      id: c.id,
      avant: { nom: c.name, parent: c.parentId, position: c.position, reglages: ecrire(c.overwrites) },
      lieu,
      ...(nom !== undefined && nom !== sansNombre(c.name) && cle(nom) !== cle(sansNombre(c.name)) ? { nom } : {}),
      ...(memes(reglages, c.overwrites) ? {} : { reglages }),
    };
    if (change.nom !== undefined || change.reglages) changements.push(change);
  }

  const premierNom = (c: Salon): string => (NOMS_DONNES.has(cle(c.name)) ? (origines.get(c.id)?.nom ?? c.name) : c.name);
  const robots = new Set(s.roles.filter(estUnRobot).map((r) => r.id));
  const sansRobots = (l: readonly Overwrite[]): Overwrite[] => l.filter((o) => !robots.has(o.id));
  /**
   * Aux archives, un salon a perdu ses accès : celui qui en sort retrouve ceux d'avant, mais seulement s'il porte encore les
   * réglages que le robot lui a donnés là. Ce que l'équipe a fermé ou changé de sa main depuis reste comme elle l'a mis.
   */
  const commeAvant = (c: Salon): Salon => {
    const origine = origines.get(c.id);
    if (!origine) return c;
    const avant = { ...c, overwrites: parseOverwrites(origine.reglages).filter((o) => o.type === 1 || s.roles.some((r) => r.id === o.id)) };
    return memes(sansRobots(c.overwrites), sansRobots(pourLEquipe(s, avant, equipe))) ? avant : c;
  };

  const placer = (c: Salon, place: Pick<Place, "dans" | "nom" | "pour" | "robot">): void => {
    const sort = place.dans !== "archives" && c.parentId !== null && c.parentId === parents.get("archives")?.id;
    const vu = place.dans === "archives" || place.pour === "equipe" ? c : commeAvant(c);
    const pour = place.dans === "archives" ? "equipe" : place.pour;
    const cacher = aCacher(s, vu, pour, membres);
    const interdit = cacher && interditAUnRole(s, vu);
    if (interdit) interdits.push(c.name);
    if (interdit && place.dans === "archives") return;
    // Sans savoir qui est l'équipe, rien ne se cache derrière elle : elle y perdrait ses salons.
    if (pour === "equipe" && equipe.length === 0) return;
    places.add(c.id);
    const parent = parents.get(place.dans) ?? null;
    if (!parent && !CATEGORIES[place.dans].creer) return;
    if (place.robot) duRobot[place.robot.lieu] = c.id;
    ordre[place.dans].push(c.id);
    const caches = !cacher || interdit ? vu.overwrites : pour === "equipe" ? pourLEquipe(s, vu, equipe) : pourLesMembres(s, vu, membres);
    const nom = place.nom ?? premierNom(c);
    const reglages = place.robot ? pourLeRobot(s, robot, caches, place.robot.peut) : caches;
    const change: Changement = {
      id: c.id,
      avant: { nom: c.name, parent: c.parentId, position: c.position, reglages: ecrire(c.overwrites) },
      lieu: place.dans,
      ...(cacher && !interdit && pour && place.dans !== "archives" && !sort ? { cache: pour } : {}),
      ...(sort ? { sort } : {}),
      ...(nom !== c.name ? { nom, ...(place.nom === undefined ? { redevient: true as const } : {}) } : {}),
      ...(!parent ? { vers: { creer: place.dans } } : parent.id !== c.parentId ? { vers: { id: parent.id } } : {}),
      ...(memes(reglages, c.overwrites) ? {} : { reglages }),
    };
    if (change.reglages) apres.set(c.id, reglages);
    if (change.nom !== undefined || change.vers || change.reglages) changements.push(change);
  };

  for (const place of PLAN) {
    const memeNom = s.salons.filter((c) => bonType(c, place) && place.cles.includes(cle(premierNom(c))) && !estUnTicketOuvert(c, s) && !dansLesLogs(c, s));
    // Deux du même nom : celui qui est déjà à sa place est le bon.
    const enPlace = memeNom.filter((c) => c.parentId !== null && c.parentId === parents.get(place.dans)?.id);
    const trouves = memeNom.length > 1 && enPlace.length === 1 ? enPlace : memeNom;
    if (trouves.length > 1) doubles.push(trouves[0]!.name);
    else if (trouves[0]) placer(trouves[0], place);
    else if (place.creer !== undefined && place.nom !== undefined && place.robot && parents.get(place.dans) && (place.pour !== "equipe" || equipe.length > 0)) {
      // Son salon n'existe pas : les réglages de sa catégorie (un rôle « Muet » y reste puni), et seul le robot y écrit, sauf chez l'équipe.
      const base = place.pour === "equipe" ? cacheATous : poser(parents.get(place.dans)!.overwrites.map((o) => ({ ...o, allow: o.allow & ~SANS_ECRIRE })), s.id, SANS_ECRIRE, false);
      neufs.push({ lieu: place.robot.lieu, nom: place.nom, sujet: place.creer, parent: parents.get(place.dans)!.id, reglages: poser(base, robot.id, place.robot.peut, true, 1) });
      duRobot[place.robot.lieu] = `${NEUF}${place.robot.lieu}`;
      ordre[place.dans].push(`${NEUF}${place.robot.lieu}`);
    }
  }
  for (const c of s.salons) if (c.type === VOCAL && COMPTEUR.test(cle(c.name))) placer(c, { dans: "archives" });

  // Les salons que le plan ne connaît pas gardent leur place, après les siens. Les vocaux ne changent pas d'ordre.
  const rang = dansLOrdre(s.salons);
  const dedans = (lieu: Lieu): string[] => rang.filter((c) => c.type !== CATEGORIE && c.parentId !== null && c.parentId === parents.get(lieu)?.id).map((c) => c.id);
  for (const lieu of lieux) {
    if (lieu === "vocal") ordre[lieu] = [...dedans(lieu).filter((id) => ordre[lieu].includes(id) || !places.has(id)), ...ordre[lieu].filter((id) => !dedans(lieu).includes(id))];
    else ordre[lieu].push(...dedans(lieu).filter((id) => !places.has(id)));
  }
  const creer = lieux.flatMap((lieu) => {
    const { nom, creer: aCreer } = CATEGORIES[lieu];
    return !parents.get(lieu) && aCreer && nom !== undefined && ordre[lieu].length > 0 ? [{ lieu, nom, reglages: lieu === "clan" ? [] : cacheATous }] : [];
  });
  for (const lieu of lieux) if (!parents.get(lieu) && !CATEGORIES[lieu].creer) manques.push(`La catégorie « ${CATEGORIES[lieu].dit} », absente ou en double : ses salons ne bougent pas`);
  if (equipe.length === 0) manques.push("Les rôles de l'équipe : ni « chat-staff » ni le rôle « Staff » ne les disent, donc rien ne part aux archives ni au Panel Staff");
  if (membres.length === 0) manques.push("Le rôle « Membres [GAL] » : sans lui, aucun salon ne se cache aux visiteurs");

  const role = s.roles.find((r) => r.name === ROLE_DU_ROBOT && !r.bot);
  const droits = (role?.permissions ?? 0n) | DROITS_DU_ROBOT;
  const outils = role && role.permissions === droits && robot.roles.includes(role.id) ? undefined : { id: role?.id ?? null, droits, ...(role && role.permissions !== droits ? { avant: role.permissions } : {}) };

  const categories = rangDesCategories(rang, parents, creer.map((c) => c.lieu));
  const categoriesAujourdhui = rang.filter((c) => c.type === CATEGORIE).map((c) => c.id);
  const ordreAFaire = lieux.some((l) => parents.get(l) !== null && ordre[l].join() !== dedans(l).join()) || categories.map((c) => ("id" in c ? c.id : c.creer)).join() !== categoriesAujourdhui.join();
  const acces = quiVoitQuoi(s, lieux.flatMap((l) => ordre[l].filter((id) => places.has(id) || id.startsWith(NEUF))), apres, neufs);
  const comptes = { avant: compter(s, membres, new Map()), apres: compter(s, membres, apres, neufs) };
  return { creer, neufs, ...(outils ? { outils } : {}), lieux: duRobot, changements, ordre, categories, ordreAFaire, doubles, interdits, manques, roles: { membres, equipe }, acces, comptes };
}

/** « ticket » est le salon du panneau ; « ticket-jod » est celui d'un joueur, et ne bouge jamais. */
const estUnTicketOuvert = (c: Salon, s: Serveur): boolean => !/^(?:tickets?|cmdbot)$/.test(cle(c.name)) && estUnTicket(c, s.salons);

/** Le journal d'un autre robot a ses propres salons « rôles » ou « membre » : ceux-là ne sont pas ceux du plan. */
const dansLesLogs = (c: Salon, s: Serveur): boolean => {
  const parent = s.salons.find((p) => p.id === c.parentId);
  return parent !== undefined && /^logs?$/.test(cle(parent.name));
};

/** Celles du plan dans leur ordre, les archives tout en bas ; les autres gardent le leur, au-dessus si elles y étaient déjà, sinon après. */
function rangDesCategories(rang: readonly Salon[], parents: ReadonlyMap<Lieu, Salon | null>, aCreer: readonly Lieu[]): Plan["categories"] {
  const une = (lieu: Lieu): Plan["categories"] => {
    const c = parents.get(lieu);
    return c ? [{ id: c.id }] : aCreer.includes(lieu) ? [{ creer: lieu }] : [];
  };
  const duPlan = new Set([...parents.values()].flatMap((c) => (c ? [c.id] : [])));
  const toutes = rang.filter((c) => c.type === CATEGORIE);
  const premiere = toutes.findIndex((c) => duPlan.has(c.id) && c.id !== parents.get("archives")?.id);
  const autres = (l: readonly Salon[]): Plan["categories"] => l.filter((c) => !duPlan.has(c.id)).map((c) => ({ id: c.id }));
  return [
    ...autres(toutes.slice(0, Math.max(premiere, 0))),
    ...(Object.keys(CATEGORIES) as Lieu[]).filter((l) => l !== "archives").flatMap(une),
    ...autres(toutes.slice(Math.max(premiere, 0))),
    ...une("archives"),
  ];
}

/**
 * Les positions à envoyer en une fois (`PATCH /guilds/{serveur}/channels`) : seulement les salons et catégories du plan. Une
 * catégorie que Discord a refusé de créer n'a pas reçu ses salons : ils gardent leur rang là où ils sont.
 */
export function positions(plan: Plan, crees: Readonly<Record<string, string | undefined>>): { id: string; position: number }[] {
  const numero = (c: Plan["categories"][number]): string | undefined => ("id" in c ? c.id : crees[c.creer]);
  return [
    ...plan.categories.map(numero).filter((id): id is string => id !== undefined).map((id, position) => ({ id, position })),
    ...(Object.keys(plan.ordre) as Lieu[])
      .filter((lieu) => crees[lieu] !== undefined || !plan.creer.some((c) => c.lieu === lieu))
      .flatMap((lieu) =>
        plan.ordre[lieu].flatMap((id, position) => {
          const vrai = id.startsWith(NEUF) ? crees[id.slice(NEUF.length)] : id;
          return vrai === undefined ? [] : [{ id: vrai, position }];
        }),
      ),
  ];
}

/** Ce qu'il faut garder pour « Tout remettre » : les salons touchés en entier, et la position de tous. */
export function photo(s: Serveur, plan: Plan): { salons: Record<string, Avant>; positions: Record<string, number> } {
  return { salons: Object.fromEntries(plan.changements.map((c) => [c.id, c.avant])), positions: Object.fromEntries(s.salons.map((c) => [c.id, c.position])) };
}
