/**
 * « La main de Gaulois », phase 4 (migration 20261129001000_main_de_gaulois_salles), sur le banc PGlite de toutes les
 * migrations du dépôt :
 * - l'option du moteur : les pioches mélangées par le serveur, et une graine par manche ;
 * - le hasard du serveur : des pioches mélangées hors de toute graine, une graine neuve à chaque manche ;
 * - l'essai du titulaire tant que la main est fermée : la machine en face, sans mise, rejouée par le moteur ;
 * - deux membres qui jouent un match entier en salle misée, chaque manche rejouée par le moteur nourri du journal du
 *   hasard, la main et la pose d'en face cachées ;
 * - la bourse égale, le mode GOD, le solde, les dix matchs misés du jour, le temps, l'égalité, le départ ;
 * - la somme des soldes, des mises en jeu et des cagnottes, qui ne bouge jamais ;
 * - les réglages et refus du contrat, les droits, et le fichier que colle le pilote.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CARTES_DE_LA_MAIN, DECK_NEUF, ECONOME, EMPLACEMENTS, JOUEUR, PAQUET_DE_DEPART, carteDeLaMain, cartesDuPaquet, choisir, choisirDefausse,
  debutDeManche, defausser, duelEntier, familierDuDuel, hasardDe, melanger, nouveauDuel, resoudre,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Camp, CarteDeLaMain, DeckDeLaMain, Duel } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index.ts";
import { paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-main-de-gaulois-salles";
import { ERROR_MESSAGES, errorMessage } from "../../src/lib/compte/errors";
import {
  BOURSE_DE_SALLE, MATCHS_MISES_PAR_JOUR, POINTS_DE_BOURSE, REFUS_DES_SALLES_DE_LA_MAIN, SALLES_DE_LA_MAIN, SECONDES_DE_REVELATION_DE_LA_MAIN,
  JETONS_PAR_JOUR, JETON_EN_STATERES, SECONDES_D_ENTREE_DE_LA_MAIN, SECONDES_PAR_MANCHE_DE_LA_MAIN, bourseDuPaquet, campDeSalleDuMoteur,
  refusDeLaBourse,
} from "../../src/lib/village/contrat-main-salles";
import type { EtatDesSallesDeLaMain, MatchDeLaMain } from "../../src/lib/village/contrat-main-salles";
import { lireLesSallesDeLaMain } from "../../src/lib/village/ecran-main-salles";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre } from "./banc-pglite";
import { journalDuHasard } from "./main-journal";

const LONG = 300_000;
let db: PGlite;
let titulaire: string;

beforeAll(async () => {
  db = await baseDeTest();
  titulaire = await nouveauMembre(db);
  await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, titulaire)]);
}, LONG);
afterAll(async () => {
  await db?.close();
});

type Refus = { ok: false; error: string; detail: Record<string, unknown> | null };
type Reponse = EtatDesSallesDeLaMain | Refus;
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const nb = (m: number): number => m.toString(2).split("1").length - 1;
const placesDuMasque = (c: Camp, m: number): number[] => c.main.filter((_, i) => m & (1 << i));
const lignes = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
const une = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await lignes<{ r: T }>(sql, params))[0]!.r;

/** Un appel comme le membre `uid`, ses compteurs d'appels remis à zéro. */
async function appel(uid: string, sql: string, params: unknown[] = []): Promise<Reponse> {
  await db.query("delete from internal.duel_salle_appels where true");
  return commeMembre<Reponse>(db, uid, `select ${sql} as r`, params);
}
function ok(r: Reponse): EtatDesSallesDeLaMain {
  expect(r, JSON.stringify(r).slice(0, 300)).toMatchObject({ ok: true });
  // l'écran lit chaque réponse du serveur ; une forme qu'il ne lit pas serait une panne
  expect(lireLesSallesDeLaMain(r)).toBe(r);
  return r as EtatDesSallesDeLaMain;
}
function refus(r: Reponse, code: string): Refus {
  expect(r).toMatchObject({ ok: false, error: code });
  return r as Refus;
}
const etat = async (uid: string): Promise<EtatDesSallesDeLaMain> => ok(await appel(uid, "public.get_salles_main_gaulois()"));
const entrer = (uid: string, mise: number, numero = 0): Promise<Reponse> => appel(uid, "public.entrer_salle_main_gaulois($1::integer, $2::integer)", [mise, numero]);
const jeter = (uid: string, m: MatchDeLaMain, places: number[]): Promise<Reponse> =>
  appel(uid, "public.defausser_salle_main_gaulois($1::bigint, $2::integer, $3::integer[])", [m.match, m.manche, places]);
const poser = (uid: string, m: MatchDeLaMain, places: number[]): Promise<Reponse> =>
  appel(uid, "public.poser_salle_main_gaulois($1::bigint, $2::integer, $3::integer[])", [m.match, m.manche, places]);
const quitter = (uid: string, match: number | null = null): Promise<Reponse> => appel(uid, "public.quitter_salle_main_gaulois($1::bigint)", [match]);

