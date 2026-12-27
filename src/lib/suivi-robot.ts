/**
 * Les dossiers du suivi des joueurs, confiés au robot « Le Gaulois » : un simple lien de salon ne porte pas de boutons. La GitHub
 * Action dessine l'image et l'envoie à la fonction serveur `code-discord`, avec la clé de service
 * (`supabase/functions/code-discord/suivi.ts`). Les questions à la base passent par ses fonctions SQL, avec la même clé.
 *
 * Aucune erreur d'ici ne montre un lien, une clé, un nom ni un identifiant de joueur : le journal de l'Action est public.
 */
import { z } from "zod";
import type { Sorte } from "./suivi-joueurs";

const DELAI_MS = 30_000;

export interface DossierAPoster {
  joueur: string;
  nom: string;
  sorte: Sorte;
  /** Le total des 30 jours, en centièmes de point. */
  points: number;
  parties: number;
  alt: string;
}

/** `poste` : c'est fait. `deja` : ce joueur a déjà son dossier. `refuse` : rien n'est parti ; le suivant réessaiera. */
export type EnvoiDuDossier = { etat: "poste" | "deja" } | { etat: "refuse"; raison: string };

const ARegarder = z.object({ ok: z.literal(true), joueurs: z.array(z.object({ joueur: z.string(), apres: z.string().nullable() })) });
const Bilans = z.object({ ok: z.literal(true), dossiers: z.array(z.object({ id: z.number().int(), joueur: z.string(), depuis: z.string() })) });
export type BilanAFaire = z.output<typeof Bilans>["dossiers"][number];

export interface RobotDuSuivi {
  /** Parmi ces joueurs, ceux dont un dossier peut s'ouvrir, et l'heure avant laquelle rien ne compte. `null` : la base ne répond pas, ou sa migration manque. */
  aRegarder: (joueurs: readonly string[]) => Promise<ReadonlyMap<string, string | null> | null>;
  poster: (dossier: DossierAPoster, png: Uint8Array) => Promise<EnvoiDuDossier>;
  bilansAFaire: () => Promise<BilanAFaire[]>;
  noterBilan: (id: number, parties: number, points: number) => Promise<boolean>;
}

export function robotDuSuivi(o: { url: string; key: string; salon: string; fetch: typeof fetch }): RobotDuSuivi {
  const racine = o.url.replace(/\/$/, "");
  const porte = `${racine}/functions/v1/code-discord/suivi`;
  const autorisation = { authorization: `Bearer ${o.key}` };
  const sql = async <S extends z.ZodType>(nom: string, args: unknown, forme: S): Promise<z.output<S> | null> => {
    try {
      const r = await o.fetch(`${racine}/rest/v1/rpc/${nom}`, { method: "POST", redirect: "error", headers: { ...autorisation, apikey: o.key, "content-type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(DELAI_MS) });
      return r.ok ? forme.parse(await r.json()) : null;
    } catch {
      return null;
    }
  };
  return {
    async aRegarder(joueurs) {
      const lu = await sql("suivi_a_regarder", { p_joueurs: joueurs }, ARegarder);
      return lu && new Map(lu.joueurs.map((j) => [j.joueur, j.apres]));
    },
    async poster(dossier, png) {
      const form = new FormData();
      form.append("dossier", JSON.stringify({ ...dossier, salon: o.salon }));
      form.append("image", new Blob([Buffer.from(png)], { type: "image/png" }), "dossier.png");
      try {
        const r = await o.fetch(`${porte}/dossier`, { method: "POST", redirect: "error", headers: autorisation, body: form, signal: AbortSignal.timeout(DELAI_MS) });
        if ([401, 404, 405].includes(r.status)) return { etat: "refuse", raison: "la fonction code-discord n'est pas encore à jour" };
        const corps = (await r.json()) as { ok?: unknown; deja?: unknown; error?: unknown; statut?: unknown };
        if (corps.ok === true) return { etat: corps.deja === true ? "deja" : "poste" };
        if (corps.error === "pas_de_robot") return { etat: "refuse", raison: "la fonction code-discord n'a pas le jeton du robot" };
        if (corps.error === "discord" && [401, 403, 404].includes(Number(corps.statut))) return { etat: "refuse", raison: `« Le Gaulois » ne peut pas écrire dans le salon du suivi (Discord a répondu ${Number(corps.statut)}) : il lui faut « Voir le salon », « Envoyer des messages », « Joindre des fichiers » et « Voir les anciens messages »` };
        return { etat: "refuse", raison: `réponse ${r.status}` };
      } catch {
        return { etat: "refuse", raison: "pas de réponse" };
      }
    },
    async bilansAFaire() {
      return (await sql("suivi_bilans_a_faire", {}, Bilans))?.dossiers ?? [];
    },
    async noterBilan(id, parties, points) {
      try {
        const r = await o.fetch(`${porte}/bilan`, { method: "POST", redirect: "error", headers: { ...autorisation, "content-type": "application/json" }, body: JSON.stringify({ id, parties, points }), signal: AbortSignal.timeout(DELAI_MS) });
        return r.ok && ((await r.json()) as { ok?: unknown }).ok === true;
      } catch {
        return false;
      }
    },
  };
}
