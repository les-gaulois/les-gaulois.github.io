/**
 * Le marché des cadres et des effets (migration 20261130000200, 29 novembre 2026), sur le banc PGlite de toutes les
 * migrations du dépôt : seuls les doubles se vendent, une offre retirée ou finie rend le double, un membre n'achète ni ne
 * demande ce qui est dans sa collection, le prix de référence est celui du rayon (un plafond jusqu'au 27 décembre 2026), et un objet de la garde-robe se vend comme avant.
 * Les réponses passent aussi par les lecteurs de l'écran (`lireMarche`, `lireCoursDuMarche`, `lireFicheDuCours`,
 * `lireMesEchanges`). Rien ne part vers le vrai projet.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { lireCoursDuMarche, lireCroisement, lireFicheDuCours, lireMesEchanges } from "../../src/lib/village/cours-du-marche";
import { lireMarche } from "../../src/lib/village/ecran-marche";
import { baseDeTest, commeMembre, nouveauMembre, texteDeMigration } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = "20261130000200_marche_des_cadres_et_des_effets.sql";

type Reponse = Record<string, unknown> & { ok: boolean; error?: string };
type Chose = { emplacement: string; objet: string };

let db: PGlite;
/** Deux cadres et deux effets communs, et leur prix de référence, celui d'une bannière commune. */
let cadre: Chose;
let autreCadre: Chose;
let effet: Chose;
let autreEffet: Chose;
let reference: number;

