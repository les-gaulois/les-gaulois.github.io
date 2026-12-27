/**
 * « Les premiers pas du Gaulois » et les mentions Discord, côté serveur (migrations 20261227000100 et 20261227000200), sur le
 * banc PGlite : qui voit la route, ce qu'une étape donne, une seule fois, la mission, l'affiche, et les comptes à mentionner.
 */
import { createHash } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { achatsPass, annonceEnMots, annoncesDesAchats, lireReponseDesAchats, OFFERT_AUX_PREMIERS_PAS, type AnnonceDesAchats } from "../../src/lib/achats-discord";
import { lireReponseDesAffiches } from "../../src/lib/affiches-discord";
import { ETAPES, boostersAOuvrir, lireEtapeOuverte, lirePremiersPas } from "../../src/lib/village/premiers-pas";
import { baseDeTest, commeMembre, discordDe, nouveauMembre } from "./banc-pglite";

let db: PGlite;
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const noter = async (e: unknown) => (await db.query<{ r: Record<string, unknown> }>("select public.noter_premiers_pas($1::jsonb) as r", [e === null ? null : JSON.stringify(e)])).rows[0]!.r;
const route = async (u: string) => lirePremiersPas(await commeMembre(db, u, "select public.get_premiers_pas() as r"));
const ouvrir = (u: string, etape: number) => commeMembre<{ ok: boolean; error?: string; objet?: { emplacement: string; objet: string } }>(db, u, "select public.ouvrir_premier_pas($1) as r", [etape]);
const mentions = async (sorte: string, cles: string[]) => (await db.query<{ r: { ok: boolean; mentions?: Record<string, string[]> } }>("select public.mentions_discord($1, $2::text[]) as r", [sorte, cles])).rows[0]!.r;
const gagner = async (partie: string, joueurs: string[], il_y_a = "1 hour") => {
  await db.query("insert into internal.stateres_victoires (partie, debut, points, gaulois) values ($1, now() - $2::interval, 1.5, $3)", [partie, il_y_a, joueurs.length]);
  for (const j of joueurs) await db.query("insert into internal.stateres_presences (partie, empreinte) values ($1, $2)", [partie, h(j)]);
};
const perdre = async (partie: string, joueurs: string[]) => {
  await db.query("insert into internal.sentier_parties (partie, debut) values ($1, now() - interval '1 hour')", [partie]);
  for (const j of joueurs) await db.query("insert into internal.sentier_presences (partie, empreinte) values ($1, $2)", [partie, h(j)]);
};
const inscrire = (j: string) => db.query("insert into public.clan_roster (public_id_hash, username, game_role) values ($1, $2, 'member')", [h(j), j]);

beforeAll(async () => {
  db = await baseDeTest();
}, 120_000);

