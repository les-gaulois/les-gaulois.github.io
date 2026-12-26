/**
 * Les boosters sur Discord (docs/direction/28-2-les-boosters-sur-discord.md ; demandes et maquettes validées par le pilote le
 * 26 décembre 2026, pour faire revenir les joueurs sur le site) :
 *
 * - /boosters, réservée à qui gère le serveur, pose dans le salon un panneau fixe. « Ouvrir mes boosters » montre tout ce qui
 *   attend le joueur (pass, loterie, boosters offerts), « Acheter un booster » les huit sortes du site, en statères, avec une
 *   confirmation, et « Me prévenir en privé » demande le message du lundi. Chacun ne voit que ses boosters et son solde.
 * - Le lundi à partir de 19 h, un message privé, un seul par semaine, à qui l'a demandé et a vraiment un booster à ouvrir. La
 *   base réveille la porte `POST …/code-discord/rappels/tic` ; elle décide seule de qui, et une fois.
 *
 * Le serveur ouvre et tire (`discord_ouvrir_booster`, par les fonctions du site elles-mêmes ; `discord_boosters` pour la
 * loterie) ; ici, rien que des messages. Le joueur est reconnu à l'identifiant que Discord signe avec son clic. Le numéro du
 * clic qui a posé un bouton lui sert de clé : cliqué deux fois, il n'ouvre et ne paie qu'une fois. Un booster de loterie pas
 * ouvert compte quand même au tirage : aucun message ne dit qu'il se perd. Aucun identifiant de joueur ne va au journal.
 */
import { ecrirePng, lirePng, type Image } from "./billets.ts";
import { GAULOIS_LARGEUR, casesDuGaulois, lireTenue, type Tenue } from "./gaulois.ts";
import { appEmojis, buttonEmoji, ensureEmojis, type EmojiIds } from "./emojis.ts";
import type { CommandIndex, Deps, DiscordReply } from "./index.ts";

export const BOOSTERS_COMMAND_NAME = "boosters";
/** Le début du numéro de chaque bouton : celui du panneau, de sa réponse et du message privé. */
export const BOOSTERS_PREFIX = "boosters:";
/**
 * « ouvrir » et « acheter », sur le panneau, répondent par un nouveau message ; « liste » et « etal », les mêmes, remplacent
 * celui qui porte le bouton. « suite » ouvre un booster de loterie.
 */
export const BOOSTERS_BOUTONS = {
  ouvrir: `${BOOSTERS_PREFIX}ouvrir`,
  liste: `${BOOSTERS_PREFIX}liste`,
  acheter: `${BOOSTERS_PREFIX}acheter`,
  etal: `${BOOSTERS_PREFIX}etal`,
  suite: `${BOOSTERS_PREFIX}suite`,
  prevenir: `${BOOSTERS_PREFIX}prevenir`,
  arreter: `${BOOSTERS_PREFIX}arreter`,
} as const;

/** Les boosters que vend le site, dans l'ordre de leur prix : le nom sur un bouton, et le nom entier. */
export const SORTES = {
  surprise: { nom: "Surprise", entier: "Booster surprise" },
  stateres: { nom: "Statères", entier: "Booster de statères" },
  fanions: { nom: "Bannières", entier: "Booster des bannières" },
  cadres: { nom: "Cadres", entier: "Booster des cadres" },
  effets: { nom: "Effets", entier: "Booster des effets" },
  familiers: { nom: "Familiers", entier: "Booster des familiers" },
  bannieres: { nom: "Trésors", entier: "Booster des trésors" },
  modeles: { nom: "Uniques", entier: "Booster des Gaulois uniques" },
} as const;
export type Sorte = keyof typeof SORTES;
const TOUTES = Object.keys(SORTES) as Sorte[];
/** Ce qui s'ouvre sans payer : une des huit sortes, offerte, ou un palier du pass. */
type Offert = Sorte | "pass";
const NOM_DU_PASS = "Booster du pass";
/** L'émoji de chaque sorte sur les boutons, son paquet en petit (`src/lib/emojis-discord.ts`). */
export const emojiDuBooster = (sorte: Offert | "loterie"): string => `gal_booster_${sorte === "pass" ? "surprise" : sorte}`;
export const BOOSTERS_EMOJIS: readonly string[] = [...TOUTES, "loterie" as const].map(emojiDuBooster);

/** Ouvrir un booster offert, demander un achat, et le confirmer : la sorte, le prix vu et la clé sont dans le bouton. */
const ouvrirId = (sorte: Offert, cle: string): string => `${BOOSTERS_PREFIX}ouvre:${sorte}:${cle}`;
const choisirId = (sorte: Sorte): string => `${BOOSTERS_PREFIX}choix:${sorte}`;
const payerId = (sorte: Sorte, prix: number, cle: string): string => `${BOOSTERS_PREFIX}paie:${sorte}:${prix}:${cle}`;
/** La porte que réveille la base (`internal.rappels_reveil`). */
export const RAPPELS_TIC = "/rappels/tic";
const REVEIL_PATH = `/functions/v1/code-discord${RAPPELS_TIC}`;
export const PANNEAU_FILE = "boosters.png";
export const PANNEAU_GIF = "boosters.gif";
/** Le temps laissé à Discord pour recevoir le GIF : quelques mégaoctets. */
const PANNEAU_TIMEOUT_MS = 25_000;
export const RAPPEL_FILE = "rappel.png";

