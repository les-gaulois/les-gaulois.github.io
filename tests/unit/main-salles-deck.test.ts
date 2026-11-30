/**
 * Le deck dans les salles en direct de « La main de Gaulois » (migration 20261130005000_main_de_gaulois_salles_deck), sur le
 * banc PGlite : la bourse égale du deck en salle misée (la même règle que `deckEnSalleMisee`, que les salles n'emploient plus
 * depuis le paquet tiré au sort, 20261130009000), puis des matchs entre deux membres joués avec la doctrine, la fétiche, la
 * réserve et le chef, rejoués au bit près par le moteur nourri du journal du hasard ; en salle misée, le paquet tiré joué des
 * deux côtés avec son deck ; ce que chacun voit du deck d'en face ; le fichier à coller.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AUTOMATE, BOMBARDIER, CARTE_DE_LA_MAIN, CARTES_DE_LA_MAIN, CORBEAU, EMPLACEMENTS, ESPION, JOUEUR, PAQUET_DE_DEPART, PIEGE, RELANCE,
  carteDeLaMain, cartesDuPaquet, choisir, choisirDefausse, debutDeManche, defausser, echangerReserve, nouveauDuel, refusDuPaquet,
  relancer, resoudre,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Duel, DeckDeLaMain } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-main-de-gaulois-salles-deck";
import {
  BOURSE_DE_SALLE, DECK_DE_SALLE_MISEE, POINTS_DE_BOURSE, bourseDuDeck, deckEnSalleMisee,
} from "../../src/lib/village/contrat-main-salles";
import type { EtatDesSallesDeLaMain, MatchDeLaMain } from "../../src/lib/village/contrat-main-salles";
import { lireLesSallesDeLaMain, rapportDeMonCote } from "../../src/lib/village/ecran-main-salles";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre } from "./banc-pglite";
import { journalDuHasard } from "./main-journal";

const LONG = 300_000;
let db: PGlite;
beforeAll(async () => {
  db = await baseDeTest();
  const titulaire = await nouveauMembre(db);
  await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, titulaire)]);
}, LONG);
afterAll(async () => {
  await db?.close();
});

type Refus = { ok: false; error: string };
type Reponse = EtatDesSallesDeLaMain | Refus;
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const placesDuMasque = (main: readonly number[], m: number): number[] => main.filter((_, i) => m & (1 << i));
async function appel(uid: string, sql: string, params: unknown[] = []): Promise<Reponse> {
  await db.query("delete from internal.duel_salle_appels where true");
  return commeMembre<Reponse>(db, uid, `select ${sql} as r`, params);
}
function ok(r: Reponse): EtatDesSallesDeLaMain {
  expect(r, JSON.stringify(r).slice(0, 300)).toMatchObject({ ok: true });
  expect(lireLesSallesDeLaMain(r)).toBe(r);
  return r as EtatDesSallesDeLaMain;
}
const refus = (r: Reponse, code: string): void => void expect(r).toMatchObject({ ok: false, error: code });
const etat = async (uid: string): Promise<EtatDesSallesDeLaMain> => ok(await appel(uid, "public.get_salles_main_gaulois()"));
const entrer = (uid: string, mise: number, numero: number): Promise<Reponse> => appel(uid, "public.entrer_salle_main_gaulois($1::integer, $2::integer)", [mise, numero]);
const jeter = (uid: string, m: MatchDeLaMain, places: number[]): Promise<Reponse> =>
  appel(uid, "public.defausser_salle_main_gaulois($1::bigint, $2::integer, $3::integer[])", [m.match, m.manche, places]);
const poser = (uid: string, m: MatchDeLaMain, places: number[]): Promise<Reponse> =>
  appel(uid, "public.poser_salle_main_gaulois($1::bigint, $2::integer, $3::integer[])", [m.match, m.manche, places]);
const chef = (uid: string, m: MatchDeLaMain): Promise<Reponse> => appel(uid, "public.jouer_chef_salle_main_gaulois($1::bigint, $2::integer)", [m.match, m.manche]);
const reserve = (uid: string, m: MatchDeLaMain, place: number, k: number): Promise<Reponse> =>
  appel(uid, "public.echanger_reserve_salle_main_gaulois($1::bigint, $2::integer, $3::integer, $4::integer)", [m.match, m.manche, place, k]);
const regler = (uid: string, numero: number, d: DeckDeLaMain) =>
  commeMembre<{ ok: boolean }>(db, uid, "select public.regler_deck_main_gaulois($1::integer, $2::integer, $3::integer, $4::text, $5::text[]) as r",
    [numero, d.doctrine, d.chef, d.fetiche, d.reserve]);
const enregistrer = (uid: string, numero: number, cartes: readonly string[]) =>
  commeMembre<{ ok: boolean }>(db, uid, "select public.enregistrer_paquet_main_gaulois($1::integer, $2::jsonb, $3::text) as r", [numero, JSON.stringify(cartes), null]);
async function donner(uid: string, ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    const c = CARTE_DE_LA_MAIN.get(id)!;
    if (c.rar === 0) continue;
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine) values ($1, $2, $3, 1, 'achat') on conflict do nothing", [uid, EMPLACEMENTS[c.slot], c.id]);
  }
}
const crediter = (uid: string, n: number) => db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, n]);
const ouvrir = () => db.query("update internal.main_ouverte set ouvert = true where id");
/** Le tirage du paquet d'un match misé, fixé pour l'essai (0 : celui de qui attendait, 1 : celui de qui rejoint), ou rendu au hasard. */
const tirage = (t: 0 | 1 | null) => db.exec(`create or replace function internal.main_salle_tirer() returns integer
  language sql volatile set search_path = public, pg_temp as $$ select ${t === null ? "case when internal.village_hasard() < 0.5 then 0 else 1 end" : t} $$`);
