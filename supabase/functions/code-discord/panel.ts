/**
 * Le Panel Staff (docs/direction/21-7-le-panel-staff.md) : un panneau pour l'équipe gauloise, qui dit combien de demandes et
 * de tickets attendent, et où une demande d'adhésion s'accepte ou se refuse sans quitter Discord (maquette « Le Discord
 * rangé », validée le 1er janvier 2027).
 *
 * Qui clique est reconnu par son compte Discord lié au site, à chaque clic, côté serveur (`panel_equipe`, `panel_demande`,
 * `panel_decider`) : un rôle Discord n'ouvre rien. Accepter et refuser passent par la fonction du site, `review_membership`.
 * Les tickets ne sont notés nulle part : ce sont les salons qui portent le sujet posé par `tickets.ts`.
 */
import { etat, fiche, panneau } from "./atelier/images.ts";
import { FIGURANTS, gaulois } from "./atelier/gens.ts";
import { bouton, direSeul, gauloisDUn, lien, lienDuSalon, lirePanneau, lireLesLieux, listeDe, modifier, nomDuMembre, nomPropre, poserPanneau, record, repondre, SNOWFLAKE, tropTard, type Bloc, type Clic, type Loose, type Page } from "./reponses.ts";
import { derniereAnnonce } from "./opl.ts";
import { KINDS, quoteAnswer, snowflakeSeconds, TICKET_MARKS, TICKETS_SITE_URL } from "./tickets.ts";
import type { Deps } from "./index.ts";

/** Le début du numéro de chaque bouton du panel. */
export const PREFIXE = "panel:";
const DEMANDES_DU_SITE = `${TICKETS_SITE_URL}/direction#demandes`;

/** Les trois raisons de la maquette, et la phrase que le joueur lira dans « Mon compte » : celles du site (`READY_REASONS`). */
export const RAISONS = [
  { bouton: "Pas reconnu", phrase: "Pas reconnu sur Discord." },
  { bouton: "Absent de la liste", phrase: "Pseudo absent de la liste officielle." },
  { bouton: "Demande en double", phrase: "Demande en double." },
] as const;

export const PANEL_TEXTES = {
  reserve: "Ce panneau est réservé à l'équipe gauloise, reconnue par son compte Discord sur le site.",
  ancien: "Ce bouton ne sert plus. Reprends depuis le panneau.",
  tard: "Le clic est arrivé trop tard : rien n'a changé. Reclique.",
  vide: "Plus aucune demande n'attend.",
  reglee: "Cette demande est déjà réglée.",
  liee: "Ce joueur OpenFront est déjà lié à un autre compte : rien n'a changé. Tu peux refuser la demande.",
  vite: "Trop d'actions en une minute : attends un instant, rien n'a changé.",
  panne: "Le site n'a pas répondu. La demande attend encore : réessaie.",
  muet: "Le site ne répond pas pour l'instant. Réessaie dans un moment.",
  pourquoi: "Pourquoi refuser ? Le joueur lira cette raison.",
  sansTicket: "Plus aucun ticket n'est ouvert.",
  ferme: "Ce ticket est fermé.",
  pris: "Quelqu'un s'en occupe déjà.",
  discordMuet: "Discord ne répond pas pour l'instant. Réessaie dans un moment.",
  sansOpl: "Le salon opl n'est pas encore réglé.",
} as const;

const dire = (texte: string): Page => ({ blocs: [{ texte }] });
/** Un nom choisi par un joueur, sans effet sur la mise en forme de la phrase. */
const enGras = (nom: unknown): string => `**${quoteAnswer(nomPropre(nom), 32)}**`;

