/**
 * Le plan de /ranger (docs/direction/21-3-ranger-le-serveur.md) : où va chaque salon du Discord du clan. Maquette « Le Discord
 * rangé » validée par le pilote le 1er janvier 2027.
 *
 * Ce fichier ne fait que calculer : il lit le serveur tel qu'il est, dit ce qui change, et retient comment c'était. Rien n'est
 * envoyé à Discord d'ici (`ranger.ts`). Quatre règles :
 * - aucun salon n'est supprimé : celui qui ne sert plus part dans des archives que seule l'équipe voit ;
 * - personne ne voit un salon qu'il ne voyait pas avant : un salon déjà caché aux visiteurs garde ses réglages ;
 * - un salon que le plan ne reconnaît pas, ou qu'il reconnaît deux fois, ne bouge pas, et le plan le dit ;
 * - seulement ce qui marche déjà sans lui : un salon que doit remplacer une fonction à venir reste à sa place (les vocaux de
 *   DraftBot, le Vocal EVENT, opl, le panneau de l'équipe).
 */
import { cle, dansLOrdre, estUnTicket, type Salon, type Serveur } from "./bilan.ts";
import { channelPermissions, PERMISSIONS as P, type Overwrite, type Role } from "./tickets.ts";

const ECRIT = 0;
const VOCAL = 2;
const CATEGORIE = 4;
const ANNONCES = 5;

export type Lieu = "informations" | "clan" | "textuel" | "vocal" | "archives";

interface Categorie {
  cle: string;
  /** Son nom dans une phrase. */
  dit: string;
  /** Le nom qu'elle prend si /ranger doit la créer. Sans nom, elle doit déjà exister. */
  nom?: string;
}
/** Les catégories du plan, dans l'ordre de l'écran. Les archives se mettent tout en bas. */
export const CATEGORIES: Readonly<Record<Lieu, Categorie>> = {
  informations: { cle: "informations", dit: "Informations" },
  clan: { cle: "leclan", dit: "Le clan", nom: "🛖 → Le clan" },
  textuel: { cle: "textuel", dit: "Textuel" },
  vocal: { cle: "vocal", dit: "Vocal" },
  archives: { cle: "archives", dit: "Archives", nom: "📦 → Archives" },
};

