/**
 * « La main de Gaulois » : les fonctions de l'écran (migration 20261128002000_main_de_gaulois), sur le banc PGlite. Des
 * parties entières jouées par ces fonctions, comme l'écran les jouera, rendent le même duel que le moteur TypeScript rejoué
 * dans le même ordre (début de manche, défausse puis pose de la machine, ta défausse, ta pose, la manche). Puis les refus,
 * l'interrupteur, les droits, et le fichier à coller.
 */
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  CARTES_DE_LA_MAIN, EMPLACEMENTS, JOUEUR, PAQUET_DE_DEPART, avantLaPose, cartesDuPaquet, choisir, choisirDefausse, debutDeManche, defausser,
  familierDuDuel, hasardDe, nouveauDuel, refusDeLaDefausse, refusDeLaPose, refusDuPaquet, resoudre, scoreDe,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Camp, CarteDeLaMain } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index.ts";
import { paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-main-de-gaulois";
import { ERROR_MESSAGES, errorMessage } from "../../src/lib/compte/errors";
import { MACHINE_DU_NIVEAU, REFUS_DE_LA_MAIN, campDuMoteur } from "../../src/lib/village/contrat-main";
import type { EtatDeLaMain, NiveauDeLaMain, PaquetsDeLaMain, PartieDeLaMain, PartieDeLaMainRendue } from "../../src/lib/village/contrat-main";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre } from "./banc-pglite";
import { estUnPaquetModeste, journalDuHasard } from "./main-journal";

const MIGRATION = `${NOM}.sql`;
let db: PGlite;
let titulaire: string;
beforeAll(async () => {
  db = await baseDeTest();
  // Le hasard d'essai : tant que public.t_hasard_fixe a sa ligne, internal.village_hasard() rend une suite fixée par la
  // graine (48 bits du md5 de la graine et du rang du tirage, comme il en tire 48 de gen_random_uuid) ; sinon le vrai hasard
  // du serveur. Toutes les pioches, graines de manche, paquets et familiers de la machine passent par lui (migration
  // 20261129001000_main_de_gaulois_salles) : une partie jouée avec la même graine est toujours la même.
  await db.exec(`
    create table public.t_hasard_fixe (id boolean primary key default true check (id), graine text not null, n bigint not null default 0);
    alter function internal.village_hasard() rename to village_hasard_vrai;
    create function internal.village_hasard() returns double precision language plpgsql volatile set search_path = public, pg_temp as $$
    declare v_g text; v_n bigint;
    begin
      update public.t_hasard_fixe set n = n + 1 returning graine, n into v_g, v_n;
      if v_g is null then return internal.village_hasard_vrai(); end if;
      return ('x' || left(md5(v_g || ':' || v_n), 12))::bit(48)::bigint / 281474976710656.0::double precision;
    end $$;
    revoke all on function internal.village_hasard() from public, anon, authenticated;
  `);
  titulaire = await nouveauMembre(db);
  await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, titulaire)]);
}, 120_000);

type Refus = { ok: false; error: string; detail: { raison?: string } | null };
type Reponse<T> = T | Refus;
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const nb = (m: number): number => m.toString(2).split("1").length - 1;
const placesDuMasque = (c: Camp, m: number): number[] => c.main.filter((_, i) => m & (1 << i));

const etat = (uid: string): Promise<Reponse<EtatDeLaMain>> => commeMembre(db, uid, "select public.get_main_gaulois() as r");
const enregistrer = (uid: string, numero: number | null, cartes: unknown, familier: string | null = null): Promise<Reponse<PaquetsDeLaMain>> =>
  commeMembre(db, uid, "select public.enregistrer_paquet_main_gaulois($1::integer, $2::jsonb, $3::text) as r", [numero, JSON.stringify(cartes), familier]);
const defense = (uid: string, numero: number): Promise<Reponse<PaquetsDeLaMain>> =>
  commeMembre(db, uid, "select public.choisir_defense_main_gaulois($1::integer) as r", [numero]);
const commencer = (uid: string, niveau: string, numero: number): Promise<Reponse<PartieDeLaMainRendue>> =>
  commeMembre(db, uid, "select public.commencer_main_gaulois($1::text, $2::integer) as r", [niveau, numero]);
const jeter = (uid: string, partie: number, manche: number, places: number[]): Promise<Reponse<PartieDeLaMainRendue>> =>
  commeMembre(db, uid, "select public.defausser_main_gaulois($1::bigint, $2::integer, $3::integer[]) as r", [partie, manche, places]);
