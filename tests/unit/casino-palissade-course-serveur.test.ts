/**
 * La palissade ardente et la course à plusieurs couloirs au serveur (migration
 * 20261129004100_casino_palissade_ardente_course_paris), sur le banc PGlite (toutes les migrations du dépôt) :
 * - le SQL rend exactement ce que disent les règles du site (src/lib/village/casino/), sur toutes les issues ;
 * - des coups entiers joués par les fonctions des membres, avec un hasard d'essai, rejoués à côté par le TypeScript ;
 * - les règles d'argent : la mise au journal avant le tirage, le gain après, les refus avant le tirage sans rien prendre,
 *   le mode GOD, les appels d'avant toujours là, les droits, et le fichier que colle le pilote.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-casino-palissade-course";
import { COULOIRS, couloirPour, payerLaCourse } from "../../src/lib/village/casino/course";
import { DIXIEMES_PAR_TABLE, coupeDe, renduDeLaCoupe } from "../../src/lib/village/casino/palissade";
import { PARIS_DE_LA_COURSE, TABLES_DE_LA_PALISSADE, type EtatDuCasino } from "../../src/lib/village/contrat-casino";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";
import { graine } from "./casino-essai";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;
const CASINO = "20261123000100_casino_des_gaulois.sql";
let db: PGlite;

const lignes = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
const une = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await lignes<{ r: T }>(sql, params))[0]!.r;
const json = (v: unknown): string => JSON.stringify(v);

beforeAll(async () => {
  db = await baseDeTest();
  await db.exec(`
    create function public.t_ents(j jsonb) returns integer[] language sql immutable as $$
      select coalesce(array_agg(v::integer order by n), '{}') from jsonb_array_elements_text(j) with ordinality t(v, n) $$;
    -- Le hasard d'essai : les valeurs de public.t_hasard, dans l'ordre, puis le vrai hasard du serveur quand elles manquent.
    create table public.t_hasard (i bigserial primary key, v integer not null);
    alter function internal.casino_entier(integer) rename to casino_entier_vrai;
    create function internal.casino_entier(p_n integer) returns integer language plpgsql volatile as $$
    declare v_i bigint; v_v integer;
    begin
      select h.i, h.v into v_i, v_v from public.t_hasard h order by h.i limit 1;
      if v_i is null then return internal.casino_entier_vrai(p_n); end if;
      delete from public.t_hasard where i = v_i;
      if v_v < 0 or v_v >= p_n then raise exception 'hasard d''essai % hors de 0 à %', v_v, p_n - 1; end if;
      return v_v;
    end $$;
  `);
}, LONG);
afterAll(async () => {
  await db?.close();
});

const pousser = async (valeurs: readonly number[]): Promise<void> => {
  await db.query("insert into public.t_hasard (v) select unnest(public.t_ents($1::jsonb))", [json(valeurs)]);
};
const viderLeHasard = async (): Promise<void> => {
  await db.query("delete from public.t_hasard where true");
};
const hasardQuiReste = async (): Promise<number> => (await lignes<{ n: number }>("select count(*)::int as n from public.t_hasard"))[0]!.n;

/** Un membre validé avec son Gaulois et `stateres` statères. */
async function joueur(stateres = 100_000): Promise<string> {
  await viderLeHasard();
  const uid = await nouveauMembre(db);
  if (stateres > 0) await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, stateres]);
  return uid;
}
const comme = <T>(uid: string, requete: string, params: unknown[] = []): Promise<T> => commeMembre<T>(db, uid, requete, params);
const solde = async (uid: string): Promise<number> => (await lignes<{ s: number }>("select coalesce((select solde from internal.stateres_soldes where user_id = $1), 0)::int as s", [uid]))[0]!.s;
const journal = (uid: string) =>
  lignes<{ nature: string; montant: number; ref: string }>("select nature, montant, ref from internal.stateres_mouvements where user_id = $1 and nature ~ 'casino' order by id", [uid]);