/** Les mesures du message privé, communes au fond que dessine le site (`src/lib/boosters-discord.ts`) et au Gaulois posé ici. */
export const RAPPEL = { largeur: 1200, hauteur: 400, gaulois: { x: 880, y: 12, echelle: 6 } } as const;
/** Le plus grand nombre écrit sur l'image du message privé ; au-delà, elle dit « Tes boosters t'attendent ». */
export const BOOSTERS_MAX = 30;
/** Les messages d'un réveil : le reste part à la minute suivante. Chacun demande de dessiner une image. */
export const RAPPELS_PAR_TIC = 4;

const EPHEMERAL = 64;
const COMPONENTS_V2 = 1 << 15;
const ACCENT = 0xffc61a;
const PASS_URL = "https://les-gaulois.github.io/village#sentier";
const SITE_URL = "https://les-gaulois.github.io";
const JEU_URL = `${SITE_URL}/village`;
const SNOWFLAKE = /^[0-9]{17,20}$/;
const muet = { parse: [] };

export const BOOSTERS_MESSAGES = {
  wrongPlace: "Ces boutons ne servent que sur le serveur Discord du clan.",
  commandWrongPlace: "Tapez /boosters dans un salon du serveur Discord du clan.",
  notStaff: "Seule l'équipe gauloise, avec le droit « Gérer le serveur », peut poser ce panneau.",
  noToken: "Le jeton de « Le Gaulois » manque dans Supabase, ou n'est pas le sien : le panneau ne peut pas partir.",
  channelRights: "Il manque au robot, dans ce salon, l'un de ces droits : « Voir le salon », « Envoyer des messages », « Joindre des fichiers ». Donnez-les-lui, puis relancez /boosters.",
  noServer: "Les boosters sur Discord ne sont pas encore installés dans Supabase : collez d'abord le fichier SQL, puis relancez /boosters.",
  noImage: "L'image du panneau ne se lit pas sur le site pour l'instant : relancez /boosters dans un moment.",
  posted: "Panneau posé dans ce salon.",
  refused: (status: number | null): string => `Discord n'a pas pris le panneau${status === null ? "" : ` (code d'erreur ${status})`} : rien n'est parti. Relancez /boosters dans un moment.`,
  muet: "Discord n'a pas répondu à temps. Regardez si le panneau est arrivé avant de relancer /boosters.",
  incertain: "**Le site n'a pas répondu à temps**\nTon booster est peut-être déjà ouvert. Ce bouton te le montre ; il ne peut ni l'ouvrir ni le payer une seconde fois.",
  down: "Le site ne répond pas pour l'instant. Réessaie dans un moment.",
  late: "Le clic est arrivé trop tard : rien n'a changé. Reclique.",
  noAccount: "Ton compte Discord n'est pas encore relié au site. Connecte-toi, puis reviens cliquer ici.",
  notValidated: "Ton compte attend d'être validé par l'équipe gauloise.",
  suspended: "Ton compte est suspendu : parle à l'équipe gauloise.",
  noGaulois: "Crée d'abord ton Gaulois sur le site, puis reviens cliquer ici.",
  aucun: "**Pas encore de booster de loterie**\nJoue une partie avec le clan : chaque jour joué en donne un.",
  rien: "**Tout est ouvert**\nJoue une partie avec le clan : chaque jour joué donne un booster de loterie, et fait avancer ton pass.",
  plusRien: "**Plus rien à ouvrir ici**\nCe booster est déjà ouvert, ou n'est plus à toi.",
  solde: "**Pas assez de statères**\nRien n'a été acheté.",
  prixChange: "**Le prix vient de changer**\nRien n'a été acheté.",
  plafond: "**C'est tout pour aujourd'hui**\nUn joueur ouvre dix boosters de statères par jour au plus.",
  toutPossede: "**Tu as déjà tout ce que donne ce booster**\nRien n'a été ouvert.",
  tropVite: "**Trop de clics d'un coup**\nAttends une minute, puis reclique.",
  essai: "**Ton mode d'essai est en marche**\nCes boosters ne s'ouvrent pas pendant l'essai.",
  note: "**C'est noté**\nUn message le lundi soir, seulement si un booster t'attend.\n-# Garde tes messages privés ouverts pour ce serveur.",
  dejaNote: "**C'est déjà noté**\nUn message le lundi soir, seulement si un booster t'attend.",
  arrete: "**C'est arrêté**\nTu peux le remettre depuis le panneau des boosters.",
} as const;

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose | null => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null);
const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });
const ephemeral = (content: string): Response => json({ type: 4, data: { content, flags: EPHEMERAL, allowed_mentions: muet } });
const pluriel = (n: number, un: string, des: string): string => `${n} ${n > 1 ? des : un}`;

/* ---------- Les messages ---------- */

const bouton = (style: number, label: string, custom_id: string, plus: Loose = {}): Loose => ({ type: 2, style, label, custom_id, ...plus });
const lien = (label: string, url: string) => ({ type: 2, style: 5, label, url });
const VOIR_LE_PASS = lien("Voir mon pass", PASS_URL);

/** Le panneau : l'image du site, puis ses trois boutons. */
export function panneauMessage(alt: string, fichier: string = PANNEAU_FILE): Loose {
  return {
    flags: COMPONENTS_V2,
    components: [
      { type: 12, items: [{ media: { url: `attachment://${fichier}` }, description: alt }] },
      { type: 1, components: [bouton(3, "Ouvrir mes boosters", BOOSTERS_BOUTONS.ouvrir), bouton(1, "Acheter un booster", BOOSTERS_BOUTONS.acheter), bouton(2, "Me prévenir en privé", BOOSTERS_BOUTONS.prevenir)] },
    ],
    attachments: [{ id: 0, filename: fichier, description: alt }],
    allowed_mentions: muet,
  };
}