describe("la route d'un nouveau", () => {
  it("a les mêmes étapes que le site", async () => {
    const sql = (await db.query<{ etape: number; code: string; rarete: string }>("select etape, code, rarete from internal.premiers_pas_etapes() order by etape")).rows;
    expect(sql).toEqual(ETAPES.map(({ etape, code, rarete }) => ({ etape, code, rarete })));
  });

  it("n'existe qu'une fois le joueur lu dans la liste, ancien compris", async () => {
    const neuf = await nouveauMembre(db, { empreinte: h("neuf") });
    const ancien = await nouveauMembre(db, { empreinte: h("ancien") });
    expect(await route(neuf)).toBeNull();
    expect(await noter(null)).toMatchObject({ ok: true, joueurs: 0 });
    expect(await noter([{ hash: h("neuf"), parties: 0, victoires: 0 }, { hash: h("ancien"), parties: 20, victoires: 9 }])).toEqual({ ok: true, joueurs: 2, nouveaux: 1 });
    // Un ancien : ses étapes déjà passées s'ouvrent, sauf « à plusieurs », que le serveur ne lui connaît pas encore.
    expect((await route(ancien))!.etapes.map((e) => e.atteinte)).toEqual([true, true, false, true, true]);
    expect(await ouvrir(ancien, 5)).toMatchObject({ ok: true, objet: { rarete: "mystique" } });
    expect(await ouvrir(ancien, 5)).toMatchObject({ ok: false, error: "deja_pris" });
    expect(await ouvrir(ancien, 3)).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    expect((await route(neuf))!.etapes.map((e) => e.atteinte)).toEqual([false, false, false, false, false]);
    expect(await ouvrir(neuf, 1)).toMatchObject({ ok: false, error: "palier_pas_atteint" });
    expect(await ouvrir(neuf, 6)).toMatchObject({ ok: false, error: "unknown_palier" });
  });

  it("avance avec les parties relues, sans compter deux fois, et donne chaque booster une seule fois", async () => {
    const u = await nouveauMembre(db, { empreinte: h("pas") });
    await noter([{ hash: h("pas"), parties: 0, victoires: 0 }]);
    await perdre("seul1", ["pas"]);
    expect(await route(u)).toMatchObject({ parties: 1, etapes: [{ atteinte: true }, { atteinte: false }, { atteinte: false }, { atteinte: false }, { atteinte: false }] });
    expect(boostersAOuvrir(await route(u))).toBe(1);
    const recu = lireEtapeOuverte(await ouvrir(u, 1))!;
    expect(boostersAOuvrir(await route(u))).toBe(0);
    expect(boostersAOuvrir(null)).toBe(0);
    expect(recu).toMatchObject({ palier: 1, objet: { rarete: "commun", double: false } });
    expect(await ouvrir(u, 1)).toMatchObject({ ok: false, error: "deja_pris" });
    const objets = (await db.query<{ n: number }>("select sum(quantite)::integer as n from internal.gaulois_inventaire where user_id = $1", [u])).rows[0]!.n;
    expect(objets).toBe(1);
    expect((await route(u))!.etapes[0]).toMatchObject({ ouverte: true, pris: { emplacement: recu.objet.emplacement, objet: recu.objet.objet } });
    await gagner("deux1", ["pas", "ami"]);
    // La liste officielle rattrape les deux mêmes parties : toujours deux.
    await noter([{ hash: h("pas"), parties: 2, victoires: 1 }]);
    expect(await route(u)).toMatchObject({ parties: 2, etapes: [{}, { atteinte: true }, { atteinte: true }, { atteinte: false }, { atteinte: false }] });
    // Au-delà de 20 parties, un nouveau garde sa route jusqu'au dernier booster.
    await noter([{ hash: h("pas"), parties: 25, victoires: 10 }]);
    for (const e of [2, 3, 4, 5]) expect(await ouvrir(u, e)).toMatchObject({ ok: true, etape: e });
    expect(await route(u)).toBeNull();
    // Aucun statère créé.
    expect((await db.query("select 1 from internal.stateres_mouvements where user_id = $1 and montant > 0 and nature <> 'victoire'", [u])).rows).toEqual([]);
  });

  it("annonce l'objet reçu sur Discord, une fois, au même fil de numéros que les achats, et mentionne son joueur", async () => {
    const lire = async (apres: number | null) => lireReponseDesAchats((await db.query<{ r: unknown }>("select public.achats_du_village($1) as r", [apres])).rows[0]!.r)!;
    const depart = (await lire(null)).jusqu_a;
    const u = await nouveauMembre(db, { empreinte: h("annonce") });
    await noter([{ hash: h("annonce"), parties: 6, victoires: 2 }]);
    const recu = lireEtapeOuverte(await ouvrir(u, 1))!;
    // Trop récent : le robot attend deux minutes, et n'avance pas au-delà.
    expect((await lire(depart)).achats.filter((a) => a.nature === "premiers_pas" && a.objet === recu.objet.objet)).toEqual([]);
    await db.query("update internal.premiers_pas_pris set pris_le = now() - interval '5 minutes'");
    // Une pochette payée ensuite : les deux se lisent dans l'ordre, sans numéro commun.
    await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref, cree_le) values ($1, 'pochette', 500, 'arme/baguette', now() - interval '4 minutes')", [u]);
    const id = (await db.query<{ n: string }>("select annonce as n from internal.premiers_pas_pris where user_id = $1", [u])).rows[0]!.n;
    const stored = { depuis: new Date().toISOString(), jusqu_a: Number(id) - 1, envoyes: [], dernier_envoi: null };
    const lu = await lire(stored.jusqu_a);
    expect(lu.achats.map((a) => [a.nature, a.objet])).toEqual([["premiers_pas", recu.objet.objet], ["pochette", "baguette"]]);
    expect(annonceEnMots(annoncesDesAchats(lu.achats.slice(0, 1))[0]!).at(-1)).toBe(OFFERT_AUX_PREMIERS_PAS);
    const parties: AnnonceDesAchats[] = [];
    const passage = await achatsPass({ stored, lire: async () => lu, now: new Date(), send: async (a) => parties.push(a) > 0, log: () => undefined });
    expect(parties).toHaveLength(1);
    expect((await lire(passage.state!.jusqu_a)).achats).toEqual([]);
    expect((await mentions("achats", [id])).mentions).toEqual({ [id]: [await discordDe(db, u)] });
  });

  it("ne redonne rien au même joueur sous un autre compte", async () => {
    await db.query("delete from auth.users where id = (select user_id from public.private_links where openfront_hash = $1)", [h("pas")]);
    const refait = await nouveauMembre(db, { empreinte: h("pas") });
    expect(await route(refait)).toBeNull();
    expect(await ouvrir(refait, 1)).toMatchObject({ ok: false, error: "deja_pris" });
  });

  it("un compte relié à un autre joueur ne montre pas de bouton qui serait refusé", async () => {
    const u = await nouveauMembre(db, { empreinte: h("lien1") });
    await noter(["lien1", "lien2"].map((j) => ({ hash: h(j), parties: 6, victoires: 1 })));
    expect(await ouvrir(u, 1)).toMatchObject({ ok: true });
    await db.query("update public.private_links set openfront_hash = $2 where user_id = $1", [u, h("lien2")]);
    expect((await route(u))!.etapes.map((e) => e.ouverte)).toEqual([true, false, false, false, false]);
  });

  it("garde « à plusieurs » quand la partie sans point s'est effacée", async () => {
    const u = await nouveauMembre(db, { empreinte: h("duo") });
    await perdre("duo1", ["duo", "autre"]);
    await noter([{ hash: h("duo"), parties: 1, victoires: 0 }]);
    await db.query("delete from internal.sentier_parties where partie = 'duo1'");
    expect((await route(u))!.etapes[2]!.atteinte).toBe(true);
  });

  it("n'ouvre rien à un compte en attente, ni pendant l'essai du mode GOD", async () => {
    await noter([{ hash: h("attente"), parties: 3, victoires: 1 }, { hash: h("dieu"), parties: 3, victoires: 1 }]);
    const attente = await nouveauMembre(db, { valide: false, empreinte: h("attente") });
    expect(await route(attente)).toBeNull();
    expect(await ouvrir(attente, 1)).toMatchObject({ ok: false, error: "not_validated" });
    const dieu = await nouveauMembre(db, { empreinte: h("dieu") });
    await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}')", [dieu]);
    expect(await ouvrir(dieu, 1)).toMatchObject({ ok: false, error: "mode_god" });
  });

  it("refuse une liste mal formée sans rien écrire", async () => {
    const avant = await noter(null);
    for (const mauvais of [{}, [{ hash: "x", parties: 1, victoires: 0 }], [{ hash: h("z"), parties: 1, victoires: 2 }], [{ hash: h("z"), parties: -1, victoires: 0 }]]) expect(await noter(mauvais)).toMatchObject({ ok: false, error: "invalid_request" });
    expect(await noter(null)).toEqual(avant);
  });
});

