/**
 * Le serveur des trois forges et de la fournaise de la machine du forgeron (migration
 * `20261129004200_casino_forges_et_fournaise.sql`), sur le banc PGlite, contre les règles du site
 * (`src/lib/village/casino/machine.ts`) :
 * - les tables et le résultat de chaque forge sur les 10 000 tirages, et la lecture des neuf cases ;
 * - les cases et la fournaise tirées appel pour appel comme le TypeScript : le même hasard, demandé dans le même ordre avec
 *   les mêmes bornes, donne les mêmes cases et la même fournaise (milliers d'appels SQL : `{ timeout: LONG }`) ;
 * - avec le vrai hasard du serveur, des tirages qui montrent leur résultat et des fournaises qui suivent leurs règles ;
 * - le tirage d'un membre : la mise au journal, le gain, la fournaise payée, le mode GOD, les refus avant toute mise, le
 *   tirage d'avant gardé, les droits, l'annonce d'un gros gain que le robot relit ;
 * - le fichier à coller.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-casino-machine";
import { chanceDuCoup, lireReponseDuCasino } from "../../src/lib/casino-discord";
import {
  BRAISES_A_LA_FIN,
  FORGES,
  FORGE_BLANCHE,
  FOURNAISE,
  FOURNAISE_SUR_DIX_MILLE,
  SUR_DIX_MILLE,
  TABLES_DES_FORGES,
  VALEURS_DES_BRAISES,
  casesDeLaForge,
  foisDeLaForge,
  foisDeLaFournaise,
  lireLaFournaise,
  lireLesCases,
  resultatDeLaForge,
  tirerLaFournaise,
} from "../../src/lib/village/casino/machine";
import type { EtatDuCasino, ForgeDeLaMachine, FournaiseDeLaMachine, ResultatDeLaMachine } from "../../src/lib/village/contrat-casino";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";
import { graine } from "./casino-essai";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;
const RESULTATS: ResultatDeLaMachine[] = [-1, 0, 1, 2, 3, 4, 5];
type Cases = [number, number, number][];
type Appel = [borne: number, valeur: number];
let db: PGlite;

const une = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
const json = (v: unknown): string => JSON.stringify(v);

beforeAll(async () => {
  db = await baseDeTest();
  await db.exec(`
    -- Le hasard d'essai : la valeur n° i de public.t_hasard, avec la borne attendue, puis le vrai hasard quand elles manquent.
    -- La place lue se garde dans le réglage t.pos de la session (rien n'est effacé : pas de lignes mortes à parcourir).
    create table public.t_hasard (i integer primary key, n integer not null, v integer not null);
    alter function internal.casino_entier(integer) rename to casino_entier_vrai;
    create function internal.casino_entier(p_n integer) returns integer language plpgsql volatile as $$
    declare
      v_pos integer := coalesce(nullif(current_setting('t.pos', true), ''), '0')::integer + 1;
      v_n integer;
      v_v integer;
    begin
      select h.n, h.v into v_n, v_v from public.t_hasard h where h.i = v_pos;
      if not found then return internal.casino_entier_vrai(p_n); end if;
      perform set_config('t.pos', v_pos::text, false);
      if v_n <> p_n then raise exception 'hasard d''essai n° % : borne % demandée, % attendue', v_pos, p_n, v_n; end if;
      return v_v;
    end $$;
    -- trois rouleaux de trois cases, à plat
    create function public.t_plat(c jsonb) returns integer[] language sql immutable as $$
      select array_agg(s.v::integer order by r.i, s.j)
      from jsonb_array_elements(c) with ordinality r(rouleau, i), jsonb_array_elements_text(r.rouleau) with ordinality s(v, j) $$;
    -- les cases de chaque résultat, puis la fournaise de chaque tirage, l'un après l'autre
    create function public.t_cases(p jsonb) returns jsonb language plpgsql as $$
    declare v_r jsonb := '[]'; v_x jsonb;
    begin
      for v_x in select x from jsonb_array_elements(p) with ordinality t(x, n) order by n loop
        v_r := v_r || jsonb_build_array(internal.casino_forge_cases_json(internal.casino_forge_cases((v_x #>> '{}')::integer)));
      end loop;
      return v_r;
    end $$;
    create function public.t_fournaises(p jsonb) returns jsonb language plpgsql as $$
    declare v_r jsonb := '[]'; v_x jsonb;
    begin
      for v_x in select x from jsonb_array_elements(p) with ordinality t(x, n) order by n loop
        v_r := v_r || jsonb_build_array(internal.casino_forge_fournaise(public.t_plat(v_x)));
      end loop;
      return v_r;
    end $$;
  `);
}, LONG);

/** Le hasard du serveur pour les prochains appels : les valeurs, avec leurs bornes, dans l'ordre ; la place remise à zéro. */
async function pousser(appels: readonly Appel[]): Promise<void> {
  await db.query("delete from public.t_hasard where true");
  await db.query("insert into public.t_hasard (i, n, v) select k::integer, (x ->> 0)::integer, (x ->> 1)::integer from jsonb_array_elements($1::jsonb) with ordinality t(x, k)", [json(appels)]);
  await db.query("select set_config('t.pos', '0', false)");
}
/** Combien de valeurs écrites le serveur a lues. */
const lues = async (): Promise<number> => (await db.query<{ n: number }>("select coalesce(nullif(current_setting('t.pos', true), ''), '0')::integer as n")).rows[0]!.n;

