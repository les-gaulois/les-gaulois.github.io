/**
 * Le salut du salon général, posté par « Le Gaulois » (27 décembre 2026) : lui seul reçoit les clics, donc lui seul peut porter
 * le bouton « REJOINDRE LE CLAN » qui ouvre le formulaire du ticket. Le robot des arrivées dessine l'image et l'envoie à la
 * fonction serveur `code-discord` (`supabase/functions/code-discord/bienvenue.ts`) avec la clé de service.
 *
 * Aucune raison d'ici ne montre une adresse, une clé, un nom ni un numéro : elles vont au journal, public.
 */
import type { EnvoiDuRobot } from "./marche-robot";

const DELAI_MS = 40_000;

export interface SalutAPoster {
  salon: string;
  joueur: string;
  arrivee: string;
  guichet: string;
  alt: string;
  image: Uint8Array;
}

/** Ce qui se passe avant l'envoi : rien n'est parti, le robot des arrivées peut poster lui-même. */
const AVANT_L_ENVOI: Readonly<Record<string, string>> = {
  serveur: "le serveur du site ne répond pas",
  cle: "la clé de service est refusée",
  salut_illisible: "la fonction n'a pas pu lire le salut",
  pas_de_robot: "le jeton de « Le Gaulois » manque, est refusé, ou Discord ne répond pas",
  pas_de_guichet: "« Le Gaulois » ne trouve pas son guichet dans le salon des tickets (il lui faut « Voir le salon » et « Voir les anciens messages », et un guichet posé par /tickets)",
};

/** `refuse` : rien n'est parti, le secours peut servir. `panne` : on ne sait pas, ne rien renvoyer. */
export async function posterLeSalut(o: { url: string; key: string; fetch: typeof fetch }, s: SalutAPoster): Promise<EnvoiDuRobot> {
  const { image, ...salut } = s;
  const form = new FormData();
  form.append("salut", JSON.stringify(salut));
  form.append("image", new Blob([Buffer.from(image)]), "bienvenue");
  try {
    const r = await o.fetch(`${o.url.replace(/\/$/, "")}/functions/v1/code-discord/bienvenue/annonce`, { method: "POST", redirect: "error", headers: { authorization: `Bearer ${o.key}` }, body: form, signal: AbortSignal.timeout(DELAI_MS) });
    if (r.status === 404 || r.status === 405) return { etat: "refuse", raison: "la fonction code-discord n'est pas encore à jour" };
    // Supabase dit lui-même qu'une fonction ne démarre pas : elle n'a rien pu poster.
    const lu = (await r.json()) as { code?: unknown };
    if (r.status === 503 && lu.code === "BOOT_ERROR") return { etat: "refuse", raison: "la fonction code-discord ne démarre pas" };
    const corps = lu as { ok?: unknown; error?: unknown; statut?: unknown };
    if (corps.ok === true) return { etat: "poste" };
    const avant = AVANT_L_ENVOI[String(corps.error)];
    if (avant) return { etat: "refuse", raison: avant };
    // Discord a répondu non : rien n'est parti.
    const statut = Number(corps.statut);
    if (corps.error === "discord" && statut >= 400 && statut < 500) return { etat: "refuse", raison: `« Le Gaulois » ne peut pas poster dans ce salon (Discord a répondu ${statut})` };
    return { etat: "panne", raison: `réponse ${r.status}` };
  } catch {
    return { etat: "panne", raison: "pas de réponse" };
  }
}