const poser = (uid: string, partie: number, manche: number, places: number[]): Promise<Reponse<PartieDeLaMainRendue>> =>
  commeMembre(db, uid, "select public.poser_main_gaulois($1::bigint, $2::integer, $3::integer[]) as r", [partie, manche, places]);
const abandonner = (uid: string, partie: number): Promise<Reponse<PartieDeLaMainRendue>> =>
  commeMembre(db, uid, "select public.abandonner_main_gaulois($1::bigint) as r", [partie]);

function ok<T>(r: Reponse<T>): T {
  expect(r, JSON.stringify(r).slice(0, 300)).toMatchObject({ ok: true });
  return r as T;
}
function refus(r: Reponse<unknown>, code: string): Refus {
  expect(r).toMatchObject({ ok: false, error: code });
  return r as Refus;
}

/** Donne à un membre les cartes d'un paquet qui ne sont pas de base, et un familier. */
async function donner(uid: string, cartes: readonly CarteDeLaMain[], familier: string | null = null): Promise<void> {
  for (const c of cartes) {
    if (c.rar === 0) continue;
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine) values ($1, $2, $3, 1, 'achat') on conflict do nothing", [uid, EMPLACEMENTS[c.slot], c.id]);
  }
  if (familier) await db.query("insert into internal.gaulois_familiers (user_id, familier) values ($1, $2) on conflict do nothing", [uid, familier]);
}

/** Les champs d'un camp que l'écran voit, comparables entre le serveur (`campDuMoteur`) et le moteur. */
const scalaires = (c: Camp): Record<string, unknown> => ({
  vie: c.vie, vieMax: c.vieMax, elan: c.elan, elanP: c.elanP, gelP: c.gelP, saign: c.saign, basUses: c.basUses, pan: c.pan,
  coupBonus: c.coupBonus, fuseeFaite: c.fuseeFaite, limite: c.limite, moins: c.moins, moinsP: c.moinsP, perte: c.perte,
  defausses: c.defausses, comp: c.comp, compN: c.compN,
});

const CLES_DE_LA_MACHINE = ["vie", "vie_max", "elan", "elan_p", "gel_p", "saign", "bas_uses", "pan", "bonus", "coup_bonus", "fusee_faite",
  "limite", "moins", "moins_p", "perte", "defausses", "comp", "comp_n", "pioche", "familier", "main", "defausse", "jetees", "posees",
  "num", "front", "issue", "v3", "vues"].sort();

/**
 * Joue une partie entière par les fonctions de l'écran, et la même par le moteur, dans le même ordre. `style` change ta façon
 * de jouer : 0 jette une manche sur deux et pose la meilleure ; 1 jette l'autre manche sur deux ; 2 ne jette jamais et pose
 * parfois une seule carte. Rend la partie finie et le nombre de tirages rares vus.
 */
