/**
 * Les boosters du pass annoncés au salon des achats (migration 20261229000100), sur le banc PGlite : pris sur Discord ou sur le
 * site, avec leur joueur mentionné, une fois ; jamais le dernier palier, qui a son affiche, ni les prises d'avant 48 heures.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { annonceEnMots, annoncesDesAchats, lireReponseDesAchats, TOUT_OFFERT } from "../../src/lib/achats-discord";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const MIGRATION = "20261229000100_boosters_du_pass_sur_discord.sql";

describe("les boosters du pass sur Discord", () => {
  let db: PGlite;
  let ancien: string;
  const lire = async (apres: number | null) => lireReponseDesAchats((await db.query<{ r: unknown }>("select public.achats_du_village($1) as r", [apres])).rows[0]!.r)!;
  const prises = async (uid: string) => (await db.query<{ palier: number; annonce: string | null; objet: string }>("select palier, annonce, objet from internal.sentier_pris where user_id = $1 order by palier", [uid])).rows;

  beforeAll(async () => {
    db = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    await db.exec("update internal.sentier_saisons set debut = internal.sentier_jour(now()) - 5, fin = internal.sentier_jour(now()) + 36 where saison = 'saison-1'; update internal.sentier_saisons set debut = internal.sentier_jour(now()) + 37, fin = internal.sentier_jour(now()) + 78 where saison = 'saison-2'");
    ancien = await nouveauMembre(db);
    await db.query("insert into internal.sentier_pris (user_id, saison, palier, emplacement, objet, pris_le) values ($1, 'saison-1', 1, 'arme', 'baguette', now() - interval '3 days'), ($1, 'saison-1', 2, 'arme', 'louche', now() - interval '1 day')", [ancien]);
    for (let i = 0; i < 2; i++) await db.exec(texteDeMigration(MIGRATION));
  }, 300_000);

  it("reprend les prises de moins de 48 heures, pas les plus anciennes", async () => {
    expect((await prises(ancien)).map((p) => p.annonce !== null)).toEqual([false, true]);
    expect((await lire(0)).achats.map((a) => [a.nature, a.objet])).toEqual([["pass", "louche"]]);
  });

  it("annonce un palier ouvert en privé sur Discord comme un palier pris sur le site, et mentionne son joueur", async () => {
    const depart = (await lire(null)).jusqu_a;
    const u = await nouveauMembre(db);
    const d = await discordDe(db, u);
    await db.query("insert into internal.sentier_gains (user_id, saison, jour, source, pas) values ($1, 'saison-1', internal.sentier_jour(now()), 'essai', (select 2 * pas_par_palier from internal.sentier_saisons where saison = 'saison-1'))", [u]);
    expect((await db.query<{ r: unknown }>("select public.discord_ouvrir_booster($1, 'pass', null, '900000000000000001') as r", [d])).rows[0]!.r).toMatchObject({ ok: true, palier: 1 });
    expect(await commeMembre(db, u, "select public.prendre_palier(2) as r")).toMatchObject({ ok: true, palier: 2 });
    // Trop récent : le robot attend deux minutes, et n'avance pas au-delà.
    expect(await lire(depart)).toMatchObject({ jusqu_a: depart, achats: [] });
    await db.query("update internal.sentier_pris set pris_le = now() - interval '5 minutes' where user_id = $1", [u]);
    const pris = await prises(u);
    const lu = await lire(depart);
    expect(lu.inconnus).toBe(0);
    expect(lu.achats.map((a) => [a.id, a.nature, a.objet])).toEqual(pris.map((p) => [Number(p.annonce), "pass", p.objet]));
    const mots = annonceEnMots(annoncesDesAchats(lu.achats)[0]!);
    expect(mots[1]).toContain("dans un booster du pass");
    expect(mots.at(-1)).toBe(TOUT_OFFERT);
    const cle = pris[0]!.annonce!;
    expect((await db.query<{ r: unknown }>("select public.mentions_discord('achats', $1::text[]) as r", [[cle]])).rows[0]!.r).toEqual({ ok: true, mentions: { [cle]: [d] } });
    expect((await lire(lu.jusqu_a)).achats).toEqual([]);
  });

  it("laisse le dernier palier à son affiche", async () => {
    const depart = (await lire(null)).jusqu_a;
    const u = await nouveauMembre(db);
    await db.query("insert into internal.sentier_pris (user_id, saison, palier, emplacement, objet, pris_le) select $1, saison, paliers, objet_emplacement, objet, now() - interval '5 minutes' from internal.sentier_saisons where saison = 'saison-1'", [u]);
    expect((await lire(depart)).achats).toEqual([]);
  });

  it("reste réservé à la clé de service", async () => {
    for (const f of ["achats_du_village(bigint)", "mentions_discord(text,text[])"])
      for (const role of ["anon", "authenticated"]) expect((await db.query<{ r: boolean }>("select has_function_privilege($1, $2, 'execute') as r", [role, `public.${f}`])).rows[0]!.r).toBe(false);
  });
});