const crediter = (uid: string, n: number) => db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, n]);
const solde = (uid: string): Promise<number> => une<number>("select coalesce((select solde from internal.stateres_soldes where user_id = $1), 0)::int as r", [uid]);
/** Tous les statères : les soldes, les mises des matchs en cours (des deux duels), et les cagnottes. Ne bouge jamais. */
const somme = (): Promise<number> =>
  une<number>(`select ((select coalesce(sum(solde), 0) from internal.stateres_soldes)
    + (select coalesce(sum(2 * mise), 0) from internal.main_matchs where not fini and not essai)
    + (select coalesce(sum(2 * mise), 0) from internal.duel_matchs where not fini and not essai)
    + (select coalesce(sum(montant), 0) from internal.duel_cagnottes))::int as r`);
const cagnotte = (): Promise<number> => une<number>("select coalesce(sum(montant), 0)::int as r from internal.duel_cagnottes");
const ouvrir = () => db.query("update internal.main_ouverte set ouvert = true where id");
const fermer = () => db.query("update internal.main_ouverte set ouvert = false where id");
/** Le temps passe : la manche du match est échue. */
const echoir = (id: number) => db.query("update internal.main_matchs set ouverte_le = now() - interval '40 seconds', limite = now() - interval '1 second' where id = $1", [id]);

async function donner(uid: string, cartes: readonly CarteDeLaMain[], familier: string | null = null): Promise<void> {
  for (const c of cartes) {
    if (c.rar === 0) continue;
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine) values ($1, $2, $3, 1, 'achat') on conflict do nothing", [uid, EMPLACEMENTS[c.slot], c.id]);
  }
  if (familier) await db.query("insert into internal.gaulois_familiers (user_id, familier) values ($1, $2) on conflict do nothing", [uid, familier]);
}
const enregistrer = (uid: string, numero: number, cartes: readonly string[], familier: string | null = null) =>
  commeMembre<{ ok: boolean }>(db, uid, "select public.enregistrer_paquet_main_gaulois($1::integer, $2::jsonb, $3::text) as r", [numero, JSON.stringify(cartes), familier]);

/** Les champs d'un camp que l'écran voit, comparables entre le serveur (`campDuMoteur`) et le moteur. */
const scalaires = (c: Camp): Record<string, unknown> => ({
  vie: c.vie, vieMax: c.vieMax, elan: c.elan, elanP: c.elanP, gelP: c.gelP, saign: c.saign, basUses: c.basUses, pan: c.pan,
  coupBonus: c.coupBonus, fuseeFaite: c.fuseeFaite, limite: c.limite, moins: c.moins, moinsP: c.moinsP, perte: c.perte,
  defausses: c.defausses, comp: c.comp, compN: c.compN,
});
const CLES_D_EN_FACE = ["vie", "vie_max", "elan", "elan_p", "gel_p", "saign", "bas_uses", "pan", "bonus", "coup_bonus", "fusee_faite",
  "limite", "moins", "moins_p", "perte", "defausses", "comp", "comp_n", "pioche", "familier", "main", "defausse", "jetees", "posees",
  "num", "front", "issue", "v3", "vues"].sort();

/** Le duel du moteur nourri du journal du hasard d'un match : ses paquets, ses familiers, ses pioches mélangées. */
async function duelDuMatch(id: number, machines: [number, number]): Promise<{ G: Duel; j: ReturnType<typeof journalDuHasard>; paquets: [string[], string[]] }> {
  const j = journalDuHasard(db, "main_matchs", id);
  await j.relire();
  const l = (await lignes<{ pa: string[]; pb: string[]; fa: string | null; fb: string | null; da: DeckDeLaMain | null; db: DeckDeLaMain | null }>(
    "select paquet_a as pa, paquet_b as pb, familier_a as fa, familier_b as fb, deck_a as da, deck_b as db from internal.main_matchs where id = $1", [id]))[0]!;
  const fam = (f: string | null): [number, number] | null => (f ? familierDuDuel(f) : null);
  // le deck posé au début (migration 20261130005000) : en salle misée, Pirate et Contre-espion pour un paquet sans deck
  const [da, db_] = [l.da ?? DECK_NEUF, l.db ?? DECK_NEUF];
  const G = nouveauDuel({
    paquets: [cartesDuPaquet(l.pa, da.fetiche), cartesDuPaquet(l.pb, db_.fetiche)], machines, graine: j.graine(1), familiers: [fam(l.fa), fam(l.fb)],
    pioches: j.pioches(), melangeur: j.melangeur, doctrines: [da.doctrine, db_.doctrine], chefs: [da.chef, db_.chef],
    reserves: [da.reserve.map((x) => carteDeLaMain(x)), db_.reserve.map((x) => carteDeLaMain(x))],
  });
  return { G, j, paquets: [l.pa, l.pb] };
}

