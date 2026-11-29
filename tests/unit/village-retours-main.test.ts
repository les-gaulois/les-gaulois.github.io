/**
 * « Qui revient », le nouveau duel compté (migration 20261129007100_village_retours_main, 29 novembre 2026, à l'ouverture de
 * « La main de Gaulois » à tous) : sur le banc PGlite de toutes les migrations du dépôt, le fichier à coller collé après
 * toutes les autres, deux fois ; la ligne « duel » compte alors les parties de la main qui comptent (contre la machine, le
 * boss) et les deux joueurs d'un match des salles qui compte, pas une partie qui ne compte pas ; le reste de la fonction ne
 * change pas (même texte que 20261129007000, à ces lignes près).
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, NOM, VERSION, texteAColler } from "../../scripts/a-coller-village-retours-main";
import { baseDeTest, commeMembre, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;

interface Retours {
  ok: boolean;
  usages: { partie: string; gaulois: number }[];
}

const fonction = (sql: string): string => {
  const t = sql.split("\r\n").join("\n");
  return t.slice(t.indexOf("create or replace function public.get_village_retours()"), t.lastIndexOf("revoke all on function public.get_village_retours()"));
};

describe("Qui revient compte la main de Gaulois", () => {
  it("ne change que la ligne du duel, et ne fait que lire", () => {
    expect(MIGRATION.startsWith(VERSION)).toBe(true);
    expect(migrations()).toContain(MIGRATION);
    const sql = texteDeMigration(MIGRATION);
    const avant = fonction(texteDeMigration("20261129007000_village_retours.sql"));
    const apres = fonction(sql);
    const ajout = `    union all
    select 'duel', mp.user_id from internal.main_parties mp
      where mp.compte and mp.jour between v_debut and v_aujourdhui
    union all
    select 'duel', x.joueur from internal.main_matchs d
      cross join lateral (values (d.joueur_a), (d.joueur_b)) as x (joueur)
      where d.compte and x.joueur is not null and d.jour between v_debut and v_aujourdhui
`;
    expect(apres.split(ajout).join("")).toBe(avant);
    expect(sql).toContain("revoke all on function public.get_village_retours() from public, anon, authenticated;");
    expect(sql).not.toMatch(/\b(insert into|update internal|update public|delete from|drop table|drop column|truncate|alter table|create table)\b/i);
    expect(texteAColler()).toContain(apres.trimEnd());
  });

  it("collé après les autres migrations, compte les parties et les matchs de la main qui comptent", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    const A = (await base.query<{ j: string }>("select internal.sentier_jour(now())::text as j")).rows[0]!.j;
    await base.query("update internal.main_ouverte set ouvert = true, maj_le = now() where id");

    const chef = await nouveauMembre(base, { gaulois: false });
    await base.query("update public.profiles set role = 'officer' where user_id = $1", [chef]);
    const [contreLaMachine, pasCompte, a, b] = [await nouveauMembre(base), await nouveauMembre(base), await nouveauMembre(base), await nouveauMembre(base)];
    for (const uid of [contreLaMachine, pasCompte, a, b]) await base.query("insert into internal.sentier_visites (user_id, jour) values ($1, $2)", [uid, A]);

    // Deux vraies parties contre la machine, par la fonction de l'écran ; la seconde ne compte pas (comme un essai du mode GOD).
    for (const uid of [contreLaMachine, pasCompte]) {
      const r = await commeMembre<{ ok: boolean }>(base, uid, "select public.commencer_main_gaulois('hasard', 0) as r");
      expect(r.ok).toBe(true);
    }
    await base.query("update internal.main_parties set compte = false where user_id = $1", [pasCompte]);
    expect((await base.query<{ c: boolean }>("select compte as c from internal.main_parties where user_id = $1", [contreLaMachine])).rows[0]!.c).toBe(true);
    // Un match des salles qui compte, entre a et b (les camps repris d'une partie : seuls les joueurs et le jour sont lus).
    await base.query(
      `insert into internal.main_matchs (mise, essai, compte, jour, joueur_a, joueur_b, numero_a, numero_b, paquet_a, paquet_b, camp_a, camp_b, graine, ouverte_le, limite)
       select 0, false, true, $3::date, $1, $2, 0, 0, p.paquet, p.paquet_machine, p.camp_joueur, p.camp_machine, p.graine, now(), now() + interval '30 seconds'
       from internal.main_parties p where p.user_id = $4`,
      [a, b, A, contreLaMachine],
    );

    const duel = async (): Promise<number> => {
      const r = await commeMembre<Retours>(base, chef, "select public.get_village_retours() as r");
      expect(r.ok).toBe(true);
      return r.usages.find((u) => u.partie === "duel")!.gaulois;
    };
    // Avant : la fonction de 20261129007000 ne lit que « Coup pour coup ».
    expect(await duel()).toBe(0);

    for (let i = 0; i < 2; i++) {
      const r = await base.exec(texteAColler());
      expect((r.at(-1)!.rows[0] as { controle: string }).controle).toBe(ATTENDU);
    }
    expect(await duel()).toBe(3);
    const notee = await base.query<{ n: number }>("select count(*)::int as n from supabase_migrations.schema_migrations where version = $1", [VERSION]);
    expect(notee.rows[0]!.n).toBe(1);
  });
});
