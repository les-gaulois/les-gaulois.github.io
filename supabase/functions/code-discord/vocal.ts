/**
 * « Créer ton vocal » (docs/direction/21-9-creer-ton-vocal.md ; maquette « Le Discord rangé », validée par le pilote le 1er
 * janvier 2027) :
 *
 * - le panneau de créer-ton-vocal montre les vocaux ouverts et ceux qui cherchent une équipe, et ouvre un vocal d'un clic ;
 * - dans le chat de chaque vocal, un panneau règle qui entre, le nom, les places, qui est coupé, et appelle le clan ;
 * - chaque minute (`vocalTic`), le robot efface les vocaux vides, fête une victoire jouée ensemble, et envoie la soirée dans
 *   gal-rapport une fois le vocal effacé.
 *
 * Les droits d'un vocal se recalculent toujours en entier (`reglagesDe`) : ceux de la catégorie, puis qui est fermé dehors,
 * invité ou coupé. Le panneau porte dans ses boutons le numéro du propriétaire : lui seul, et qui gère les salons, s'en sert.
 * Un accord donné à quelqu'un l'emporte chez Discord sur le refus d'un de ses rôles : qui n'a pas le droit de parler dans les
 * vocaux du serveur n'en ouvre pas et ne s'invite pas, et le staff ne se coupe ni ne s'exclut (`peutIci`).
 * Migration `20270102000500_vocaux_crees.sql`. N'importe d'`index.ts` que des types.
 */
import { bandeauDeVocal, cherchentUneEquipe, equipe, ligneDeVocal, panneau, type Quelquun } from "./atelier/images.ts";
import type { Dessin } from "./atelier/toile.ts";
import {
  ajouterPourLui,
  bouton,
  direSeul,
  gauloisDe,
  lien,
  lienDuSalon,
  lirePanneau,
  lireLesLieux,
  listeDe,
  memeLargeur,
  modifier,
  nomDuMembre,
  nomPropre,
  ouvrirFenetre,
  poserPanneau,
  poster,
  record,
  repondre,
  SNOWFLAKE,
  tropTard,
  type Bloc,
  type Clic,
  type Loose,
  type Page,
} from "./reponses.ts";
import { PANEL_ROLES } from "./roles.ts";
import { channelPermissions, parseOverwrites, parseRoles, PERMISSIONS as P, quoteAnswer, type Overwrite, type Role } from "./tickets.ts";
import { presentsDuServeur, vocauxTic } from "./vocaux.ts";
import type { Deps } from "./index.ts";

export const PREFIXE = "vocal:";
const CONNECT = 1n << 20n;
const STATUT = 1n << 48n;
const SOUNDBOARD = (1n << 42n) | (1n << 45n);
/** Ce qui se coupe, dans l'ordre de la fenêtre. */
const COUPURES = [
  { champ: "micro", nom: "Micro", court: "Micro", droits: 1n << 21n },
  { champ: "video", nom: "Vidéo et partage d'écran", court: "Vidéo", droits: 1n << 9n },
  { champ: "sons", nom: "Soundboard", court: "Soundboard", droits: SOUNDBOARD },
] as const;
const TOUS = "tous";
const ENTRER = P.VIEW_CHANNEL | CONNECT;
const PARLER = ENTRER | COUPURES[0].droits;
/** Expulser, bannir, gérer les salons, le serveur ou les messages, rendre muet, déplacer, exclure : un de ces droits fait le staff. */
const DU_STAFF = (1n << 1n) | (1n << 2n) | P.MANAGE_CHANNELS | P.MANAGE_GUILD | (1n << 13n) | (1n << 22n) | (1n << 24n) | (1n << 40n);
const DU_PROPRIETAIRE = ENTRER | (1n << 21n) | (1n << 9n) | SOUNDBOARD | P.SEND_MESSAGES | P.READ_MESSAGE_HISTORY;
const DU_ROBOT = ENTRER | P.SEND_MESSAGES | P.ATTACH_FILES | P.EMBED_LINKS | P.READ_MESSAGE_HISTORY | P.MANAGE_CHANNELS | (1n << 24n) | STATUT;
/** Ce qu'il faut au robot dans la catégorie des vocaux : il ne peut donner que ce qu'il a. */
export const DROITS_DES_VOCAUX = DU_ROBOT | DU_PROPRIETAIRE | P.MANAGE_ROLES;

const ETATS = ["Ouvert à tous", "Sur demande", "Avec un code"] as const;
const STATUTS = ["🔊 Ouvert à tous", "✋ Sur demande", "🔒 Avec un code"] as const;
const VERT = 0x2fa84f;
const ROUGE = 0xc0392b;
/** Vocaux montrés en images à la fois, et lignes de la liste « Rejoindre » : Discord n'accepte que 40 éléments par message. */
const PAR_IMAGE = 6;
const PAR_LISTE = 10;

export const VOCAL_TEXTES = {
  ancien: "Ce bouton n'est plus à jour. Sers-toi du panneau du salon.",
  tard: "Le clic est arrivé trop tard : rien n'a changé. Recommence.",
  parti: "Ce vocal n'existe plus.",
  panne: "Ça n'a pas marché, et rien n'a changé. Réessaie dans un moment.",
  enCours: "Ton vocal s'ouvre déjà. Attends quelques secondes.",
  complet: "Il y a déjà 25 vocaux ouverts. Rejoins-en un, ou réessaie plus tard.",
  sansDroit: "Le robot n'a pas le droit d'ouvrir un vocal ici. Préviens le staff.",
  sansLieu: "Les vocaux ne sont pas encore en place. Préviens le staff.",
  cherche: "Tu es dans la liste pendant une heure. Celui qui t'invite te mentionne.",
  plusCherche: "Tu n'es plus dans la liste.",
  bonCode: (salon: string) => `Bon code. Tu peux entrer dans <#${salon}>.`,
  mauvaisCode: "Ce n'est pas le bon code. Tu peux réessayer.",
  tropDeCodes: "Cinq codes faux, c'est trop. Réessaie dans dix minutes.",
  demandePartie: (pseudo: string) => `Ta demande est partie. ${pseudo} peut l'accepter ou la refuser.`,
  demandeDeja: (pseudo: string) => `Ta demande est déjà partie. ${pseudo} ne l'a pas encore vue.`,
  demandeRefusee: "Ta demande a été refusée. Tu peux la refaire dans dix minutes.",
  ferme: "Ton vocal est fermé. Ouvre-le d'abord, sinon personne ne pourra entrer.",
  attends: "Tu viens d'appeler le clan. Attends un peu avant de recommencer.",
  nomTropVite: "Les places sont changées. Le nom, non : Discord n'accepte que deux changements en dix minutes. Réessaie plus tard.",
  personne: "Aucun des joueurs choisis n'est dans ton vocal.",
  sansParole: "Tu n'as pas le droit de parler dans les vocaux du serveur. Vois avec le staff.",
  pasInvites: (qui: string) => `${qui} : pas le droit de parler dans les vocaux du serveur.`,
  staff: (qui: string) => `${qui} : le staff ne se coupe pas et ne s'exclut pas.`,
  plusTard: (qui: string) => `${qui} : la coupure ne prendra qu'à sa prochaine entrée dans le vocal.`,
} as const;
const dire = (texte: string): Page => ({ blocs: [{ texte }] });

/* ---------- Un vocal ---------- */

export interface Vocal {
  salon: string;
  proprietaire: string;
  pseudo: string;
  nom: string;
  /** 0 : sans limite. */
  places: number;
  acces: 0 | 1 | 2;
  invites: string[];
  coupes: Record<string, number[]>;
  message: string | null;
  signature: string | null;
  presents: string[];
}
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && SNOWFLAKE.test(x)) : []);

export function lireVocal(value: unknown): Vocal | null {
  const v = record(value);
  const [salon, proprietaire] = [v?.["salon"], v?.["proprietaire"]];
  if (!v || typeof salon !== "string" || typeof proprietaire !== "string") return null;
  const acces = v["acces"];
  return {
    salon,
    proprietaire,
    pseudo: nomPropre(v["pseudo"]),
    nom: nomPropre(v["nom"]),
    places: Number(v["places"]) || 0,
    acces: acces === 1 || acces === 2 ? acces : 0,
    invites: ids(v["invites"]),
    coupes: Object.fromEntries(Object.entries(record(v["coupes"]) ?? {}).map(([id, l]) => [id, Array.isArray(l) ? l.filter((x): x is number => x === 0 || x === 1 || x === 2) : []])),
    message: typeof v["message"] === "string" ? v["message"] : null,
    signature: typeof v["signature"] === "string" ? v["signature"] : null,
    presents: ids(v["presents"]),
  };
}

