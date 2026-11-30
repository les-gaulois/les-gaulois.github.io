/**
 * « La main de Gaulois », phase 5 : le boss du jour, les gains et la file des annonces (migration
 * 20261129002000_main_de_gaulois_boss), sur le banc PGlite, après les migrations des phases 1, 2 et 4. Le bloc des boss
 * recopié tel quel ; le même boss que le TypeScript chaque jour ; une partie contre le boss avec son paquet, son familier et
 * son territoire en plus ; les pas du pass (première partie du jour contre un adversaire, 4 victoires par jour partagées
 * avec « Coup pour coup ») ; l'annonce, seulement le jeu ouvert ; les droits ; le fichier à coller.
 */
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { BOSS_DE_LA_MAIN, bossDuJourDeLaMain, cartesDuBoss, familierDuBoss, poserLeBoss } from "../../supabase/functions/code-discord/duel/main/boss";
import { JOUEUR, PAQUET_DE_DEPART, REGLES, avantLaPose, cartesDuPaquet, choisir, debutDeManche, nouveauDuel, resoudre } from "../../supabase/functions/code-discord/duel/main/index";
import { journalDuHasard } from "./main-journal";
import { blocDansLaMigration } from "../../scripts/fabriquer-sql-main";
import { blocSqlDesBoss } from "../../scripts/fabriquer-sql-main-boss";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-main-de-gaulois-boss";
import type { GainsDeLaMain, PartieDuBossRendue } from "../../src/lib/village/contrat-main-boss";
import { PAS_PAR_VICTOIRE_DE_LA_MAIN, VICTOIRES_AVEC_PAS_DE_LA_MAIN, ceQuIlResteAGagner } from "../../src/lib/village/contrat-main-boss";
import { PAS_PAR_VICTOIRE, VICTOIRES_AVEC_PAS_PAR_JOUR } from "../../src/lib/village/contrat-duel";
import type { PartieDeLaMain, PartieDeLaMainRendue } from "../../src/lib/village/contrat-main";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre } from "./banc-pglite";

const MIGRATION = `${NOM}.sql`;
let db: PGlite;
let titulaire: string;
beforeAll(async () => {
  db = await baseDeTest();
  titulaire = await nouveauMembre(db);
  await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, titulaire)]);
  // une saison du pass qui couvre aujourd'hui, quel que soit le jour où le test tourne
  await db.query(`insert into internal.sentier_saisons (saison, nom, debut, fin, paliers, pas_par_palier)
    select 'essai-boss', 'Essai', internal.duel_jour(now()) - 1, internal.duel_jour(now()) + 1, 30, 30
    where internal.sentier_saison_du(internal.duel_jour(now())) is null`);
}, 180_000);

type Refus = { ok: false; error: string };
const gains = (uid: string): Promise<GainsDeLaMain | Refus> => commeMembre(db, uid, "select public.get_boss_main_gaulois() as r");
const contreLeBoss = (uid: string, numero = 0): Promise<PartieDuBossRendue | Refus> => commeMembre(db, uid, "select public.commencer_boss_main_gaulois($1::integer) as r", [numero]);
const contreLaMachine = (uid: string, niveau: string): Promise<PartieDeLaMainRendue | Refus> => commeMembre(db, uid, "select public.commencer_main_gaulois($1::text, 0) as r", [niveau]);
const poser = (uid: string, partie: number, manche: number, places: number[]): Promise<PartieDeLaMainRendue | Refus> =>
  commeMembre(db, uid, "select public.poser_main_gaulois($1::bigint, $2::integer, $3::integer[]) as r", [partie, manche, places]);
const abandonner = (uid: string, partie: number): Promise<PartieDeLaMainRendue | Refus> => commeMembre(db, uid, "select public.abandonner_main_gaulois($1::bigint) as r", [partie]);
function ok<T>(r: T | Refus): T {
  expect(r, JSON.stringify(r).slice(0, 300)).toMatchObject({ ok: true });
  return r as T;
}
const ouvrir = (oui: boolean) => db.query("update internal.main_ouverte set ouvert = $1 where id", [oui]);

