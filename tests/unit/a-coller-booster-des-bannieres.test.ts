/**
 * Le fichier à coller du booster des bannières (`scripts/a-coller-booster-des-bannieres.ts`) : sur le banc PGlite de toutes
 * les migrations d'avant, collé deux fois de suite, il installe la migration, la note, finit par la ligne de contrôle
 * attendue, et un booster des bannières s'ouvre ensuite.
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, NOM, VERSION, texteAColler } from "../../scripts/a-coller-booster-des-bannieres";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;

describe("le fichier à coller du booster des bannières", () => {
  it("porte la migration du dépôt, dans une transaction, et finit par le contrôle", () => {
    expect(MIGRATION.startsWith(VERSION)).toBe(true);
    expect(migrations()).toContain(MIGRATION);
    const texte = texteAColler();
    expect(texte).toContain("begin;");
    expect(texte).toContain("commit;");
    expect(texte.trimEnd().endsWith("as controle;")).toBe(true);
  });

  it("collé deux fois après les autres migrations, installe tout et le dit", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    for (let fois = 0; fois < 2; fois++) {
      const resultats = await base.exec(texteAColler());
      expect((resultats.at(-1)!.rows[0] as { controle: string }).controle).toBe(ATTENDU);
    }
    const uid = await nouveauMembre(base);
    await base.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', 800, 'essai')", [uid]);
    const r = await commeMembre<{ ok: boolean; genre: string }>(base, uid, "select public.ouvrir_booster_cosmetique('banniere', 400) as r");
    expect(r.ok).toBe(true);
    expect(r.genre).toBe("banniere");
  });
});
