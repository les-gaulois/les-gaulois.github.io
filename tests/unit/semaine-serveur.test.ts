/**
 * « La semaine du guerrier », côté serveur (migration 20261227000800), sur le banc PGlite : la série jour par jour, ce qu'elle
 * donne, une seule fois, et l'annonce de la créature.
 */
import { createHash } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { annoncesDesAchats, lireReponseDesAchats } from "../../src/lib/achats-discord";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { lireMesModeles, tenueAvecModele } from "../../src/lib/village/modeles";
import { CREATURES, boosterDeLaCase, boostersDAvant, gainsDeLaSemaine, lireBoosterDeLaSemaine, lireSemaine, motDeLaSemaine, rappelDeLaSemaine } from "../../src/lib/village/semaine";
import { baseDeTest, commeMembre, discordDe, nouveauMembre } from "./banc-pglite";

let db: PGlite;
const h = (s: string) => createHash("sha256").update(s).digest("hex");
type R = { ok: boolean; error?: string; modele?: string; semaine?: unknown };
const semaine = async (u: string) => lireSemaine(await commeMembre(db, u, "select public.get_semaine() as r"));
const ouvrir = (u: string, serie: string | null, cas: number) => commeMembre<R>(db, u, "select public.ouvrir_semaine($1::date, $2) as r", [serie, cas]);
const choisir = (u: string, modele: string) => commeMembre<R>(db, u, "select public.choisir_creature($1) as r", [modele]);
const un = async <T>(sql: string, p: unknown[] = []): Promise<T> => (await db.query<{ v: T }>(sql, p)).rows[0]!.v;

/** Un membre dont les derniers jours, aujourd'hui compris, sont « G » gagné, « J » joué sans gagner, « . » sans partie. */
let n = 0;
const membre = async (jours: string, empreinte = h(`semaine-${n++}`)): Promise<string> => {
  const u = await nouveauMembre(db, { empreinte });
  await db.query("update public.profiles set created_at = now() - interval '200 days' where user_id = $1", [u]);
  await poser(u, jours);
  return u;
};
const poser = async (u: string, jours: string): Promise<void> => {
  await db.query("delete from internal.semaine_jours where user_id = $1", [u]);
  for (const [i, j] of [...jours].entries()) {
    if (j === ".") continue;
    await db.query("insert into internal.semaine_jours (user_id, jour, gagne) values ($1, internal.sentier_jour(now()) - $2::integer, $3)", [u, jours.length - 1 - i, j === "G"]);
  }
};
/** La série suivie telle qu'un jour fini l'est tout de suite, sans dépendre de l'heure du test. */
const suivre = async (jours: string, clos = 0) => {
  const u = await membre(jours);
  return un<{ fait: number; jokers: number; total: number; hier: string | null; dus: { cas: number; saison: string | null }[] }>(
    "select internal.semaine_suivre($1, internal.sentier_jour(now()), internal.sentier_jour(now()) - $2::integer) as v",
    [u, clos],
  );
};

beforeAll(async () => {
  db = await baseDeTest();
  // Le vrai départ est une date : ici, une saison d'essai autour d'aujourd'hui, quel que soit le jour du test.
  expect(await un<string>("select internal.semaine_depart()::text as v")).toBe("2026-12-29");
  expect(await un<string>("select internal.sentier_saison_du(internal.semaine_depart()) as v")).toBe("saison-2");
  await db.exec("create or replace function internal.semaine_depart() returns date language sql stable as $$ select internal.sentier_jour(now()) - 60 $$");
  await db.exec("update internal.sentier_saisons set debut = debut - 2000, fin = fin - 2000 where saison is not null");
  await db.exec(`insert into internal.sentier_saisons (saison, nom, debut, fin, paliers, pas_par_palier, objet_emplacement, objet)
    select x.saison, x.saison, internal.sentier_jour(now()) + x.d, internal.sentier_jour(now()) + x.f, 30, 30, s.objet_emplacement, s.objet
    from (values ('essai-avant', -60, -31), ('essai', -30, 11)) x(saison, d, f), (select * from internal.sentier_saisons where saison = 'saison-2') s`);
}, 120_000);