interface Place {
  /** Le nom du salon sans accent ni décoration (`cle`), aujourd'hui puis une fois rangé : un second passage le reconnaît. */
  cles: readonly string[];
  dans: Lieu;
  /** Son nouveau nom, s'il change. */
  nom?: string;
  /** Caché à qui n'est pas membre du clan. */
  membres?: true;
}
export const PLAN: readonly Place[] = [
  { cles: ["reglement"], dans: "informations" },
  { cles: ["annonce"], dans: "informations" },
  { cles: ["roles"], dans: "informations" },
  { cles: ["ticket", "tickets"], dans: "informations" },
  { cles: ["grades"], dans: "informations" },
  { cles: ["nouveaux"], dans: "informations", membres: true },
  { cles: ["galrapport"], dans: "clan" },
  { cles: ["trackervictoire"], dans: "clan", nom: "・「🏅」tracker-victoire" },
  { cles: ["classementspoints", "classement"], dans: "clan", nom: "・「🏆」classement" },
  { cles: ["villagedesgaulois", "mongaulois"], dans: "clan", nom: "・「🛖」mon-gaulois", membres: true },
  { cles: ["marchedesgaulois", "marche"], dans: "clan", nom: "・「💲」marché", membres: true },
  { cles: ["antibot"], dans: "textuel" },
  { cles: ["general"], dans: "textuel" },
  { cles: ["generalgal"], dans: "textuel" },
  { cles: ["media"], dans: "textuel", membres: true },
  { cles: ["routedelinfini"], dans: "textuel", membres: true },
  { cles: ["commandes"], dans: "textuel", membres: true },
  { cles: ["afk15m"], dans: "vocal", membres: true },
  { cles: ["giveaway"], dans: "archives" },
  { cles: ["boosters"], dans: "archives" },
  { cles: ["duelgaulois"], dans: "archives" },
  { cles: ["infopixelmap"], dans: "archives" },
  { cles: ["moderateur"], dans: "archives" },
  { cles: ["dev"], dans: "archives" },
  { cles: ["historique"], dans: "archives" },
];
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
  /** Il se cache aux visiteurs. */
  cache: boolean;
}
export interface Plan {
  /** Les catégories à créer, avec leurs réglages. */
  creer: { lieu: Lieu; nom: string; reglages: Overwrite[] }[];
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
  comptes: { avant: Comptes; apres: Comptes };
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

/** Le même réglage avec ce droit donné, ou refusé ; les autres droits ne bougent pas. */
function poser(reglages: readonly Overwrite[], id: string, droit: bigint, donne: boolean): Overwrite[] {
  const ancien = reglages.find((o) => o.type === 0 && o.id === id) ?? { id, type: 0, allow: 0n, deny: 0n };
  const neuf = { ...ancien, allow: donne ? ancien.allow | droit : ancien.allow & ~droit, deny: donne ? ancien.deny & ~droit : ancien.deny | droit };
  return [...reglages.filter((o) => !(o.type === 0 && o.id === id)), neuf];
}

const voit = (s: Serveur, c: Salon, roles: readonly string[]): boolean => (channelPermissions(s.id, s.roles, roles, "", c.overwrites) & P.VIEW_CHANNEL) !== 0n;
/** Ce rôle voit-il le salon sans compter le droit « Administrateur » ? */
const voitSansAdministrer = (s: Serveur, reglages: readonly Overwrite[], role: string): boolean =>
  (channelPermissions(s.id, s.roles.map((r) => ({ ...r, permissions: r.permissions & ~P.ADMINISTRATOR })), [role], "", reglages) & P.VIEW_CHANNEL) !== 0n;
/** Un rôle de robot : celui que Discord lui donne, ou un rôle nommé comme tel. */
const estUnRobot = (r: Role): boolean => r.bot === true || /bot$|^bot|^legaulois$/.test(cle(r.name));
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

/** Aux archives : seule l'équipe voit encore le salon. Les autres droits et les accès donnés en propre à quelqu'un restent. */
function pourLesArchives(s: Serveur, c: Salon, equipe: readonly string[]): Overwrite[] {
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
function aCacher(s: Serveur, c: Salon, place: Pick<Place, "dans" | "membres">, membres: readonly string[]): boolean {
  const ouvert = voit(s, c, []);
  if (place.dans === "archives") return ouvert || (membres.length > 0 && voit(s, c, rolesOrdinaires(s, membres)));
  return place.membres === true && membres.length > 0 && ouvert;
}

const bonType = (c: Salon, lieu: Lieu): boolean => (lieu === "vocal" ? c.type === VOCAL : c.type === ECRIT || c.type === ANNONCES);

function compter(s: Serveur, membres: readonly string[], apres: ReadonlyMap<string, Overwrite[]>): Comptes {
  const un = rolesOrdinaires(s, membres);
  const salons = s.salons.filter((c) => c.type !== CATEGORIE && !estUnTicketOuvert(c, s)).map((c) => ({ ...c, overwrites: apres.get(c.id) ?? c.overwrites }));
  return { nouveau: salons.filter((c) => voit(s, c, [])).length, membre: salons.filter((c) => voit(s, c, un)).length };
}

/** Ce que /ranger ferait maintenant. Tout est déjà rangé : aucun changement. */
export function faireLePlan(s: Serveur): Plan {
  const membres = rolesDesMembres(s);
  const equipe = rolesDeLEquipe(s);
  const categorie = (lieu: Lieu): Salon | null => {
    const trouvees = s.salons.filter((c) => c.type === CATEGORIE && cle(c.name) === CATEGORIES[lieu].cle);
    return trouvees.length === 1 ? trouvees[0]! : null;
  };
  const lieux = Object.keys(CATEGORIES) as Lieu[];
  const parents = new Map(lieux.map((l) => [l, categorie(l)]));
  const doubles: string[] = [];
  const interdits: string[] = [];
  const manques: string[] = [];
  const changements: Changement[] = [];
  const ordre = Object.fromEntries(lieux.map((l) => [l, [] as string[]])) as Record<Lieu, string[]>;
  const apres = new Map<string, Overwrite[]>();
  const places = new Set<string>();

  const placer = (c: Salon, place: Pick<Place, "dans" | "nom" | "membres">): void => {
    const cacher = aCacher(s, c, place, membres);
    const interdit = cacher && interditAUnRole(s, c);
    if (interdit) interdits.push(c.name);
    if (interdit && place.dans === "archives") return;
    places.add(c.id);
    const parent = parents.get(place.dans) ?? null;
    if (!parent && CATEGORIES[place.dans].nom === undefined) return;
    ordre[place.dans].push(c.id);
    const reglages = !cacher || interdit ? c.overwrites : place.dans === "archives" ? pourLesArchives(s, c, equipe) : pourLesMembres(s, c, membres);
    const change: Changement = {
      id: c.id,
      avant: { nom: c.name, parent: c.parentId, position: c.position, reglages: ecrire(c.overwrites) },
      lieu: place.dans,
      cache: cacher && !interdit && place.dans !== "archives",
      ...(place.nom !== undefined && place.nom !== c.name ? { nom: place.nom } : {}),
      ...(!parent ? { vers: { creer: place.dans } } : parent.id !== c.parentId ? { vers: { id: parent.id } } : {}),
      ...(memes(reglages, c.overwrites) ? {} : { reglages }),
    };
    if (change.reglages) apres.set(c.id, reglages);
    if (change.nom !== undefined || change.vers || change.reglages) changements.push(change);
  };

  for (const place of PLAN) {
    const memeNom = s.salons.filter((c) => bonType(c, place.dans) && place.cles.includes(cle(c.name)) && !estUnTicketOuvert(c, s) && !dansLesLogs(c, s));
    // Deux du même nom : celui qui est déjà à sa place est le bon.
    const enPlace = memeNom.filter((c) => c.parentId !== null && c.parentId === parents.get(place.dans)?.id);
    const trouves = memeNom.length > 1 && enPlace.length === 1 ? enPlace : memeNom;
    if (trouves.length > 1) doubles.push(trouves[0]!.name);
    else if (trouves[0]) placer(trouves[0], place);
  }
  for (const c of s.salons) if (c.type === VOCAL && COMPTEUR.test(cle(c.name))) placer(c, { dans: "archives" });

  // Les salons que le plan ne connaît pas gardent leur place, après les siens. Les vocaux ne changent pas d'ordre.
  const rang = dansLOrdre(s.salons);
  const dedans = (lieu: Lieu): string[] => rang.filter((c) => c.type !== CATEGORIE && c.parentId !== null && c.parentId === parents.get(lieu)?.id).map((c) => c.id);
  for (const lieu of lieux) {
    if (lieu === "vocal") ordre[lieu] = [...dedans(lieu), ...ordre[lieu].filter((id) => !dedans(lieu).includes(id))];
    else ordre[lieu].push(...dedans(lieu).filter((id) => !places.has(id)));
  }
  const creer = lieux.flatMap((lieu) => {
    const { nom } = CATEGORIES[lieu];
    return !parents.get(lieu) && nom !== undefined && ordre[lieu].length > 0 ? [{ lieu, nom, reglages: lieu === "archives" ? [{ id: s.id, type: 0, allow: 0n, deny: P.VIEW_CHANNEL }, ...equipe.map((id) => ({ id, type: 0, allow: P.VIEW_CHANNEL | P.READ_MESSAGE_HISTORY, deny: 0n }))] : [] }] : [];
  });
  for (const lieu of lieux) if (!parents.get(lieu) && CATEGORIES[lieu].nom === undefined) manques.push(`La catégorie « ${CATEGORIES[lieu].dit} », absente ou en double : ses salons ne bougent pas`);
  if (membres.length === 0) manques.push("Le rôle « Membres [GAL] » : sans lui, aucun salon ne se cache aux visiteurs");

  const categories = rangDesCategories(rang, parents, creer.map((c) => c.lieu));
  const categoriesAujourdhui = rang.filter((c) => c.type === CATEGORIE).map((c) => c.id);
  const ordreAFaire = lieux.some((l) => parents.get(l) !== null && ordre[l].join() !== dedans(l).join()) || categories.map((c) => ("id" in c ? c.id : c.creer)).join() !== categoriesAujourdhui.join();
  return { creer, changements, ordre, categories, ordreAFaire, doubles, interdits, manques, comptes: { avant: compter(s, membres, new Map()), apres: compter(s, membres, apres) } };
}

/** « ticket » est le salon du panneau ; « ticket-jod » est celui d'un joueur, et ne bouge jamais. */
const estUnTicketOuvert = (c: Salon, s: Serveur): boolean => !/^tickets?$/.test(cle(c.name)) && estUnTicket(c, s.salons);

/** Le journal d'un autre robot a ses propres salons « rôles » ou « membre » : ceux-là ne sont pas ceux du plan. */
const dansLesLogs = (c: Salon, s: Serveur): boolean => {
  const parent = s.salons.find((p) => p.id === c.parentId);
  return parent !== undefined && /^logs?$/.test(cle(parent.name));
};

/** « Le clan » vient juste après « Informations », les archives tout en bas ; les autres catégories gardent leur ordre. */
function rangDesCategories(rang: readonly Salon[], parents: ReadonlyMap<Lieu, Salon | null>, aCreer: readonly Lieu[]): Plan["categories"] {
  const une = (lieu: Lieu): Plan["categories"] => {
    const c = parents.get(lieu);
    return c ? [{ id: c.id }] : aCreer.includes(lieu) ? [{ creer: lieu }] : [];
  };
  const fixes = new Set([parents.get("clan")?.id, parents.get("archives")?.id]);
  const autres = rang.filter((c) => c.type === CATEGORIE && !fixes.has(c.id));
  const informations = parents.get("informations")?.id;
  const clan = une("clan");
  return [...(informations === undefined ? clan : []), ...autres.flatMap((c) => [{ id: c.id }, ...(c.id === informations ? clan : [])]), ...une("archives")];
}

/**
 * Les positions à envoyer en une fois (`PATCH /guilds/{serveur}/channels`) : seulement les salons et catégories du plan. Une
 * catégorie que Discord a refusé de créer n'a pas reçu ses salons : ils gardent leur rang là où ils sont.
 */
export function positions(plan: Plan, crees: Readonly<Partial<Record<Lieu, string>>>): { id: string; position: number }[] {
  const numero = (c: Plan["categories"][number]): string | undefined => ("id" in c ? c.id : crees[c.creer]);
  return [
    ...plan.categories.map(numero).filter((id): id is string => id !== undefined).map((id, position) => ({ id, position })),
    ...(Object.keys(plan.ordre) as Lieu[])
      .filter((lieu) => crees[lieu] !== undefined || !plan.creer.some((c) => c.lieu === lieu))
      .flatMap((lieu) => plan.ordre[lieu].map((id, position) => ({ id, position }))),
  ];
}

/** Ce qu'il faut garder pour « Tout remettre » : les salons touchés en entier, et la position de tous. */
export function photo(s: Serveur, plan: Plan): { salons: Record<string, Avant>; positions: Record<string, number> } {
  return { salons: Object.fromEntries(plan.changements.map((c) => [c.id, c.avant])), positions: Object.fromEntries(s.salons.map((c) => [c.id, c.position])) };
}
