/**
 * Les trois idées du conseil du 20 décembre 2026 (migration 20261220000100), sur le banc PGlite de toutes les migrations :
 * les points de rareté et le rang de la vitrine (`get_village`), comptés sur tout ce qu'un compte possède, ses vraies
 * possessions en mode GOD ; le relevé de sa bourse (`get_releve_stateres`), à son seul titulaire ; le salon « marche » du robot ;
 * le fichier que colle le pilote, qui se recolle sans rien changer.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOMS, texteAColler } from "../../scripts/a-coller-idees-du-conseil";
import { lireReleve } from "../../src/lib/village/releve-stateres";
import { lireVitrine } from "../../src/lib/village/vitrine";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = `${NOMS[0]}.sql`;
let db: PGlite;

beforeAll(async () => {
  db = await baseDeTest();
}, LONG);
afterAll(async () => db?.close());

/** Un objet payant du catalogue de cette rareté, le n-ième. */
const objet = async (rarete: string, n = 0): Promise<{ emplacement: string; objet: string }> =>
  (await db.query<{ emplacement: string; objet: string }>("select emplacement, objet from internal.gaulois_objets where rarete = $1 and not gratuit order by emplacement, objet offset $2 limit 1", [rarete, n])).rows[0]!;
const donner = async (uid: string, o: { emplacement: string; objet: string }, quantite = 1): Promise<void> => {
  await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine) values ($1, $2, $3, $4, 'pochette')", [uid, o.emplacement, o.objet, quantite]);
};
const familier = async (uid: string, rarete: string): Promise<void> => {
  await db.query("insert into internal.gaulois_familiers (user_id, familier) select $1, familier from internal.familiers where rarete = $2 order by familier limit 1", [uid, rarete]);
};
const vitrine = async (uid: string) => lireVitrine(await commeMembre<unknown>(db, uid, "select public.get_village() as r"));

describe("la vitrine classée", () => {
  it("compte chaque objet payant et chaque familier une fois, du commun (1) au divin (32), sans les gratuits", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    await donner(a, await objet("commun"));
    await donner(a, await objet("epique"), 3); // un triple ne compte qu'une fois
    await donner(a, await objet("divin"));
    const gratuit = (await db.query<{ emplacement: string; objet: string }>("select emplacement, objet from internal.gaulois_objets where gratuit limit 1")).rows[0];
    if (gratuit) await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, origine) values ($1, $2, $3, 'achat') on conflict do nothing", [a, gratuit.emplacement, gratuit.objet]).catch(() => undefined);
    await familier(a, "legendaire");
    const r = await db.query<{ r: { points: number; objets: number } }>("select internal.village_points_du_compte($1) as r", [a]);
    expect(r.rows[0]!.r).toEqual({ points: 1 + 4 + 32 + 16, objets: 4 });
  });

  it("range les Gaulois du plus haut au plus bas, rang partagé à égalité, et rend points et rang", { timeout: LONG }, async () => {
    const b = await nouveauMembre(db);
    const c = await nouveauMembre(db);
    await donner(b, await objet("mystique", 1));
    await donner(c, await objet("mystique", 2));
    const lus = (await vitrine(b))!;
    const points = lus.map((g) => g.points!);
    expect(points).toEqual([...points].sort((x, y) => y - x));
    expect(lus[0]!.rang).toBe(1);
    const huit = lus.filter((g) => g.points === 8);
    expect(huit).toHaveLength(2);
    expect(new Set(huit.map((g) => g.rang)).size).toBe(1);
    expect(lus.find((g) => g.moi)?.points).toBe(8);
  });

  it("en mode GOD, compte les vraies possessions gardées à part, pas celles de l'essai", { timeout: LONG }, async () => {
    const d = await nouveauMembre(db);
    const vrai = await objet("peu-commun");
    await donner(d, await objet("legendaire", 3));
    await donner(d, await objet("divin", 1));
    await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, $2::jsonb)", [d, JSON.stringify({ inventaire: [{ user_id: d, ...vrai, quantite: 1, origine: "achat" }], familiers: [] })]);
    const r = await db.query<{ r: { points: number } }>("select internal.village_points_du_compte($1) as r", [d]);
    expect(r.rows[0]!.r.points).toBe(2);
  });
});