/** Ce que chacun voit de son camp et de celui d'en face, comparé au moteur. */
function memeVue(v: MatchDeLaMain, G: Duel, ci: number): void {
  const moi = G.camps[ci]!, lui = G.camps[1 - ci]!;
  expect(v.cote).toBe(ci);
  expect(v.manche).toBe(G.num);
  expect(v.moi.main).toEqual(moi.main);
  expect(v.moi.defausse).toEqual(moi.defausse);
  expect(v.moi.pioche).toBe(moi.pioche.length);
  expect(scalaires(campDeSalleDuMoteur(v.moi))).toEqual(scalaires(moi));
  expect(scalaires(campDeSalleDuMoteur(v.autre))).toEqual(scalaires(lui));
  expect(Object.keys(v.autre).sort()).toEqual(CLES_D_EN_FACE);
  expect(v.autre).toMatchObject({ main: lui.main.length, defausse: lui.defausse.length, pioche: lui.pioche.length });
  expect(JSON.stringify(v)).not.toMatch(/graine|melange|jete_|pose_|joueur_|user_id/);
}

describe("l'option du moteur : le hasard du serveur", () => {
  const d = cartesDuPaquet(PAQUET_DE_DEPART);
  it("prend les pioches mélangées par le serveur sans rien tirer de la graine", () => {
    const h = hasardDe(424242);
    const p0 = melanger([...d.keys()], h), p1 = melanger([...d.keys()], h);
    const A = nouveauDuel({ paquets: [d, d], machines: [ECONOME, ECONOME], graine: 424242 });
    const B = nouveauDuel({ paquets: [d, d], machines: [ECONOME, ECONOME], graine: 777, pioches: [p0, p1] });
    expect(B.camps).toEqual(A.camps);
    expect(B.hasard.graine).toBe(777);
    expect(() => nouveauDuel({ paquets: [d, d], machines: [ECONOME, ECONOME], graine: 1, pioches: [p0, p0.slice(1)] })).toThrow(/mélangée fausse/);
    expect(() => nouveauDuel({ paquets: [d, d], machines: [ECONOME, ECONOME], graine: 1, pioches: [p0, [...p0.slice(1), 0]] })).toThrow(/mélangée fausse/);
  });

  it("remélange chaque défausse par le serveur, et ouvre chaque manche sur sa graine", () => {
    const hs = hasardDe(99), graines = [...Array(100).keys()].map((i) => 1 + ((i * 2654435761) % 2147483646));
    const appels: { camp: number; defausse: number[] }[] = [];
    const jouer = (melangeur?: (camp: number, defausse: readonly number[]) => readonly number[]): Duel => {
      const h = hasardDe(5);
      // deux fermes légendaires : un duel assez long pour que les deux camps remélangent leur défausse
      const G = nouveauDuel({ paquets: [d, d], machines: [ECONOME, ECONOME], graine: 3, familiers: [[0, 4], [0, 4]], pioches: [melanger([...d.keys()], h), melanger([...d.keys()], h)], ...(melangeur ? { melangeur } : {}) });
      while (!G.fini) {
        debutDeManche(G, graines[G.num]);
        expect(G.hasard.graine).toBe(graines[G.num - 1]);
        for (let ci = 0; ci < 2; ci++) {
          const m = choisirDefausse(G.camps[ci]!, G.camps[1 - ci]!);
          if (m) defausser(G, ci, m);
        }
        resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
      }
      return G;
    };
    const A = jouer((camp, defausse) => {
      appels.push({ camp, defausse: [...defausse] });
      return melanger([...defausse], hs);
    });
    expect(appels.length).toBeGreaterThanOrEqual(2);
    expect(new Set(appels.map((a) => a.camp))).toEqual(new Set([0, 1]));
    // les mêmes mélanges rendent le même duel
    const hs2 = hasardDe(99), rejoue: number[][] = [];
    const B = jouer((_, defausse) => {
      const p = melanger([...defausse], hs2);
      rejoue.push(p);
      return p;
    });
    expect(B.camps).toEqual(A.camps);
    expect(rejoue.length).toBe(appels.length);
    expect(() => jouer(() => [1, 2, 3])).toThrow(/mélangée fausse/);
    expect(() => debutDeManche(nouveauDuel({ paquets: [d, d], machines: [ECONOME, ECONOME], graine: 1 }), 0)).toThrow(/graine invalide/);
  });

  it("sans option, joue comme avant (la parité de la phase 1 tient)", () => {
    const o = { paquets: [d, d] as [CarteDeLaMain[], CarteDeLaMain[]], machines: [ECONOME, ECONOME] as [number, number], graine: 31337 };
    const a = duelEntier(o), b = duelEntier(o);
    expect(json(a.manches)).toEqual(json(b.manches));
    expect(a.duel.melangeur).toBeUndefined();
  });
});