/** Une réponse que le joueur est seul à voir : un texte et une image dans un cadre d'or, puis des boutons, cinq par rangée. */
function carte(texte: string, boutons: readonly Loose[], image?: { url: string; description: string }): Loose {
  const rangees = Array.from({ length: Math.ceil(boutons.length / 5) }, (_, i) => ({ type: 1, components: boutons.slice(i * 5, i * 5 + 5) }));
  return {
    flags: COMPONENTS_V2 | EPHEMERAL,
    components: [{ type: 17, accent_color: ACCENT, components: [{ type: 10, content: texte }, ...(image ? [{ type: 12, items: [{ media: { url: image.url }, description: image.description }] }] : []), ...rangees] }],
    allowed_mentions: muet,
  };
}

export interface BoosterLu {
  jour: string;
  ouvert: boolean;
  billets: number;
  or: boolean;
}

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
/** Le jour de la semaine d'une date sans heure. */
const nomDuJour = (jour: string): string => new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${jour}T12:00:00Z`));

/** La réponse de `discord_boosters`, relue ; `null` si elle n'a pas la forme attendue. */
export function lireBoosters(value: Loose): { tirage: string; orBillets: number; boosters: BoosterLu[] } | null {
  const { tirage, boosters, or_billets } = value;
  if (typeof tirage !== "string" || !JOUR.test(tirage) || !Array.isArray(boosters) || typeof or_billets !== "number") return null;
  const lus: BoosterLu[] = [];
  for (const item of boosters) {
    const b = record(item);
    const jour = b?.["jour"];
    if (typeof jour !== "string" || !JOUR.test(jour)) return null;
    const billets = b?.["billets"];
    lus.push({ jour, ouvert: b?.["ouvert"] === true, billets: typeof billets === "number" ? billets : 0, or: b?.["ticket_or"] === true });
  }
  return { tirage, orBillets: or_billets, boosters: lus };
}

/** Les billets du joueur, un jour par ligne ; un booster fermé ne dit rien de ce qu'il contient. */
export function boostersMessage(lu: { tirage: string; orBillets: number; boosters: readonly BoosterLu[] }): Loose {
  if (lu.boosters.length === 0) return carte(BOOSTERS_MESSAGES.aucun, [VOIR_LE_PASS]);
  const de = (b: BoosterLu): number => (b.ouvert ? b.billets + (b.or ? lu.orBillets : 0) : 0);
  const total = lu.boosters.reduce((n, b) => n + de(b), 0);
  const lignes = lu.boosters.map((b) => `${nomDuJour(b.jour)} : ${b.ouvert ? `**${pluriel(de(b), "billet", "billets")}**${b.or ? ", ticket d'or !" : ""}` : "fermé"}`);
  const reste = lu.boosters.some((b) => !b.ouvert);
  return carte(`## ${pluriel(total, "billet", "billets")} pour ${nomDuJour(lu.tirage)}\n${lignes.join("\n")}`, [...(reste ? [bouton(3, "Ouvrir le suivant", BOOSTERS_BOUTONS.suite)] : []), MES_AUTRES, VOIR_LE_PASS]);
}

/* ---------- Tous les boosters ---------- */

const MES_AUTRES = bouton(2, "Mes autres boosters", BOOSTERS_BOUTONS.liste);
const ACHETER = bouton(1, "Acheter un booster", BOOSTERS_BOUTONS.etal);
const nombreFr = (n: number): string => new Intl.NumberFormat("fr-FR").format(n).replace(/\u202f/g, "\u00a0");
const enStateres = (n: number): string => `${nombreFr(n)} ${n > 1 ? "statères" : "statère"}`;

export interface MesBoosters {
  pass: number;
  loterie: number;
  offerts: Partial<Record<Sorte, number>>;
  prix: Partial<Record<Sorte, number>>;
  solde: number;
}

const compte = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);
const parSorte = (value: unknown): Partial<Record<Sorte, number>> => {
  const lu = record(value);
  return Object.fromEntries(TOUTES.flatMap((s) => (compte(lu?.[s]) > 0 ? [[s, compte(lu?.[s])]] : [])));
};

/** La réponse de `discord_mes_boosters`, relue ; `null` sans ses champs. */
export function lireMesBoosters(value: Loose | null): MesBoosters | null {
  if (value?.["ok"] !== true || !record(value["prix"]) || !record(value["offerts"])) return null;
  return { pass: compte(value["pass"]), loterie: compte(value["loterie"]), offerts: parSorte(value["offerts"]), prix: parSorte(value["prix"]), solde: compte(value["solde"]) };
}

