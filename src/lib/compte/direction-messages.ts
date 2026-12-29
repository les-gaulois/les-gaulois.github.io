/**
 * Les messages de la Direction (migration `20261229000500_direction_messages_et_salons.sql`) : un même message part sur Discord,
 * sur l'accueil du site, ou aux deux. Ici, de quoi relire la réponse du serveur, dire où en est chaque message, et tirer
 * l'annonce de l'accueil de ce qui est écrit. Le serveur revérifie tout.
 */
import { imagePathOf } from "./discord-images";
import { cleanText, discordErrorText, draftOfMessage, draftProblems, emptyDraft, LIMITS, newEmbed, textLength, type EmbedDraft, type ImageSlot, type MessageDraft, type Notify } from "./discord-message";
import { pourquoiPasOuvert } from "./direction-salons";
import { safeUrl } from "./news";

/** Les bornes d'une annonce de l'accueil (`internal.direction_annonce`). */
export const ANNONCE_TITRE_MAX = 120;
export const ANNONCE_TEXTE_MAX = 2000;

export interface Annonce {
  titre: string;
  texte: string;
  lien: string | null;
  /** Le fichier dans l'espace des images, jamais une adresse d'ailleurs. */
  image: string | null;
}

/** Ce qu'on écrit. `draft.salon` : l'identifiant du salon Discord. `vocal` : "" (sans bouton), "auto", ou l'identifiant d'un vocal. */
export interface Brouillon {
  draft: MessageDraft;
  vocal: string;
  discord: boolean;
  site: boolean;
}

/** Qui est prévenu : tout le monde comme d'habitude, sans bruit, ou personne même avec une mention. */
export type Prevenir = "tous" | "doux" | "rien";
const PREVENIR: Record<Prevenir, { notify: Notify; silent: boolean }> = { tous: { notify: "everyone", silent: false }, doux: { notify: "everyone", silent: true }, rien: { notify: "none", silent: true } };
export const prevenir = (p: Prevenir): { notify: Notify; silent: boolean } => PREVENIR[p];
export const quiEstPrevenu = (d: Pick<MessageDraft, "notify" | "silent">): Prevenir => (d.notify === "none" ? "rien" : d.silent ? "doux" : "tous");

/** Le rouge gaulois, puis les couleurs d'une carte. */
export const COULEURS: readonly (readonly [string, string])[] = [
  ["#dc1c35", "Rouge gaulois"],
  ["#1f58ff", "Bleu"],
  ["#ffcb3a", "Or"],
  ["#3fae5a", "Vert"],
  ["#8a5cf0", "Violet"],
  ["#ff8a3d", "Orange"],
  ["#f4f7ff", "Blanc"],
];
export const uneCarte = (o: Partial<EmbedDraft> = {}): EmbedDraft => ({ ...newEmbed(), color: COULEURS[0]![0], ...o });
export const pageBlanche = (salon = ""): Brouillon => ({ draft: { ...emptyDraft(salon), ...prevenir("tous"), embeds: [] }, vocal: "", discord: true, site: false });
export const estVide = (b: Brouillon): boolean => textLength(b.draft.content) === 0 && b.draft.embeds.length === 0 && b.draft.gallery.length === 0;