describe("le hasard du serveur contre la machine", () => {
  it("mélange les pioches hors de toute graine, et tire une graine neuve à chaque manche", async () => {
    const premieres = new Set<string>(), graines = new Set<number>();
    for (let k = 0; k < 12; k++) {
      const p = (await commeMembre<{ ok: true; partie: { partie: number; moi: { main: number[] } } }>(db, titulaire, "select public.commencer_main_gaulois('hasard', 0) as r")).partie;
      const l = (await lignes<{ m: { manche: number; camp: number; pioche: number[] }[]; g: number[]; g0: number; pm: string[] }>(
        "select melanges as m, graines::integer[] as g, graine_depart::integer as g0, paquet_machine as pm from internal.main_parties where id = $1", [p.partie]))[0]!;
      expect(l.m.map((e) => [e.manche, e.camp])).toEqual([[0, 0], [0, 1]]);
      for (const e of l.m) expect([...e.pioche].sort((x, y) => x - y)).toEqual([...Array(20).keys()]);
      expect(l.g.length).toBe(1);
      expect(l.g0).toBe(l.g[0]);
      // la main de départ, ce sont les 8 dernières cartes de la pioche mélangée
      expect(p.moi.main).toEqual(l.m[0]!.pioche.slice(-8).reverse());
      premieres.add(p.moi.main.join(","));
      graines.add(l.g[0]!);
      await commeMembre(db, titulaire, "select public.abandonner_main_gaulois($1::bigint) as r", [p.partie]);
    }
    expect(premieres.size).toBe(12);
    expect(graines.size).toBe(12);
    const modestes = new Set((await lignes<{ pm: string[] }>("select paquet_machine as pm from internal.main_parties")).map((x) => x.pm.join(",")));
    expect(modestes.size).toBeGreaterThan(8);
  });
});

/** Joue la manche ouverte d'un essai : tu jettes (une manche sur deux), tu poses, puis la machine joue ; le moteur suit. */
async function mancheDEssai(G: Duel, j: ReturnType<typeof journalDuHasard>, m: MatchDeLaMain): Promise<MatchDeLaMain> {
  const [moi, elle] = G.camps;
  memeVue(m, G, 0);
  const jete = G.num % 2 ? choisirDefausse(moi, elle) : 0;
  if (jete) {
    m = ok(await jeter(titulaire, m, placesDuMasque(moi, jete))).match!;
    await j.relire();
    defausser(G, 0, jete);
    expect(m.moi.main).toEqual(moi.main);
    expect(m.moi.jetees).toBe(nb(jete));
  }
  const pose = choisir(moi, elle, G.hasard);
  m = ok(await poser(titulaire, m, placesDuMasque(moi, pose))).match!;
  expect(m.moi.pose).toEqual(placesDuMasque(moi, pose));
  expect(m.autre.posees).toBe(0);
  // la machine joue à son heure, sans voir ce que tu as jeté ni posé
  await db.query("update internal.main_matchs set machine_le = now() - interval '1 second' where id = $1", [m.match]);
  const e = await etat(titulaire);
  await j.relire();
  const jm = choisirDefausse(elle, moi);
  if (jm) defausser(G, 1, jm);
  const pm = choisir(elle, moi, G.hasard);
  const rapport = resoudre(G, [pose, pm]);
  const vu = (e.match ?? e.dernier)!;
  expect(vu.match).toBe(m.match);
  expect(vu.manches.at(-1)!.rapport).toEqual(json(rapport));
  expect(vu.manches.at(-1)!.jetees).toEqual([nb(jete), nb(jm)]);
  return vu;
}

describe("les salles de la main fermées : l'essai du titulaire", () => {
  it("assoit la machine en face au bout de 5 secondes, sans mise, et joue comme le moteur jusqu'au bout", async () => {
    const avant = await somme();
    refus(await appel(await nouveauMembre(db), "public.get_salles_main_gaulois()"), "main_fermee");
    let e = ok(await entrer(titulaire, 100, 0));
    expect(e).toMatchObject({ ouvert: false, attente: { mise: 100, numero: 0 }, match: null });
    expect(e.salles.map((s) => s.mise)).toEqual([...SALLES_DE_LA_MAIN]);
    expect(e.salles.every((s) => s.permise && !s.attente)).toBe(true);
    e = await etat(titulaire);
    expect(e.match).toBeNull();
    await db.query("update internal.main_salle_attentes set entre_le = now() - interval '6 seconds' where user_id = $1", [titulaire]);
    e = await etat(titulaire);
    let m = e.match!;
    expect(e.attente).toBeNull();
    expect(m).toMatchObject({ essai: true, compte: false, mise: 100, cote: 0, adversaire: null, manche: 1, fini: false, manches: [] });
    expect(m.moi).toMatchObject({ numero: 0, familier: null, paquet: [...PAQUET_DE_DEPART], pose: null });
    // ni mise prise, ni familier en salle misée, même dans l'essai
    expect(await solde(titulaire)).toBe(0);
    const { G, j } = await duelDuMatch(m.match, [JOUEUR, ECONOME]);
    for (;;) {
      debutDeManche(G, j.graine(G.num + 1));
      m = await mancheDEssai(G, j, m);
      if (G.fini) break;
    }
    expect(m).toMatchObject({ fini: true, fin: "combat", gain: null, verdict: G.fini!.gagnant === 0 ? 1 : G.fini!.gagnant === 1 ? -1 : 0 });
    expect(j.restants()).toBe(0);
    expect(await somme()).toBe(avant);
    const fin = await etat(titulaire);
    expect(fin.match).toBeNull();
    expect(fin.dernier!.match).toBe(m.match);
  }, LONG);
});

