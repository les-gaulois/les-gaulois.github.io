/**
 * Les boosters de loterie sur Discord (docs/direction/28-2-les-boosters-sur-discord.md ; demande et maquette validées par le
 * pilote le 26 décembre 2026, pour faire revenir les joueurs sur le site) :
 *
 * - /boosters, réservée à qui gère le serveur, pose dans le salon un panneau fixe : « Ouvrir mon booster » et « Me prévenir
 *   en privé ». Chacun ne voit que ses propres billets, puis un bouton l'amène au pass sur le site.
 * - Le lundi à partir de 19 h, un message privé, un seul par semaine, à qui l'a demandé et a vraiment un booster ou un palier
 *   du pass à ouvrir. La base réveille la porte `POST …/code-discord/rappels/tic` ; elle décide seule de qui, et une fois.
 *
 * Le serveur ouvre le booster et tire le ticket d'or (`discord_boosters`), avec les règles du site ; ici, rien que des
 * messages. Le joueur est reconnu à l'identifiant que Discord signe avec son clic. Un booster pas ouvert compte quand même au
 * tirage : aucun message ne dit qu'il se perd. Aucun identifiant de joueur ne va au journal.
 */
import { ecrirePng, lirePng, type Image } from "./billets.ts";
import { GAULOIS_LARGEUR, casesDuGaulois, lireTenue, type Tenue } from "./gaulois.ts";
import type { Deps, DiscordReply } from "./index.ts";

export const BOOSTERS_COMMAND_NAME = "boosters";
/** Le début du numéro de chaque bouton : celui du panneau, de sa réponse et du message privé. */
export const BOOSTERS_PREFIX = "boosters:";
/** « ouvrir » répond par un nouveau message ; « suite » remplace celui qui porte le bouton. */
export const BOOSTERS_BOUTONS = { ouvrir: `${BOOSTERS_PREFIX}ouvrir`, suite: `${BOOSTERS_PREFIX}suite`, prevenir: `${BOOSTERS_PREFIX}prevenir`, arreter: `${BOOSTERS_PREFIX}arreter` } as const;
/** La porte que réveille la base (`internal.rappels_reveil`). */
export const RAPPELS_TIC = "/rappels/tic";
const REVEIL_PATH = `/functions/v1/code-discord${RAPPELS_TIC}`;
export const PANNEAU_FILE = "boosters.png";
export const RAPPEL_FILE = "rappel.png";

/** Les mesures du message privé, communes au fond que dessine le site (`src/lib/boosters-discord.ts`) et au Gaulois posé ici. */
export const RAPPEL = { largeur: 1200, hauteur: 400, gaulois: { x: 880, y: 12, echelle: 6 } } as const;
/** Un booster par jour joué, sept jours par tirage. */
export const BOOSTERS_MAX = 7;
/** Les messages d'un réveil : le reste part à la minute suivante. Chacun demande de dessiner une image. */
export const RAPPELS_PAR_TIC = 4;

const EPHEMERAL = 64;
const COMPONENTS_V2 = 1 << 15;
const ACCENT = 0xffc61a;
const PASS_URL = "https://les-gaulois.github.io/village#sentier";
const JEU_URL = "https://les-gaulois.github.io/village";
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
  down: "Le site ne répond pas pour l'instant. Réessaie dans un moment.",
  late: "Le clic est arrivé trop tard : rien n'a changé. Reclique.",
  noAccount: "Ton compte Discord n'est pas encore relié au site. Connecte-toi, puis reviens cliquer ici.",
  notValidated: "Ton compte attend d'être validé par l'équipe gauloise.",
  suspended: "Ton compte est suspendu : parle à l'équipe gauloise.",
  noGaulois: "Crée d'abord ton Gaulois sur le site, puis reviens cliquer ici.",
  aucun: "**Pas encore de booster**\nJoue une partie avec le clan : chaque jour joué en donne un.",
  note: "**C'est noté**\nUn message le lundi soir, seulement si quelque chose t'attend.\n-# Garde tes messages privés ouverts pour ce serveur.",
  dejaNote: "**C'est déjà noté**\nUn message le lundi soir, seulement si quelque chose t'attend.",
  arrete: "**C'est arrêté**\nTu peux le remettre depuis le panneau des boosters.",
} as const;

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose | null => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null);
const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });
const ephemeral = (content: string): Response => json({ type: 4, data: { content, flags: EPHEMERAL, allowed_mentions: muet } });
const pluriel = (n: number, un: string, des: string): string => `${n} ${n > 1 ? des : un}`;

/* ---------- Les messages ---------- */

const bouton = (style: number, label: string, custom_id: string) => ({ type: 2, style, label, custom_id });
const lien = (label: string, url: string) => ({ type: 2, style: 5, label, url });
const VOIR_LE_PASS = lien("Voir mon pass", PASS_URL);

/** Le panneau : l'image du site, puis ses deux boutons. */
export function panneauMessage(alt: string): Loose {
  return {
    flags: COMPONENTS_V2,
    components: [
      { type: 12, items: [{ media: { url: `attachment://${PANNEAU_FILE}` }, description: alt }] },
      { type: 1, components: [bouton(3, "Ouvrir mon booster", BOOSTERS_BOUTONS.ouvrir), bouton(2, "Me prévenir en privé", BOOSTERS_BOUTONS.prevenir)] },
    ],
    attachments: [{ id: 0, filename: PANNEAU_FILE, description: alt }],
    allowed_mentions: muet,
  };
}