/** Tout ce qui attend le joueur, un bouton par sorte. `cle` : le numéro du clic, qui rend chaque bouton unique. */
export function listeMessage(m: MesBoosters, cle: string, emojis: EmojiIds = new Map()): Loose {
  const total = m.pass + m.loterie + Object.values(m.offerts).reduce((n, x) => n + x, 0);
  if (total === 0) return carte(BOOSTERS_MESSAGES.rien, [ACHETER, VOIR_LE_PASS]);
  const boutons = [
    ...(m.pass > 0 ? [bouton(2, `Pass : ${m.pass}`, ouvrirId("pass", cle), buttonEmoji(emojiDuBooster("pass"), emojis))] : []),
    ...(m.loterie > 0 ? [bouton(2, `Loterie : ${m.loterie}`, BOOSTERS_BOUTONS.suite, buttonEmoji(emojiDuBooster("loterie"), emojis))] : []),
    ...TOUTES.flatMap((s) => (m.offerts[s] ? [bouton(2, `${SORTES[s].nom} : ${m.offerts[s]}`, ouvrirId(s, cle), buttonEmoji(emojiDuBooster(s), emojis))] : [])),
  ];
  return carte(`## ${pluriel(total, "booster t'attend", "boosters t'attendent")}`, boutons);
}

/** Les boosters à acheter, avec leur prix ; un booster offert s'ouvre d'abord, sans payer. */
export function etalMessage(m: MesBoosters, cle: string, emojis: EmojiIds = new Map()): Loose {
  const enVente = TOUTES.filter((s) => m.prix[s] !== undefined);
  const boutons = enVente.map((s) => {
    const emoji = buttonEmoji(emojiDuBooster(s), emojis);
    if (m.offerts[s]) return bouton(3, `${SORTES[s].nom} : offert`, ouvrirId(s, cle), emoji);
    return bouton(2, `${SORTES[s].nom} : ${nombreFr(m.prix[s]!)}`, choisirId(s), { ...emoji, ...(m.prix[s]! > m.solde ? { disabled: true } : {}) });
  });
  const gris = enVente.some((s) => !m.offerts[s] && m.prix[s]! > m.solde);
  return carte(`## Tu as ${enStateres(m.solde)}${gris ? "\nEn gris : pas assez de statères." : ""}`, boutons);
}

/** Avant de payer : le prix, et ce qui restera. */
export function confirmerMessage(m: MesBoosters, sorte: Sorte, cle: string): Loose {
  const prix = m.prix[sorte];
  if (prix === undefined) return carte(BOOSTERS_MESSAGES.down, []);
  if (m.offerts[sorte] || prix > m.solde) return etalMessage(m, cle);
  return carte(`## ${SORTES[sorte].entier} pour ${enStateres(prix)} ?\nIl t'en restera ${nombreFr(m.solde - prix)}.`, [bouton(3, "Acheter et ouvrir", payerId(sorte, prix, cle)), bouton(2, "Annuler", BOOSTERS_BOUTONS.etal)]);
}

const RARETES: Readonly<Record<string, string>> = { commun: "commun", "peu-commun": "peu commun", epique: "épique", mystique: "mystique", legendaire: "légendaire", divin: "divin", saison: "objet de saison" };

/** Ce que le booster a donné : l'image de l'objet, dessinée par le site, ou les statères. */
export function gainMessage(reponse: Loose, cle: string, objets: CommandIndex["objets"]): Loose {
  const sorte = String(reponse["sorte"]) as Offert;
  const gain = record(reponse["gain"]);
  if (!gain || (sorte !== "pass" && !(sorte in SORTES))) return carte(BOOSTERS_MESSAGES.down, []);
  const reste = compte(reponse["reste"]);
  const palier = compte(reponse["palier"]);
  const nomDuBooster = sorte === "pass" ? `${NOM_DU_PASS}${palier > 0 ? `, palier ${palier}` : ""}` : SORTES[sorte].entier;
  const boutons = [
    ...(reste > 0 ? [bouton(3, `Ouvrir le suivant (${reste})`, ouvrirId(sorte, cle))] : []),
    ...(reponse["offert"] === true ? [MES_AUTRES] : [bouton(1, "Acheter un autre booster", BOOSTERS_BOUTONS.etal)]),
  ];
  if (typeof gain["stateres"] === "number") {
    const rendu = gain["rendu"] === true ? "\nCe booster te rend une part de son prix cette fois." : "";
    return carte(`-# ${nomDuBooster}\n## ${enStateres(gain["stateres"])}${rendu}`, boutons);
  }
  const objet = objets?.[`${String(gain["genre"])}/${String(gain["chose"])}`];
  const rarete = RARETES[String(gain["rarete"])];
  const notes = [...(gain["double"] === true ? ["Tu l'avais déjà : c'est un double."] : []), ...(reponse["insigne"] === true ? ["Et l'insigne de la saison est à toi !"] : [])];
  const titre = `**${nomDuBooster}**`;
  if (!objet) return carte([titre, "C'est dans ton vestiaire, sur le site.", ...notes].join("\n"), [...boutons, lien("Mon Gaulois", JEU_URL)]);
  return carte([titre, ...notes].join("\n"), boutons, { url: `${SITE_URL}${objet.image}`, description: `${objet.nom}${rarete ? `, ${rarete}` : ""}.` });
}

