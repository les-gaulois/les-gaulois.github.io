import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { bouton, composer, gauloisDe, lireLeClic, lireLesLieux, memeLargeur, modifier, poserPanneau, repondre } from "../../supabase/functions/code-discord/reponses";
import { baseDeTest, discordDe, nouveauMembre } from "./banc-pglite";
import { banc, clic, numero, rpcDe, SERVEUR } from "./robot-banc";

const rien = async () => null;

describe("une page pour Discord", () => {
  it("ne notifie que ceux qu'elle nomme pour cela, et part sans l'image qui manque", async () => {
    const b = banc(rien);
    const m = await composer({ blocs: [{ texte: `<@${numero(1)}> bonjour @everyone` }, { boutons: [bouton("vert", "Oui", "x:oui")] }], joueurs: [numero(1)], silence: true }, b.deps, { prive: true });
    expect(m.body["allowed_mentions"]).toEqual({ parse: [], users: [numero(1)], roles: [] });
    expect(Number(m.body["flags"]) & 64).toBe(64);
    expect(m.files).toEqual([]);
  });

  it("met à la même largeur trois boutons proches, et ceux qu'on a mesurés sur une capture", () => {
    /** Ce que font les espaces, en pixels, et les mots mesurés sur la capture du pilote du 2 janvier 2027 (bord à bord, plus 1,5). */
    const ESPACE: Record<string, number> = { "\u2800": 9.2, "\u2002": 7, "\u2004": 4.7, "\u2006": 2.3 };
    const MOTS: Record<string, number> = { Ouvrir: 39.5, Acheter: 50.5, "Me prévenir": 73.5 };
    const large = (b: Record<string, unknown>): number => {
      const label = String(b["label"]);
      const mot = label.replace(/[\u2800\u2002\u2004\u2006]/g, "");
      return MOTS[mot]! + [...label].reduce((n, c) => n + (ESPACE[c] ?? 0), 0);
    };
    const larges = memeLargeur(Object.keys(MOTS).map((m) => bouton("gris", m, m))).map(large);
    expect(Math.max(...larges) - Math.min(...larges)).toBeLessThan(2);
    // Trop proches pour un espace de chaque côté : tous s'élargissent, aucun ne reste à part.
    for (const b of memeLargeur(["Rejoindre", "Questions", "Tricheurs"].map((m) => bouton("gris", m, m)))) expect(String(b["label"])).toMatch(/^\u2800.*\u2800$/);
    // Cinq boutons n'ont pas la place de s'élargir : le plus long reste tel quel.
    expect(memeLargeur(["Rejoindre", "Questions", "Tricheurs", "Autre", "Aide"].map((m) => bouton("gris", m, m)))[0]!["label"]).toBe("Rejoindre");
  });

  it("élargit les boutons courts, jamais le plus long, et range par cinq", async () => {
    const [court, long] = memeLargeur([bouton("vert", "Oui", "a"), bouton("gris", "Me prévenir", "b")]);
    expect(long!["label"]).toBe("Me prévenir");
    expect(String(court!["label"])).toMatch(/^\u2800.*Oui.*\u2800$/);
    const m = await composer({ blocs: [{ boutons: Array.from({ length: 8 }, (_, i) => bouton("gris", `B${i}`, `b${i}`)) }] }, banc(rien).deps);
    expect((m.body["components"] as { components: unknown[] }[]).map((r) => r.components.length)).toEqual([5, 3]);
  });
});

describe("un clic", () => {
  it("se relit : qui, où, ce qui est écrit", () => {
    const c = lireLeClic(clic(numero(9), "x:nom", { nom: "Zo\u202eé", champs: { nom: "Team", places: ["4"] }, droits: 8n }));
    expect(c).toMatchObject({ id: "x:nom", joueur: numero(9), nom: "Zoé", guilde: SERVEUR, droits: 8n, champs: { nom: "Team", places: ["4"] } });
    expect(lireLeClic(clic(numero(9), "x", { enPrive: true }))).toMatchObject({ guilde: null, roles: [] });
    expect(lireLeClic({ ...clic("toto", "x") })).toBeNull();
  });

  it("répond d'abord « en cours », puis la page ; une panne le dit sans rien casser", async () => {
    const b = banc(rien);
    const c = lireLeClic(clic(numero(9), "x:y"))!;
    const r = repondre(c, "seul", async () => ({ blocs: [{ texte: "Voilà." }] }), b.deps);
    expect(await r.json()).toMatchObject({ type: 5, data: { flags: 64 } });
    await b.fini();
    expect(b.derniere()).toContain("Voilà.");
    repondre(c, "seul", async () => Promise.reject(new Error("aïe")), b.deps);
    await b.fini();
    expect(b.derniere()).toContain("rien n'a changé");
    const avant = b.reponses.length;
    repondre(c, "place", async () => null, b.deps);
    await b.fini();
    expect(b.reponses.length).toBe(avant);
  });
});

