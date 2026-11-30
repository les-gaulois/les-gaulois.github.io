/**
 * « La main de Gaulois » : le serveur (migration 20261128002000_main_de_gaulois, fonctions `internal.main_*`, et la version 2
 * des règles, migration 20261129010000_main_de_gaulois_v2, puis la version 3, migration 20261130003000_main_de_gaulois_v3) contre le moteur TypeScript (`supabase/functions/code-discord/duel/main/`), au bit près, sur le banc PGlite : les cartes et les
 * familles qu'il lit, ses tirages, les choix de la machine, puis des duels entiers machine contre machine, manche par manche.
 */
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  CARTES_DE_LA_MAIN, CHAMPS_DU_BONUS, CHEFS, DOCTRINES, ECONOME, FAMILLES, FRONTS, GENRES, GLOUTON, HASARD, PAQUET_DE_DEPART, PIEGE, SORTES, VERSION_DE_LA_MAIN, bonusDe,
  cartesDuPaquet, choisir, choisirDefausse, debutDeManche, duelEntier, effetsDeLaPose, familierDeLaMachine, familierDuDuel,
  avantLaPose, echangeDeLaMachine, hache, hasardDe, meilleurePose, veutRelancer, veutSonChef, melanger, nouveauDuel, paquetModeste, refusDeLaDefausse, refusDeLaPose, refusDuPaquet, resoudre, scoreDe,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Camp, CarteDeLaMain } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index.ts";