describe("la série", () => {
  it("avance d'un jour gagnant, sans rien coûter quand on joue sans gagner", async () => {
    expect(await suivre("GGJJJG")).toMatchObject({ fait: 3, jokers: 2, total: 3, hier: null, dus: [{ cas: 3 }] });
  });
  it("use deux jokers, puis repart à zéro au troisième jour manqué, sans perdre ce qui est gagné", async () => {
    expect(await suivre("GG.GJ")).toMatchObject({ fait: 3, jokers: 1 });
    expect(await suivre("GGG..")).toMatchObject({ fait: 3, jokers: 1, hier: "joker" });
    expect(await suivre("GGG.G.G")).toMatchObject({ fait: 5, jokers: 0 });
    expect(await suivre("GGG...J")).toMatchObject({ fait: 0, jokers: 2, hier: "reparti", dus: [{ cas: 3 }] });
  });
  it("ne compte jamais aujourd'hui comme manqué, ni un jour sans série", async () => {
    expect(await suivre("GG.")).toMatchObject({ fait: 2, jokers: 2, hier: null });
    expect(await suivre("....")).toMatchObject({ fait: 0, jokers: 2, hier: null, dus: [] });
  });
  it("entre minuit et trois heures, ne donne rien deux fois : sans joker, la victoire attend que hier soit fini", async () => {
    // Avant : hier peut encore se remplir. Après : il est manqué, la série repart d'aujourd'hui.
    expect(await suivre("G..G.G", 1)).toMatchObject({ fait: 2, jokers: 0, total: 3, dus: [] });
    expect(await suivre("G..G.G")).toMatchObject({ fait: 1, jokers: 2, total: 3, hier: "reparti", dus: [] });
    expect((await suivre("G..GGGGG.G", 1)).dus.map((d) => d.cas)).toEqual([3, 5]);
    // Hier relu gagnant : tout avance.
    expect(await suivre("G..GGG", 1)).toMatchObject({ fait: 4, dus: [{ cas: 3 }] });
    // Avec un joker, le gain est le même quoi qu'il arrive : il se prend tout de suite.
    expect((await suivre("GG.G", 1)).dus.map((d) => d.cas)).toEqual([3]);
    expect((await suivre("GG.G")).dus.map((d) => d.cas)).toEqual([3]);
    // « Hier » n'est jamais avant-hier.
    expect(await suivre("G.GJ", 1)).toMatchObject({ jokers: 1, hier: null });
  });
  it("donne la créature au septième jour, puis un booster aux séries suivantes de la saison", async () => {
    const e = await suivre("GGGGGGG..GGGGGGG");
    expect(e).toMatchObject({ fait: 7, jokers: 2, total: 14 });
    expect(e.dus.map((d) => [d.cas, d.saison])).toEqual([[3, null], [5, null], [7, "essai"], [3, null], [5, null], [7, null]]);
  });
  it("donne aussi la créature à dix jours gagnants sans série, une seule fois", async () => {
    const e = await suivre("GG...GG...GG...GG...GG");
    expect(e).toMatchObject({ fait: 2, total: 10 });
    expect(e.dus).toMatchObject([{ cas: 10, saison: "essai" }]);
    expect((await suivre("GG...GG...GG...GG...GGGGGGG")).dus.map((d) => [d.cas, d.saison])).toEqual([[10, "essai"], [3, null], [5, null], [7, null]]);
  });
  it("compte les jours de la saison à part, et garde la série d'une saison à l'autre", async () => {
    // Six jours gagnants : trois dans la saison d'avant, trois dans celle-ci, qui dure depuis trente jours.
    const e = await suivre(`GGGGGG${".".repeat(28)}`);
    expect(e.total).toBe(3);
    const f = await suivre(`GGGGGGG${"J".repeat(30)}G`);
    expect(f.dus.map((d) => [d.cas, d.saison])).toEqual([[3, null], [5, null], [7, "essai-avant"]]);
  });
});

describe("les jours notés", () => {
  it("viennent des parties du clan, une victoire l'emporte, et rien d'avant le compte", async () => {
    const u = await membre("", h("note"));
    const partie = async (table: "victoires" | "parties", id: string, jours: number) => {
      if (table === "victoires") {
        await db.query("insert into internal.stateres_victoires (partie, debut, points, gaulois) values ($1, now() - make_interval(days => $2), 1.5, 1)", [id, jours]);
        await db.query("insert into internal.stateres_presences (partie, empreinte) values ($1, $2)", [id, h("note")]);
      } else {
        await db.query("insert into internal.sentier_parties (partie, debut) values ($1, now() - make_interval(days => $2))", [id, jours]);
        await db.query("insert into internal.sentier_presences (partie, empreinte) values ($1, $2)", [id, h("note")]);
      }
    };
    await partie("parties", "perdue1", 1);
    await partie("parties", "perdue2", 2);
    expect(await semaine(u)).toMatchObject({ fait: 0, aujourdhui: null });
    await partie("victoires", "gagnee1", 1);
    await partie("victoires", "gagnee0", 0);
    await db.exec("select internal.semaine_noter(null)");
    await db.exec("select internal.semaine_noter(null)");
    expect(await semaine(u)).toMatchObject({ fait: 2, jokers: 2, aujourdhui: "gagne", total: 2 });
    expect(await un("select count(*)::integer as v from internal.semaine_jours where user_id = $1", [u])).toBe(3);
    await db.query("update public.profiles set created_at = now() where user_id = $1", [u]);
    await poser(u, "");
    expect(await semaine(u)).toMatchObject({ fait: 1 });
    expect(await un("select count(*)::integer as v from cron.job where jobname = 'gal-semaine'")).toBe(1);
  });
});