describe("deux membres en salle misée", () => {
  let a: string, b: string, riche: CarteDeLaMain[];
  beforeAll(async () => {
    await ouvrir();
    [a, b] = [await nouveauMembre(db), await nouveauMembre(db)];
    for (const u of [a, b]) await crediter(u, 1000);
    riche = paquetRiche(hasardDe(77));
    const legendaire = FAMILIERS.find((f) => familierDuDuel(f.id)?.[1] === 4)!.id;
    await donner(b, riche, legendaire);
    expect(await enregistrer(b, 1, riche.map((c) => c.id), legendaire)).toMatchObject({ ok: true });
  });
  afterAll(fermer);

  it("refuse un paquet hors de la bourse, puis joue un match entier comme le moteur, en cachant la main et la pose d'en face", async () => {
    const avant = await somme(), pot0 = await cagnotte();
    expect(bourseDuPaquet(riche.map((c) => c.id))).toBeGreaterThan(BOURSE_DE_SALLE);
    const r = refus(await entrer(b, 100, 1), "bourse_depassee");
    expect(r.detail).toEqual({ bourse: bourseDuPaquet(riche.map((c) => c.id)), au_plus: BOURSE_DE_SALLE });
    let ea = ok(await entrer(a, 100, 0));
    expect(ea.attente).toMatchObject({ mise: 100 });
    expect((await etat(b)).salles.find((s) => s.mise === 100)!.attente).toBe(true);
    const eb = ok(await entrer(b, 100, 0));
    expect(await solde(a)).toBe(900);
    expect(await solde(b)).toBe(900);
    expect(await somme()).toBe(avant);
    let mb = eb.match!;
    expect(mb).toMatchObject({ mise: 100, essai: false, compte: true, cote: 1, manche: 1 });
    expect(mb.adversaire!.nom).toBeTypeOf("string");
    expect(mb.moi.familier).toBeNull();
    ea = await etat(a);
    let ma = ea.match!;
    expect(ma.match).toBe(mb.match);
    const { G, j } = await duelDuMatch(ma.match, [JOUEUR, JOUEUR]);
    for (;;) {
      debutDeManche(G, j.graine(G.num + 1));
      ma = (await etat(a)).match!;
      mb = (await etat(b)).match!;
      memeVue(ma, G, 0);
      memeVue(mb, G, 1);
      const [ca, cb] = G.camps;
      // chacun jette une manche sur deux (pas la même), puis pose ; l'autre n'en voit que le nombre
      const ja = G.num % 2 ? choisirDefausse(ca, cb) : 0;
      if (ja) {
        ma = ok(await jeter(a, ma, placesDuMasque(ca, ja))).match!;
        await j.relire();
        defausser(G, 0, ja);
        expect(ma.moi.main).toEqual(ca.main);
      }
      const jb = G.num % 2 ? 0 : choisirDefausse(cb, ca);
      if (jb) {
        mb = ok(await jeter(b, mb, placesDuMasque(cb, jb))).match!;
        await j.relire();
        defausser(G, 1, jb);
      }
      mb = (await etat(b)).match!;
      expect(mb.autre.jetees).toBe(nb(ja));
      const pa = choisir(ca, cb, G.hasard), pb = choisir(cb, ca, G.hasard);
      ma = ok(await poser(a, ma, placesDuMasque(ca, pa))).match!;
      refus(await poser(a, ma, placesDuMasque(ca, pa)), "cartes_deja_posees");
      refus(await jeter(a, ma, [ca.main[0]!]), "cartes_deja_posees");
      mb = (await etat(b)).match!;
      expect(mb.autre.posees).toBe(nb(pa));
      expect(mb.moi.pose).toBeNull();
      memeVue(mb, G, 1);
      const fin = ok(await poser(b, mb, placesDuMasque(cb, pb)));
      await j.relire();
      const rapport = resoudre(G, [pa, pb]);
      const vu = (fin.match ?? fin.dernier)!;
      expect(vu.manches.length).toBe(rapport.num);
      expect(vu.manches.at(-1)!.rapport).toEqual(json(rapport));
      expect(vu.manches.at(-1)!.jetees).toEqual([nb(ja), nb(jb)]);
      expect(vu.manches.at(-1)!.cartes).toEqual([rapport.poses[0].map((p) => ca.paquet[p]!.id), rapport.poses[1].map((p) => cb.paquet[p]!.id)]);
      if (G.fini) break;
    }
    expect(j.restants()).toBe(0);
    const verdictA = G.fini!.gagnant === 0 ? 1 : G.fini!.gagnant === 1 ? -1 : 0;
    const da = (await etat(a)).dernier!, db_ = (await etat(b)).dernier!;
    expect(da).toMatchObject({ fini: true, fin: "combat", verdict: verdictA });
    expect(db_).toMatchObject({ fini: true, fin: "combat", verdict: -verdictA });
    // le gagnant au combat gagne un jeton, qui attend : aucun des deux n'a joué avec le clan aujourd'hui
    if (verdictA !== 0) {
      expect((verdictA === 1 ? da : db_).jeton).toEqual({ stateres: JETON_EN_STATERES, verse: false });
      expect((verdictA === 1 ? db_ : da).jeton).toBeNull();
      expect((await etat(verdictA === 1 ? a : b)).jetons).toMatchObject({ gagnes: 1, en_attente: 1, au_plus: JETONS_PAR_JOUR, stateres: JETON_EN_STATERES });
    }
    if (verdictA === 0) {
      expect([await solde(a), await solde(b)]).toEqual([1000, 1000]);
      expect(da.gain).toBe(100);
    } else {
      const [gagnant, perdant] = verdictA === 1 ? [a, b] : [b, a];
      expect(await solde(gagnant)).toBe(900 + 180);
      expect(await solde(perdant)).toBe(900);
      expect(await cagnotte()).toBe(pot0 + 20);
      expect((verdictA === 1 ? da : db_).gain).toBe(180);
      expect((verdictA === 1 ? db_ : da).gain).toBe(0);
    }
    expect(await somme()).toBe(avant);
  }, LONG);

  it("donne le match à qui a posé quand le temps passe, l'égalité quand personne n'a posé, et le perd à qui s'en va", async () => {
    const avant = await somme();
    // a pose, b non : a gagne
    ok(await entrer(a, 50, 0));
    let m = ok(await entrer(b, 50, 0)).match!;
    const va = (await etat(a)).match!;
    ok(await poser(a, va, [va.moi.main[0]!]));
    await echoir(m.match);
    const fin = (await etat(b)).dernier!;
    expect(fin).toMatchObject({ match: m.match, fin: "temps", verdict: -1, gain: 0 });
    // une victoire au temps ou par un départ ne donne pas de jeton
    expect((await etat(a)).dernier).toMatchObject({ match: m.match, verdict: 1, jeton: null });
    // personne n'a posé : chacun reprend sa mise
    const s = [await solde(a), await solde(b)];
    ok(await entrer(a, 25, 0));
    m = ok(await entrer(b, 25, 0)).match!;
    await echoir(m.match);
    expect((await etat(a)).dernier).toMatchObject({ match: m.match, fin: "temps", verdict: 0, gain: 25 });
    expect([await solde(a), await solde(b)]).toEqual(s);
    // b quitte : a gagne
    ok(await entrer(a, 25, 0));
    m = ok(await entrer(b, 25, 0)).match!;
    refus(await entrer(b, 25, 0), "match_en_cours");
    const q = ok(await quitter(b, m.match));
    expect(q.dernier).toMatchObject({ match: m.match, fin: "quitte", verdict: -1, jeton: null });
    expect((await etat(a)).dernier).toMatchObject({ match: m.match, verdict: 1, jeton: null });
    expect(await somme()).toBe(avant);
  }, LONG);

  it("ferme la salle misée au mode GOD, au solde trop court et après dix matchs misés ; la salle sans mise reste ouverte", async () => {
    const pauvre = await nouveauMembre(db), god = await nouveauMembre(db), dix = await nouveauMembre(db);
    refus(await entrer(pauvre, 25, 0), "solde_insuffisant");
    expect((await etat(pauvre)).salles.map((s) => s.permise)).toEqual([true, false, false, false, false, false, false]);
    ok(await entrer(pauvre, 0, 0));
    ok(await quitter(pauvre));
    await crediter(god, 1000);
    await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, $2::jsonb)", [god, JSON.stringify({ gaulois: { tenue: {} } })]);
    refus(await entrer(god, 25, 0), "mode_god");
    expect((await etat(god)).god).toBe(true);
    // la salle sans mise, en essai du mode GOD : on joue, rien ne compte
    ok(await entrer(god, 0, 0));
    const m = ok(await entrer(pauvre, 0, 0)).match!;
    expect(m).toMatchObject({ mise: 0, compte: false, gain: null });
    ok(await quitter(pauvre, m.match));
    expect((await etat(god)).dernier).toMatchObject({ match: m.match, verdict: 1, fin: "quitte", gain: null });
    // dix matchs misés aujourd'hui : plus d'autre
    await crediter(dix, 1000);
    const modele = (await lignes<{ id: number }>("select id::int from internal.main_matchs where mise > 0 and not essai order by id limit 1"))[0]!.id;
    for (let k = 0; k < MATCHS_MISES_PAR_JOUR; k++) {
      await db.query(`insert into internal.main_matchs (mise, essai, compte, jour, joueur_a, joueur_b, numero_a, numero_b, paquet_a, paquet_b,
          camp_a, camp_b, graine, ouverte_le, limite, fini, verdict, fin, fini_le)
        select mise, essai, compte, jour, $2, null, numero_a, numero_b, paquet_a, paquet_b, camp_a, camp_b, graine, ouverte_le, limite, true, 0, 'temps', now()
        from internal.main_matchs where id = $1`, [modele, dix]);
    }
    refus(await entrer(dix, 25, 0), "trop_de_matchs");
    expect((await etat(dix)).jour).toMatchObject({ joues: MATCHS_MISES_PAR_JOUR, au_plus: MATCHS_MISES_PAR_JOUR });
    ok(await entrer(dix, 0, 0));
    ok(await quitter(dix));
  }, LONG);

  it("refusent les envois hors du match, de la manche ou de la main, et oublient qui ne donne plus de nouvelles", async () => {
    refus(await entrer(a, 30, 0), "salle_inconnue");
    refus(await entrer(a, 0, 4), "invalid_request");
    refus(await entrer(a, 0, 2), "paquet_inconnu");
    ok(await entrer(a, 0, 0));
    const m = ok(await entrer(b, 0, 1)).match!;
    // la salle sans mise : la collection compte pleinement, paquet et familier
    expect(m.moi).toMatchObject({ numero: 1, familier: expect.any(String) });
    const ma = (await etat(a)).match!;
    expect(ma.autre.familier).toBe(m.moi.familier);
    const dehors = [...Array(20).keys()].find((x) => !ma.moi.main.includes(x))!;
    refus(await poser(a, { ...ma, manche: 2 }, [ma.moi.main[0]!]), "mauvaise_manche");
    refus(await poser(a, { ...ma, match: 999999 }, [ma.moi.main[0]!]), "match_inconnu");
    for (const mal of [[], [dehors], [ma.moi.main[0]!, ma.moi.main[0]!]]) {
      refus(await poser(a, ma, mal), "cartes_invalides");
      refus(await jeter(a, ma, mal), "cartes_invalides");
    }
    expect(refus(await jeter(a, ma, ma.moi.main.slice(0, 4)), "defausse_refusee").detail).toEqual({ raison: "3 cartes au plus." });
    expect(refus(await poser(a, ma, [...ma.moi.main]), "pose_refusee").detail!["raison"]).toBeTypeOf("string");
    ok(await jeter(a, ma, ma.moi.main.slice(0, 2)));
    expect(refus(await jeter(a, ma, [ma.moi.main[2]!]), "defausse_refusee").detail).toEqual({ raison: "Plus de défausse cette manche." });
    ok(await quitter(a, ma.match));
    refus(await poser(a, ma, [ma.moi.main[0]!]), "match_fini");
    // sans nouvelles depuis 10 secondes, l'attente s'efface
    ok(await entrer(a, 250, 0));
    await db.query("update internal.main_salle_attentes set vu_le = now() - interval '11 seconds' where user_id = $1", [a]);
    expect((await etat(b)).salles.find((s) => s.mise === 250)!.attente).toBe(false);
    expect((await etat(a)).attente).toBeNull();
  }, LONG);

  it("finit en égalité, mises rendues, un match misé quand la main se ferme", async () => {
    const avant = await somme(), s = [await solde(a), await solde(b)];
    ok(await entrer(a, 25, 0));
    const m = ok(await entrer(b, 25, 0)).match!;
    await fermer();
    await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1) on conflict do nothing", [await discordDe(db, a)]);
    try {
      expect((await etat(a)).dernier).toMatchObject({ match: m.match, fin: "ferme", verdict: 0, gain: 25 });
    } finally {
      await db.query("delete from internal.stateres_don_titulaire where discord_id = $1", [await discordDe(db, a)]);
      await ouvrir();
    }
    expect([await solde(a), await solde(b)]).toEqual(s);
    expect(await somme()).toBe(avant);
  }, LONG);
});