async function rejouer(uid: string, niveau: NiveauDeLaMain, numero: number, paquet: readonly string[], familier: [number, number] | null, style: number): Promise<{ partie: PartieDeLaMain; rares: number; pieges: number }> {
  let partie = ok(await commencer(uid, niveau, numero)).partie;
  // Le hasard du serveur (migration 20261129001000) : ses pioches mélangées et la graine de chaque manche, que le moteur relit.
  const j = journalDuHasard(db, "main_parties", partie.partie);
  await j.relire();
  const ligne = (await db.query<{ pm: string[] }>("select paquet_machine as pm from internal.main_parties where id = $1", [partie.partie])).rows[0]!;
  expect(estUnPaquetModeste(ligne.pm)).toBe(true);
  const pm = cartesDuPaquet(ligne.pm);
  const fm: [number, number] = [partie.machine.familier[0], partie.machine.familier[1]];
  expect(fm[0] >= 0 && fm[0] <= 4 && fm[1] >= 0 && fm[1] <= 1).toBe(true);
  expect(partie.moi.paquet).toEqual(paquet);
  expect(partie).toMatchObject({ contre: "machine", niveau, numero, manche: 1, fini: false, verdict: null, manches: [] });
  const G = nouveauDuel({
    paquets: [cartesDuPaquet(paquet), pm], machines: [JOUEUR, MACHINE_DU_NIVEAU[niveau]], graine: j.graine(1), familiers: [familier, fm],
    pioches: j.pioches(), melangeur: j.melangeur,
  });
  let rares = 0, pieges = 0;
  for (;;) {
    debutDeManche(G, j.graine(G.num + 1));
    const jm = avantLaPose(G, 1);
    const posem = choisir(G.camps[1], G.camps[0], G.hasard);
    const [moi, elle] = G.camps;

    // l'écran voit la même manche que le moteur, et de la machine seulement des nombres
    expect(partie.manche).toBe(G.num);
    expect(partie.moi.main).toEqual(moi.main);
    expect(partie.moi.defausse).toEqual(moi.defausse);
    expect(partie.moi.pioche).toBe(moi.pioche.length);
    expect(scalaires(campDuMoteur(partie.moi))).toEqual(scalaires(moi));
    expect(scalaires(campDuMoteur(partie.machine, MACHINE_DU_NIVEAU[niveau]))).toEqual(scalaires(elle));
    expect(Object.keys(partie.machine).sort()).toEqual(CLES_DE_LA_MACHINE);
    expect(partie.machine).toMatchObject({ main: elle.main.length, defausse: elle.defausse.length, pioche: elle.pioche.length, jetees: nb(jm), posees: nb(posem) });
    expect(JSON.stringify(partie)).not.toMatch(/graine|pose_machine|jete_machine|melanges/);

    const jete = style < 2 && (G.num + style) % 2 === 0 ? choisirDefausse(moi, elle) : 0;
    if (jete) {
      expect(refusDeLaDefausse(campDuMoteur(partie.moi), jete)).toBeNull();
      partie = ok(await jeter(uid, partie.partie, partie.manche, placesDuMasque(moi, jete))).partie;
      await j.relire();
      defausser(G, 0, jete);
      expect(partie.moi.main).toEqual(moi.main);
      expect(partie.moi.jetees).toBe(nb(jete));
      expect(partie.moi.defausses).toBe(0);
    }

    // la meilleure pose, ou une seule carte ; choisir() d'un joueur ne tire rien du hasard
    const pose = style === 2 && G.num % 3 === 0 ? 1 << (moi.main.length - 1) : choisir(moi, elle, G.hasard);
    const places = placesDuMasque(moi, pose);
    const prevu = scoreDe(places.map((p) => moi.paquet[p]!), campDuMoteur(partie.moi), campDuMoteur(partie.machine, MACHINE_DU_NIVEAU[niveau]))[0];
    expect(refusDeLaPose(campDuMoteur(partie.moi), pose)).toBeNull();
    const vue = (await commeMembre<EtatDeLaMain>(db, uid, "select public.get_main_gaulois() as r")).partie;
    expect(vue).toEqual(partie);
    partie = ok(await poser(uid, partie.partie, partie.manche, places)).partie;
    await j.relire();
    const rapport = resoudre(G, [pose, posem]);
    const derniere = partie.manches.at(-1)!;
    expect(partie.manches.length).toBe(rapport.num);
    expect(derniere.rapport).toEqual(json(rapport));
    expect(derniere.jetees).toEqual([nb(jete), nb(jm)]);
    expect(derniere.cartes).toEqual([rapport.poses[0].map((p) => G.camps[0].paquet[p]!.id), rapport.poses[1].map((p) => G.camps[1].paquet[p]!.id)]);
    // le score montré avant de poser est celui du serveur, avant la farce des Drôles et les pièges (version 3 : avantPieges)
    const doubles = (rapport.farces[0] ? 1 : 0) + rapport.chances[0].length;
    expect(prevu * 2 ** doubles).toBe(rapport.avantPieges[0]);
    rares += doubles + (rapport.farces[1] ? 1 : 0) + rapport.chances[1].length;
    pieges += rapport.pieges.length;
    if (G.fini) {
      expect(partie).toMatchObject({ fini: true, abandon: false, verdict: G.fini.gagnant === 0 ? 1 : G.fini.gagnant === 1 ? -1 : 0 });
      expect(partie.machine).toMatchObject({ jetees: 0, posees: 0 });
      break;
    }
  }
  const fin = (await db.query<{ g: number; cj: Record<string, unknown> }>("select graine::integer as g, to_jsonb(camp_joueur) as cj from internal.main_parties where id = $1", [partie.partie])).rows[0]!;
  expect(fin.g).toBe(G.hasard.graine);
  expect(fin.cj.pioche).toEqual(G.camps[0].pioche);
  expect(j.restants()).toBe(0);
  return { partie, rares, pieges };
}

