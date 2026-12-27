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
 * « Mettre en avant » (27 décembre 2026, maquette validée) : le vendeur seul paie, l'annonce repart en bas du salon sous un bandeau
 * à la couleur de sa rareté (`bandeaux-une.ts`), et redevient normale au bout de 24 heures, au passage de `marche/tic`.
 *
 * Migrations `20261226000300_marche_achat_sur_discord.sql` et `20261227000700_marche_a_la_une.sql`. N'importe d'`index.ts` que des types.
 */
import type { Deps, DiscordReply } from "./index.ts";
import { BANDEAUX_UNE } from "./bandeaux-une.ts";
import { OBJETS } from "./gaulois.ts";

/**
 * Le début du numéro de chaque bouton : « marche:acheter:54 », « marche:payer:54 », « marche:annuler:54 » ; à la une :
 * « marche:une:54 », « marche:une-payer:54:100 » (le prix montré), « marche:une-annuler:54 ».
 */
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
  uneLate: "Discord a mis trop de temps : rien n'a été payé. Cliquez de nouveau.",
  uneDown: "Le site ne répond pas pour l'instant : rien n'a été payé. Réessayez dans un moment.",
  uneDoute: "Le site n'a pas répondu à temps. Cliquez de nouveau sur « Payer » : une mise en avant déjà payée ne se paie pas deux fois.",
  uneAnnule: "Annulé : rien n'a été payé.",
  uneEnCours: "Discord n'a pas pris l'annonce. Vos statères vous reviennent dans quelques minutes.",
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

