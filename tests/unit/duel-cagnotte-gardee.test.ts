/**
 * La cagnotte du duel gardée pour le nouveau duel (migration 20261128003000, choix du pilote du 28 novembre 2026 : « Garde-la
 * au nouveau ») : une saison gardée n'a plus d'heure de partage, le réveil du tableau ne la partage jamais et ne déplace pas
 * sa cagnotte, l'écran du tableau ne promet plus de partage ; aucun statère n'est créé ni ne bouge. Une saison qui n'est pas
 * gardée se partage toujours. Banc PGlite : toutes les migrations du dépôt.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-duel-cagnotte-gardee";
import { lireLeTableau } from "../../src/lib/village/contrat-tableau";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 120_000;
let db: PGlite;

/** Tous les statères : les soldes, et les cagnottes du duel. */
const somme = async (): Promise<number> =>
  Number((await db.query<{ n: string }>("select ((select coalesce(sum(solde), 0) from internal.stateres_soldes) + (select coalesce(sum(montant), 0) from internal.duel_cagnottes))::text as n")).rows[0]!.n);
const cagnotte = async (saison: string): Promise<number> => Number((await db.query<{ m: string }>("select coalesce((select montant from internal.duel_cagnottes where saison = $1), 0)::text as m", [saison])).rows[0]!.m);

beforeAll(async () => {
  db = await baseDeTest();
}, LONG);
afterAll(async () => db?.close());

describe("la cagnotte du duel gardée pour le nouveau duel", () => {
  it("garde la saison 1 : plus d'heure de partage, quand les autres saisons en ont une", async () => {
    const g = await db.query<{ saison: string }>("select saison from internal.duel_saisons_gardees");
    expect(g.rows).toEqual([{ saison: "saison-1" }]);
    const h = await db.query<{ gardee: string | null }>("select internal.duel_saison_partage_le('saison-1')::text as gardee");
    expect(h.rows[0]!.gardee).toBeNull();
    await db.query("insert into internal.sentier_saisons (saison, nom, debut, fin, paliers, pas_par_palier) values ('essai-libre', 'Saison libre', date '2026-08-01', date '2026-08-31', 30, 30)");
    const l = await db.query<{ libre: string | null }>("select internal.duel_saison_partage_le('essai-libre')::text as libre");
    expect(l.rows[0]!.libre).not.toBeNull();
  });

  it("au réveil, ne partage jamais une saison gardée et ne déplace pas sa cagnotte, et partage toujours les autres, sans créer un statère", { timeout: LONG }, async () => {
    // une saison gardée finie depuis longtemps, avec sa cagnotte, et la saison libre (finie, partagée au réveil)
    await db.query("insert into internal.sentier_saisons (saison, nom, debut, fin, paliers, pas_par_palier) values ('essai-gardee', 'Saison gardée', date '2026-09-01', date '2026-09-30', 30, 30)");
    await db.query("insert into internal.duel_saisons_gardees (saison, raison) values ('essai-gardee', 'essai')");
    await db.query("insert into internal.duel_cagnotte_mouvements (saison, nature, montant, ref) values ('essai-gardee', 'part_du_pot', 640, 'essai-g'), ('essai-libre', 'part_du_pot', 90, 'essai-l'), ('saison-1', 'part_du_pot', 1234, 'essai-1')");
    const total = await somme();
    await db.query("select internal.duel_tableau_reveil()");
    await db.query("select internal.duel_tableau_reveil()");
    expect(await somme()).toBe(total);
    const partagees = await db.query<{ saison: string }>("select saison from internal.duel_saisons_partagees where saison in ('essai-gardee', 'essai-libre', 'saison-1') order by saison");
    expect(partagees.rows).toEqual([{ saison: "essai-libre" }]);
    // la saison libre n'avait personne au tableau : sa cagnotte va, comme toujours, à la saison suivante, ici la saison gardée,
    // dont la cagnotte grandit sans jamais se partager
    expect(await cagnotte("essai-gardee")).toBe(640 + 90);
    expect(await cagnotte("saison-1")).toBe(1234);
    expect(await cagnotte("essai-libre")).toBe(0);
  });

  it("l'écran du tableau lit toujours la saison gardée, sans heure de partage", async () => {
    await db.query("update internal.duel_ouvert set ouvert = true, maj_le = now() where id");
    const uid = await nouveauMembre(db);
    const t = lireLeTableau(await commeMembre<unknown>(db, uid, "select public.get_tableau_duel() as r"));
    expect(t).not.toBeNull();
    // la saison se lit toujours (le tableau, la cagnotte), sans heure de partage
    expect(["saison-1", "essai-gardee"]).toContain(t!.saison?.saison);
    expect(t!.saison?.partageLe).toBeNull();
  });
});

describe("le fichier à coller de la cagnotte gardée", () => {
  it("s'installe, se recolle sans rien changer, et le dit", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    for (let fois = 0; fois < 2; fois++) {
      const r = await base.exec(texteAColler());
      expect(r.at(-1)!.rows[0]).toEqual({ controle: ATTENDU });
    }
    await base.close();
  });

  it("s'arrête sans rien changer quand la saison 1 est déjà partagée", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    await base.query("insert into internal.duel_saisons_partagees (saison, cagnotte, verse, reste) values ('saison-1', 0, 0, 0)");
    await expect(base.exec(texteAColler())).rejects.toThrow(/déjà partagée/);
    await base.exec("rollback");
    expect((await base.query<{ t: string | null }>("select to_regclass('internal.duel_saisons_gardees')::text as t")).rows[0]!.t).toBeNull();
    await base.close();
  });
});