describe("Mes statères", () => {
  it("rend ses seuls mouvements, par jour et par sorte, sans le mode GOD ni les tests", { timeout: LONG }, async () => {
    const e = await nouveauMembre(db);
    const f = await nouveauMembre(db);
    const mouvement = (uid: string, nature: string, montant: number, il_y_a = "1 hour") =>
      db.query(`insert into internal.stateres_mouvements (user_id, nature, montant, cree_le) values ($1, $2, $3, now() - interval '${il_y_a}')`, [uid, nature, montant]);
    await mouvement(e, "don", 5000, "2 hours");
    await mouvement(e, "pochette", -400);
    await mouvement(e, "pochette", -400);
    await mouvement(e, "god_debut", 9999);
    await mouvement(e, "don", 100, "40 days");
    await mouvement(f, "don", 777);
    const releve = lireReleve(await commeMembre<unknown>(db, e, "select public.get_releve_stateres(30) as r"))!;
    expect(releve.joursLus).toBe(30);
    expect(releve.gagne).toBe(5000);
    expect(releve.depense).toBe(800);
    const lignes = releve.jours.flatMap((j) => j.lignes);
    expect(lignes.find((l) => l.nature === "pochette")).toMatchObject({ n: 2, montant: -800, famille: "boosters" });
    expect(lignes.some((l) => l.nature.startsWith("god"))).toBe(false);
    expect(lignes.some((l) => l.montant === 777)).toBe(false);
    const an = lireReleve(await commeMembre<unknown>(db, e, "select public.get_releve_stateres(365) as r"))!;
    expect(an.gagne).toBe(5100);
  });

  it("refuse un compte qui n'est pas validé, et n'est pas ouvert aux visiteurs", { timeout: LONG }, async () => {
    const g = await nouveauMembre(db, { valide: false });
    expect(await commeMembre<{ error: string }>(db, g, "select public.get_releve_stateres(30) as r")).toMatchObject({ ok: false, error: "not_validated" });
    const droit = await db.query<{ a: boolean; v: boolean }>("select has_function_privilege('anon', 'public.get_releve_stateres(integer)', 'execute') as a, has_function_privilege('authenticated', 'public.get_releve_stateres(integer)', 'execute') as v");
    expect(droit.rows[0]).toEqual({ a: false, v: true });
  });

  it("laisse intacte get_mes_stateres(), le solde du vestiaire et de la barre : un appel sans argument reste sans ambiguïté", { timeout: LONG }, async () => {
    const e = await nouveauMembre(db, { valide: true, gaulois: true });
    const solde = await commeMembre<{ ok: boolean; solde: number }>(db, e, "select public.get_mes_stateres() as r");
    expect(solde).toMatchObject({ ok: true });
    expect(typeof solde.solde).toBe("number");
    const formes = await db.query<{ n: number }>("select count(*)::int as n from pg_proc where proname = 'get_mes_stateres' and pronamespace = 'public'::regnamespace");
    expect(formes.rows[0]?.n).toBe(1);
  });
});

describe("le salon du marché", () => {
  it("est connu du robot et se règle comme les autres", { timeout: LONG }, async () => {
    expect(Object.keys((await db.query<{ r: Record<string, unknown> }>("select public.robot_discord_salons() as r")).rows[0]!.r)).toContain("marche");
    await db.query("insert into internal.discord_salons (salon, webhook_url) values ('marche', 'https://discord.com/api/webhooks/123456789012345678/essai_essai_essai_essai')");
    expect((await db.query<{ r: Record<string, unknown> }>("select public.robot_discord_salons() as r")).rows[0]!.r["marche"]).toBe("https://discord.com/api/webhooks/123456789012345678/essai_essai_essai_essai");
  });
});

describe("le fichier à coller", () => {
  it("s'installe après les migrations qui le précèdent, se recolle sans rien changer, et le dit", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    const controle = async (): Promise<string> => {
      const r = await base.exec(texteAColler());
      return (r.at(-1)!.rows[0] as { controle: string }).controle;
    };
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    await base.close();
  });
});