interface Etat {
  vocaux: Vocal[];
  cherchent: { joueur: string; nom: string }[];
  signature: string | null;
  soirees: boolean;
}
function lireEtat(r: Loose | null): Etat | null {
  if (r?.["ok"] !== true) return null;
  return {
    vocaux: listeDe(r["vocaux"]).map(lireVocal).filter((v) => v !== null),
    cherchent: listeDe(r["cherchent"]).flatMap((c) => (typeof c["joueur"] === "string" ? [{ joueur: c["joueur"], nom: nomPropre(c["nom"]) }] : [])),
    signature: typeof r["signature"] === "string" ? r["signature"] : null,
    soirees: r["soirees"] === true,
  };
}

const plein = (v: Vocal): boolean => v.places > 0 && v.presents.length >= v.places;
/** « Ouvert à tous, 3 présents », « Sur demande, 1 sur 3 », « Complet ». */
export function etatDuVocal(v: Vocal): string {
  if (plein(v)) return "Complet";
  const n = v.presents.length;
  const combien = v.places > 0 ? `${n} sur ${v.places}` : n > 0 ? `${n} présent${n > 1 ? "s" : ""}` : "";
  return [ETATS[v.acces], combien].filter(Boolean).join(", ");
}
/** Les ouverts d'abord, les complets en dernier, chacun dans son ordre d'ouverture. */
export const dansLOrdre = (vocaux: readonly Vocal[]): Vocal[] => {
  const rang = (v: Vocal): number => (plein(v) ? 3 : v.acces);
  return [...vocaux].sort((a, b) => rang(a) - rang(b));
};

/* ---------- Les droits ---------- */

/**
 * Tous les réglages du salon : ceux de la catégorie, moins ce qui est fermé ou coupé pour tous (même aux rôles qui l'avaient),
 * puis le propriétaire, les invités, les joueurs coupés et le robot. `peut` : les droits que le robot a lui-même, les seuls
 * que Discord lui laisse donner ou refuser.
 */
export function reglagesDe(v: Pick<Vocal, "proprietaire" | "acces" | "invites" | "coupes">, categorie: readonly Overwrite[], serveur: string, robot: string, peut: bigint): { id: string; type: number; allow: string; deny: string }[] {
  const m = new Map<string, Overwrite>(categorie.map((o) => [`${o.type}:${o.id}`, { ...o }]));
  const changer = (type: number, id: string, allow: bigint, deny: bigint): void => {
    const o = m.get(`${type}:${id}`) ?? { type, id, allow: 0n, deny: 0n };
    m.set(`${type}:${id}`, { type, id, allow: (o.allow & ~deny) | allow, deny: (o.deny & ~allow) | deny });
  };
  const aPersonne = (droits: bigint): void => {
    for (const o of m.values()) o.allow &= ~droits;
    changer(0, serveur, 0n, droits);
  };
  // La ligne sous le vocal dit comment on y entre : le robot seul l'écrit.
  aPersonne(STATUT);
  if (v.acces !== 0) aPersonne(CONNECT);
  for (const i of v.coupes[TOUS] ?? []) aPersonne(COUPURES[i]!.droits);
  // Seulement ce qui vient d'être fermé ou coupé pour tous : le reste lui vient de ses rôles, comme à tout le monde.
  changer(1, v.proprietaire, (v.coupes[TOUS] ?? []).reduce((d, i) => d | COUPURES[i]!.droits, ENTRER), 0n);
  for (const id of v.invites) changer(1, id, ENTRER, 0n);
  for (const [id, l] of Object.entries(v.coupes)) if (id !== TOUS && id !== v.proprietaire) for (const i of l) changer(1, id, 0n, COUPURES[i]!.droits);
  changer(1, robot, DU_ROBOT, 0n);
  return [...m.values()]
    .map((o) => ({ id: o.id, type: o.type, allow: o.allow & peut, deny: o.deny & peut }))
    .filter((o) => o.allow !== 0n || o.deny !== 0n)
    .sort((a, b) => a.type - b.type || (a.id < b.id ? -1 : 1))
    .map((o) => ({ ...o, allow: String(o.allow), deny: String(o.deny) }));
}

interface Modele {
  categorie: string;
  reglages: Overwrite[];
  /** Les droits du robot dans la catégorie. */
  peut: bigint;
  roles: Role[];
}
/** Ce qu'un membre peut dans la catégorie des vocaux par ses seuls rôles. */
const peutIci = (joueur: string, roles: readonly string[], modele: Modele, deps: Deps): bigint => channelPermissions(deps.guildId, modele.roles, roles, joueur, modele.reglages);
const peutParler = (joueur: string, roles: readonly string[], modele: Modele, deps: Deps): boolean => (peutIci(joueur, roles, modele, deps) & PARLER) === PARLER;
/** Les rôles de joueurs choisis : Discord les joint au clic, sinon on les lui demande. Un joueur parti n'y est pas. */
async function rolesDe(joueurs: readonly string[], clic: Clic, deps: Deps): Promise<Map<string, readonly string[]>> {
  const lus = await Promise.all(
    joueurs.map(async (j) => {
      if (clic.choisis[j]) return [j, clic.choisis[j]] as const;
      const r = await deps.discord("GET", `/guilds/${deps.guildId}/members/${j}`);
      return [j, r?.status === 200 ? ids(record(r.body)?.["roles"]) : null] as const;
    }),
  );
  return new Map(lus.flatMap(([j, roles]) => (roles ? [[j, roles] as const] : [])));
}
/** Ceux du staff parmi ces joueurs, à leurs droits ou au rôle « Staff ». Qui gère les salons peut tous les couper et les exclure. */
async function duStaff(joueurs: readonly string[], clic: Clic, modele: Modele, deps: Deps): Promise<Set<string>> {
  if ((clic.droits & (P.MANAGE_CHANNELS | P.ADMINISTRATOR)) !== 0n) return new Set();
  const nommes = modele.roles.filter((r) => /^[^\p{L}]*staff[^\p{L}]*$/iu.test(r.name)).map((r) => r.id);
  return new Set([...(await rolesDe(joueurs, clic, deps))].filter(([j, roles]) => roles.some((r) => nommes.includes(r)) || (peutIci(j, roles, modele, deps) & DU_STAFF) !== 0n).map(([j]) => j));
}
/** La catégorie des vocaux et ce que le robot y peut. `null` : pas encore notée par /ranger ; `undefined` : Discord ne répond pas. */
async function lireLeModele(deps: Deps): Promise<Modele | null | undefined> {
  const { vocaux } = await lireLesLieux(deps);
  if (!vocaux) return null;
  const [c, roles, moi] = await Promise.all([deps.discord("GET", `/channels/${vocaux}`), deps.discord("GET", `/guilds/${deps.guildId}/roles`), deps.discord("GET", `/guilds/${deps.guildId}/members/${deps.botId}`)]);
  const reglages = parseOverwrites(record(c?.body)?.["permission_overwrites"]);
  if (c?.status !== 200 || roles?.status !== 200 || moi?.status !== 200) return undefined;
  const lus = parseRoles(roles.body);
  return { categorie: vocaux, reglages, roles: lus, peut: channelPermissions(deps.guildId, lus, ids(record(moi.body)?.["roles"]), deps.botId, reglages) };
}

async function appliquer(v: Vocal, modele: Modele, deps: Deps): Promise<"ok" | "parti" | "rate"> {
  const r = await deps.discord("PATCH", `/channels/${v.salon}`, { body: { permission_overwrites: reglagesDe(v, modele.reglages, deps.guildId, deps.botId, modele.peut) }, reason: "Vocal réglé par son propriétaire" });
  return r?.status === 200 ? "ok" : r?.status === 404 ? "parti" : "rate";
}