/** Une réponse que le joueur est seul à voir : un texte dans un cadre d'or, puis des boutons. */
function carte(texte: string, boutons: readonly Loose[]): Loose {
  return {
    flags: COMPONENTS_V2 | EPHEMERAL,
    components: [{ type: 17, accent_color: ACCENT, components: [{ type: 10, content: texte }, ...(boutons.length > 0 ? [{ type: 1, components: [...boutons] }] : [])] }],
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
  return carte(`## ${pluriel(total, "billet", "billets")} pour ${nomDuJour(lu.tirage)}\n${lignes.join("\n")}`, [...(reste ? [bouton(3, "Ouvrir le suivant", BOOSTERS_BOUTONS.suite)] : []), VOIR_LE_PASS]);
}

const REFUS: Readonly<Record<string, Loose>> = {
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

async function reponseAuClic(customId: string, discordId: string, deps: Deps): Promise<Loose> {
  if (customId === BOOSTERS_BOUTONS.ouvrir || customId === BOOSTERS_BOUTONS.suite) {
    const reponse = await deps.rpc("discord_boosters", { p_discord_id: discordId, p_ouvrir: true });
    const lu = reponse?.["ok"] === true ? lireBoosters(reponse) : null;
    return lu ? boostersMessage(lu) : refus(reponse);
  }
  const actif = customId === BOOSTERS_BOUTONS.prevenir;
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
  const connus: readonly string[] = Object.values(BOOSTERS_BOUTONS);
  if (typeof customId !== "string" || !connus.includes(customId) || user?.["bot"] === true || typeof discordId !== "string" || !SNOWFLAKE.test(discordId) || typeof applicationId !== "string" || !SNOWFLAKE.test(applicationId) || typeof token !== "string" || token === "") {
    return ephemeral(BOOSTERS_MESSAGES.wrongPlace);
  }
  if (tropTard(sentAt, deps)) return ephemeral(BOOSTERS_MESSAGES.late);
  deps.background(
    reponseAuClic(customId, discordId, deps)
      .catch(() => carte(BOOSTERS_MESSAGES.down, []))
      .then((body) => remplacer(applicationId, token, body, deps)),
  );
  // « suite » remplace le message du bouton (6) ; les autres en ouvrent un, que le joueur est seul à voir (5).
  return json(customId === BOOSTERS_BOUTONS.suite ? { type: 6 } : { type: 5, data: { flags: EPHEMERAL } });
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
  const essai = await deps.rpc("discord_boosters", { p_discord_id: "etat", p_ouvrir: false });
  if (essai?.["error"] !== "invalid_request") return BOOSTERS_MESSAGES.noServer;
  const panneau = (await deps.commandes())?.boosters ?? null;
  const image = panneau ? await deps.siteImage(panneau.image) : null;
  if (!panneau || !image) return BOOSTERS_MESSAGES.noImage;
  const poste = await deps.discord("POST", `/channels/${channelId}/messages`, { body: panneauMessage(panneau.alt), files: [{ name: PANNEAU_FILE, type: "image/png", bytes: image }] });
  if (poste && poste.status >= 200 && poste.status < 300) return BOOSTERS_MESSAGES.posted;
  return poste?.status === 403 ? BOOSTERS_MESSAGES.channelRights : BOOSTERS_MESSAGES.refused(poste?.status ?? null);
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
  tenue: Tenue | null;
}

const compte = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

/** Les rappels rendus par la base ; une entrée mal formée est écartée. */
export function lireRappels(value: Loose | null): Rappel[] {
  const liste = value?.["ok"] === true ? value["rappels"] : null;
  if (!Array.isArray(liste)) return [];
  return liste.flatMap((item) => {
    const r = record(item);
    const discord = r?.["discord"];
    const boosters = compte(r?.["boosters"]);
    const paliers = compte(r?.["paliers"]);
    return typeof discord === "string" && SNOWFLAKE.test(discord) && boosters + paliers > 0 ? [{ discord, boosters, paliers, tenue: lireTenue(r?.["tenue"]) }] : [];
  });
}

/** Ce que l'image dit en grand. */
export const titreDuRappel = (boosters: number): string => (boosters > 0 ? `${pluriel(boosters, "booster t'attend", "boosters t'attendent")}` : "Ton pass t'attend");

/** Le message privé : l'image, une ligne, puis les boutons. Sans image, le titre s'écrit. */
export function rappelMessage(r: Pick<Rappel, "boosters" | "paliers">, avecImage: boolean): Loose {
  const paliers = pluriel(r.paliers, "palier du pass à ouvrir", "paliers du pass à ouvrir");
  const lignes = [...(r.boosters === 0 ? [`${paliers}.`] : r.paliers > 0 ? [`Et ${paliers}.`] : []), ...(r.boosters > 0 ? ["Tirage mardi à 21 h 30."] : [])];
  const titre = titreDuRappel(r.boosters);
  return {
    flags: COMPONENTS_V2,
    components: [
      avecImage ? { type: 12, items: [{ media: { url: `attachment://${RAPPEL_FILE}` }, description: `${titre}.` }] } : { type: 10, content: `## ${titre}` },
      { type: 10, content: lignes.join(" ") },
      { type: 1, components: [...(r.boosters > 0 ? [bouton(3, r.boosters > 1 ? "Ouvrir mes boosters" : "Ouvrir mon booster", BOOSTERS_BOUTONS.ouvrir)] : []), VOIR_LE_PASS, bouton(2, "Ne plus me prévenir", BOOSTERS_BOUTONS.arreter)] },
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
      const nombre = Math.min(BOOSTERS_MAX, r.boosters);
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