describe("la main de Gaulois jouée par l'écran", () => {
  it("rend, partie après partie, le même duel que le moteur rejoué dans le même ordre", async () => {
    // Le hasard du serveur fixé par une graine : le nombre de manches des quatre parties ne dépend plus du tirage du jour.
    await db.query("insert into public.t_hasard_fixe (graine) values ('main-serveur-21')");
    try {
      await quatreParties();
      // le hasard fixé a bien servi : sans lui, le serveur aurait tiré dans le vrai hasard
      const fixe = (await db.query<{ n: number }>("select n::integer as n from public.t_hasard_fixe")).rows[0]!;
      expect(fixe.n).toBeGreaterThan(0);
    } finally {
      await db.query("delete from public.t_hasard_fixe where true");
    }
  }, 300_000);

  async function quatreParties(): Promise<void> {
    const legendaire = FAMILIERS.find((f) => familierDuDuel(f.id)?.[1] === 4)!.id;
    const drole = FAMILIERS.find((f) => familierDuDuel(f.id)?.[0] === 4 && familierDuDuel(f.id)?.[1] === 4)!.id;
    const riche = paquetRiche(hasardDe(77)), autre = paquetRiche(hasardDe(4242));
    await donner(titulaire, [...riche, ...autre], legendaire);
    await donner(titulaire, [], drole);
    ok(await enregistrer(titulaire, 1, riche.map((c) => c.id), legendaire));
    ok(await enregistrer(titulaire, 2, autre.map((c) => c.id), drole));

    let manches = 0, rares = 0, pieges = 0;
    const parties: [NiveauDeLaMain, number, readonly string[], [number, number] | null, number][] = [
      ["econome", 0, PAQUET_DE_DEPART, null, 0],
      ["glouton", 1, riche.map((c) => c.id), familierDuDuel(legendaire), 1],
      ["hasard", 2, autre.map((c) => c.id), familierDuDuel(drole), 2],
      ["econome", 1, riche.map((c) => c.id), familierDuDuel(legendaire), 2],
    ];
    for (const [niveau, numero, paquet, familier, style] of parties) {
      const r = await rejouer(titulaire, niveau, numero, paquet, familier, style);
      expect(r.partie.compte).toBe(false);
      manches += r.partie.manches.length;
      rares += r.rares;
      pieges += r.pieges;
    }
    // Avec la graine « main-serveur-21 » (règles lisibles, version 4) : toujours 35 manches, 2 tirages rares (la farce des
    // Drôles) et 56 lignes de pièges (chaque piège dit ce qu'il a fait, même sans rien prendre). La graine 17 de la version 3
    // ne tirait plus aucune farce. Plus de 30 manches, pour que la comparaison couvre beaucoup de manches : si un changement du
    // serveur ou du moteur change ces nombres, les remesurer sans passer sous 30 manches ni à 0 tirage rare ou piège (au
    // besoin, une autre graine).
    expect(manches).toBeGreaterThan(30);
    expect(rares).toBeGreaterThan(0);
    expect(pieges).toBeGreaterThan(0);
    expect([manches, rares, pieges]).toEqual([35, 2, 56]);
    const e = ok(await etat(titulaire));
    expect(e.partie).toBeNull();
    expect(e.derniere).toMatchObject({ fini: true, niveau: "econome", numero: 1 });
    expect(e.bilan.victoires + e.bilan.defaites + e.bilan.egalites).toBe(4);
    expect(e.bilan.abandons).toBe(0);
  }

  it("montre la collection, les familiers, le paquet de départ et les paquets", async () => {
    const uid = await nouveauMembre(db);
    const e0 = ok(await commeMembre<Reponse<EtatDeLaMain>>(db, titulaire, "select public.get_main_gaulois() as r"));
    expect(e0).toMatchObject({ ouvert: false, version: 4, depart: { cartes: [...PAQUET_DE_DEPART] }, decks: [], chefs: [1, 2, 3] });
    expect(e0.paquets.map((p) => [p.numero, p.defense, p.refus])).toEqual([[1, true, null], [2, false, null]]);
    // un membre neuf : les cartes de base, aucun familier ; le familier de départ est celui que son Gaulois montre
    await db.query("update internal.main_ouverte set ouvert = true where id");
    try {
      const e = ok(await etat(uid));
      expect(e.collection).toEqual(CARTES_DE_LA_MAIN.filter((c) => c.rar === 0).map((c) => c.id));
      expect(e).toMatchObject({ ouvert: true, familiers: [], depart: { familier: null }, paquets: [], partie: null, derniere: null });
      const f = FAMILIERS[3]!.id, carte = CARTES_DE_LA_MAIN.find((c) => c.rar === 3)!;
      await donner(uid, [carte], f);
      await db.query("update internal.gaulois set familier = $2 where user_id = $1", [uid, f]);
      const e2 = ok(await etat(uid));
      expect(e2.familiers).toEqual([f]);
      expect(e2.depart.familier).toBe(f);
      expect(e2.collection).toContain(carte.id);
      expect(e2.collection.length).toBe(e.collection.length + 1);
      // le paquet de départ joue le familier montré, sans posséder ses cartes
      const p = ok(await commencer(uid, "hasard", 0)).partie;
      expect(p.moi.familier).toBe(f);
      expect(p.moi.comp).toBe(familierDuDuel(f)![0]);
      ok(await abandonner(uid, p.partie));
    } finally {
      await db.query("update internal.main_ouverte set ouvert = false where id");
    }
  });
});