describe("la mission « nouveau »", () => {
  const codes = async () => (await db.query<{ code: string }>("select code from internal.sentier_missions()")).rows.map((r) => r.code);
  it("n'est tirée que si elle est faisable, et vaut 20 XP à qui gagne avec un nouveau", async () => {
    await db.query("delete from internal.stateres_victoires");
    expect(await codes()).not.toContain("nouveau");
    await noter([{ hash: h("bleu"), parties: 4, victoires: 1 }, { hash: h("chef"), parties: 300, victoires: 200 }, { hash: h("loin"), parties: 300, victoires: 200 }]);
    for (const j of [1, 2, 3]) await gagner(`veille${j}`, ["chef", "bleu"], `${j} days`);
    expect(await codes()).toContain("nouveau");
    const chef = await nouveauMembre(db, { empreinte: h("chef") });
    const loin = await nouveauMembre(db, { empreinte: h("loin") });
    const bleu = await nouveauMembre(db, { empreinte: h("bleu") });
    await db.query("insert into internal.sentier_jours (jour, missions) values (internal.sentier_jour(now()), array['partie', 'nouveau', 'vocal']) on conflict (jour) do update set missions = excluded.missions");
    await gagner("jour1", ["chef", "bleu"], "0 seconds");
    await gagner("jour2", ["chef", "loin"], "0 seconds");
    const fait = async (u: string) => Number((await db.query<{ fait: string }>("select fait from internal.sentier_missions_de($1, internal.sentier_jour(now())) where code = 'nouveau'", [u])).rows[0]!.fait);
    // Le nouveau lui-même, sans un autre nouveau, ne la remplit pas.
    expect([await fait(chef), await fait(loin), await fait(bleu)]).toEqual([1, 0, 0]);
    // Le nouveau passe 20 parties : celles d'avant restent jouées avec un nouveau, les suivantes non.
    await noter([{ hash: h("bleu"), parties: 21, victoires: 9 }]);
    expect(await fait(chef)).toBe(1);
    expect(await codes()).toContain("nouveau");
    await db.query("update internal.premiers_pas_joueurs set limite_le = now() - interval '9 days' where empreinte = $1", [h("bleu")]);
    expect(await fait(chef)).toBe(0);
    await db.query("update internal.premiers_pas_joueurs set limite_le = now() + interval '1 hour' where empreinte = $1", [h("bleu")]);
    await db.query("select internal.sentier_regler_jour($1, internal.sentier_jour(now()))", [chef]);
    const pas = (await db.query<{ source: string; pas: number }>("select source, pas from internal.sentier_gains where user_id = $1 and source like 'mission/%' order by source", [chef])).rows;
    if (pas.length > 0) expect(pas).toEqual([{ source: "mission/nouveau", pas: 20 }, { source: "mission/partie", pas: 10 }]);
    else expect((await db.query<{ s: string | null }>("select internal.sentier_saison_du(internal.sentier_jour(now())) as s")).rows[0]!.s).toBeNull();
  });
});