import { blocDansLaMigration, blocsSqlDeLaMain } from "../../scripts/fabriquer-sql-main.ts";
import { graineEparpillee, paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";
import { DOSSIER_DES_MIGRATIONS, baseDeTest, migrations, texteDeMigration } from "./banc-pglite";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-main-de-gaulois-v3";
import { ATTENDU as ATTENDU_V2, NOM as NOM_V2, texteAColler as texteAColler_V2 } from "../../scripts/a-coller-main-de-gaulois-v2";
import { ATTENDU as ATTENDU_V4, NOM as NOM_V4, texteAColler as texteAColler_V4 } from "../../scripts/a-coller-main-de-gaulois-lisible";

const MIGRATION = "20261201000000_main_de_gaulois_lisible.sql";
let db: PGlite;
beforeAll(async () => {
  db = await baseDeTest();
}, 120_000);

const une = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Un camp du moteur tel que le serveur le garde (`internal.main_camp`, en jsonb). */
const campEnJson = (c: Camp, avecCartes = true): Record<string, unknown> => ({
  ...(avecCartes ? { cartes: c.paquet.flatMap((x) => [x.rang, x.slot, x.rar, x.fam, x.pieces, ...x.k]) } : {}),
  pioche: c.pioche, main: c.main, defausse: c.defausse, vie: c.vie, vie_max: c.vieMax, elan: c.elan, elan_p: c.elanP, gel_p: c.gelP,
  saign: c.saign, bas_uses: c.basUses, pan: c.pan, bonus: CHAMPS_DU_BONUS.map((k) => bonusDe(c.pan)[k]), coup_bonus: c.coupBonus,
  fusee_faite: c.fuseeFaite, limite: c.limite, machine: c.machine, moins: c.moins, moins_p: c.moinsP, perte: c.perte, defausses: c.defausses,
  comp: c.comp, comp_n: c.compN, effets: c.paquet.map((x) => x.effet), num: c.num, front: c.front, issue: c.issue,
  sortes: c.paquet.map((x) => x.sorte), genres: c.paquet.map((x) => x.genre), fronts_g: c.paquet.map((x) => (x.effet === PIEGE ? 0 : x.frontDuGenre)),
  rars_e: c.paquet.map((x) => x.rarE), posees: c.paquet.map((x) => c.poseesId[x.id] ?? 0), doctrine: c.doctrine, chef: c.chef,
  chef_fait: c.chefFait, chef_manche: c.chefCetteManche, armes: c.armes.flatMap((a) => [a.place, a.sorte, a.depuis]), serie_p: c.serieP,
  souffle: c.souffle, automate: c.automate, otages: c.otages.flatMap((o) => [o.place, o.origine, o.depuis]), reserve: c.reserve.map((x) => x.id),
  reserve_faite: c.reserveFaite, pioche_moins: c.piocheMoins, sans_defausse: c.sansDefausse,
});
/** Ce que rend `internal.main_score` : le score, la combinaison, puis le multiplicateur de chaque carte posée. */
function scoreDuServeur(P: readonly CarteDeLaMain[], c: Camp, a: Camp): number[] {
  const [score, lab] = scoreDe(P, c, a);
  return P.length ? [score, lab, ...effetsDeLaPose(P, c, a, lab).map((e) => e.fois)] : [score, lab];
}
const CAMPS = "jsonb_populate_record(null::internal.main_camp, $1::jsonb) as c, jsonb_populate_record(null::internal.main_camp, $2::jsonb) as a";

/** La réserve d'essai n° g : trois cartes épiques ou mystiques, aucune une fois sur quatre. */
const RESERVES = CARTES_DE_LA_MAIN.filter((c) => c.rar === 3 || c.rar === 4);
const reserveDEssai = (g: number): CarteDeLaMain[] => (g % 4 === 3 ? [] : [0, 1, 2].map((k) => RESERVES[(g * 7 + k * 13) % RESERVES.length]!));
/** Un duel de l'essai de parité, avec le deck de chaque camp. */
interface DuelDEssai {
  ids: [string[], string[]];
  paquets: [CarteDeLaMain[], CarteDeLaMain[]];
  machines: [number, number];
  graine: number;
  familiers: [[number, number] | null, [number, number] | null];
  doctrines: [number, number];
  chefs: [number, number];
  fetiches: [string | null, string | null];
  reserves: [CarteDeLaMain[], CarteDeLaMain[]];
}
/**
 * Les duels de l'essai de parité : paquets modestes, riches et de départ ; les trois machines ; les 25 familiers et aucun ;
 * toutes les doctrines, tous les chefs, une fétiche et une réserve souvent.
 */
function duelsDEssai(n: number): DuelDEssai[] {
  return Array.from({ length: n }, (_, g) => {
    const rp = hasardDe(graineEparpillee(g + 31));
    const d0 = g === 0 ? cartesDuPaquet(PAQUET_DE_DEPART) : g % 3 === 0 ? paquetRiche(rp) : paquetModeste(rp);
    const d1 = g % 4 === 1 ? paquetRiche(rp) : paquetModeste(rp);
    const ids: [string[], string[]] = [d0.map((c) => c.id), d1.map((c) => c.id)];
    const fetiche = (p: CarteDeLaMain[], k: number): string | null => (k % 3 === 2 ? null : p.filter((c) => c.effet !== PIEGE)[k % 5]?.id ?? null);
    const fetiches: [string | null, string | null] = [fetiche(d0, g), fetiche(d1, g + 1)];
    return {
      ids, paquets: [cartesDuPaquet(ids[0], fetiches[0]), cartesDuPaquet(ids[1], fetiches[1])],
      machines: [[ECONOME, GLOUTON, HASARD][g % 3]!, [GLOUTON, ECONOME, HASARD][(g >> 1) % 3]!],
      graine: graineEparpillee(9000 + g),
      familiers: [g % 13 === 12 ? null : [g % 5, Math.floor(g / 5) % 5], g % 6 === 5 ? null : familierDeLaMachine(rp)],
      doctrines: [g % DOCTRINES.length, (g * 3 + 1) % DOCTRINES.length], chefs: [g % CHEFS.length, (g * 4 + 3) % CHEFS.length],
      fetiches, reserves: [reserveDEssai(g), reserveDEssai(g + 5)],
    };
  });
}
/** Les arguments du duel pour `internal.main_duel_entier`. */
const argumentsDuDuel = (o: DuelDEssai): unknown[] => [o.ids[0], o.ids[1], o.machines, o.familiers.flatMap((f) => f ?? [-1, 0]), o.graine, o.doctrines,
  o.chefs, o.fetiches, o.reserves[0].map((c) => c.id), o.reserves[1].map((c) => c.id)];

describe("la main de Gaulois sur le serveur", () => {
  it("s'installe deux fois sans erreur, et la ligne de contrôle le dit", async () => {
    const res = await db.exec(texteDeMigration(MIGRATION));
    const pieges = CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE).length, bonus = CARTES_DE_LA_MAIN.filter((c) => c.genre > 0).length;
    const sortes = new Set(CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE).map((c) => c.sorte)).size;
    expect(res.at(-1)!.rows[0]).toEqual({ controle: `main de Gaulois : règles lisibles, version ${VERSION_DE_LA_MAIN}, ${pieges} pièges de ${sortes} sortes, ${bonus} bonus sur ${CARTES_DE_LA_MAIN.length} cartes, fermée` });
    expect(VERSION_DE_LA_MAIN).toBe(4);
    expect(sortes).toBe(6);
    expect(await une("select ouvert as r from internal.main_ouverte where id")).toBe(false);
  });

  it("a les familles du moteur, dans la dernière migration qui porte leur bloc", async () => {
    for (const [nom, bloc] of Object.entries(blocsSqlDeLaMain())) {
      const derniere = migrations().filter((m) => readFileSync(new URL(m, DOSSIER_DES_MIGRATIONS), "utf8").includes(`-- <main-${nom}>`)).at(-1);
      expect(derniere, nom).toBeDefined();
      expect(blocDansLaMigration(texteDeMigration(derniere!), nom)).toBe(bloc);
    }
    const lignes = (await db.query<{ rang: number; famille: string; pieces: number; bonus: number[] }>("select rang, famille, pieces, bonus from internal.main_familles order by rang")).rows;
    expect(lignes).toEqual(FAMILLES.map((f, rang) => ({ rang, famille: f.id, pieces: f.pieces, bonus: CHAMPS_DU_BONUS.map((k) => f.bonus[k]) })));
  });

  it("lit les cartes du moteur dans le catalogue du duel", async () => {
    const lignes = (await db.query<{ objet: string; rang: number; slot: number; rar: number; fam: number; pieces: number; k: number[]; effet: number }>("select objet, rang, slot, rar, fam, pieces, k, effet, sorte, genre, front_g from internal.main_cartes order by rang")).rows;
    expect(lignes).toEqual(CARTES_DE_LA_MAIN.map((c) => ({ objet: c.id, rang: c.rang, slot: c.slot, rar: c.rar, fam: c.fam, pieces: c.pieces, k: [...c.k], effet: c.effet,
      sorte: c.sorte, genre: c.genre, front_g: c.effet === PIEGE ? 0 : c.frontDuGenre })));
    // les règles lisibles : le bonus classique et dix genres, deux par emplacement ; six sortes de pièges
    expect(new Set(CARTES_DE_LA_MAIN.map((c) => c.genre)).size).toBe(11);
    expect(GENRES.length).toBe(14);
    // les mots-clés valent 0 ; à peu près une carte sur trois de la base au mystique est un piège, aucune ultra rare
    expect(CARTES_DE_LA_MAIN.every((c) => c.k.every((v) => v === 0))).toBe(true);
    const ordinaires = CARTES_DE_LA_MAIN.filter((c) => c.rar <= 4), pieges = ordinaires.filter((c) => c.effet === PIEGE).length;
    expect(pieges / ordinaires.length).toBeGreaterThan(0.25);
    expect(pieges / ordinaires.length).toBeLessThan(0.4);
    expect(CARTES_DE_LA_MAIN.some((c) => c.rar > 4 && c.effet === PIEGE)).toBe(false);
  });

  it("hache les noms comme le moteur", async () => {
    const noms = ["", "a", "p", "casque-de-fer", "été", ...CARTES_DE_LA_MAIN.slice(0, 40).map((c) => c.id + "p")];
    const r = await une<string[]>("select jsonb_agg(internal.main_hache(n)::text order by o) as r from unnest($1::text[]) with ordinality u(n, o)", [noms]);
    expect(r.map(Number)).toEqual(noms.map(hache));
  });

  it("donne aux familiers leur famille et leur rareté", async () => {
    const r = await une<Record<string, number[]>>("select jsonb_object_agg(f.familier, internal.main_familier(f.familier)) as r from internal.familiers f");
    expect(Object.keys(r).sort()).toEqual(FAMILIERS.map((f) => f.id).sort());
    for (const f of FAMILIERS) expect(r[f.id], f.id).toEqual(familierDuDuel(f.id));
    expect(await une("select internal.main_familier('inconnu') as r")).toBeNull();
  });

  it("refuse les mêmes paquets, avec les mêmes mots", async () => {
    const ok = PAQUET_DE_DEPART.slice(), b = CARTES_DE_LA_MAIN.find((c) => c.rar === 0)!.id, co = CARTES_DE_LA_MAIN.find((c) => c.rar === 1)!.id;
    const rares = CARTES_DE_LA_MAIN.filter((c) => c.rare).map((c) => c.id);
    const cas = [ok, ok.slice(0, 19), [...ok, ...ok], [...ok.slice(1), "inconnue"], [...ok.slice(4), b, b, b, b], [...ok.slice(2), co, co],
      [...ok.slice(4), ...rares.slice(0, 4)], [...ok.slice(3), ...rares.slice(0, 3)], paquetRiche(hasardDe(5)).map((c) => c.id)];
    for (const ids of cas) expect(await une("select internal.main_refus_du_paquet($1::text[]) as r", [ids])).toBe(refusDuPaquet(ids));
  });

  it("tire comme le moteur : mélange, paquet et familier de la machine", async () => {
    for (let g = 1; g <= 25; g++) {
      const graine = graineEparpillee(g), a = [...Array(g).keys()];
      const h = hasardDe(graine);
      expect(await une("select to_jsonb(internal.main_melanger($1::integer[], $2::bigint)) as r", [a, graine])).toEqual({ o_a: melanger(a.slice(), h), o_g: h.graine });
      const h2 = hasardDe(graine), paquet = paquetModeste(h2).map((c) => c.id);
      expect(await une("select to_jsonb(internal.main_paquet_modeste($1::bigint)) as r", [graine])).toEqual({ o_paquet: paquet, o_g: h2.graine });
      const h3 = hasardDe(graine), [fam, rang] = familierDeLaMachine(h3);
      expect(await une("select to_jsonb(internal.main_familier_de_la_machine($1::bigint)) as r", [graine])).toEqual({ o_fam: fam, o_rang: rang, o_g: h3.graine });
    }
  });

  it("commence un duel comme le moteur, et pose le deck", async () => {
    for (const o of duelsDEssai(6)) {
      const G = nouveauDuel({ ...o, paquets: [cartesDuPaquet(o.ids[0]), cartesDuPaquet(o.ids[1])], doctrines: undefined, chefs: undefined, reserves: undefined });
      const r = await une<{ o_c0: Record<string, unknown>; o_c1: Record<string, unknown>; o_g: number }>(
        "select to_jsonb(internal.main_nouveau_duel($1::text[], $2::text[], $3::integer[], $4::integer[], $5::bigint)) as r",
        [o.paquets[0].map((c) => c.id), o.paquets[1].map((c) => c.id), o.machines, o.familiers.flatMap((f) => f ?? [-1, 0]), o.graine],
      );
      expect(r).toEqual({ o_c0: campEnJson(G.camps[0]), o_c1: campEnJson(G.camps[1]), o_g: G.hasard.graine });
      // le deck : la doctrine, le chef, la fétiche (une rareté au-dessus) et la réserve
      const D = nouveauDuel(o);
      const d = await une<Record<string, unknown>>(
        "select to_jsonb(internal.main_poser_le_deck(jsonb_populate_record(null::internal.main_camp, $1::jsonb), $2, $3, $4, $5::text[])) as r",
        [r.o_c0, o.doctrines[0], o.chefs[0], o.fetiches[0], o.reserves[0].map((c) => c.id)],
      );
      expect(d).toEqual(campEnJson(D.camps[0]));
    }
  });

  it("choisit, compte et refuse comme le moteur, manche après manche", async () => {
    let vus = 0;
    for (const o of duelsDEssai(8)) {
      const G = nouveauDuel(o);
      while (!G.fini) {
        debutDeManche(G);
        for (let ci = 0; ci < 2; ci++) {
          const c = G.camps[ci]!, a = G.camps[1 - ci]!, graine = graineEparpillee(vus + 1), h = hasardDe(graine);
          const best = meilleurePose(c, a, 0), choix = choisir(c, a, h), d = choisirDefausse(c, a);
          const chef = veutSonChef(c, a), relance = veutRelancer(c, a), echange = echangeDeLaMachine(c);
          const P = c.main.filter((_, i) => choix & (1 << i));
          const masques = [0, 1, best, choix, (1 << c.main.length) - 1, 0b111, 0b1111, 1 << c.main.length];
          const sql = await une<Record<string, unknown>>(
            `select jsonb_build_object('best', internal.main_meilleure_pose(c, a, 0), 'choix', to_jsonb(internal.main_choisir(c, a, $3::bigint)),
               'defausse', internal.main_choisir_defausse(c, a), 'score', internal.main_score(c, a, $4::integer[]),
               'pose', (select jsonb_agg(internal.main_refus_de_la_pose(c, m) order by o) from unnest($5::integer[]) with ordinality u(m, o)),
               'jette', (select jsonb_agg(internal.main_refus_de_la_defausse(c, m) order by o) from unnest($5::integer[]) with ordinality u(m, o)),
               'chef', internal.main_veut_son_chef(c, a), 'relance', internal.main_veut_relancer(c, a), 'echange', internal.main_echange_de_la_machine(c)) as r
             from (select ${CAMPS}) x`,
            [campEnJson(c), campEnJson(a), graine, P, masques],
          );
          expect(sql, `manche ${G.num}, camp ${ci}`).toEqual({
            best, choix: { o_mask: choix, o_g: h.graine }, defausse: d, score: scoreDuServeur(P.map((p) => c.paquet[p]!), c, a),
            pose: masques.map((m) => refusDeLaPose(c, m)), jette: masques.map((m) => refusDeLaDefausse(c, m)), chef, relance, echange,
          });
          vus++;
        }
        for (let ci = 0; ci < 2; ci++) avantLaPose(G, ci);
        resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
      }
    }
    expect(vus).toBeGreaterThan(100);
  }, 300_000);

  it("rejoue des duels entiers machine contre machine au bit près", async () => {
    const duels = duelsDEssai(150);
    let manches = 0, farces = 0, pieges = 0, melees = 0, alliances = 0, otages = 0;
    const fronts = new Set<number>(), issues = new Set<string>(), chefs = new Set<number>(), causes = new Set<string>();
    for (const [g, o] of duels.entries()) {
      const { duel, manches: tsManches } = duelEntier(o);
      const sql = await une<{ manches: unknown[]; graine: number; camps: unknown[] }>(
        "select internal.main_duel_entier($1::text[], $2::text[], $3::integer[], $4::integer[], $5::bigint, $6::integer[], $7::integer[], $8::text[], $9::text[], $10::text[]) as r",
        argumentsDuDuel(o),
      );
      expect(sql.manches.length, `duel ${g}`).toBe(tsManches.length);
      tsManches.forEach((m, k) => expect(sql.manches[k], `duel ${g}, manche ${k + 1}`).toEqual(json(m)));
      expect(sql.graine, `duel ${g}`).toBe(duel.hasard.graine);
      expect(sql.camps, `duel ${g}`).toEqual(duel.camps.map((c) => campEnJson(c, false)));
      manches += tsManches.length;
      for (const m of tsManches) {
        farces += m.rapport.farces.filter(Boolean).length;
        pieges += m.rapport.pieges.length;
        if (m.rapport.melee) melees++;
        fronts.add(m.rapport.front);
        alliances += m.rapport.alliances.length;
        otages += m.rapport.otages.length;
        for (const p of m.rapport.pieges) issues.add(`${p.sorte}:${p.issue}`);
        m.rapport.chefs.forEach((x, i) => x && chefs.add(duel.camps[i]!.chef));
        for (const mv of m.rapport.mouvements) causes.add(mv.cause);
      }
    }
    // les six pièges des règles lisibles ont joué : le corsaire, le miroir et la trahison ont pris, le leurre a paré et volé,
    // le champ de mines a sauté, le silo a explosé et a été désamorcé ; les défenses et les chefs ont joué
    for (const s of [0, 3, 9]) expect(issues, SORTES[s]).toContain(`${s}:prend`);
    for (const x of ["2:prend", "4:saute", "10:explose", "10:desamorce"]) expect(issues).toContain(x);
    for (const x of ["leurre", "bouclier", "chef", "vide"]) expect([...issues].some((y) => y.endsWith(":" + x)), x).toBe(true);
    expect([...issues].filter((y) => ![0, 2, 3, 4, 9, 10, -2].includes(Number(y.split(":")[0])))).toEqual([]);
    expect(chefs.size).toBeGreaterThanOrEqual(10);
    for (const x of ["ravitaillement", "pari", "silo", "chef", "revenant"]) expect(causes, x).toContain(x);
    expect(otages).toBe(0);
    // l'essai passe bien par les tirages, les pièges et les alliances ; plus de mêlée ni de front (règles lisibles)
    expect(manches).toBeGreaterThan(1200);
    expect(farces).toBeGreaterThan(0);
    expect(pieges).toBeGreaterThan(0);
    expect(melees).toBe(0);
    expect([...fronts]).toEqual([0]);
    expect(FRONTS.length).toBe(7);
    expect(alliances).toBeGreaterThan(0);
  }, 600_000);
});