describe("les jetons de la main de Gaulois", () => {
  const donnerJeton = (u: string, adv: string, ref: string): Promise<boolean> =>
    une<boolean>("select internal.main_donner_jeton($1::uuid, $2::uuid, $3) as r", [u, adv, ref]);
  const versements = async (u: string): Promise<number[]> =>
    (await lignes<{ m: number }>("select montant as m from internal.stateres_mouvements where user_id = $1 and nature = 'main_jeton' order by id", [u])).map((x) => x.m);
  let partie = 0;
  /** Le compte a joué avec le clan aujourd'hui : une partie payée au journal des statères. */
  const jouerAvecLeClan = (u: string) =>
    db.query("insert into internal.stateres_mouvements (user_id, nature, montant, partie, debut, points, gaulois, regle) values ($1, 'victoire', 60, $2, now(), 1, 2, 'entier-60')", [u, `essai-jeton-${++partie}`]);

  it("se donnent seulement la main ouverte, hors du mode GOD, à un autre membre, un par adversaire, six par jour", async () => {
    const [u, v, god] = [await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db)];
    expect(await donnerJeton(u, v, "essai/ferme")).toBe(false);
    await ouvrir();
    try {
      expect(await donnerJeton(u, u, "essai/soi")).toBe(false);
      await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, $2::jsonb)", [god, JSON.stringify({ gaulois: { tenue: {} } })]);
      expect(await donnerJeton(god, u, "essai/god")).toBe(false);
      // pas encore joué avec le clan aujourd'hui : le jeton attend, aucun statère
      expect(await donnerJeton(u, v, "essai/1")).toBe(true);
      expect(await donnerJeton(u, v, "essai/2")).toBe(false);
      expect(await versements(u)).toEqual([]);
      expect(await une<number>("select count(*)::int as r from internal.main_jetons where user_id = $1 and verse_le is null", [u])).toBe(1);
      // la partie du clan comptée : la tâche de chaque minute le verse, une seule fois
      await jouerAvecLeClan(u);
      const avant = await solde(u);
      await db.query("select internal.main_salles_reveil()");
      await db.query("select internal.main_salles_reveil()");
      expect(await versements(u)).toEqual([JETON_EN_STATERES]);
      expect(await solde(u)).toBe(avant + JETON_EN_STATERES);
      // le jour joué, un jeton gagné se verse aussitôt ; six adversaires au plus
      const donnes: boolean[] = [];
      for (let k = 0; k < JETONS_PAR_JOUR; k++) donnes.push(await donnerJeton(u, await nouveauMembre(db), `essai/autre-${k}`));
      expect(donnes).toEqual([...Array<boolean>(JETONS_PAR_JOUR - 1).fill(true), false]);
      expect(await versements(u)).toEqual(Array<number>(JETONS_PAR_JOUR).fill(JETON_EN_STATERES));
      // un jeton de plus de deux jours ne se verse plus
      await db.query("insert into internal.main_jetons (user_id, jour, adversaire, ref) values ($1, internal.duel_jour(now()) - 3, $2, 'essai/vieux')", [v, u]);
      await jouerAvecLeClan(v);
      expect(await une<number>("select internal.main_verser_jetons($1::uuid) as r", [v])).toBe(0);
      // en essai du mode GOD, rien ne se verse
      await db.query("insert into internal.main_jetons (user_id, jour, adversaire, ref) values ($1, internal.duel_jour(now()), $2, 'essai/god-attend')", [god, u]);
      await jouerAvecLeClan(god);
      expect(await une<number>("select internal.main_verser_jetons($1::uuid) as r", [god])).toBe(0);
    } finally {
      await fermer();
    }
  });
});

