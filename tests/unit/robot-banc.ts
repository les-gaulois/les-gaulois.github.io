import type { PGlite } from "@electric-sql/pglite";
import type { Deps, DiscordCall } from "../../supabase/functions/code-discord/index";

/**
 * Le banc des salons refaits (`supabase/functions/code-discord/reponses.ts`) : un faux Discord qui note tout ce qu'on lui
 * demande et rend des numéros, et les vraies fonctions SQL sur le Postgres du banc (`banc-pglite.ts`). Sans
 * `paysage`, les messages partent sans image : les dessins ont leurs propres tests (`atelier-images.test.ts`).
 */
export const SERVEUR = "100000000000000001";
export const ROBOT = "100000000000000777";
export const numero = (n: number): string => String(300000000000000000n + BigInt(n));

type Loose = Record<string, unknown>;
export type Rpc = (nom: string, args: Loose) => Promise<Loose | null>;

/** Les fonctions de `public` par leur nom, comme la clé de service les appelle. Les listes de textes restent des listes. */
export const rpcDe =
  (db: PGlite): Rpc =>
  async (nom, args) => {
    const cles = Object.keys(args);
    const types = new Map(
      (await db.query<{ nom: string; type: string }>("select unnest(p.proargnames) as nom, format_type(unnest(p.proargtypes), null) as type from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1", [nom])).rows.map((l) => [l.nom, l.type]),
    );
    const valeurs = cles.map((c) => (types.get(c) === "jsonb" && args[c] !== null ? JSON.stringify(args[c]) : args[c]));
    return (await db.query<{ r: Loose }>(`select public.${nom}(${cles.map((c, i) => `${c} => $${i + 1}`).join(", ")}) as r`, valeurs)).rows[0]!.r;
  };

export interface Appel {
  methode: string;
  chemin: string;
  body: Loose;
  fichiers: string[];
}

interface Options {
  /** L'heure du banc ; `avancer` la change. */
  maintenant?: number;
  /** Ce que Discord rend à un appel, ou rien pour la réponse ordinaire (200 et un numéro). */
  discord?: (methode: string, chemin: string, body: Loose) => { status: number; body?: unknown } | undefined;
}

export function banc(rpc: Rpc, options: Options = {}) {
  let maintenant = options.maintenant ?? Math.floor(Date.now() / 1000);
  let suivant = 5000;
  const appels: Appel[] = [];
  const reponses: Appel[] = [];
  const journal: string[] = [];
  const taches: Promise<unknown>[] = [];
  const noter = (ou: Appel[], methode: string, chemin: string, call: DiscordCall = {}): Loose => {
    const body = structuredClone((call.body ?? {}) as Loose);
    ou.push({ methode, chemin, body, fichiers: (call.files ?? []).map((f) => f.name) });
    return body;
  };
  const deps = {
    guildId: SERVEUR,
    botId: ROBOT,
    serviceReady: true,
    projectUrl: "https://abcdefghijklmnopqrst.supabase.co",
    nowSeconds: () => maintenant,
    randomBytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)),
    rpc,
    commandes: async () => null,
    cleDeService: async (cle: string) => cle === "cle-de-service",
    discord: async (methode: string, chemin: string, call?: DiscordCall) => {
      const body = noter(appels, methode, chemin, call);
      const voulu = options.discord?.(methode, chemin, body);
      if (voulu) return { status: voulu.status, body: voulu.body ?? null };
      return { status: methode === "DELETE" ? 204 : 200, body: methode === "GET" ? {} : { ...body, id: numero(suivant++) } };
    },
    webhook: async (methode: string, chemin: string, call?: DiscordCall) => (noter(reponses, methode, chemin, call), { status: 200, body: { id: numero(suivant++) } }),
    background: (t: Promise<unknown>) => void taches.push(t),
    sleep: async () => undefined,
    log: (l: string) => void journal.push(l),
  } as unknown as Deps;
  return {
    deps,
    /** Les appels à l'API de Discord avec le jeton du robot, et les réponses aux clics. */
    appels,
    reponses,
    journal,
    avancer: (secondes: number) => (maintenant += secondes),
    maintenant: () => maintenant,
    fini: async () => {
      while (taches.length > 0) await Promise.all(taches.splice(0));
    },
    /** La dernière réponse reçue par qui a cliqué, en texte : phrases, noms des boutons, numéros. */
    derniere: () => JSON.stringify(reponses.at(-1)?.body ?? null),
  };
}

/** Un clic sur un bouton (`type` 3), un menu (`valeurs`) ou une fenêtre remplie (`champs`, `type` 5). */
export function clic(joueur: string, customId: string, o: { nom?: string; roles?: string[]; droits?: bigint; valeurs?: string[]; champs?: Record<string, string | string[]>; salon?: string; message?: string; enPrive?: boolean; cle?: string } = {}): Loose {
  const user = { id: joueur, username: o.nom ?? "jod", global_name: o.nom ?? "Jod" };
  const champs = Object.entries(o.champs ?? {}).map(([id, v]) => ({ type: 18, component: { type: Array.isArray(v) ? 3 : 4, custom_id: id, ...(Array.isArray(v) ? { values: v } : { value: v }) } }));
  return {
    type: o.champs ? 5 : 3,
    id: o.cle ?? numero(Math.floor(Math.random() * 1e9) + 1e6),
    application_id: ROBOT,
    token: "jeton",
    channel_id: o.salon ?? numero(1),
    ...(o.enPrive ? { user } : { guild_id: SERVEUR, member: { user, roles: o.roles ?? [], permissions: String(o.droits ?? 0n) } }),
    ...(o.message ? { message: { id: o.message } } : {}),
    data: { custom_id: customId, ...(o.valeurs ? { values: o.valeurs } : {}), ...(o.champs ? { components: champs } : {}) },
  };
}