const retour = (texte: string): Loose => carte(texte, [MES_AUTRES]);
const REFUS: Readonly<Record<string, Loose>> = {
  aucun_booster: retour(BOOSTERS_MESSAGES.plusRien),
  deja_pris: retour(BOOSTERS_MESSAGES.plusRien),
  solde_insuffisant: carte(BOOSTERS_MESSAGES.solde, [ACHETER]),
  prix_change: carte(BOOSTERS_MESSAGES.prixChange, [ACHETER]),
  plafond_du_jour: retour(BOOSTERS_MESSAGES.plafond),
  tout_possede: retour(BOOSTERS_MESSAGES.toutPossede),
  rate_limited: retour(BOOSTERS_MESSAGES.tropVite),
  mode_god: carte(BOOSTERS_MESSAGES.essai, [lien("Mon Gaulois", JEU_URL)]),
  no_account: carte(BOOSTERS_MESSAGES.noAccount, [lien("Aller sur le site", JEU_URL)]),
  no_gaulois: carte(BOOSTERS_MESSAGES.noGaulois, [lien("Créer mon Gaulois", JEU_URL)]),
  not_validated: carte(BOOSTERS_MESSAGES.notValidated, []),
  suspended: carte(BOOSTERS_MESSAGES.suspended, []),
};
const refus = (reponse: Loose | null): Loose => REFUS[String(reponse?.["error"])] ?? carte(BOOSTERS_MESSAGES.down, []);

/* ---------- Les clics ---------- */

/** Remplace la réponse d'attente ; une seconde plus tard encore, si Discord ne la connaissait pas ou n'a pas répondu. */
async function remplacer(applicationId: string, token: string, body: Loose, deps: Deps): Promise<void> {
  const path = `/webhooks/${applicationId}/${encodeURIComponent(token)}/messages/@original`;
  let fait = await deps.webhook("PATCH", path, { body });
  if (!fait || fait.status === 404 || fait.status >= 500) {
    await deps.sleep(1000);
    fait = await deps.webhook("PATCH", path, { body });
  }
  if (!fait || fait.status >= 300) deps.log("boosters : la réponse d'attente n'a pas pu être remplacée");
}

/** Au-delà de trois secondes, Discord a déjà affiché un échec : mieux vaut ne rien ouvrir en silence. */
const tropTard = (sentAt: number, deps: Deps): boolean => deps.nowSeconds() - sentAt >= 4;

/** Ce que demande un bouton, relu : rien d'autre n'est accepté. */
type Clic = { quoi: "liste" | "etal" | "suite" | "prevenir" | "arreter" } | { quoi: "ouvre"; sorte: Offert; cle: string } | { quoi: "choix"; sorte: Sorte } | { quoi: "paie"; sorte: Sorte; prix: number; cle: string };

export function lireLeClic(customId: string): Clic | null {
  const B = BOOSTERS_BOUTONS;
  if (customId === B.ouvrir || customId === B.liste) return { quoi: "liste" };
  if (customId === B.acheter || customId === B.etal) return { quoi: "etal" };
  if (customId === B.suite) return { quoi: "suite" };
  if (customId === B.prevenir) return { quoi: "prevenir" };
  if (customId === B.arreter) return { quoi: "arreter" };
  const [quoi, sorte = "", ...suite] = customId.slice(BOOSTERS_PREFIX.length).split(":");
  const vendue = Object.hasOwn(SORTES, sorte);
  if (quoi === "ouvre" && (vendue || sorte === "pass") && suite.length === 1 && SNOWFLAKE.test(suite[0]!)) return { quoi, sorte: sorte as Offert, cle: suite[0]! };
  if (quoi === "choix" && vendue && suite.length === 0) return { quoi, sorte: sorte as Sorte };
  if (quoi === "paie" && vendue && suite.length === 2 && /^[1-9][0-9]{0,5}$/.test(suite[0]!) && SNOWFLAKE.test(suite[1]!)) return { quoi, sorte: sorte as Sorte, prix: Number(suite[0]), cle: suite[1]! };
  return null;
}

/** Les numéros des émojis, lus une fois par instance de la fonction ; vides, ils se relisent. */
const emojisLus = new WeakMap<Deps, EmojiIds>();
async function lesEmojis(deps: Deps): Promise<EmojiIds> {
  const connus = emojisLus.get(deps);
  if (connus) return connus;
  const lus = await appEmojis(deps).catch(() => null);
  if (lus && lus.size > 0) emojisLus.set(deps, lus);
  return lus ?? new Map();
}

