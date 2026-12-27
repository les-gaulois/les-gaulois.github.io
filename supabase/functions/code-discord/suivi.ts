/**
 * Le suivi des joueurs, dans un salon privé de l'équipe gauloise (27 décembre 2026, demande du pilote, maquette validée).
 *
 * - `POST …/code-discord/suivi/dossier` : le robot de la GitHub Action (`src/lib/suivi-robot.ts`) y envoie, avec la clé de
 *   service, le dossier d'un joueur et son image ; « Le Gaulois » la poste avec ses boutons, qu'un simple lien de salon ne
 *   permet pas.
 * - `POST …/code-discord/suivi/bilan`, avec la même clé : 30 jours après une invitation ou un avertissement, une ligne de plus.
 * - Les boutons, signés par Discord. Le même message change à chaque décision. La base (`suivi_agir`) décide de tout : qui a le
 *   droit, ce qui est encore possible, et que personne ne touche à son propre dossier.
 *
 * « Exclure » pose d'abord la question « bien faite sur OpenFront ? » : le robot n'agit jamais dans le jeu. Une exclusion validée
 * est définitive ici. Migration `20261227000900_suivi_des_joueurs.sql`. N'importe d'`index.ts` que des types.
 */
import type { Deps, DiscordReply } from "./index.ts";

/** « suivi:exclure:12 » : le geste, puis le numéro du dossier. */
export const SUIVI_PREFIX = "suivi:";
const COMPONENTS_V2 = 1 << 15;
const EPHEMERAL = 1 << 6;
const ADMINISTRATEUR = 1n << 3n;
const SNOWFLAKE = /^[0-9]{17,20}$/;
const JOUEUR = /^[A-Za-z0-9_-]{4,32}$/;
const IMAGE_MAX = 5_000_000;
/** Au-delà, Discord a déjà affiché un échec : rien ne se décide en silence. */
const LATE_SECONDS = 3;
const RETRY_MS = 1000;
const FICHIER = "dossier.png";
const CHAMP_RAISON = "raison";
const CHAMP_MOT = "mot";
export const RAISON_PROPOSEE = "Vos parties rapportent très peu de points au clan.";

type Json = Record<string, unknown>;
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const record = (v: unknown): Json | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const reussi = (r: DiscordReply | null): boolean => r !== null && r.status >= 200 && r.status < 300;
const estId = (v: unknown): v is string => typeof v === "string" && SNOWFLAKE.test(v);
const entier = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);

export const SUIVI_MESSAGES = {
  wrongPlace: "Ce bouton ne marche que dans le serveur Discord du clan.",
  late: "Discord a mis trop de temps : rien n'a changé. Cliquez de nouveau.",
  down: "Le serveur ne répond pas pour l'instant : rien n'a changé. Réessayez dans un moment.",
  reserve: "Ces boutons sont réservés à l'équipe gauloise.",
  soi_meme: "C'est votre propre dossier : un autre membre de l'équipe gauloise doit s'en occuper.",
  deja_fait: "Une décision a déjà été prise pour ce dossier.",
  inconnu: "Ce dossier n'existe plus.",
  absent: "Ce joueur n'est plus sur le serveur Discord : le message privé n'est pas parti, et rien n'a été noté.",
  robot: "Un robot ne peut pas être relié à un joueur.",
  relie: "C'est noté.",
  image: "La décision est notée, mais le message du dossier n'a pas pu changer. Cliquez de nouveau sur un bouton pour le remettre à jour.",
} as const;
const refusEnMots = (r: Json): string => {
  const e = String(r["error"]);
  return e === "reserve" || e === "soi_meme" || e === "deja_fait" || e === "inconnu" ? SUIVI_MESSAGES[e] : SUIVI_MESSAGES.down;
};

/* ---------- Le dossier ---------- */