const fermer = () => db.query("update internal.main_ouverte set ouvert = false where id");

/* ---------- Les paquets et les decks de l'essai ---------- */
const pts = (id: string): number => POINTS_DE_BOURSE[CARTE_DE_LA_MAIN.get(id)!.rar]!;
/** Le paquet de départ allégé à `cible` points : ses peu communes puis ses communes remplacées par des cartes de base. */
function allege(cible: number): string[] {
  const ids = [...PAQUET_DE_DEPART];
  const bases = CARTES_DE_LA_MAIN.filter((c) => c.rar === 0);
  for (const rar of [2, 1]) {
    for (let i = ids.length - 1; i >= 0 && ids.reduce((s, id) => s + pts(id), 0) > cible; i--) {
      const c = CARTE_DE_LA_MAIN.get(ids[i]!)!;
      if (c.rar !== rar) continue;
      const b = bases.find((x) => x.slot === c.slot && ids.filter((y) => y === x.id).length < 3);
      if (b) ids[i] = b.id;
    }
  }
  return ids;
}
const horsDu = (ids: readonly string[], f: (rar: number) => boolean, k = 0): string =>
  CARTES_DE_LA_MAIN.filter((c) => f(c.rar) && c.effet !== PIEGE && !ids.includes(c.id))[k]!.id;
const feticheDe = (ids: readonly string[]): string => ids.find((id) => CARTE_DE_LA_MAIN.get(id)!.effet !== PIEGE)!;

const P_B = allege(18);
const LEGENDAIRE = horsDu(PAQUET_DE_DEPART, (r) => r === 5);
/** a : le paquet de départ ; sa réserve, une légendaire (dehors en salle misée) et deux cartes de base. */
const DECK_A: DeckDeLaMain = {
  doctrine: ESPION, chef: RELANCE, fetiche: feticheDe(PAQUET_DE_DEPART),
  reserve: [LEGENDAIRE, horsDu(PAQUET_DE_DEPART, (r) => r === 0), horsDu(PAQUET_DE_DEPART, (r) => r === 0, 1)],
};
/** b : un paquet de 18 points ; l'Armure de bronze (dehors en salle misée) ; une mystique et une épique en réserve, puis une commune qui dépasse. */
const DECK_B: DeckDeLaMain = {
  doctrine: BOMBARDIER, chef: AUTOMATE, fetiche: feticheDe(P_B),
  reserve: [horsDu(P_B, (r) => r === 4), horsDu(P_B, (r) => r === 3), horsDu(P_B, (r) => r === 1)],
};

