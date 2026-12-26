/**
 * La saison 2 du pass (migration 20261226000100) : le fichier à coller, essayé deux fois sur le banc PGlite de toutes les
 * migrations ; la même saison au serveur et sur le site ; les paliers de la saison d'avant, pris pendant sept jours.
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-pass-saison-2";
import { LOT_SAISON_2 } from "../../supabase/functions/code-discord/garde-robe/saison";
import { PALIERS_DE_LA_SAISON_1, SAISON_1, SAISON_2 } from "../../src/lib/village/contrat";
import { insigneDeLaSaison } from "../../src/lib/village/insignes-de-saison";
import { apresLePalierDAvant, lirePassDAvant } from "../../src/lib/village/sentier";
import { baseDeTest, commeMembre, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const MIGRATION = `${NOM}.sql`;

describe("la saison 2 du pass", () => {
  it("suit la première sans trou, dure six semaines, et a son objet et son insigne", () => {
    expect(Date.parse(SAISON_2.debut) - Date.parse(SAISON_1.fin)).toBe(86_400_000);
    expect((Date.parse(SAISON_2.fin) - Date.parse(SAISON_2.debut)) / 86_400_000 + 1).toBe(42);
    const objet = LOT_SAISON_2[0]!;
    expect([objet.emplacement, objet.id, objet.rarete, objet.gratuit]).toEqual([SAISON_2.objet.emplacement, SAISON_2.objet.objet, "saison", false]);
    for (const l of objet.dessin.lignes) expect(l).toHaveLength(48);
    expect(insigneDeLaSaison(SAISON_2.id)).not.toBeNull();
    expect(texteDeMigration(MIGRATION)).not.toMatch(/\b(delete from|drop table|drop column|truncate)\b/i);
  });

  it("collée deux fois, laisse prendre les paliers de la saison d'avant pendant sept jours", { timeout: 300_000 }, async () => {
    const db = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    const rangs = async () => (await db.query("select objet, rang from internal.duel_cartes where objet <> 'cape-aurore' order by rang")).rows;
    const avant = await rangs();
    for (let i = 0; i < 2; i++) expect(((await db.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle).toContain(ATTENDU);
    expect(await rangs()).toEqual(avant);

    const lue = (await db.query<Record<string, unknown>>("select saison as id, nom, debut::text, fin::text, paliers, pas_par_palier, objet_emplacement, objet from internal.sentier_saisons where saison = 'saison-2'")).rows[0]!;
    expect(lue).toEqual({ id: SAISON_2.id, nom: SAISON_2.nom, debut: SAISON_2.debut, fin: SAISON_2.fin, paliers: 30, pas_par_palier: 30, objet_emplacement: SAISON_2.objet.emplacement, objet: SAISON_2.objet.objet });
    expect((await db.query<{ rarete: string }>("select rarete from internal.sentier_paliers where saison = 'saison-2' order by palier")).rows.map((r) => r.rarete)).toEqual(PALIERS_DE_LA_SAISON_1);

    // La saison 2 commencée depuis trois jours : la 1 a fini il y a quatre jours.
    const caler = (n: number) =>
      db.exec(`update internal.sentier_saisons set debut = internal.sentier_jour(now()) - ${n} - 42, fin = internal.sentier_jour(now()) - ${n} - 1 where saison = 'saison-1';
        update internal.sentier_saisons set debut = internal.sentier_jour(now()) - ${n}, fin = internal.sentier_jour(now()) - ${n} + 41 where saison = 'saison-2';`);
    await caler(3);
    const uid = await nouveauMembre(db);
    const autre = await nouveauMembre(db);
    await db.query("insert into internal.sentier_gains (user_id, saison, jour, source, pas) values ($1, 'saison-1', internal.sentier_jour(now()) - 10, 'essai', 65)", [uid]);
    const lire = async (u: string) => lirePassDAvant(await commeMembre(db, u, "select public.get_pass_d_avant() as r").then((r) => (r as { r?: unknown }).r ?? r));
    const prendre = async (f: string, palier: number) => {
      const r = (await commeMembre(db, uid, `select public.${f}($1) as r`, [palier])) as { r?: Record<string, unknown> };
      return (r.r ?? r) as Record<string, unknown>;
    };

    expect(await lire(uid)).toMatchObject({ id: "saison-1", a_prendre: [{ palier: 1, rarete: "commun" }, { palier: 2, rarete: "commun" }] });
    expect(await lire(autre)).toBeNull();
    // Un palier de la saison en cours ne se confond pas avec celui d'avant.
    expect(await prendre("prendre_palier", 1)).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    expect(await prendre("prendre_palier_d_avant", 3)).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    expect(await prendre("prendre_palier_d_avant", 1)).toMatchObject({ ok: true, palier: 1, insigne: null });
    expect(await prendre("prendre_palier_d_avant", 1)).toMatchObject({ ok: false, error: "deja_pris" });
    expect((await lire(uid))?.a_prendre.map((p) => p.palier)).toEqual([2]);

    // Le bout de la saison d'avant donne toujours la couronne et l'insigne ; le bout de la saison 2, la cape.
    await db.query("insert into internal.sentier_gains (user_id, saison, jour, source, pas) values ($1, 'saison-1', internal.sentier_jour(now()) - 11, 'essai', 900), ($1, 'saison-2', internal.sentier_jour(now()), 'essai', 900)", [uid]);
    expect(await prendre("prendre_palier_d_avant", 30)).toMatchObject({ ok: true, objet: { objet: "couronne-solstice" }, insigne: { saison: "saison-1" } });
    expect(await prendre("prendre_palier", 30)).toMatchObject({ ok: true, objet: { emplacement: "haut", objet: "cape-aurore", rarete: "saison" }, insigne: { saison: "saison-2" } });

    // Le septième jour encore, plus le huitième.
    await caler(6);
    expect(await lire(uid)).not.toBeNull();
    await caler(7);
    expect(await lire(uid)).toBeNull();
    expect(await prendre("prendre_palier_d_avant", 2)).toMatchObject({ ok: false, error: "saison_fermee" });
  });

  it("l'écran lit ce qui reste, et l'oublie une fois tout pris", () => {
    const lu = lirePassDAvant({ ok: true, saison: { id: "saison-1", nom: "Saison 1", prendre_jusqu_au: "2027-01-04", a_prendre: [{ palier: 30, rarete: "saison" }, { palier: 2, rarete: "commun" }] } });
    expect(lu?.a_prendre.map((p) => p.palier)).toEqual([2, 30]);
    expect(apresLePalierDAvant(apresLePalierDAvant(lu, 2), 30)).toBeNull();
    expect(lirePassDAvant({ ok: true, saison: null })).toBeNull();
    expect(lirePassDAvant({ ok: false, error: "suspended" })).toBeNull();
  });
});