export interface Decision {
  par: string | null;
  le: string;
}
export interface DossierSuivi {
  id: number;
  joueur: string;
  nom: string;
  sorte: "orange" | "vert";
  etat: string;
  points: number;
  parties: number;
  alt: string;
  salon: string | null;
  message: string | null;
  par: string | null;
  le: string | null;
  raison: string | null;
  mot: string | null;
  mp: "envoye" | "refuse" | null;
  discord: string | null;
  avertis: Decision[];
  exclus: Decision[];
  bilan: { parties: number; points: number } | null;
}

export function lireDossier(v: unknown): DossierSuivi | null {
  const d = record(v);
  if (!d || d["ok"] !== true || !entier(d["id"]) || typeof d["joueur"] !== "string" || !JOUEUR.test(d["joueur"]) || typeof d["nom"] !== "string") return null;
  if ((d["sorte"] !== "orange" && d["sorte"] !== "vert") || typeof d["etat"] !== "string" || !entier(d["points"]) || !entier(d["parties"])) return null;
  const texte = (cle: string): string | null => (typeof d[cle] === "string" ? d[cle] : null);
  const id = (cle: string): string | null => (estId(d[cle]) ? d[cle] : null);
  const decisions = (cle: string): Decision[] =>
    liste(d[cle]).flatMap((x) => {
      const r = record(x);
      return r && typeof r["le"] === "string" ? [{ par: estId(r["par"]) ? r["par"] : null, le: r["le"] }] : [];
    });
  const b = record(d["bilan"]);
  return {
    id: d["id"],
    joueur: d["joueur"],
    nom: d["nom"],
    sorte: d["sorte"],
    etat: d["etat"],
    points: d["points"],
    parties: d["parties"],
    alt: texte("alt") ?? "",
    salon: id("salon"),
    message: id("message"),
    par: id("par"),
    le: texte("le"),
    raison: texte("raison"),
    mot: texte("mot"),
    mp: d["mp"] === "envoye" || d["mp"] === "refuse" ? d["mp"] : null,
    discord: id("discord"),
    avertis: decisions("avertis"),
    exclus: decisions("exclus"),
    bilan: b && entier(b["parties"]) && entier(b["points"]) ? { parties: b["parties"], points: b["points"] } : null,
  };
}

/** `present` : sur le serveur Discord. `absent` : Discord dit qu'il n'y est pas. `inconnu` : son Discord n'est pas connu, ou Discord ne répond pas. */
export type Presence = "present" | "absent" | "inconnu";

async function presenceDe(discord: string | null, deps: Deps): Promise<Presence> {
  if (!discord) return "inconnu";
  const r = await deps.discord("GET", `/guilds/${deps.guildId}/members/${discord}`);
  // Sans réponse, le compte reste connu : le message privé dira s'il part.
  return r?.status === 404 ? "absent" : "present";
}

/* ---------- Le message ---------- */

const jourDe = (iso: string): string => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date(iso)).replace(/^1 /, "1er ");
const heureDe = (iso: string): string => new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(iso)).replace(/\s*:\s*/, " h ");
const par = (d: Decision | Pick<DossierSuivi, "par">): string => (d.par ? `par <@${d.par}>` : "");
const points = (c: number): string => `${c < 0 ? "−" : c > 0 ? "+" : ""}${(Math.abs(c) / 100).toFixed(2).replace(".", ",")}`;
const enPoints = (c: number): string => `${points(c)} ${Math.abs(c) >= 200 ? "points" : "point"}`;
const enParties = (n: number): string => `${n} ${n > 1 ? "parties" : "partie"}`;

const FAITS: Readonly<Record<string, string>> = { invite: "Invité à jouer", averti: "Averti", exclu: "Exclu", rien: "Rien à faire" };