type Champs = Loose & { acces?: number; coupes?: Record<string, number[]>; inviter?: string[]; retirer?: string[] };
const prevoir = (v: Vocal, c: Champs): Vocal => {
  const dehors = new Set(c.retirer ?? []);
  return {
    ...v,
    acces: (c.acces ?? v.acces) as Vocal["acces"],
    invites: [...new Set([...v.invites, ...(c.inviter ?? [])])].filter((id) => !dehors.has(id)).slice(0, 50),
    coupes: Object.fromEntries(Object.entries(c.coupes ?? v.coupes).filter(([id]) => !dehors.has(id))),
  };
};

const lireUn = async (salon: string, deps: Deps): Promise<{ vocal: Vocal; code: string | null } | null> => {
  const r = await deps.rpc("vocal_lire", { p_salon: salon });
  const vocal = lireVocal(r?.["vocal"]);
  return vocal && { vocal, code: typeof r?.["code"] === "string" ? r["code"] : null };
};
const regler = async (salon: string, champs: Champs, deps: Deps): Promise<Vocal | null> => lireVocal((await deps.rpc("vocal_regler", { p_salon: salon, p_champs: champs }))?.["vocal"]);

/** Change qui entre ou qui est coupé : chez Discord d'abord, puis dans la base. Une phrase : pourquoi rien n'a changé. */
async function changer(salon: string, champs: Champs | ((v: Vocal, modele: Modele) => Promise<Champs>), deps: Deps): Promise<{ avant: Vocal; vocal: Vocal } | string> {
  const [lu, modele] = await Promise.all([lireUn(salon, deps), lireLeModele(deps)]);
  if (!lu) return VOCAL_TEXTES.parti;
  if (!modele) return modele === null ? VOCAL_TEXTES.sansLieu : VOCAL_TEXTES.panne;
  const voulus = typeof champs === "function" ? await champs(lu.vocal, modele) : champs;
  const prevu = prevoir(lu.vocal, voulus);
  const fait = await appliquer(prevu, modele, deps);
  if (fait === "parti") await deps.rpc("vocal_fermer", { p_salon: salon });
  if (fait !== "ok") return fait === "parti" ? VOCAL_TEXTES.parti : VOCAL_TEXTES.panne;
  const vocal = await regler(salon, voulus, deps);
  if (!vocal) return VOCAL_TEXTES.panne;
  // Un autre clic est passé entre les deux : les droits du salon reprennent ceux de la base.
  const droits = (x: Vocal): string => JSON.stringify(reglagesDe(x, [], deps.guildId, deps.botId, ~0n));
  if (droits(vocal) !== droits(prevu)) await appliquer(vocal, modele, deps);
  return { avant: lu.vocal, vocal };
}

/** La ligne sous le nom du vocal, dans la liste des salons. Sans personne dedans, Discord ne la garde pas. */
async function ecrireLeStatut(v: Vocal, deps: Deps): Promise<void> {
  const r = await deps.discord("PUT", `/channels/${v.salon}/voice-status`, { body: { status: STATUTS[v.acces] } });
  if (r && r.status < 300) await regler(v.salon, { statut_mis: true }, deps);
}

/** Dans quel vocal est ce joueur ; `null` : aucun ; `undefined` : Discord ne l'a pas dit. */
async function ouEst(joueur: string, deps: Deps): Promise<string | null | undefined> {
  const r = await deps.discord("GET", `/guilds/${deps.guildId}/voice-states/${joueur}`);
  if (r?.status === 404) return null;
  const salon = r?.status === 200 ? record(r.body)?.["channel_id"] : undefined;
  return typeof salon === "string" || salon === null ? salon : undefined;
}
const vocalDe = async (joueur: string, deps: Deps): Promise<string | null> => (await ouEst(joueur, deps)) ?? null;
const deplacer = (joueur: string, salon: string | null, deps: Deps) => deps.discord("PATCH", `/guilds/${deps.guildId}/members/${joueur}`, { body: { channel_id: salon }, reason: "Vocal créé par un membre" });

/* ---------- Les pages ---------- */

const chef = (v: Vocal, gens: ReadonlyMap<string, Dessin>): Quelquun => ({ nom: v.pseudo, gaulois: gens.get(v.proprietaire) ?? null });
const bandeau = (v: Vocal, gaulois: Dessin | null): Bloc => ({
  image: bandeauDeVocal({ nom: v.nom, chef: { nom: v.pseudo, gaulois }, ferme: v.acces !== 0 }),
  alt: `${v.nom}, le vocal de ${v.pseudo}. ${ETATS[v.acces]}.`,
});
const enLigne = (v: Vocal, rang: number, gens: ReadonlyMap<string, Dessin>): Bloc => ({
  image: ligneDeVocal({ nom: v.nom, chef: chef(v, gens), etat: etatDuVocal(v), cadenas: v.acces !== 0 && !plein(v), rang }),
  alt: `${v.nom}, le vocal de ${v.pseudo}. ${etatDuVocal(v)}.`,
});
/** Un nom choisi par un joueur, écrit tel quel : ni mise en forme, ni lien, ni mention. */
const net = (nom: string): string => quoteAnswer(nom, 32);
/** Présents nommés sous un vocal : un message de Discord ne dépasse pas 4 000 signes. */
const MONTRES = 12;
const mentions = (joueurs: readonly string[]): string => joueurs.map((j) => `<@${j}>`).join(", ");

/** « Micro : @X. Vidéo : tout le monde. » */
export function quiEstCoupe(coupes: Vocal["coupes"]): string {
  const lignes = COUPURES.flatMap((c, i) => {
    const qui = Object.keys(coupes).filter((id) => coupes[id]!.includes(i));
    return qui.length === 0 ? [] : [`${c.court} : ${qui.includes(TOUS) ? "tout le monde" : mentions(qui)}.`];
  });
  return lignes.join(" ") || "Personne n'est coupé.";
}

const empreinte = async (valeur: unknown): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(valeur))))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
/** Ce que montre le panneau d'un vocal : il ne se redessine que si cela change. */
const signatureDuVocal = (v: Vocal, cherchent: Etat["cherchent"]): Promise<string> => empreinte([v.nom, v.pseudo, v.places, v.acces, v.coupes, cherchent.filter((c) => c.joueur !== v.proprietaire).map((c) => c.joueur)]);

async function pageDuVocal(v: Vocal, cherchent: Etat["cherchent"], deps: Deps, mien?: Dessin | null): Promise<Page> {
  const id = (geste: string): string => `${PREFIXE}${geste}:${v.proprietaire}`;
  const autres = cherchent.filter((c) => c.joueur !== v.proprietaire).slice(0, 10);
  const [modifierNom, couper, inviter] = memeLargeur([bouton("gris", "Modifier", id("nom")), bouton("gris", "Choisir", id("couper")), bouton("gris", "Inviter", id("chercheurs"))]) as [Loose, Loose, Loose];
  return {
    cadre: v.acces === 0 ? VERT : ROUGE,
    blocs: [
      bandeau(v, mien === undefined ? ((await gauloisDe([v.proprietaire], deps)).get(v.proprietaire) ?? null) : mien),
      { boutons: (["ouvert", "demande", "ferme"] as const).map((geste, i) => bouton(v.acces === i ? "vert" : "gris", ["Ouvert", "Sur demande", "Code"][i]!, id(geste))), egaux: true },
      { filet: true },
      { ligne: `**Nom et places**\n${v.places > 0 ? `${v.places} places` : "Sans limite de places"}`, bouton: modifierNom },
      { ligne: `**Couper**\n${quiEstCoupe(v.coupes)}`, bouton: couper },
      ...(autres.length > 0 ? [{ ligne: `**Ils cherchent une team**\n${mentions(autres.map((c) => c.joueur))}`, bouton: inviter }] : []),
      { filet: true },
      { boutons: [bouton("bleu", "Inviter", id("inviter")), bouton("rouge", "Exclure", id("exclure")), bouton("bleu", "Appeler le clan", id("appeler"))], egaux: true },
    ],
  };
}

/* ---------- Le panneau de créer-ton-vocal ---------- */