describe("les panneaux et les Gaulois, sur un vrai Postgres", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await baseDeTest();
  }, 60_000);

  it("un panneau se remet à jour là où il est, et ne se double jamais", async () => {
    const b = banc(rpcDe(db));
    const page = { blocs: [{ texte: "Panneau" }] };
    expect(await poserPanneau("roles", numero(10), page, b.deps)).toBe(true);
    expect(await poserPanneau("roles", numero(10), page, b.deps)).toBe(true);
    // À chaque pose, il regarde s'il y a un autre panneau du même genre.
    expect(b.appels.map((a) => a.methode)).toEqual(["POST", "GET", "PATCH"]);
    expect(await poserPanneau("roles", numero(11), page, b.deps)).toBe(true);
    expect(b.appels.slice(3).map((a) => `${a.methode} ${a.chemin.split("/")[2]}`)).toEqual([`POST ${numero(11)}`, `DELETE ${numero(10)}`, `GET ${numero(11)}`]);
  });

  it("un message effacé se dit « parti »", async () => {
    const b = banc(rien, { discord: () => ({ status: 404 }) });
    expect(await modifier(numero(1), numero(2), { blocs: [{ texte: "a" }] }, b.deps)).toBe("parti");
  });

  it("donne le Gaulois de qui en a un, et rien pour les autres", async () => {
    const [avec, sans, puni] = [await nouveauMembre(db), await nouveauMembre(db, { gaulois: false }), await nouveauMembre(db)];
    await db.query("update public.profiles set status = 'suspended' where user_id = $1", [puni]);
    const ids = await Promise.all([avec, sans, puni].map((u) => discordDe(db, u)));
    const r = await rpcDe(db)("discord_gaulois_de", { p_discord_ids: ids });
    expect(Object.keys(r!["gaulois"] as object)).toEqual([ids[0]]);
    expect(await rpcDe(db)("discord_gaulois_de", { p_discord_ids: ["toto"] })).toEqual({ ok: false, error: "invalid_request" });
    expect((await gauloisDe(ids, banc(rpcDe(db)).deps)).size).toBeLessThanOrEqual(1);
  });

  it("rien de tout cela n'est ouvert au site", async () => {
    const r = await db.query<{ n: number }>("select count(*)::int as n from unnest(array['discord_gaulois_de(text[])', 'salons_panneau(text)', 'salons_panneau_noter(text, text, text)']) f, unnest(array['anon', 'authenticated']) q where has_function_privilege(q, ('public.' || f)::regprocedure, 'execute')");
    expect(r.rows[0]!.n).toBe(0);
  });
});

describe("les lieux et le réveil, sur un vrai Postgres", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await baseDeTest();
  }, 60_000);

  it("garde les salons par leur rôle, et refuse ce qui n'en est pas", async () => {
    const rpc = rpcDe(db);
    expect(await rpc("salons_lieux_noter", { p_lieux: { general: numero(1), rapport: numero(2) } })).toEqual({ ok: true });
    expect(await rpc("salons_lieux_noter", { p_lieux: { general: numero(3) } })).toEqual({ ok: true });
    expect(await rpc("salons_lieux_noter", { p_lieux: { general: "toto" } })).toMatchObject({ ok: false });
    expect(await lireLesLieux(banc(rpc).deps)).toEqual({ general: numero(3) });
    expect(await rpc("salons_lieux_noter", { p_lieux: {} })).toEqual({ ok: true });
    expect(await lireLesLieux(banc(rpc).deps)).toEqual({});
  });

  it("un seul passage par minute, et seule l'adresse de la fonction se garde", async () => {
    const rpc = rpcDe(db);
    const url = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/code-discord/salons/tic";
    const p_jeton = (await db.query<{ jeton: string }>("select jeton from internal.salons_reveil")).rows[0]!.jeton;
    // Sans le jeton de la base, rien n'avance, et le vrai réveil garde son tour.
    for (const faux of ["", "toto"]) expect(await rpc("salons_tic_prendre", { p_reveil: null, p_jeton: faux })).toMatchObject({ prendre: false });
    expect(await rpc("salons_tic_prendre", { p_reveil: "https://ailleurs.example/salons/tic", p_jeton })).toMatchObject({ prendre: true });
    expect((await db.query<{ url: string | null }>("select url from internal.salons_reveil")).rows[0]!.url).toBeNull();
    expect(await rpc("salons_tic_prendre", { p_reveil: url, p_jeton })).toMatchObject({ prendre: false });
    expect((await db.query<{ url: string | null }>("select url from internal.salons_reveil")).rows[0]!.url).toBe(url);
    await db.query("select internal.salons_reveiller()");
  });
});
