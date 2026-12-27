/**
 * Le booster des bannières de la boutique (migration 20261130004000, 30 novembre 2026), sur le banc PGlite de toutes les
 * migrations du dépôt : jamais un trésor, « fanion/<id> » au journal sans prendre un booster des trésors gagné à la loterie,
 * le premier exemplaire à la collection et les doubles à part, un double vendu au marché, et les trésors toujours refusés au
 * marché.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { baseDeTest, commeMembre, nouveauMembre, texteDeMigration } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = "20261130004000_booster_des_bannieres.sql";

interface Reponse {
  ok: boolean;
  error?: string;
  solde?: number;
  genre?: string;
  chose?: string;
  rarete?: string;
  double?: boolean;
  doubles?: number;
  banniere?: { possedes: string[]; doubles: Record<string, number> };
}

let base: PGlite;
const appeler = (uid: string, fn: string, args: unknown[] = []) => commeMembre<Reponse>(base, uid, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as r`, args);
const donner = (uid: string, n: number) => base.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, n]);
const ouvrir = (uid: string) => appeler(uid, "ouvrir_booster_cosmetique", ["banniere", 400]);

describe("le texte de la migration", () => {
  it("ne remplace que des fonctions, n'efface aucune ligne, garde les droits", () => {
    const sql = texteDeMigration(MIGRATION);
    expect(sql).not.toMatch(/\b(delete from|drop table|drop column|truncate|update internal|update public)\b/i);
    expect(sql).toContain("grant execute on function public.ouvrir_booster_cosmetique(text, integer) to authenticated;");
    expect(sql).toContain("revoke all on function public.ouvrir_booster_cosmetique(text, integer) from public, anon, authenticated;");
  });
});

describe("le booster des bannières de la boutique", () => {
  beforeAll(async () => {
    base = await baseDeTest();
  }, LONG);

  it("ne donne que des bannières de la boutique, écrit « fanion/<id> » et laisse le booster des trésors gagné", { timeout: LONG }, async () => {
    const uid = await nouveauMembre(base);
    await donner(uid, 40 * 400);
    await base.query("insert into internal.loterie_bons (user_id, pochette, nombre) values ($1, 'bannieres', 1)", [uid]);
    const tresors = new Set((await base.query<{ b: string }>("select banniere as b from internal.bannieres where pochette")).rows.map((r) => r.b));
    const vus = new Map<string, number>();
    for (let i = 0; i < 40; i++) {
      const r = await ouvrir(uid);
      expect(r.ok, JSON.stringify(r)).toBe(true);
      expect(r.genre).toBe("banniere");
      expect(tresors.has(r.chose!)).toBe(false);
      const avant = vus.get(r.chose!) ?? 0;
      expect(r.double).toBe(avant > 0);
      vus.set(r.chose!, avant + 1);
    }
    expect((await appeler(uid, "get_boosters_cosmetiques")).banniere!.possedes.length).toBe(vus.size);
    // Exactement 40 fois 400 statères débités : rien de rendu, rien de créé.
    const solde = (await base.query<{ s: number }>("select solde as s from internal.stateres_soldes where user_id = $1", [uid])).rows[0]!.s;
    expect(solde).toBe(0);
    const refs = (await base.query<{ ref: string }>("select ref from internal.stateres_mouvements where user_id = $1 and nature = 'pochette'", [uid])).rows.map((r) => r.ref);
    expect(refs).toHaveLength(40);
    for (const ref of refs) expect(ref).toMatch(/^fanion\/[a-z]+(-[a-z]+)*$/);
    const bon = (await base.query<{ n: number }>("select nombre as n from internal.loterie_bons where user_id = $1 and pochette = 'bannieres'", [uid])).rows[0]!.n;
    expect(bon).toBe(1);
  });

  it("tire chaque rareté à peu près à sa chance, sans jamais un trésor", { timeout: LONG }, async () => {
    const r = await base.query<{ rarete: string | null; n: number }>(
      "select internal.cosmetique_rarete('banniere', internal.booster_cosmetiques_tirer('banniere')) as rarete, count(*)::int as n from generate_series(1, 4000) group by 1",
    );
    const compte = new Map(r.rows.map((l) => [l.rarete, l.n]));
    expect(compte.has(null)).toBe(false);
    for (const [rarete, pc] of Object.entries({ commun: 50, "peu-commun": 30, epique: 13, mystique: 5, legendaire: 2 })) {
      const vu = ((compte.get(rarete) ?? 0) / 4000) * 100;
      expect(Math.abs(vu - pc), `${rarete} : ${vu.toFixed(1)} %`).toBeLessThan(3.5);
    }
  });

  it("vend un double au marché, plus cher que le prix de sa rareté s'il veut, et refuse les trésors", { timeout: LONG }, async () => {
    const [vendeur, acheteur] = [await nouveauMembre(base), await nouveauMembre(base)];
    const b = (await base.query<{ b: string }>("select banniere as b from internal.bannieres where not pochette and rarete = 'commun' order by banniere limit 1")).rows[0]!.b;
    await base.query("select internal.cosmetique_donner($1, 'banniere', $2) from generate_series(1, 2)", [vendeur, b]);
    expect((await appeler(vendeur, "vendre_au_marche", ["banniere", b, 1_000_001])).error).toBe("prix_invalide");
    expect((await appeler(vendeur, "vendre_au_marche", ["banniere", b, 350])).ok).toBe(true);
    await donner(acheteur, 500);
    const achat = await appeler(acheteur, "demander_au_marche", ["banniere", b, 400]);
    expect(achat.ok, JSON.stringify(achat)).toBe(true);
    const possede = (await base.query<{ p: boolean }>("select internal.cosmetique_possede($1, 'banniere', $2) as p", [acheteur, b])).rows[0]!.p;
    expect(possede).toBe(true);
    // Le vendeur garde son premier exemplaire, et n'a plus de double.
    expect((await base.query<{ p: boolean }>("select internal.cosmetique_possede($1, 'banniere', $2) as p", [vendeur, b])).rows[0]!.p).toBe(true);
    expect((await base.query<{ n: number }>("select internal.cosmetique_doubles($1, 'banniere', $2) as n", [vendeur, b])).rows[0]!.n).toBe(0);
    // Un trésor n'entre jamais au marché.
    const tresor = (await base.query<{ b: string }>("select banniere as b from internal.bannieres where pochette limit 1")).rows[0]!.b;
    await expect(base.query("insert into internal.marche_offres (vendeur_id, emplacement, objet, prix, origine, expire_le) values ($1, 'banniere', $2, 10, 'achat', now() + interval '1 day')", [vendeur, tresor])).rejects.toThrow(/chose inconnue du marché/);
    expect((await appeler(acheteur, "demander_au_marche", ["banniere", tresor, 100])).ok).toBe(false);
  });
});
