/**
 * « La main de Gaulois » : le serveur (migration 20261128002000_main_de_gaulois, fonctions `internal.main_*`) contre le
 * moteur TypeScript (`supabase/functions/code-discord/duel/main/`), au bit près, sur le banc PGlite : les cartes et les
 * familles qu'il lit, ses tirages, les choix de la machine, puis des duels entiers machine contre machine, manche par manche.
 */
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  CARTES_DE_LA_MAIN, CHAMPS_DU_BONUS, ECONOME, FAMILLES, GLOUTON, HASARD, PAQUET_DE_DEPART, bonusDe, cartesDuPaquet, choisir,
  choisirDefausse, debutDeManche, defausser, duelEntier, familierDeLaMachine, familierDuDuel, hasardDe, meilleurePose, melanger,
  nouveauDuel, paquetModeste, refusDeLaDefausse, refusDeLaPose, refusDuPaquet, resoudre, scoreDe,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Camp, CarteDeLaMain } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index.ts";
import { blocDansLaMigration, blocsSqlDeLaMain } from "../../scripts/fabriquer-sql-main.ts";
import { graineEparpillee, paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";
import { DOSSIER_DES_MIGRATIONS, baseDeTest, migrations, texteDeMigration } from "./banc-pglite";

const MIGRATION = "20261128002000_main_de_gaulois.sql";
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
  comp: c.comp, comp_n: c.compN,
});
const CAMPS = "jsonb_populate_record(null::internal.main_camp, $1::jsonb) as c, jsonb_populate_record(null::internal.main_camp, $2::jsonb) as a";

/** Les duels de l'essai de parité : paquets modestes, riches et de départ ; les trois machines ; les 25 familiers et aucun. */
function duelsDEssai(n: number): { paquets: [CarteDeLaMain[], CarteDeLaMain[]]; machines: [number, number]; graine: number; familiers: [[number, number] | null, [number, number] | null] }[] {
  return Array.from({ length: n }, (_, g) => {
    const rp = hasardDe(graineEparpillee(g + 31));
    const d0 = g === 0 ? cartesDuPaquet(PAQUET_DE_DEPART) : g % 3 === 0 ? paquetRiche(rp) : paquetModeste(rp);
    const d1 = g % 4 === 1 ? paquetRiche(rp) : paquetModeste(rp);
    return {
      paquets: [d0, d1],
      machines: [[ECONOME, GLOUTON, HASARD][g % 3]!, [GLOUTON, ECONOME, HASARD][(g >> 1) % 3]!],
      graine: graineEparpillee(9000 + g),
      familiers: [g % 13 === 12 ? null : [g % 5, Math.floor(g / 5) % 5], g % 6 === 5 ? null : familierDeLaMachine(rp)],
    };
  });
}

describe("la main de Gaulois sur le serveur", () => {
  it("s'installe deux fois sans erreur, et la ligne de contrôle le dit", async () => {
    const res = await db.exec(texteDeMigration(MIGRATION));
    expect(res.at(-1)!.rows[0]).toEqual({ controle: "main de Gaulois : installée, version 1, fermée" });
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
    const lignes = (await db.query<{ objet: string; rang: number; slot: number; rar: number; fam: number; pieces: number; k: number[] }>("select objet, rang, slot, rar, fam, pieces, k from internal.main_cartes order by rang")).rows;
    expect(lignes).toEqual(CARTES_DE_LA_MAIN.map((c) => ({ objet: c.id, rang: c.rang, slot: c.slot, rar: c.rar, fam: c.fam, pieces: c.pieces, k: [...c.k] })));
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

  it("commence un duel comme le moteur", async () => {
    for (const o of duelsDEssai(6)) {
      const G = nouveauDuel(o);
      const r = await une<{ o_c0: Record<string, unknown>; o_c1: Record<string, unknown>; o_g: number }>(
        "select to_jsonb(internal.main_nouveau_duel($1::text[], $2::text[], $3::integer[], $4::integer[], $5::bigint)) as r",
        [o.paquets[0].map((c) => c.id), o.paquets[1].map((c) => c.id), o.machines, o.familiers.flatMap((f) => f ?? [-1, 0]), o.graine],
      );
      expect(r).toEqual({ o_c0: campEnJson(G.camps[0]), o_c1: campEnJson(G.camps[1]), o_g: G.hasard.graine });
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
          const P = c.main.filter((_, i) => choix & (1 << i));
          const masques = [0, 1, best, choix, (1 << c.main.length) - 1, 0b111, 0b1111, 1 << c.main.length];
          const sql = await une<Record<string, unknown>>(
            `select jsonb_build_object('best', internal.main_meilleure_pose(c, a, 0), 'choix', to_jsonb(internal.main_choisir(c, a, $3::bigint)),
               'defausse', internal.main_choisir_defausse(c, a), 'score', internal.main_score(c, a, $4::integer[]),
               'pose', (select jsonb_agg(internal.main_refus_de_la_pose(c, m) order by o) from unnest($5::integer[]) with ordinality u(m, o)),
               'jette', (select jsonb_agg(internal.main_refus_de_la_defausse(c, m) order by o) from unnest($5::integer[]) with ordinality u(m, o))) as r
             from (select ${CAMPS}) x`,
            [campEnJson(c), campEnJson(a), graine, P, masques],
          );
          expect(sql, `manche ${G.num}, camp ${ci}`).toEqual({
            best, choix: { o_mask: choix, o_g: h.graine }, defausse: d, score: scoreDe(P.map((p) => c.paquet[p]!), c, a),
            pose: masques.map((m) => refusDeLaPose(c, m)), jette: masques.map((m) => refusDeLaDefausse(c, m)),
          });
          vus++;
        }
        for (let ci = 0; ci < 2; ci++) {
          const m = choisirDefausse(G.camps[ci]!, G.camps[1 - ci]!);
          if (m) defausser(G, ci, m);
        }
        resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
      }
    }
    expect(vus).toBeGreaterThan(100);
  }, 300_000);

  it("rejoue des duels entiers machine contre machine au bit près", async () => {
    const duels = duelsDEssai(150);
    let manches = 0, farces = 0, chances = 0, alliances = 0;
    for (const [g, o] of duels.entries()) {
      const { duel, manches: tsManches } = duelEntier(o);
      const sql = await une<{ manches: unknown[]; graine: number; camps: unknown[] }>(
        "select internal.main_duel_entier($1::text[], $2::text[], $3::integer[], $4::integer[], $5::bigint) as r",
        [o.paquets[0].map((c) => c.id), o.paquets[1].map((c) => c.id), o.machines, o.familiers.flatMap((f) => f ?? [-1, 0]), o.graine],
      );
      expect(sql.manches.length, `duel ${g}`).toBe(tsManches.length);
      tsManches.forEach((m, k) => expect(sql.manches[k], `duel ${g}, manche ${k + 1}`).toEqual(json(m)));
      expect(sql.graine, `duel ${g}`).toBe(duel.hasard.graine);
      expect(sql.camps, `duel ${g}`).toEqual(duel.camps.map((c) => campEnJson(c, false)));
      manches += tsManches.length;
      for (const m of tsManches) {
        farces += m.rapport.farces.filter(Boolean).length;
        chances += m.rapport.chances[0].length + m.rapport.chances[1].length;
        alliances += m.rapport.alliances.length;
      }
    }
    // l'essai passe bien par les tirages et les alliances
    expect(manches).toBeGreaterThan(1200);
    expect(farces).toBeGreaterThan(0);
    expect(chances).toBeGreaterThan(0);
    expect(alliances).toBeGreaterThan(0);
  }, 600_000);
});
