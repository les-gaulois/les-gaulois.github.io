/**
 * Le marché des Gaulois sur Discord (26 décembre 2026, demande du pilote, maquette validée) : une image par objet, un bouton
 * « Acheter » dessous, et l'image qui disparaît quand l'objet n'est plus en vente. Trois portes :
 *
 * - `POST …/code-discord/marche/annonce` : le robot de la GitHub Action (`src/lib/marche-robot.ts`) y envoie l'image qu'il a
 *   dessinée, avec la clé de service. « Le Gaulois » la poste, car le lien d'un salon (webhook) ne peut pas porter de bouton
 *   d'achat, puis le serveur garde le numéro du message. Avec `refaire`, l'image d'un message déjà posté est remplacée sur place.
 * - Les boutons, signés par Discord : « Acheter » demande une confirmation que seul l'acheteur voit (`discord_offre`), et
 *   « Payer » achète (`discord_acheter_offre`), avec toutes les règles du marché, vérifiées en SQL.
 * - `POST …/code-discord/marche/tic` : la base l'appelle dès qu'une offre se ferme, et la GitHub Action à chaque passage. Sans
 *   secret : elle n'efface que les messages que le serveur dit finis.
 *
 * Migration `20261226000300_marche_achat_sur_discord.sql`. N'importe d'`index.ts` que des types.
 */
import type { Deps, DiscordReply } from "./index.ts";
import { OBJETS } from "./gaulois.ts";

/** Le début du numéro de chaque bouton : « marche:acheter:54 », « marche:payer:54 », « marche:annuler:54 ». */
export const MARCHE_PREFIX = "marche:";
export const MARCHE_URL = "https://les-gaulois.github.io/village#marche";
const COMPTE_URL = "https://les-gaulois.github.io/compte";
export const MARCHE_REVEIL_PATH = "/functions/v1/code-discord/marche/tic";
const COMPONENTS_V2 = 1 << 15;
const EPHEMERAL = 1 << 6;
const SNOWFLAKE = /^[0-9]{17,20}$/;
/** L'image d'une annonce : quelques centaines de kilo-octets au plus. */
const IMAGE_MAX = 5_000_000;
/** Au-delà, Discord a déjà affiché un échec : rien ne s'achète en silence. */
const LATE_SECONDS = 4;
const RETRY_MS = 1000;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const reussi = (r: DiscordReply | null): boolean => r !== null && r.status >= 200 && r.status < 300;
const stateres = (n: number): string => `${n.toLocaleString("fr-FR")} ${n > 1 ? "statères" : "statère"}`;
const numero = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;

export const MARCHE_MESSAGES = {
  wrongPlace: "Ce bouton ne marche que dans le serveur Discord du clan.",
  late: "Discord a mis trop de temps : rien n'a été acheté. Cliquez de nouveau.",
  down: "Le site ne répond pas pour l'instant : rien n'a été acheté. Réessayez dans un moment.",
  doute: "Le site n'a pas répondu à temps. Cliquez de nouveau sur « Payer » : un objet déjà payé ne se paie pas deux fois.",
  annule: "Achat annulé.",
} as const;

/** Les refus du serveur, en mots. */
const REFUS: Readonly<Record<string, string>> = {
  sans_compte: `Votre Discord n'a pas de compte sur le site : <${COMPTE_URL}>`,
  not_validated: "Le marché est réservé aux membres validés du clan.",
  suspended: "Votre compte est suspendu.",
  offre_fermee: "Trop tard : cet objet n'est plus en vente.",
  offre_a_soi: "C'est votre offre : elle se retire sur le site, elle ne s'achète pas.",
  deja_possede: "Vous avez déjà cet objet.",
  solde_insuffisant: "Vous n'avez pas assez de statères.",
  rate_limited: "Trop de gestes en une minute : attendez un peu.",
};
export function refusEnMots(r: Record<string, unknown>): string {
  if (r["error"] === "solde_insuffisant" && numero(r["manque"])) return `Il vous manque ${stateres(r["manque"])}.`;
  return REFUS[String(r["error"])] ?? "L'achat n'a pas pu se faire. Essayez sur le site.";
}

const nomDe = (r: Record<string, unknown>): string => (OBJETS as Readonly<Record<string, Readonly<Record<string, { nom: string }>>>>)[String(r["emplacement"])]?.[String(r["objet"])]?.nom ?? "cet objet";

/* ---------- L'annonce ---------- */