describe("la bourse égale du deck en salle misée", () => {
  it("se calcule au serveur comme à l'écran", async () => {
    expect(refusDuPaquet(P_B)).toBeNull();
    const cas: [readonly string[], DeckDeLaMain | null][] = [
      [PAQUET_DE_DEPART, null], [PAQUET_DE_DEPART, DECK_A], [P_B, DECK_B],
      [P_B, { ...DECK_B, chef: CORBEAU, reserve: [] }], [allege(28), { doctrine: 0, chef: 2, fetiche: null, reserve: [horsDu(P_B, (r) => r === 4)] }],
    ];
    for (const [paquet, d] of cas) {
      const attendu = deckEnSalleMisee(paquet, d).deck;
      const serveur = (await db.query<{ r: DeckDeLaMain }>("select internal.main_deck_en_salle_misee($1::text[], $2::jsonb) as r", [paquet, d && JSON.stringify(d)])).rows[0]!.r;
      expect(serveur).toEqual(json(attendu));
      expect(bourseDuDeck(paquet, attendu.reserve)).toBeLessThanOrEqual(Math.max(BOURSE_DE_SALLE, bourseDuDeck(paquet, [])));
    }
    expect(deckEnSalleMisee(PAQUET_DE_DEPART, null).deck).toEqual(DECK_DE_SALLE_MISEE);
    const b = deckEnSalleMisee(P_B, DECK_B);
    expect(b.deck).toMatchObject({ chef: 0, reserve: DECK_B.reserve.slice(0, 2) });
    expect(b.dehors.map((x) => x.raison)).toEqual(["chef", "bourse"]);
    expect(deckEnSalleMisee(PAQUET_DE_DEPART, DECK_A).dehors.map((x) => x.raison)).toEqual(["rare"]);
  });
});

/** Le duel du moteur d'un match, avec les decks posés au début (lus et comparés à la règle de l'écran). */
async function duelDuMatch(id: number, attendus: [DeckDeLaMain, DeckDeLaMain]): Promise<{ G: Duel; j: ReturnType<typeof journalDuHasard> }> {
  const j = journalDuHasard(db, "main_matchs", id);
  await j.relire();
  const l = (await db.query<{ pa: string[]; pb: string[]; da: DeckDeLaMain; db: DeckDeLaMain }>(
    "select paquet_a as pa, paquet_b as pb, deck_a as da, deck_b as db from internal.main_matchs where id = $1", [id])).rows[0]!;
  expect([l.da, l.db]).toEqual(json(attendus));
  const G = nouveauDuel({
    paquets: [cartesDuPaquet(l.pa, l.da.fetiche), cartesDuPaquet(l.pb, l.db.fetiche)], machines: [JOUEUR, JOUEUR], graine: j.graine(1),
    familiers: [null, null], pioches: j.pioches(), melangeur: j.melangeur,
    doctrines: [l.da.doctrine, l.db.doctrine], chefs: [l.da.chef, l.db.chef],
    reserves: [l.da.reserve.map((x) => carteDeLaMain(x)), l.db.reserve.map((x) => carteDeLaMain(x))],
  });
  return { G, j };
}