/** Un hasard qui note chaque appel (sa borne et sa valeur) ; ses premières valeurs peuvent être écrites d'avance. */
function noteur(alea: () => number, appels: Appel[], debut: readonly number[] = []): (n: number) => number {
  let i = 0;
  return (n) => {
    const v = i < debut.length ? debut[i]! : Math.floor(alea() * n);
    i++;
    appels.push([n, v]);
    return v;
  };
}

/** Ce que doit rendre le tirage `r` (de 0 à 9 999) dans une forge, et tous les appels au hasard qu'il fait, dans l'ordre. */
function tirageAttendu(forge: ForgeDeLaMachine, mise: number, r: number, alea: () => number, debutDeLaFournaise: readonly number[] = []) {
  const appels: Appel[] = [[SUR_DIX_MILLE, r]];
  const resultat = resultatDeLaForge(r, forge);
  const cases = casesDeLaForge(resultat, noteur(alea, appels));
  const fournaise = resultat === FOURNAISE ? tirerLaFournaise(cases, noteur(alea, appels, debutDeLaFournaise)) : null;
  const rendu = mise * (fournaise ? foisDeLaFournaise(fournaise) : foisDeLaForge(forge, resultat));
  return { appels, resultat, cases, fournaise, rendu };
}

/** Le premier tirage (de 0 à 9 999) qui donne ce résultat dans cette forge. */
const premierTirage = (forge: ForgeDeLaMachine, res: ResultatDeLaMachine): number => {
  for (let r = 0; r < SUR_DIX_MILLE; r++) if (resultatDeLaForge(r, forge) === res) return r;
  throw new Error(`${forge} : pas de ${res}`);
};

