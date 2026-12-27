/**
 * Le marché à part (migration 20261129008000_marche_cours_et_ordres_croises), joué sur le banc PGlite : toutes les migrations
 * du dépôt, puis des membres d'essai qui vendent, demandent et lisent le cours. Rien ne part vers le vrai projet.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { lireCoursDuMarche, lireCroisement, lireFicheDuCours, lireMesEchanges } from "../../src/lib/village/cours-du-marche";
import { ATTENDU, texteAColler } from "../../scripts/a-coller-marche-cours";
import { baseDeTest, commeMembre, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const MIGRATION = "20261129008000_marche_cours_et_ordres_croises.sql";
type Reponse = Record<string, unknown> & { ok: boolean; error?: string };

let db: PGlite;
let objets: { emplacement: string; objet: string }[];
let reference: number;

const appeler = (uid: string, fn: string, args: unknown[] = []) =>
  commeMembre<Reponse>(db, uid, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as r`, args);
const donner = (uid: string, n: number) => db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, n]);
const poser = (uid: string, o: { emplacement: string; objet: string }) =>
  db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche) values ($1, $2, $3, 1, 'achat', 0)", [uid, o.emplacement, o.objet]);
const solde = async (uid: string) => Number((await db.query<{ s: string }>("select coalesce(sum(montant), 0)::text as s from internal.stateres_mouvements where user_id = $1", [uid])).rows[0]!.s);
const possede = async (uid: string, o: { emplacement: string; objet: string }) =>
  (await db.query("select 1 from internal.gaulois_inventaire where user_id = $1 and emplacement = $2 and objet = $3", [uid, o.emplacement, o.objet])).rows.length > 0;

describe("le texte de la migration", () => {
  const sql = texteDeMigration(MIGRATION);
  it("n'efface ni ne vide rien, et ne remplace aucune fonction d'avant", () => {
    expect(sql).not.toMatch(/drop table|drop column|truncate|delete from|raw_user_meta_data/i);
    for (const ancienne of ["mettre_en_vente", "poser_demande", "acheter_offre", "servir_demande", "marche_json", "marche_expirer"]) {
      expect(sql).not.toMatch(new RegExp(`create or replace function [a-z]+\\.${ancienne}\\(`));
    }
  });
  it("compte l'appel et vérifie le compte avant le verrou, et crédite les points avant de chercher une offre", () => {
    const corps = (nom: string) => sql.slice(sql.indexOf(`create or replace function public.${nom}(`), sql.indexOf("end $$;", sql.indexOf(`create or replace function public.${nom}(`)));
    for (const nom of ["demander_au_marche", "vendre_au_marche"]) {
      const c = corps(nom);
      expect(c.indexOf("internal.limit_exceeded()"), nom).toBeGreaterThan(-1);
      expect(c.indexOf("internal.limit_exceeded()"), nom).toBeLessThan(c.indexOf("internal.marche_membre()"));
      expect(c.indexOf("internal.marche_membre()"), nom).toBeLessThan(c.indexOf("internal.marche_verrou()"));
    }
    const d = corps("demander_au_marche");
    expect(d.indexOf("internal.crediter_stateres(v_uid)")).toBeGreaterThan(d.indexOf("internal.marche_verrou()"));
    expect(d.indexOf("internal.crediter_stateres(v_uid)")).toBeLessThan(d.indexOf("internal.marche_offres_visibles()"));
  });

  it("ferme chaque fonction à tous, puis n'ouvre les publiques qu'aux comptes connectés", () => {
    for (const [, nom] of sql.matchAll(/create or replace function ([a-z_.]+)\(/g)) {
      expect(sql, nom).toMatch(new RegExp(`revoke all on function ${nom!.replace(".", "\\.")}\\([^)]*\\) from public, anon, authenticated;`));
      if (nom!.startsWith("public.")) expect(sql, nom).toMatch(new RegExp(`grant execute on function ${nom!.replace(".", "\\.")}\\([^)]*\\) to authenticated;`));
      else expect(sql, nom).not.toMatch(new RegExp(`grant execute on function ${nom!.replace(".", "\\.")}\\(`));
    }
  });
});

describe("le marché à part, au serveur", () => {
  let a: string;
  let b: string;
  let c: string;
  beforeAll(async () => {
    db = await baseDeTest();
    objets = (await db.query<{ emplacement: string; objet: string }>("select o.emplacement, o.objet from internal.gaulois_objets o where not o.gratuit and o.rarete = 'commun' order by o.emplacement, o.objet limit 4")).rows;
    reference = (await db.query<{ prix: number }>("select prix from internal.village_prix where rarete = 'commun'")).rows[0]!.prix;
    a = await nouveauMembre(db);
    b = await nouveauMembre(db);
    c = await nouveauMembre(db);
    await donner(b, 1000);
    await donner(c, 1000);
    for (const o of objets) await poser(a, o);
  }, 60_000);

  it("refuse un visiteur et un compte pas encore validé, et n'ouvre rien aux visiteurs", async () => {
    const attente = await nouveauMembre(db, { valide: false });
    expect((await appeler(attente, "get_cours_du_marche")).error).toBe("not_validated");
    expect((await commeMembre<Reponse>(db, "", "select public.get_mes_echanges() as r")).error).toBe("not_signed_in");
    for (const f of ["get_cours_du_marche()", "get_cours_d_un_objet(text, text)", "get_mes_echanges()", "demander_au_marche(text, text, numeric)", "vendre_au_marche(text, text, numeric)"]) {
      expect((await db.query<{ v: boolean }>(`select has_function_privilege('anon', 'public.${f}', 'execute') as v`)).rows[0]!.v, f).toBe(false);
      expect((await db.query<{ v: boolean }>(`select has_function_privilege('authenticated', 'public.${f}', 'execute') as v`)).rows[0]!.v, f).toBe(true);
    }
    expect((await appeler(a, "get_cours_d_un_objet", ["tete", "pas-un-objet"])).error).toBe("unknown_objet");
    for (const f of ["demander_au_marche", "vendre_au_marche"]) expect((await appeler(attente, f, [objets[0]!.emplacement, objets[0]!.objet, 50])).error, f).toBe("not_validated");
  });

  it("une offre sans demande en face reste au marché", async () => {
    const r = await appeler(a, "vendre_au_marche", [objets[0]!.emplacement, objets[0]!.objet, 80]);
    expect(r.ok).toBe(true);
    expect(r["croise"]).toBeUndefined();
    expect(await possede(a, objets[0]!)).toBe(false);
  });

  it("une demande à ce prix ou plus achète aussitôt, au prix de l'offre", async () => {
    const r = await appeler(b, "demander_au_marche", [objets[0]!.emplacement, objets[0]!.objet, 100]);
    expect(r.ok).toBe(true);
    expect(r["croise"]).toEqual({ sens: "achat", emplacement: objets[0]!.emplacement, objet: objets[0]!.objet, prix: 80 });
    expect(await possede(b, objets[0]!)).toBe(true);
    expect(await solde(b)).toBe(920);
    expect(await solde(a)).toBe(80);
    expect((r["demandes"] as unknown[]).length).toBe(0);
  });

  it("une offre à ce prix ou moins vend aussitôt, au prix de la demande", async () => {
    const posee = await appeler(c, "demander_au_marche", [objets[1]!.emplacement, objets[1]!.objet, 90]);
    expect(posee.ok).toBe(true);
    expect(posee["croise"]).toBeUndefined();
    expect(posee["mis_de_cote"]).toBe(90);
    const r = await appeler(a, "vendre_au_marche", [objets[1]!.emplacement, objets[1]!.objet, 50]);
    expect(r.ok).toBe(true);
    expect(r["croise"]).toEqual({ sens: "vente", emplacement: objets[1]!.emplacement, objet: objets[1]!.objet, prix: 90 });
    expect(await possede(c, objets[1]!)).toBe(true);
    expect(await solde(a)).toBe(170);
    expect(await solde(c)).toBe(910);
  });

  it("deux prix qui ne se rencontrent pas restent chacun de leur côté", async () => {
    const o = objets[2]!;
    expect((await appeler(c, "demander_au_marche", [o.emplacement, o.objet, 60])).ok).toBe(true);
    const r = await appeler(a, "vendre_au_marche", [o.emplacement, o.objet, 70]);
    expect(r.ok).toBe(true);
    expect(r["croise"]).toBeUndefined();
    const fiche = await appeler(b, "get_cours_d_un_objet", [o.emplacement, o.objet]);
    expect(fiche["offres"]).toEqual([{ prix: 70, nombre: 1 }]);
    expect(fiche["demandes"]).toEqual([{ prix: 60, nombre: 1 }]);
    expect((fiche["offre"] as { prix: number }).prix).toBe(70);
    expect((fiche["demande"] as { prix: number }).prix).toBe(60);
    // Ses propres ordres ne se proposent pas à soi-même.
    expect((await appeler(a, "get_cours_d_un_objet", [o.emplacement, o.objet]))["offre"]).toBeNull();
    expect((await appeler(c, "get_cours_d_un_objet", [o.emplacement, o.objet]))["demande"]).toBeNull();
    expect(fiche["prix_boutique"]).toBe(reference);
    expect((fiche["jours_en_rayon"] as string[]).length).toBeGreaterThan(0);
  });

  it("garde ses refus : un prix au-dessus du plus grand nombre permis ne croise rien et se refuse", async () => {
    const o = objets[3]!;
    const r = await appeler(a, "vendre_au_marche", [o.emplacement, o.objet, 1_000_001]);
    expect(r.error).toBe("prix_invalide");
    expect(await possede(a, o)).toBe(true);
  });

  it("une demande au-dessus du plus grand nombre permis ne croise rien et se refuse", async () => {
    const o = objets[2]!;
    const r = await appeler(b, "demander_au_marche", [o.emplacement, o.objet, 1_000_001]);
    expect(r.error).toBe("prix_invalide");
    expect(await possede(b, o)).toBe(false);
  });

  it("compte un exemplaire porté comme gardé : deux exemplaires dont un porté, un seul à vendre", async () => {
    const o = objets[3]!;
    await db.query("update internal.gaulois_inventaire set quantite = 2 where user_id = $1 and emplacement = $2 and objet = $3", [a, o.emplacement, o.objet]);
    await db.query("update internal.gaulois set tenue = jsonb_build_object($2::text, $3::text) where user_id = $1", [a, o.emplacement, o.objet]);
    try {
      expect(lireFicheDuCours(await appeler(a, "get_cours_d_un_objet", [o.emplacement, o.objet]))).toMatchObject({ possede: 2, vendables: 1 });
    } finally {
      await db.query("update internal.gaulois_inventaire set quantite = 1 where user_id = $1 and emplacement = $2 and objet = $3", [a, o.emplacement, o.objet]);
      await db.query("update internal.gaulois set tenue = '{}'::jsonb where user_id = $1", [a]);
    }
  });

  it("un compte en essai du mode GOD ne croise rien", async () => {
    const o = objets[2]!;
    await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}'::jsonb)", [b]);
    try {
      const r = await appeler(b, "demander_au_marche", [o.emplacement, o.objet, 100]);
      expect(r.error).toBe("mode_god");
      expect((await appeler(b, "get_cours_d_un_objet", [o.emplacement, o.objet]))["offres"]).toEqual([{ prix: 70, nombre: 1 }]);
    } finally {
      await db.query("delete from internal.village_god where user_id = $1", [b]);
    }
  });

  it("le cours dit les ventes au jour, sans nom ni heure, par objet, par rareté et par jour", async () => {
    const cours = await appeler(c, "get_cours_du_marche");
    expect(cours.ok).toBe(true);
    const texte = JSON.stringify(cours);
    for (const uid of [a, b, c]) expect(texte).not.toContain(uid);
    expect(texte).not.toMatch(/vendeur|acheteur|ferme_le|cree_le/);
    expect(cours["semaine"]).toEqual({ ventes: 2, stateres: 170, ventes_avant: 0, stateres_avant: 0 });
    const lignes = cours["objets"] as { emplacement: string; objet: string; ventes: { jour: string; prix: number }[]; meilleure_offre: number | null; meilleure_demande: number | null; prix_7: number | null; en_rayon: boolean; exemplaires: number }[];
    const ligne = (o: { emplacement: string; objet: string }) => lignes.find((l) => l.emplacement === o.emplacement && l.objet === o.objet)!;
    expect(ligne(objets[0]!).ventes.map((v) => v.prix)).toEqual([80]);
    expect(ligne(objets[0]!).ventes[0]!.jour).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ligne(objets[0]!).prix_7).toBe(80);
    expect(ligne(objets[1]!).ventes.map((v) => v.prix)).toEqual([90]);
    expect(ligne(objets[2]!)).toMatchObject({ ventes: [], meilleure_offre: 70, meilleure_demande: 60 });
    expect(ligne(objets[0]!).exemplaires).toBe(1);
    expect(lignes.find((l) => l.objet === objets[3]!.objet && l.emplacement === objets[3]!.emplacement)).toBeUndefined();
    const commun = (cours["par_rarete"] as { rarete: string; part_7: number | null }[]).find((r) => r.rarete === "commun")!;
    expect(commun.part_7).toBe(Math.round(((80 / reference) * 100 + (90 / reference) * 100) / 2));
    const jours = cours["par_jour"] as { jour: string; ventes: number; stateres: number }[];
    expect(jours.at(-1)).toMatchObject({ ventes: 2, stateres: 170 });
    expect(cours["depuis"]).toBe(cours["aujourdhui"]);
    // L'écran lit la réponse telle quelle : le contrat tient entre le SQL et `cours-du-marche.ts`.
    const lu = lireCoursDuMarche(cours)!;
    expect(lu).not.toBeNull();
    expect(lu.semaine).toEqual({ ventes: 2, stateres: 170, ventesAvant: 0, stateresAvant: 0 });
    expect(lu.objets.find((o) => o.objet === objets[0]!.objet && o.emplacement === objets[0]!.emplacement)).toMatchObject({ prixBoutique: reference, prix7: 80, enRayon: expect.any(Boolean) });
    expect(lu.parRarete.map((r) => r.rarete)).toContain("commun");
  });

  it("la fiche et le croisement se lisent aussi à l'écran", async () => {
    const o = objets[2]!;
    const fiche = lireFicheDuCours(await appeler(b, "get_cours_d_un_objet", [o.emplacement, o.objet]))!;
    expect(fiche).toMatchObject({ prixBoutique: reference, carnet: { offres: [{ prix: 70, nombre: 1 }], demandes: [{ prix: 60, nombre: 1 }] }, possede: 0, vendables: 0 });
    expect(fiche.offre?.prix).toBe(70);
    expect(fiche.joursEnRayon.length).toBeGreaterThan(0);
    // Le vendeur a un autre exemplaire d'un objet : il peut le vendre.
    const autre = objets[3]!;
    const sienne = lireFicheDuCours(await appeler(a, "get_cours_d_un_objet", [autre.emplacement, autre.objet]))!;
    expect(sienne).toMatchObject({ possede: 1, vendables: 1 });
    expect(lireCroisement({ ok: true, croise: { sens: "achat", prix: 80 } })).toEqual({ sens: "achat", prix: 80 });
    expect(lireCroisement({ ok: true })).toBeNull();
  });

  it("mes échanges ne disent que les siens", async () => {
    const miens = await appeler(a, "get_mes_echanges");
    expect(miens.ok).toBe(true);
    expect((miens["historique"] as { sens: string; prix: number }[]).map((h) => [h.sens, h.prix])).toEqual([
      ["vente", 90],
      ["vente", 80],
    ]);
    expect((miens["offres"] as { prix: number }[]).map((o) => o.prix)).toEqual([70]);
    expect(miens["solde"]).toBe(170);
    expect(lireMesEchanges(miens)).toMatchObject({ solde: 170, offres: [{ prix: 70 }], historique: [{ sens: "vente", prix: 90 }, { sens: "vente", prix: 80 }] });
    const deB = await appeler(b, "get_mes_echanges");
    expect((deB["historique"] as { sens: string }[]).map((h) => h.sens)).toEqual(["achat"]);
    expect(deB["offres"]).toEqual([]);
  });

  it("ne crée ni ne retire aucun statère : tout ce qui est payé est reçu", async () => {
    const total = Number((await db.query<{ s: string }>("select coalesce(sum(montant), 0)::text as s from internal.stateres_mouvements where user_id = any($1)", [[a, b, c]])).rows[0]!.s);
    // Les statères d'une demande encore ouverte sont mis de côté : débités du solde, ils restent dus à leur acheteur.
    const misDeCote = Number((await db.query<{ s: string }>("select coalesce(sum(prix), 0)::text as s from internal.marche_demandes where etat = 'ouverte' and acheteur_id = any($1)", [[a, b, c]])).rows[0]!.s);
    expect(misDeCote).toBe(60);
    expect(total + misDeCote).toBe(2000);
  });
});

describe("le fichier à coller", () => {
  it("collé deux fois après les autres migrations, installe les fonctions et dit « installé »", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    for (let fois = 0; fois < 2; fois++) {
      const resultats = await base.exec(texteAColler());
      expect((resultats.at(-1)!.rows[0] as { controle: string }).controle).toBe(ATTENDU);
    }
    expect(texteAColler()).toContain(texteDeMigration(MIGRATION).trimEnd());
  }, 60_000);
});