const parties = (uid: string) => lignes<{ id: number; mise: number; rendu: number }>("select id::int, mise, rendu from internal.casino_parties where user_id = $1 order by id", [uid]);

/** Une table de paris de la course au hasard : un à six couloirs, 200 au plus en tout, en multiples de 10. */
function parisAuHasard(alea: () => number): Record<string, number> {
  const paris: Record<string, number> = {};
  let reste = 200;
  for (const id of PARIS_DE_LA_COURSE)
    if (alea() < 0.55 && reste >= 10) {
      const m = 10 * (1 + Math.floor(alea() * Math.min(8, reste / 10)));
      paris[id] = m;
      reste -= m;
    }
  if (!Object.keys(paris).length) paris[PARIS_DE_LA_COURSE[Math.floor(alea() * 6)]!] = 10 * (1 + Math.floor(alea() * 20));
  return paris;
}

/* ---------- Les règles ---------- */

describe("les règles du serveur sont celles du TypeScript", () => {
  it("la palissade : ce que rend chaque coupe des deux tables, et rien pour une table inconnue", async () => {
    for (const table of TABLES_DE_LA_PALISSADE) expect(await une("select to_jsonb(internal.casino_palissade_table($1)) as r", [table]), table).toEqual([...DIXIEMES_PAR_TABLE[table]]);
    expect(await une("select to_jsonb(internal.casino_palissade_dixiemes()) as r")).toEqual([...DIXIEMES_PAR_TABLE.sage]);
    for (const autre of ["", "Ardente", "brulante", null]) expect(await une("select internal.casino_palissade_table($1) as r", [autre]), String(autre)).toBeNull();
  });

  it("la course : les six paris, et le paiement de 3 000 tables au hasard sur les six gagnants", { timeout: LONG }, async () => {
    expect(await une("select to_jsonb(internal.casino_course_paris()) as r")).toEqual([...PARIS_DE_LA_COURSE]);
    const alea = graine(20261129);
    const cas = Array.from({ length: 3000 }, (_, i) => ({ paris: parisAuHasard(alea), g: i % 6 }));
    const sql = await une<{ total: number; par_pari: Record<string, number> }[]>(
      "select jsonb_agg(internal.casino_course_rendu(c -> 'paris', (c ->> 'g')::int) order by i) as r from jsonb_array_elements($1::jsonb) with ordinality t (c, i)", [json(cas)]);
    cas.forEach((c, i) => {
      const ts = payerLaCourse(c.paris, c.g);
      expect(sql[i], json(c)).toEqual({ total: ts.total, par_pari: ts.parPari });
    });
  });
});

/* ---------- Les coups des membres ---------- */

