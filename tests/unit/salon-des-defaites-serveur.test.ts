/**
 * Le salon des défaites sur le banc PGlite : le fichier à coller s'installe, se recolle, et ne change aucun réglage déjà posé ;
 * seul le robot lit le lien.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-salon-des-defaites";
import { baseDeTest, migrations } from "./banc-pglite";

const LONG = 300_000;
const LIEN = "https://discord.com/api/webhooks/123456789012345678/essai_essai_essai_essai";

let db: PGlite;
const coller = async () => ((await db.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
const liens = async () => (await db.query<{ r: Record<string, unknown> }>("select public.robot_discord_salons() as r")).rows[0]!.r;
beforeAll(async () => {
  db = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
}, LONG);
afterAll(async () => db?.close());

describe("le salon des défaites", () => {
  it("s'installe, se recolle sans rien changer, et garde les réglages des autres salons", { timeout: LONG }, async () => {
    await db.query("insert into internal.discord_salons (salon, webhook_url) values ('marche', $1)", [LIEN]);
    expect(await coller()).toBe(ATTENDU);
    expect(await coller()).toBe(ATTENDU);
    expect(await liens()).toMatchObject({ marche: LIEN, defaites: null });
  });
  it("se règle comme les autres, et son contrôle se note", { timeout: LONG }, async () => {
    await db.query("insert into internal.discord_salons (salon, webhook_url) values ('defaites', $1)", [LIEN]);
    expect((await liens())["defaites"]).toBe(LIEN);
    const note = await db.query<{ r: unknown }>("select public.note_discord_salon('defaites', 'direction', 200, 'Le Gaulois') as r");
    expect(note.rows[0]!.r).toEqual({ ok: true });
  });
  it("garde le lien pour le robot : ni un visiteur ni un membre ne le lit", { timeout: LONG }, async () => {
    const droits = await db.query<{ a: boolean; m: boolean; s: boolean }>("select has_function_privilege('anon', 'public.robot_discord_salons()', 'execute') as a, has_function_privilege('authenticated', 'public.robot_discord_salons()', 'execute') as m, has_function_privilege('service_role', 'public.robot_discord_salons()', 'execute') as s");
    expect(droits.rows[0]).toEqual({ a: false, m: false, s: true });
  });
});