describe("les refus de la main de Gaulois", () => {
  it("refusent un paquet hors des règles, mal formé, ou qui n'est pas au membre", async () => {
    const u = titulaire;
    const bases = CARTES_DE_LA_MAIN.filter((c) => c.rar === 0).map((c) => c.id), base = bases[0]!;
    // 20 cartes de base, que tout le monde a : seul le reste compte dans ces refus
    const deBase = [...bases, ...bases, ...bases].slice(0, 20);
    expect(refusDuPaquet(deBase)).toBeNull();
    const absente = (await db.query<{ o: string }>(
      "select c.objet as o from internal.duel_cartes c where c.rarete = 'mystique' and not exists (select 1 from internal.gaulois_inventaire i where i.user_id = $1 and i.objet = c.objet) order by c.rang limit 1", [u])).rows[0]!.o;
    const sansLui = (await db.query<{ f: string }>(
      "select f.familier as f from internal.familiers f where not exists (select 1 from internal.gaulois_familiers g where g.user_id = $1 and g.familier = f.familier) order by f.familier limit 1", [u])).rows[0]!.f;
    const court = deBase.slice(0, 19), trop = [...deBase.slice(4), base, base, base, base];
    expect(refus(await enregistrer(u, 3, court), "paquet_refuse").detail).toEqual({ raison: refusDuPaquet(court) });
    expect(refus(await enregistrer(u, 3, trop), "paquet_refuse").detail).toEqual({ raison: refusDuPaquet(trop) });
    expect(refus(await enregistrer(u, 3, [...deBase.slice(1), "inconnue"]), "paquet_refuse").detail).toEqual({ raison: "Carte inconnue : inconnue" });
    for (const mal of [{ a: 1 }, "fronde", [1, 2], ["Fronde"], null, Array(61).fill(base)]) refus(await enregistrer(u, 3, mal), "paquet_invalide");
    refus(await enregistrer(u, 3, [...deBase.slice(1), absente]), "paquet_non_possede");
    refus(await enregistrer(u, 3, deBase, sansLui), "familier_non_possede");
    refus(await enregistrer(u, 3, deBase, "inconnu"), "familier_non_possede");
    for (const n of [0, 4, null]) refus(await enregistrer(u, n, deBase), "invalid_request");
    refus(await defense(u, 3), "paquet_inconnu");
    expect(await db.query("select 1 from internal.main_paquets where user_id = $1 and numero = 3", [u])).toMatchObject({ rows: [] });
    // le paquet de départ s'enregistre une fois ses cartes reçues, puis la défense change de place
    refus(await enregistrer(u, 3, PAQUET_DE_DEPART), "paquet_non_possede");
    await donner(u, cartesDuPaquet(PAQUET_DE_DEPART));
    const p = ok(await enregistrer(u, 3, PAQUET_DE_DEPART)).paquets;
    expect(p.map((x) => [x.numero, x.defense])).toEqual([[1, true], [2, false], [3, false]]);
    expect(ok(await defense(u, 3)).paquets.map((x) => [x.numero, x.defense])).toEqual([[1, false], [2, false], [3, true]]);
    expect(ok(await defense(u, 1)).paquets.map((x) => x.defense)).toEqual([true, false, false]);
  });

  it("refusent de commencer avec un paquet qui ne se joue plus, ou deux parties à la fois", async () => {
    const u = titulaire;
    refus(await commencer(u, "expert", 0), "invalid_request");
    for (const n of [-1, 4, null]) refus(await commeMembre(db, u, "select public.commencer_main_gaulois('hasard', $1::integer) as r", [n]), "invalid_request");
    // une carte vendue : le paquet 2 ne se joue plus, et l'écran le dit
    const vendue = (await db.query<{ c: string }>(
      `select x.c from internal.main_paquets p cross join lateral unnest(p.cartes) as x(c) join internal.duel_cartes d on d.objet = x.c
       where p.user_id = $1 and p.numero = 2 and d.rarete <> 'base' order by d.rang limit 1`, [u])).rows[0]!.c;
    await db.query("delete from internal.gaulois_inventaire where user_id = $1 and objet = $2", [u, vendue]);
    refus(await commencer(u, "hasard", 2), "paquet_non_possede");
    expect(ok(await etat(u)).paquets.find((p) => p.numero === 2)!.refus).toBe("paquet_non_possede");
    const uid = await nouveauMembre(db);
    await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, uid)]);
    refus(await commencer(uid, "hasard", 1), "paquet_inconnu");
    const partie = ok(await commencer(uid, "glouton", 0)).partie;
    refus(await commencer(uid, "glouton", 0), "partie_en_cours");
    ok(await abandonner(uid, partie.partie));
  });

  it("refusent une défausse ou une pose hors de la main, hors des règles, ou à la mauvaise manche", async () => {
    const uid = await nouveauMembre(db), autre = await nouveauMembre(db);
    for (const u of [uid, autre]) await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, u)]);
    const p = ok(await commencer(uid, "econome", 0)).partie, main = [...p.moi.main], dehors = [...Array(20).keys()].find((x) => !main.includes(x))!;
    const sienne = ok(await commencer(autre, "econome", 0)).partie;
    refus(await poser(uid, sienne.partie, 1, [sienne.moi.main[0]!]), "duel_inconnu");
    refus(await jeter(uid, 999999, 1, [main[0]!]), "duel_inconnu");
    refus(await poser(uid, p.partie, 2, [main[0]!]), "mauvaise_manche");
    refus(await jeter(uid, p.partie, 0, [main[0]!]), "mauvaise_manche");
    for (const mal of [[], [dehors], [main[0]!, main[0]!], [-1], [...main, dehors]]) {
      refus(await jeter(uid, p.partie, 1, mal), "cartes_invalides");
      refus(await poser(uid, p.partie, 1, mal), "cartes_invalides");
    }
    expect(refus(await jeter(uid, p.partie, 1, main.slice(0, 4)), "defausse_refusee").detail).toEqual({ raison: "3 cartes au plus." });
    expect(refus(await poser(uid, p.partie, 1, main), "pose_refusee").detail!.raison).toBe(refusDeLaPose(campDuMoteur(p.moi), 255));
    const apres = ok(await jeter(uid, p.partie, 1, main.slice(0, 2))).partie;
    expect(refus(await jeter(uid, p.partie, 1, [apres.moi.main[0]!]), "defausse_refusee").detail).toEqual({ raison: "Plus de défausse cette manche." });
    const joue = ok(await poser(uid, p.partie, 1, [apres.moi.main[0]!])).partie;
    expect(joue.manche).toBe(2);
    refus(await poser(uid, p.partie, 1, [joue.moi.main[0]!]), "mauvaise_manche");
    const finie = ok(await abandonner(uid, p.partie)).partie;
    expect(finie).toMatchObject({ fini: true, verdict: -1, abandon: true, machine: { jetees: 0, posees: 0 } });
    refus(await abandonner(uid, p.partie), "partie_finie");
    refus(await poser(uid, p.partie, 2, [joue.moi.main[0]!]), "partie_finie");
    refus(await jeter(uid, p.partie, 2, [joue.moi.main[0]!]), "partie_finie");
    ok(await abandonner(autre, sienne.partie));
  });

  it("perdent une partie laissée 24 heures", async () => {
    const uid = await nouveauMembre(db);
    await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, uid)]);
    const p = ok(await commencer(uid, "hasard", 0)).partie;
    await db.query("update internal.main_parties set joue_le = now() - interval '23 hours' where id = $1", [p.partie]);
    expect(ok(await etat(uid)).partie).not.toBeNull();
    await db.query("update internal.main_parties set joue_le = now() - interval '25 hours' where id = $1", [p.partie]);
    refus(await poser(uid, p.partie, 1, [p.moi.main[0]!]), "partie_finie");
    const e = ok(await etat(uid));
    expect(e.partie).toBeNull();
    expect(e.derniere).toMatchObject({ partie: p.partie, fini: true, verdict: -1, abandon: true });
    expect(e.bilan).toEqual({ victoires: 0, defaites: 1, egalites: 0, abandons: 1 });
  });

  it("ont chacun un message en français, en mots plutôt qu'en signes, et le serveur n'en emploie pas d'autre", () => {
    const sql = readFileSync(`supabase/migrations/${MIGRATION}`, "utf8");
    // la version 3 (20261130003000) ajoute le deck, le chef et la réserve
    const v3 = readFileSync("supabase/migrations/20261130003000_main_de_gaulois_v3.sql", "utf8");
    const ecran = sql.slice(sql.indexOf("/* ---------- Les paquets des membres ---------- */")) + v3.slice(v3.indexOf("/* ---------- Le deck des membres ---------- */"));
    const codes = new Set([...ecran.matchAll(/internal\.(?:fail|error_json)\('([a-z_]+)'/g), ...ecran.matchAll(/return '([a-z_]+)';/g)].map((m) => m[1]!));
    const COMMUNS = ["rate_limited", "invalid_request", "pas_de_boss"];
    expect([...codes].filter((c) => !(REFUS_DE_LA_MAIN as readonly string[]).includes(c) && !COMMUNS.includes(c))).toEqual([]);
    for (const c of REFUS_DE_LA_MAIN) {
      expect(codes.has(c), c).toBe(true);
      expect(ERROR_MESSAGES, c).toHaveProperty(c);
      expect(errorMessage(c), c).not.toMatch(/[<>=÷×%]/);
    }
  });
});

