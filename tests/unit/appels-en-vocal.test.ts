/**
 * L'appel en vocal (migration 20261129009000_appels_en_vocal, 29 novembre 2026) sur le banc PGlite de toutes les
 * migrations du dépôt : les vraies fonctions jouées par des membres d'essai, avec un salon Discord branché et pg_net
 * remplacé par un carnet des envois. On vérifie la liste des vocaux, le refus de tout ce qui n'en est pas (« Créer ton
 * vocal », un lien de salon), le message « Rejoignez <@membre> en <#vocal> ! », la mention du seul rôle, le ping au choix,
 * l'attente d'une minute, et le fichier à coller, collé deux fois après toutes les autres migrations.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-appels-en-vocal";
import { baseDeTest, commeMembre, discordDe, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const ROLE = "1400000000000000001";
const VOCAL_1 = "1351596223336812604";
const VOCAL_DUO = "1549467106356105346";
const CREER_TON_VOCAL = "1351598826191847599";

type Reponse = { ok: boolean; error?: string; discord?: boolean; ping?: string | null };
type Appels = { ok: boolean; vocaux: { id: string; nom: string }[]; calls: { name: string; game: string | null; vocal: { id: string; nom: string } | null; mine: boolean; ping: boolean }[] };
type Envoi = { body: { content: string; allowed_mentions: { parse: string[]; roles?: string[] } } };

let db: PGlite;

beforeAll(async () => {
  db = await baseDeTest();
  await db.exec(`
    -- Le carnet des envois : chaque message que le serveur poste sur Discord, avec un numéro de demande.
    create table public.t_envois (id bigserial primary key, url text, body jsonb);
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
    returns bigint language sql as $$ insert into public.t_envois (url, body) values (url, body) returning id $$;
    insert into internal.discord_calls (id, webhook_url, role_id) values (true, 'https://discord.com/api/webhooks/123456789012345678/${"a".repeat(40)}', '${ROLE}');
  `);
}, LONG);
afterAll(async () => db?.close());

const appeler = (uid: string, vocal: string, ping = false): Promise<Reponse> => commeMembre<Reponse>(db, uid, "select public.save_lobby_call($1, $2) as r", [vocal, ping]);
const lire = (uid: string): Promise<Appels> => commeMembre<Appels>(db, uid, "select public.get_lobby_calls() as r");
const dernierEnvoi = async (): Promise<Envoi> => (await db.query<Envoi>("select body from public.t_envois order by id desc limit 1")).rows[0]!;
const envois = async (): Promise<number> => (await db.query<{ n: number }>("select count(*)::int as n from public.t_envois")).rows[0]!.n;

describe("l'appel en vocal, sur le serveur", () => {
  it("donne les sept vocaux du clan, dans l'ordre de Discord, sans « Créer ton vocal »", async () => {
    const membre = await nouveauMembre(db);
    const r = await lire(membre);
    expect(r.ok).toBe(true);
    expect(r.vocaux.map((v) => v.nom)).toEqual(["Vocal EVENT", "Vocal 1", "Vocal 2", "Vocal 3", "Vocal Duo", "Vocal Trio", "Vocal Quatuor"]);
    expect(r.vocaux.map((v) => v.id)).not.toContain(CREER_TON_VOCAL);
  }, LONG);

  it("refuse ce qui n'est pas un vocal de la liste, dont un lien de salon, et l'ancienne façon d'appeler", async () => {
    const membre = await nouveauMembre(db);
    for (const vocal of [CREER_TON_VOCAL, "https://openfront.io/game/cA4qqR72uf", "cA4qqR72uf", "", "Vocal 1"]) {
      expect((await appeler(membre, vocal)).error, vocal).toBe("invalid_vocal");
    }
    const ancienne = await db.query<{ p: string | null }>("select to_regprocedure('public.save_lobby_call(text,text,boolean)')::text as p");
    expect(ancienne.rows[0]!.p).toBeNull();
    expect((await lire(membre)).calls.filter((c) => c.mine)).toEqual([]);
  }, LONG);

  it("ne laisse appeler qu'un membre validé", async () => {
    const enAttente = await nouveauMembre(db, { valide: false });
    expect((await appeler(enAttente, VOCAL_1)).ok).toBe(false);
  }, LONG);

  it("poste « Rejoignez <@membre> en <#vocal> ! », sans notifier personne quand le ping n'est pas demandé", async () => {
    const membre = await nouveauMembre(db);
    const r = await appeler(membre, VOCAL_1);
    expect(r).toMatchObject({ ok: true, discord: true, ping: null });
    const envoi = await dernierEnvoi();
    const [ligne, fin] = envoi.body.content.split("\n");
    expect(ligne).toBe(`Rejoignez <@${await discordDe(db, membre)}> en <#${VOCAL_1}> !`);
    expect(fin).toMatch(/^Appel valable jusqu'à <t:\d+:t> \(<t:\d+:R>\)\.$/);
    expect(envoi.body.allowed_mentions).toEqual({ parse: [] });
    // Les autres membres voient l'appel et son vocal, sans lien de salon.
    const autre = await nouveauMembre(db);
    const lu = (await lire(autre)).calls.find((c) => !c.mine && c.vocal?.id === VOCAL_1);
    expect(lu).toMatchObject({ game: null, vocal: { id: VOCAL_1, nom: "Vocal 1" }, ping: false });
  }, LONG);

  it("mentionne le rôle quand le ping est demandé, et lui seul : le membre nommé n'est pas notifié", async () => {
    const membre = await nouveauMembre(db);
    const r = await appeler(membre, VOCAL_DUO, true);
    expect(r).toMatchObject({ ok: true, discord: true, ping: "sent" });
    const envoi = await dernierEnvoi();
    expect(envoi.body.content.startsWith(`<@&${ROLE}> Rejoignez <@${await discordDe(db, membre)}> en <#${VOCAL_DUO}> !`)).toBe(true);
    expect(envoi.body.allowed_mentions).toEqual({ parse: [], roles: [ROLE] });
    expect((await lire(membre)).calls.find((c) => c.mine)).toMatchObject({ vocal: { id: VOCAL_DUO, nom: "Vocal Duo" }, ping: true });
  }, LONG);

  it("écrit le pseudo, sans mise en forme, d'un compte dont le serveur ne connaît pas le Discord", async () => {
    const membre = await nouveauMembre(db);
    await db.query("update public.private_links set discord_id = null where user_id = $1", [membre]);
    await db.query("update public.profiles set display_name = $2 where user_id = $1", [membre, "Astu_ce*"]);
    expect((await appeler(membre, VOCAL_1)).ok).toBe(true);
    expect((await dernierEnvoi()).body.content.split("\n")[0]).toBe(`Rejoignez **Astu\\_ce\\*** en <#${VOCAL_1}> !`);
  }, LONG);

  it("ne renvoie rien pour le même vocal, et fait attendre une minute avant un autre vocal", async () => {
    const membre = await nouveauMembre(db);
    expect((await appeler(membre, VOCAL_1)).ok).toBe(true);
    const avant = await envois();
    expect((await appeler(membre, VOCAL_1)).ok).toBe(true);
    expect(await envois()).toBe(avant);
    expect((await appeler(membre, VOCAL_DUO)).error).toBe("call_too_soon");
    // Une minute plus tard, le nouvel appel remplace l'ancien.
    await db.query("update internal.lobby_calls set created_at = now() - interval '2 minutes' where user_id = $1", [membre]);
    expect((await appeler(membre, VOCAL_DUO)).ok).toBe(true);
    expect((await lire(membre)).calls.filter((c) => c.mine).map((c) => c.vocal?.nom)).toEqual(["Vocal Duo"]);
  }, LONG);

  it("garde l'appel d'avant, avec son lien : montré, pingé avec son ancien message, puis remplacé par un vocal", async () => {
    const membre = await nouveauMembre(db);
    await db.query("update internal.discord_calls set last_ping_at = now() - interval '1 hour' where id");
    await db.query("insert into internal.lobby_calls (user_id, game_id, expires_at, created_at) values ($1, 'cA4qqR72uf', now() + interval '10 minutes', now() - interval '5 minutes')", [membre]);
    const autre = await nouveauMembre(db);
    expect((await lire(autre)).calls.find((c) => c.game === "cA4qqR72uf")).toMatchObject({ vocal: null });
    expect(await commeMembre<Reponse>(db, membre, "select public.ping_lobby_call() as r")).toMatchObject({ ok: true, ping: "sent" });
    expect((await dernierEnvoi()).body.content.split("\n")[0]).toMatch(new RegExp(`^<@&${ROLE}> \\*\\*.+\\*\\* attend dans un salon : https://openfront\\.io/game/cA4qqR72uf$`));
    expect((await appeler(membre, VOCAL_1)).ok).toBe(true);
    expect((await lire(membre)).calls.filter((c) => c.mine).map((c) => [c.game, c.vocal?.id])).toEqual([[null, VOCAL_1]]);
  }, LONG);

  it("refait le message avec le ping, par le bouton, pour un appel en vocal", async () => {
    const membre = await nouveauMembre(db);
    // L'anti-spam du clan (2 minutes) : le ping d'avant est vieilli.
    await db.query("update internal.discord_calls set last_ping_at = now() - interval '1 hour' where id");
    expect((await appeler(membre, VOCAL_1)).ping).toBeNull();
    const r = await commeMembre<Reponse>(db, membre, "select public.ping_lobby_call() as r");
    expect(r).toMatchObject({ ok: true, ping: "sent" });
    expect((await dernierEnvoi()).body.content.startsWith(`<@&${ROLE}> Rejoignez <@${await discordDe(db, membre)}> en <#${VOCAL_1}> !`)).toBe(true);
  }, LONG);
});

describe("le fichier à coller", () => {
  it("s'installe après toutes les autres migrations, et collé deux fois ne change rien de plus", async () => {
    const base = await baseDeTest({ sauf: [`${NOM}.sql`] });
    try {
      const texte = texteAColler();
      for (let fois = 0; fois < 2; fois++) {
        const resultats = await base.exec(texte);
        const controle = resultats.at(-1)?.rows[0] as { controle: string } | undefined;
        expect(controle?.controle, `passage ${fois + 1}`).toBe(`${ATTENDU} (7 vocaux)`);
      }
    } finally {
      await base.close();
    }
  }, LONG);
});