describe("les gains", () => {
  // En premier : le robot ne saute aucun numéro, et une pochette ouverte il y a moins de deux minutes le ferait attendre.
  it("annoncent la créature sur Discord, une fois, avec son joueur mentionné", async () => {
    const lire = async (apres: number | null) => lireReponseDesAchats(await un("select public.achats_du_village($1) as v", [apres]))!;
    const depart = (await lire(null)).jusqu_a;
    const u = await membre("GGGGGGG");
    await choisir(u, "requin");
    expect((await lire(depart)).achats).toEqual([]);
    await db.query("update internal.semaine_creatures set choisie_le = now() - interval '5 minutes' where user_id = $1", [u]);
    const { jusqu_a, achats } = await lire(depart);
    expect(achats).toMatchObject([{ nature: "semaine", emplacement: "modele", objet: "requin" }]);
    expect((await lire(jusqu_a)).achats).toEqual([]);
    expect(annoncesDesAchats(achats)).toHaveLength(1);
    const cle = String(achats[0]!.id);
    expect(await un("select public.mentions_discord('achats', $1::text[]) -> 'mentions' as v", [[cle]])).toEqual({ [cle]: [await discordDe(db, u)] });
  });

  it("ouvrent un booster surprise une seule fois, sans créer de statère", async () => {
    const u = await membre("GGG");
    const s = (await semaine(u))!;
    expect(s).toMatchObject({ fait: 3, sept: "creature", a_choisir: false, creature: null });
    expect(gainsDeLaSemaine(s)).toBe(1);
    expect(boosterDeLaCase(s, 3)).toEqual({ serie: s.serie, cas: 3 });
    expect(await ouvrir(u, s.serie, 5)).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    expect(await ouvrir(u, null, 3)).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    const bons = () => un<number>("select coalesce(sum(nombre), 0)::integer as v from internal.loterie_bons where user_id = $1", [u]);
    const avant = await bons();
    const recu = lireBoosterDeLaSemaine(await ouvrir(u, s.serie, 3));
    expect(recu).toMatchObject({ palier: 3 });
    expect(await bons()).toBe(avant);
    expect(await ouvrir(u, s.serie, 3)).toMatchObject({ ok: false, error: "deja_pris" });
    expect(gainsDeLaSemaine(await semaine(u))).toBe(0);
    expect(await un("select coalesce(sum(montant), 0)::integer as v from internal.stateres_mouvements where user_id = $1", [u])).toBe(0);
    expect(await un("select sum(quantite)::integer as v from internal.gaulois_inventaire where user_id = $1", [u])).toBe(1);
  });

  it("ne se redonnent pas quand une victoire lue en retard avance le début de la série", async () => {
    const u = await membre(".GGG");
    const s = (await semaine(u))!;
    expect(await ouvrir(u, s.serie, 3)).toMatchObject({ ok: true });
    await poser(u, "GGGG");
    const apres = (await semaine(u))!;
    expect(apres).toMatchObject({ fait: 4, boosters: [] });
    expect(await ouvrir(u, apres.serie, 3)).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    // La série suivante, elle, donne les siens.
    await poser(u, "GGG...GGG");
    expect((await semaine(u))!.boosters.map((b) => b.cas)).toContain(3);
  });

  it("attendent quand la série est repartie", async () => {
    const u = await membre("GGG....G");
    const s = (await semaine(u))!;
    expect(s.fait).toBe(1);
    expect(boosterDeLaCase(s, 3)).toBeNull();
    const [b] = boostersDAvant(s);
    expect(await ouvrir(u, b!.serie, b!.cas)).toMatchObject({ ok: true });
  });

  it("donnent une créature au choix, une par saison et par joueur, même avec un compte refait", async () => {
    const u = await membre("GGGGGG", h("creature"));
    expect(await choisir(u, "renard")).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    await poser(u, "GGGGGGG");
    expect(await semaine(u)).toMatchObject({ fait: 7, a_choisir: true, sept: "creature" });
    expect(await choisir(u, "dragon")).toMatchObject({ ok: false, error: "unknown_modele" });
    expect(await choisir(u, "renard")).toEqual({ ok: true, modele: "renard" });
    expect(await choisir(u, "requin")).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    expect(await semaine(u)).toMatchObject({ a_choisir: false, creature: "renard", sept: "creature", possedes: ["renard"] });
    // Il se porte.
    const porte = await commeMembre<R>(db, u, "select public.enregistrer_mon_gaulois($1::jsonb) as r", [JSON.stringify(tenueAvecModele(TENUE_DE_DEPART, "renard"))]);
    expect(porte).toMatchObject({ ok: true });
    // Le vestiaire le voit : à lui, et porté, alors qu'aucun booster ne le donne.
    expect(lireMesModeles(await commeMembre(db, u, "select public.get_mes_modeles() as r"))).toMatchObject({ porte: "renard", modeles: [{ modele: "renard" }] });
    // Le compte refait du même joueur.
    await db.query("delete from auth.users where id = $1", [u]);
    const bis = await membre("GGGGGGG", h("creature"));
    expect(await semaine(bis)).toMatchObject({ fait: 7, a_choisir: false, creature: "renard" });
    expect(await choisir(bis, "requin")).toMatchObject({ ok: false, error: "palier_pas_atteint" });
  });

  it("donnent un booster à qui a déjà les cinq", async () => {
    const u = await membre("GGGGGGG");
    await db.query("insert into internal.gaulois_modeles (user_id, modele) select $1, unnest(internal.semaine_choix())", [u]);
    const s = (await semaine(u))!;
    expect(s).toMatchObject({ a_choisir: false, sept: "booster" });
    expect(await ouvrir(u, s.serie, 7)).toMatchObject({ ok: true });
    expect(await semaine(u)).toMatchObject({ sept: "booster" });
    expect(await choisir(u, "loup")).toMatchObject({ ok: false, error: "deja_possede" });
  });

  it("attendent la fin du mode GOD, et refusent un compte pas validé", async () => {
    const u = await membre("GGGGGGG");
    const s = (await semaine(u))!;
    const colonnes = (await db.query<{ c: string }>("select column_name as c from information_schema.columns where table_schema = 'internal' and table_name = 'village_god' and is_nullable = 'NO' and column_default is null")).rows.map((r) => r.c);
    expect(colonnes).toContain("user_id");
    await db.query(`insert into internal.village_god (${colonnes.join(", ")}) values (${colonnes.map((c) => (c === "user_id" ? "$1" : "'{}'")).join(", ")})`, [u]);
    expect(await ouvrir(u, s.serie, 3)).toMatchObject({ ok: false, error: "mode_god" });
    expect(await choisir(u, "loup")).toMatchObject({ ok: false, error: "mode_god" });
    const attente = await nouveauMembre(db, { valide: false, empreinte: h("attente") });
    expect(await semaine(attente)).toBeNull();
    expect(await choisir(attente, "loup")).toMatchObject({ ok: false, error: "not_validated" });
  });

  it("ne changent rien au booster des Gaulois uniques : le renard et le requin n'en sortent pas", async () => {
    const u = await membre("");
    const recevables = (await db.query<{ modele: string }>("select modele from internal.modeles_a_recevoir($1)", [u])).rows.map((r) => r.modele);
    expect(recevables).toHaveLength(11);
    expect(recevables).not.toContain("renard");
    expect(recevables).not.toContain("requin");
    expect(await un("select internal.semaine_choix() as v")).toEqual([...CREATURES]);
  });
});