let heures: { le: number; liste: number[] | null } | null = null;
/** L'heure du soir où le clan joue le plus, ce jour de la semaine (`/heures.json`, calculé par le site). */
async function heureDuSoir(deps: Deps): Promise<number | null> {
  const la = deps.nowSeconds();
  if (!heures || la - heures.le > 3600 || la < heures.le) heures = { le: la, liste: (await deps.heures?.()) ?? null };
  const jour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", weekday: "short" }).format(new Date(la * 1000));
  return heures.liste?.[["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(jour)] ?? null;
}
export const oublierLHeure = (): void => void (heures = null);

const signatureDuTableau = (e: Etat, heure: number | null): Promise<string> =>
  empreinte([heure, dansLOrdre(e.vocaux).slice(0, PAR_IMAGE).map((v) => [v.nom, v.pseudo, etatDuVocal(v)]), e.vocaux.length > PAR_IMAGE, e.vocaux.length > 0, e.cherchent.slice(0, PAR_IMAGE)]);

const chercheurs = (e: Etat, gens: ReadonlyMap<string, Dessin>): Bloc[] =>
  e.cherchent.length === 0
    ? []
    : [{ image: cherchentUneEquipe(e.cherchent.slice(0, PAR_IMAGE).map((c) => ({ nom: c.nom, gaulois: gens.get(c.joueur) ?? null }))), alt: `Ils cherchent une team : ${e.cherchent.slice(0, PAR_IMAGE).map((c) => c.nom).join(", ")}.` }];

async function pageDuTableau(e: Etat, heure: number | null, deps: Deps): Promise<Page> {
  const montres = dansLOrdre(e.vocaux).slice(0, PAR_IMAGE);
  const gens = await gauloisDe([...montres.map((v) => v.proprietaire), ...e.cherchent.slice(0, PAR_IMAGE).map((c) => c.joueur)], deps);
  return {
    blocs: [
      ...(heure === null ? [] : [{ texte: `Ce soir, le clan joue surtout vers **${heure} h**.` }]),
      ...(montres.length > 0 ? montres.map((v, i) => enLigne(v, i, gens)) : [{ image: panneau({ titre: "Ton vocal", paysage: "p5j", gaulois: null }), alt: "Ton vocal." }]),
      {
        boutons: [
          bouton("vert", "Créer mon vocal", `${PREFIXE}creer`),
          bouton("bleu", "Rejoindre un vocal", `${PREFIXE}rejoindre`, { gris: montres.length === 0 }),
          bouton("gris", "Je cherche une team", `${PREFIXE}cherche`),
          ...(e.vocaux.length > PAR_IMAGE ? [bouton("gris", "Voir la suite", `${PREFIXE}suite:1`)] : []),
        ],
        egaux: e.vocaux.length <= PAR_IMAGE,
      },
      ...chercheurs(e, gens),
    ],
  };
}

const lireTout = async (deps: Deps): Promise<Etat | null> => lireEtat(await deps.rpc("vocaux_etat", {}));

/** Pose le panneau dans créer-ton-vocal, ou remet à jour celui qui y est. */
export async function poserVocaux(salon: string, deps: Deps): Promise<boolean> {
  const e = await lireTout(deps);
  if (!e) return false;
  const heure = await heureDuSoir(deps);
  const pose = await poserPanneau("vocaux", salon, await pageDuTableau(e, heure, deps), deps);
  await deps.rpc("vocaux_tableau_noter", { p_signature: pose ? await signatureDuTableau(e, heure) : null });
  return pose;
}

/** Remet le panneau à jour s'il montrerait autre chose. `true` : il a été redessiné. */
async function rafraichirLeTableau(e: Etat, deps: Deps): Promise<boolean> {
  const heure = await heureDuSoir(deps);
  const signature = await signatureDuTableau(e, heure);
  if (signature === e.signature) return false;
  const pose = await lirePanneau("vocaux", deps);
  if (!pose) return false;
  // « parti » : effacé à la main, il ne se repose pas tout seul.
  if ((await modifier(pose.salon, pose.message, await pageDuTableau(e, heure, deps), deps)) !== "rate") await deps.rpc("vocaux_tableau_noter", { p_signature: signature });
  return true;
}
/** Le même, sans faire attendre ni échouer la réponse au joueur. */
const enFond = (deps: Deps): void =>
  deps.background(
    lireTout(deps)
      .then((e) => (e ? rafraichirLeTableau(e, deps) : false))
      .catch((x: unknown) => deps.log(`créer-ton-vocal : ${x instanceof Error ? x.message : String(x)}`)),
  );

/* ---------- Ouvrir un vocal ---------- */

const PLACES = [0, ...Array.from({ length: 24 }, (_, i) => i + 2)];
function fenetreDuNom(id: string, titre: string, pseudo: string, nom: string | null, places: number): Response {
  return ouvrirFenetre(id, titre, [
    { type: 18, label: "Nom du vocal", component: { type: 4, custom_id: "nom", style: 1, max_length: 20, required: false, placeholder: [...`Vocal de ${pseudo}`].slice(0, 100).join(""), ...(nom ? { value: nom } : {}) } },
    { type: 18, label: "Nombre de places", component: { type: 3, custom_id: "places", options: PLACES.map((n) => ({ label: n === 0 ? "Sans limite" : String(n), value: String(n), ...(n === places ? { default: true } : {}) })) } },
  ]);
}
const ecrit = (clic: Clic, champ: string): string => {
  const v = clic.champs[champ];
  return typeof v === "string" ? v : "";
};
const choisis = (clic: Clic, champ: string): readonly string[] => {
  const v = clic.champs[champ];
  return Array.isArray(v) ? (v as readonly string[]) : [];
};
/** Le nom écrit, ou `null` s'il est vide : le vocal porte alors le pseudo. */
const nomEcrit = (clic: Clic): string | null => {
  const propre = [...ecrit(clic, "nom").normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")].slice(0, 20).join("").trim();
  return propre === "" ? null : propre;
};
const placesEcrites = (clic: Clic): number => {
  const n = Number(choisis(clic, "places")[0] ?? 0);
  return PLACES.includes(n) ? n : 0;
};

async function ouvrir(clic: Clic, choisi: string | null, places: number, deps: Deps): Promise<Page> {
  const pris = await deps.rpc("vocal_reserver", { p_joueur: clic.joueur });
  if (pris?.["error"] === "deja") return dejaOuvert(String(pris["salon"]), deps);
  if (pris?.["ok"] !== true) return dire(pris?.["error"] === "en_cours" ? VOCAL_TEXTES.enCours : pris?.["error"] === "complet" ? VOCAL_TEXTES.complet : VOCAL_TEXTES.panne);
  const nom = choisi ?? `Vocal de ${clic.nom}`;
  const noter = (salon: string | null) => deps.rpc("vocal_ouvrir", { p_joueur: clic.joueur, p_pseudo: clic.nom, p_salon: salon, p_nom: nom, p_places: places, p_choisi: choisi });
  const modele = await lireLeModele(deps);
  if (modele && !peutParler(clic.joueur, clic.roles, modele, deps)) {
    await noter(null);
    return dire(VOCAL_TEXTES.sansParole);
  }
  const neuf = { proprietaire: clic.joueur, acces: 0 as const, invites: [], coupes: {} };
  const r = modele
    ? await deps.discord("POST", `/guilds/${deps.guildId}/channels`, {
        body: { name: nom, type: 2, parent_id: modele.categorie, user_limit: places, permission_overwrites: reglagesDe(neuf, modele.reglages, deps.guildId, deps.botId, modele.peut) },
        reason: "Vocal créé par un membre",
      })
    : null;
  const salon = record(r?.body)?.["id"];
  if (!modele || !r || r.status >= 300 || typeof salon !== "string") {
    await noter(null);
    return dire(modele === null ? VOCAL_TEXTES.sansLieu : r?.status === 403 ? VOCAL_TEXTES.sansDroit : VOCAL_TEXTES.panne);
  }
  const v = lireVocal((await noter(salon))?.["vocal"]);
  if (!v) {
    // Un salon que la base n'a pas noté ne s'effacerait jamais.
    await deps.discord("DELETE", `/channels/${salon}`);
    return dire(VOCAL_TEXTES.panne);
  }
  // Déjà en vocal ailleurs : le robot l'y emmène. Sinon le lien l'y mène d'un clic.
  const la = (await vocalDe(clic.joueur, deps)) !== null && (await deplacer(clic.joueur, salon, deps))?.status === 200;
  const [mien, e] = await Promise.all([gauloisDe([clic.joueur], deps), lireTout(deps)]);
  const gaulois = mien.get(clic.joueur) ?? null;
  const page = await pageDuVocal(v, e?.cherchent ?? [], deps, gaulois);
  const message = await poster(salon, page, deps);
  await regler(salon, { ...(message ? { message } : {}), signature: message ? await signatureDuVocal(v, e?.cherchent ?? []) : null }, deps);
  if (la) await ecrireLeStatut(v, deps);
  enFond(deps);
  // La même image que dans le vocal : elle n'est dessinée qu'une fois.
  return { blocs: [page.blocs[0]!, { texte: la ? `Tu es dans <#${salon}>. Règle-le dans son chat.` : `<#${salon}> est ouvert. Règle-le dans son chat.` }, { boutons: [lien("Rejoindre", lienDuSalon(deps.guildId, salon))] }] };
}

async function dejaOuvert(salon: string, deps: Deps): Promise<Page> {
  const lu = await lireUn(salon, deps);
  if (!lu) return dire(VOCAL_TEXTES.panne);
  return {
    blocs: [bandeau(lu.vocal, (await gauloisDe([lu.vocal.proprietaire], deps)).get(lu.vocal.proprietaire) ?? null), { texte: `Tu as déjà un vocal : <#${salon}>.` }, { boutons: [lien("Rejoindre", lienDuSalon(deps.guildId, salon))] }],
  };
}

/* ---------- Rejoindre ---------- */

const rejoindre = (v: Vocal, deps: Deps): Loose => lien("🔊 Rejoindre", lienDuSalon(deps.guildId, v.salon));
function boutonPour(v: Vocal, joueur: string, deps: Deps): Loose {
  if (plein(v)) return bouton("gris", "⛔ Complet", `${PREFIXE}plein:${v.salon}`, { gris: true });
  if (v.acces === 0 || v.proprietaire === joueur || v.invites.includes(joueur)) return rejoindre(v, deps);
  return v.acces === 1 ? bouton("gris", "✋ Demander", `${PREFIXE}demander:${v.salon}`) : bouton("gris", "🔒 Avec code", `${PREFIXE}code:${v.salon}`);
}

async function pageDeLaListe(joueur: string, page: number, deps: Deps): Promise<Page> {
  const e = await lireTout(deps);
  if (!e) return dire(VOCAL_TEXTES.panne);
  const tous = dansLOrdre(e.vocaux);
  if (tous.length === 0) return { blocs: [{ texte: "Tous les vocaux se sont fermés. Ouvre le tien." }, { boutons: [bouton("vert", "Créer mon vocal", `${PREFIXE}creer`)] }] };
  const pages = Math.ceil(tous.length / PAR_LISTE);
  const n = Math.min(Math.max(0, page), pages - 1);
  const montres = tous.slice(n * PAR_LISTE, (n + 1) * PAR_LISTE);
  const boutons = memeLargeur(montres.map((v) => boutonPour(v, joueur, deps)));
  return {
    blocs: [
      ...montres.map((v, i) => ({ ligne: `**${net(v.nom)}**\n${v.presents.length === 0 ? "Personne pour l'instant" : mentions(v.presents.slice(0, MONTRES))}${v.presents.length > MONTRES ? ` et ${v.presents.length - MONTRES} de plus` : ""}`, bouton: boutons[i]! })),
      ...suite("liste", n, pages),
    ],
  };
}
const suite = (geste: string, n: number, pages: number): Bloc[] =>
  pages < 2 ? [] : [{ boutons: [bouton("bleu", "Précédent", `${PREFIXE}${geste}:${Math.max(0, n - 1)}:a`, { gris: n === 0 }), bouton("gris", `${n + 1} sur ${pages}`, `${PREFIXE}rang`, { gris: true }), bouton("bleu", "Suivant", `${PREFIXE}${geste}:${n + 1}:b`, { gris: n >= pages - 1 })], egaux: true }];

/** « Voir la suite » : les vocaux en images, six par page, pour lui seul. */
async function pageDeLaSuite(page: number, deps: Deps): Promise<Page> {
  const e = await lireTout(deps);
  if (!e) return dire(VOCAL_TEXTES.panne);
  const tous = dansLOrdre(e.vocaux);
  const pages = Math.max(1, Math.ceil(tous.length / PAR_IMAGE));
  const n = Math.min(page, pages - 1);
  const montres = tous.slice(n * PAR_IMAGE, (n + 1) * PAR_IMAGE);
  const gens = await gauloisDe(montres.map((v) => v.proprietaire), deps);
  return { blocs: [...montres.map((v, i) => enLigne(v, i, gens)), ...suite("suite", n, pages), { boutons: [bouton("bleu", "Rejoindre un vocal", `${PREFIXE}liste:0`)] }] };
}

/** Un vocal en une ligne, une phrase, des boutons : ce que reçoit qui veut entrer. */
const reponse = async (v: Vocal, texte: string, boutons: readonly Loose[], deps: Deps): Promise<Page> => ({
  blocs: [enLigne(v, 0, await gauloisDe([v.proprietaire], deps)), { texte }, ...(boutons.length > 0 ? [{ boutons }] : [])],
});
const retour = bouton("gris", "Voir les vocaux", `${PREFIXE}liste:0`);

/** Entrer sur demande ou avec un code donne un accord en propre : pas à qui un rôle retire la parole. */
const sansParole = async (clic: Clic, deps: Deps): Promise<Page | null> => {
  const modele = await lireLeModele(deps);
  return modele && !peutParler(clic.joueur, clic.roles, modele, deps) ? { blocs: [{ texte: VOCAL_TEXTES.sansParole }, { boutons: [retour] }] } : null;
};

async function demander(clic: Clic, salon: string, deps: Deps): Promise<Page> {
  const refus = await sansParole(clic, deps);
  if (refus) return refus;
  const r = await deps.rpc("vocal_demander", { p_salon: salon, p_joueur: clic.joueur });
  const v = lireVocal(r?.["vocal"]);
  if (!v) return { blocs: [{ texte: r ? VOCAL_TEXTES.parti : VOCAL_TEXTES.panne }, { boutons: [retour] }] };
  if (r?.["entre"] === true) return reponse(v, `Tu peux entrer dans <#${salon}>.`, [rejoindre(v, deps)], deps);
  if (r?.["ok"] !== true) return reponse(v, r?.["error"] === "refusee" ? VOCAL_TEXTES.demandeRefusee : VOCAL_TEXTES.demandeDeja(net(v.pseudo)), [retour], deps);
  const id = (geste: string): string => `${PREFIXE}${geste}:${v.proprietaire}:${clic.joueur}`;
  await poster(salon, { joueurs: [v.proprietaire], blocs: [{ texte: `<@${v.proprietaire}> **${net(clic.nom)}** demande à entrer.` }, { boutons: [bouton("vert", "Accepter", id("oui")), bouton("rouge", "Refuser", id("non"))], egaux: true }] }, deps);
  return reponse(v, VOCAL_TEXTES.demandePartie(net(v.pseudo)), [retour], deps);
}

const fenetreDuCode = (id: string, titre: string, label: string, code: string | null, exemple?: string): Response =>
  ouvrirFenetre(id, titre, [{ type: 18, label, component: { type: 4, custom_id: "code", style: 1, min_length: 1, max_length: 12, required: true, ...(exemple ? { placeholder: exemple } : {}), ...(code ? { value: code } : {}) } }]);

async function essayerLeCode(clic: Clic, salon: string, deps: Deps): Promise<Page> {
  const refus = await sansParole(clic, deps);
  if (refus) return refus;
  const r = await deps.rpc("vocal_code", { p_salon: salon, p_joueur: clic.joueur, p_code: ecrit(clic, "code") });
  const v = lireVocal(r?.["vocal"]);
  if (!v) return { blocs: [{ texte: r ? VOCAL_TEXTES.parti : VOCAL_TEXTES.panne }, { boutons: [retour] }] };
  if (r?.["error"] === "trop") return reponse(v, VOCAL_TEXTES.tropDeCodes, [retour], deps);
  if (r?.["bon"] !== true) return reponse(v, VOCAL_TEXTES.mauvaisCode, [bouton("gris", "🔒 Avec code", `${PREFIXE}code:${salon}`), retour], deps);
  const fait = await changer(salon, { inviter: [clic.joueur] }, deps);
  return typeof fait === "string" ? reponse(v, fait, [retour], deps) : reponse(fait.vocal, VOCAL_TEXTES.bonCode(salon), [rejoindre(v, deps)], deps);
}

async function chercher(clic: Clic, cherche: boolean, deps: Deps): Promise<Page> {
  const e = lireEtat(await deps.rpc("vocaux_chercher", { p_joueur: clic.joueur, p_nom: clic.nom, p_cherche: cherche }));
  if (!e) return dire(VOCAL_TEXTES.panne);
  enFond(deps);
  if (!cherche) return dire(VOCAL_TEXTES.plusCherche);
  const moi = e.cherchent.filter((c) => c.joueur === clic.joueur);
  return { blocs: [...chercheurs({ ...e, cherchent: moi }, await gauloisDe([clic.joueur], deps)), { texte: VOCAL_TEXTES.cherche }, { boutons: [bouton("gris", "Ne plus chercher", `${PREFIXE}necherche`)] }] };
}

/* ---------- Régler son vocal ---------- */

const choixDeJoueurs = (champ: string, label: string, o: { deja?: readonly string[]; requis?: boolean; max?: number } = {}): Loose => ({
  type: 18,
  label,
  component: {
    type: 5,
    custom_id: champ,
    required: o.requis === true,
    min_values: o.requis ? 1 : 0,
    max_values: o.max ?? 10,
    ...(o.deja && o.deja.length > 0 ? { default_values: o.deja.slice(0, o.max ?? 10).map((id) => ({ id, type: "user" })) } : {}),
  },
});

/** Le panneau après un changement, à la place de l'ancien. */
async function panneauApres(v: Vocal, deps: Deps): Promise<Page> {
  const e = await lireTout(deps);
  const cherchent = e?.cherchent ?? [];
  await regler(v.salon, { signature: await signatureDuVocal(v, cherchent) }, deps);
  enFond(deps);
  return pageDuVocal(v, cherchent, deps);
}
/** Une phrase pour lui seul, le panneau restant tel quel. */
const seulement = async (clic: Clic, texte: string, deps: Deps): Promise<null> => (await ajouterPourLui(clic, dire(texte), deps), null);

async function changerLAcces(clic: Clic, salon: string, acces: 0 | 1 | 2, code: string | null, deps: Deps): Promise<Page | null> {
  const fait = await changer(salon, { acces, ...(acces === 2 ? { code } : {}) }, deps);
  if (typeof fait === "string") return seulement(clic, fait, deps);
  await ecrireLeStatut(fait.vocal, deps);
  return panneauApres(fait.vocal, deps);
}

async function renommer(clic: Clic, salon: string, deps: Deps): Promise<Page | null> {
  const lu = await lireUn(salon, deps);
  if (!lu) return seulement(clic, VOCAL_TEXTES.parti, deps);
  const choisi = nomEcrit(clic);
  const [nom, places] = [choisi ?? `Vocal de ${lu.vocal.pseudo}`, placesEcrites(clic)];
  // Les places à part : Discord freine les changements de nom, et refuserait les deux ensemble.
  const fait = places === lu.vocal.places ? { status: 200 } : await deps.discord("PATCH", `/channels/${salon}`, { body: { user_limit: places } });
  if (fait?.status !== 200) return seulement(clic, fait?.status === 404 ? VOCAL_TEXTES.parti : VOCAL_TEXTES.panne, deps);
  const nomme = nom === lu.vocal.nom ? { status: 200 } : await deps.discord("PATCH", `/channels/${salon}`, { body: { name: nom } });
  const v = await regler(salon, { places, ...(nomme?.status === 200 ? { nom, choisi } : {}) }, deps);
  if (nomme?.status !== 200) await ajouterPourLui(clic, dire(nomme?.status === 429 ? VOCAL_TEXTES.nomTropVite : VOCAL_TEXTES.panne), deps);
  return v ? panneauApres(v, deps) : null;
}

/** Ce que dit la fenêtre « Couper » : par joueur, et pour tous. Ni le propriétaire, ni le robot, ni les `proteges` ne se coupent. */
export function coupesChoisies(champs: Clic["champs"], proprietaire: string, robot: string, proteges: ReadonlySet<string> = new Set()): Record<string, number[]> {
  const coupes: Record<string, number[]> = {};
  const noter = (id: string, i: number): void => void (coupes[id] = [...(coupes[id] ?? []), i]);
  const lire = (champ: string): readonly string[] => (Array.isArray(champs[champ]) ? (champs[champ] as readonly string[]) : []);
  COUPURES.forEach((c, i) => {
    for (const id of ids(lire(c.champ))) if (id !== proprietaire && id !== robot && !proteges.has(id)) noter(id, i);
    if (lire(TOUS).includes(String(i))) noter(TOUS, i);
  });
  return coupes;
}
const fenetreDesCoupes = (id: string, v: Vocal | null): Response =>
  ouvrirFenetre(id, "Couper", [
    ...COUPURES.map((c, i) => choixDeJoueurs(c.champ, c.nom, { max: 25, deja: v ? Object.keys(v.coupes).filter((j) => j !== TOUS && v.coupes[j]!.includes(i)) : [] })),
    {
      type: 18,
      label: "Pour tout le monde",
      component: { type: 3, custom_id: TOUS, required: false, min_values: 0, max_values: COUPURES.length, options: COUPURES.map((c, i) => ({ label: c.nom, value: String(i), ...(v?.coupes[TOUS]?.includes(i) ? { default: true } : {}) })) },
    },
  ]);

async function couper(clic: Clic, salon: string, deps: Deps): Promise<Page | null> {
  let staff = new Set<string>();
  const nommes = [...new Set(COUPURES.flatMap((c) => ids(choisis(clic, c.champ))))];
  const fait = await changer(
    salon,
    async (v, modele) => {
      staff = await duStaff(nommes, clic, modele, deps);
      return { coupes: coupesChoisies(clic.champs, v.proprietaire, deps.botId, staff) };
    },
    deps,
  );
  if (typeof fait === "string") return seulement(clic, fait, deps);
  const { avant, vocal } = fait;
  const de = (v: Vocal, id: string): string => String([...(v.coupes[id] ?? [])].sort());
  const touches = de(avant, TOUS) !== de(vocal, TOUS) ? vocal.presents : [...new Set([...Object.keys(avant.coupes), ...Object.keys(vocal.coupes)])].filter((id) => id !== TOUS && de(avant, id) !== de(vocal, id));
  // Discord ne relit les droits d'un joueur déjà connecté que s'il entre dans un vocal : on l'y remet, dans le même.
  const rates: string[] = [];
  for (const id of touches.filter((j) => j !== vocal.proprietaire)) if ((await vocalDe(id, deps)) === salon && (await deplacer(id, salon, deps))?.status !== 200) rates.push(id);
  const mots = [...(staff.size > 0 ? [VOCAL_TEXTES.staff(mentions([...staff]))] : []), ...(rates.length > 0 ? [VOCAL_TEXTES.plusTard(mentions(rates))] : [])];
  if (mots.length > 0) await ajouterPourLui(clic, dire(mots.join("\n")), deps);
  return panneauApres(vocal, deps);
}

/** Ceux qui peuvent parler dans les vocaux du serveur ; les autres vont dans `refuses`. */
async function invitables(joueurs: readonly string[], refuses: string[], clic: Clic, modele: Modele, deps: Deps): Promise<string[]> {
  const roles = await rolesDe(joueurs, clic, deps);
  const bons = joueurs.filter((j) => roles.has(j) && peutParler(j, roles.get(j)!, modele, deps));
  refuses.push(...joueurs.filter((j) => !bons.includes(j)));
  return bons;
}

async function inviter(clic: Clic, salon: string, voulus: readonly string[], deps: Deps): Promise<Page | null> {
  const joueurs = ids(voulus).filter((j) => j !== deps.botId);
  if (joueurs.length === 0) return null;
  const refuses: string[] = [];
  const fait = await changer(salon, async (v, modele) => ({ inviter: await invitables(joueurs.filter((j) => j !== v.proprietaire), refuses, clic, modele, deps) }), deps);
  if (typeof fait === "string") return seulement(clic, fait, deps);
  // Qui l'était déjà n'est pas mentionné une seconde fois.
  const neufs = joueurs.filter((j) => fait.vocal.invites.includes(j) && !fait.avant.invites.includes(j));
  if (neufs.length > 0) await poster(salon, { joueurs: neufs, blocs: [{ texte: `${neufs.map((j) => `<@${j}>`).join(" ")} ${neufs.length > 1 ? "vous êtes invités" : "tu es invité"}.` }] }, deps);
  if (refuses.length > 0) await ajouterPourLui(clic, dire(VOCAL_TEXTES.pasInvites(mentions(refuses))), deps);
  return panneauApres(fait.vocal, deps);
}

/** Fait sortir ceux qui sont là, et reprend leur invitation. Un vocal ouvert : ils peuvent revenir. */
async function exclure(clic: Clic, salon: string, deps: Deps): Promise<Page | null> {
  const lu = await lireUn(salon, deps);
  if (!lu) return seulement(clic, VOCAL_TEXTES.parti, deps);
  const voulus = ids(choisis(clic, "joueurs")).filter((j) => j !== lu.vocal.proprietaire && j !== deps.botId);
  const modele = await lireLeModele(deps);
  if (!modele) return seulement(clic, modele === null ? VOCAL_TEXTES.sansLieu : VOCAL_TEXTES.panne, deps);
  const staff = await duStaff(voulus, clic, modele, deps);
  const joueurs = voulus.filter((j) => !staff.has(j));
  const sortis: string[] = [];
  const garde = joueurs.filter((j) => lu.vocal.invites.includes(j) || lu.vocal.coupes[j]);
  const fait = garde.length > 0 ? await changer(salon, { retirer: garde }, deps) : { vocal: lu.vocal };
  if (typeof fait === "string") return seulement(clic, fait, deps);
  for (const j of joueurs) if ((await vocalDe(j, deps)) === salon && (await deplacer(j, null, deps))?.status === 200) sortis.push(j);
  const mots = [
    ...(staff.size > 0 ? [VOCAL_TEXTES.staff(mentions([...staff]))] : []),
    ...(sortis.length > 0 ? [`${mentions(sortis)} ${sortis.length > 1 ? "sont sortis" : "est sorti"}.`] : joueurs.length > 0 ? [VOCAL_TEXTES.personne] : []),
  ];
  await ajouterPourLui(clic, dire(mots.join("\n")), deps);
  return garde.length > 0 ? panneauApres(fait.vocal, deps) : null;
}

async function appeler(salon: string, deps: Deps): Promise<Page> {
  const { general } = await lireLesLieux(deps);
  if (!general) return dire(VOCAL_TEXTES.sansLieu);
  const r = await deps.rpc("vocal_appeler", { p_salon: salon });
  const v = lireVocal(r?.["vocal"]);
  if (!v) return dire({ parti: VOCAL_TEXTES.parti, ferme: VOCAL_TEXTES.ferme, attends: VOCAL_TEXTES.attends }[String(r?.["error"])] ?? VOCAL_TEXTES.panne);
  const role = PANEL_ROLES.find((p) => p.key === "rassemblement")!.id;
  const image = bandeau(v, (await gauloisDe([v.proprietaire], deps)).get(v.proprietaire) ?? null);
  const appel: Page = { roles: [role], blocs: [image, { texte: `<@&${role}> Rejoignez <@${v.proprietaire}> en <#${salon}> !` }, { boutons: [lien("Rejoindre", lienDuSalon(deps.guildId, salon))] }] };
  return (await poster(general, appel, deps)) ? { blocs: [image, { texte: `C'est envoyé dans <#${general}>.` }] } : dire(VOCAL_TEXTES.panne);
}

async function trancher(clic: Clic, salon: string, joueur: string, oui: boolean, deps: Deps): Promise<Page | null> {
  const effacer = () => (clic.message ? deps.discord("DELETE", `/channels/${salon}/messages/${clic.message}`) : null);
  if (!oui) {
    await deps.rpc("vocal_refuser", { p_salon: salon, p_joueur: joueur });
    await effacer();
    return seulement(clic, `<@${joueur}> n'entrera pas.`, deps);
  }
  const refuses: string[] = [];
  const fait = await changer(salon, async (_v, modele) => ({ inviter: await invitables([joueur], refuses, clic, modele, deps) }), deps);
  if (typeof fait === "string") return seulement(clic, fait, deps);
  await effacer();
  if (refuses.length > 0) return seulement(clic, VOCAL_TEXTES.pasInvites(mentions(refuses)), deps);
  await poster(salon, { joueurs: [joueur], blocs: [{ texte: `<@${joueur}> tu peux entrer.` }] }, deps);
  return null;
}

/* ---------- Un clic ---------- */

export async function vocalInteraction(clic: Clic, sentAt: number, deps: Deps): Promise<Response> {
  const [, geste = "", cible, joueur] = /^vocal:([a-z-]+)(?::([0-9]{1,20}))?(?::([0-9]{17,20}|a|b))?$/.exec(clic.id) ?? [];
  if (deps.guildId === "" || clic.guilde !== deps.guildId || !clic.salon) return direSeul(VOCAL_TEXTES.ancien);
  if (deps.botId === "" || deps.botId !== clic.application) return direSeul(VOCAL_TEXTES.panne);
  if (tropTard(sentAt, deps)) return direSeul(VOCAL_TEXTES.tard);
  const salon = clic.salon;
  const seul = (faire: () => Promise<Page | null>): Response => repondre(clic, "seul", faire, deps);
  const place = (faire: () => Promise<Page | null>): Response => repondre(clic, "place", faire, deps);

  // Le panneau de créer-ton-vocal, ouvert à tous ceux qui le voient.
  if (geste === "creer") {
    const r = await deps.rpc("vocal_avant", { p_joueur: clic.joueur });
    const reglages = record(r?.["reglages"]);
    if (typeof r?.["salon"] === "string") return seul(() => dejaOuvert(String(r["salon"]), deps));
    // La première fois, la fenêtre ; ensuite un clic suffit, avec les mêmes réglages.
    return reglages ? seul(() => ouvrir(clic, typeof reglages["nom"] === "string" ? reglages["nom"] : null, Number(reglages["places"]) || 0, deps)) : fenetreDuNom(`${PREFIXE}m-creer`, "Créer mon vocal", clic.nom, null, 0);
  }
  if (geste === "m-creer") return seul(() => ouvrir(clic, nomEcrit(clic), placesEcrites(clic), deps));
  if (geste === "rejoindre") return seul(() => pageDeLaListe(clic.joueur, 0, deps));
  if (geste === "liste") return place(() => pageDeLaListe(clic.joueur, Number(cible), deps));
  if (geste === "suite") return (joueur ? place : seul)(() => pageDeLaSuite(Number(cible), deps));
  if (geste === "cherche") return seul(() => chercher(clic, true, deps));
  if (geste === "necherche") return place(() => chercher(clic, false, deps));
  if (!cible || !SNOWFLAKE.test(cible)) return direSeul(VOCAL_TEXTES.ancien);
  if (geste === "demander") return place(() => demander(clic, cible, deps));
  if (geste === "code") return fenetreDuCode(`${PREFIXE}m-code:${cible}`, "Entrer dans le vocal", "Code du vocal", null);
  if (geste === "m-code") return place(() => essayerLeCode(clic, cible, deps));

  // Le panneau d'un vocal : au propriétaire, et à qui gère les salons du serveur.
  if (clic.joueur !== cible && (clic.droits & (P.MANAGE_CHANNELS | P.ADMINISTRATOR)) === 0n) return direSeul(`Seul <@${cible}> règle ce vocal.`);
  const fenetre = `${PREFIXE}m-${geste}:${cible}`;
  // Le numéro du bouton doit être celui du propriétaire de ce salon.
  const ici = (faire: () => Promise<Page | null>): Response =>
    place(async () => {
      const lu = await lireUn(salon, deps);
      return lu?.vocal.proprietaire === cible ? faire() : seulement(clic, lu ? VOCAL_TEXTES.ancien : VOCAL_TEXTES.parti, deps);
    });
  switch (geste) {
    case "ouvert":
      return ici(() => changerLAcces(clic, salon, 0, null, deps));
    case "demande":
      return ici(() => changerLAcces(clic, salon, 1, null, deps));
    case "ferme": {
      // Le code déjà choisi n'est montré qu'à son propriétaire.
      const lu = clic.joueur === cible ? await lireUn(salon, deps) : null;
      return fenetreDuCode(fenetre, "Fermer avec un code", "Ton code", lu?.vocal.proprietaire === clic.joueur ? lu.code : null, "Par exemple : GAULE");
    }
    case "m-ferme":
      return ecrit(clic, "code").trim() === "" ? direSeul("Écris un code d'une lettre au moins.") : ici(() => changerLAcces(clic, salon, 2, ecrit(clic, "code").trim().slice(0, 12), deps));
    case "nom": {
      const v = (await lireUn(salon, deps))?.vocal;
      const defaut = v && v.nom === `Vocal de ${v.pseudo}`;
      return fenetreDuNom(fenetre, "Nom et places", v?.pseudo ?? clic.nom, v && !defaut ? [...v.nom].slice(0, 20).join("") : null, v?.places ?? 0);
    }
    case "m-nom":
      return ici(() => renommer(clic, salon, deps));
    case "couper":
      return fenetreDesCoupes(fenetre, (await lireUn(salon, deps))?.vocal ?? null);
    case "m-couper":
      return ici(() => couper(clic, salon, deps));
    case "inviter":
      return ouvrirFenetre(fenetre, "Inviter des joueurs", [choixDeJoueurs("joueurs", "Joueurs à inviter", { requis: true })]);
    case "chercheurs": {
      const e = await lireTout(deps);
      const autres = (e?.cherchent ?? []).filter((c) => c.joueur !== cible).slice(0, 25);
      if (autres.length === 0) return direSeul("Plus personne ne cherche une team.");
      const options = autres.map((c) => ({ label: c.nom, value: c.joueur }));
      return ouvrirFenetre(`${PREFIXE}m-inviter:${cible}`, "Ils cherchent une team", [{ type: 18, label: "Joueurs à inviter", component: { type: 3, custom_id: "joueurs", required: true, min_values: 1, max_values: Math.min(10, options.length), options } }]);
    }
    case "m-inviter":
      return ici(() => inviter(clic, salon, choisis(clic, "joueurs"), deps));
    case "exclure":
      return ouvrirFenetre(fenetre, "Exclure des joueurs", [choixDeJoueurs("joueurs", "Joueurs à faire sortir", { requis: true })]);
    case "m-exclure":
      return ici(() => exclure(clic, salon, deps));
    case "appeler":
      return seul(() => appeler(salon, deps));
    case "oui":
    case "non":
      return joueur && SNOWFLAKE.test(joueur) ? ici(() => trancher(clic, salon, joueur, geste === "oui", deps)) : direSeul(VOCAL_TEXTES.ancien);
    default:
      return direSeul(VOCAL_TEXTES.ancien);
  }
}

/* ---------- Chaque minute ---------- */

/** Un relevé du serveur : note les présents, efface les vocaux vides, remet la ligne sous ceux où quelqu'un vient d'arriver. */
export async function soignerLesVocaux(guilde: Record<string, unknown>, deps: Deps): Promise<void> {
  const salons = ids(listeDe(guilde["channels"]).map((c) => c["id"]));
  const e = await lireTout(deps);
  if (!e || e.vocaux.length === 0 || salons.length === 0) return;
  const tous = presentsDuServeur(guilde);
  const r = await deps.rpc("vocaux_presents", { p_presents: Object.fromEntries(e.vocaux.map((v) => [v.salon, tous[v.salon] ?? []])), p_salons: salons });
  for (const salon of ids(r?.["effacer"])) {
    const v = e.vocaux.find((x) => x.salon === salon);
    if (!v) continue;
    // Le relevé a quelques secondes : son propriétaire, ou ceux du relevé d'avant, viennent peut-être d'y revenir. Dans le doute, au suivant.
    const ou = await Promise.all([...new Set([v.proprietaire, ...v.presents])].slice(0, 5).map((j) => ouEst(j, deps)));
    if (ou.some((x) => x === undefined || x === salon)) continue;
    const fait = await deps.discord("DELETE", `/channels/${salon}`, { reason: "Vocal vide" });
    if (fait && (fait.status < 300 || fait.status === 404)) await deps.rpc("vocal_fermer", { p_salon: salon });
  }
  for (const salon of ids(r?.["dire"])) {
    const v = e.vocaux.find((x) => x.salon === salon);
    if (v) await ecrireLeStatut(v, deps);
  }
}

/** Trois joueurs pour l'image, le propriétaire au milieu s'il y est. */
async function surLImage(joueurs: readonly string[], proprietaire: string, deps: Deps): Promise<Quelquun[]> {
  const autres = joueurs.filter((j) => j !== proprietaire);
  const la = joueurs.includes(proprietaire);
  const trio = (la ? [autres[0], proprietaire, autres[1]] : autres.slice(0, 3)).filter((j): j is string => j !== undefined);
  const [gens, ...membres] = await Promise.all([gauloisDe(trio, deps), ...trio.map((j) => deps.discord("GET", `/guilds/${deps.guildId}/members/${j}`))] as const);
  return trio.map((j, i) => ({ nom: nomDuMembre(record(membres[i]?.body)), gaulois: gens.get(j) ?? null }));
}

/** Une victoire jouée ensemble, dans le chat du vocal. */
async function feter(deps: Deps): Promise<boolean> {
  const f = record((await deps.rpc("vocaux_feter", {}))?.["fete"]);
  if (typeof f?.["salon"] !== "string") return false;
  const gens = await surLImage(ids(f["joueurs"]), String(f["proprietaire"]), deps);
  await poster(f["salon"], { blocs: [{ image: equipe({ titre: "Victoire", gens, paysage: "p4j", fete: true }), alt: `Victoire ! ${gens.map((g) => g.nom).join(", ")}.` }] }, deps);
  return true;
}

/** La soirée d'un vocal effacé, dans gal-rapport, si deux joueurs au moins y ont joué deux parties ensemble. */
async function raconter(deps: Deps): Promise<boolean> {
  const s = record((await deps.rpc("vocaux_soiree", {}))?.["soiree"]);
  const [parties, victoires, joueurs] = [Number(s?.["parties"]) || 0, Number(s?.["victoires"]) || 0, ids(s?.["joueurs"])];
  if (!s || parties < 2 || joueurs.length < 2) return false;
  const { rapport } = await lireLesLieux(deps);
  if (!rapport) return false;
  const gens = await surLImage(joueurs, String(s["proprietaire"]), deps);
  const plaque = `${parties} parties, ${victoires} victoire${victoires > 1 ? "s" : ""}`;
  const nom = nomPropre(s["nom"]);
  await poster(rapport, { joueurs, blocs: [{ image: equipe({ titre: nom, gens, paysage: "p2n", plaque }), alt: `${nom} : ${gens.map((g) => g.nom).join(", ")}. ${plaque}.` }, { texte: `Belle soirée ${joueurs.map((j) => `<@${j}>`).join(" ")}` }] }, deps);
  return true;
}

/** Images redessinées au plus par passage : le temps de calcul d'un appel est compté. */
const IMAGES_PAR_PASSAGE = 2;
export async function vocalTic(deps: Deps): Promise<void> {
  const avant = await lireTout(deps);
  if (!avant) return;
  // Le relevé du site sert aussi ici, et réciproquement : toutes les deux minutes au plus, jamais s'il n'y a aucun vocal.
  if (avant.vocaux.length > 0) await vocauxTic(deps, (guilde) => soignerLesVocaux(guilde, deps));
  let reste = IMAGES_PAR_PASSAGE;
  if (avant.vocaux.length > 0 && (await feter(deps))) reste--;
  if (avant.soirees && (await raconter(deps))) reste--;
  const e = avant.vocaux.length > 0 ? await lireTout(deps) : avant;
  if (!e || reste <= 0) return;
  if (await rafraichirLeTableau(e, deps)) reste--;
  for (const v of e.vocaux) {
    if (reste <= 0) return;
    const signature = await signatureDuVocal(v, e.cherchent);
    if (signature === v.signature) continue;
    reste--;
    const page = await pageDuVocal(v, e.cherchent, deps);
    const fait = v.message ? await modifier(v.salon, v.message, page, deps) : "parti";
    const message = fait === "parti" ? await poster(v.salon, page, deps) : null;
    if (fait === "ok" || message) await regler(v.salon, { signature, ...(message ? { message } : {}) }, deps);
  }
}