describe("le fichier à coller de la version 3", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    expect(await base.query("select internal.main_version() as v").then((r) => r.rows[0])).toEqual({ v: 2 });
    // un camp d'une partie commencée avant : l'effet de chaque place, sans sorte ni genre
    const ancien = (await base.query<{ c: { cartes: number[]; effets: number[] } }>("select to_jsonb(internal.main_nouveau_camp(internal.main_paquet_de_depart(), 1)) as c")).rows[0]!.c;
    expect(ancien.effets).toHaveLength(20);
    for (let i = 0; i < 2; i++) {
      const r = await base.exec(texteAColler());
      expect(r.at(-1)!.rows[0], `passage ${i + 1}`).toEqual({ controle: ATTENDU });
    }
    // puis les règles lisibles (version 4), collées après elle : la partie d'avant passe aux règles d'aujourd'hui à sa manche
    // suivante, l'effet, la sorte et le genre de chaque place compris
    expect((await base.exec(texteAColler_V4())).at(-1)!.rows[0]).toEqual({ controle: ATTENDU_V4 });
    const c = (await base.query<{ c: { effets: number[]; sortes: number[]; genres: number[]; rars_e: number[]; posees: number[]; doctrine: number; chef: number; reserve: string[]; vie: number } }>(
      "select to_jsonb(internal.main_camp_v3(jsonb_populate_record(null::internal.main_camp, $1::jsonb), 3)) as c", [ancien])).rows[0]!.c;
    const cartes = Array.from({ length: 20 }, (_, p) => CARTES_DE_LA_MAIN[ancien.cartes[p * 28]! - 1]!);
    expect(c.effets).toEqual(cartes.map((x) => x.effet));
    expect(c.sortes).toEqual(cartes.map((x) => x.sorte));
    expect(c.genres).toEqual(cartes.map((x) => x.genre));
    expect(c.rars_e).toEqual(cartes.map((x) => x.rar));
    expect(c).toMatchObject({ posees: Array(20).fill(0), doctrine: 0, chef: 0, reserve: [], vie: 230 });
    await base.close();
  }, 120_000);

  it("s'arrête sans rien changer quand la version 2 n'est pas installée", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261129010000") });
    await expect(sans.exec(texteAColler())).rejects.toThrow(/pas installés/);
    await sans.query("rollback");
    await sans.close();
  }, 120_000);
});