/** Ce qui est écrit sous l'image. */
export function motsDuDossier(d: DossierSuivi, presence: Presence): string {
  const lignes: string[] = [];
  if (d.etat === "exclure") return "**L'exclusion est-elle bien faite sur OpenFront ?**";
  if (d.sorte === "orange" || d.avertis.length > 0) {
    lignes.push(d.avertis.length === 0 ? "**Jamais averti**" : `**Déjà averti ${d.avertis.length} fois**`, ...d.avertis.map((a) => `Le ${jourDe(a.le)}, ${par(a)}`));
  }
  for (const e of d.exclus) lignes.push(`**Déjà exclu** le ${jourDe(e.le)}, ${par(e)}`);
  const fait = FAITS[d.etat];
  if (fait) {
    lignes.push(`**${fait}** ${par(d)}${d.le ? `, le ${jourDe(d.le)} à ${heureDe(d.le)}` : ""}`);
    if (d.etat === "averti" && d.raison) lignes.push(`Raison : ${brut(d.raison)}`);
    if (d.mp === "envoye") lignes.push(`Message privé envoyé à <@${d.discord}>`);
    else if (d.mp === "refuse") lignes.push("Son Discord refuse les messages privés : à lui dire autrement");
    else if (d.etat === "averti") lignes.push("À lui dire en jeu : aucun message privé n'est parti");
    if (d.bilan) lignes.push(`Depuis : ${enParties(d.bilan.parties)} en team, ${enPoints(d.bilan.points)}`);
  } else if (d.etat === "remplace") {
    lignes.push("Un dossier plus récent remplace celui-ci");
  } else if (presence === "present") {
    lignes.push(`Discord : <@${d.discord}>`);
  } else {
    lignes.push(presence === "absent" ? "Ce joueur n'est pas présent sur le serveur Discord" : "Ce joueur n'a pas été retrouvé sur le serveur Discord");
  }
  return lignes.join("\n");
}