async function reponseAuClic(clic: Clic, customId: string, discordId: string, cle: string, deps: Deps): Promise<Loose> {
  if (clic.quoi === "suite") {
    const reponse = await deps.rpc("discord_boosters", { p_discord_id: discordId, p_ouvrir: true });
    const lu = reponse?.["ok"] === true ? lireBoosters(reponse) : null;
    return lu ? boostersMessage(lu) : refus(reponse);
  }
  if (clic.quoi === "ouvre" || clic.quoi === "paie") {
    const [reponse, index] = await Promise.all([
      deps.rpc("discord_ouvrir_booster", { p_discord_id: discordId, p_sorte: clic.sorte, p_prix: clic.quoi === "paie" ? clic.prix : null, p_cle: clic.cle }),
      deps.commandes().catch(() => null),
    ]);
    // Sans réponse, la base a pu ouvrir : le même bouton, avec la même clé, rend ce qu'elle a noté.
    if (reponse === null) return carte(BOOSTERS_MESSAGES.incertain, [bouton(3, "Voir mon booster", customId)]);
    return reponse["ok"] === true ? gainMessage(reponse, cle, index?.objets) : refus(reponse);
  }
  if (clic.quoi === "liste" || clic.quoi === "etal" || clic.quoi === "choix") {
    const [reponse, emojis] = await Promise.all([deps.rpc("discord_mes_boosters", { p_discord_id: discordId }), clic.quoi === "choix" ? new Map<string, string>() : lesEmojis(deps)]);
    const lu = lireMesBoosters(reponse);
    if (!lu) return refus(reponse);
    if (clic.quoi === "choix") return confirmerMessage(lu, clic.sorte, cle);
    return clic.quoi === "liste" ? listeMessage(lu, cle, emojis) : etalMessage(lu, cle, emojis);
  }
  const actif = clic.quoi === "prevenir";
  const reveil = deps.projectUrl ? `${deps.projectUrl.replace(/\/+$/, "")}${REVEIL_PATH}` : null;
  const reponse = await deps.rpc("discord_rappel", { p_discord_id: discordId, p_actif: actif, p_reveil: reveil });
  if (reponse?.["ok"] !== true) return refus(reponse);
  if (!actif) return carte(BOOSTERS_MESSAGES.arrete, []);
  return carte(reponse["deja"] === true ? BOOSTERS_MESSAGES.dejaNote : BOOSTERS_MESSAGES.note, [bouton(2, "Ne plus me prévenir", BOOSTERS_BOUTONS.arreter)]);
}

/**
 * Un clic, sur le serveur du clan ou dans le message privé (là, Discord donne `user` et aucun serveur). Le serveur peut
 * tarder au-delà des trois secondes de Discord : « en cours » d'abord, puis la réponse.
 */
export async function boostersInteraction(interaction: Loose, sentAt: number, deps: Deps): Promise<Response> {
  const customId = record(interaction["data"])?.["custom_id"];
  const guild = interaction["guild_id"];
  if (guild !== undefined && guild !== null && (deps.guildId === "" || guild !== deps.guildId)) return ephemeral(BOOSTERS_MESSAGES.wrongPlace);
  const user = record(record(interaction["member"])?.["user"]) ?? record(interaction["user"]);
  const discordId = user?.["id"];
  const applicationId = interaction["application_id"];
  const token = interaction["token"];
  // Le numéro de ce clic : la clé des boutons du message qui lui répond.
  const cle = interaction["id"];
  const clic = typeof customId === "string" ? lireLeClic(customId) : null;
  if (!clic || typeof cle !== "string" || !SNOWFLAKE.test(cle) || user?.["bot"] === true || typeof discordId !== "string" || !SNOWFLAKE.test(discordId) || typeof applicationId !== "string" || !SNOWFLAKE.test(applicationId) || typeof token !== "string" || token === "") {
    return ephemeral(BOOSTERS_MESSAGES.wrongPlace);
  }
  if (tropTard(sentAt, deps)) return ephemeral(BOOSTERS_MESSAGES.late);
  deps.background(
    reponseAuClic(clic, customId as string, discordId, cle, deps)
      .catch(() => carte(BOOSTERS_MESSAGES.down, []))
      .then((body) => remplacer(applicationId, token, body, deps)),
  );
  // Les boutons du panneau et du message privé ouvrent un message que le joueur est seul à voir (5) ; les autres remplacent
  // celui qui les porte (6).
  const nouveaux: readonly unknown[] = [BOOSTERS_BOUTONS.ouvrir, BOOSTERS_BOUTONS.acheter, BOOSTERS_BOUTONS.prevenir, BOOSTERS_BOUTONS.arreter];
  return json(nouveaux.includes(customId) ? { type: 5, data: { flags: EPHEMERAL } } : { type: 6 });
}

/* ---------- /boosters ---------- */

const droits = (value: unknown): bigint => (typeof value === "string" && /^[0-9]{1,30}$/.test(value) ? BigInt(value) : 0n);
const ADMIN = 1n << 3n;
const GERER_LE_SERVEUR = 1n << 5n;
/** Voir le salon, y envoyer des messages, y joindre des fichiers. */
const POUR_POSTER = (1n << 10n) | (1n << 11n) | (1n << 15n);
const permet = (a: bigint, voulu: bigint): boolean => (a & ADMIN) !== 0n || (a & voulu) === voulu;

