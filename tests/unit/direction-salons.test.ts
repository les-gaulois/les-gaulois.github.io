/** La Direction et Discord : la lecture des salons, la porte `direction/tic`, puis les messages et les réglages sur le banc PGlite. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { directionTic, lireServeur } from "../../supabase/functions/code-discord/direction";
import type { Deps } from "../../supabase/functions/code-discord/index";
import { baseDeTest, commeMembre, nouveauMembre } from "./banc-pglite";

const G = "1350905494600024094";
const ROBOT = "300000000000000001";
const [CAT, GENERAL, STAFF, CACHE, V1, AFK] = ["100000000000000001", "100000000000000002", "100000000000000003", "100000000000000004", "100000000000000005", "100000000000000006"];
const [R_ROBOT, R_CLAN] = ["400000000000000001", "400000000000000002"];
const VOIR = 1n << 10n;
const WEBHOOKS = 1n << 29n;
const jeton = (c: string) => c.repeat(40);
const lien = (n: string, c = "a") => `https://discord.com/api/webhooks/${n}/${jeton(c)}`;

const salons = [
  { id: V1, type: 2, name: "🔊│Vocal 1", position: 0, parent_id: CAT, user_limit: 25 },
  { id: AFK, type: 2, name: "afk", position: 1, parent_id: CAT },
  { id: STAFF, type: 0, name: "・「🔐」staff", position: 5, permission_overwrites: [{ id: G, type: 0, allow: "0", deny: String(VOIR) }, { id: R_ROBOT, type: 0, allow: String(VOIR), deny: String(WEBHOOKS) }] },
  { id: CACHE, type: 0, name: "fondateur", position: 6, permission_overwrites: [{ id: G, type: 0, allow: "0", deny: String(VOIR) }] },
  { id: GENERAL, type: 0, name: "💬〃général", position: 2, parent_id: CAT },
  { id: CAT, type: 4, name: "Le clan", position: 1 },
];
const roles = [
  { id: G, name: "@everyone", permissions: String(VOIR | (1n << 20n)), position: 0 },
  { id: R_ROBOT, name: "Le Gaulois", permissions: String(WEBHOOKS), position: 9, managed: true },
  { id: R_CLAN, name: "Rassemblement", permissions: "0", position: 3 },
];
const membre = { user: { id: ROBOT }, roles: [R_ROBOT] };

describe("lireServeur", () => {
  it("garde les noms mot pour mot, l'ordre de Discord, et dit où le robot peut poster", () => {
    expect(lireServeur(salons, roles, membre, G, ROBOT)).toEqual({
      id: G,
      canaux: [{ id: STAFF, nom: "・「🔐」staff", groupe: "", ouvre: false }, { id: GENERAL, nom: "💬〃général", groupe: "Le clan", ouvre: true }],
      vocaux: [{ id: V1, nom: "🔊│Vocal 1", places: 25 }],
      roles: [{ id: R_CLAN, nom: "Rassemblement" }],
    });
  });
  it("illisible : null, jamais une liste vide", () => {
    expect(lireServeur({ message: "401" }, roles, membre, G, ROBOT)).toBeNull();
    expect(lireServeur(salons, roles, null, G, ROBOT)).toBeNull();
  });
});

type Rep = { status: number; body: unknown };
function deps(aFaire: object, discord: (m: string, p: string) => Rep, webhook: (m: string, p: string, c?: { body?: unknown }) => Rep = () => ({ status: 200, body: {} })) {
  const rpc = vi.fn<(nom: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>>((nom) => Promise.resolve(nom === "direction_prendre" ? { ok: true, relever: false, liens: [], ouvrir: [], corriger: [], ...aFaire } : { ok: true }));
  const d = { guildId: G, botId: ROBOT, serviceReady: true, rpc, discord: vi.fn((m: string, p: string) => Promise.resolve(discord(m, p))), webhook: vi.fn((m: string, p: string, c?: { body?: unknown }) => Promise.resolve(webhook(m, p, c))), siteImage: () => Promise.resolve(null), log: () => undefined };
  return { rpc, d, deps: d as unknown as Deps, note: () => rpc.mock.calls[1]![1] };
}

describe("la porte direction/tic", () => {
  it("relit les salons et dit où mène chaque lien, disparu compris", async () => {
    const b = deps(
      { relever: true, liens: [{ cle: "nouvelles", url: lien("500000000000000001") }, { cle: "defaites", url: lien("500000000000000002") }, { cle: "suivi", url: "https://ailleurs.example/x" }] },
      (_m, p) => ({ status: 200, body: p.endsWith("/channels") ? salons : p.endsWith("/roles") ? roles : membre }),
      (_m, p) => (p.includes("500000000000000001") ? { status: 200, body: { channel_id: GENERAL } } : { status: 404, body: { code: 10015 } }),
    );
    expect(await (await directionTic(b.deps)).json()).toEqual({ ok: true, releve: true });
    expect(b.note()["p_liens"]).toEqual([{ cle: "nouvelles", webhook: "500000000000000001", canal: GENERAL, statut: 200 }, { cle: "defaites", webhook: "500000000000000002", canal: null, statut: 404 }]);
    expect(b.d.webhook).toHaveBeenCalledTimes(2);
  });
  it("reprend son webhook, sinon en crée un ; un refus dit pourquoi", async () => {
    const b = deps({ ouvrir: [GENERAL, STAFF, V1] }, (m, p) => {
      if (p.includes(STAFF)) return { status: 403, body: { code: 50013 } };
      if (m === "POST") return { status: 200, body: { id: "500000000000000004", token: jeton("c") } };
      return { status: 200, body: p.includes(GENERAL) ? [{ id: "500000000000000009", application_id: "1", token: jeton("z") }, { id: "500000000000000003", application_id: ROBOT, token: jeton("b") }] : [] };
    });
    await directionTic(b.deps);
    expect(b.note()["p_ouverts"]).toEqual([{ canal: GENERAL, url: lien("500000000000000003", "b") }, { canal: STAFF, erreur: "droit" }, { canal: V1, url: lien("500000000000000004", "c") }]);
  });
  it("corrige un message, en vidant ce qui n'y est plus, sauf pour des images en grand", async () => {
    const url = `${lien("500000000000000001")}/messages/600000000000000001`;
    const b = deps({ corriger: [{ id: 1, url, corps: { content: "Neuf" } }, { id: 2, url, corps: { flags: 32768, components: [] } }] }, () => ({ status: 200, body: {} }), (_m, _p, c) => (JSON.stringify(c).includes("Neuf") ? { status: 200, body: {} } : { status: 400, body: { message: "non" } }));
    await directionTic(b.deps);
    expect(b.d.webhook.mock.calls.map((c) => c[2]?.body)).toEqual([{ content: "Neuf", embeds: [], components: [] }, { flags: 32768, components: [] }]);
    expect(b.note()["p_corriges"]).toEqual([{ id: 1, status: 200, erreur: null }, { id: 2, status: 400, erreur: '{"message":"non"}' }]);
  });
});

describe("le serveur", () => {
  type R = Record<string, unknown>;
  type Ligne = { cle: string; par: string; a_moi: boolean; discord: R | null; annonce: (R & { visible: boolean }) | null };
  let db: PGlite;
  let [chef, admin, officier, autre, simple] = ["", "", "", "", ""];
  const appel = async (r: string, p: unknown[] = []): Promise<R> => (await db.query<{ r: R }>(`select ${r} as r`, p)).rows[0]!.r;
  const comme = (u: string, r: string, p: unknown[] = []) => commeMembre<R>(db, u, `select ${r} as r`, p);
  const envois = async () => (await db.query<{ id: string; url: string; body: R }>("select id, url, body from net.appels order by id")).rows;
  const lignes = async (u: string) => (await comme(u, "public.get_direction_messages()"))["messages"] as Ligne[];
  const publier = (u: string, canal: string | null, m: object | null, a: object | null) => comme(u, "public.publier_message($1, $2::jsonb, $3::jsonb)", [canal, m && JSON.stringify(m), a && JSON.stringify(a)]);
  const corriger = (u: string, cle: string, canal: string | null, m: object | null, a: object | null) => comme(u, "public.corriger_message($1, $2, $3::jsonb, $4::jsonb)", [cle, canal, m && JSON.stringify(m), a && JSON.stringify(a)]);
  const vieillir = () => db.exec("update internal.discord_messages set sent_at = sent_at - interval '1 minute' where true; update public.site_announcements set created_at = created_at - interval '1 minute' where true");
  const serveur = () => ({ ...lireServeur(salons, roles, membre, G, ROBOT)! });
  const noter = (s: object | null, l: object[] = [], o: object[] = [], c: object[] = []) => appel("public.direction_noter($1::jsonb, $2::jsonb, $3::jsonb, $4::jsonb)", [s && JSON.stringify(s), JSON.stringify(l), JSON.stringify(o), JSON.stringify(c)]);
  const repondre = async (corps: object) => {
    const id = (await envois()).at(-1)!.id;
    await db.query("insert into net._http_response (id, status_code, content) values ($1, 200, $2)", [id, JSON.stringify(corps)]);
  };

  beforeAll(async () => {
    db = await baseDeTest();
    await db.exec(`create table net.appels (id bigserial primary key, url text, body jsonb);
      create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.appels (url, body) values (url, body) returning id $$;
      create or replace function net.http_delete(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.appels (url) values (url) returning id $$;
      update internal.vocaux set url = 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/code-discord/vocaux/tic' where id;`);
    [chef, admin, officier, autre, simple] = [await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db)];
    for (const [u, r] of [[chef, "founder"], [admin, "admin"], [officier, "officer"], [autre, "officer"]]) await db.query("update public.profiles set role = $2 where user_id = $1", [u, r]);
    await noter(serveur());
  }, 300_000);
  beforeEach(vieillir);

  it("ne donne les salons qu'aux admins, sans jamais un lien de webhook", async () => {
    for (const u of [simple, officier]) expect(await comme(u, "public.get_direction_salons()")).toMatchObject({ ok: false, error: "forbidden" });
    const vu = await comme(admin, "public.get_direction_salons()");
    expect((vu["canaux"] as R[]).map((c) => [c["nom"], c["ouvre"]])).toEqual([["・「🔐」staff", false], ["💬〃général", true]]);
    expect(JSON.stringify(vu)).not.toContain("api/webhooks");
  });
  it("tient la liste des vocaux des appels à jour toute seule", async () => {
    expect((await db.query<{ nom: string }>("select nom from internal.appel_vocaux")).rows).toEqual([{ nom: "🔊│Vocal 1" }]);
  });
  it("un officier publie sur l'accueil, jamais sur Discord, et ne touche qu'à ce qu'il a écrit", async () => {
    const a = { titre: "Soirée", texte: "Venez.", lien: "", image: "" };
    expect(await publier(officier, GENERAL, { content: "Bonjour" }, null)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await publier(simple, null, null, a)).toMatchObject({ ok: false, error: "forbidden" });
    const cle = (await publier(officier, null, null, a))["cle"] as string;
    expect(cle).toMatch(/^a/);
    expect(await publier(officier, null, null, a)).toMatchObject({ ok: false, error: "message_too_soon" });
    expect(await corriger(autre, cle, null, null, { ...a, titre: "Autre" })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await corriger(officier, cle, null, null, { ...a, titre: "Soirée victoires" })).toMatchObject({ ok: true, cle });
    expect(((await appel("public.get_site_news()"))["announcements"] as R[])[0]).toMatchObject({ title: "Soirée victoires", image: null });
    expect(await comme(officier, "public.retirer_message($1)", [cle])).toEqual({ ok: true });
    expect((await appel("public.get_site_news()"))["announcements"]).toEqual([]);
    expect((await lignes(officier)).find((l) => l.cle === cle)?.annonce?.visible).toBe(false);
  });
  it("refuse une image hors de l'inventaire, et montre celle qui y est", async () => {
    const image = "0b0b0b0b-0000-4000-8000-000000000001.png";
    expect(await publier(admin, null, null, { titre: "Image", texte: "x", image })).toMatchObject({ ok: false, error: "saved_image_not_found" });
    await db.query("insert into internal.discord_images (name, path) values ('Camp', $1)", [image]);
    expect(await publier(admin, null, null, { titre: "Image", texte: "x", image })).toMatchObject({ ok: true });
    expect(((await appel("public.get_site_news()"))["announcements"] as R[])[0]).toMatchObject({ image });
    await db.exec("delete from internal.discord_images where true");
    expect(((await appel("public.get_site_news()"))["announcements"] as R[])[0]).toMatchObject({ image: null });
  });
  it("un message attend que le robot ouvre le salon, part aux deux endroits, se corrige puis se retire", async () => {
    expect(await publier(admin, CACHE, { content: "Non" }, null)).toMatchObject({ ok: false, error: "invalid_salon" });
    expect(await publier(admin, STAFF, { content: "Non" }, null)).toMatchObject({ ok: false, error: "invalid_salon" });
    const m = { embeds: [{ title: "Soirée", description: "Venez." }], notify: "mentions", vocal: "auto" };
    const cle = (await publier(admin, GENERAL, m, { titre: "Soirée", texte: "Venez." }))["cle"] as string;
    expect(cle).toMatch(/^d/);
    expect((await envois()).at(-1)!.url).toMatch(/direction\/tic$/);
    expect((await appel("public.direction_prendre()"))["ouvrir"]).toEqual([GENERAL]);
    const url = lien("500000000000000003", "b");
    await noter(null, [], [{ canal: GENERAL, url }]);
    const parti = (await envois()).at(-1)!;
    expect(parti.url).toBe(`${url}?wait=true&with_components=true`);
    expect(parti.body).toMatchObject({ embeds: [{ title: "Soirée" }], allowed_mentions: { parse: ["roles", "users"] }, components: [{ type: 1, components: [{ type: 2, style: 5, label: "Rejoindre 🔊│Vocal 1", url: `https://discord.com/channels/${G}/${V1}` }] }] });
    await repondre({ id: "600000000000000001", channel_id: GENERAL });
    let l = (await lignes(admin)).find((x) => x.cle === cle)!;
    expect([l.discord!["pose"], l.discord!["nom"], l.annonce?.visible]).toEqual([true, "💬〃général", true]);
    expect(JSON.stringify(l)).not.toContain(jeton("b"));
    // Un officier voit ce message, visible sur l'accueil, sans pouvoir y toucher.
    expect((await lignes(officier)).some((x) => x.cle === cle)).toBe(true);
    expect(await corriger(officier, cle, null, null, { titre: "Pris", texte: "x" })).toMatchObject({ ok: false, error: "forbidden" });

    // Corriger : Discord passe par le robot, l'accueil change aussitôt. Changer de sorte est refusé.
    expect(await corriger(admin, cle, null, { gallery: [{ url: "https://exemple.test/a.png" }] }, null)).toMatchObject({ ok: false, error: "message_autre_forme" });
    expect(await corriger(admin, cle, null, { embeds: [{ title: "Soirée à 22 h" }] }, null)).toMatchObject({ ok: true, cle });
    const travail = (await appel("public.direction_prendre()"))["corriger"] as R[];
    expect(travail).toEqual([{ id: Number(cle.slice(1)), url: `${url}/messages/600000000000000001`, corps: { embeds: [{ title: "Soirée à 22 h" }], allowed_mentions: { parse: [] } } }]);
    expect((await appel("public.direction_prendre()"))["corriger"]).toEqual([]);
    await noter(null, [], [], [{ id: Number(cle.slice(1)), status: 200, erreur: null }]);
    l = (await lignes(admin)).find((x) => x.cle === cle)!;
    expect([l.discord!["corrige"], l.discord!["corrige_status"], l.annonce?.visible]).toEqual([false, 200, false]);
    expect(JSON.stringify(l.discord!["message"])).toContain("22 h");

    expect(await comme(admin, "public.retirer_message($1)", [cle])).toEqual({ ok: true });
    expect((await envois()).at(-1)!.url).toBe(`${url}/messages/600000000000000001`);
    await db.query("insert into net._http_response (id, status_code) values ($1, 204)", [(await envois()).at(-1)!.id]);
    expect((await lignes(admin)).find((x) => x.cle === cle)!.discord!["pose"]).toBe(false);
  });
  it("une correction refusée laisse le message d'avant ; un salon refusé le dit ; une vieille demande ne part plus", async () => {
    const cle = (await publier(admin, GENERAL, { content: "Un" }, null))["cle"] as string;
    await repondre({ id: "600000000000000002", channel_id: GENERAL });
    await corriger(admin, cle, null, { content: "Deux" }, null);
    await noter(null, [], [], [{ id: Number(cle.slice(1)), status: 400, erreur: "non" }]);
    const l = (await lignes(admin)).find((x) => x.cle === cle)!;
    expect(l.discord).toMatchObject({ message: { content: "Un" }, corrige_status: 400, corrige_erreur: "non" });

    await noter({ ...serveur(), canaux: [{ id: STAFF, nom: "staff", groupe: "", ouvre: true }, ...serveur().canaux.slice(1)] });
    await vieillir();
    await publier(admin, STAFF, { content: "Trois" }, null);
    await db.exec("update internal.discord_messages set sent_at = now() - interval '11 minutes' where attend");
    expect((await appel("public.direction_prendre()"))["ouvrir"]).toEqual([]);
    expect(await comme(admin, "public.choisir_salon('suivi', $1)", [STAFF])).toMatchObject({ ok: true, attend: true });
    expect((await appel("public.direction_prendre()"))["ouvrir"]).toEqual([STAFF]);
    await noter(null, [], [{ canal: STAFF, erreur: "droit" }]);
    expect((await comme(admin, "public.get_direction_salons()"))["branchements"]).toEqual({ suivi: { canal: STAFF, erreur: "droit", attend: false } });
  });
  it("un message en attente s'annule quand on le retire ou le reprend : il ne part pas après coup", async () => {
    await db.exec("delete from internal.discord_liens where true");
    const a = { titre: "Ce soir", texte: "x", lien: "", image: "" };
    const partis = async () => (await db.query<{ n: number }>("select count(*)::int as n from internal.discord_messages where request_id is not null")).rows[0]!.n;
    const avant = await partis();
    await vieillir();
    const un = (await publier(admin, GENERAL, { content: "Un" }, a))["cle"] as string;
    expect(await comme(admin, "public.retirer_message($1)", [un])).toEqual({ ok: true });
    await vieillir();
    const deux = (await publier(admin, GENERAL, { content: "Deux" }, { ...a, titre: "Demain" }))["cle"] as string;
    await vieillir();
    const trois = await corriger(admin, deux, GENERAL, { content: "Trois" }, { ...a, titre: "Demain" });
    expect(trois).toMatchObject({ ok: true });
    await noter(null, [], [{ canal: GENERAL, url: lien("500000000000000003", "b") }]);
    expect(await partis()).toBe(avant + 1);
    const l = await lignes(admin);
    expect([un, deux].map((c) => l.find((x) => x.cle === c)!.discord!["erreur_envoi"])).toEqual(["annule", "annule"]);
    // Parti, mais Discord n'a pas encore répondu : on ne peut pas encore le retirer.
    expect(await comme(admin, "public.retirer_message($1)", [trois["cle"]])).toMatchObject({ ok: false, error: "message_busy" });
  });
  it("branche un réglage du robot, et les appels avec leur rôle, sur un salon choisi", async () => {
    expect(await comme(officier, "public.choisir_salon('duels', $1)", [GENERAL])).toMatchObject({ ok: false, error: "forbidden" });
    expect(await comme(admin, "public.choisir_salon('inconnu', $1)", [GENERAL])).toMatchObject({ ok: false, error: "invalid_salon" });
    expect(await comme(admin, "public.choisir_salon('duels', $1)", [GENERAL])).toEqual({ ok: true, attend: false });
    expect((await envois()).at(-1)!.url).toContain("500000000000000003");
    expect(await comme(admin, "public.choisir_salon('appels', $1, $2)", [GENERAL, R_CLAN])).toEqual({ ok: true, attend: false });
    expect(await comme(admin, "public.get_discord_calls()")).toMatchObject({ set: true, role: R_CLAN });
    const vu = await comme(admin, "public.get_direction_salons()");
    expect(vu["usages"]).toEqual({ duels: { canal: GENERAL, statut: 200 }, appels: { canal: GENERAL, statut: 200 } });
  });
  it("garde la porte du robot à la clé de service", async () => {
    for (const role of ["anon", "authenticated"])
      for (const f of ["public.direction_prendre()", "public.direction_noter(jsonb, jsonb, jsonb, jsonb)"])
        expect((await db.query<{ d: boolean }>("select has_function_privilege($1, $2, 'execute') as d", [role, f])).rows[0]!.d).toBe(false);
    expect((await db.query<{ d: boolean }>("select has_function_privilege('anon', 'public.publier_message(text, jsonb, jsonb)', 'execute') as d")).rows[0]!.d).toBe(false);
  });
});