/** Les refus d'une mise à la une, quand leurs mots changent de ceux d'un achat. */
const REFUS_UNE: Readonly<Record<string, string>> = {
  offre_fermee: "Cet objet n'est plus en vente.",
  pas_le_vendeur: "Seul le vendeur peut mettre cet objet en avant.",
  mode_god: "Pas de mise en avant en mode GOD.",
  deja_a_la_une: "Cet objet est déjà à la une.",
  une_par_membre: "Vous avez déjà un objet à la une : un seul à la fois.",
  offre_bientot_finie: "Cette offre se termine dans moins de 24 heures : remettez l'objet en vente, puis en avant.",
  sans_annonce: "L'annonce de cet objet n'est plus au salon.",
  prix_change: "Le prix vient de changer : rien n'a été payé. Cliquez de nouveau sur « Mettre en avant ».",
};
export function refusDeLaUne(r: Record<string, unknown>): string {
  if (r["error"] === "complet") return `Toutes les places à la une sont prises.${numero(r["libre_le"]) ? ` La prochaine se libère <t:${r["libre_le"]}:R>.` : ""}`;
  const mot = REFUS_UNE[String(r["error"])];
  if (mot) return mot;
  return r["error"] === "solde_insuffisant" || REFUS[String(r["error"])] ? refusEnMots(r) : "La mise en avant n'a pas pu se faire.";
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

/** Une annonce à la une : sa rareté, pour le bandeau, et sa fin, en secondes. */
export interface ALaUne {
  rarete: string;
  fin: number;
}
export function lireALaUne(value: unknown): ALaUne | null {
  const u = record(value);
  return u && typeof u["rarete"] === "string" && u["rarete"] in BANDEAUX_UNE && numero(u["fin"]) ? { rarete: u["rarete"], fin: u["fin"] } : null;
}

const imageDe = (a: Pick<AnnonceRecue, "sorte" | "id">): string => `marche-${a.sorte}-${a.id}.png`;
const BANDEAU = "a-la-une.png";

/** Le message : l'image en grand, « Acheter pour … » et « Mettre en avant » sous une offre, et le marché. À la une : le bandeau en tête, la fin en petit. */
export function annonceMessage(a: AnnonceRecue, une: ALaUne | null = null): Record<string, unknown> {
  const fichier = imageDe(a);
  const boutons = [
    ...(a.prix === null ? [] : [{ type: 2, style: 3, label: `Acheter pour ${stateres(a.prix)}`, custom_id: `${MARCHE_PREFIX}acheter:${a.id}` }]),
    ...(a.prix === null || une ? [] : [{ type: 2, style: 2, label: "Mettre en avant", custom_id: `${MARCHE_PREFIX}une:${a.id}` }]),
    { type: 2, style: 5, label: "Voir le marché", url: MARCHE_URL },
  ];
  const image = { type: 12, items: [{ media: { url: `attachment://${fichier}` }, description: a.alt }] };
  return {
    flags: COMPONENTS_V2,
    components: une
      ? [
          {
            type: 17,
            accent_color: BANDEAUX_UNE[une.rarete]!.couleur,
            components: [
              { type: 12, items: [{ media: { url: `attachment://${BANDEAU}` }, description: "À la une" }] },
              image,
              { type: 10, content: `-# ${a.mention ? `<@${a.mention}> à la une` : "À la une"}, fin <t:${une.fin}:R>` },
              { type: 1, components: boutons },
            ],
          },
        ]
      : [...(a.mention ? [{ type: 10, content: `<@${a.mention}>` }] : []), image, { type: 1, components: boutons }],
    attachments: [{ id: 0, filename: fichier, description: a.alt }, ...(une ? [{ id: 1, filename: BANDEAU, description: "À la une" }] : [])],
    allowed_mentions: { parse: [], ...(a.mention ? { users: [a.mention] } : {}) },
    // Deux envois rapprochés de la même annonce ne font qu'un message.
    ...(a.refaire ? {} : { nonce: `marche-${a.sorte === "offre" ? "o" : "d"}${a.id}`, enforce_nonce: true }),
  };
}

/** Les fichiers du message : l'image de l'annonce, puis le bandeau. */
const fichiersDe = (a: AnnonceRecue, image: Uint8Array<ArrayBuffer>, une: ALaUne | null) => [
  { name: imageDe(a), type: "image/png", bytes: image },
  ...(une ? [{ name: BANDEAU, type: "image/png", bytes: Uint8Array.from(atob(BANDEAUX_UNE[une.rarete]!.png), (c) => c.charCodeAt(0)) }] : []),
];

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

  if (annonce.refaire) return refaireLImage(annonce, image, lireALaUne(vu["une"]), deps);

  const message = annonceMessage(annonce);
  const poste = await deps.discord("POST", `/channels/${annonce.salon}/messages`, { body: message, files: fichiersDe(annonce, image, null) });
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
async function refaireLImage(annonce: AnnonceRecue, image: Uint8Array<ArrayBuffer>, une: ALaUne | null, deps: Deps): Promise<Response> {
  const fichier = imageDe(annonce);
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
      // Relu au dernier moment : mise à la une pendant la recherche, l'annonce garde son bandeau.
      const frais = annonce.sorte === "offre" ? await deps.rpc("marche_message_voir", { p_sorte: "offre", p_id: annonce.id }) : null;
      if (frais?.["ok"] === true) une = lireALaUne(frais["une"]);
      const refait = await deps.discord("PATCH", `/channels/${annonce.salon}/messages/${m["id"]}`, { body: annonceMessage(annonce, une), files: fichiersDe(annonce, image, une) });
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
    await deps.rpc("marche_message_efface", { p_sorte: m["sorte"], p_id: m["id"], p_message: m["message"] });
    n++;
  }
  return n;
}

export async function marcheTic(deps: Deps): Promise<Response> {
  if (deps.botId === "" || !(await deps.botAccepted())) return json({ ok: false, error: "pas_de_robot" });
  deps.background(rangerLesUnes(deps).then(() => effacerLesFinis(deps)));
  return json({ ok: true });
}

/* ---------- À la une ---------- */

