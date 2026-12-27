/**
 * Le bouton « REJOINDRE LE CLAN » sous l'image de bienvenue du salon général (27 décembre 2026, demande du pilote : « que ça
 * ouvre automatiquement le ticket avec les cases à remplir »). Le robot des arrivées (« Bienvenue Gaulois », GitHub Action) ne
 * reçoit pas les clics : il dessine l'image et l'envoie ici avec la clé de service, `POST …/code-discord/bienvenue/annonce`
 * (`src/lib/arrivees-robot.ts`), et « Le Gaulois » la poste avec le bouton du guichet des tickets.
 *
 * Rien n'est gardé : la catégorie, le journal et le rôle des tickets sont relus sur le guichet posé par `/tickets`. Le clic,
 * lui, est celui du guichet, avec ses vérifications (`tickets.ts`).
 */
import type { Deps, DiscordReply } from "./index.ts";
import { buttonEmoji, ensureEmojis, type EmojiIds } from "./emojis.ts";
import { customIdsOf, parseTicketId, ticketCustomId, type DeskConfig } from "./tickets.ts";

/** Le bouton et son émoji, un blason bleu blanc rouge (`src/lib/emojis-discord.ts`) : Discord ne donne qu'une couleur à un bouton. */
export const REJOINDRE_LABEL = "REJOINDRE LE CLAN";
export const BLASON_PIXEL = "gal_blason";
const SITE = "https://les-gaulois.github.io";
const SNOWFLAKE = /^[0-9]{17,20}$/;
/** Discord prend dix mégaoctets par fichier ; le GIF en fait moins d'un et demi. */
const IMAGE_MAX = 8_000_000;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const reussi = (r: DiscordReply | null): boolean => r !== null && r.status >= 200 && r.status < 300;

export interface SalutRecu {
  /** Le salon général. */
  salon: string;
  joueur: string;
  /** Le numéro du message d'arrivée : un seul salut par arrivée. */
  arrivee: string;
  /** Le salon où est posé le guichet des tickets. */
  guichet: string;
  alt: string;
}

export function lireSalut(value: unknown): SalutRecu | null {
  const s = record(value);
  if (!s || typeof s["alt"] !== "string") return null;
  const lu = (champ: string): string => (typeof s[champ] === "string" && SNOWFLAKE.test(s[champ]) ? s[champ] : "");
  const [salon, joueur, arrivee, guichet] = [lu("salon"), lu("joueur"), lu("arrivee"), lu("guichet")];
  return salon && joueur && arrivee && guichet ? { salon, joueur, arrivee, guichet, alt: s["alt"].slice(0, 1024) } : null;
}

/** Les réglages du dernier guichet posé par le robot dans ce salon, ou `null`. Discord donne les messages du plus récent au plus ancien. */
export function guichetDe(messages: unknown, botId: string): DeskConfig | null {
  for (const message of Array.isArray(messages) ? messages : []) {
    const m = record(message);
    if (record(m?.["author"])?.["id"] !== botId) continue;
    for (const id of customIdsOf(m?.["components"])) {
      const bouton = parseTicketId(id);
      if (bouton?.action === "ouvrir" && bouton.kind === "recrutement") return { category: bouton.category, journal: bouton.journal, staff: bouton.staff };
    }
  }
  return null;
}

/** Le message : le joueur mentionné, l'image, le bouton bleu qui ouvre le formulaire, et le site. */
export function salutMessage(s: SalutRecu, guichet: DeskConfig, fichier: string, emojis: EmojiIds): Record<string, unknown> {
  return {
    content: `<@${s.joueur}>`,
    allowed_mentions: { parse: [], users: [s.joueur] },
    attachments: [{ id: 0, filename: fichier, description: s.alt }],
    components: [
      {
        type: 1,
        components: [
          { type: 2, style: 1, label: REJOINDRE_LABEL, ...buttonEmoji(BLASON_PIXEL, emojis), custom_id: ticketCustomId({ action: "ouvrir", kind: "recrutement", ...guichet }) },
          { type: 2, style: 5, label: "Le site du clan", url: SITE },
        ],
      },
    ],
    // Deux envois rapprochés du même salut ne font qu'un message.
    nonce: `b${s.arrivee}`,
    enforce_nonce: true,
  };
}

/**
 * `{ ok: true }` : le salut est posté. Sinon `error`, et `statut` quand Discord a refusé l'envoi. Tout ce qui échoue avant
 * l'envoi le dit : le robot des arrivées poste alors le salut lui-même, avec un lien vers les tickets.
 */
export async function bienvenueAnnonce(req: Request, deps: Deps): Promise<Response> {
  const cle = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const connue = cle === "" ? false : ((await deps.cleDeService?.(cle)) ?? null);
  if (connue === null) return json({ ok: false, error: "serveur" }, 503);
  if (!connue) return json({ ok: false, error: "cle" }, 401);
  let salut: SalutRecu | null;
  let image: Uint8Array<ArrayBuffer> | null = null;
  try {
    const form = await req.formData();
    salut = lireSalut(JSON.parse(String(form.get("salut"))));
    const recu = form.get("image");
    if (recu !== null && typeof recu !== "string" && recu.size > 0 && recu.size <= IMAGE_MAX) image = new Uint8Array(await recu.arrayBuffer());
  } catch {
    salut = null;
  }
  if (!salut || !image) return json({ ok: false, error: "salut_illisible" }, 400);
  if (deps.botId === "" || !(await deps.botAccepted())) return json({ ok: false, error: "pas_de_robot" });

  const lus = await deps.discord("GET", `/channels/${salut.guichet}/messages?limit=50`);
  const guichet = lus?.status === 200 ? guichetDe(lus.body, deps.botId) : null;
  if (!guichet) return json({ ok: false, error: "pas_de_guichet" });
  // Sans l'émoji, le bouton part quand même.
  const emojis: EmojiIds = await deps
    .commandes()
    .then((index) => ensureEmojis([BLASON_PIXEL], index, deps))
    .catch(() => new Map<string, string>());

  // Un GIF commence toujours par « GIF8 » ; l'image fixe de secours est un PNG.
  const anime = String.fromCharCode(...image.subarray(0, 4)) === "GIF8";
  const fichier = anime ? "bienvenue-gaulois.gif" : "bienvenue-gaulois.png";
  const poste = await deps.discord("POST", `/channels/${salut.salon}/messages`, { body: salutMessage(salut, guichet, fichier, emojis), files: [{ name: fichier, type: anime ? "image/gif" : "image/png", bytes: image }] });
  return reussi(poste) ? json({ ok: true }) : json({ ok: false, error: "discord", statut: poste?.status ?? null });
}
