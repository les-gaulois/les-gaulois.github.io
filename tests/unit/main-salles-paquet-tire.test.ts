/**
 * Le paquet tiré au sort des salles misées de « La main de Gaulois » (migration 20261130009000_main_de_gaulois_salles_paquet_tire),
 * sur le banc PGlite : le tirage (l'un ou l'autre, à peu près une fois sur deux) ; plus de bourse à l'entrée ; un match
 * misé qui joue un seul paquet des deux côtés, avec son deck, sans familier, et que chacun voit (`paquet_tire`) ; la salle
 * sans mise qui ne change pas ; le fichier à coller. Le match rejoué au bit près avec le paquet tiré : `main-salles-deck.test.ts`.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EMPLACEMENTS, PAQUET_DE_DEPART, familierDuDuel, hasardDe } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index.ts";
import type { CarteDeLaMain } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-main-de-gaulois-salles-paquet-tire";
import { BOURSE_DE_SALLE, bourseDuPaquet } from "../../src/lib/village/contrat-main-salles";
import type { EtatDesSallesDeLaMain } from "../../src/lib/village/contrat-main-salles";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
let db: PGlite;
beforeAll(async () => {
  db = await baseDeTest();
  const titulaire = await nouveauMembre(db);
  await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, titulaire)]);
}, LONG);
afterAll(async () => {
  await db?.close();
});

type Reponse = EtatDesSallesDeLaMain | { ok: false; error: string };
async function appel(uid: string, sql: string, params: unknown[] = []): Promise<Reponse> {
  await db.query("delete from internal.duel_salle_appels where true");
  return commeMembre<Reponse>(db, uid, `select ${sql} as r`, params);
}
function ok(r: Reponse): EtatDesSallesDeLaMain {
  expect(r, JSON.stringify(r).slice(0, 300)).toMatchObject({ ok: true });
  return r as EtatDesSallesDeLaMain;
}
const etat = async (uid: string): Promise<EtatDesSallesDeLaMain> => ok(await appel(uid, "public.get_salles_main_gaulois()"));
const entrer = (uid: string, mise: number, numero: number): Promise<Reponse> => appel(uid, "public.entrer_salle_main_gaulois($1::integer, $2::integer)", [mise, numero]);
const quitter = (uid: string, match: number): Promise<Reponse> => appel(uid, "public.quitter_salle_main_gaulois($1::bigint)", [match]);
const crediter = (uid: string, n: number) => db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, n]);
async function donner(uid: string, cartes: readonly CarteDeLaMain[], familier: string): Promise<void> {
  for (const c of cartes) {
    if (c.rar === 0) continue;
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine) values ($1, $2, $3, 1, 'achat') on conflict do nothing", [uid, EMPLACEMENTS[c.slot], c.id]);
  }
  await db.query("insert into internal.gaulois_familiers (user_id, familier) values ($1, $2) on conflict do nothing", [uid, familier]);
}
type Ligne = { pa: string[]; pb: string[]; t: number | null; fa: string | null; fb: string | null; da: unknown; db: unknown };
/** Le tirage fixé pour l'essai (0 : le paquet de qui attendait, 1 : celui de qui rejoint), ou rendu au hasard. */
const tirage = (t: 0 | 1 | null) => db.exec(`create or replace function internal.main_salle_tirer() returns integer
  language sql volatile set search_path = public, pg_temp as $$ select ${t === null ? "case when internal.village_hasard() < 0.5 then 0 else 1 end" : t} $$`);
const ligne = async (id: number): Promise<Ligne> => (await db.query<Ligne>(
  "select paquet_a as pa, paquet_b as pb, tire as t, familier_a as fa, familier_b as fb, deck_a as da, deck_b as db from internal.main_matchs where id = $1", [id])).rows[0]!;