/** L'image d'une annonce déjà postée et ses mots, relus dans son message. `null` : Discord ne les donne pas ; « parti » : le message n'est plus là. */
async function relireLAnnonce(salon: string, message: string, id: number, deps: Deps): Promise<{ image: Uint8Array<ArrayBuffer>; alt: string } | "parti" | null> {
  const lu = await deps.discord("GET", `/channels/${salon}/messages/${message}`);
  if (lu?.status === 404) return "parti";
  if (!reussi(lu)) return null;
  const fichier = imageDe({ sorte: "offre", id });
  const chercher = (blocs: unknown): { url: string; alt: string } | null => {
    for (const brut of Array.isArray(blocs) ? blocs : []) {
      const bloc = record(brut);
      for (const item of Array.isArray(bloc?.["items"]) ? bloc["items"] : []) {
        const url = record(record(item)?.["media"])?.["url"];
        const alt = record(item)?.["description"];
        if (typeof url === "string" && url.split("?")[0]!.endsWith(`/${fichier}`)) return { url, alt: typeof alt === "string" ? alt : "" };
      }
      const dedans = chercher(bloc?.["components"]);
      if (dedans) return dedans;
    }
    return null;
  };
  const trouve = chercher(record(lu?.body)?.["components"]);
  const image = trouve ? ((await deps.fichierDiscord?.(trouve.url)) ?? null) : null;
  return trouve && image ? { image, alt: trouve.alt } : null;
}

const estNumero = (v: unknown): v is string => typeof v === "string" && SNOWFLAKE.test(v);

/** Efface l'annonce d'avant, puis le note. Sans réponse de Discord, le prochain passage réessaie. */
async function effacerLAncien(une: number, salon: string, message: string, deps: Deps): Promise<void> {
  const r = await deps.discord("DELETE", `/channels/${salon}/messages/${message}`);
  if (reussi(r) || r?.status === 404) await deps.rpc("marche_une_rangee", { p_une: une, p_quoi: "ancien" });
}

/** Les messages du robot pour cette offre, dans les cent derniers du salon, sauf celui que le serveur garde. `null` : salon illisible. */
async function autresMessagesDe(offre: number, salon: string, garde: string, deps: Deps): Promise<string[] | null> {
  const lu = await deps.discord("GET", `/channels/${salon}/messages?limit=100`);
  if (!reussi(lu) || !Array.isArray(lu?.body)) return null;
  return lu.body.flatMap((brut) => {
    const m = record(brut);
    if (!m || record(m["author"])?.["id"] !== deps.botId || !estNumero(m["id"]) || m["id"] === garde) return [];
    return JSON.stringify(m["components"] ?? null).includes(`/${imageDe({ sorte: "offre", id: offre })}`) ? [m["id"]] : [];
  });
}

/** Les annonces dont les 24 heures sont passées redeviennent normales, sur place ; les annonces d'avant qui restent s'effacent. */
export async function rangerLesUnes(deps: Deps): Promise<void> {
  const lu = await deps.rpc("marche_unes_a_ranger", {});
  for (const brut of Array.isArray(lu?.["anciens"]) ? lu["anciens"] : []) {
    const m = record(brut);
    if (m && numero(m["une"]) && estNumero(m["salon"]) && estNumero(m["message"])) await effacerLAncien(m["une"], m["salon"], m["message"], deps);
  }
  // Remboursées faute de réponse : si un message était parti malgré tout, il s'efface.
  for (const brut of Array.isArray(lu?.["rendues"]) ? lu["rendues"] : []) {
    const m = record(brut);
    if (!m || !numero(m["offre"]) || !estNumero(m["salon"]) || !estNumero(m["message"])) continue;
    for (const id of (await autresMessagesDe(m["offre"], m["salon"], m["message"], deps)) ?? []) await deps.discord("DELETE", `/channels/${m["salon"]}/messages/${id}`);
  }
  for (const brut of Array.isArray(lu?.["finies"]) ? lu["finies"] : []) {
    const f = record(brut);
    if (!f || !numero(f["une"]) || !numero(f["offre"]) || !numero(f["prix"]) || !estNumero(f["salon"]) || !estNumero(f["message"])) continue;
    const vue = await relireLAnnonce(f["salon"], f["message"], f["offre"], deps);
    if (!vue) continue;
    if (vue !== "parti") {
      const annonce: AnnonceRecue = { sorte: "offre", id: f["offre"], salon: f["salon"], prix: f["prix"], alt: vue.alt, mention: estNumero(f["mention"]) ? f["mention"] : null, refaire: true };
      const r = await deps.discord("PATCH", `/channels/${f["salon"]}/messages/${f["message"]}`, { body: annonceMessage(annonce), files: fichiersDe(annonce, vue.image, null) });
      if (!reussi(r) && r?.status !== 404) continue;
    }
    await deps.rpc("marche_une_rangee", { p_une: f["une"], p_quoi: "finie" });
  }
}