describe("les règles du serveur sont celles du TypeScript", () => {
  it("les tables des forges, de la fournaise, et le résultat de chaque forge sur les 10 000 tirages", async () => {
    for (const forge of FORGES) {
      expect(await une("select to_jsonb(internal.casino_forge_fois($1)) as r", [forge])).toEqual(TABLES_DES_FORGES[forge].fois);
      expect(await une("select to_jsonb(internal.casino_forge_sur($1)) as r", [forge])).toEqual(TABLES_DES_FORGES[forge].sur);
      const sql = await une<number[]>("select jsonb_agg(internal.casino_forge_resultat(r, $1) order by r) as r from generate_series(0, 9999) r", [forge]);
      expect(sql).toEqual(Array.from({ length: SUR_DIX_MILLE }, (_, r) => resultatDeLaForge(r, forge)));
    }
    expect(await une("select internal.casino_forge_fois('tiede') is null as r")).toBe(true);
    expect(await une("select internal.casino_fournaise_sur() as r")).toBe(FOURNAISE_SUR_DIX_MILLE);
    expect(await une("select to_jsonb(internal.casino_fournaise_fins()) as r")).toEqual(BRAISES_A_LA_FIN.map(([, n]) => n));
    expect(BRAISES_A_LA_FIN.map(([k]) => k)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(await une("select to_jsonb(internal.casino_fournaise_valeurs()) as r")).toEqual(VALEURS_DES_BRAISES.map(([v]) => v));
    expect(await une("select to_jsonb(internal.casino_fournaise_valeurs_sur()) as r")).toEqual(VALEURS_DES_BRAISES.map(([, n]) => n));
    expect(await une("select internal.casino_forge_blanche() as r")).toBe(FORGE_BLANCHE);
  });

  it("lit les neuf cases comme le TypeScript", async () => {
    const alea = graine(17);
    // des braises une fois sur trois : beaucoup de grilles à trois braises, et toutes sortes de lignes
    const grilles: Cases[] = Array.from({ length: 4000 }, () =>
      [0, 1, 2].map((): [number, number, number] => [0, 1, 2].map(() => (alea() < 0.33 ? 5 : Math.floor(alea() * 5))) as [number, number, number]),
    );
    grilles.push([[0, 5, 1], [2, 5, 3], [1, 5, 0]], [[5, 3, 5], [2, 3, 0], [5, 3, 1]], [[5, 4, 5], [2, 1, 0], [1, 2, 0]], [[4, 4, 4], [4, 4, 4], [4, 4, 4]]);
    for (let s = 0; s < 4; s++) grilles.push([[1, s, 2], [5, s, 0], [3, s, 5]]);
    const sql = await une<(number | null)[]>("select jsonb_agg(internal.casino_forge_lire(public.t_plat(c)) order by n) as r from jsonb_array_elements($1::jsonb) with ordinality t(c, n)", [json(grilles)]);
    expect(sql).toEqual(grilles.map((g) => lireLesCases(g)));
    expect(new Set(sql).size).toBe(8); // -1 à 5 et null : tous vus
  });

  it("tire les cases de chaque résultat appel pour appel comme le TypeScript", { timeout: LONG }, async () => {
    const alea = graine(23);
    const appels: Appel[] = [];
    const resultats = Array.from({ length: 2100 }, (_, i) => RESULTATS[i % RESULTATS.length]!);
    const attendues = resultats.map((r) => casesDeLaForge(r, noteur(alea, appels)));
    await pousser(appels);
    expect(await une("select public.t_cases($1::jsonb) as r", [json(resultats)])).toEqual(attendues);
    expect(await lues()).toBe(appels.length);
  });

  it("tire chaque fournaise appel pour appel comme le TypeScript, et la paie de même", { timeout: LONG }, async () => {
    const alea = graine(31);
    const h = (n: number) => Math.floor(alea() * n);
    const appels: Appel[] = [];
    const cases = Array.from({ length: 2000 }, () => casesDeLaForge(FOURNAISE, h));
    const attendues = cases.map((c) => tirerLaFournaise(c, noteur(alea, appels)));
    expect(attendues.some((f) => f.blanche)).toBe(true);
    await pousser(appels);
    const sql = await une<FournaiseDeLaMachine[]>("select public.t_fournaises($1::jsonb) as r", [json(cases)]);
    expect(sql).toEqual(attendues);
    expect(await lues()).toBe(appels.length);
    const fois = await une<number[]>("select jsonb_agg(internal.casino_fournaise_fois(f) order by n) as r from jsonb_array_elements($1::jsonb) with ordinality t(f, n)", [json(sql)]);
    expect(fois).toEqual(attendues.map(foisDeLaFournaise));
  });

  it("avec le vrai hasard : chaque tirage montre son résultat, chaque fournaise suit ses règles", { timeout: LONG }, async () => {
    await pousser([]);
    for (const r of RESULTATS) {
      const toutes = await une<Cases[]>("select jsonb_agg(internal.casino_forge_cases_json(internal.casino_forge_cases($1))) as r from generate_series(1, 200)", [r]);
      expect(toutes.every((c) => lireLesCases(c) === r), `${r}`).toBe(true);
    }
    const tirages = await une<{ c: Cases; f: FournaiseDeLaMachine }[]>(
      "select jsonb_agg(jsonb_build_object('c', internal.casino_forge_cases_json(c), 'f', internal.casino_forge_fournaise(c))) as r from (select internal.casino_forge_cases(5) as c from generate_series(1, 400)) t",
    );
    expect(tirages).toHaveLength(400);
    for (const { c, f } of tirages) expect(lireLaFournaise(c, f)).toEqual(f);
  });
});

/* ---------- Le tirage d'un membre ---------- */

async function joueur(stateres: number): Promise<string> {
  const uid = await nouveauMembre(db);
  if (stateres > 0) await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, stateres]);
  return uid;
}
const comme = <T>(uid: string, requete: string, params: unknown[] = []): Promise<T> => commeMembre<T>(db, uid, requete, params);
const solde = async (uid: string): Promise<number> => (await db.query<{ s: number }>("select coalesce((select solde from internal.stateres_soldes where user_id = $1), 0)::int as s", [uid])).rows[0]!.s;
const journal = async (uid: string) =>
  (await db.query<{ nature: string; montant: number; ref: string }>("select nature, montant, ref from internal.stateres_mouvements where user_id = $1 and nature ~ 'casino' order by id", [uid])).rows;
