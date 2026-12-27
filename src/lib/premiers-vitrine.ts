/**
 * Les quatre premiers de la vitrine, en points de rareté, pour le panneau des rôles sur Discord (demande du pilote, 27
 * décembre 2026 : « utiliser des Gaulois existants, le top 4 des meilleurs scores de cosmétiques »).
 *
 * Même chemin que les familiers des cartes (`familiers-joueurs.ts`) : l'étape « Lire les Gaulois des fiches » de la GitHub
 * Action, seule à avoir la clé de service, demande `premiers_de_la_vitrine` au serveur (migration
 * `20261227000500_premiers_de_la_vitrine.sql`), qui ne donne que des membres validés au pseudo public, avec la tenue et le
 * familier qu'ils montrent ; elle les range dans `.cache/premiers-vitrine.json`, hors de Git et de `dist/`, relu par la
 * construction (`roles-gif.ts`). Sans réglage, sans la migration ou en cas de panne, le panneau montre des Gaulois sans nom.
 */
import { readFileSync } from "node:fs";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";
import { lireTenue, type Tenue } from "./gaulois";
import { GAULOIS_TIMEOUT_MS } from "./gaulois-joueurs";

export const NOMBRE_DE_PREMIERS = 4;
/** Écrit par `scripts/lire-gaulois-fiches.ts` avant la construction. Dossier ignoré par Git. */
export const PREMIERS_VITRINE_FILE = ".cache/premiers-vitrine.json";

export interface PremierDeLaVitrine {
  pseudo: string;
  tenue: Tenue;
  /** L'identifiant de son familier, ou `null`. */
  familier: string | null;
}

export type EtatDesPremiers = "lu" | "sans-reglage" | "fonction-absente" | "panne";
export interface LectureDesPremiers {
  premiers: PremierDeLaVitrine[];
  etat: EtatDesPremiers;
}

type Appel = (url: string, key: string) => Promise<unknown>;
const appeler: Appel = async (url, key) => {
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("premiers_de_la_vitrine").abortSignal(AbortSignal.timeout(GAULOIS_TIMEOUT_MS));
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as unknown;
};

const objet = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Les premiers d'une réponse ou du fichier : une tenue illisible est sautée, un familier inconnu ignoré. `null` : illisible. */
export function lirePremiers(valeur: unknown): PremierDeLaVitrine[] | null {
  const liste = objet(valeur)?.["premiers"];
  if (!Array.isArray(liste)) return null;
  return liste
    .flatMap((v: unknown) => {
      const o = objet(v);
      const pseudo = typeof o?.["pseudo"] === "string" ? o["pseudo"].trim() : "";
      const tenue = lireTenue(o?.["tenue"]);
      const familier = typeof o?.["familier"] === "string" ? (familierDe(o["familier"])?.id ?? null) : null;
      return pseudo && tenue ? [{ pseudo, tenue, familier }] : [];
    })
    .slice(0, NOMBRE_DE_PREMIERS);
}

/** Lit les premiers au serveur. Ne lève jamais : l'état dit pourquoi la liste est vide. */
export async function lirePremiersDeLaVitrine(url: string | undefined, key: string | undefined, appel: Appel = appeler): Promise<LectureDesPremiers> {
  if (!url || !key) return { premiers: [], etat: "sans-reglage" };
  try {
    const data = await appel(url, key);
    const premiers = objet(data)?.["ok"] === true ? lirePremiers(data) : null;
    return premiers ? { premiers, etat: "lu" } : { premiers: [], etat: "panne" };
  } catch (e) {
    const code = objet(e)?.["code"];
    return { premiers: [], etat: code === "PGRST202" || code === "42883" ? "fonction-absente" : "panne" };
  }
}

/** La ligne du journal de l'Action : jamais un pseudo ni une clé. */
export function journalDesPremiers({ etat, premiers }: LectureDesPremiers): string {
  if (etat === "lu") return `Panneau des rôles : ${premiers.length} premiers de la vitrine.`;
  const raison = { "sans-reglage": "pas de SUPABASE_URL ou de SUPABASE_SECRET_KEY", "fonction-absente": "premiers_de_la_vitrine est absente (migration 20261227000500 à coller dans Supabase)", panne: "lecture impossible" }[etat];
  return `${etat === "panne" ? "::warning::" : "::notice::"}Panneau des rôles : ${raison}, Gaulois sans nom.`;
}

/** Les premiers gardés pour la construction. Fichier absent ou illisible : aucun. */
export function premiersDuCache(chemin: string = PREMIERS_VITRINE_FILE): PremierDeLaVitrine[] {
  try {
    return lirePremiers(JSON.parse(readFileSync(chemin, "utf8"))) ?? [];
  } catch {
    return [];
  }
}