async function poserLePanneau(channelId: string, deps: Deps): Promise<string> {
  // Un identifiant mal formé, refusé sans rien lire : la migration est installée, les boutons marcheront.
  const essai = await deps.rpc("discord_mes_boosters", { p_discord_id: "etat" });
  if (essai?.["error"] !== "invalid_request") return BOOSTERS_MESSAGES.noServer;
  const index = await deps.commandes();
  const panneau = index?.boosters ?? null;
  // Le GIF d'abord ; l'image fixe s'il ne se lit pas, ou si Discord le refuse.
  const gif = panneau?.gif ? await deps.siteImage(panneau.gif) : null;
  const image = panneau && !gif ? await deps.siteImage(panneau.image) : null;
  if (!panneau || !(gif ?? image)) return BOOSTERS_MESSAGES.noImage;
  // Les petits paquets des boutons : sans eux, les boutons gardent leur nom seul.
  await ensureEmojis(BOOSTERS_EMOJIS, index, deps).catch(() => null);
  const poser = (name: string, type: string, bytes: Uint8Array<ArrayBuffer>) =>
    deps.discord("POST", `/channels/${channelId}/messages`, { body: panneauMessage(panneau.alt, name), files: [{ name, type, bytes }], timeoutMs: PANNEAU_TIMEOUT_MS });
  let poste = gif ? await poser(PANNEAU_GIF, "image/gif", gif) : await poser(PANNEAU_FILE, "image/png", image!);
  if (gif && (poste?.status === 400 || poste?.status === 413)) {
    deps.log(`panneau des boosters : GIF refusé (${poste.status}), image fixe à la place`);
    const fixe = await deps.siteImage(panneau.image);
    if (fixe) poste = await poser(PANNEAU_FILE, "image/png", fixe);
  }
  if (poste && poste.status >= 200 && poste.status < 300) return BOOSTERS_MESSAGES.posted;
  // Sans réponse, le panneau a pu partir : on ne dit pas de relancer tout de suite.
  if (!poste) return BOOSTERS_MESSAGES.muet;
  return poste.status === 403 ? BOOSTERS_MESSAGES.channelRights : BOOSTERS_MESSAGES.refused(poste.status);
}

/** /boosters : le panneau, dans le salon où elle est tapée, par qui peut gérer le serveur. */
export async function boostersCommand(interaction: Loose, sentAt: number, deps: Deps): Promise<Response> {
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId) return ephemeral(BOOSTERS_MESSAGES.commandWrongPlace);
  if (!permet(droits(record(interaction["member"])?.["permissions"]), GERER_LE_SERVEUR)) return ephemeral(BOOSTERS_MESSAGES.notStaff);
  const channelId = interaction["channel_id"];
  const applicationId = interaction["application_id"];
  const token = interaction["token"];
  if (typeof channelId !== "string" || !SNOWFLAKE.test(channelId) || typeof applicationId !== "string" || typeof token !== "string" || token === "") return ephemeral(BOOSTERS_MESSAGES.commandWrongPlace);
  // Un panneau posté par un autre robot enverrait ses clics à cet autre robot.
  if (deps.botId === "" || deps.botId !== applicationId) return ephemeral(BOOSTERS_MESSAGES.noToken);
  if (typeof interaction["app_permissions"] === "string" && !permet(droits(interaction["app_permissions"]), POUR_POSTER)) return ephemeral(BOOSTERS_MESSAGES.channelRights);
  if (tropTard(sentAt, deps)) return ephemeral(BOOSTERS_MESSAGES.late);
  deps.background(
    poserLePanneau(channelId, deps)
      .catch(() => BOOSTERS_MESSAGES.refused(null))
      .then((content) => remplacer(applicationId, token, { content, allowed_mentions: muet }, deps)),
  );
  return json({ type: 5, data: { flags: EPHEMERAL } });
}

/* ---------- Le message privé du lundi ---------- */

export interface Rappel {
  discord: string;
  boosters: number;
  paliers: number;
  /** Les boosters offerts, toutes sortes comprises. */
  offerts: number;
  tenue: Tenue | null;
}

/** Les rappels rendus par la base ; une entrée mal formée est écartée. */
export function lireRappels(value: Loose | null): Rappel[] {
  const liste = value?.["ok"] === true ? value["rappels"] : null;
  if (!Array.isArray(liste)) return [];
  return liste.flatMap((item) => {
    const r = record(item);
    const discord = r?.["discord"];
    const boosters = compte(r?.["boosters"]);
    const paliers = compte(r?.["paliers"]);
    const offerts = compte(r?.["offerts"]);
    return typeof discord === "string" && SNOWFLAKE.test(discord) && boosters + paliers + offerts > 0 ? [{ discord, boosters, paliers, offerts, tenue: lireTenue(r?.["tenue"]) }] : [];
  });
}

type Comptes = Pick<Rappel, "boosters" | "paliers" | "offerts">;
export const totalDuRappel = (r: Comptes): number => r.boosters + r.paliers + r.offerts;
/** Ce que l'image dit en grand ; 0, ou plus que `BOOSTERS_MAX` : sans nombre. */
export const titreDuRappel = (total: number): string => (total > 0 && total <= BOOSTERS_MAX ? pluriel(total, "booster t'attend", "boosters t'attendent") : "Tes boosters t'attendent");