const parties = async (uid: string) => (await db.query<{ n: number }>("select count(*)::int as n from internal.casino_parties where user_id = $1", [uid])).rows[0]!.n;

interface CoupRendu {
  ok: boolean;
  partie: number;
  jeu: string;
  mise: number;
  rendu: number;
  god: boolean;
  solde_apres: number;
  resultat: ResultatDeLaMachine;
  forge?: ForgeDeLaMachine;
  cases: Cases;
  fournaise?: FournaiseDeLaMachine | null;
}

describe("le tirage d'un membre", () => {
  it("tire dans chaque forge chaque résultat comme le TypeScript, prend la mise au journal et rend le gain", { timeout: LONG }, async () => {
    const uid = await joueur(400_000);
    const alea = graine(41);
    let attenduDuSolde = 400_000;
    for (const forge of FORGES)
      for (const res of RESULTATS) {
        // le plus gros gain de chaque forge à 200 : 250 fois la mise de l'ardente, 50 000, la contrainte tout juste
        const mise = res === 0 || res === FOURNAISE ? 200 : 30;
        const t = tirageAttendu(forge, mise, premierTirage(forge, res), alea);
        await pousser(t.appels);
        const coup = await comme<CoupRendu>(uid, "select public.jouer_machine($1, $2) as r", [mise, forge]);
        expect(coup, `${forge} ${res}`).toMatchObject({ ok: true, jeu: "machine", mise, rendu: t.rendu, god: false, resultat: res, forge, cases: t.cases, fournaise: t.fournaise });
        expect(await lues(), `${forge} ${res}`).toBe(t.appels.length);
        attenduDuSolde += t.rendu - mise;
        expect(coup.solde_apres).toBe(attenduDuSolde);
        expect((await journal(uid)).filter((l) => l.ref === `casino/${coup.partie}`).map((l) => [l.nature, l.montant])).toEqual(
          t.rendu > 0 ? [["casino_mise", -mise], ["casino_gain", t.rendu]] : [["casino_mise", -mise]],
        );
      }
    expect(await solde(uid)).toBe(attenduDuSolde);
    // la forge blanche au plus haut : neuf braises de 20 fois et 50 de plus, 230 fois 200
    const t = tirageAttendu("vive", 200, premierTirage("vive", FOURNAISE), alea, [99, 99, 99, 99, 99, 99, 99, 99, 99, 99]);
    expect(t.fournaise).toMatchObject({ blanche: true });
    expect(t.rendu).toBe(46_000);
    await pousser(t.appels);
    expect(await comme(uid, "select public.jouer_machine(200, 'vive') as r")).toMatchObject({ ok: true, rendu: 46_000, fournaise: t.fournaise });
    // « Vos dernières parties » : la forge et la fournaise restent dans le résumé, les cases non
    const e = await comme<EtatDuCasino>(uid, "select public.get_casino() as r");
    expect(e.parties[0]!.resume).toEqual({ jeu: "machine", resultat: FOURNAISE, forge: "vive", fournaise: t.fournaise });
    expect(e.parties[1]!.resume).toMatchObject({ jeu: "machine", resultat: FOURNAISE, forge: "ardente" });
    expect(e.parties[2]!.resume).toEqual({ jeu: "machine", resultat: 4, forge: "ardente", fournaise: null });
  });

  it("joue sans mise ni gain pendant un essai du mode GOD", async () => {
    const uid = await joueur(500);
    await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}'::jsonb)", [uid]);
    const t = tirageAttendu("ardente", 200, premierTirage("ardente", 0), graine(3));
    await pousser(t.appels);
    expect(await comme(uid, "select public.jouer_machine(200, 'ardente') as r")).toMatchObject({ ok: true, god: true, rendu: 50_000, solde_apres: 500 });
    expect(await journal(uid)).toEqual([]);
    expect(await solde(uid)).toBe(500);
  });

  it("refuse une forge inconnue et une mise mal faite avant toute mise et tout tirage, et garde le tirage d'avant", async () => {
    const uid = await joueur(100);
    await pousser([]);
    const refus = async (sql: string, params: unknown[] = []): Promise<string> => (await comme<{ ok: boolean; error: string }>(uid, sql, params)).error;
    for (const forge of ["tiede", "", "Vive", "ardente ", null]) expect(await refus("select public.jouer_machine(50, $1) as r", [forge]), String(forge)).toBe("pari_invalide");
    expect(await refus("select public.jouer_machine(0, 'vive') as r")).toBe("pari_invalide");
    expect(await refus("select public.jouer_machine(15, 'vive') as r")).toBe("pari_invalide");
    expect(await refus("select public.jouer_machine(210, 'douce') as r")).toBe("mise_trop_haute");
    expect(await refus("select public.jouer_machine(110, 'douce') as r")).toBe("solde_insuffisant");
    expect(await parties(uid)).toBe(0);
    expect(await journal(uid)).toEqual([]);
    expect(await solde(uid)).toBe(100);
    // l'appel d'avant, sans forge, tire toujours sur la table d'avant (le tirage 5 sur 1 000 : trois torques, 20 fois)
    await pousser([[1000, 5]]);
    const avant = await comme<CoupRendu>(uid, "select public.jouer_machine(10) as r");
    expect(avant).toMatchObject({ ok: true, resultat: 1, rendu: 200, mise: 10 });
    expect(avant).not.toHaveProperty("forge");
    expect(avant.cases.flat().every((s) => s <= 4)).toBe(true);
  });

  it("n'ouvre le tirage qu'aux comptes connectés, et ses règles à personne", async () => {
    const droit = async (role: string, f: string): Promise<boolean> => (await db.query<{ x: boolean }>(`select has_function_privilege('${role}', '${f}', 'execute') as x`)).rows[0]!.x;
    expect(await droit("authenticated", "public.jouer_machine(integer, text)")).toBe(true);
    expect(await droit("anon", "public.jouer_machine(integer, text)")).toBe(false);
    expect(await droit("authenticated", "public.jouer_machine(integer)")).toBe(true);
    for (const f of ["internal.casino_forge_cases(integer)", "internal.casino_forge_fournaise(integer[])", "internal.casino_forge(text)", "internal.casino_forge_resultat(integer, text)"])
      for (const role of ["anon", "authenticated"]) expect(await droit(role, f), `${role} ${f}`).toBe(false);
    const sans = await nouveauMembre(db, { gaulois: false });
    expect(await comme(sans, "select public.jouer_machine(10, 'vive') as r")).toMatchObject({ ok: false, error: "no_gaulois" });
  });

  it("met un gros gain de la fournaise dans la file de Discord, et le robot le relit avec sa chance, 1 sur 100", async () => {
    await db.query("insert into internal.casino_annonces (partie) select id from internal.casino_parties on conflict do nothing");
    const uid = await joueur(1000);
    const t = tirageAttendu("douce", 100, premierTirage("douce", FOURNAISE), graine(5), [0, 99, 99, 99]);
    // trois braises de 20 fois : 6 000 rendus, 5 900 gagnés
    expect(t.rendu).toBe(6000);
    await pousser(t.appels);
    const coup = await comme<CoupRendu>(uid, "select public.jouer_machine(100, 'douce') as r");
    const file = await une<unknown>("select public.casino_annonces_a_envoyer() as r");
    const lu = lireReponseDuCasino(file)!;
    expect(lu.illisibles).toEqual([]);
    const g = lu.gains.find((x) => x.id === coup.partie)!;
    expect(g.tirage).toMatchObject({ jeu: "machine", resultat: FOURNAISE, forge: "douce", fournaise: t.fournaise });
    expect(chanceDuCoup(g)).toEqual({ sur: 1, parmi: 100 });
  });
});

