/**
 * « La main de Gaulois » : regarder un match en direct (migration 20261129003000_main_de_gaulois_direct), sur le banc
 * PGlite de toutes les migrations du dépôt : deux membres jouent dans une salle, un troisième regarde. Il ne voit que des
 * nombres pour les mains et la pose cachée, puis les cartes révélées une fois la manche jouée ; fermée, seul le titulaire
 * regarde ; les droits ; le fichier que colle le pilote.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-main-de-gaulois-direct";
import { lireLeMatchVuDeCote, lireLesMatchsEnDirect } from "../../src/lib/village/contrat-main-direct";
import type { EtatDesSallesDeLaMain } from "../../src/lib/village/contrat-main-salles";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
let db: PGlite;
let titulaire: string;

beforeAll(async () => {
  db = await baseDeTest();
  titulaire = await nouveauMembre(db);
  await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, titulaire)]);
}, LONG);
afterAll(async () => {
  await db?.close();
});

/** Un appel comme le membre `uid`, ses compteurs d'appels remis à zéro. */
async function appel<T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []): Promise<T> {
  await db.query("delete from internal.duel_salle_appels where true");
  return commeMembre<T>(db, uid, `select ${sql} as r`, params);
}
const ouvrir = () => db.query("update internal.main_ouverte set ouvert = true where id");
const fermer = () => db.query("update internal.main_ouverte set ouvert = false where id");
const salles = (uid: string) => appel<EtatDesSallesDeLaMain>(uid, "public.get_salles_main_gaulois()");
const liste = (uid: string) => appel(uid, "public.get_matchs_en_direct_main_gaulois()");
const regarder = (uid: string, match: number) => appel(uid, "public.regarder_match_main_gaulois($1::bigint)", [match]);

describe("regarder un match de la main de Gaulois", () => {
  let a: string, b: string, c: string;
  beforeAll(async () => {
    await ouvrir();
    [a, b, c] = [await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db)];
  }, LONG);
  afterAll(fermer);

  it("ne montre que des nombres avant la révélation, puis les cartes révélées et les territoires", async () => {
    expect(await appel(a, "public.entrer_salle_main_gaulois(0, 0)")).toMatchObject({ ok: true });
    expect(await appel(b, "public.entrer_salle_main_gaulois(0, 0)")).toMatchObject({ ok: true });
    const ma = (await salles(a)).match!;
    expect(ma).toMatchObject({ mise: 0, essai: false, manche: 1 });

    const l = lireLesMatchsEnDirect(await liste(c));
    expect(l, "la forme du contrat").not.toBeNull();
    const vu = l!.matchs.find((m) => m.match === ma.match)!;
    expect(vu).toMatchObject({ mise: 0, manche: 1 });
    expect(vu.camps.map((x) => typeof x.nom)).toEqual(["string", "string"]);
    expect(vu.camps[0].vie).toBe(ma.moi.vie);

    // a pose une carte : c n'en voit que le nombre
    const place = ma.moi.main[0]!;
    expect(await appel(a, "public.poser_salle_main_gaulois($1::bigint, 1, $2::integer[])", [ma.match, [place]])).toMatchObject({ ok: true });
    const r1 = lireLeMatchVuDeCote(await regarder(c, ma.match));
    expect(r1, "la forme du contrat").not.toBeNull();
    const m1 = r1!.match!;
    expect(m1.camps[0].posees).toBe(1);
    expect(m1.camps[0].main).toBe(ma.moi.main.length - 1);
    expect(m1.camps[1].posees).toBe(0);
    expect(m1.derniere).toBeNull();
    const brut = JSON.stringify(m1);
    expect(brut).not.toContain('"paquet"');
    expect(brut).not.toContain('"graine');
    expect(brut).not.toContain('"melanges"');
    expect(brut).not.toContain(`"${ma.moi.paquet[place]}"`);

    // b pose : la manche se joue, c voit les cartes révélées et les territoires
    const mb = (await salles(b)).match!;
    expect(await appel(b, "public.poser_salle_main_gaulois($1::bigint, 1, $2::integer[])", [mb.match, [mb.moi.main[0]]])).toMatchObject({ ok: true });
    const m2 = lireLeMatchVuDeCote(await regarder(c, ma.match))!.match!;
    expect(m2.derniere).not.toBeNull();
    expect(m2.derniere!.num).toBe(1);
    expect(m2.derniere!.cartes[0]).toEqual([ma.moi.paquet[place]]);
    expect(m2.derniere!.cartes[1]).toEqual([mb.moi.paquet[mb.moi.main[0]!]]);
    expect(m2.derniere!.vieApres).toEqual([m2.camps[0].vie, m2.camps[1].vie]);
    expect(m2.camps.map((x) => x.posees)).toEqual([0, 0]);
    const vueDeA = (await salles(a)).match ?? (await salles(a)).dernier!;
    expect(m2.derniere!.scores).toEqual(vueDeA.manches[0]!.rapport.scores);
  }, LONG);

  it("un match inconnu se dit null ; une demande sans match est refusée", async () => {
    expect(lireLeMatchVuDeCote(await regarder(c, 987654))!.match).toBeNull();
    expect(await appel(c, "public.regarder_match_main_gaulois(null)")).toMatchObject({ ok: false, error: "invalid_request" });
  }, LONG);

  it("fermée, seul le titulaire regarde", async () => {
    await fermer();
    expect(await liste(c)).toMatchObject({ ok: false, error: "main_fermee" });
    expect(await liste(titulaire)).toMatchObject({ ok: true });
    await ouvrir();
  }, LONG);

  it("les deux fonctions sont aux membres connectés, rien aux visiteurs", async () => {
    const droit = async (role: string, f: string): Promise<boolean> => ((await db.query<{ r: boolean }>(`select has_function_privilege('${role}', '${f}', 'execute') as r`)).rows[0]!.r);
    for (const f of ["public.get_matchs_en_direct_main_gaulois()", "public.regarder_match_main_gaulois(bigint)"]) {
      expect(await droit("authenticated", f)).toBe(true);
      expect(await droit("anon", f)).toBe(false);
    }
    expect(await droit("authenticated", "internal.main_match_de_cote(bigint)")).toBe(false);
  }, LONG);
});

describe("le fichier à coller du match en direct", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    const controle = async (): Promise<string> => ((await base.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    expect(ATTENDU).toBe("main de Gaulois, match en direct : installé, version 1, fermée");
    await base.close();
  }, LONG);

  it("s'arrête sans rien changer quand les salles ne sont pas installées", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261129001000") });
    await expect(sans.exec(texteAColler())).rejects.toThrow(/pas installées/);
    await sans.query("rollback");
    expect((await sans.query("select to_regprocedure('public.regarder_match_main_gaulois(bigint)') as r")).rows[0]).toEqual({ r: null });
    await sans.close();
  }, LONG);
});