/** La confirmation de la mise à la une, ou le refus. Rien n'est payé. */
async function confirmerLaUne(discordId: string, id: string, deps: Deps): Promise<Record<string, unknown>> {
  const r = await deps.rpc("discord_une", { p_discord_id: discordId, p_id: Number(id) });
  if (!r) return texte(MARCHE_MESSAGES.uneDown);
  if (r["ok"] !== true || !numero(r["prix"])) return texte(refusDeLaUne(r));
  return texte(`Mettre **${nomDe(r)}** à la une pendant 24 heures pour **${stateres(r["prix"])}** ?`, boutonsPayer(id, r["prix"], `une-payer:${id}:${r["prix"]}`, "une-annuler"));
}

/** Paie, reposte l'annonce en bas du salon sous son bandeau, puis efface celle d'avant. Rien n'a pu partir : les statères sont rendus. */
async function payerLaUne(discordId: string, id: string, prix: number, deps: Deps): Promise<Record<string, unknown> | null> {
  // Avant de payer : sans robot, rien ne partirait.
  if (deps.botId === "" || !(await deps.botAccepted())) return texte(MARCHE_MESSAGES.uneDown);
  const r = await deps.rpc("discord_payer_une", { p_discord_id: discordId, p_id: Number(id), p_prix: prix });
  if (!r) return null;
  if (r["ok"] !== true) return texte(refusDeLaUne(r));
  const reussite = texte(`**${nomDe(r)}** est à la une pendant 24 heures.`);
  // Déjà payée : posée, c'est fait ; sinon la réponse s'est perdue, et l'envoi reprend.
  if (r["etat"] === "posee") return reussite;
  const une = r["une"];
  if (!numero(une)) return texte(MARCHE_MESSAGES.uneEnCours);
  /** Rend les statères, et retire le message de trop s'il y en a un. Sans réponse du serveur, le passage du robot s'en charge cinq minutes après. */
  const rendre = async (salonDuTrop = "", trop: string | null = null) => {
    const etat = (await deps.rpc("discord_une_rendre", { p_une: une }))?.["etat"];
    if (etat === "posee") return reussite;
    if (etat === "rendue" && trop) await deps.discord("DELETE", `/channels/${salonDuTrop}/messages/${trop}`);
    return texte(etat === "rendue" ? `Discord n'a pas pris l'annonce : vos ${stateres(prix)} vous sont rendus.` : MARCHE_MESSAGES.uneEnCours);
  };
  const [salon, message, alaUne] = [r["salon"], r["message"], lireALaUne(r)];
  if (!alaUne || !estNumero(salon) || !estNumero(message) || !numero(r["prix"])) return rendre();
  const vue = await relireLAnnonce(salon, message, Number(id), deps);
  if (!vue || vue === "parti") return rendre();
  const annonce: AnnonceRecue = { sorte: "offre", id: Number(id), salon, prix: r["prix"], alt: vue.alt, mention: discordId, refaire: false };
  const envoi = { body: { ...annonceMessage(annonce, alaUne), nonce: `marche-u${une}`, enforce_nonce: true }, files: fichiersDe(annonce, vue.image, alaUne) };
  let poste = await deps.discord("POST", `/channels/${salon}/messages`, envoi);
  // Sans réponse, le message est peut-être parti : le même envoi, au même numéro, ne le poste pas deux fois.
  if (!poste) poste = await deps.discord("POST", `/channels/${salon}/messages`, envoi);
  let nouveau = reussi(poste) ? record(poste?.body)?.["id"] : null;
  // Toujours sans réponse : le message est peut-être au salon, sous un numéro que le robot n'a pas reçu.
  if (!poste) nouveau = (await autresMessagesDe(Number(id), salon, message, deps))?.[0];
  if (!estNumero(nouveau)) return rendre();
  const noter = () => deps.rpc("discord_une_posee", { p_une: une, p_salon: salon, p_message: nouveau });
  let note = await noter();
  if (!note) {
    await deps.sleep(RETRY_MS);
    note = await noter();
  }
  // Pas notée, ou réponse perdue : le remboursement dit ce qu'il en est, et le message ne se retire que si les statères sont rendus.
  if (note?.["ok"] !== true) return rendre(salon, nouveau);
  // Deux envois croisés : seul celui que le serveur garde reste.
  if (estNumero(note["message"]) && note["message"] !== nouveau) await deps.discord("DELETE", `/channels/${salon}/messages/${nouveau}`);
  await effacerLAncien(une, salon, message, deps);
  if (note["ouverte"] !== true) await effacerLesFinis(deps);
  return reussite;
}