describe("la palissade des membres", () => {
  it("joue les 256 chemins à chaque table comme le TypeScript : la coupe, le rendu, le journal et la bourse", { timeout: LONG }, async () => {
    const uid = await joueur();
    let attendu = 100_000;
    for (const table of TABLES_DE_LA_PALISSADE)
      for (let n = 0; n < 256; n++) {
        const chemin = Array.from({ length: 8 }, (_, r) => (n >> r) & 1);
        const mise = 10 * (1 + (n % 20));
        await pousser(chemin);
        const r = await comme<Record<string, unknown>>(uid, "select public.jouer_palissade($1, $2) as r", [mise, table]);
        const rendu = renduDeLaCoupe(mise, coupeDe(chemin), table);
        attendu += rendu - mise;
        expect(r, `${table} ${n}`).toMatchObject({ ok: true, jeu: "palissade", table, chemin, coupe: coupeDe(chemin), mise, rendu, god: false, solde_apres: attendu, reste_du_jour: null });
        expect(r).not.toHaveProperty("solde");
      }
    expect(await solde(uid)).toBe(attendu);
    const p = await parties(uid);
    expect(p).toHaveLength(512);
    const j = await journal(uid);
    for (const x of p) expect(j.filter((l) => l.ref === `casino/${x.id}`).map((l) => [l.nature, l.montant])).toEqual(x.rendu > 0 ? [["casino_mise", -x.mise], ["casino_gain", x.rendu]] : [["casino_mise", -x.mise]]);
    // Les paris gardés disent la table ; les dernières parties la rendent à l'écran, sans le chemin.
    expect(await une("select paris as r from internal.casino_parties where user_id = $1 order by id desc limit 1", [uid])).toEqual({ mise: 160, table: "ardente" });
    const e = await comme<EtatDuCasino>(uid, "select public.get_casino() as r");
    expect(e.parties[0]!.resume).toEqual({ jeu: "palissade", table: "ardente", coupe: 8 });
  });

  it("garde l'appel d'avant, qui joue la table sage", async () => {
    const uid = await joueur(1000);
    await pousser([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(await comme(uid, "select public.jouer_palissade(10) as r")).toMatchObject({ ok: true, coupe: 8, mise: 10, rendu: 190 });
    await pousser([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(await comme(uid, "select public.jouer_palissade(10, 'sage') as r")).toMatchObject({ ok: true, table: "sage", coupe: 8, rendu: 190 });
    await pousser([0, 1, 0, 1, 0, 1, 0, 1]);
    expect(await comme(uid, "select public.jouer_palissade(200, 'ardente') as r")).toMatchObject({ ok: true, table: "ardente", coupe: 4, rendu: 0 });
    expect(await solde(uid)).toBe(1000 - 10 + 190 - 10 + 190 - 200);
  });

  it("refuse avant le tirage, sans rien prendre ni tirer : table inconnue, mise mal formée ou trop haute, bourse trop petite", async () => {
    const uid = await joueur(100);
    await pousser([1, 1, 1, 1, 1, 1, 1, 1]);
    const refus = async (requete: string, params: unknown[]) => (await comme<{ ok: boolean; error: string }>(uid, requete, params)).error;
    expect(await refus("select public.jouer_palissade($1, $2) as r", [10, "brulante"])).toBe("pari_invalide");
    expect(await refus("select public.jouer_palissade($1, $2) as r", [10, null])).toBe("pari_invalide");
    expect(await refus("select public.jouer_palissade($1, $2) as r", [15, "ardente"])).toBe("pari_invalide");
    expect(await refus("select public.jouer_palissade($1, $2) as r", [250, "ardente"])).toBe("mise_trop_haute");
    expect(await refus("select public.jouer_palissade($1, $2) as r", [110, "ardente"])).toBe("solde_insuffisant");
    expect(await hasardQuiReste()).toBe(8);
    expect(await journal(uid)).toEqual([]);
    expect(await parties(uid)).toEqual([]);
    expect(await solde(uid)).toBe(100);
  });
});

describe("la course des membres", () => {
  it("joue des tables de paris au hasard sur les 24 tirages comme le TypeScript : le gagnant, chaque pari, le journal", { timeout: LONG }, async () => {
    const uid = await joueur();
    const alea = graine(2911);
    let attendu = 100_000;
    for (let i = 0; i < 24 * 15; i++) {
      const n = i % 24;
      const paris = parisAuHasard(alea);
      const mise = Object.values(paris).reduce((a, b) => a + b, 0);
      const gagnant = couloirPour(n);
      const ts = payerLaCourse(paris, gagnant);
      await pousser([n]);
      const r = await comme<Record<string, unknown>>(uid, "select public.jouer_course($1::jsonb) as r", [json(paris)]);
      attendu += ts.total - mise;
      expect(r, json({ n, paris })).toMatchObject({ ok: true, jeu: "course", gagnant, mise, rendu: ts.total, par_pari: ts.parPari, god: false, solde_apres: attendu, reste_du_jour: null });
      expect(r).not.toHaveProperty("couloir");
    }
    expect(await solde(uid)).toBe(attendu);
    const j = await journal(uid);
    for (const x of await parties(uid)) expect(j.filter((l) => l.ref === `casino/${x.id}`).map((l) => [l.nature, l.montant])).toEqual(x.rendu > 0 ? [["casino_mise", -x.mise], ["casino_gain", x.rendu]] : [["casino_mise", -x.mise]]);
    // Les dernières parties : le gagnant, sans les paiements.
    const e = await comme<EtatDuCasino>(uid, "select public.get_casino() as r");
    expect(Object.keys(e.parties[0]!.resume).sort()).toEqual(["gagnant", "jeu"]);
  });

  it("paie le seul couloir gagnant parmi plusieurs, et garde l'appel d'avant à un couloir", async () => {
    const uid = await joueur(1000);
    // le tirage 22 fait gagner le couloir 5 (12 fois) : 20 × 12, les autres jetons perdus
    await pousser([22]);
    expect(await comme(uid, "select public.jouer_course($1::jsonb) as r", [json({ c0: 100, c4: 20, c5: 10 })])).toMatchObject({
      ok: true, gagnant: 4, mise: 130, rendu: 240, par_pari: { c0: 0, c4: 240, c5: 0 },
    });
    await pousser([0]);
    expect(await comme(uid, "select public.jouer_course(4, 20) as r")).toMatchObject({ ok: true, couloir: 4, gagnant: 0, mise: 20, rendu: 0 });
    expect(await solde(uid)).toBe(1000 - 130 + 240 - 20);
    expect(COULOIRS[4]!.fois).toBe(12);
  });

  it("refuse avant le tirage, sans rien prendre ni tirer, ce que la roue et les dés refusent aussi", async () => {
    const uid = await joueur(100);
    await pousser([23]);
    const refus = async (texte: string) => (await comme<{ ok: boolean; error: string }>(uid, "select public.jouer_course($1::jsonb) as r", [texte])).error;
    for (const [texte, code] of [
      ["{}", "pari_invalide"],
      ["[]", "pari_invalide"],
      ['{"c6":10}', "pari_invalide"],
      ['{"couloir":5}', "pari_invalide"],
      ['{"c0":15}', "pari_invalide"],
      ['{"c0":10.0}', "pari_invalide"],
      ['{"c0":"10"}', "pari_invalide"],
      ['{"c0":-10}', "pari_invalide"],
      ['{"c0":150,"c1":60}', "mise_trop_haute"],
      ['{"c0":60,"c5":50}', "solde_insuffisant"],
    ] as const)
      expect(await refus(texte), texte).toBe(code);
    expect(await comme<{ error: string }>(uid, "select public.jouer_course(null::jsonb) as r")).toMatchObject({ error: "pari_invalide" });
    expect(await hasardQuiReste()).toBe(1);
    expect(await journal(uid)).toEqual([]);
    expect(await parties(uid)).toEqual([]);
    expect(await solde(uid)).toBe(100);
  });
});

describe("le mode GOD", () => {
  it("joue la table ardente et plusieurs couloirs sans mise ni gain : rien au journal", async () => {
    const uid = await joueur(500);
    await db.query("insert into internal.village_god_titulaire (discord_id) values ($1)", [await discordDe(db, uid)]);
    expect(await comme(uid, "select public.activer_village_god() as r")).toMatchObject({ ok: true, actif: true });
    const avant = await solde(uid);
    await pousser([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(await comme(uid, "select public.jouer_palissade(200, 'ardente') as r")).toMatchObject({ ok: true, god: true, table: "ardente", coupe: 0, mise: 200, rendu: 10000, solde_apres: avant, mise_du_jour: 0 });
    await pousser([23]);
    expect(await comme(uid, "select public.jouer_course($1::jsonb) as r", [json({ c5: 100, c0: 100 })])).toMatchObject({ ok: true, god: true, gagnant: 5, mise: 200, rendu: 2400, solde_apres: avant });
    expect(await solde(uid)).toBe(avant);
    expect(await lignes("select 1 from internal.stateres_mouvements where user_id = $1 and nature ~ 'casino'", [uid])).toEqual([]);
    expect(await comme(uid, "select public.desactiver_village_god() as r")).toMatchObject({ ok: true, actif: false });
    expect(await solde(uid)).toBe(500);
  });
});

/* ---------- Les droits et la migration ---------- */

describe("les droits et la migration", () => {
  const droit = async (base: PGlite, role: string, f: string): Promise<boolean> => (await base.query<{ x: boolean }>(`select has_function_privilege('${role}', '${f}', 'execute') as x`)).rows[0]!.x;
  const NOUVELLES_PUBLIQUES = ["public.jouer_palissade(integer, text)", "public.jouer_course(jsonb)"];
  const NOUVELLES_INTERNES = ["internal.casino_palissade_table(text)", "internal.casino_course_paris()", "internal.casino_course_rendu(jsonb, integer)"];

  it("ouvrent les deux nouveaux coups aux seuls comptes connectés, gardent ceux d'avant, et ferment les règles à tous", async () => {
    for (const f of [...NOUVELLES_PUBLIQUES, "public.jouer_palissade(integer)", "public.jouer_course(integer, integer)"]) {
      expect(await droit(db, "authenticated", f), f).toBe(true);
      expect(await droit(db, "anon", f), f).toBe(false);
    }
    for (const f of NOUVELLES_INTERNES) for (const role of ["anon", "authenticated"]) expect(await droit(db, role, f), `${role} ${f}`).toBe(false);
  });

  it("la migration n'ajoute que ses cinq fonctions, sans rien remplacer, effacer ni toucher", () => {
    const sql = texteDeMigration(MIGRATION);
    expect([...sql.matchAll(/create or replace function ([a-z_]+\.[a-z0-9_]+)\(/g)].map((m) => m[1])).toEqual([
      "internal.casino_palissade_table", "public.jouer_palissade", "internal.casino_course_paris", "internal.casino_course_rendu", "public.jouer_course",
    ]);
    expect(sql).not.toMatch(/\b(delete|update|insert|drop|truncate|alter)\b/i);
    expect(migrations()).toContain(MIGRATION);
  });

  it("le fichier à coller s'installe sur le casino déjà collé, se recolle sans rien changer, et le dit", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: [MIGRATION] });
    for (const f of [...NOUVELLES_PUBLIQUES, ...NOUVELLES_INTERNES]) expect((await base.query<{ t: string | null }>(`select to_regprocedure('${f}')::text as t`)).rows[0]!.t, f).toBeNull();
    const controle = async (): Promise<string> => {
      const r = await base.exec(texteAColler());
      return (r.at(-1)!.rows[0] as { controle: string }).controle;
    };
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    for (const f of NOUVELLES_PUBLIQUES) {
      expect(await droit(base, "authenticated", f), f).toBe(true);
      expect(await droit(base, "anon", f), f).toBe(false);
    }
    for (const f of NOUVELLES_INTERNES) for (const role of ["anon", "authenticated"]) expect(await droit(base, role, f), `${role} ${f}`).toBe(false);
    await base.close();
  });

  it("le fichier à coller s'arrête sans rien changer quand le casino n'est pas installé", { timeout: LONG }, async () => {
    const sansCasino = await baseDeTest({ sauf: migrations().filter((m) => m >= CASINO) });
    await expect(sansCasino.exec(texteAColler())).rejects.toThrow(/pas installé/);
    await sansCasino.exec("rollback");
    expect((await sansCasino.query<{ t: string | null }>("select to_regprocedure('internal.casino_palissade_table(text)')::text as t")).rows[0]!.t).toBeNull();
    await sansCasino.close();
  });
});