/** Le texte sans la mise en forme de Discord, que l'accueil ne lit pas. */
export const sansMiseEnForme = (t: string): string =>
  t
    .replace(/<t:\d+(?::[tTdDfFR])?>/g, "")
    .replace(/<@[&!]?\d+>|<#\d+>/g, "")
    .replace(/\[([^\]]+)\]\(https:[^)\s]+\)/g, "$1")
    .replace(/\*\*|__|~~|\|\||```|`/g, "")
    .replace(/(^|\W)\*(\S(?:[^*\n]*\S)?)\*(?=\W|$)/g, "$1$2")
    .replace(/^(#{1,3} |-# |> )/gm, "")
    .trim();

const adresseDe = (s: ImageSlot | undefined): string | null => (s?.kind === "link" ? cleanText(s.url) || null : null);

/** Ce que l'accueil montrera : le titre, le texte, le lien et l'image de la première carte (ou la première image en grand). */
export function annonceDe(b: Brouillon, base: string): Annonce {
  const carte = b.draft.mode === "embeds" ? b.draft.embeds[0] : undefined;
  const image = adresseDe(b.draft.mode === "images" ? b.draft.gallery[0]?.image : carte?.image);
  return {
    titre: cleanText(carte?.title ?? ""),
    texte: sansMiseEnForme(cleanText(carte?.description || b.draft.content)),
    lien: cleanText(carte?.url ?? "") || null,
    image: image === null ? null : imagePathOf(base, image),
  };
}

/** Les phrases de `draftProblems`, dans les mots de l'écran : une carte, pas un embed. */
export const motsDeCarte = (t: string): string =>
  t
    .replace(/^Embed (\d+) : /, "Carte $1 : ")
    .replace(/^Embed : /, "La carte : ")
    .replace("L'ensemble des embeds dépasse", "L'ensemble des cartes dépasse")
    .replace("ajoutez un embed", "ajoutez une carte")
    .replace(/\bembeds\b/g, "cartes")
    .replace("il est vide. Donnez-lui un titre, une description, un champ, une image, un auteur ou un pied de page, ou retirez-le.", "elle est vide. Donnez-lui un titre, un texte ou une image, ou retirez-la.")
    .replace("la description dépasse", "le texte dépasse")
    .replace(/le champ (\d+) a besoin d'un nom et d'une valeur/, "la ligne $1 a besoin de ses deux cases")
    .replace(/le nom du champ (\d+)|la valeur du champ (\d+)/, (_, a: string | undefined, z: string | undefined) => `le texte de la ligne ${a ?? z}`);

/**
 * Ce qui empêche l'envoi, dans l'ordre de la page. `deja` : le message est déjà dans son salon, qu'on ne choisit plus.
 * `canaux` : les salons que le robot voit.
 */
export function empeche(b: Brouillon, base: string, canaux: readonly string[], deja = false): string[] {
  const p: string[] = [];
  if (!b.discord && !b.site) p.push("Choisissez où le publier.");
  if (b.site) {
    const a = annonceDe(b, base);
    const avec = b.discord;
    if (avec && b.draft.mode === "images") p.push("Pour l'accueil, choisissez « Une carte » : il lui faut un titre.");
    else if (!a.titre) p.push(avec ? "Pour l'accueil, donnez un titre à la carte." : "Il manque le titre.");
    else if (a.titre.length > ANNONCE_TITRE_MAX) p.push(`Pour l'accueil, le titre tient en ${ANNONCE_TITRE_MAX} caractères.`);
    if (!a.texte) p.push(avec ? "Pour l'accueil, il manque un texte." : "Il manque le texte.");
    else if (a.texte.length > ANNONCE_TEXTE_MAX) p.push("Pour l'accueil, le texte tient en 2 000 caractères.");
    if (a.lien && !safeUrl(a.lien)) p.push("Le lien doit commencer par https://");
  }
  if (b.discord) {
    const salon = b.draft.salon;
    if (!deja && !canaux.includes(salon)) p.push("Choisissez un salon.");
    // Le salon est déjà vérifié ici, sous son nom Discord.
    for (const x of draftProblems(b.draft, [salon])) if (!p.includes(motsDeCarte(x.message))) p.push(motsDeCarte(x.message));
  }
  return p;
}

/* ---------- Les messages envoyés ---------- */

export interface SurDiscord {
  salon: string;
  nom: string | null;
  message: Record<string, unknown>;
  /** Le robot ouvre d'abord le salon. */
  attend: boolean;
  envoye: boolean;
  erreurEnvoi: string | null;
  status: number | null;
  sansReponse: boolean;
  erreur: string | null;
  /** Dans son salon : accepté, et pas retiré. */
  pose: boolean;
  retirable: boolean;
  retireLe: string | null;
  retireStatus: number | null;
  corrige: boolean;
  corrigeLe: string | null;
  corrigeStatus: number | null;
}
export interface SurLAccueil {
  titre: string;
  texte: string;
  lien: string | null;
  image: string | null;
  visible: boolean;
}
export interface MessageParti {
  /** « d12 » : parti sur Discord. « a5 » : l'accueil seul. */
  cle: string;
  le: string;
  par: string | null;
  tenue: unknown;
  aMoi: boolean;
  discord: SurDiscord | null;
  annonce: SurLAccueil | null;
}

const objet = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const texte = (x: unknown): string | null => (typeof x === "string" && x !== "" ? x : null);
const nombre = (x: unknown): number | null => (typeof x === "number" ? x : null);

/** La réponse de `get_direction_messages`. `null` : illisible. */
export function lireMessages(brut: unknown): { now: number; messages: MessageParti[] } | null {
  if (!objet(brut) || !Array.isArray(brut["messages"])) return null;
  const now = Date.parse(String(brut["now"]));
  if (!Number.isFinite(now)) return null;
  const messages = brut["messages"].flatMap((l: unknown): MessageParti[] => {
    if (!objet(l) || typeof l["cle"] !== "string" || !/^[da]\d+$/.test(l["cle"]) || typeof l["le"] !== "string") return [];
    const d = objet(l["discord"]) ? l["discord"] : null;
    const a = objet(l["annonce"]) ? l["annonce"] : null;
    if (!d && !a) return [];
    return [
      {
        cle: l["cle"],
        le: l["le"],
        par: texte(l["par"]),
        tenue: l["tenue"],
        aMoi: l["a_moi"] === true,
        discord: d && {
          salon: String(d["salon"] ?? ""),
          nom: texte(d["nom"]),
          message: objet(d["message"]) ? d["message"] : {},
          attend: d["attend"] === true,
          envoye: d["envoye"] === true,
          erreurEnvoi: texte(d["erreur_envoi"]),
          status: nombre(d["status"]),
          sansReponse: d["timed_out"] === true,
          erreur: texte(d["erreur"]),
          pose: d["pose"] === true,
          retirable: d["retirable"] === true,
          retireLe: texte(d["retire_le"]),
          retireStatus: nombre(d["retire_status"]),
          corrige: d["corrige"] === true,
          corrigeLe: texte(d["corrige_le"]),
          corrigeStatus: nombre(d["corrige_status"]),
        },
        annonce: a && { titre: String(a["titre"] ?? ""), texte: String(a["texte"] ?? ""), lien: texte(a["lien"]), image: texte(a["image"]), visible: a["visible"] === true },
      },
    ];
  });
  return { now, messages };
}

const bon = (s: number | null) => s !== null && s >= 200 && s < 300;
const recent = (iso: string | null, now: number, minutes: number) => iso !== null && now - Date.parse(iso) < minutes * 60_000;

/** Où en est le message sur Discord : une couleur, un mot, et la raison quand il n'y est pas. `null` : il n'y est jamais parti. */
export function etatSurDiscord(m: MessageParti, now: number): { ton: "ok" | "warn" | "bad" | "info" | ""; mot: string; pourquoi?: string } | null {
  const d = m.discord;
  if (!d) return null;
  if (d.attend) return recent(m.le, now, 10) ? { ton: "info", mot: "Le robot ouvre le salon" } : { ton: "bad", mot: "Pas parti", pourquoi: "Le robot n'a pas ouvert le salon à temps. Reprenez-le et envoyez-le de nouveau." };
  if (d.erreurEnvoi === "annule") return { ton: "", mot: "Annulé" };
  if (!d.envoye) return { ton: "bad", mot: "Pas parti", pourquoi: d.erreurEnvoi && /^[a-z]+$/.test(d.erreurEnvoi) ? pourquoiPasOuvert(d.erreurEnvoi) : "Le serveur n'a pas pu joindre Discord." };
  if (bon(d.retireStatus)) return { ton: "", mot: "Retiré" };
  if (d.pose) {
    if (d.retireLe && d.retireStatus === null && recent(d.retireLe, now, 2)) return { ton: "info", mot: "Retrait en cours" };
    if (d.retireStatus === 404) return { ton: "", mot: "Déjà effacé dans Discord" };
    if (d.retireLe) return { ton: "warn", mot: "Pas retiré", pourquoi: "Discord n'a pas retiré le message. Recommencez, ou effacez-le dans Discord." };
    if (d.corrige && d.corrigeStatus === null && recent(d.corrigeLe, now, 2)) return { ton: "info", mot: "Correction en cours" };
    // Refusée : le serveur a déjà remis l'ancien texte (`corrige` est faux), seul le code de Discord le dit.
    if (d.corrigeStatus !== null ? !bon(d.corrigeStatus) : d.corrige) return { ton: "warn", mot: "Pas corrigé", pourquoi: "Discord n'a pas pris la correction : l'ancien message y est encore." };
    return { ton: "ok", mot: "Sur Discord" };
  }
  if (d.sansReponse) return { ton: "warn", mot: "Sans réponse", pourquoi: "Discord n'a pas répondu à temps. Regardez dans le salon s'il y est." };
  if (d.status === null) return recent(m.le, now, 2) ? { ton: "info", mot: "En route" } : { ton: "", mot: "Envoyé, sans nouvelle de Discord" };
  if (bon(d.status)) return { ton: "", mot: "Envoyé" };
  const detail = discordErrorText(d.erreur);
  const pourquoi =
    d.status === 404 || d.status === 401 || d.status === 403 ? "Discord ne reconnaît plus ce salon. Reprenez le message et choisissez-en un autre." : d.status === 429 ? "Discord a reçu trop de messages. Reprenez-le dans une minute." : `Discord ne l'a pas pris${detail ? ` : ${detail}` : "."}`;
  return { ton: "bad", mot: "Refusé", pourquoi };
}
/** Une réponse se fait encore attendre : la page relit dans un instant. */
export const enAttente = (l: readonly MessageParti[], now: number): boolean => l.some((m) => etatSurDiscord(m, now)?.ton === "info");

export type Sort = "tous" | "discord" | "site" | "bad" | "retire";
export function sortDe(m: MessageParti, now: number): Exclude<Sort, "tous">[] {
  const l: Exclude<Sort, "tous">[] = [];
  if (m.discord?.pose) l.push("discord");
  if (m.annonce?.visible) l.push("site");
  if (etatSurDiscord(m, now)?.ton === "bad") l.push("bad");
  if (l.length === 0 && !m.discord?.attend) l.push("retire");
  return l;
}

/** Le message repris dans l'éditeur, là où il est. `canaux` : les salons que le robot voit encore. */
export function reprendre(m: MessageParti, imageUrl: (chemin: string) => string, canaux: readonly string[]): Brouillon {
  const image = m.annonce?.image;
  const canal = m.discord?.salon.startsWith("canal:") ? m.discord.salon.slice(6) : "";
  const vocal = m.discord && objet(m.discord.message["vocal"]) ? (texte(m.discord.message["vocal"]["choix"]) ?? "") : "";
  const draft: MessageDraft = m.discord
    ? draftOfMessage(m.discord.message, canaux.includes(canal) ? canal : "")
    : { ...pageBlanche().draft, embeds: [uneCarte({ title: m.annonce!.titre, description: m.annonce!.texte, url: m.annonce!.lien ?? "", ...(image ? { image: { kind: "link" as const, url: imageUrl(image) } } : {}) })] };
  return { draft: { ...draft, thread: "" }, vocal, discord: m.discord !== null, site: m.annonce !== null && (m.annonce.visible || m.discord === null) };
}
export const titreDe = (m: MessageParti): string => m.annonce?.titre || draftOfMessage(m.discord?.message, "").embeds.find((e) => e.title)?.title || m.discord?.nom || "sans titre";
/** Tout ce qu'une recherche peut trouver dans un message. */
export const cherchable = (m: MessageParti): string => [m.par, m.discord?.nom, m.annonce?.titre, m.annonce?.texte, ...(m.discord ? [draftOfMessage(m.discord.message, "")].flatMap((d) => [d.content, ...d.embeds.flatMap((e) => [e.title, e.description])]) : [])].filter(Boolean).join(" ");
export const CARTES_MAX = LIMITS.embeds;
