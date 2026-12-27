/**
 * Les annonces du marché postées par le robot « Le Gaulois » lui-même (26 décembre 2026) : le lien d'un salon ne peut pas
 * porter de bouton d'achat, ni le robot effacer ce qu'un lien a posté. La GitHub Action dessine l'image et l'envoie à la
 * fonction serveur `code-discord`, seule à garder le jeton du robot, avec la clé de service ; la fonction poste, garde le
 * numéro du message et l'efface quand l'objet n'est plus en vente (`supabase/functions/code-discord/marche.ts`).
 *
 * Aucune erreur d'ici ne montre un lien ni une clé.
 */
import type { AnnonceDuMarche } from "./marche-discord";

const DELAI_MS = 30_000;

/**
 * `poste` : c'est fait. `refuse` : le robot ne peut pas (fonction ou migration pas encore en ligne, pas de droit dans le
 * salon), rien n'est parti et l'ancien envoi peut servir. `panne` : on ne sait pas si c'est parti, à retenter plus tard.
 */
export type EnvoiDuRobot = { etat: "poste"; introuvable?: true } | { etat: "refuse" | "panne"; raison: string };

export interface RobotDuMarche {
  poster: (annonce: AnnonceDuMarche, png: Uint8Array, alt: string, mentions?: readonly string[]) => Promise<EnvoiDuRobot>;
  /** Remplace sur place l'image d'une annonce déjà postée. Plus en vente, ou message retiré à la main : rien à faire, `poste`. */
  refaire: (annonce: AnnonceDuMarche, png: Uint8Array, alt: string, mentions?: readonly string[]) => Promise<EnvoiDuRobot>;
  /** Efface les messages dont l'objet n'est plus en vente. `false` : la fonction n'a pas répondu. */
  ranger: () => Promise<boolean>;
}

/** Le numéro du salon où mène un lien (webhook), demandé à Discord ; `null` s'il ne le dit pas. */
export async function salonDuLien(link: string, get: typeof fetch): Promise<string | null> {
  try {
    const r = await get(link, { redirect: "error", signal: AbortSignal.timeout(10_000) });
    const salon = r.ok ? ((await r.json()) as { channel_id?: unknown }).channel_id : null;
    return typeof salon === "string" && /^[0-9]{17,20}$/.test(salon) ? salon : null;
  } catch {
    return null;
  }
}

export function robotDuMarche(o: { url: string; key: string; salon: string | null; fetch: typeof fetch }): RobotDuMarche {
  const base = `${o.url.replace(/\/$/, "")}/functions/v1/code-discord/marche`;
  const envoyer = async (a: AnnonceDuMarche, png: Uint8Array, alt: string, mentions: readonly string[], refaire: boolean): Promise<EnvoiDuRobot> => {
    if (!o.salon) return { etat: "refuse", raison: "Discord ne dit pas quel est le salon" };
    const form = new FormData();
    // Le prix d'une demande ne part pas : il dirait un minimum du solde de son auteur.
    form.append("annonce", JSON.stringify({ sorte: a.sorte, id: a.id, salon: o.salon, prix: a.sorte === "offre" ? a.prix : null, alt, mention: mentions[0] ?? null, ...(refaire ? { refaire } : {}) }));
    form.append("image", new Blob([Buffer.from(png)], { type: "image/png" }), "annonce.png");
    try {
      const r = await o.fetch(`${base}/annonce`, { method: "POST", redirect: "error", headers: { authorization: `Bearer ${o.key}` }, body: form, signal: AbortSignal.timeout(DELAI_MS) });
      if ([401, 404, 405].includes(r.status)) return { etat: "refuse", raison: "la fonction code-discord ou sa migration n'est pas encore en ligne" };
      const corps = (await r.json()) as { ok?: unknown; error?: unknown; statut?: unknown; refait?: unknown; introuvable?: unknown };
      // Une fonction d'avant ne sait pas refaire : elle répond « ok » sans rien changer.
      if (corps.ok === true && refaire && corps.refait !== true) return { etat: "refuse", raison: "la fonction code-discord ne sait pas encore refaire une image" };
      if (corps.ok === true) return { etat: "poste", ...(corps.introuvable === true ? { introuvable: true as const } : {}) };
      if (corps.error === "historique") return { etat: "refuse", raison: "« Le Gaulois » ne peut pas lire l'historique de ce salon" };
      if (corps.error === "pas_de_robot") return { etat: "refuse", raison: "la fonction code-discord n'a pas le jeton du robot" };
      // 401, 403, 404 : le robot ne peut pas écrire ici. 400, 413 : Discord refuse ce message. Rien n'est parti.
      if (corps.error === "discord" && [400, 401, 403, 404, 413].includes(Number(corps.statut))) return { etat: "refuse", raison: `« Le Gaulois » ne peut pas poster dans ce salon (Discord a répondu ${Number(corps.statut)})` };
      return { etat: "panne", raison: `réponse ${r.status}` };
    } catch {
      return { etat: "panne", raison: "pas de réponse" };
    }
  };
  return {
    poster: (a, png, alt, mentions = []) => envoyer(a, png, alt, mentions, false),
    refaire: (a, png, alt, mentions = []) => envoyer(a, png, alt, mentions, true),
    async ranger() {
      try {
        const r = await o.fetch(`${base}/tic`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(DELAI_MS) });
        return r.ok && ((await r.json()) as { ok?: unknown }).ok === true;
      } catch {
        return false;
      }
    },
  };
}