/* ---------- Les boutons ---------- */

const texte = (content: string, components: unknown[] = []): Record<string, unknown> => ({ content, components, allowed_mentions: { parse: [] } });
const boutonsPayer = (id: string, prix: number, payer = `payer:${id}`, annuler = "annuler") => [
  {
    type: 1,
    components: [
      { type: 2, style: 3, label: `Payer ${prix.toLocaleString("fr-FR")}`, custom_id: `${MARCHE_PREFIX}${payer}` },
      { type: 2, style: 2, label: "Annuler", custom_id: `${MARCHE_PREFIX}${annuler}:${id}` },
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
  const [, geste, id, montre] = /^marche:(acheter|payer|annuler|une|une-annuler|une-payer(?=:[0-9]+:)):([1-9][0-9]{0,14})(?::([1-9][0-9]{0,8}))?$/.exec(customId) ?? [];
  if (deps.guildId === "" || interaction["guild_id"] !== deps.guildId || user?.["bot"] === true || typeof discordId !== "string" || !SNOWFLAKE.test(discordId)) return prive(MARCHE_MESSAGES.wrongPlace);
  if (!geste || !id || typeof app !== "string" || !SNOWFLAKE.test(app) || typeof token !== "string" || token === "") return prive(MARCHE_MESSAGES.wrongPlace);
  if (geste === "annuler") return json({ type: 7, data: texte(MARCHE_MESSAGES.annule) });
  if (geste === "une-annuler") return json({ type: 7, data: texte(MARCHE_MESSAGES.uneAnnule) });
  if (deps.nowSeconds() - sentAt >= LATE_SECONDS) return prive(geste.startsWith("une") ? MARCHE_MESSAGES.uneLate : MARCHE_MESSAGES.late);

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
  if (geste === "une") {
    deps.background(confirmerLaUne(discordId, id, deps).then(remplacer));
    return json({ type: 5, data: { flags: EPHEMERAL } });
  }
  if (geste === "une-payer") {
    deps.background(payerLaUne(discordId, id, Number(montre), deps).then((corps) => remplacer(corps ?? { content: MARCHE_MESSAGES.uneDoute, allowed_mentions: { parse: [] } })));
    return json({ type: 6 });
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
