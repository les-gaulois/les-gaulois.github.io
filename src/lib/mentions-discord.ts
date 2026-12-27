/**
 * Les mentions sur Discord (demande du pilote, 27 décembre 2026) : chaque message qui parle d'un joueur le mentionne, pour
 * qu'il ne passe pas à côté dans un salon plein. Le robot ne connaît que des pseudos et des numéros d'annonce : le serveur
 * (`mentions_discord`, migration `20261227000100_mentions_discord.sql`, clé de service) dit de quel compte Discord il s'agit.
 *
 * Un joueur sans compte sur le site, suspendu, ou nommé seulement par son pseudo en partie, n'est pas mentionné : personne ne
 * sait quel est son compte Discord. Sans réglage, sans la migration ou en cas de panne, le message part sans mention.
 * Les numéros Discord ne vont ni dans data/, ni dans le journal de l'Action, qui est public.
 */
import { empreinte } from "./gaulois-joueurs";

/** De quoi parle le message : des joueurs (identifiants publics OpenFront), ou un numéro d'annonce de cette sorte. */
export type SorteDeMention = "joueurs" | "achats" | "offres" | "demandes" | "casino" | "duels" | "salles" | "mains" | "affiches";

/** Les comptes Discord à mentionner, lus au moment d'envoyer. Ne lève jamais. */
export type Mentions = () => Promise<readonly string[]>;

/** Autant de clés que le serveur en accepte par appel. */
const CLES_MAX = 200;
/** La limite de Discord : personnes mentionnées, et caractères du message. */
const MENTIONS_MAX = 100;
const CONTENU_MAX = 2000;
export const MENTIONS_TIMEOUT_MS = 10_000;
const NUMERO = /^[0-9]{17,20}$/;

export type MentionsCall = (url: string, key: string, sorte: SorteDeMention, cles: readonly string[]) => Promise<unknown>;

const callSupabase: MentionsCall = async (url, key, sorte, cles) => {
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("mentions_discord", { p_sorte: sorte, p_cles: [...cles] }).abortSignal(AbortSignal.timeout(MENTIONS_TIMEOUT_MS));
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
};

const objet = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Lit les comptes d'un passage du robot : `mentionsDe("casino", [12])` rend de quoi mentionner ce joueur au moment d'envoyer. */
export function mentionsDuPassage(
  env: Record<string, string | undefined> = process.env,
  log: (line: string) => void = console.log,
  call: MentionsCall = callSupabase,
): (sorte: SorteDeMention, cles: Iterable<string | number | null | undefined>) => Mentions {
  const url = env["SUPABASE_URL"];
  const key = env["SUPABASE_SECRET_KEY"];
  return (sorte, brutes) => async () => {
    const cles = [...new Set([...brutes].filter((c) => c !== null && c !== undefined && c !== "").map((c) => (sorte === "joueurs" ? empreinte(String(c)) : String(c))))].slice(0, CLES_MAX);
    if (!url || !key || cles.length === 0) return [];
    try {
      const reponse = objet(await call(url, key, sorte, cles));
      const mentions = reponse?.["ok"] === true ? objet(reponse["mentions"]) : null;
      if (!mentions) throw new Error("réponse illisible");
      // L'ordre des clés est celui du message : le premier cité est mentionné le premier.
      const ids = cles.flatMap((cle) => (Object.hasOwn(mentions, cle) && Array.isArray(mentions[cle]) ? (mentions[cle] as unknown[]) : []));
      return [...new Set(ids.filter((id): id is string => typeof id === "string" && NUMERO.test(id)))].slice(0, MENTIONS_MAX);
    } catch (e) {
      const code = objet(e)?.["code"];
      // Jamais le message du serveur : il pourrait porter une clé ou un numéro.
      log(code === "PGRST202" || code === "42883" ? "::notice::Mentions : la migration 20261227000100 n'est pas encore collée, le message part sans mention." : "::warning::Mentions : lecture impossible, le message part sans mention.");
      return [];
    }
  };
}

/** Le message, avec ses joueurs mentionnés : seuls dans le texte au-dessus de l'image, ou à la suite du texte de secours. */
export function avecMentions(payload: Record<string, unknown>, ids: readonly string[]): Record<string, unknown> {
  const texte = typeof payload["content"] === "string" ? payload["content"] : "";
  const gardes: string[] = [];
  let content = texte;
  for (const id of ids) {
    const suite = `${content}${content === "" ? "" : gardes.length === 0 ? "\n" : " "}<@${id}>`;
    if (suite.length > CONTENU_MAX) break;
    content = suite;
    gardes.push(id);
  }
  if (gardes.length === 0) return payload;
  // Un message en morceaux (`imageEnGrand`) n'accepte pas de « content » : les mentions y sont un morceau de texte, au-dessus de l'image.
  if (Number(payload["flags"] ?? 0) & (1 << 15)) return { ...payload, components: [{ type: 10, content }, ...(payload["components"] as unknown[])], allowed_mentions: { parse: [], users: gardes } };
  return { ...payload, content, allowed_mentions: { parse: [], users: gardes } };
}
