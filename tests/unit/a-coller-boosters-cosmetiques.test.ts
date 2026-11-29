/**
 * Le fichier à coller des boosters des cadres et des effets (`scripts/a-coller-boosters-cosmetiques.ts`) : sur le banc
 * PGlite de toutes les migrations d'avant, collé deux fois de suite, il installe les deux migrations, les note, finit par la
 * ligne de contrôle attendue, et un booster s'ouvre ensuite.
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, MIGRATIONS, texteAColler } from "../../scripts/a-coller-boosters-cosmetiques";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const NOMS = MIGRATIONS.map((m) => `${m.version}_${m.nom}.sql`);

describe("le fichier à coller des boosters des cadres et des effets", () => {
  it("porte les deux migrations du dépôt, dans l'ordre, sans en oublier", () => {
    for (const nom of NOMS) expect(migrations()).toContain(nom);
    const texte = texteAColler();
    expect(texte.indexOf("internal.cosmetiques_doubles")).toBeGreaterThan(0);
    expect(texte.trimEnd().endsWith("as controle;")).toBe(true);
    expect(texte).toContain("begin;");
    expect(texte).toContain("commit;");
  });

  it("collé deux fois après les autres migrations, installe tout et le dit", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= NOMS[0]!) });
    for (let fois = 0; fois < 2; fois++) {
      const resultats = await base.exec(texteAColler());
      const dernier = resultats.at(-1)!;
      expect((dernier.rows[0] as { controle: string }).controle).toBe(ATTENDU);
    }
    const notees = (await base.query<{ n: number }>("select count(*)::int as n from supabase_migrations.schema_migrations where version = any($1)", [MIGRATIONS.map((m) => m.version)])).rows[0]!.n;
    expect(notees).toBe(MIGRATIONS.length);
    const uid = await nouveauMembre(base);
    await base.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', 800, 'essai')", [uid]);
    const r = await commeMembre<{ ok: boolean; solde: number }>(base, uid, "select public.ouvrir_booster_cosmetique('carte', 400) as r");
    expect(r.ok).toBe(true);
    expect(r.solde).toBe(400);
  });
});