/** Une durée en un mot ou deux, comme sur la maquette : « 3 heures », « 2 jours ». */
export function duree(secondes: number): string {
  const [minutes, heures, jours] = [60, 3600, 86_400].map((n) => Math.floor(Math.max(0, secondes) / n)) as [number, number, number];
  if (minutes < 1) return "un instant";
  const [n, mot] = jours > 0 ? [jours, "jour"] : heures > 0 ? [heures, "heure"] : [minutes, "minute"];
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

/* ---------- Les tickets, lus dans les salons ---------- */

export interface Ticket {
  salon: string;
  joueur: string;
  /** Le nom du joueur dans celui du salon, s'il n'est plus sur le serveur. */
  nom: string;
  /** « Rejoindre », « Question » ou « Tricheur », comme sur les boutons des tickets. */
  sujet: string;
  /** Quelqu'un de l'équipe a cliqué sur « Je m'en occupe ». */
  pris: boolean;
  ouvert: number;
}

/** Les tickets ouverts : ceux qui attendent d'abord, puis du plus ancien au plus récent. */
export function lesTickets(salons: readonly Loose[]): Ticket[] {
  return salons
    .flatMap((c): Ticket[] => {
      const [salon, nom] = [String(c["id"]), String(c["name"] ?? "")];
      const [, joueur, sujet] = /^Ticket de <@!?([0-9]{17,20})> : (.{1,80}?)\. Ouvert le /u.exec(String(c["topic"] ?? "")) ?? [];
      if (!joueur || !sujet || !SNOWFLAKE.test(salon)) return [];
      return [{ salon, joueur, nom: nomPropre(nom.replace(/^.*?-/u, "")), sujet: Object.values(KINDS).find((k) => k.heading === sujet)?.court ?? sujet, pris: nom.startsWith(TICKET_MARKS.taken), ouvert: snowflakeSeconds(salon) }];
    })
    .sort((a, b) => Number(a.pris) - Number(b.pris) || a.ouvert - b.ouvert);
}

/** Tous les salons que le robot voit, ou `null` : sans réponse de Discord, aucun nombre ne se dit. */
async function lireLesSalons(deps: Deps): Promise<Loose[] | null> {
  const r = await deps.discord("GET", `/guilds/${deps.guildId}/channels`);
  return r?.status === 200 && Array.isArray(r.body) ? listeDe(r.body) : null;
}
const enAttente = (salons: readonly Loose[]): number => lesTickets(salons).filter((t) => !t.pris).length;

/* ---------- Le panneau ---------- */

export function pageDuPanel(demandes: number, tickets: number, opl: boolean): Page {
  const total = demandes + tickets;
  const plaque = total > 0 ? `${total} en attente` : "Rien en attente";
  const compte = (mot: string, n: number): string => (n > 0 ? `${mot} (${n})` : mot);
  return {
    blocs: [
      { image: panneau({ titre: "Panel Staff", paysage: "p1n", gaulois: gaulois(FIGURANTS.garde), teinte: "bleu", plaque }), alt: `Panel Staff. ${plaque}.` },
      { boutons: [bouton("bleu", compte("Demandes", demandes), `${PREFIXE}demande`), bouton("vert", compte("Tickets", tickets), `${PREFIXE}ticket`), bouton("gris", "opl", `${PREFIXE}opl`, { gris: !opl })], egaux: true },
    ],
  };
}

/** Pose le panneau dans ce salon, ou remet à jour celui qui y est. */
export async function poserPanel(salon: string, deps: Deps, enBas = false): Promise<boolean> {
  const [salons, lieux] = await Promise.all([lireLesSalons(deps), lireLesLieux(deps)]);
  if (!salons) return false;
  const tickets = enAttente(salons);
  const r = await deps.rpc("panel_compter", { p_tickets: tickets, p_opl: Boolean(lieux.opl) });
  if (r?.["ok"] !== true) return false;
  const pose = await poserPanneau("panel", salon, pageDuPanel(Number(r["demandes"]), tickets, Boolean(lieux.opl)), deps, enBas);
  if (!pose) await deps.rpc("panel_refaire", {});
  return pose;
}

/** Le nombre à la fin du nom de la catégorie. Le reste du nom est à l'équipe : il ne change jamais ici. */
const NOMBRE = /\s*\(([0-9]+)\)\s*$/;

/**
 * Une fois par minute : le panneau et le nom de la catégorie, seulement si un nombre a changé. Discord n'accepte que deux
 * changements de nom par dix minutes : la base en laisse partir un toutes les six au plus, le nombre du moment avec lui.
 */
export async function panelTic(deps: Deps): Promise<void> {
  const [lieux, pose] = await Promise.all([lireLesLieux(deps), lirePanneau("panel", deps)]);
  if (!pose && !lieux.panel_categorie) return;
  const salons = await lireLesSalons(deps);
  if (!salons) return;
  const categorie = salons.find((c) => c["id"] === lieux.panel_categorie && c["type"] === 4);
  const nom = typeof categorie?.["name"] === "string" ? categorie["name"] : null;
  const tickets = enAttente(salons);
  const opl = Boolean(lieux.opl);
  const r = await deps.rpc("panel_compter", { p_tickets: tickets, p_opl: opl, p_nombre: nom === null ? null : Number(NOMBRE.exec(nom)?.[1] ?? 0) });
  if (r?.["ok"] !== true) return;
  const demandes = Number(r["demandes"]);
  const total = demandes + tickets;
  if (r["nom"] === true && nom !== null) await deps.discord("PATCH", `/channels/${lieux.panel_categorie}`, { body: { name: `${nom.replace(NOMBRE, "")}${total > 0 ? ` (${total})` : ""}` }, reason: "Panel Staff : ce qui attend l'équipe" });
  // Un panneau effacé à la main (« parti ») ne se repose pas tout seul.
  if (r["panneau"] === true && pose && (await modifier(pose.salon, pose.message, pageDuPanel(demandes, tickets, opl), deps)) === "rate") await deps.rpc("panel_refaire", {});
}

/* ---------- Une demande ---------- */

/** Précédent, « 1 sur 3 », Suivant : rien quand il n'y en a qu'une. */
function suite(geste: string, rang: number, total: number, avant: unknown, apres: unknown): Bloc[] {
  if (total < 2) return [];
  const vers = (mot: string, cible: unknown, sinon: string): Loose => (cible ? bouton("bleu", mot, `${PREFIXE}${geste}:${cible}`) : bouton("gris", mot, `${PREFIXE}${sinon}`, { gris: true }));
  return [{ boutons: [vers("Précédent", avant, "avant"), bouton("gris", `${rang} sur ${total}`, `${PREFIXE}rang`, { gris: true }), vers("Suivant", apres, "apres")], egaux: true }];
}

/**
 * Une demande et ce qu'on peut en faire : celle de ce numéro, sinon la suivante. `fait` : ce qui vient d'être décidé ;
 * `reste` : pourquoi rien n'a changé, si elle attend encore. `refuser` : le choix de la raison, à la place des trois boutons.
 */
async function pageDeLaDemande(clic: Clic, id: string | null, deps: Deps, o: { fait?: string; reste?: string; refuser?: boolean } = {}): Promise<Page> {
  const r = await deps.rpc("panel_demande", { p_discord: clic.joueur, p_id: id });
  if (r?.["error"] === "forbidden") return dire(PANEL_TEXTES.reserve);
  if (r?.["ok"] !== true) return { blocs: [{ texte: o.fait ?? PANEL_TEXTES.muet }, ...(id ? [{ boutons: [bouton("gris", "Relire", `${PREFIXE}demande:${id}`)] }] : [])] };
  const d = record(r["demande"]);
  const laMeme = id === null || String(d?.["id"]) === id;
  const phrase = o.fait ?? (laMeme ? o.reste : PANEL_TEXTES.reglee);
  const debut: Bloc[] = phrase ? [{ texte: phrase }] : [];
  if (!d) return { blocs: [...debut, { texte: PANEL_TEXTES.vide }] };
  const [numero, nom, present] = [String(d["id"]), nomPropre(d["nom"]), d["present"] === true];
  const lignes = [
    { nom: "Attend depuis", valeur: duree(deps.nowSeconds() - Number(d["depuis"])) },
    { nom: "Liste officielle", valeur: present ? "Présent" : "Absent", alerte: !present },
  ];
  const image: Bloc = {
    image: fiche({ titre: "Demande", qui: { nom, gaulois: await gauloisDUn(String(d["discord"]), deps) }, lignes, paysage: "p8n", teinte: "bleu" }),
    alt: `Demande de ${nom}. ${lignes.map((l) => `${l.nom} : ${l.valeur.toLowerCase()}.`).join(" ")}`,
  };
  if (o.refuser && laMeme)
    return {
      blocs: [
        image,
        { texte: PANEL_TEXTES.pourquoi },
        { boutons: RAISONS.map((x, i) => bouton("rouge", x.bouton, `${PREFIXE}refuser:${numero}:${i}`)), egaux: true },
        { boutons: [bouton("gris", "Annuler", `${PREFIXE}demande:${numero}`)] },
      ],
    };
  return {
    blocs: [
      ...debut,
      image,
      { boutons: [bouton("vert", "Accepter", `${PREFIXE}accepter:${numero}`), bouton("rouge", "Refuser", `${PREFIXE}refuser:${numero}`), lien("Voir sur le site", DEMANDES_DU_SITE)], egaux: true },
      ...suite("demande", Number(r["rang"]), Number(r["total"]), r["avant"], r["apres"]),
    ],
  };
}

/** Accepte ou refuse (avec sa raison), puis montre la demande suivante. Le serveur décide de tout : rang, état, journal. */
async function decider(clic: Clic, id: string, raison: string | null, deps: Deps): Promise<Page> {
  const r = await deps.rpc("panel_decider", { p_discord: clic.joueur, p_id: id, p_accepter: raison === null, p_raison: raison });
  if (r?.["ok"] === true) return pageDeLaDemande(clic, id, deps, { fait: `${enGras(r["nom"])} est ${raison === null ? "accepté." : `refusé. Le joueur lira : « ${String(r["raison"])} »`}` });
  return pageDeLaDemande(clic, id, deps, { reste: { already_linked: PANEL_TEXTES.liee, rate_limited: PANEL_TEXTES.vite }[String(r?.["error"])] ?? PANEL_TEXTES.panne });
}

/* ---------- Un ticket, et opl ---------- */

/** Ce que lit qui ne peut pas entrer ; `null` : il est de l'équipe. */
const refusPour = async (clic: Clic, deps: Deps): Promise<Page | null> => {
  const r = await deps.rpc("panel_equipe", { p_discord: clic.joueur });
  return r?.["equipe"] === true ? null : dire(r ? PANEL_TEXTES.reserve : PANEL_TEXTES.muet);
};

async function pageDuTicket(clic: Clic, salon: string | null, deps: Deps): Promise<Page> {
  const refus = await refusPour(clic, deps);
  if (refus) return refus;
  const salons = await lireLesSalons(deps);
  if (!salons) return dire(PANEL_TEXTES.discordMuet);
  const tickets = lesTickets(salons);
  const voulu = tickets.findIndex((t) => t.salon === salon);
  const debut: Bloc[] = salon !== null && voulu < 0 ? [{ texte: PANEL_TEXTES.ferme }] : [];
  const i = Math.max(0, voulu);
  const t = tickets[i];
  if (!t) return { blocs: [...debut, { texte: PANEL_TEXTES.sansTicket }] };
  const [membre, sien] = await Promise.all([deps.discord("GET", `/guilds/${deps.guildId}/members/${t.joueur}`), gauloisDUn(t.joueur, deps)]);
  const nom = membre?.status === 200 && record(membre.body)?.["user"] ? nomDuMembre(record(membre.body)) : t.nom;
  const age = deps.nowSeconds() - t.ouvert;
  const lignes = [
    { nom: "Sujet", valeur: t.sujet },
    { nom: t.pris ? "Ouvert" : "Sans réponse", valeur: `Depuis ${duree(age)}`, alerte: !t.pris && age >= 86_400 },
  ];
  return {
    blocs: [
      ...debut,
      { image: fiche({ titre: "Ticket", qui: { nom, gaulois: sien }, lignes, paysage: "p2n", teinte: "bleu" }), alt: `Ticket de ${nom}. Sujet : ${t.sujet}. ${lignes[1]!.nom} ${lignes[1]!.valeur.toLowerCase()}.` },
      ...(t.pris ? [{ texte: PANEL_TEXTES.pris }] : []),
      { boutons: [lien("Aller au ticket", lienDuSalon(deps.guildId, t.salon))] },
      ...suite("ticket", i + 1, tickets.length, tickets[i - 1]?.salon, tickets[i + 1]?.salon),
    ],
  };
}

async function pageOpl(clic: Clic, deps: Deps): Promise<Page> {
  const refus = await refusPour(clic, deps);
  if (refus) return refus;
  const { opl } = await lireLesLieux(deps);
  if (!opl) return dire(PANEL_TEXTES.sansOpl);
  const [messages, sien] = await Promise.all([deps.discord("GET", `/channels/${opl}/messages?limit=50`), gauloisDUn(clic.joueur, deps)]);
  const annonce = messages?.status === 200 ? derniereAnnonce(messages.body, deps.botId) : null;
  const adresse = lienDuSalon(deps.guildId, opl);
  return {
    blocs: [
      { image: etat({ titre: "opl", etat: "Ouvert", paysage: "p4j", gaulois: sien, teinte: "vert", ruban: "bleu" }), alt: "opl est ouvert." },
      { boutons: [lien("Aller dans opl", adresse), ...(annonce ? [lien("Aller à l'annonce", `${adresse}/${annonce}`)] : [])] },
    ],
  };
}

/* ---------- Un clic ---------- */

export function panelInteraction(clic: Clic, sentAt: number, deps: Deps): Response {
  const [, geste, id, raison] = /^panel:([a-z]+)(?::([0-9]{1,20}))?(?::([0-2]))?$/.exec(clic.id) ?? [];
  if (!geste || deps.guildId === "" || clic.guilde !== deps.guildId) return direSeul(PANEL_TEXTES.ancien);
  const phrase = raison === undefined ? null : RAISONS[Number(raison)]!.phrase;
  if (id && (geste === "accepter" || (geste === "refuser" && phrase))) return tropTard(sentAt, deps) ? direSeul(PANEL_TEXTES.tard) : repondre(clic, "place", () => decider(clic, id, geste === "accepter" ? null : phrase, deps), deps);
  // Sans numéro, c'est un bouton du panneau : la réponse est un message à part, pour lui seul.
  const ou = id ? "place" : "seul";
  if (geste === "demande" || (geste === "refuser" && id)) return repondre(clic, ou, () => pageDeLaDemande(clic, id ?? null, deps, { refuser: geste === "refuser" }), deps);
  if (geste === "ticket") return repondre(clic, ou, () => pageDuTicket(clic, id ?? null, deps), deps);
  return geste === "opl" ? repondre(clic, "seul", () => pageOpl(clic, deps), deps) : direSeul(PANEL_TEXTES.ancien);
}
