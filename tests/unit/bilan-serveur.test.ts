import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { baseDeTest, nouveauMembre } from "./banc-pglite";

/** « Seuls les admins et fondateur ont accès à cette commande » (le pilote, 29 décembre 2026) : la règle, sur un vrai Postgres. */
describe("discord_est_admin", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await baseDeTest();
  }, 60_000);
  const admin = async (role: string, status = "validated"): Promise<boolean> => {
    const uid = await nouveauMembre(db);
    await db.query("update public.profiles set role = $2::public.site_role, status = $3::public.member_status where user_id = $1", [uid, role, status]);
    const r = await db.query<{ r: { ok: boolean; admin: boolean } }>("select public.discord_est_admin(discord_id) as r from public.private_links where user_id = $1", [uid]);
    expect(r.rows[0]!.r.ok).toBe(true);
    return r.rows[0]!.r.admin;
  };

  it("n'ouvre qu'aux admins et au fondateur, validés", async () => {
    expect(await admin("founder")).toBe(true);
    expect(await admin("admin")).toBe(true);
    expect(await admin("officer")).toBe(false);
    expect(await admin("member")).toBe(false);
    expect(await admin("admin", "suspended")).toBe(false);
    expect(await admin("admin", "pending")).toBe(false);
  });

  it("refuse un Discord inconnu ou absent", async () => {
    for (const d of ["999999999999999999", "", null]) {
      expect((await db.query<{ r: unknown }>("select public.discord_est_admin($1) as r", [d])).rows[0]!.r).toEqual({ ok: true, admin: false });
    }
  });

  it("n'est appelable que par la clé de service", async () => {
    const r = await db.query<{ role: string; ok: boolean }>("select role, has_function_privilege(role, 'public.discord_est_admin(text)', 'execute') as ok from unnest(array['anon', 'authenticated', 'service_role']) as role");
    expect(Object.fromEntries(r.rows.map((l) => [l.role, l.ok]))).toEqual({ anon: false, authenticated: false, service_role: true });
  });
});
