import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { rangerInteraction } from "../../supabase/functions/code-discord/ranger";
import { baseDeTest, discordDe, nouveauMembre } from "./banc-pglite";
import { etatDes, fauxDiscord, id, interaction, salonsDuClan } from "./ranger-banc";

/** Le serveur garde comment c'était, et n'ouvre /ranger qu'aux admins et au fondateur : la règle, sur un vrai Postgres. */
describe("les fonctions de /ranger", () => {
  let db: PGlite;
  let chef: string;
  beforeAll(async () => {
    db = await baseDeTest();
    chef = await compte("founder");
  }, 60_000);
  beforeEach(async () => {
    await db.query("delete from internal.rangements where true");
  });

  async function compte(role: string, status = "validated"): Promise<string> {
    const uid = await nouveauMembre(db);
    await db.query("update public.profiles set role = $2::public.site_role, status = $3::public.member_status where user_id = $1", [uid, role, status]);
    return discordDe(db, uid);
  }
  const rpc = async (nom: string, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
    const cles = Object.keys(args);
    const valeurs = cles.map((c) => (args[c] !== null && typeof args[c] === "object" ? JSON.stringify(args[c]) : args[c]));
    return (await db.query<{ r: Record<string, unknown> }>(`select public.${nom}(${cles.map((c, i) => `${c} => $${i + 1}`).join(", ")}) as r`, valeurs)).rows[0]!.r;
  };
  const avant = (nom: string, position = 1) => ({ salons: { [id(1)]: { nom, parent: null, position, reglages: [] } }, positions: { [id(1)]: position } });

  it("n'ouvre qu'aux admins et au fondateur, validés", async () => {
    const attendu: [string, string, boolean][] = [["founder", "validated", true], ["admin", "validated", true], ["officer", "validated", false], ["member", "validated", false], ["admin", "suspended", false], ["admin", "pending", false]];
    for (const [role, status, oui] of attendu) {
      const d = role === "founder" ? chef : await compte(role, status);
      expect(await rpc("ranger_etat", { p_discord: d }), `${role} ${status}`).toMatchObject({ ok: true, admin: oui });
      if (oui) continue;
      expect(await rpc("ranger_commencer", { p_discord: d, p_avant: avant("a") })).toEqual({ ok: false, error: "forbidden" });
      expect(await rpc("ranger_reprendre", { p_discord: d })).toEqual({ ok: false, error: "forbidden" });
    }
    expect(await rpc("ranger_etat", { p_discord: "" })).toMatchObject({ admin: false });
    // Comment c'était : aux seuls admins, et seulement tant que tout n'est pas remis.
    const membre = await compte("member");
    expect((await rpc("ranger_etat", { p_discord: chef }))["avant"]).toBeNull();
    await rpc("ranger_commencer", { p_discord: chef, p_avant: avant("origine") });
    expect((await rpc("ranger_etat", { p_discord: chef }))["avant"]).toEqual(avant("origine"));
    expect((await rpc("ranger_etat", { p_discord: membre }))["avant"]).toBeNull();
  });

  it("garde le tout premier état, même rangé deux fois", async () => {
    expect(await rpc("ranger_reprendre", { p_discord: chef })).toEqual({ ok: false, error: "rien" });
    await rpc("ranger_commencer", { p_discord: chef, p_avant: avant("origine", 1) });
    await rpc("ranger_noter", { p_crees: { clan: id(50), [`webhook:${id(7)}`]: id(70), [`droits:${id(8)}`]: "1" } });
    // D'où vient un webhook ne change plus ; un salon recréé, si.
    await rpc("ranger_noter", { p_crees: { panel: id(51), [`webhook:${id(7)}`]: id(71), [`droits:${id(8)}`]: "2" } });
    await rpc("ranger_noter", { p_crees: { panel: id(52) } });
    await rpc("ranger_finir", { p_discord: chef, p_remis: false, p_salons: 1 });
    await rpc("ranger_commencer", { p_discord: chef, p_avant: { salons: { ...avant("après", 7).salons, [id(2)]: { nom: "autre" } }, positions: { [id(1)]: 7, [id(2)]: 3 } } });
    await rpc("ranger_finir", { p_discord: chef, p_remis: false, p_salons: 1 });
    const repris = await rpc("ranger_reprendre", { p_discord: chef });
    expect(repris).toMatchObject({ ok: true, crees: { clan: id(50), panel: id(52), [`webhook:${id(7)}`]: id(70), [`droits:${id(8)}`]: "1" }, avant: { salons: { [id(1)]: { nom: "origine" }, [id(2)]: { nom: "autre" } }, positions: { [id(1)]: 1, [id(2)]: 3 } } });
  });

  it("deux clics ensemble n'en font qu'un, et un rangement arrêté se reprend cinq minutes après", async () => {
    await rpc("ranger_commencer", { p_discord: chef, p_avant: avant("a") });
    expect(await rpc("ranger_etat", { p_discord: chef })).toMatchObject({ a_remettre: true, en_cours: true });
    expect(await rpc("ranger_commencer", { p_discord: chef, p_avant: avant("a") })).toEqual({ ok: false, error: "en_cours" });
    expect(await rpc("ranger_reprendre", { p_discord: chef })).toEqual({ ok: false, error: "en_cours" });
    await db.query("update internal.rangements set en_cours_depuis = now() - interval '6 minutes' where true");
    expect(await rpc("ranger_reprendre", { p_discord: chef })).toMatchObject({ ok: true });
  });

  it("refuse un état mal formé", async () => {
    for (const faux of [null, [], {}, { salons: {} }, { salons: [], positions: {} }]) expect(await rpc("ranger_commencer", { p_discord: chef, p_avant: faux })).toEqual({ ok: false, error: "invalid_request" });
    expect(await rpc("ranger_noter", { p_crees: [] })).toEqual({ ok: false, error: "invalid_request" });
  });

  it("range et remet pour de vrai, du bouton à la base, et l'écrit au journal", async () => {
    // Le journal ne s'efface pas : seules comptent les lignes écrites à partir d'ici.
    const depuis = (await db.query<{ id: number }>("select coalesce(max(id), 0) as id from public.admin_log")).rows[0]!.id;
    const m = fauxDiscord(rpc);
    const clic = { ...interaction(), member: { user: { id: chef } } };
    rangerInteraction(clic, "ranger:faire", m.deps);
    await m.fini();
    expect(m.dernier()).toContain("Le serveur est rangé");
    expect(m.salon("mon-gaulois")).toBeDefined();
    rangerInteraction(clic, "ranger:remettre", m.deps);
    await m.fini();
    expect(m.dernier()).toContain("Tout est remis comme avant");
    expect(etatDes(m.salons())).toEqual(etatDes(salonsDuClan()));
    // Une fois tout remis, rien n'est gardé des réglages.
    expect((await db.query("select avant, remis_le is not null as remis from internal.rangements")).rows).toEqual([{ avant: {}, remis: true }]);
    expect((await db.query<{ action: string }>("select action from public.admin_log where id > $1 order by id", [depuis])).rows.map((l) => l.action)).toEqual(["discord_rangement_fait", "discord_rangement_remis"]);
  });

  it("dit où arrivent les demandes, sans jamais rendre le lien du webhook, et pas s'il sert à autre chose", async () => {
    const vide = { ok: true, partage: false, webhook: null, canal: null };
    expect(await rpc("ranger_demandes", {})).toEqual(vide);
    await db.query("insert into internal.discord_usages (cle, webhook_id, canal_id, statut) values ('encadrement', $1, $2, 200)", [id(60), id(61)]);
    expect(await rpc("ranger_demandes", {})).toEqual({ ok: true, partage: false, webhook: id(60), canal: id(61) });
    await db.query("insert into internal.discord_usages (cle, webhook_id, canal_id, statut) values ('suivi', $1, $2, 200)", [id(60), id(61)]);
    expect(await rpc("ranger_demandes", {})).toEqual({ ok: true, partage: true, webhook: null, canal: id(61) });
    await db.query("update internal.discord_usages set statut = 404 where cle = 'encadrement'");
    expect(await rpc("ranger_demandes", {})).toEqual(vide);
  });

  it("n'est appelable que par la clé de service", async () => {
    for (const f of ["ranger_etat(text)", "ranger_commencer(text, jsonb)", "ranger_noter(jsonb)", "ranger_reprendre(text)", "ranger_finir(text, boolean, integer)", "ranger_demandes()", "salons_lieux()", "salons_lieux_noter(jsonb)", "salons_tic_prendre(text, text)"]) {
      const r = await db.query<{ role: string; ok: boolean }>("select role, has_function_privilege(role, 'public.' || $1, 'execute') as ok from unnest(array['anon', 'authenticated', 'service_role']) as role", [f]);
      expect(Object.fromEntries(r.rows.map((l) => [l.role, l.ok])), f).toEqual({ anon: false, authenticated: false, service_role: true });
    }
  });
});