describe("le fichier à coller de la version 2", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM_V2}.sql`) });
    expect(await base.query("select internal.main_version() as v").then((r) => r.rows[0])).toEqual({ v: 1 });
    // un camp d'une partie commencée avant : ses mots-clés, sans effets
    const ancien = (await base.query<{ c: { cartes: number[] } }>("select to_jsonb(internal.main_nouveau_camp(internal.main_paquet_de_depart(), 1)) as c")).rows[0]!.c;
    expect(ancien.cartes.some((v, i) => i % 28 >= 5 && v > 0)).toBe(true);
    for (let i = 0; i < 2; i++) {
      const r = await base.exec(texteAColler_V2());
      expect(r.at(-1)!.rows[0], `passage ${i + 1}`).toEqual({ controle: ATTENDU_V2 });
    }
    // la partie d'avant passe aux nouvelles règles à sa manche suivante : mots-clés à 0, l'effet de chaque place, plus de bonus
    const c = (await base.query<{ c: { cartes: number[]; effets: number[]; bonus: number[]; vie: number; num: number; front: number; issue: number } }>(
      "select to_jsonb(internal.main_camp_v2(jsonb_populate_record(null::internal.main_camp, $1::jsonb), 3)) as c", [ancien])).rows[0]!.c;
    expect(c.cartes.filter((v, i) => i % 28 >= 5 && v > 0)).toEqual([]);
    expect(c.effets).toHaveLength(ancien.cartes.length / 28);
    // l'effet de la version 2 : piège, sinon la condition tirée du nom (avant les règles lisibles, où elle suit l'emplacement)
    const effetV2 = (x: CarteDeLaMain): number => (x.rar <= 4 && hache(x.id + "p") % 100 < 33 ? PIEGE : hache(x.id) % 14);
    expect(c.effets).toEqual(Array.from({ length: c.effets.length }, (_, p) => effetV2(CARTES_DE_LA_MAIN[ancien.cartes[p * 28]! - 1]!)));
    expect(c.bonus.every((v) => v === 0)).toBe(true);
    expect(c).toMatchObject({ vie: 200, num: 3, front: 0, issue: 0 });
    await base.close();
  }, 120_000);

  it("s'arrête sans rien changer quand la main de Gaulois n'est pas installée", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261128002000") });
    await expect(sans.exec(texteAColler_V2())).rejects.toThrow(/pas installés/);
    await sans.query("rollback");
    await sans.close();
  }, 120_000);
});

describe("le fichier à coller des règles lisibles (version 4)", () => {
  it("s'installe sur le vrai projet tel qu'il est, deux fois, et la dernière ligne le dit", async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM_V4}.sql`) });
    for (let i = 0; i < 2; i++) {
      const r = await base.exec(texteAColler_V4());
      expect(r.at(-1)!.rows[0], `passage ${i + 1}`).toEqual({ controle: ATTENDU_V4 });
    }
  }, 120_000);

  it("s'arrête sans rien changer quand la version 3 n'est pas installée", async () => {
    const sans = await baseDeTest({ sauf: migrations().filter((m) => m >= "20261130003000") });
    await expect(sans.exec(texteAColler_V4())).rejects.toThrow(/pas installée/);
    await sans.query("rollback");
    expect((await sans.query<{ v: number }>("select internal.main_version() as v")).rows[0]!.v).toBe(2);
  }, 120_000);
});