describe("le contrat et les droits des salles de la main", () => {
  it("disent les mêmes réglages et la même bourse que le serveur", async () => {
    expect(await une<number[]>("select internal.main_salles_mises() as r")).toEqual([...SALLES_DE_LA_MAIN]);
    expect(await une<number[]>("select internal.main_bourse_points() as r")).toEqual([...POINTS_DE_BOURSE]);
    expect(await une<number>("select internal.main_bourse() as r")).toBe(BOURSE_DE_SALLE);
    const regles = (await etat(titulaire)).regles;
    expect(regles).toMatchObject({
      secondes: SECONDES_PAR_MANCHE_DE_LA_MAIN, revelation: SECONDES_DE_REVELATION_DE_LA_MAIN, entree: SECONDES_D_ENTREE_DE_LA_MAIN,
      par_jour: MATCHS_MISES_PAR_JOUR, bourse: BOURSE_DE_SALLE, part_cagnotte: 10,
    });
    expect(bourseDuPaquet(PAQUET_DE_DEPART)).toBe(28);
    expect(refusDeLaBourse(PAQUET_DE_DEPART)).toBeNull();
    const h = hasardDe(5);
    for (const ids of [PAQUET_DE_DEPART, ...[1, 2, 3, 4].map(() => paquetRiche(h).map((c) => c.id)), CARTES_DE_LA_MAIN.slice(0, 25).map((c) => c.id), ["inconnue"]]) {
      expect(await une<number>("select internal.main_bourse_du_paquet($1::text[]) as r", [ids])).toBe(bourseDuPaquet(ids));
    }
    expect(refusDeLaBourse(paquetRiche(h).map((c) => c.id))).toMatch(/points : 28 au plus/);
  });

  it("ont chacun un message en français, en mots plutôt qu'en signes", () => {
    for (const c of [...REFUS_DES_SALLES_DE_LA_MAIN, "salle_inconnue", "match_en_cours", "trop_de_matchs", "match_inconnu", "match_fini"]) {
      expect(ERROR_MESSAGES, c).toHaveProperty(c);
      expect(errorMessage(c), c).not.toMatch(/[<>=÷×%]/);
    }
  });

  it("ne laissent rien des tables aux membres connectés", async () => {
    const tables = (await lignes<{ permis: boolean }>(
      `select has_table_privilege(r, 'internal.' || t, d) as permis
       from unnest(array['main_salle_attentes', 'main_matchs', 'main_jetons']) t, unnest(array['anon', 'authenticated']) r,
         unnest(array['select', 'insert', 'update', 'delete']) d`));
    expect(tables.length).toBe(24);
    expect(tables.filter((x) => x.permis)).toEqual([]);
    const rls = await lignes<{ r: boolean }>("select relrowsecurity as r from pg_class where oid in ('internal.main_salle_attentes'::regclass, 'internal.main_matchs'::regclass, 'internal.main_jetons'::regclass)");
    expect(rls.every((x) => x.r)).toBe(true);
    expect(await une<number>("select count(*)::int as r from cron.job where jobname = 'gal-main-salles'")).toBe(1);
  });
});

describe("le fichier à coller des salles de la main", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    const controle = async (): Promise<string> => ((await base.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    expect(ATTENDU).toBe("main de Gaulois, hasard, salles et jetons : installés, version 1, fermée");
    await base.close();
  }, LONG);

  it("s'arrête sans rien changer quand la main de Gaulois n'est pas installée", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261128002000") });
    await expect(sans.exec(texteAColler())).rejects.toThrow(/pas installée/);
    await sans.query("rollback");
    expect((await sans.query("select to_regclass('internal.main_matchs') as r")).rows[0]).toEqual({ r: null });
    await sans.close();
  }, LONG);
});