export interface AnnonceRecue {
  sorte: "offre" | "demande";
  id: number;
  salon: string;
  /** Le prix d'une offre ; `null` pour une demande, dont le prix ne se dit pas sur Discord. */
  prix: number | null;
  alt: string;
  /** Le membre qui vend ou qui cherche, mentionné au-dessus de l'image ; `null` s'il n'a pas de compte Discord connu. */
  mention: string | null;
  /** Remplacer l'image déjà postée, au lieu d'en poster une. */
  refaire: boolean;
}

export function lireAnnonce(value: unknown): AnnonceRecue | null {
  const a = record(value);
  if (!a || (a["sorte"] !== "offre" && a["sorte"] !== "demande") || !numero(a["id"])) return null;
  if (typeof a["salon"] !== "string" || !SNOWFLAKE.test(a["salon"]) || typeof a["alt"] !== "string") return null;
  if (a["sorte"] === "offre" ? !numero(a["prix"]) : a["prix"] !== null) return null;
  return { sorte: a["sorte"], id: a["id"], salon: a["salon"], prix: a["prix"] as number | null, alt: a["alt"].slice(0, 1024), mention: typeof a["mention"] === "string" && SNOWFLAKE.test(a["mention"]) ? a["mention"] : null, refaire: a["refaire"] === true };
}

/** Le message : l'image en grand, « Acheter pour … » sous une offre, et le marché. */
export function annonceMessage(a: AnnonceRecue): Record<string, unknown> {
  const fichier = `marche-${a.sorte}-${a.id}.png`;
  const voir = { type: 2, style: 5, label: "Voir le marché", url: MARCHE_URL };
  return {
    flags: COMPONENTS_V2,
    components: [
      ...(a.mention ? [{ type: 10, content: `<@${a.mention}>` }] : []),
      { type: 12, items: [{ media: { url: `attachment://${fichier}` }, description: a.alt }] },
      { type: 1, components: a.prix === null ? [voir] : [{ type: 2, style: 3, label: `Acheter pour ${stateres(a.prix)}`, custom_id: `${MARCHE_PREFIX}acheter:${a.id}` }, voir] },
    ],
    attachments: [{ id: 0, filename: fichier, description: a.alt }],
    allowed_mentions: { parse: [], ...(a.mention ? { users: [a.mention] } : {}) },
    // Deux envois rapprochés de la même annonce ne font qu'un message.
    ...(a.refaire ? {} : { nonce: `marche-${a.sorte === "offre" ? "o" : "d"}${a.id}`, enforce_nonce: true }),
  };
}

/** `{ ok: true }` : l'annonce a son message, ou n'est plus à annoncer. Sinon `error`, et `statut` quand Discord a refusé. */
export async function marcheAnnonce(req: Request, deps: Deps): Promise<Response> {
  const cle = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const connue = cle === "" ? false : ((await deps.cleDeService?.(cle)) ?? null);
  // Le serveur n'a pas répondu : ce n'est pas un refus, l'annonce repart au passage suivant.
  if (connue === null) return json({ ok: false, error: "serveur" }, 503);
  if (!connue) return json({ ok: false, error: "cle" }, 401);
  let annonce: AnnonceRecue | null;
  let image: Uint8Array<ArrayBuffer> | null = null;
  try {
    const form = await req.formData();
    annonce = lireAnnonce(JSON.parse(String(form.get("annonce"))));
    const fichier = form.get("image");
    if (fichier !== null && typeof fichier !== "string" && fichier.size > 0 && fichier.size <= IMAGE_MAX) image = new Uint8Array(await fichier.arrayBuffer());
  } catch {
    annonce = null;
  }
  if (!annonce || !image) return json({ ok: false, error: "annonce_illisible" }, 400);

  // D'abord : une annonce déjà postée ne repart par aucun chemin, même si le robot ne répond plus.
  const vu = await deps.rpc("marche_message_voir", { p_sorte: annonce.sorte, p_id: annonce.id });
  if (vu?.["ok"] !== true) return json({ ok: false, error: "serveur" }, 503);
  if (annonce.refaire ? vu["poste"] !== true || vu["ouverte"] !== true : vu["poste"] === true || vu["ouverte"] !== true) return json({ ok: true, ...(annonce.refaire ? { refait: true } : {}) });
  if (deps.botId === "") return json({ ok: false, error: "pas_de_robot" });
  // Discord lent ou jeton refusé, on ne sait pas : l'annonce attend plutôt que de partir sans bouton et sans s'effacer.
  if (!(await deps.botAccepted())) return json({ ok: false, error: "robot_muet" }, 503);

  if (annonce.refaire) return refaireLImage(annonce, image, deps);

  const message = annonceMessage(annonce);
  const poste = await deps.discord("POST", `/channels/${annonce.salon}/messages`, { body: message, files: [{ name: `marche-${annonce.sorte}-${annonce.id}.png`, type: "image/png", bytes: image }] });
  const id = record(poste?.body)?.["id"];
  if (!reussi(poste) || typeof id !== "string" || !SNOWFLAKE.test(id)) return json({ ok: false, error: "discord", statut: poste?.status ?? null });

  const noter = () => deps.rpc("marche_message_noter", { p_sorte: annonce.sorte, p_id: annonce.id, p_salon: annonce.salon, p_message: id, p_reveil: `${deps.projectUrl ?? ""}${MARCHE_REVEIL_PATH}` });
  let note = await noter();
  if (note?.["ok"] !== true) {
    await deps.sleep(RETRY_MS);
    note = await noter();
  }
  if (note?.["ok"] !== true) {
    // Sans son numéro, le message ne s'effacerait jamais : il repart au passage suivant.
    await deps.discord("DELETE", `/channels/${annonce.salon}/messages/${id}`);
    return json({ ok: false, error: "serveur" }, 503);
  }
  if (note["ouverte"] !== true) deps.background(effacerLesFinis(deps));
  return json({ ok: true });
}