describe("l'affiche et les mentions", () => {
  const premieres = async () => lireReponseDesAffiches((await db.query<{ r: unknown }>("select public.affiches_a_envoyer() as r")).rows[0]!.r)!.premieres;
  it("annonce une fois la première victoire d'un nouveau au pseudo public, jamais d'un ancien ni d'un anonyme", async () => {
    await db.query("delete from internal.stateres_victoires");
    await inscrire("Epona");
    await inscrire("Vieux");
    await inscrire("Deuxieme");
    await noter(["Epona", "Cache"].map((j) => ({ hash: h(j), parties: 0, victoires: 0 })));
    await noter([{ hash: h("Vieux"), parties: 50, victoires: 20 }, { hash: h("Deuxieme"), parties: 6, victoires: 3 }]);
    await gagner("prem1", ["Epona", "Cache", "Vieux", "Deuxieme"]);
    const lues = await premieres();
    expect(lues.map((v) => [v.nom, v.tenue])).toEqual([["Epona", null]]);
    const uid = await nouveauMembre(db, { empreinte: h("Epona") });
    expect(await mentions("affiches", [lues[0]!.ref])).toEqual({ ok: true, mentions: { [lues[0]!.ref]: [await discordDe(db, uid)] } });
    expect((await db.query<{ r: unknown }>("select public.noter_affiches($1::text[]) as r", [[lues[0]!.ref]])).rows[0]!.r).toEqual({ ok: true, notees: 1 });
    expect(await premieres()).toEqual([]);
  });

  it("n'annonce pas la deuxième victoire d'un joueur dont la première est trop ancienne pour le serveur", async () => {
    await inscrire("Octobre");
    await noter([{ hash: h("Octobre"), parties: 8, victoires: 1 }]);
    // Gagnée après la lecture de la liste, qui en comptait déjà une.
    await gagner("soir1", ["Octobre"]);
    await db.query("update internal.stateres_victoires set notee_le = now() + interval '5 minutes' where partie = 'soir1'");
    expect(await premieres()).toEqual([]);
    // Et une vraie première, avant comme après que la liste la compte.
    await inscrire("Neuve");
    await noter([{ hash: h("Neuve"), parties: 1, victoires: 0 }]);
    await gagner("soir2", ["Neuve"]);
    expect((await premieres()).map((v) => v.nom)).toEqual(["Neuve"]);
    await noter([{ hash: h("Neuve"), parties: 2, victoires: 1 }]);
    expect((await premieres()).map((v) => v.nom)).toEqual(["Neuve"]);
  });

  it("mentionne par joueur, seulement un compte validé au pseudo public", async () => {
    await inscrire("Lug");
    await inscrire("Banni");
    const lug = await nouveauMembre(db, { empreinte: h("Lug") });
    const banni = await nouveauMembre(db, { empreinte: h("Banni") });
    await db.query("update public.profiles set status = 'suspended' where user_id = $1", [banni]);
    await nouveauMembre(db, { empreinte: h("Anonyme") });
    expect(await mentions("joueurs", ["Lug", "Banni", "Anonyme", "Inconnu"].map(h))).toEqual({ ok: true, mentions: { [h("Lug")]: [await discordDe(db, lug)] } });
    expect(await mentions("autre", ["1"])).toMatchObject({ ok: false });
  });

  it("mentionne l'acheteur, le vendeur et qui cherche", async () => {
    const u = await nouveauMembre(db);
    const id = await discordDe(db, u);
    await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, partie, debut, points, gaulois, regle) values ($1, 'victoire', 100, 'essai', now(), 1.5, 1, 'essai')", [u]);
    const m = (await db.query<{ id: string }>("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'achat', -1, 'tete/casque-nasal') returning id::text", [u])).rows[0]!.id;
    expect(await mentions("achats", [m, "0", "pas-un-numero"])).toEqual({ ok: true, mentions: { [m]: [id] } });
    for (const sorte of ["offres", "demandes", "casino", "duels", "salles", "mains", "affiches"]) expect(await mentions(sorte, ["1", "loterie/2020-01-07"]), sorte).toEqual({ ok: true, mentions: {} });
  });

  it("ferme chaque fonction à qui n'y a pas droit", async () => {
    const droits = (await db.query<{ f: string; anon: boolean; membre: boolean; service: boolean }>(
      `select f, has_function_privilege('anon', f, 'execute') as anon, has_function_privilege('authenticated', f, 'execute') as membre, has_function_privilege('service_role', f, 'execute') as service
       from unnest(array['public.mentions_discord(text,text[])', 'public.noter_premiers_pas(jsonb)', 'public.affiches_a_envoyer()', 'public.noter_affiches(text[])', 'public.get_premiers_pas()', 'public.ouvrir_premier_pas(integer)']) f`)).rows;
    expect(droits.map((d) => [d.anon, d.membre])).toEqual([[false, false], [false, false], [false, false], [false, false], [false, true], [false, true]]);
    expect(droits.slice(0, 4).every((d) => d.service)).toBe(true);
  });
});