/** Le message privé : l'image, une ligne, puis les boutons. Sans image, le titre s'écrit. */
export function rappelMessage(r: Comptes, avecImage: boolean): Loose {
  const parts = [...(r.boosters > 0 ? [`${r.boosters} de loterie`] : []), ...(r.paliers > 0 ? [`${r.paliers} du pass`] : []), ...(r.offerts > 0 ? [pluriel(r.offerts, "offert", "offerts")] : [])];
  const lignes = [`${parts.join(", ")}.`, ...(r.boosters > 0 ? ["Tirage mardi à 21 h 30."] : [])];
  const total = totalDuRappel(r);
  const titre = titreDuRappel(total);
  return {
    flags: COMPONENTS_V2,
    components: [
      avecImage ? { type: 12, items: [{ media: { url: `attachment://${RAPPEL_FILE}` }, description: `${titre}.` }] } : { type: 10, content: `## ${titre}` },
      { type: 10, content: lignes.join(" ") },
      { type: 1, components: [bouton(3, total > 1 ? "Ouvrir mes boosters" : "Ouvrir mon booster", BOOSTERS_BOUTONS.ouvrir), VOIR_LE_PASS, bouton(2, "Ne plus me prévenir", BOOSTERS_BOUTONS.arreter)] },
    ],
    ...(avecImage ? { attachments: [{ id: 0, filename: RAPPEL_FILE, description: `${titre}.` }] } : {}),
    allowed_mentions: muet,
  };
}

/** Le fond du site, le Gaulois du joueur posé dessus. */
export async function imageDuRappel(fond: Image, tenue: Tenue | null): Promise<Uint8Array<ArrayBuffer>> {
  const image: Image = { ...fond, rgba: fond.rgba.slice() };
  const { x, y, echelle } = RAPPEL.gaulois;
  (tenue ? casesDuGaulois(tenue) : []).forEach((couleur, i) => {
    if (!couleur) return;
    const hex = couleur.length === 4 ? `#${[...couleur.slice(1)].map((c) => c + c).join("")}` : couleur;
    const teinte = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    const gauche = x + (i % GAULOIS_LARGEUR) * echelle;
    const haut = y + Math.floor(i / GAULOIS_LARGEUR) * echelle;
    for (let yy = haut; yy < Math.min(image.hauteur, haut + echelle); yy++) {
      for (let xx = gauche; xx < Math.min(image.largeur, gauche + echelle); xx++) image.rgba.set(teinte, (yy * image.largeur + xx) * 4);
    }
  });
  return ecrirePng(image);
}

const INJOIGNABLE = new Set([50007, 10013, 50278]);
const refuse = (r: DiscordReply): "ferme" | "echec" => (INJOIGNABLE.has(Number(record(r.body)?.["code"])) ? "ferme" : "echec");

/**
 * Envoie un rappel. « ferme » : messages privés fermés, ou joueur parti ; « echec » : Discord a refusé, rien n'est parti. Un
 * message sans réponse de Discord, ou suivi d'une panne chez lui (500 et plus), a pu partir : il compte comme envoyé, pour ne jamais arriver deux fois.
 */
async function envoyer(r: Rappel, png: Uint8Array<ArrayBuffer> | null, deps: Deps): Promise<"envoye" | "ferme" | "echec"> {
  const canal = await deps.discord("POST", "/users/@me/channels", { body: { recipient_id: r.discord } });
  if (!canal) return "echec";
  if (canal.status >= 300) return refuse(canal);
  const id = record(canal.body)?.["id"];
  if (typeof id !== "string" || !SNOWFLAKE.test(id)) return "echec";
  const poste = await deps.discord("POST", `/channels/${id}/messages`, { body: rappelMessage(r, png !== null), ...(png ? { files: [{ name: RAPPEL_FILE, type: "image/png", bytes: png }] } : {}) });
  return !poste || poste.status < 300 || poste.status >= 500 ? "envoye" : refuse(poste);
}

async function prevenir(deps: Deps): Promise<void> {
  const rappels = lireRappels(await deps.rpc("rappels_a_envoyer", { p_nombre: RAPPELS_PAR_TIC }));
  if (rappels.length === 0) return;
  const index = await deps.commandes().catch(() => null);
  const fonds = new Map<number, Image | null>();
  const bilan = { envoye: 0, ferme: 0, echec: 0 };
  for (const r of rappels) {
    let resultat: "envoye" | "ferme" | "echec" = "echec";
    try {
      const total = totalDuRappel(r);
      const nombre = total > BOOSTERS_MAX ? 0 : total;
      if (!fonds.has(nombre)) {
        const adresse = index?.rappels?.find((f) => f.nombre === nombre)?.image;
        const octets = adresse ? await deps.siteImage(adresse) : null;
        const fond = octets ? await lirePng(octets) : null;
        fonds.set(nombre, fond && fond.largeur === RAPPEL.largeur && fond.hauteur === RAPPEL.hauteur ? fond : null);
      }
      const fond = fonds.get(nombre) ?? null;
      resultat = await envoyer(r, fond ? await imageDuRappel(fond, r.tenue) : null, deps);
    } catch (e) {
      deps.log(`rappel du lundi : ${e instanceof Error ? e.name : "erreur"}`);
    }
    bilan[resultat]++;
    if (resultat !== "envoye") await deps.rpc("rappel_rendu", { p_discord_id: r.discord, p_resultat: resultat });
  }
  deps.log(`rappel du lundi : ${bilan.envoye} partis, ${bilan.ferme} injoignables, ${bilan.echec} ratés`);
}

/** La porte que la base réveille. Sans secret : elle ne fait que ce que la base a décidé, à son heure, une fois par joueur. */
export async function rappelsTic(deps: Deps): Promise<Response> {
  if (deps.botId === "" || !(await deps.botAccepted())) return json({ ok: false, error: "jeton refusé" });
  deps.background(prevenir(deps));
  return json({ ok: true });
}