describe("les mots", () => {
  const base = lireSemaine({ semaine: { fait: 3, jokers: 1, total: 3, serie: "2026-12-29", hier: null, aujourdhui: null, sept: "creature", creature: null, a_choisir: false, possedes: [], boosters: [] } })!;
  it("disent le jour, et le rappel du hall se tait une fois le jour gagné", () => {
    expect(motDeLaSemaine(base)).toBe("Gagnez une partie avant minuit");
    expect(motDeLaSemaine({ ...base, hier: "joker" })).toBe("Hier manqué : un joker utilisé. Gagnez une partie avant minuit");
    expect(motDeLaSemaine({ ...base, hier: "joker", aujourdhui: "joue" })).toBe("Joué sans gagner : aucun joker utilisé. Gagnez une partie avant minuit");
    expect(motDeLaSemaine({ ...base, fait: 7, aujourdhui: "gagne" })).toBe("Semaine réussie !");
    expect(rappelDeLaSemaine(base)).toEqual({ court: "Jour 4 sur 7", mots: "jour 4 sur 7 de la semaine du guerrier : gagnez une partie avant minuit" });
    expect(rappelDeLaSemaine({ ...base, aujourdhui: "gagne" })).toBeNull();
    expect(rappelDeLaSemaine({ ...base, fait: 0 })).toBeNull();
    expect(rappelDeLaSemaine(null)).toBeNull();
  });
  it("ne lisent pas une réponse d'une autre forme", () => {
    expect(lireSemaine({ ok: true, semaine: null })).toBeNull();
    expect(lireSemaine({ semaine: { ...base, fait: 8 } })).toBeNull();
    expect(lireSemaine({ semaine: { ...base, boosters: [{ serie: "hier", cas: 3 }] } })).toBeNull();
  });
});