describe("l'interrupteur et les droits de la main de Gaulois", () => {
  it("ferment tout à un membre sans permis, et ne comptent rien tant que c'est fermé ou pendant un essai du mode GOD", async () => {
    const uid = await nouveauMembre(db), essai = await nouveauMembre(db);
    const appels = [
      () => etat(uid), () => enregistrer(uid, 1, PAQUET_DE_DEPART), () => defense(uid, 1), () => commencer(uid, "hasard", 0),
      () => jeter(uid, 1, 1, [0]), () => poser(uid, 1, 1, [0]), () => abandonner(uid, 1),
    ];
    for (const appel of appels) refus(await appel(), "main_fermee");
    expect(await db.query("select 1 from internal.main_paquets where user_id = $1", [uid])).toMatchObject({ rows: [] });
    // ouvert : il joue, et la partie compte ; le titulaire en essai du mode GOD joue sans compter
    await db.query("update internal.main_ouverte set ouvert = true where id");
    try {
      await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, $2::jsonb)", [essai, JSON.stringify({ gaulois: { tenue: {} } })]);
      const p = ok(await commencer(uid, "hasard", 0)).partie;
      expect(p.compte).toBe(true);
      const q = ok(await commencer(essai, "hasard", 0)).partie;
      expect(q.compte).toBe(false);
      for (const [u, x] of [[uid, p], [essai, q]] as const) ok(await abandonner(u, x.partie));
    } finally {
      await db.query("update internal.main_ouverte set ouvert = false where id");
    }
    refus(await etat(uid), "main_fermee");
    // ni pas du pass, ni statère, ni annonce : la migration n'y touche pas
    const sql = readFileSync(`supabase/migrations/${MIGRATION}`, "utf8");
    expect(sql).not.toMatch(/sentier_gains|stateres_mouvements|duel_annonces|net\.http_post/);
  });

  it("refusent un compte non validé, sans Gaulois ou sans connexion", async () => {
    refus(await etat(await nouveauMembre(db, { valide: false })), "not_validated");
    refus(await etat(await nouveauMembre(db, { gaulois: false })), "no_gaulois");
    expect(await commeMembre(db, "", "select public.get_main_gaulois() as r")).toMatchObject({ ok: false, error: "not_signed_in" });
  });

  it("n'ouvrent aux membres connectés que les fonctions de l'écran, et rien des tables", async () => {
    // Toutes les migrations de la main de Gaulois (celle-ci, puis le hasard et les salles de 20261129001000…).
    const sql = migrations().filter((m) => /_main_de_gaulois/.test(m)).map((m) => readFileSync(`supabase/migrations/${m}`, "utf8")).join("\n");
    const internes = [...new Set([...sql.matchAll(/^create or replace function (internal\.main_\w+)\(/gm)].map((m) => m[1]!))];
    let publiques = [...new Set([...sql.matchAll(/^create or replace function (public\.\w+)\(/gm)].map((m) => m[1]!))];
    expect(publiques.sort()).toEqual(["public.abandonner_main_gaulois", "public.choisir_defense_main_gaulois", "public.commencer_boss_main_gaulois",
      "public.commencer_main_gaulois", "public.defausser_main_gaulois", "public.defausser_salle_main_gaulois", "public.echanger_reserve_main_gaulois",
      "public.echanger_reserve_salle_main_gaulois",
      "public.enregistrer_paquet_main_gaulois", "public.entrer_salle_main_gaulois", "public.get_boss_main_gaulois", "public.get_main_gaulois",
      "public.get_matchs_en_direct_main_gaulois", "public.get_salles_main_gaulois", "public.jouer_chef_main_gaulois", "public.jouer_chef_salle_main_gaulois",
      "public.main_annonces_a_envoyer", "public.noter_annonces_main", "public.poser_main_gaulois", "public.poser_salle_main_gaulois",
      "public.quitter_salle_main_gaulois", "public.regarder_match_main_gaulois", "public.regler_deck_main_gaulois"]);
    // La file des annonces de la phase 5 (20261129002000) : pour le robot, avec la clé de service, jamais pour un membre.
    const robot = ["public.main_annonces_a_envoyer", "public.noter_annonces_main"];
    for (const f of robot) {
      const r = (await db.query<{ anon: boolean; auth: boolean; service: boolean }>(
        `select has_function_privilege('anon', '${f}'::regproc, 'execute') as anon, has_function_privilege('authenticated', '${f}'::regproc, 'execute') as auth,
           has_function_privilege('service_role', '${f}'::regproc, 'execute') as service`)).rows[0]!;
      expect(r, f).toEqual({ anon: false, auth: false, service: true });
    }
    publiques = publiques.filter((f) => !robot.includes(f));
    const droits = (await db.query<{ f: string; anon: boolean; auth: boolean }>(
      `select n.nspname || '.' || p.proname as f, has_function_privilege('anon', p.oid, 'execute') as anon,
         has_function_privilege('authenticated', p.oid, 'execute') as auth
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where (n.nspname = 'internal' and p.proname like 'main\\_%') or (n.nspname = 'public' and p.proname like '%main\\_gaulois')`)).rows;
    expect(new Set(droits.map((d) => d.f))).toEqual(new Set([...internes, ...publiques]));
    // les règles lisibles (version 4) ajoutent une seconde signature à internal.main_effet et internal.main_genre (avec l'emplacement)
    expect(droits.length).toBe(internes.length + publiques.length + 2);
    expect(droits.filter((d) => d.f === "internal.main_effet" || d.f === "internal.main_genre")).toHaveLength(4);
    for (const d of droits) {
      expect(d.anon, d.f).toBe(false);
      expect(d.auth, d.f).toBe(d.f.startsWith("public."));
    }
    const tables = (await db.query<{ t: string; r: string; d: string; permis: boolean }>(
      `select t, r, d, has_table_privilege(r, 'internal.' || t, d) as permis
       from unnest(array['main_paquets', 'main_parties', 'main_ouverte', 'main_familles', 'main_cartes']) t,
         unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) d`)).rows;
    expect(tables.length).toBe(40);
    expect(tables.filter((x) => x.permis)).toEqual([]);
    const rls = (await db.query<{ t: string; r: boolean }>("select relname as t, relrowsecurity as r from pg_class where oid in ('internal.main_paquets'::regclass, 'internal.main_parties'::regclass)")).rows;
    expect(rls.every((x) => x.r)).toBe(true);
  });
});

describe("le fichier à coller de la main de Gaulois", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    const controle = async (): Promise<string> => ((await base.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
    expect(await controle()).toBe(ATTENDU);
    expect(await controle()).toBe(ATTENDU);
    expect(ATTENDU).toBe("main de Gaulois : installée, version 1, fermée");
  }, 120_000);

  it("s'arrête sans rien changer quand le duel n'est pas installé", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261122000100") });
    await expect(sans.exec(texteAColler())).rejects.toThrow(/pas installés/);
    await sans.query("rollback");
    expect((await sans.query("select to_regclass('internal.main_parties') as r")).rows[0]).toEqual({ r: null });
  }, 120_000);
});