/** Les pages de cent messages relues, au plus, pour retrouver une annonce dans son salon. */
const PAGES_RELUES = 3;

/**
 * Remplace l'image et les boutons d'une annonce déjà postée. Son message se retrouve dans le salon : posté par le robot, avec le
 * nom de fichier de l'annonce ou son bouton. Introuvable dans un salon lisible, il a été retiré à la main : rien à refaire.
 */
async function refaireLImage(annonce: AnnonceRecue, image: Uint8Array<ArrayBuffer>, deps: Deps): Promise<Response> {
  const fichier = `marche-${annonce.sorte}-${annonce.id}.png`;
  let avant = "";
  for (let page = 0; page < PAGES_RELUES; page++) {
    const lu = await deps.discord("GET", `/channels/${annonce.salon}/messages?limit=100${avant}`);
    if (!reussi(lu) || !Array.isArray(lu?.body)) return json({ ok: false, error: "discord", statut: lu?.status ?? null });
    // Sans le droit de lire l'historique, Discord rend une liste vide : ce n'est pas « retiré à la main ».
    if (page === 0 && lu.body.length === 0) return json({ ok: false, error: "historique" });
    for (const brut of lu.body) {
      const m = record(brut);
      if (!m || record(m["author"])?.["id"] !== deps.botId || typeof m["id"] !== "string" || !SNOWFLAKE.test(m["id"])) continue;
      const contenu = JSON.stringify([m["components"], m["attachments"]]);
      if (!contenu.includes(`/${fichier}`) && !contenu.includes(`"${fichier}"`) && !(annonce.sorte === "offre" && contenu.includes(`"${MARCHE_PREFIX}acheter:${annonce.id}"`))) continue;
      const refait = await deps.discord("PATCH", `/channels/${annonce.salon}/messages/${m["id"]}`, { body: annonceMessage(annonce), files: [{ name: fichier, type: "image/png", bytes: image }] });
      return reussi(refait) || refait?.status === 404 ? json({ ok: true, refait: true }) : json({ ok: false, error: "discord", statut: refait?.status ?? null });
    }
    const dernier = record(lu.body.at(-1))?.["id"];
    if (lu.body.length < 100 || typeof dernier !== "string" || !SNOWFLAKE.test(dernier)) break;
    avant = `&before=${dernier}`;
  }
  deps.log(`Marché : le message de ${fichier} n'est plus dans le salon.`);
  return json({ ok: true, refait: true, introuvable: true });
}

/* ---------- L'effacement ---------- */

/** Efface les messages dont l'offre ou la demande n'est plus au marché. Déjà effacé à la main (404) : noté comme effacé. */
export async function effacerLesFinis(deps: Deps): Promise<number> {
  const lu = await deps.rpc("marche_messages_a_effacer", {});
  const messages = Array.isArray(lu?.["messages"]) ? lu["messages"] : [];
  let n = 0;
  for (const brut of messages) {
    const m = record(brut);
    if (!m || typeof m["salon"] !== "string" || !SNOWFLAKE.test(m["salon"]) || typeof m["message"] !== "string" || !SNOWFLAKE.test(m["message"])) continue;
    const r = await deps.discord("DELETE", `/channels/${m["salon"]}/messages/${m["message"]}`);
    if (!reussi(r) && r?.status !== 404) continue;
    await deps.rpc("marche_message_efface", { p_sorte: m["sorte"], p_id: m["id"] });
    n++;
  }
  return n;
}