/* ---------- Le fichier à coller ---------- */

describe("le fichier à coller", () => {
  const SIGNATURES = [
    "internal.casino_forge_fois(text)",
    "internal.casino_forge_sur(text)",
    "internal.casino_fournaise_sur()",
    "internal.casino_fournaise_fins()",
    "internal.casino_fournaise_valeurs()",
    "internal.casino_fournaise_valeurs_sur()",
    "internal.casino_forge_blanche()",
    "internal.casino_forge(text)",
    "internal.casino_forge_resultat(integer, text)",
    "internal.casino_forge_ligne(integer[])",
    "internal.casino_forge_lire(integer[])",
    "internal.casino_forge_cases(integer)",
    "internal.casino_forge_cases_json(integer[])",
    "internal.casino_forge_selon(integer[])",
    "internal.casino_forge_fournaise(integer[])",
    "internal.casino_fournaise_fois(jsonb)",
    "public.jouer_machine(integer, text)",
  ];

  it("s'installe sur le casino déjà collé sans rien remplacer, se recolle sans rien changer, et le dit", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: [MIGRATION] });
    const existe = async (f: string): Promise<boolean> => (await base.query<{ t: string | null }>("select to_regprocedure($1)::text as t", [f])).rows[0]!.t !== null;
    const avant = async (): Promise<string> => (await base.query<{ d: string }>("select pg_get_functiondef('public.jouer_machine(integer)'::regprocedure) as d")).rows[0]!.d;
    for (const f of SIGNATURES) expect(await existe(f), f).toBe(false);
    const tirageDAvant = await avant();
    const controle = async (): Promise<string> => {
      const r = await base.exec(texteAColler());
      return (r.at(-1)!.rows[0] as { controle: string }).controle;
    };
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    for (const f of SIGNATURES) expect(await existe(f), f).toBe(true);
    expect(await avant()).toBe(tirageDAvant);
    expect((await base.query<{ n: number }>("select count(*)::int as n from supabase_migrations.schema_migrations where version = '20261129004200'")).rows[0]!.n).toBe(1);
    await base.close();
  });

  it("ne fait qu'ajouter des fonctions, et s'arrête sans rien changer quand le casino n'est pas installé", { timeout: LONG }, async () => {
    const sql = texteAColler().split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n");
    const migration = sql.slice(sql.indexOf("create or replace function"), sql.indexOf("insert into supabase_migrations"));
    expect(migration).not.toMatch(/\b(delete|update|insert|drop|truncate|alter)\b/i);
    expect([...migration.matchAll(/create or replace function ([a-z_]+\.[a-z0-9_]+)\(/g)].map((m) => m[1])).toHaveLength(SIGNATURES.length);
    const sansCasino = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261123000100_casino_des_gaulois.sql") });
    await expect(sansCasino.exec(texteAColler())).rejects.toThrow(/pas installé/);
    await sansCasino.exec("rollback");
    expect((await sansCasino.query<{ t: string | null }>("select to_regprocedure('internal.casino_forge_fois(text)')::text as t")).rows[0]!.t).toBeNull();
    await sansCasino.close();
  });
});