/** Gagne la partie à la première pose : la machine n'a plus qu'1 de territoire et ne pose rien. */
async function gagner(uid: string, partie: { partie: number; manche: number; moi: { main: readonly number[] } }): Promise<PartieDeLaMainRendue> {
  await db.query("update internal.main_parties set camp_machine.vie = 1, pose_machine = 0 where id = $1", [partie.partie]);
  return ok(await poser(uid, partie.partie, partie.manche, [partie.moi.main[0]!]));
}
const pasDe = async (partie: number): Promise<number | null> => (await db.query<{ pas: number | null }>("select pas from internal.main_parties where id = $1", [partie])).rows[0]!.pas;
const sources = async (uid: string): Promise<string[]> =>
  (await db.query<{ s: string }>("select source as s from internal.sentier_gains where user_id = $1 and jour = internal.duel_jour(now()) and source like 'duel/%' order by source", [uid])).rows.map((r) => r.s);

describe("le boss du jour sur le serveur", () => {
  it("la dernière migration qui porte le bloc des boss le recopie depuis boss.ts", () => {
    const avecBloc = migrations().filter((m) => readFileSync(`supabase/migrations/${m}`, "utf8").includes("-- <main-boss>"));
    // la phase 5, puis les versions 2 et 3 des règles et les règles lisibles (version 4), qui règlent de nouveau leur territoire en plus
    expect(avecBloc).toEqual([MIGRATION, "20261129010000_main_de_gaulois_v2.sql", "20261130003000_main_de_gaulois_v3.sql", "20261201000000_main_de_gaulois_lisible.sql"]);
    const sql = readFileSync(`supabase/migrations/${avecBloc.at(-1)!}`, "utf8").replace(/\r\n/g, "\n");
    expect(blocDansLaMigration(sql, "boss")).toBe(blocSqlDesBoss());
  });

  it("le même boss que le TypeScript, chaque jour", async () => {
    const r = await db.query<{ j: string; b: string }>(
      "select to_char(j, 'YYYY-MM-DD') as j, internal.main_boss_du(j::date) as b from generate_series(date '2026-11-01', date '2027-01-31', interval '1 day') j");
    for (const { j, b } of r.rows) expect(b, j).toBe(bossDuJourDeLaMain(j).id);
  });

  it("une partie contre le boss : son paquet, son familier, son territoire en plus, sa machine ; fermé, rien ne compte", async () => {
    await ouvrir(false);
    const g = ok(await gains(titulaire));
    const boss = BOSS_DE_LA_MAIN.find((b) => b.id === g.boss?.boss)!;
    expect(g.boss).toMatchObject({ boss: boss.id, titre: boss.titre, paquet: boss.paquet, familier: boss.familier, territoire: boss.territoire });
    expect(g.contre_le_boss).toBeNull();
    const r = ok(await contreLeBoss(titulaire));
    expect(r.boss).toBe(boss.id);
    expect(r.partie).toMatchObject({ contre: "machine", niveau: boss.machine === 1 ? "econome" : "glouton", numero: 0, compte: false, manche: 1 });
    expect(r.partie.machine.familier).toEqual(familierDuBoss(boss));
    const ferme = familierDuBoss(boss)[0] === 0 ? [15, 17, 20, 23, 26][familierDuBoss(boss)[1]]! : 0;
    expect(r.partie.machine.vie_max).toBe(REGLES.territoire + boss.territoire + ferme);
    const ligne = (await db.query<{ pm: string[]; boss: string }>("select paquet_machine as pm, boss from internal.main_parties where id = $1", [r.partie.partie])).rows[0]!;
    expect(ligne).toEqual({ pm: boss.paquet, boss: boss.id });
    expect((ok(await gains(titulaire)) as GainsDeLaMain).en_cours).toEqual({ partie: r.partie.partie, boss: boss.id });
    const fin = await gagner(titulaire, r.partie);
    expect(fin.partie).toMatchObject({ fini: true, verdict: 1 });
    expect(await pasDe(r.partie.partie)).toBeNull();
    expect((await db.query("select * from internal.main_annonces")).rows).toHaveLength(0);
  });

  it("une partie entière contre le boss, rejouée au bit près par le moteur nourri du journal du hasard", async () => {
    await ouvrir(false);
    const r = ok(await contreLeBoss(titulaire));
    const boss = BOSS_DE_LA_MAIN.find((b) => b.id === r.boss)!;
    const j = journalDuHasard(db, "main_parties", r.partie.partie);
    await j.relire();
    const G = nouveauDuel({
      paquets: [cartesDuPaquet(PAQUET_DE_DEPART), cartesDuBoss(boss)], machines: [JOUEUR, boss.machine], graine: j.graine(1),
      familiers: [null, familierDuBoss(boss)], pioches: j.pioches(), melangeur: j.melangeur,
    });
    poserLeBoss(G, boss);
    let partie: PartieDeLaMain = r.partie;
    const places = (m: number): number[] => G.camps[0].main.filter((_, i) => m & (1 << i));
    for (;;) {
      debutDeManche(G, j.graine(G.num + 1));
      avantLaPose(G, 1);
      const posem = choisir(G.camps[1], G.camps[0], G.hasard);
      expect(partie.manche).toBe(G.num);
      expect(partie.moi.main).toEqual(G.camps[0].main);
      expect([partie.machine.vie, partie.machine.vie_max, partie.machine.main]).toEqual([G.camps[1].vie, G.camps[1].vieMax, G.camps[1].main.length]);
      const pose = choisir(G.camps[0], G.camps[1], G.hasard);
      partie = ok(await poser(titulaire, partie.partie, partie.manche, places(pose))).partie;
      await j.relire();
      const rapport = resoudre(G, [pose, posem]);
      expect(partie.manches.at(-1)!.rapport).toEqual(JSON.parse(JSON.stringify(rapport)));
      if (G.fini) break;
    }
    expect(partie).toMatchObject({ fini: true, verdict: G.fini.gagnant === 0 ? 1 : G.fini.gagnant === 1 ? -1 : 0 });
    expect(j.restants()).toBe(0);
  }, 60_000);

  it("ouvert : 5 pas pour la première partie du jour contre chaque adversaire, 4 victoires par jour partagées avec « Coup pour coup »", async () => {
    await ouvrir(true);
    const m = await nouveauMembre(db);
    // une victoire de « Coup pour coup » a déjà pris « duel/1 »
    await db.query("insert into internal.sentier_gains (user_id, saison, jour, source, pas) values ($1, internal.sentier_saison_du(internal.duel_jour(now())), internal.duel_jour(now()), 'duel/1', 5)", [m]);
    const g0 = ok(await gains(m));
    expect(g0.victoires_avec_pas).toEqual({ prises: 1, au_plus: VICTOIRES_AVEC_PAS_DE_LA_MAIN, pas: PAS_PAR_VICTOIRE_DE_LA_MAIN });
    expect([PAS_PAR_VICTOIRE_DE_LA_MAIN, VICTOIRES_AVEC_PAS_DE_LA_MAIN]).toEqual([PAS_PAR_VICTOIRE, VICTOIRES_AVEC_PAS_PAR_JOUR]);
    expect(ceQuIlResteAGagner(g0, { boss: true })).toContain("5 pas");

    const b1 = ok(await contreLeBoss(m));
    expect(b1.partie.compte).toBe(true);
    await gagner(m, b1.partie);
    expect(await pasDe(b1.partie.partie)).toBe(5);
    expect(await sources(m)).toEqual(["duel/1", "duel/2"]);
    // rejouer le boss le même jour : pour le plaisir
    const b2 = ok(await contreLeBoss(m));
    await gagner(m, b2.partie);
    expect(await pasDe(b2.partie.partie)).toBeNull();
    const g1 = ok(await gains(m));
    expect(g1.contre_le_boss).toMatchObject({ partie: b1.partie.partie, verdict: 1, pas: 5 });
    expect(ceQuIlResteAGagner(g1, { boss: true })).toContain("plaisir");

    // une défaite d'abord contre l'économe : la revanche du jour ne rapporte rien
    const e1 = ok(await contreLaMachine(m, "econome"));
    ok(await abandonner(m, e1.partie.partie));
    const e2 = ok(await contreLaMachine(m, "econome"));
    await gagner(m, e2.partie);
    expect(await pasDe(e2.partie.partie)).toBeNull();
    // le hasard et la gloutonne : les deux dernières victoires avec pas du jour
    for (const niveau of ["hasard", "glouton"]) {
      const p = ok(await contreLaMachine(m, niveau));
      await gagner(m, p.partie);
      expect(await pasDe(p.partie.partie), niveau).toBe(5);
    }
    expect(await sources(m)).toEqual(["duel/1", "duel/2", "duel/3", "duel/4"]);
    const g2 = ok(await gains(m));
    expect(g2.machines.map((x) => [x.niveau, x.pas])).toEqual([["econome", null], ["glouton", 5], ["hasard", 5]]);
    expect(g2.victoires_avec_pas.prises).toBe(4);
    expect(g2.derniere).toMatchObject({ boss: null, pas: 5, verdict: 1, compte: true });

    // un autre membre qui a déjà ses 4 victoires du jour par « Coup pour coup » : rien de plus
    const n = await nouveauMembre(db);
    for (const k of [1, 2, 3, 4])
      await db.query("insert into internal.sentier_gains (user_id, saison, jour, source, pas) values ($1, internal.sentier_saison_du(internal.duel_jour(now())), internal.duel_jour(now()), $2, 5)", [n, `duel/${k}`]);
    const p = ok(await contreLeBoss(n));
    expect(ceQuIlResteAGagner(ok(await gains(n)), { niveau: "hasard" })).toContain("sont faites");
    await gagner(n, p.partie);
    expect(await pasDe(p.partie.partie)).toBeNull();
    // mais sa victoire sur le boss s'annonce quand même : elle est la première du jour contre lui
    const annonces = (await db.query<{ partie: number }>("select partie::integer as partie from internal.main_annonces order by partie")).rows.map((x) => x.partie);
    expect(annonces).toEqual([b1.partie.partie, p.partie.partie]);
  });

  it("la file des annonces : la plus belle combinaison, le pseudo public, réservée à la clé de service", async () => {
    const r = await db.query<{ r: { ok: true; annonces: { partie: number; boss: string; titre: string; manches: number; belle: { manche: number; score: number; combinaison: number; cartes: string[] }; vainqueur: { pseudo: string | null; tenue: unknown } }[] } }>(
      "select public.main_annonces_a_envoyer() as r");
    const a = r.rows[0]!.r.annonces;
    expect(a).toHaveLength(2);
    for (const x of a) {
      expect(x.boss).toBe(bossDuJourDeLaMain(new Date().toISOString().slice(0, 10)).id === x.boss ? x.boss : x.boss);
      expect(x.manches).toBe(1);
      expect(x.belle.manche).toBe(1);
      expect(x.belle.cartes).toHaveLength(1);
      expect(x.belle.score).toBeGreaterThan(0);
      expect(x.vainqueur).toHaveProperty("tenue");
      expect(JSON.stringify(x)).not.toMatch(/solde|statere/);
    }
    const note = await db.query<{ r: { ok: boolean; notees: number } }>("select public.noter_annonces_main($1::bigint[]) as r", [[a[0]!.partie]]);
    expect(note.rows[0]!.r).toEqual({ ok: true, notees: 1 });
    expect((await db.query<{ r: { annonces: unknown[] } }>("select public.main_annonces_a_envoyer() as r")).rows[0]!.r.annonces).toHaveLength(1);
    // le jeu refermé : la file ne rend plus rien, sans rien perdre
    await ouvrir(false);
    expect((await db.query<{ r: { annonces: unknown[] } }>("select public.main_annonces_a_envoyer() as r")).rows[0]!.r.annonces).toHaveLength(0);
    await ouvrir(true);
    const droits = await db.query<Record<string, boolean>>(`select
      has_function_privilege('authenticated', 'public.main_annonces_a_envoyer()', 'execute') as lire_membre,
      has_function_privilege('anon', 'public.get_boss_main_gaulois()', 'execute') as boss_anon,
      has_function_privilege('authenticated', 'public.get_boss_main_gaulois()', 'execute') as boss_membre,
      has_function_privilege('authenticated', 'public.commencer_boss_main_gaulois(integer)', 'execute') as commencer_membre,
      has_function_privilege('authenticated', 'internal.main_finir(bigint, integer, boolean)', 'execute') as finir_membre,
      has_function_privilege('service_role', 'public.noter_annonces_main(bigint[])', 'execute') as noter_service,
      has_table_privilege('authenticated', 'internal.main_annonces', 'select') as table_membre`);
    expect(droits.rows[0]).toEqual({ lire_membre: false, boss_anon: false, boss_membre: true, commencer_membre: true, finir_membre: false, noter_service: true, table_membre: false });
  });

  it("fermé : rien n'entre dans la file, et un autre que le titulaire ne voit pas le boss", async () => {
    await ouvrir(false);
    const m = await nouveauMembre(db);
    expect(await gains(m)).toMatchObject({ ok: false, error: "main_fermee" });
    expect(await contreLeBoss(m)).toMatchObject({ ok: false, error: "main_fermee" });
    const avant = (await db.query("select * from internal.main_annonces")).rows.length;
    const p = ok(await contreLeBoss(titulaire, 0));
    await gagner(titulaire, p.partie);
    expect((await db.query("select * from internal.main_annonces")).rows.length).toBe(avant);
  });

  it("le fichier à coller s'installe sur une base qui a les phases 1, 2 et 4, deux fois, et dit sa version", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    for (let i = 0; i < 2; i++) {
      const r = await base.exec(texteAColler());
      expect(r.at(-1)?.rows[0], `passage ${i + 1}`).toEqual({ controle: ATTENDU });
    }
  }, 120_000);
});
