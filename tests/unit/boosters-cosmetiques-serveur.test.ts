/**
 * Les boosters des cadres et des effets (migration 20261130000100, 29 novembre 2026), sur le banc PGlite de toutes les
 * migrations du dépôt : le prix et les chances, le débit, le premier exemplaire à la collection et les suivants aux doubles,
 * les refus (prix changé, genre inconnu, mode GOD, compte pas validé, solde trop court), et le retrait d'un double.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { baseDeTest, commeMembre, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;

interface Ouverture {
  ok: boolean;
  error?: string;
  solde: number;
  genre: string;
  chose: string;
  rarete: string;
  double: boolean;
  doubles: number;
}

interface Boosters {
  ok: boolean;
  prix: number;
  chances: Record<string, number>;
  valeurs: Record<string, number>;
  peut_acheter: boolean;
  god: boolean;
  solde: number;
  cadre: { possedes: string[]; doubles: Record<string, number> };
  carte: { possedes: string[]; doubles: Record<string, number> };
}

let base: PGlite;

const donner = (uid: string, montant: number) => base.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, montant]);
const ouvrir = (uid: string, genre: string, prix = 400) => commeMembre<Ouverture>(base, uid, "select public.ouvrir_booster_cosmetique($1, $2) as r", [genre, prix]);
const lire = (uid: string) => commeMembre<Boosters>(base, uid, "select public.get_boosters_cosmetiques() as r");

describe("Les boosters des cadres et des effets", () => {
  beforeAll(async () => {
    base = await baseDeTest();
  }, LONG);

  it("dit le prix, les chances du booster surprise et les prix d'aujourd'hui", { timeout: LONG }, async () => {
    const uid = await nouveauMembre(base);
    const b = await lire(uid);
    expect(b.ok).toBe(true);
    expect(b.prix).toBe(400);
    expect(b.chances).toEqual({ commun: 50, "peu-commun": 30, epique: 13, mystique: 5, legendaire: 2 });
    expect(b.valeurs).toMatchObject({ commun: 200, "peu-commun": 500, epique: 1000, mystique: 2000, legendaire: 5000 });
    expect(b.peut_acheter).toBe(true);
    expect(b.god).toBe(false);
    expect(b.cadre).toEqual({ possedes: [], doubles: {} });
    expect(b.carte).toEqual({ possedes: [], doubles: {} });
  });

  it("débite 400 statères, donne le premier exemplaire à la collection et les suivants aux doubles", { timeout: LONG }, async () => {
    const uid = await nouveauMembre(base);
    await donner(uid, 40 * 400);
    let solde = 40 * 400;
    const vus = new Map<string, number>();
    for (let i = 0; i < 30; i++) {
      const genre = i % 2 ? "carte" : "cadre";
      const r = await ouvrir(uid, genre);
      expect(r.ok, JSON.stringify(r)).toBe(true);
      solde -= 400;
      expect(r.solde).toBe(solde);
      expect(r.genre).toBe(genre);
      const cle = `${genre}/${r.chose}`;
      const avant = vus.get(cle) ?? 0;
      expect(r.double).toBe(avant > 0);
      expect(r.doubles).toBe(avant);
      vus.set(cle, avant + 1);
    }
    const b = await lire(uid);
    for (const genre of ["cadre", "carte"] as const) {
      const miens = [...vus].filter(([c]) => c.startsWith(`${genre}/`));
      expect(b[genre].possedes.length).toBe(miens.length);
      for (const [c, n] of miens) {
        const id = c.slice(genre.length + 1);
        expect(b[genre].possedes).toContain(id);
        expect(b[genre].doubles[id] ?? 0).toBe(n - 1);
      }
    }
    // Le journal : une ligne « pochette » par booster, au nom de ce qui est sorti.
    const lignes = (await base.query<{ n: number }>("select count(*)::int as n from internal.stateres_mouvements where user_id = $1 and nature = 'pochette' and montant = -400 and ref ~ '^(cadre|carte)/'", [uid])).rows[0]!.n;
    expect(lignes).toBe(30);
  });

  it("tire chaque rareté à peu près à sa chance", { timeout: LONG }, async () => {
    const compte = new Map<string, number>();
    const n = 4000;
    const r = await base.query<{ rarete: string; n: number }>(
      `select internal.cosmetique_rarete('cadre', internal.booster_cosmetiques_tirer('cadre')) as rarete, count(*)::int as n
       from generate_series(1, ${n}) group by 1`,
    );
    for (const l of r.rows) compte.set(l.rarete, l.n);
    const attendu = { commun: 50, "peu-commun": 30, epique: 13, mystique: 5, legendaire: 2 };
    for (const [rarete, pc] of Object.entries(attendu)) {
      const vu = ((compte.get(rarete) ?? 0) / n) * 100;
      expect(Math.abs(vu - pc), `${rarete} : ${vu.toFixed(1)} %`).toBeLessThan(3.5);
    }
  });

  it("refuse un prix changé, un genre inconnu, le mode GOD, un compte pas validé et un solde trop court", { timeout: LONG }, async () => {
    const uid = await nouveauMembre(base);
    await donner(uid, 1000);
    expect((await ouvrir(uid, "cadre", 300)).error).toBe("prix_change");
    expect((await ouvrir(uid, "banniere")).error).toBe("genre_inconnu");
    await base.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}'::jsonb)", [uid]);
    expect((await ouvrir(uid, "carte")).error).toBe("mode_god");
    await base.query("delete from internal.village_god where user_id = $1", [uid]);
    const pasValide = await nouveauMembre(base, { valide: false });
    expect((await ouvrir(pasValide, "cadre")).error).toBe("not_validated");
    const pauvre = await nouveauMembre(base);
    expect((await ouvrir(pauvre, "cadre")).error).toBe("solde_insuffisant");
    // Rien n'a été donné ni débité.
    const n = (await base.query<{ n: number }>("select count(*)::int as n from internal.gaulois_cadres where user_id = any($1)", [[uid, pasValide, pauvre]])).rows[0]!.n;
    expect(n).toBe(0);
  });

  it("donne et retire un double, jamais le premier exemplaire", { timeout: LONG }, async () => {
    const uid = await nouveauMembre(base);
    const donne = async () => (await base.query<{ d: boolean }>("select internal.cosmetique_donner($1, 'cadre', 'soleil') as d", [uid])).rows[0]!.d;
    expect(await donne()).toBe(false);
    expect(await donne()).toBe(true);
    expect(await donne()).toBe(true);
    const doubles = async () => (await base.query<{ n: number }>("select internal.cosmetique_doubles($1, 'cadre', 'soleil') as n", [uid])).rows[0]!.n;
    expect(await doubles()).toBe(2);
    await base.query("select internal.cosmetique_retirer_double($1, 'cadre', 'soleil')", [uid]);
    await base.query("select internal.cosmetique_retirer_double($1, 'cadre', 'soleil')", [uid]);
    expect(await doubles()).toBe(0);
    await expect(base.query("select internal.cosmetique_retirer_double($1, 'cadre', 'soleil')", [uid])).rejects.toThrow(/pas_de_double/);
    const possede = (await base.query<{ p: boolean }>("select internal.cosmetique_possede($1, 'cadre', 'soleil') as p", [uid])).rows[0]!.p;
    expect(possede).toBe(true);
    await base.query("select internal.cosmetique_donner($1, 'carte', 'bulles')", [uid]);
    await base.query("select internal.cosmetique_donner($1, 'carte', 'bulles')", [uid]);
    // La sauvegarde (export_site, version 14) garde les doubles.
    const sauvegarde = (await base.query<{ r: { version: number; cosmetiques_doubles: { user_id: string; genre: string; chose: string; quantite: number }[] } }>("select public.export_site() as r")).rows[0]!.r;
    expect(sauvegarde.version).toBe(14);
    expect(sauvegarde.cosmetiques_doubles.filter((d) => d.user_id === uid).map((d) => [d.genre, d.chose, d.quantite])).toEqual([["carte", "bulles", 1]]);
    await expect(base.query("select internal.cosmetique_donner($1, 'carte', 'inconnue')", [uid])).rejects.toThrow(/chose_inconnue/);
  });

  it("garde le catalogue de la garde-robe : un objet que le marché nomme ne s'efface pas", { timeout: LONG }, async () => {
    const uid = await nouveauMembre(base);
    const o = (await base.query<{ emplacement: string; objet: string }>("select emplacement, objet from internal.gaulois_objets where not gratuit and rarete is not null order by emplacement, objet limit 1")).rows[0]!;
    await base.query("insert into internal.marche_offres (vendeur_id, emplacement, objet, prix, origine, expire_le) values ($1, $2, $3, 10, 'achat', now() + interval '1 day')", [uid, o.emplacement, o.objet]);
    await expect(base.query("delete from internal.gaulois_objets where emplacement = $1 and objet = $2", [o.emplacement, o.objet])).rejects.toThrow(/nommé par le marché/);
    await expect(base.query("update internal.gaulois_objets set objet = objet || '-x' where emplacement = $1 and objet = $2", [o.emplacement, o.objet])).rejects.toThrow(/nommé par le marché/);
    await base.query("update internal.gaulois_objets set rarete = rarete where emplacement = $1 and objet = $2", [o.emplacement, o.objet]);
    await expect(base.query("insert into internal.marche_offres (vendeur_id, emplacement, objet, prix, origine, expire_le) values ($1, 'cadre', 'inconnu', 10, 'achat', now() + interval '1 day')", [uid])).rejects.toThrow(/chose inconnue du marché/);
  });

  it("n'est ouvert qu'aux membres connectés", { timeout: LONG }, async () => {
    const anon = (await base.query<{ p: boolean }>("select has_function_privilege('anon', 'public.ouvrir_booster_cosmetique(text, integer)', 'execute') as p")).rows[0]!.p;
    expect(anon).toBe(false);
    const membre = (await base.query<{ p: boolean }>("select has_function_privilege('authenticated', 'public.get_boosters_cosmetiques()', 'execute') as p")).rows[0]!.p;
    expect(membre).toBe(true);
  });
});