export async function marcheTic(deps: Deps): Promise<Response> {
  if (deps.botId === "" || !(await deps.botAccepted())) return json({ ok: false, error: "pas_de_robot" });
  deps.background(effacerLesFinis(deps));
  return json({ ok: true });
}

/* ---------- Les boutons ---------- */

const texte = (content: string, components: unknown[] = []): Record<string, unknown> => ({ content, components, allowed_mentions: { parse: [] } });
const boutonsPayer = (id: string, prix: number) => [
  {
    type: 1,
    components: [
      { type: 2, style: 3, label: `Payer ${prix.toLocaleString("fr-FR")}`, custom_id: `${MARCHE_PREFIX}payer:${id}` },
      { type: 2, style: 2, label: "Annuler", custom_id: `${MARCHE_PREFIX}annuler:${id}` },
    ],
  },
];

/** La confirmation de l'achat, ou le refus. Rien n'est payé. */
async function confirmer(discordId: string, id: string, deps: Deps): Promise<Record<string, unknown>> {
  const r = await deps.rpc("discord_offre", { p_discord_id: discordId, p_id: Number(id) });
  if (!r) return texte(MARCHE_MESSAGES.down);
  if (r["ok"] !== true || !numero(r["prix"])) return texte(refusEnMots(r));
  return texte(`Acheter **${nomDe(r)}** pour **${stateres(r["prix"])}** ?`, boutonsPayer(id, r["prix"]));
}

async function payer(discordId: string, id: string, deps: Deps): Promise<Record<string, unknown> | null> {
  const r = await deps.rpc("discord_acheter_offre", { p_discord_id: discordId, p_id: Number(id) });
  if (!r) return null;
  return texte(r["ok"] === true ? `**${nomDe(r)}** est dans votre vestiaire.` : refusEnMots(r));
}

export async function marcheInteraction(interaction: Record<string, unknown>, customId: string, sentAt: number, deps: Deps): Promise<Response> {
  const prive = (content: string) => json({ type: 4, data: { ...texte(content), flags: EPHEMERAL } });
  const user = record(record(interaction["member"])?.["user"]);
  const discordId = user?.["id"];
  const app = interaction["application_id"];
  const token = interaction["token"];
  const [, geste, id] = /^marche:(acheter|payer|annuler):([1-9][0-9]{0,14})$/.exec(customId) ?? [];
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId || user?.["bot"] === true || typeof discordId !== "string" || !SNOWFLAKE.test(discordId)) return prive(MARCHE_MESSAGES.wrongPlace);
  if (!geste || !id || typeof app !== "string" || !SNOWFLAKE.test(app) || typeof token !== "string" || token === "") return prive(MARCHE_MESSAGES.wrongPlace);
  if (geste === "annuler") return json({ type: 7, data: texte(MARCHE_MESSAGES.annule) });
  if (deps.nowSeconds() - sentAt >= LATE_SECONDS) return prive(MARCHE_MESSAGES.late);

  const remplacer = async (corps: Record<string, unknown>) => {
    const chemin = `/webhooks/${app}/${encodeURIComponent(token)}/messages/@original`;
    let r = await deps.webhook("PATCH", chemin, { body: corps });
    // La réponse d'attente n'est peut-être pas encore arrivée chez Discord.
    if (!r || r.status === 404 || r.status >= 500) {
      await deps.sleep(RETRY_MS);
      r = await deps.webhook("PATCH", chemin, { body: corps });
    }
    if (!reussi(r)) deps.log(`marché, ${geste} : la réponse n'a pas pu être écrite`);
  };
  if (geste === "acheter") {
    deps.background(confirmer(discordId, id, deps).then(remplacer));
    return json({ type: 5, data: { flags: EPHEMERAL } });
  }
  deps.background(
    (async () => {
      const corps = await payer(discordId, id, deps);
      // Sans réponse du serveur, l'achat a pu se faire : les boutons restent, un second « Payer » ne paie pas deux fois.
      await remplacer(corps ?? { content: MARCHE_MESSAGES.doute, allowed_mentions: { parse: [] } });
      if (corps) await effacerLesFinis(deps);
    })(),
  );
  return json({ type: 6 });
}
