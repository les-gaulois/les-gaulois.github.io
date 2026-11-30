/**
 * La version 3 de « La main de Gaulois » sur le serveur (migration 20261130003000_main_de_gaulois_v3), par les fonctions de
 * l'écran, sur le banc PGlite : le deck réglé et ses refus (mêmes mots que le moteur), puis des parties contre la machine
 * jouées avec la doctrine, le chef, la fétiche et la réserve, rejouées au bit près par le moteur nourri du journal du hasard.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  CARTES_DE_LA_MAIN, CARTE_DE_LA_MAIN, CORBEAU, DOCTRINES, EMPLACEMENTS, ESPION, GRAND_COUP, JOUEUR, PAQUET_DE_DEPART, PIEGE, RELANCE,
  avantLaPose, cartesDuPaquet, choisir, chefDuModele, debutDeManche, echangerReserve, nouveauDuel, refusDuDeck, relancer, resoudre,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { CarteDeLaMain, DeckDeLaMain } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { MACHINE_DU_NIVEAU, campDuMoteur } from "../../src/lib/village/contrat-main";
import type { ChefJoue, DecksDeLaMain, PartieDeLaMain, PartieDeLaMainRendue, ReserveEchangee } from "../../src/lib/village/contrat-main";
import { baseDeTest, commeMembre, discordDe, nouveauMembre } from "./banc-pglite";
import { journalDuHasard } from "./main-journal";

let db: PGlite;
let titulaire: string;
beforeAll(async () => {
  db = await baseDeTest();
  titulaire = await nouveauMembre(db);
  await db.query("insert into internal.stateres_don_titulaire (discord_id) values ($1)", [await discordDe(db, titulaire)]);
}, 120_000);

type Refus = { ok: false; error: string; detail: { raison?: string } | null };
type Reponse<T> = T | Refus;
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
function ok<T>(r: Reponse<T>): T {
  expect(r, JSON.stringify(r).slice(0, 300)).toMatchObject({ ok: true });
  return r as T;
}
function refus(r: Reponse<unknown>, code: string): Refus {
  expect(r).toMatchObject({ ok: false, error: code });
  return r as Refus;
}
const regler = (uid: string, numero: number, d: DeckDeLaMain): Promise<Reponse<DecksDeLaMain>> =>
  commeMembre(db, uid, "select public.regler_deck_main_gaulois($1::integer, $2::integer, $3::integer, $4::text, $5::text[]) as r",
    [numero, d.doctrine, d.chef, d.fetiche, d.reserve]);
const commencer = (uid: string, numero: number): Promise<Reponse<PartieDeLaMainRendue>> =>
  commeMembre(db, uid, "select public.commencer_main_gaulois('econome', $1::integer) as r", [numero]);
const poser = (uid: string, partie: number, manche: number, places: number[]): Promise<Reponse<PartieDeLaMainRendue>> =>
  commeMembre(db, uid, "select public.poser_main_gaulois($1::bigint, $2::integer, $3::integer[]) as r", [partie, manche, places]);
const chef = (uid: string, partie: number, manche: number): Promise<Reponse<ChefJoue>> =>
  commeMembre(db, uid, "select public.jouer_chef_main_gaulois($1::bigint, $2::integer) as r", [partie, manche]);
const reserve = (uid: string, partie: number, manche: number, place: number, k: number): Promise<Reponse<ReserveEchangee>> =>
  commeMembre(db, uid, "select public.echanger_reserve_main_gaulois($1::bigint, $2::integer, $3::integer, $4::integer) as r", [partie, manche, place, k]);
async function donner(uid: string, cartes: readonly CarteDeLaMain[]): Promise<void> {
  for (const c of cartes) {
    if (c.rar === 0) continue;
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine) values ($1, $2, $3, 1, 'achat') on conflict do nothing", [uid, EMPLACEMENTS[c.slot], c.id]);
  }
}

const FETICHE = PAQUET_DE_DEPART.find((id) => CARTE_DE_LA_MAIN.get(id)!.effet !== PIEGE)!;
const PIEGE_DU_DEPART = PAQUET_DE_DEPART.find((id) => CARTE_DE_LA_MAIN.get(id)!.effet === PIEGE)!;
const RESERVE = CARTES_DE_LA_MAIN.filter((c) => c.rar === 4 && c.effet !== PIEGE && !PAQUET_DE_DEPART.includes(c.id)).slice(0, 3);
const ULTRAS = CARTES_DE_LA_MAIN.filter((c) => c.rare && !PAQUET_DE_DEPART.includes(c.id));

describe("le deck de la version 3", () => {
  it("refuse ce que les règles interdisent, avec les mots du moteur", async () => {
    const d = (o: Partial<DeckDeLaMain>): DeckDeLaMain => ({ doctrine: 0, chef: 0, fetiche: null, reserve: [], ...o });
    const cas = [d({}), d({ doctrine: DOCTRINES.length }), d({ chef: 15 }), d({ fetiche: "inconnue" }), d({ fetiche: PIEGE_DU_DEPART }),
      d({ fetiche: ULTRAS[0]!.id }), d({ fetiche: FETICHE }), d({ reserve: [PAQUET_DE_DEPART[0]!] }), d({ reserve: [RESERVE[0]!.id, RESERVE[0]!.id] }),
      d({ reserve: ULTRAS.slice(0, 3).map((c) => c.id) }), d({ reserve: RESERVE.map((c) => c.id) })];
    const riche = [...PAQUET_DE_DEPART.slice(1), ULTRAS[3]!.id];
    for (const x of cas) {
      for (const paquet of [PAQUET_DE_DEPART, riche]) {
        const sql = (await db.query<{ r: string | null }>("select internal.main_refus_du_deck($1::text[], $2, $3, $4, $5::text[]) as r",
          [paquet, x.doctrine, x.chef, x.fetiche, x.reserve])).rows[0]!.r;
        expect(sql, JSON.stringify(x)).toBe(refusDuDeck(paquet, x));
      }
    }
    expect(refusDuDeck([...PAQUET_DE_DEPART.slice(3), ...ULTRAS.slice(0, 3).map((c) => c.id)], d({ reserve: [ULTRAS[3]!.id] }))).toMatch(/réserve comprise/);
    // les refus du serveur, puis un deck réglé
    const u = await nouveauMembre(db);
    await db.query("update internal.main_ouverte set ouvert = true where id");
    try {
      expect(refus(await regler(u, 0, d({ fetiche: PIEGE_DU_DEPART })), "deck_refuse").detail).toEqual({ raison: "Un piège ne peut pas être fétiche." });
      refus(await regler(u, 0, d({ chef: chefDuModele("dragon") })), "chef_non_possede");
      refus(await regler(u, 0, d({ reserve: RESERVE.map((c) => c.id) })), "reserve_non_possedee");
      refus(await regler(u, 2, d({})), "paquet_inconnu");
      refus(await regler(u, 4, d({})), "invalid_request");
      refus(await commeMembre(db, u, "select public.regler_deck_main_gaulois(0, 0, 0, null, $1::text[]) as r", [RESERVE.map((c) => c.id).concat(FETICHE)]), "invalid_request");
      await donner(u, RESERVE);
      await db.query("insert into internal.gaulois_modeles (user_id, modele) values ($1, 'dragon')", [u]);
      const r = ok(await regler(u, 0, d({ doctrine: ESPION, chef: chefDuModele("dragon"), fetiche: FETICHE, reserve: RESERVE.map((c) => c.id) })));
      expect(r.decks).toMatchObject([{ numero: 0, doctrine: ESPION, chef: chefDuModele("dragon"), fetiche: FETICHE, reserve: RESERVE.map((c) => c.id) }]);
      const e = await commeMembre<{ decks: unknown[]; chefs: number[] }>(db, u, "select public.get_main_gaulois() as r");
      expect(e.chefs).toEqual([1, 2, 3, chefDuModele("dragon")]);
      expect(e.decks).toEqual(r.decks);
      // un Gaulois unique perdu : la partie se joue sans son chef
      await db.query("delete from internal.gaulois_modeles where user_id = $1", [u]);
      const p = ok(await commencer(u, 0)).partie;
      expect(p.moi.v3).toMatchObject({ doctrine: ESPION, chef: 0 });
      expect(p.moi.fetiche).toBe(FETICHE);
      expect(p.moi.reserve).toEqual(RESERVE.map((c) => c.id));
      // l'espion voit une carte de la main de la machine, jamais sa pose
      expect(p.machine.vues).toHaveLength(1);
      expect(p.machine.v3).toMatchObject({ chefCetteManche: false, armes: [] });
    } finally {
      await db.query("update internal.main_ouverte set ouvert = false where id");
    }
  }, 120_000);

  it("joue une partie avec la fétiche, la réserve, le grand coup et la relance, comme le moteur au bit près", async () => {
    for (const [k, ch] of [[0, GRAND_COUP], [1, RELANCE], [2, CORBEAU]] as const) {
      const u = await nouveauMembre(db);
      await donner(u, RESERVE);
      if (ch === CORBEAU) await db.query("insert into internal.gaulois_modeles (user_id, modele) values ($1, 'corbeau')", [u]);
      await db.query("update internal.main_ouverte set ouvert = true where id");
      try {
        const deck: DeckDeLaMain = { doctrine: k + 1, chef: ch, fetiche: FETICHE, reserve: RESERVE.map((c) => c.id) };
        ok(await regler(u, 0, deck));
        let partie: PartieDeLaMain = ok(await commencer(u, 0)).partie;
        const j = journalDuHasard(db, "main_parties", partie.partie);
        await j.relire();
        const pm = (await db.query<{ pm: string[] }>("select paquet_machine as pm from internal.main_parties where id = $1", [partie.partie])).rows[0]!.pm;
        const G = nouveauDuel({
          paquets: [cartesDuPaquet(PAQUET_DE_DEPART, FETICHE), cartesDuPaquet(pm)], machines: [JOUEUR, MACHINE_DU_NIVEAU.econome], graine: j.graine(1),
          familiers: [null, [partie.machine.familier[0], partie.machine.familier[1]]], pioches: j.pioches(), melangeur: j.melangeur,
          doctrines: [deck.doctrine, 0], chefs: [deck.chef, 0], reserves: [RESERVE, []],
        });
        let vusChef = false;
        for (;;) {
          debutDeManche(G, j.graine(G.num + 1));
          avantLaPose(G, 1);
          const posem = choisir(G.camps[1], G.camps[0], G.hasard);
          expect(partie.moi.main).toEqual(G.camps[0].main);
          expect(campDuMoteur(partie.moi).paquet.map((c) => c.rarE)).toEqual(G.camps[0].paquet.map((c) => c.rarE));
          // la réserve à la première manche
          if (G.num === 1) {
            const r = ok(await reserve(u, partie.partie, partie.manche, G.camps[0].main[0]!, 2));
            expect(r.nouvelle).toBe(echangerReserve(G, 0, 0, 2));
            partie = r.partie;
            refus(await reserve(u, partie.partie, partie.manche, G.camps[0].main[1]!, 0), "reserve_refusee");
            expect(partie.moi.v3?.reserveFaite).toBe(true);
            expect(partie.moi.paquet).toEqual(G.camps[0].paquet.map((c) => c.id));
          }
          // le chef à la deuxième manche
          if (G.num === 2) {
            const r = ok(await chef(u, partie.partie, partie.manche));
            partie = r.partie;
            if (ch === RELANCE) {
              await j.relire();
              expect(r.piochees).toEqual(relancer(G, 0));
            } else {
              G.camps[0].chefCetteManche = true;
              expect(partie.moi.v3?.chefCetteManche).toBe(true);
              if (ch === CORBEAU) {
                expect(partie.machine.vues).toEqual(G.camps[1].main.filter((_, i) => !(posem & (1 << i))).map((p) => G.camps[1].paquet[p]!.id));
                // l'augure a montré la main d'en face : il ne se retire plus
                refus(await chef(u, partie.partie, partie.manche), "chef_refuse");
              } else {
                // un autre chef se retire, puis se prépare de nouveau
                expect(ok(await chef(u, partie.partie, partie.manche)).partie.moi.v3?.chefCetteManche).toBe(false);
                partie = ok(await chef(u, partie.partie, partie.manche)).partie;
              }
            }
            vusChef = true;
            expect(partie.moi.main).toEqual(G.camps[0].main);
          }
          if (G.num === 3) refus(await chef(u, partie.partie, partie.manche), "chef_refuse");
          const pose = choisir(G.camps[0], G.camps[1], G.hasard);
          partie = ok(await poser(u, partie.partie, partie.manche, G.camps[0].main.filter((_, i) => pose & (1 << i)))).partie;
          await j.relire();
          const rapport = resoudre(G, [pose, posem]);
          expect(partie.manches.at(-1)!.rapport).toEqual(json(rapport));
          expect(partie.manches.at(-1)!.cartes).toEqual([rapport.poses[0].map((p) => G.camps[0].paquet[p]!.id), rapport.poses[1].map((p) => G.camps[1].paquet[p]!.id)]);
          if (G.fini) break;
          if (G.num >= 2) expect(partie.moi.v3?.chefFait).toBe(true);
        }
        expect(vusChef).toBe(true);
        expect(j.restants()).toBe(0);
      } finally {
        await db.query("update internal.main_ouverte set ouvert = false where id");
      }
    }
  }, 300_000);
});
