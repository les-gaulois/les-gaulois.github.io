/**
 * Le fichier à coller de la boutique retirée (`scripts/a-coller-boutique-retiree.ts`) : sur le banc PGlite de toutes les
 * migrations d'avant, collé deux fois de suite, il installe la migration, la note et finit par la ligne de contrôle attendue.
 * Ensuite, un membre ne peut plus rien acheter à la boutique, son solde ne bouge pas, et l'étal du jour du pass reste ouvert.
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, NOM, VERSION, texteAColler } from "../../scripts/a-coller-boutique-retiree";
import { ERROR_MESSAGES, errorMessage } from "../../src/lib/compte/errors";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;

describe("le fichier à coller de la boutique retirée", () => {
  it("porte la migration du dépôt, dans une transaction, et finit par le contrôle", () => {
    expect(MIGRATION.startsWith(VERSION)).toBe(true);
    expect(migrations()).toContain(MIGRATION);
    const texte = texteAColler();
    expect(texte).toContain("begin;");
    expect(texte).toContain("commit;");
    expect(texte.trimEnd().endsWith("as controle;")).toBe(true);
  });

  it("donne un refus que le site dit en français, en mots", () => {
    expect(ERROR_MESSAGES).toHaveProperty("boutique_fermee");
    expect(errorMessage("boutique_fermee")).not.toMatch(/[<>=÷%]/);
  });

  it("collé deux fois après les autres migrations, ferme la boutique sans toucher au reste", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    const uid = await nouveauMembre(base);
    await base.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', 20000, 'essai')", [uid]);
    // Avant : la boutique est ouverte (un objet commun de la tête, au prix de sa rareté ; hors rayon cette semaine, il
    // serait refusé pour cela, jamais parce que la boutique est fermée).
    const prix = (await base.query<{ prix: number }>("select prix from internal.village_prix where rarete = 'commun'")).rows[0]!.prix;
    const objet = (await base.query<{ objet: string }>("select objet from internal.gaulois_objets where emplacement = 'tete' and rarete = 'commun' order by objet")).rows.map((r) => r.objet);
    const avant = await commeMembre<{ ok: boolean; error?: string }>(base, uid, "select public.acheter_objet('tete', $1, $2) as r", [objet[0], prix]);
    expect(avant.error).not.toBe("boutique_fermee");

    for (let fois = 0; fois < 2; fois++) {
      const resultats = await base.exec(texteAColler());
      expect((resultats.at(-1)!.rows[0] as { controle: string }).controle).toBe(ATTENDU);
    }

    const solde = async () => (await base.query<{ solde: string }>("select solde from internal.stateres_soldes where user_id = $1", [uid])).rows[0]!.solde;
    const soldeAvant = await solde();
    const appels: [string, unknown[]][] = [
      ["select public.acheter_objet('tete', $1, $2) as r", [objet[1], prix]],
      ["select public.acheter_banniere('foret-doree', 1000) as r", []],
      ["select public.acheter_carte('arc-en-ciel', 1000) as r", []],
      ["select public.acheter_cadre('bois', 200) as r", []],
      ["select public.acheter_modele('dragon', 15000) as r", []],
    ];
    for (const [requete, params] of appels) {
      const r = await commeMembre<{ ok: boolean; error: string }>(base, uid, requete, params);
      expect(r).toEqual({ ok: false, error: "boutique_fermee" });
    }
    expect(await solde()).toBe(soldeAvant);
    // L'étal du jour du pass reste ouvert : sa fonction est toujours là, avec ses droits.
    const etal = (await base.query<{ ok: boolean }>("select has_function_privilege('authenticated', 'public.acheter_a_l_etal(text, text, integer)', 'execute') as ok")).rows[0]!.ok;
    expect(etal).toBe(true);
  });
});