describe("le tirage du paquet d'un match misé", () => {
  it("donne l'un ou l'autre, à peu près une fois sur deux", async () => {
    const r = (await db.query<{ t: number }>("select internal.main_salle_tirer() as t from generate_series(1, 400)")).rows.map((x) => x.t);
    expect(new Set(r)).toEqual(new Set([0, 1]));
    const zeros = r.filter((t) => t === 0).length;
    expect(zeros).toBeGreaterThan(150);
    expect(zeros).toBeLessThan(250);
  });
});

describe("deux membres en salle misée, avec le paquet tiré au sort", () => {
  let a: string, b: string, riche: string[], familier: string;
  beforeAll(async () => {
    await db.query("update internal.main_ouverte set ouvert = true where id");
    [a, b] = [await nouveauMembre(db), await nouveauMembre(db)];
    for (const u of [a, b]) await crediter(u, 5000);
    const cartes = paquetRiche(hasardDe(77));
    riche = cartes.map((c) => c.id);
    familier = FAMILIERS.find((f) => familierDuDuel(f.id)?.[1] === 4)!.id;
    await donner(b, cartes, familier);
    const r = await commeMembre<{ ok: boolean }>(db, b, "select public.enregistrer_paquet_main_gaulois($1::integer, $2::jsonb, $3::text) as r", [1, JSON.stringify(riche), familier]);
    expect(r).toMatchObject({ ok: true });
  });
  afterAll(() => db.query("update internal.main_ouverte set ouvert = false where id"));

  it("laisse entrer un paquet au-dessus de 28 points, puis joue un seul paquet des deux côtés, sans familier, que chacun voit", async () => {
    expect(bourseDuPaquet(riche)).toBeGreaterThan(BOURSE_DE_SALLE);
    // le sort choisit l'un, puis l'autre
    for (const t of [0, 1] as const) {
      await tirage(t);
      expect(ok(await entrer(b, 100, 1)).attente).toMatchObject({ mise: 100, numero: 1 });
      const ma = ok(await entrer(a, 100, 0)).match!;
      const mb = (await etat(b)).match!;
      await tirage(null);
      const l = await ligne(ma.match);
      expect(l.t).toBe(t);
      // b attendait : il est le camp a du match ; 0 tire son paquet riche, 1 le paquet de départ de a
      const attendu = l.t === 0 ? riche : [...PAQUET_DE_DEPART];
      expect([l.pa, l.pb]).toEqual([attendu, attendu]);
      expect([l.fa, l.fb]).toEqual([null, null]);
      expect(l.da).toEqual(l.db);
      expect(ma.moi.paquet).toEqual(mb.moi.paquet);
      expect([...ma.moi.paquet].sort()).toEqual([...attendu].sort());
      expect([ma.paquet_tire, mb.paquet_tire]).toEqual(l.t === 0 ? ["autre", "moi"] : ["moi", "autre"]);
      expect([ma.moi.familier, mb.moi.familier]).toEqual([null, null]);
      expect(JSON.stringify(ma)).not.toMatch(/"tire"|deck_|joueur_|graine/);
      ok(await quitter(a, ma.match));
    }
  }, LONG);

  it("ne change rien sans mise : chacun son paquet et son familier, rien de tiré", async () => {
    ok(await entrer(b, 0, 1));
    const ma = ok(await entrer(a, 0, 0)).match!;
    const l = await ligne(ma.match);
    expect(l).toMatchObject({ pa: riche, pb: [...PAQUET_DE_DEPART], t: null, fa: familier });
    expect(ma.paquet_tire).toBeNull();
    expect((await etat(b)).match!.paquet_tire).toBeNull();
    ok(await quitter(a, ma.match));
  }, LONG);
});

describe("le fichier à coller du paquet tiré au sort", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    const controle = async (): Promise<string> => ((await base.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    await base.close();
  }, LONG);

  it("s'arrête sans rien changer quand le deck dans les salles n'est pas installé", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261130005000") });
    await expect(sans.exec(texteAColler())).rejects.toThrow(/pas installé/);
    await sans.query("rollback");
    expect((await sans.query("select to_regprocedure('internal.main_salle_tirer()') as r")).rows[0]).toEqual({ r: null });
    await sans.close();
  }, LONG);
});
