/** Le suivi des joueurs sur le banc PGlite : le fichier à coller, les droits, les gestes permis et la mémoire des avertissements. */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-suivi-des-joueurs";
import { baseDeTest, discordDe, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const [STAFF, AUTRE, SALON] = ["200000000000000001", "200000000000000002", "300000000000000001"];
type R = Record<string, unknown> & { ok: boolean; id: number };
let db: PGlite;
let message = 400000000000000000n;
const coller = async () => ((await db.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
const rpc = async (sql: string, params: unknown[] = []) => (await db.query<{ r: R }>(`select public.${sql} as r`, params)).rows[0]!.r;
const ouvrir = async (joueur: string, sorte = "orange") => {
  const r = await rpc("suivi_ouvrir($1, 'Brennos', $2, 12, 14, 'Une image')", [joueur, sorte]);
  if (r["deja"] !== true) await rpc("suivi_poste($1, $2, $3)", [r.id, SALON, String(++message)]);
  return r;
};
const agir = (id: number, action: string, par = STAFF, role = true, raison: string | null = null) => rpc("suivi_agir($1, $2, $3, $4, $5)", [id, action, par, role, raison]);
const vieillir = (id: number, jours: number) => db.query("update internal.suivi_dossiers set decide_le = decide_le - make_interval(days => $2), ouvert_le = ouvert_le - make_interval(days => $2) where id = $1", [id, jours]);

beforeAll(async () => {
  db = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
  expect(await coller()).toBe(ATTENDU);
  expect(await coller()).toBe(ATTENDU);
}, LONG);
afterAll(async () => db?.close());

describe("le suivi des joueurs", () => {
  it("ajoute son salon sans toucher aux autres", { timeout: LONG }, async () => {
    const lien = "https://discord.com/api/webhooks/123456789012345678/essai_essai_essai_essai";
    await db.query("insert into internal.discord_salons (salon, webhook_url) values ('suivi', $1), ('defaites', $1)", [lien]);
    expect(await rpc("robot_discord_salons()")).toMatchObject({ suivi: lien, defaites: lien, marche: null });
    expect(await coller()).toBe(ATTENDU);
    expect(await rpc("robot_discord_salons()")).toMatchObject({ suivi: lien, defaites: lien });
  });
  it("n'ouvre ses fonctions qu'au robot, et ses tables à personne", { timeout: LONG }, async () => {
    const f = await db.query<{ nom: string; a: boolean; m: boolean; s: boolean }>(
      "select p.proname as nom, has_function_privilege('anon', p.oid, 'execute') as a, has_function_privilege('authenticated', p.oid, 'execute') as m, has_function_privilege('service_role', p.oid, 'execute') as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname like 'suivi\\_%' and n.nspname = 'public'",
    );
    expect(f.rows).toHaveLength(9);
    for (const r of f.rows) expect(r).toMatchObject({ a: false, m: false, s: true });
    const t = await db.query<{ a: boolean; m: boolean }>("select has_table_privilege('anon', c.oid, 'select') as a, has_table_privilege('authenticated', c.oid, 'select') as m from pg_class c where c.relname in ('suivi_dossiers', 'suivi_discord')");
    expect(t.rows).toEqual([{ a: false, m: false }, { a: false, m: false }]);
  });
  it("n'ouvre qu'un dossier par joueur, et reprend celui qui n'est jamais parti", { timeout: LONG }, async () => {
    const rate = await rpc("suivi_ouvrir('Seul0001', 'Brennos', 'orange', 1, 12, 'x')");
    expect((await rpc("suivi_ouvrir('Seul0001', 'Brennos', 'orange', 1, 12, 'x')")).id).toBe(rate.id);
    await ouvrir("Seul0001");
    expect(await ouvrir("Seul0001")).toEqual({ ok: true, deja: true });
    expect(await rpc("suivi_a_regarder(array['Seul0001', 'Neuf0001', 'Neuf0001'])")).toEqual({ ok: true, joueurs: [{ joueur: "Neuf0001", apres: null }] });
    // Oublié 30 jours, il laisse sa place.
    await vieillir(rate.id, 31);
    expect((await ouvrir("Seul0001")).id).not.toBe(rate.id);
    expect((await rpc("suivi_voir($1)", [rate.id]))["etat"]).toBe("remplace");
  });
  it("garde la mémoire des avertissements, avec leur date et leur auteur, et 30 jours de calme", { timeout: LONG }, async () => {
    const un = await ouvrir("Averti01");
    expect(un["avertis"]).toEqual([]);
    expect(await agir(un.id, "avertir", STAFF, true, "Trop peu de points")).toMatchObject({ ok: true, etat: "averti", par: STAFF, raison: "Trop peu de points", mp: null });
    expect(await agir(un.id, "avertir", AUTRE)).toEqual({ ok: false, error: "deja_fait" });
    expect(await ouvrir("Averti01")).toEqual({ ok: true, deja: true });
    await vieillir(un.id, 31);
    const deux = await ouvrir("Averti01");
    expect(deux["avertis"]).toEqual([{ par: STAFF, le: expect.any(String) }]);
    await agir(deux.id, "avertir", AUTRE);
    await vieillir(deux.id, 31);
    expect(((await ouvrir("Averti01"))["avertis"] as { par: string }[]).map((a) => a.par)).toEqual([STAFF, AUTRE]);
  });
  it("demande si l'exclusion est faite, laisse revenir en arrière, puis la rend définitive", { timeout: LONG }, async () => {
    const d = await ouvrir("Exclu001");
    expect(await agir(d.id, "confirmer")).toEqual({ ok: false, error: "deja_fait" });
    expect((await agir(d.id, "exclure"))["etat"]).toBe("exclure");
    expect((await agir(d.id, "annuler"))["etat"]).toBe("ouvert");
    await agir(d.id, "exclure");
    expect(await agir(d.id, "confirmer")).toMatchObject({ etat: "exclu", par: STAFF });
    for (const a of ["annuler", "rien", "avertir", "voir"]) expect(await agir(d.id, a)).toEqual({ ok: false, error: "deja_fait" });
    const libre = (await rpc("suivi_a_regarder(array['Exclu001'])"))["joueurs"] as { apres: string }[];
    expect(Date.parse(libre[0]!.apres)).toBeGreaterThan(0);
    expect((await ouvrir("Exclu001"))["exclus"]).toHaveLength(1);
  });
  it("n'invite que sur un dossier vert, et n'avertit ni n'exclut que sur un orange", { timeout: LONG }, async () => {
    const vert = await ouvrir("Vert0001", "vert");
    for (const a of ["avertir", "exclure"]) expect(await agir(vert.id, a)).toEqual({ ok: false, error: "deja_fait" });
    expect((await agir(vert.id, "inviter"))["etat"]).toBe("invite");
    expect((await rpc("suivi_mp($1, true)", [vert.id]))["mp"]).toBe("envoye");
    expect(await agir((await ouvrir("Orange01")).id, "inviter")).toEqual({ ok: false, error: "deja_fait" });
  });
  it("est réservé à l'équipe gauloise : le rôle signé par Discord, ou un officier du site", { timeout: LONG }, async () => {
    const d = await ouvrir("Droits01");
    const membre = await nouveauMembre(db);
    const officier = await nouveauMembre(db);
    await db.query("update public.profiles set role = 'officer' where user_id = $1", [officier]);
    expect(await agir(d.id, "rien", await discordDe(db, membre), false)).toEqual({ ok: false, error: "reserve" });
    expect(await agir(d.id, "rien", "pas-un-numero", true)).toEqual({ ok: false, error: "reserve" });
    expect(await agir(d.id, "rien", await discordDe(db, officier), false)).toMatchObject({ ok: true, etat: "rien" });
  });
  it("ne laisse personne décider de son propre cas, ni s'y relier", { timeout: LONG }, async () => {
    const empreinte = (await db.query<{ h: string }>("select internal.hash_public_id('Moimeme1') as h")).rows[0]!.h;
    const moi = await discordDe(db, await nouveauMembre(db, { empreinte }));
    const d = await ouvrir("Moimeme1");
    expect(d["discord"]).toBe(moi);
    expect(await agir(d.id, "rien", moi)).toEqual({ ok: false, error: "soi_meme" });
    // Relié à quelqu'un d'autre, le compte du site continue de faire foi contre lui.
    expect((await rpc("suivi_relier($1, $2, $3, true)", [d.id, AUTRE, STAFF]))["discord"]).toBe(AUTRE);
    expect(await agir(d.id, "rien", moi)).toEqual({ ok: false, error: "soi_meme" });
    expect(await agir(d.id, "rien", AUTRE)).toEqual({ ok: false, error: "soi_meme" });
    expect(await rpc("suivi_relier($1, $2, $2, true)", [d.id, STAFF])).toEqual({ ok: false, error: "soi_meme" });
  });
  it("demande le bilan 30 jours après, une fois", { timeout: LONG }, async () => {
    const d = await ouvrir("Bilan001", "vert");
    await agir(d.id, "inviter");
    const aFaire = async () => ((await rpc("suivi_bilans_a_faire()"))["dossiers"] as { joueur: string }[]).filter((b) => b.joueur === "Bilan001").length;
    expect(await aFaire()).toBe(0);
    await vieillir(d.id, 31);
    expect(await aFaire()).toBe(1);
    expect((await rpc("suivi_bilan($1, 4, 215)", [d.id]))["bilan"]).toEqual({ parties: 4, points: 215 });
    expect(await aFaire()).toBe(0);
  });
});
