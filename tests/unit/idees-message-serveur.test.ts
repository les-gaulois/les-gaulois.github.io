/** Le message de l'équipe gauloise sur une idée (migration 20261229000200), sur le banc PGlite : il reste à tout statut. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { baseDeTest, commeMembre, nouveauMembre } from "./banc-pglite";

describe("le message de l'équipe gauloise sur une idée", () => {
  let db: PGlite;
  let auteur: string;
  let officier: string;
  let idee: number;
  const lue = async () => (await db.query<{ status: string; staff_note: string | null; tranchee: boolean }>("select status, staff_note, decided_at is not null as tranchee from internal.ideas where id = $1", [idee])).rows[0];
  const ranger = (qui: string, statut: string, note: string | null) => commeMembre(db, qui, "select public.decide_idea($1, $2, $3) as r", [idee, statut, note]);

  beforeAll(async () => {
    db = await baseDeTest();
    auteur = await nouveauMembre(db);
    officier = await nouveauMembre(db);
    await db.query("update public.profiles set role = 'officer' where user_id = $1", [officier]);
    expect(await commeMembre(db, auteur, "select public.save_idea('Une soirée entre nous chaque semaine.') as r")).toMatchObject({ ok: true });
    idee = Number((await db.query<{ id: number }>("select id from internal.ideas where author_id = $1", [auteur])).rows[0]!.id);
  }, 300_000);

  it("se pose, se modifie et se retire sur une idée à l'étude", async () => {
    expect(await ranger(officier, "open", "On regarde.")).toMatchObject({ ok: true });
    expect(await lue()).toEqual({ status: "open", staff_note: "On regarde.", tranchee: false });
    await ranger(officier, "open", "Bientôt.");
    expect((await lue())!.staff_note).toBe("Bientôt.");
    await ranger(officier, "open", null);
    expect((await lue())!.staff_note).toBeNull();
  });

  it("suit l'idée d'une colonne à l'autre", async () => {
    await ranger(officier, "kept", "Bonne idée !");
    expect(await lue()).toEqual({ status: "kept", staff_note: "Bonne idée !", tranchee: true });
    await ranger(officier, "open", "Bonne idée !");
    expect(await lue()).toEqual({ status: "open", staff_note: "Bonne idée !", tranchee: false });
  });

  it("reste à l'équipe gauloise, 300 caractères au plus", async () => {
    expect(await ranger(auteur, "done", "Moi")).toMatchObject({ ok: false });
    expect(await ranger(officier, "open", "x".repeat(301))).toMatchObject({ ok: false });
    expect((await lue())!.staff_note).toBe("Bonne idée !");
    expect((await db.query<{ r: boolean }>("select has_function_privilege('anon', 'public.decide_idea(bigint,text,text)', 'execute') as r")).rows[0]!.r).toBe(false);
  });
});