/** Un texte tapé par quelqu'un ou un pseudo : aucun signe de mise en forme de Discord n'y agit. */
export const brut = (t: string): string => t.replace(/\s+/g, " ").replace(/[\\*_~`|>#[\]()<:@-]/g, "\\$&");

const bouton = (d: DossierSuivi, geste: string, label: string, style = 2) => ({ type: 2, style, label, custom_id: `${SUIVI_PREFIX}${geste}:${d.id}` });

export function boutonsDuDossier(d: DossierSuivi, presence: Presence): Json[] {
  const parties = { type: 2, style: 5, label: "Ses parties", url: `https://openfront.io/player/${d.joueur}` };
  if (d.etat === "exclure") return [bouton(d, "confirmer", "C'est fait sur OpenFront", 4), bouton(d, "annuler", "Annuler l'exclusion"), parties];
  if (d.etat !== "ouvert") return [parties];
  // Toujours là : un mauvais choix doit pouvoir se corriger avant que l'avertissement ne parte à quelqu'un d'autre.
  const relier = [bouton(d, "relier", d.discord ? "Changer son Discord" : "Relier son Discord")];
  if (d.sorte === "vert") return [...(presence === "present" ? [bouton(d, "inviter", "Inviter à jouer", 3)] : []), ...relier, bouton(d, "rien", "Rien à faire"), parties];
  return [...relier, bouton(d, "avertir", "Avertir"), bouton(d, "exclure", "Exclure", 4), bouton(d, "rien", "Rien à faire"), parties];
}

/** Le message entier. `role` : le rôle de l'équipe gauloise, mentionné seulement au premier envoi d'un dossier orange. */
export function dossierMessage(d: DossierSuivi, presence: Presence, role: string | null = null): Json {
  return {
    flags: COMPONENTS_V2,
    components: [
      ...(role ? [{ type: 10, content: `<@&${role}>` }] : []),
      { type: 12, items: [{ media: { url: `attachment://${FICHIER}` }, description: d.alt }] },
      { type: 10, content: motsDuDossier(d, presence) },
      { type: 1, components: boutonsDuDossier(d, presence) },
    ],
    attachments: [{ id: 0, filename: FICHIER, description: d.alt }],
    allowed_mentions: { parse: [], ...(role ? { roles: [role] } : {}) },
  };
}

const fichier = (bytes: Uint8Array<ArrayBuffer>) => [{ name: FICHIER, type: "image/png", bytes }];

/** L'adresse de l'image dans un message déjà posté. */
function adresseDeLImage(message: unknown): string | null {
  for (const bloc of liste(record(message)?.["components"])) {
    for (const item of liste(record(bloc)?.["items"])) {
      const url = record(record(item)?.["media"])?.["url"];
      if (typeof url === "string" && url.split("?")[0]!.endsWith(`/${FICHIER}`)) return url;
    }
  }
  return null;
}

/** Réécrit le message du dossier, avec la même image. « parti » : il a été effacé à la main. */
async function ecrireLeMessage(d: DossierSuivi, deps: Deps): Promise<"fait" | "parti" | "rate"> {
  if (!d.salon || !d.message) return "rate";
  const chemin = `/channels/${d.salon}/messages/${d.message}`;
  const [presence, lu] = await Promise.all([d.etat === "ouvert" ? presenceDe(d.discord, deps) : Promise.resolve<Presence>("inconnu"), deps.discord("GET", chemin)]);
  if (lu?.status === 404) return "parti";
  const url = adresseDeLImage(lu?.body);
  const image = url ? ((await deps.fichierDiscord?.(url)) ?? null) : null;
  if (!image) return "rate";
  return reussi(await deps.discord("PATCH", chemin, { body: dossierMessage(d, presence), files: fichier(image) })) ? "fait" : "rate";
}

/** Le message suit la base, relue au dernier moment : un autre geste a pu passer entre-temps. */
async function redessiner(d: DossierSuivi, deps: Deps): Promise<boolean> {
  return (await ecrireLeMessage(lireDossier(await deps.rpc("suivi_voir", { p_id: d.id })) ?? d, deps)) === "fait";
}

/* ---------- L'équipe gauloise ---------- */

const lettres = (t: string): string => t.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase();

/** Le rôle de l'équipe gauloise sur le serveur : celui qui s'appelle « Staff », avec ou sans émoji. `null` : aucun, ou Discord ne répond pas. */
export async function roleDeLEquipe(deps: Deps): Promise<string | null> {
  const r = await deps.discord("GET", `/guilds/${deps.guildId}/roles`);
  if (!reussi(r)) return null;
  const trouves = liste(r?.body).flatMap((x) => {
    const role = record(x);
    return role && estId(role["id"]) && role["managed"] !== true && typeof role["name"] === "string" && ["staff", "equipegauloise"].includes(lettres(role["name"])) ? [role["id"]] : [];
  });
  return trouves.length === 1 ? trouves[0]! : null;
}

/** Discord a signé les rôles et les droits de qui clique. Sans ce rôle, la base regarde encore son compte du site. */
async function porteLeRole(interaction: Json, deps: Deps): Promise<boolean> {
  const membre = record(interaction["member"]);
  const droits = membre?.["permissions"];
  if (typeof droits === "string" && /^[0-9]{1,30}$/.test(droits) && (BigInt(droits) & ADMINISTRATEUR) !== 0n) return true;
  const siens = liste(membre?.["roles"]);
  if (siens.length === 0) return false;
  const role = await roleDeLEquipe(deps);
  return role !== null && siens.includes(role);
}

/* ---------- Le robot de l'Action ---------- */

async function cleRefusee(req: Request, deps: Deps): Promise<Response | null> {
  const cle = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const connue = cle === "" ? false : ((await deps.cleDeService?.(cle)) ?? null);
  if (connue === null) return json({ ok: false, error: "serveur" }, 503);
  return connue ? null : json({ ok: false, error: "cle" }, 401);
}

/** `{ ok: true }` : le dossier est dans le salon, ou n'a plus à y être. */
export async function suiviDossier(req: Request, deps: Deps): Promise<Response> {
  const refus = await cleRefusee(req, deps);
  if (refus) return refus;
  let recu: Json | null = null;
  let image: Uint8Array<ArrayBuffer> | null = null;
  try {
    const form = await req.formData();
    recu = record(JSON.parse(String(form.get("dossier"))));
    const f = form.get("image");
    if (f !== null && typeof f !== "string" && f.size > 0 && f.size <= IMAGE_MAX) image = new Uint8Array(await f.arrayBuffer());
  } catch {
    recu = null;
  }
  const salon = recu?.["salon"];
  if (!recu || !image || !estId(salon)) return json({ ok: false, error: "dossier_illisible" }, 400);
  if (deps.botId === "") return json({ ok: false, error: "pas_de_robot" });
  if (!(await deps.botAccepted())) return json({ ok: false, error: "robot_muet" }, 503);

  const ouvert = await deps.rpc("suivi_ouvrir", { p_joueur: recu["joueur"], p_nom: recu["nom"], p_sorte: recu["sorte"], p_points: recu["points"], p_parties: recu["parties"], p_alt: recu["alt"] });
  if (ouvert?.["ok"] !== true) return ouvert?.["error"] === "invalid_request" ? json({ ok: false, error: "dossier_illisible" }, 400) : json({ ok: false, error: "serveur" }, 503);
  if (ouvert["deja"] === true) return json({ ok: true, deja: true });
  const d = lireDossier(ouvert);
  if (!d) return json({ ok: false, error: "serveur" }, 503);

  const [presence, role] = await Promise.all([presenceDe(d.discord, deps), d.sorte === "orange" ? roleDeLEquipe(deps) : Promise.resolve(null)]);
  // Deux envois rapprochés du même dossier ne font qu'un message.
  const corps = { ...dossierMessage({ ...d, etat: "ouvert" }, presence, role), nonce: `suivi-${d.id}`, enforce_nonce: true };
  const poste = await deps.discord("POST", `/channels/${salon}/messages`, { body: corps, files: fichier(image) });
  const message = record(poste?.body)?.["id"];
  if (!reussi(poste) || !estId(message)) return json({ ok: false, error: "discord", statut: poste?.status ?? null });
  const noter = () => deps.rpc("suivi_poste", { p_id: d.id, p_salon: salon, p_message: message });
  let note = await noter();
  if (note?.["ok"] !== true) {
    await deps.sleep(RETRY_MS);
    note = await noter();
    // La première réponse a pu se perdre après avoir été notée.
    if (note?.["ok"] !== true && lireDossier(await deps.rpc("suivi_voir", { p_id: d.id }))?.message === message) note = { ok: true };
  }
  if (note?.["ok"] !== true) {
    // Sans son numéro, ses boutons ne marcheraient pas : il repart au passage suivant.
    await deps.discord("DELETE", `/channels/${salon}/messages/${message}`);
    return json({ ok: false, error: "serveur" }, 503);
  }
  return json({ ok: true });
}

/** La ligne « Depuis : … », 30 jours après. */
export async function suiviBilan(req: Request, deps: Deps): Promise<Response> {
  const refus = await cleRefusee(req, deps);
  if (refus) return refus;
  const recu = record(await req.json().catch(() => null));
  if (!recu || !entier(recu["id"]) || !entier(recu["parties"]) || !entier(recu["points"])) return json({ ok: false, error: "bilan_illisible" }, 400);
  const d = lireDossier(await deps.rpc("suivi_voir", { p_id: recu["id"] }));
  if (!d) return json({ ok: false, error: "serveur" }, 503);
  // Écrit d'abord, noté ensuite : une panne de Discord ne fait pas perdre le bilan, le passage suivant recommence.
  if ((await ecrireLeMessage({ ...d, bilan: { parties: recu["parties"], points: recu["points"] } }, deps)) === "rate") return json({ ok: false, error: "discord" });
  const note = await deps.rpc("suivi_bilan", { p_id: d.id, p_parties: recu["parties"], p_points: recu["points"] });
  return note?.["ok"] === true ? json({ ok: true }) : json({ ok: false, error: "serveur" }, 503);
}

/* ---------- Les messages privés ---------- */

export function messagePrive(d: DossierSuivi): string {
  const chiffres = `Sur vos 30 derniers jours : ${enParties(d.parties)}, ${enPoints(d.points)} pour le clan.`;
  if (d.etat === "invite") {
    return [`Bonjour ${brut(d.nom)} !`, `Vous jouez souvent en solo pour le clan [GAL]${d.points > 50 ? ", et vous lui rapportez des points" : ""}. L'équipe gauloise vous invite à jouer en team avec nous : rejoignez-nous dans un salon vocal du serveur, ou dites-le dans le salon général.`].join("\n");
  }
  return [`Bonjour ${brut(d.nom)},`, `Un mot de l'équipe gauloise du clan [GAL]. ${d.raison ? brut(d.raison) : RAISON_PROPOSEE} ${chiffres}`, ...(d.mot ? [brut(d.mot)] : []), "Une question ? Écrivez à l'équipe gauloise sur le serveur Discord du clan."].join("\n");
}

async function ecrireEnPrive(discord: string, texte: string, deps: Deps): Promise<boolean> {
  const canal = await deps.discord("POST", "/users/@me/channels", { body: { recipient_id: discord } });
  const id = record(canal?.body)?.["id"];
  if (!reussi(canal) || !estId(id)) return false;
  return reussi(await deps.discord("POST", `/channels/${id}/messages`, { body: { content: texte, allowed_mentions: { parse: [] } } }));
}

/* ---------- Les boutons ---------- */

const prive = (content: string, components: unknown[] = []): Response => json({ type: 4, data: { content, components, flags: EPHEMERAL, allowed_mentions: { parse: [] } } });

/** Les champs d'une fenêtre, par leur numéro. */
function champs(composants: unknown): Map<string, string> {
  const lus = new Map<string, string>();
  for (const c of liste(composants)) {
    const champ = record(record(c)?.["component"]);
    if (typeof champ?.["custom_id"] === "string" && typeof champ["value"] === "string") lus.set(champ["custom_id"], champ["value"].trim());
  }
  return lus;
}

const fenetreAvertir = (id: number): Response =>
  json({
    type: 9,
    data: {
      custom_id: `${SUIVI_PREFIX}averti:${id}`,
      title: "Avertir ce joueur",
      components: [
        { type: 18, label: "Raison", component: { type: 4, custom_id: CHAMP_RAISON, style: 1, min_length: 1, max_length: 300, required: true, value: RAISON_PROPOSEE } },
        { type: 18, label: "Un mot de plus", description: "Facultatif", component: { type: 4, custom_id: CHAMP_MOT, style: 2, max_length: 500, required: false } },
      ],
    },
  });

export async function suiviInteraction(interaction: Json, customId: string, sentAt: number, deps: Deps): Promise<Response> {
  const user = record(record(interaction["member"])?.["user"]);
  const [qui, app, token] = [user?.["id"], interaction["application_id"], interaction["token"]];
  const [, geste, numero] = /^suivi:(relier|relie|inviter|avertir|averti|exclure|confirmer|annuler|rien):([1-9][0-9]{0,14})$/.exec(customId) ?? [];
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId || user?.["bot"] === true || !estId(qui) || !estId(app) || typeof token !== "string" || token === "" || !geste) return prive(SUIVI_MESSAGES.wrongPlace);
  if (deps.nowSeconds() - sentAt >= LATE_SECONDS) return prive(SUIVI_MESSAGES.late);
  const id = Number(numero);
  const data = record(interaction["data"]);
  const agir = async (action: string, plus: Json = {}) => deps.rpc("suivi_agir", { p_id: id, p_action: action, p_par: qui, p_role: await porteLeRole(interaction, deps), ...plus });

  /** Une décision déjà prise par un autre : le message la montre. */
  const rattraper = async () => {
    const actuel = lireDossier(await deps.rpc("suivi_voir", { p_id: id }));
    if (actuel) await ecrireLeMessage(actuel, deps);
  };

  // Une fenêtre ou une liste s'ouvre tout de suite, ou jamais : seuls les droits se vérifient avant.
  if (geste === "avertir" || geste === "relier") {
    const vu = await agir("voir");
    if (vu?.["error"] === "deja_fait") deps.background(rattraper());
    if (vu?.["ok"] !== true) return prive(vu ? refusEnMots(vu) : SUIVI_MESSAGES.down);
    if (geste === "avertir") return fenetreAvertir(id);
    return prive("Qui est ce joueur sur le serveur ?", [{ type: 1, components: [{ type: 5, custom_id: `${SUIVI_PREFIX}relie:${id}`, placeholder: "Choisir un membre", min_values: 1, max_values: 1 }] }]);
  }

  /** Un mot que seul lui voit, sans toucher au dossier. */
  const dire = async (content: string) => {
    const r = await deps.webhook("POST", `/webhooks/${app}/${encodeURIComponent(token)}`, { body: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } } });
    if (!reussi(r)) deps.log(`suivi, ${geste} : la réponse n'a pas pu être écrite`);
  };
  /** Le message du dossier suit la base, même quand le geste est refusé parce qu'un autre est passé avant. */
  const montrer = async (r: Json | null): Promise<DossierSuivi | null> => {
    const d = lireDossier(r);
    if (d) {
      if (!(await redessiner(d, deps))) await dire(SUIVI_MESSAGES.image);
      return d;
    }
    await dire(r ? refusEnMots(r) : SUIVI_MESSAGES.down);
    if (r?.["error"] === "deja_fait") await rattraper();
    return null;
  };

  if (geste === "relie") {
    const choisi = liste(data?.["values"])[0];
    const robot = estId(choisi) && record(record(record(data?.["resolved"])?.["users"])?.[choisi])?.["bot"] === true;
    const clore = (content: string) => json({ type: 7, data: { content, components: [], allowed_mentions: { parse: [] } } });
    if (robot) return clore(SUIVI_MESSAGES.robot);
    const r = await deps.rpc("suivi_relier", { p_id: id, p_discord: choisi ?? null, p_par: qui, p_role: await porteLeRole(interaction, deps) });
    const d = lireDossier(r);
    if (!d) return clore(r ? refusEnMots(r) : SUIVI_MESSAGES.down);
    deps.background(redessiner(d, deps).then((fait) => (fait ? undefined : dire(SUIVI_MESSAGES.image))));
    return clore(SUIVI_MESSAGES.relie);
  }

  /** Invitation ou avertissement : noté d'abord, écrit ensuite, puis le dossier dit si le message est parti. */
  const prevenir = async (action: "inviter" | "avertir", plus: Json = {}) => {
    const avant = lireDossier(await deps.rpc("suivi_voir", { p_id: id }));
    const presence = avant ? await presenceDe(avant.discord, deps) : "inconnu";
    if (action === "inviter" && avant?.etat === "ouvert" && presence !== "present") {
      await dire(SUIVI_MESSAGES.absent);
      await redessiner(avant, deps);
      return;
    }
    const r = await agir(action, plus);
    let d = lireDossier(r);
    if (!d) return void (await montrer(r));
    const texte = messagePrive(d);
    if (d.discord && presence === "present") {
      const parti = await ecrireEnPrive(d.discord, texte, deps);
      d = lireDossier(await deps.rpc("suivi_mp", { p_id: id, p_envoye: parti })) ?? { ...d, mp: parti ? "envoye" : "refuse" };
    }
    if (!(await redessiner(d, deps))) await dire(SUIVI_MESSAGES.image);
    if (d.mp !== "envoye") await dire(`${d.mp === "refuse" ? "Son Discord refuse les messages privés du robot." : "Aucun message privé n'est parti."} Le texte à lui copier :\n\n${texte}`);
  };

  if (geste === "averti") {
    const lus = champs(data?.["components"]);
    deps.background(prevenir("avertir", { p_raison: lus.get(CHAMP_RAISON) ?? null, p_mot: lus.get(CHAMP_MOT) ?? null }));
  } else if (geste === "inviter") deps.background(prevenir("inviter"));
  else deps.background(agir(geste).then(montrer));
  return json({ type: 6 });
}