describe("deux membres jouent leur deck en salle", () => {
  let a: string, b: string;
  beforeAll(async () => {
    await ouvrir();
    [a, b] = [await nouveauMembre(db), await nouveauMembre(db)];
    for (const u of [a, b]) await crediter(u, 1000);
    await donner(a, DECK_A.reserve);
    await donner(b, [...P_B, ...DECK_B.reserve]);
    await db.query("insert into internal.gaulois_modeles (user_id, modele) values ($1, 'automate')", [b]);
    expect(await enregistrer(b, 1, P_B)).toMatchObject({ ok: true });
    expect(await regler(a, 0, DECK_A)).toMatchObject({ ok: true });
    expect(await regler(b, 1, DECK_B)).toMatchObject({ ok: true });
  });
  afterAll(fermer);

  it("en salle misée : le sort tire le paquet de a, et les deux camps le jouent avec son deck (réserve, relance, fétiche) comme le moteur au bit près", async () => {
    await tirage(0);
    ok(await entrer(a, 100, 0));
    let mb = ok(await entrer(b, 100, 1)).match!;
    await tirage(null);
    let ma = (await etat(a)).match!;
    expect([ma.paquet_tire, mb.paquet_tire]).toEqual(["moi", "autre"]);
    const da = DECK_A;
    const { G, j } = await duelDuMatch(ma.match, [DECK_A, DECK_A]);
    expect(G.camps.map((c) => c.paquet.map((x) => x.id))).toEqual([[...PAQUET_DE_DEPART], [...PAQUET_DE_DEPART]]);
    const [ca, cb] = G.camps;
    let vues = 0, relance = false;
    for (;;) {
      debutDeManche(G, j.graine(G.num + 1));
      ma = (await etat(a)).match!;
      mb = (await etat(b)).match!;
      expect(ma.moi.main).toEqual(ca.main);
      expect(mb.moi.main).toEqual(cb.main);
      // chacun voit son deck, le même des deux côtés, et d'en face sa doctrine et son chef, jamais s'il le prépare
      expect(ma.moi.v3).toMatchObject({ doctrine: ESPION, chef: RELANCE });
      expect(mb.moi.v3).toMatchObject({ doctrine: ESPION, chef: RELANCE });
      expect(ma.moi.reserve).toEqual(ca.reserve.map((c) => c.id));
      expect(mb.moi.reserve).toEqual(cb.reserve.map((c) => c.id));
      expect([ma.moi.fetiche, mb.moi.fetiche]).toEqual([da.fetiche, da.fetiche]);
      expect(mb.autre.v3).toMatchObject({ doctrine: ESPION, chef: RELANCE, chefCetteManche: false });
      expect(ma.autre.v3).toMatchObject({ doctrine: ESPION, chef: RELANCE });
      // l'espion de chacun voit une carte de la main d'en face
      for (const [moi, lui] of [[ma, cb], [mb, ca]] as const) {
        expect(moi.autre.vues!.length).toBeLessThanOrEqual(1);
        for (const id of moi.autre.vues!) expect(lui.main.map((p) => lui.paquet[p]!.id)).toContain(id);
      }
      vues += ma.autre.vues!.length;
      expect(JSON.stringify(ma)).not.toMatch(/graine|melange|jete_|pose_|joueur_|user_id|vue_|deck_/);
      if (G.num === 1) {
        ma = ok(await reserve(a, ma, ca.main[0]!, 1)).match!;
        echangerReserve(G, 0, 0, 1);
        refus(await reserve(a, ma, ca.main[1]!, 0), "reserve_refusee");
        mb = ok(await reserve(b, mb, cb.main[2]!, 0)).match!;
        echangerReserve(G, 1, 2, 0);
        expect(ma.moi.paquet).toEqual(ca.paquet.map((c) => c.id));
        expect(mb.moi.paquet).toEqual(cb.paquet.map((c) => c.id));
        expect(mb.moi.v3?.reserveFaite).toBe(true);
        expect((await etat(a)).match!.autre.v3?.reserveFaite).toBe(true);
      }
      if (G.num === 2) {
        ma = ok(await chef(a, ma)).match!;
        await j.relire();
        relancer(G, 0);
        expect(ma.moi.main).toEqual(ca.main);
        expect(ma.moi.v3?.chefFait).toBe(true);
        refus(await chef(a, ma), "chef_refuse");
        relance = true;
      }
      const ja = G.num % 2 ? choisirDefausse(ca, cb) : 0;
      if (ja) {
        ma = ok(await jeter(a, ma, placesDuMasque(ca.main, ja))).match!;
        await j.relire();
        defausser(G, 0, ja);
      }
      const pa = choisir(ca, cb, G.hasard), pb = choisir(cb, ca, G.hasard);
      ok(await poser(a, ma, placesDuMasque(ca.main, pa)));
      const fin = ok(await poser(b, mb, placesDuMasque(cb.main, pb)));
      await j.relire();
      const rapport = resoudre(G, [pa, pb]);
      const vu = (fin.match ?? fin.dernier)!;
      expect(vu.manches.at(-1)!.rapport).toEqual(json(rapport));
      expect(rapportDeMonCote(vu.manches.at(-1)!.rapport, 1).chefs).toEqual([rapport.chefs[1], rapport.chefs[0]]);
      expect(vu.manches.at(-1)!.cartes).toEqual([rapport.poses[0].map((p) => ca.paquet[p]!.id), rapport.poses[1].map((p) => cb.paquet[p]!.id)]);
      if (G.fini) break;
    }
    expect(j.restants()).toBe(0);
    expect(relance).toBe(true);
    expect(vues).toBeGreaterThan(0);
  }, LONG);

  it("en salle misée : le sort tire le paquet de b, et a joue ses cartes et son deck, Armure de bronze comprise", async () => {
    await tirage(1);
    ok(await entrer(a, 50, 0));
    const mb = ok(await entrer(b, 50, 1)).match!;
    await tirage(null);
    const ma = (await etat(a)).match!;
    expect([ma.paquet_tire, mb.paquet_tire]).toEqual(["autre", "moi"]);
    const l = (await db.query<{ pa: string[]; pb: string[]; t: number; na: number; nb: number }>(
      "select paquet_a as pa, paquet_b as pb, tire as t, numero_a as na, numero_b as nb from internal.main_matchs where id = $1", [ma.match])).rows[0]!;
    expect(l).toEqual({ pa: P_B, pb: P_B, t: 1, na: 0, nb: 1 });
    await duelDuMatch(ma.match, [DECK_B, DECK_B]);
    expect([...ma.moi.paquet].sort()).toEqual([...P_B].sort());
    expect(ma.moi.v3).toMatchObject({ doctrine: BOMBARDIER, chef: AUTOMATE });
    expect(ma.autre.v3).toMatchObject({ doctrine: BOMBARDIER, chef: AUTOMATE });
    expect(ma.moi.reserve).toEqual(DECK_B.reserve);
    ok(await appel(a, "public.quitter_salle_main_gaulois($1::bigint)", [ma.match]));
    expect((await etat(b)).dernier).toMatchObject({ match: ma.match, fin: "quitte", verdict: 1 });
  }, LONG);

  it("sans mise : le deck réglé joue tel quel, Gaulois unique compris, et le chef se prépare puis se retire", async () => {
    ok(await entrer(a, 0, 0));
    let mb = ok(await entrer(b, 0, 1)).match!;
    let ma = (await etat(a)).match!;
    // la réserve rare de a joue en salle sans mise, comme l'Armure de bronze de b
    const { G, j } = await duelDuMatch(ma.match, [DECK_A, DECK_B]);
    const [ca, cb] = G.camps;
    for (;;) {
      debutDeManche(G, j.graine(G.num + 1));
      ma = (await etat(a)).match!;
      mb = (await etat(b)).match!;
      expect(mb.moi.main).toEqual(cb.main);
      if (G.num === 1) {
        mb = ok(await chef(b, mb)).match!;
        expect(mb.moi.v3?.chefCetteManche).toBe(true);
        expect((await etat(a)).match!.autre.v3?.chefCetteManche).toBe(false);
        mb = ok(await chef(b, mb)).match!;
        expect(mb.moi.v3?.chefCetteManche).toBe(false);
        mb = ok(await chef(b, mb)).match!;
        G.camps[1].chefCetteManche = true;
      }
      const pa = choisir(ca, cb, G.hasard), pb = choisir(cb, ca, G.hasard);
      ok(await poser(a, ma, placesDuMasque(ca.main, pa)));
      const fin = ok(await poser(b, mb, placesDuMasque(cb.main, pb)));
      await j.relire();
      const rapport = resoudre(G, [pa, pb]);
      if (rapport.num === 1) expect(rapport.chefs).toEqual([false, true]);
      expect((fin.match ?? fin.dernier)!.manches.at(-1)!.rapport).toEqual(json(rapport));
      if (G.fini) break;
    }
    expect(j.restants()).toBe(0);
  }, LONG);
});

describe("le fichier à coller du deck dans les salles", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    const controle = async (): Promise<string> => ((await base.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    expect(ATTENDU).toBe("main de Gaulois : le deck joue dans les salles, 3 chefs en salle misée, bourse de 28 points réserve comprise");
    await base.close();
  }, LONG);

  it("s'arrête sans rien changer quand la version 3 n'est pas installée", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261130003000") });
    await expect(sans.exec(texteAColler())).rejects.toThrow(/pas installées/);
    await sans.query("rollback");
    expect((await sans.query("select to_regprocedure('internal.main_deck_en_salle_misee(text[], jsonb)') as r")).rows[0]).toEqual({ r: null });
    await sans.close();
  }, LONG);
});
