/**
 * Tous les boosters sur Discord, côté serveur (migration 20261226000400) : le fichier à coller, essayé deux fois sur le banc
 * PGlite ; chaque sorte ouverte par la fonction du site elle-même ; un booster offert ne coûte rien, un achat coûte le prix vu,
 * et un même bouton cliqué deux fois n'ouvre et ne paie qu'une fois.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-tous-les-boosters";
import { objetsDesBoosters } from "../../src/lib/boosters-objets";
import { SORTES, type Sorte } from "../../supabase/functions/code-discord/boosters.ts";
import { baseDeTest, discordDe, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const MIGRATION = `${NOM}.sql`;
type Loose = Record<string, unknown>;
const OFFERTES = ["surprise", "familiers", "bannieres", "modeles", "stateres"] as const;

describe("tous les boosters sur Discord, au serveur", () => {
  let db: PGlite;
  let n = 0;
  const cle = () => String(900000000000000000n + BigInt(++n));
  const un = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
  const mes = (d: string) => un<Loose>("select public.discord_mes_boosters($1) as r", [d]);
  const ouvrir = (d: string, sorte: string, prix: number | null = null, c = cle()) => un<Loose>("select public.discord_ouvrir_booster($1, $2, $3, $4) as r", [d, sorte, prix, c]);
  const solde = async (uid: string) => Number((await un<number | null>("select (select solde from internal.stateres_soldes where user_id = $1) as r", [uid])) ?? 0);
  const crediter = (uid: string, montant: number) => db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, montant]);
  const offrir = (uid: string, sorte: string, nombre: number) =>
    db.query("insert into internal.loterie_bons as b (user_id, pochette, nombre) values ($1, $2, $3) on conflict (user_id, pochette) do update set nombre = excluded.nombre", [uid, sorte, nombre]);
  const membre = async (statères = 0) => {
    const uid = await nouveauMembre(db);
    // Les dix boosters de départ ne gênent pas les comptes de l'essai.
    await db.query("delete from internal.loterie_bons where user_id = $1", [uid]);
    if (statères) await crediter(uid, statères);
    return { uid, d: await discordDe(db, uid) };
  };

  beforeAll(async () => {
    db = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    for (let i = 0; i < 2; i++) expect(((await db.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle).toContain(ATTENDU);
  }, 300_000);

  it("n'efface aucune donnée existante, et n'ouvre rien aux membres ni aux visiteurs", async () => {
    expect(texteDeMigration(MIGRATION)).not.toMatch(/\b(drop table|drop column|truncate)\b/i);
    for (const f of ["discord_mes_boosters(text)", "discord_ouvrir_booster(text,text,integer,text)", "rappels_a_envoyer(integer)"])
      for (const role of ["anon", "authenticated"]) expect(await un<boolean>("select has_function_privilege($1, $2, 'execute') as r", [role, `public.${f}`]), `${role} ${f}`).toBe(false);
  });

  it("montre ce qui attend, les prix du site pour chaque sorte, et le solde", async () => {
    const { uid, d } = await membre(700);
    await offrir(uid, "surprise", 9);
    const r = await mes(d);
    expect(r).toMatchObject({ ok: true, pass: 0, loterie: 0, offerts: { surprise: 9 }, solde: 700, essai: false });
    expect(Object.keys(r["prix"] as Loose).sort()).toEqual(Object.keys(SORTES).sort());
    expect(r["prix"]).toMatchObject({ surprise: 200, stateres: 200, cadres: 400, familiers: 1000, modeles: 1600 });
  });

  it("ouvre chaque booster offert sans rien coûter", async () => {
    for (const sorte of OFFERTES) {
      const { uid, d } = await membre();
      await offrir(uid, sorte, 2);
      const r = await ouvrir(d, sorte);
      expect(r, sorte).toMatchObject({ ok: true, sorte, offert: true, reste: 1 });
      const gain = r["gain"] as { stateres?: number };
      expect(await solde(uid), sorte).toBe(gain.stateres ?? 0);
    }
  });

  it("vend chaque sorte à son prix, et l'objet reçu a son image", async () => {
    const connus = new Set(objetsDesBoosters().map((o) => `${o.genre}/${o.id}`));
    for (const sorte of Object.keys(SORTES) as Sorte[]) {
      const { uid, d } = await membre(5000);
      const prix = ((await mes(d))["prix"] as Record<string, number>)[sorte]!;
      const r = await ouvrir(d, sorte, prix);
      expect(r, sorte).toMatchObject({ ok: true, sorte, offert: false, reste: 0 });
      const gain = r["gain"] as { stateres?: number; genre?: string; chose?: string };
      expect(await solde(uid), sorte).toBe(5000 - prix + (gain.stateres ?? 0));
      expect(r["solde"]).toBe(await solde(uid));
      if (gain.stateres === undefined) expect(connus.has(`${gain.genre}/${gain.chose}`), `${gain.genre}/${gain.chose}`).toBe(true);
    }
  });

  it("tout objet que le serveur peut donner a son image, avec la même rareté", async () => {
    const serveur = await db.query<{ cle: string; rarete: string }>(`
      select o.emplacement || '/' || o.objet as cle, o.rarete from internal.gaulois_objets o where not o.gratuit
      union all select 'familier/' || f.familier, f.rarete from internal.familiers f
      union all select 'banniere/' || b.banniere, b.rarete from internal.bannieres b
      union all select 'modele/' || m.modele, m.rarete from internal.modeles m
      union all select 'carte/' || c.finition, c.rarete from internal.cartes c
      union all select 'cadre/' || c.cadre, c.rarete from internal.cadres c`);
    const site = new Map(objetsDesBoosters().map((o) => [`${o.genre}/${o.id}`, o.rarete as string]));
    expect(serveur.rows.filter((r) => site.get(r.cle) !== r.rarete)).toEqual([]);
    expect(serveur.rows.length).toBeGreaterThan(400);
  });

  it("un même bouton cliqué deux fois n'ouvre et ne paie qu'une fois", async () => {
    const { uid, d } = await membre(1000);
    const c = cle();
    const premier = await ouvrir(d, "surprise", 200, c);
    expect(premier).toMatchObject({ ok: true });
    expect(await ouvrir(d, "surprise", 200, c)).toEqual(premier);
    expect(await solde(uid)).toBe(800);
    // La même clé, sur le bouton d'une autre sorte, ne rend pas cette réponse.
    await offrir(uid, "familiers", 1);
    expect(await ouvrir(d, "familiers", null, c)).toMatchObject({ ok: true, sorte: "familiers" });
    // La même clé chez un autre ne lui rend pas cette réponse.
    const autre = await membre();
    expect(await ouvrir(autre.d, "surprise", null, c)).toMatchObject({ ok: false, error: "aucun_booster" });
  });

  it("un booster offert qui n'existe plus n'est jamais payé, et un offert passe avant un achat", async () => {
    const { uid, d } = await membre(1000);
    expect(await ouvrir(d, "surprise")).toMatchObject({ ok: false, error: "aucun_booster" });
    expect(await ouvrir(d, "cadres")).toMatchObject({ ok: false, error: "aucun_booster" });
    expect(await solde(uid)).toBe(1000);
    await offrir(uid, "surprise", 1);
    expect(await ouvrir(d, "surprise", 200)).toMatchObject({ ok: true, offert: true });
    expect(await solde(uid)).toBe(1000);
  });

  it("refuse sans rien prendre : solde, prix changé, sorte, clé, compte, essai du mode GOD", async () => {
    const { uid, d } = await membre(100);
    expect(await ouvrir(d, "surprise", 200)).toMatchObject({ ok: false, error: "solde_insuffisant" });
    expect(await ouvrir(d, "surprise", 1)).toMatchObject({ ok: false, error: "prix_change" });
    expect(await ouvrir(d, "loterie", 1)).toMatchObject({ ok: false, error: "sorte_inconnue" });
    expect(await ouvrir(d, "pass", 1)).toMatchObject({ ok: false, error: "invalid_request" });
    expect(await ouvrir(d, "surprise", 200, "x")).toMatchObject({ ok: false, error: "invalid_request" });
    expect(await ouvrir("999999999999999999", "surprise", 200)).toMatchObject({ ok: false, error: "no_account" });
    expect(await mes("etat")).toMatchObject({ ok: false, error: "invalid_request" });
    expect(await solde(uid)).toBe(100);
    // Après un refus, l'appelant posé pour l'achat ne reste pas.
    expect(await un("select auth.uid() as r")).toBeNull();
  });

  it("tient le plafond du jour des boosters de statères", async () => {
    const { d } = await membre(10_000);
    let refus: unknown = null;
    for (let i = 0; i < 11; i++) refus = (await ouvrir(d, "stateres", 200))["error"];
    expect(refus).toBe("plafond_du_jour");
  });

  it("ouvre les paliers du pass, la saison d'avant d'abord", async () => {
    // Le jour du test : la saison 2 a commencé depuis trois jours, la 1 se prend encore.
    await db.exec("update internal.sentier_saisons set debut = internal.sentier_jour(now()) - 45, fin = internal.sentier_jour(now()) - 4 where saison = 'saison-1'; update internal.sentier_saisons set debut = internal.sentier_jour(now()) - 3, fin = internal.sentier_jour(now()) + 38 where saison = 'saison-2';");
    const { uid, d } = await membre();
    for (const [saison, jours] of [["saison-1", 6], ["saison-2", 1]] as const)
      await db.query("insert into internal.sentier_gains (user_id, saison, jour, source, pas) values ($1, $2, internal.sentier_jour(now()) - $3::int, 'essai', (select pas_par_palier from internal.sentier_saisons where saison = $2))", [uid, saison, jours]);
    expect(await mes(d)).toMatchObject({ pass: 2 });
    expect(await ouvrir(d, "pass")).toMatchObject({ ok: true, sorte: "pass", offert: true, palier: 1, reste: 1 });
    expect((await db.query("select saison from internal.sentier_pris where user_id = $1", [uid])).rows).toEqual([{ saison: "saison-1" }]);
    expect(await ouvrir(d, "pass")).toMatchObject({ ok: true, palier: 1, reste: 0 });
    expect(await ouvrir(d, "pass")).toMatchObject({ ok: false, error: "aucun_booster" });
  });

  it("le message du lundi part aussi pour des boosters offerts", async () => {
    await db.exec("create or replace function internal.rappels_ouverts(p_at timestamptz default now()) returns boolean language sql stable as $$ select false $$;");
    const { uid, d } = await membre();
    const vide = await membre();
    for (const x of [d, vide.d]) await un("select public.discord_rappel($1, true, null) as r", [x]);
    await offrir(uid, "surprise", 4);
    await db.exec("create or replace function internal.rappels_ouverts(p_at timestamptz default now()) returns boolean language sql stable as $$ select true $$;");
    const { rappels } = await un<{ rappels: Loose[] }>("select public.rappels_a_envoyer(10) as r");
    expect(rappels).toHaveLength(1);
    expect(rappels[0]).toMatchObject({ discord: d, boosters: 0, paliers: 0, offerts: 4 });
  });
});