const appeler = (uid: string, fn: string, args: unknown[] = []) => commeMembre<Reponse>(db, uid, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as r`, args);
const donner = (uid: string, n: number) => db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, n]);
const solde = async (uid: string) => Number((await db.query<{ s: string }>("select coalesce(sum(montant), 0)::text as s from internal.stateres_mouvements where user_id = $1", [uid])).rows[0]!.s);
/** Un exemplaire de plus : le premier à la collection, les suivants aux doubles (comme un booster). */
const recevoir = (uid: string, c: Chose, n = 1) => db.query(`select internal.cosmetique_donner($1, $2, $3) from generate_series(1, ${n})`, [uid, c.emplacement, c.objet]);
const doubles = async (uid: string, c: Chose) => (await db.query<{ n: number }>("select internal.cosmetique_doubles($1, $2, $3) as n", [uid, c.emplacement, c.objet])).rows[0]!.n;
const possede = async (uid: string, c: Chose) => (await db.query<{ p: boolean }>("select internal.cosmetique_possede($1, $2, $3) as p", [uid, c.emplacement, c.objet])).rows[0]!.p;
const vendre = (uid: string, c: Chose, prix: number) => appeler(uid, "mettre_en_vente", [c.emplacement, c.objet, prix]);
const offreDe = async (uid: string, c: Chose) =>
  (await db.query<{ id: number }>("select id::int from internal.marche_offres where vendeur_id = $1 and emplacement = $2 and objet = $3 and etat = 'ouverte'", [uid, c.emplacement, c.objet])).rows[0]?.id ?? null;
const demandeDe = async (uid: string, c: Chose) =>
  (await db.query<{ id: number }>("select id::int from internal.marche_demandes where acheteur_id = $1 and emplacement = $2 and objet = $3 and etat = 'ouverte'", [uid, c.emplacement, c.objet])).rows[0]?.id ?? null;

describe("le texte de la migration", () => {
  const sql = texteDeMigration(MIGRATION);
  it("n'efface ni ne vide aucune table, colonne ni donnée, et ne retire que deux contraintes", () => {
    // Hors du corps des fonctions (où mettre_en_vente et servir_demande effacent, comme avant, une ligne d'inventaire vide).
    const horsDesFonctions = sql.replace(/\$\$[\s\S]*?\$\$/g, "");
    expect(horsDesFonctions).not.toMatch(/drop table|drop column|truncate|delete from|^\s*update |^\s*insert into/im);
    expect(sql).not.toMatch(/drop table|drop column|truncate|raw_user_meta_data/i);
    expect(sql.match(/drop constraint/gi)?.length).toBe(1);
    expect(sql).toContain("c.confrelid = 'internal.gaulois_objets'::regclass");
  });
  it("ferme chaque fonction à tous, puis n'ouvre les publiques qu'aux comptes connectés", () => {
    for (const [, nom] of sql.matchAll(/create or replace function ([a-z_.]+)\(/g)) {
      expect(sql, nom).toMatch(new RegExp(`revoke all on function ${nom!.replace(".", "\\.")}\\([^)]*\\) from public, anon, authenticated;`));
      if (nom!.startsWith("public.")) expect(sql, nom).toMatch(new RegExp(`grant execute on function ${nom!.replace(".", "\\.")}\\([^)]*\\) to authenticated;`));
      else expect(sql, nom).not.toMatch(new RegExp(`grant execute on function ${nom!.replace(".", "\\.")}\\(`));
    }
  });
});

describe("le marché des cadres et des effets, au serveur", () => {
  beforeAll(async () => {
    db = await baseDeTest();
    const cadres = (await db.query<{ objet: string }>("select cadre as objet from internal.cadres where rarete = 'commun' order by cadre limit 2")).rows;
    const effets = (await db.query<{ objet: string }>("select finition as objet from internal.cartes where rarete = 'commun' order by finition limit 2")).rows;
    [cadre, autreCadre] = cadres.map((c): Chose => ({ emplacement: "cadre", objet: c.objet })) as [Chose, Chose];
    [effet, autreEffet] = effets.map((c): Chose => ({ emplacement: "carte", objet: c.objet })) as [Chose, Chose];
    reference = (await db.query<{ p: number }>("select internal.banniere_prix('commun') as p")).rows[0]!.p;
  }, LONG);

  it("le prix de référence d'un cadre ou d'un effet est le prix d'une bannière de sa rareté", { timeout: LONG }, async () => {
    expect(reference).toBe(200);
    const lus = (await db.query<{ e: string; p: number | null }>("select emplacement as e, internal.marche_plafond(emplacement, objet) as p from (values ($1, $2), ($3, $4), ('cadre', 'inconnu')) v (emplacement, objet)", [cadre!.emplacement, cadre!.objet, effet!.emplacement, effet!.objet])).rows;
    expect(lus.map((l) => l.p)).toEqual([200, 200, null]);
    const legendaire = (await db.query<{ p: number }>("select internal.marche_plafond('cadre', (select cadre from internal.cadres where rarete = 'legendaire' limit 1)) as p")).rows[0]!.p;
    expect(legendaire).toBe(5000);
  });

  it("met en vente un double, jamais l'exemplaire de la collection", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    // Sans le cadre : pas_possede ; avec le seul exemplaire de la collection : pas_de_double.
    expect((await vendre(a, cadre!, 100)).error).toBe("pas_possede");
    await recevoir(a, cadre!);
    expect((await vendre(a, cadre!, 100)).error).toBe("pas_de_double");
    expect(await possede(a, cadre!)).toBe(true);
    await recevoir(a, cadre!, 2);
    expect(await doubles(a, cadre!)).toBe(2);
    // Au-dessus du plus grand nombre permis, ou pas un entier : prix_invalide, rien ne part.
    expect((await vendre(a, cadre!, 1_000_001)).error).toBe("prix_invalide");
    expect((await vendre(a, cadre!, 10.5)).error).toBe("prix_invalide");
    expect(await doubles(a, cadre!)).toBe(2);
    // Plus de plafond : dix fois le prix de référence passe.
    const r = await vendre(a, cadre!, reference * 10);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    expect(await doubles(a, cadre!)).toBe(1);
    expect(await possede(a, cadre!)).toBe(true);
    // La boutique ne montre que les offres d'objets ; l'offre du cadre compte dans la limite des offres, et le double qui
    // reste se dit avec son prix de référence.
    const marche = lireMarche(r);
    expect(marche?.offres).toEqual([]);
    expect(marche?.mesOffresOuvertes).toBe(1);
    expect(marche?.doubles).toEqual([expect.objectContaining({ emplacement: "cadre", objet: cadre!.objet, quantite: 1, prixReference: reference })]);
  });

  it("refuse une vente en mode GOD et rend le double", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    await recevoir(a, effet!, 2);
    await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}'::jsonb)", [a]);
    expect((await vendre(a, effet!, 50)).error).toBe("mode_god");
    expect((await appeler(a, "poser_demande", [autreEffet!.emplacement, autreEffet!.objet, 50])).error).toBe("mode_god");
    await db.query("delete from internal.village_god where user_id = $1", [a]);
    expect(await doubles(a, effet!)).toBe(1);
  });

  it("vend à un autre membre : le prix passe de l'acheteur au vendeur, le cadre entre dans sa collection", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    const b = await nouveauMembre(db);
    await recevoir(a, autreCadre!, 2);
    await donner(b, 1000);
    expect((await vendre(a, autreCadre!, 150)).ok).toBe(true);
    const id = await offreDe(a, autreCadre!);
    // Le vendeur n'achète pas sa propre offre.
    expect((await appeler(a, "acheter_offre", [id])).error).toBe("offre_a_soi");
    const avantA = await solde(a);
    const r = await appeler(b, "acheter_offre", [id]);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    expect(await solde(b)).toBe(1000 - 150);
    expect(await solde(a)).toBe(avantA + 150);
    expect(await possede(b, autreCadre!)).toBe(true);
    expect(await doubles(b, autreCadre!)).toBe(0);
    expect(await doubles(a, autreCadre!)).toBe(0);
    // Le cadre acheté au marché est l'exemplaire de sa collection : il ne repart pas.
    expect((await vendre(b, autreCadre!, 100)).error).toBe("pas_de_double");
    // Rien n'entre dans l'inventaire des objets, rien ne se revend au jeu.
    const inventaire = (await db.query<{ n: number }>("select count(*)::int as n from internal.gaulois_inventaire where user_id = $1", [b])).rows[0]!.n;
    expect(inventaire).toBe(0);
    expect((await appeler(b, "revendre_objet", [autreCadre!.emplacement, autreCadre!.objet, 1])).ok).toBe(false);
  });

  it("refuse d'acheter ou de demander un cadre ou un effet déjà dans sa collection", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    const c = await nouveauMembre(db);
    await recevoir(a, effet!, 2);
    await recevoir(c, effet!);
    await donner(c, 1000);
    expect((await vendre(a, effet!, 80)).ok).toBe(true);
    expect((await appeler(c, "acheter_offre", [await offreDe(a, effet!)])).error).toBe("deja_possede");
    expect((await appeler(c, "poser_demande", [effet!.emplacement, effet!.objet, 80])).error).toBe("deja_possede");
    expect((await appeler(c, "demander_au_marche", [effet!.emplacement, effet!.objet, 80])).error).toBe("deja_possede");
    expect(await solde(c)).toBe(1000);
    // Une chose hors du catalogue ne se demande pas ; au-dessus du plus grand nombre permis non plus.
    expect((await appeler(c, "poser_demande", ["carte", "inconnue", 10])).error).toBe("unknown_objet");
    expect((await appeler(c, "poser_demande", [autreEffet!.emplacement, autreEffet!.objet, 1_000_001])).error).toBe("prix_invalide");
  });

  it("pose une demande, puis un membre la sert avec un double", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    const d = await nouveauMembre(db);
    const sansDouble = await nouveauMembre(db);
    await donner(d, 500);
    const pose = await appeler(d, "poser_demande", [autreEffet!.emplacement, autreEffet!.objet, 120]);
    expect(pose.ok, JSON.stringify(pose)).toBe(true);
    expect(await solde(d)).toBe(500 - 120);
    const id = await demandeDe(d, autreEffet!);
    // Sans l'effet, ou avec le seul exemplaire de sa collection : refusé, rien ne bouge.
    expect((await appeler(sansDouble, "servir_demande", [id])).error).toBe("pas_possede");
    await recevoir(sansDouble, autreEffet!);
    expect((await appeler(sansDouble, "servir_demande", [id])).error).toBe("pas_de_double");
    expect(await possede(sansDouble, autreEffet!)).toBe(true);
    await recevoir(a, autreEffet!, 2);
    const avantA = await solde(a);
    const r = await appeler(a, "servir_demande", [id]);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    expect(r["vendu"]).toEqual({ emplacement: autreEffet!.emplacement, objet: autreEffet!.objet, prix: 120 });
    expect(await solde(a)).toBe(avantA + 120);
    expect(await solde(d)).toBe(500 - 120);
    expect(await possede(d, autreEffet!)).toBe(true);
    expect(await doubles(d, autreEffet!)).toBe(0);
    expect(await doubles(a, autreEffet!)).toBe(0);
    expect(await possede(a, autreEffet!)).toBe(true);
  });

  it("croise seul un ordre déjà là : vendre_au_marche sert la demande, demander_au_marche achète l'offre", { timeout: LONG }, async () => {
    const [vendeur, acheteur, autre] = [await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db)];
    const c: Chose = { emplacement: "cadre", objet: (await db.query<{ c: string }>("select cadre as c from internal.cadres where rarete = 'peu-commun' order by cadre limit 1")).rows[0]!.c };
    await donner(acheteur, 2000);
    await donner(autre, 2000);
    await recevoir(vendeur, c, 3);
    expect((await appeler(acheteur, "poser_demande", [c.emplacement, c.objet, 300])).ok).toBe(true);
    const vente = await appeler(vendeur, "vendre_au_marche", [c.emplacement, c.objet, 250]);
    expect(lireCroisement(vente)).toEqual({ sens: "vente", prix: 300 });
    expect(await possede(acheteur, c)).toBe(true);
    expect(await doubles(vendeur, c)).toBe(1);
    // L'autre sens : une offre posée, puis une demande au même prix ou plus l'achète aussitôt.
    expect((await appeler(vendeur, "vendre_au_marche", [c.emplacement, c.objet, 280])).ok).toBe(true);
    expect(await offreDe(vendeur, c)).not.toBeNull();
    const achat = await appeler(autre, "demander_au_marche", [c.emplacement, c.objet, 400]);
    expect(lireCroisement(achat)).toEqual({ sens: "achat", prix: 280 });
    expect(await possede(autre, c)).toBe(true);
    expect(await solde(autre)).toBe(2000 - 280);
    expect(await doubles(vendeur, c)).toBe(0);
  });

  it("une offre retirée ou finie rend le double à son vendeur, une baisse du prix de référence ne ferme rien", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    const c: Chose = { emplacement: "carte", objet: (await db.query<{ c: string }>("select finition as c from internal.cartes where rarete = 'epique' order by finition limit 1")).rows[0]!.c };
    await recevoir(a, c, 2);
    // Retirée.
    expect((await vendre(a, c, 900)).ok).toBe(true);
    expect(await doubles(a, c)).toBe(0);
    expect((await appeler(a, "retirer_offre", [await offreDe(a, c)])).ok).toBe(true);
    expect(await doubles(a, c)).toBe(1);
    // Finie : son heure passée, la lecture suivante du marché la constate.
    expect((await vendre(a, c, 900)).ok).toBe(true);
    await db.query("update internal.marche_offres set cree_le = now() - interval '15 days', expire_le = now() - interval '1 day' where vendeur_id = $1 and etat = 'ouverte'", [a]);
    const lu = await appeler(a, "get_marche");
    expect(lu.ok).toBe(true);
    expect(await doubles(a, c)).toBe(1);
    expect((await db.query<{ e: string }>("select etat as e from internal.marche_offres where vendeur_id = $1", [a])).rows.map((r) => r.e)).toEqual(["expiree"]);
    // Au-dessus d'un prix de référence baissé : elle reste ouverte (plus de plafond depuis le 27 décembre 2026).
    expect((await vendre(a, c, 1000)).ok).toBe(true);
    await db.query("update internal.village_prix set prix = 400 where rarete = 'epique'");
    try {
      expect((await db.query<{ n: number }>("select internal.marche_fermer_au_dessus_des_prix() as n")).rows[0]!.n).toBe(0);
      expect(await doubles(a, c)).toBe(0);
      expect(await offreDe(a, c)).not.toBeNull();
    } finally {
      await db.query("update internal.village_prix set prix = 500 where rarete = 'epique'");
    }
  });

  it("une demande se ferme seule quand l'acheteur reçoit le cadre par un booster, ses statères reviennent", { timeout: LONG }, async () => {
    const d = await nouveauMembre(db);
    const c: Chose = { emplacement: "cadre", objet: (await db.query<{ c: string }>("select cadre as c from internal.cadres where rarete = 'commun' order by cadre desc limit 1")).rows[0]!.c };
    await donner(d, 300);
    expect((await appeler(d, "poser_demande", [c.emplacement, c.objet, 90])).ok).toBe(true);
    expect(await solde(d)).toBe(210);
    await recevoir(d, c);
    expect((await appeler(d, "get_marche")).ok).toBe(true);
    expect(await solde(d)).toBe(300);
    expect(await demandeDe(d, c)).toBeNull();
  });

  it("refuse en base une offre ou une demande d'une chose inconnue, comme la clé étrangère d'avant", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    for (const [emplacement, objet] of [["cadre", "inconnu"], ["carte", "inconnue"], ["tete", "inconnu"], ["banniere", "soleil"]]) {
      await expect(db.query("insert into internal.marche_offres (vendeur_id, emplacement, objet, prix, origine, expire_le) values ($1, $2, $3, 10, 'achat', now() + interval '1 day')", [a, emplacement, objet])).rejects.toThrow(/chose inconnue/);
      await expect(db.query("insert into internal.marche_demandes (acheteur_id, emplacement, objet, prix, expire_le) values ($1, $2, $3, 10, now() + interval '1 day')", [a, emplacement, objet])).rejects.toThrow(/chose inconnue/);
    }
    const restantes = (await db.query<{ n: number }>("select count(*)::int as n from pg_constraint where contype = 'f' and confrelid = 'internal.gaulois_objets'::regclass and conrelid in ('internal.marche_offres'::regclass, 'internal.marche_demandes'::regclass)")).rows[0]!.n;
    expect(restantes).toBe(0);
  });

  it("le cours, la fiche et mes échanges montrent les cadres et les effets, et les doubles de l'appelant", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    const b = await nouveauMembre(db);
    const c: Chose = { emplacement: "cadre", objet: (await db.query<{ c: string }>("select cadre as c from internal.cadres where rarete = 'mystique' order by cadre limit 1")).rows[0]!.c };
    await recevoir(a, c, 3);
    await donner(b, 5000);
    expect((await vendre(a, c, 1500)).ok).toBe(true);
    expect((await appeler(b, "acheter_offre", [await offreDe(a, c)])).ok).toBe(true);
    expect((await vendre(a, c, 1800)).ok).toBe(true);

    const cours = lireCoursDuMarche(await appeler(a, "get_cours_du_marche"));
    const ligne = cours?.objets.find((o) => o.emplacement === "cadre" && o.objet === c.objet);
    expect(ligne).toMatchObject({ prixBoutique: 2000, meilleureOffre: 1800, offres: 1, enRayon: true, revientLe: null });
    expect(ligne?.ventes.map((v) => v.prix)).toEqual([1500]);
    // Dans le clan : la collection de a et de b, et l'exemplaire en vente ; a n'a plus de double.
    expect(ligne?.exemplaires).toBe(3);
    expect(cours?.parRarete.find((r) => r.rarete === "mystique")?.jours.at(-1)?.part).toBe(75);

    const fiche = lireFicheDuCours(await appeler(a, "get_cours_d_un_objet", [c.emplacement, c.objet]));
    expect(fiche).toMatchObject({ objet: c, prixBoutique: 2000, possede: 1, vendables: 0, offre: null });
    expect(fiche?.joursEnRayon.length).toBe(30);
    const ficheDeB = lireFicheDuCours(await appeler(b, "get_cours_d_un_objet", [c.emplacement, c.objet]));
    expect(ficheDeB).toMatchObject({ possede: 1, vendables: 0, offre: { prix: 1800 } });

    await recevoir(a, c);
    const miens = lireMesEchanges(await appeler(a, "get_mes_echanges"));
    expect(miens?.offres).toEqual([expect.objectContaining({ emplacement: "cadre", objet: c.objet, prix: 1800 })]);
    expect(miens?.historique).toEqual([expect.objectContaining({ emplacement: "cadre", objet: c.objet, prix: 1500, sens: "vente" })]);
    expect(miens?.doubles).toEqual([expect.objectContaining({ emplacement: "cadre", objet: c.objet, quantite: 1, prixReference: 2000 })]);
    // Les doubles d'un membre ne se lisent jamais chez un autre.
    expect(lireMesEchanges(await appeler(b, "get_mes_echanges"))?.doubles).toEqual([]);
  });

  it("le tableau de la Direction compte les cadres et les effets à leur rareté", { timeout: LONG }, async () => {
    const officier = await nouveauMembre(db);
    await db.query("update public.profiles set role = 'officer' where user_id = $1", [officier]);
    const r = await appeler(officier, "get_village_marche");
    expect(r.ok, JSON.stringify(r)).toBe(true);
    const ouvert = r["ouvert"] as { par_rarete: Record<string, { offres: number }> };
    expect(ouvert.par_rarete["mystique"]!.offres).toBeGreaterThanOrEqual(1);
    const prix30 = r["prix_30"] as { rarete: string; ventes: number }[];
    expect(prix30.find((p) => p.rarete === "mystique")?.ventes).toBeGreaterThanOrEqual(1);
    const ventes = r["dernieres_ventes"] as { emplacement: string; hors_rayon: boolean | null }[];
    expect(ventes.filter((v) => v.emplacement === "cadre" || v.emplacement === "carte").every((v) => v.hors_rayon === false)).toBe(true);
    const lus = (await db.query<{ rarete: string }>("select distinct rarete from internal.marche_ventes_30() where emplacement in ('cadre', 'carte')")).rows;
    expect(lus.length).toBeGreaterThan(0);
    expect(lus.every((v) => ["commun", "peu-commun", "epique", "mystique", "legendaire"].includes(v.rarete))).toBe(true);
  });

  it("un objet de la garde-robe se vend, s'achète et se demande comme avant", { timeout: LONG }, async () => {
    const a = await nouveauMembre(db);
    const b = await nouveauMembre(db);
    const objet = (await db.query<Chose>("select emplacement, objet from internal.gaulois_objets where not gratuit and rarete = 'commun' order by emplacement, objet limit 2")).rows;
    const prix = (await db.query<{ p: number }>("select prix as p from internal.village_prix where rarete = 'commun'")).rows[0]!.p;
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche) values ($1, $2, $3, 1, 'achat', 0)", [a, objet[0]!.emplacement, objet[0]!.objet]);
    await donner(b, 1000);
    expect((await vendre(a, objet[0]!, 1_000_001)).error).toBe("prix_invalide");
    expect((await vendre(a, objet[0]!, prix)).ok).toBe(true);
    const r = await appeler(b, "acheter_offre", [await offreDe(a, objet[0]!)]);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    const ligne = (await db.query<{ quantite: number; du_marche: number; origine: string }>("select quantite, du_marche, origine from internal.gaulois_inventaire where user_id = $1 and emplacement = $2 and objet = $3", [b, objet[0]!.emplacement, objet[0]!.objet])).rows[0];
    expect(ligne).toEqual({ quantite: 1, du_marche: 1, origine: "marche" });
    // Acheté au marché : il ne repart pas ; déjà à soi : ni acheté ni demandé.
    expect((await vendre(b, objet[0]!, 10)).error).toBe("achete_au_marche");
    expect((await appeler(b, "poser_demande", [objet[0]!.emplacement, objet[0]!.objet, 10])).error).toBe("deja_possede");
    // Une demande servie, comme avant.
    expect((await appeler(b, "poser_demande", [objet[1]!.emplacement, objet[1]!.objet, 30])).ok).toBe(true);
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche) values ($1, $2, $3, 1, 'pochette', 0)", [a, objet[1]!.emplacement, objet[1]!.objet]);
    expect((await appeler(a, "servir_demande", [await demandeDe(b, objet[1]!)])).ok).toBe(true);
    expect((await db.query("select 1 from internal.gaulois_inventaire where user_id = $1 and emplacement = $2 and objet = $3", [a, objet[1]!.emplacement, objet[1]!.objet])).rows.length).toBe(0);
    // Le marché ne dit aucun double à un membre qui n'en a pas.
    expect(lireMarche(await appeler(a, "get_marche"))?.doubles).toEqual([]);
  });
});
