/** Qui est en vocal : la passerelle (fausse prise), le relevé, la porte `vocaux/tic`, puis le serveur sur le banc PGlite. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { lirePasserelle, releveDesVocaux, RESTE_MIN, vocauxTic, type Prise } from "../../supabase/functions/code-discord/vocaux";
import type { Deps } from "../../supabase/functions/code-discord/index";
import { lireVocaux, nombreEnVocal } from "../../src/lib/vocaux";
import { baseDeTest, discordDe, nouveauMembre } from "./banc-pglite";

const G = "1350905494600024094";
const [CAT, V1, V2, PRIVE, AFK] = ["100000000000000001", "100000000000000002", "100000000000000003", "100000000000000004", "100000000000000005"];
const [ANNE, BOB, ROBOT, CHEF] = ["200000000000000001", "200000000000000002", "200000000000000003", "200000000000000004"];
const VOIR_ET_ENTRER = String((1n << 10n) | (1n << 20n));
const membre = (id: string, nom: string, o: object = {}, bot = false) => ({ user: { id, username: nom, global_name: null, bot }, ...o });
const guilde = (o: object = {}) => ({
  id: G,
  afk_channel_id: AFK,
  roles: [{ id: G, permissions: VOIR_ET_ENTRER }],
  channels: [
    { id: V2, type: 2, name: "Vocal 2", position: 2, parent_id: CAT, user_limit: 25 },
    { id: V1, type: 2, name: "Vocal 1", position: 1, parent_id: CAT, user_limit: 0 },
    { id: AFK, type: 2, name: "afk", position: 9, parent_id: CAT },
    { id: PRIVE, type: 2, name: "Conseil secret", position: 0, permission_overwrites: [{ id: G, type: 0, allow: "0", deny: String(1n << 10n) }] },
    { id: CAT, type: 4, name: "Vocal", position: 3 },
    { id: "100000000000000009", type: 0, name: "général", position: 0 },
  ],
  members: [membre(ANNE, "anne", { nick: "[GAL] Anne\u202e" }), membre(BOB, "bob"), membre(ROBOT, "musique", {}, true), membre(CHEF, "chef")],
  voice_states: [
    { user_id: BOB, channel_id: V2, self_stream: true },
    { user_id: ANNE, channel_id: V2 },
    { user_id: ROBOT, channel_id: V2 },
    { user_id: CHEF, channel_id: PRIVE },
  ],
  ...o,
});

describe("le relevé", () => {
  it("garde les salons ouverts à tous, dans l'ordre de Discord, et ceux qui y sont, sans les robots", () => {
    expect(releveDesVocaux(guilde(), G)).toEqual([
      { id: V1, nom: "Vocal 1", places: 0, afk: false, membres: [] },
      { id: V2, nom: "Vocal 2", places: 25, afk: false, membres: [{ discord: ANNE, nom: "[GAL] Anne", direct: false }, { discord: BOB, nom: "bob", direct: true }] },
      { id: AFK, nom: "afk", places: 0, afk: true, membres: [] },
    ]);
  });
  it("ne montre jamais un salon privé ni qui y est", () => {
    const dit = JSON.stringify(releveDesVocaux(guilde(), G));
    for (const mot of ["secret", "chef", CHEF]) expect(dit).not.toContain(mot);
  });
  it("ne coupe pas un émoji en deux dans un nom trop long", () => {
    const long = guilde({ channels: [{ id: V1, type: 2, name: "a".repeat(99) + "🔊🔊" }] });
    expect(releveDesVocaux(long, G)![0]!.nom).toBe("a".repeat(99) + "🔊");
  });
  it("illisible : null, jamais « personne »", () => {
    expect(releveDesVocaux(guilde({ voice_states: undefined }), G)).toBeNull();
    expect(releveDesVocaux(guilde({ roles: [] }), G)).toBeNull();
  });
});

function faussePrise() {
  const envoye: string[] = [];
  const prise: Prise & { ferme: boolean } = { onmessage: null, onclose: null, onerror: null, ferme: false, send: (d) => void envoye.push(d), close() { this.ferme = true; } };
  return { prise, envoye, recoit: (m: unknown) => prise.onmessage?.({ data: JSON.stringify(m) }) };
}
describe("la passerelle", () => {
  it("se présente une fois, invisible, avec deux intentions, attend le bon serveur et repart", async () => {
    const f = faussePrise();
    const lu = lirePasserelle("jeton", G, () => f.prise, () => undefined);
    f.recoit({ op: 10, d: { heartbeat_interval: 41250 } });
    f.recoit({ op: 10, d: {} });
    expect(f.envoye).toHaveLength(1);
    expect(JSON.parse(f.envoye[0]!)).toMatchObject({ op: 2, d: { token: "jeton", intents: 129, presence: { status: "invisible" } } });
    f.recoit({ op: 0, t: "GUILD_CREATE", d: { id: "999999999999999999" } });
    f.recoit({ op: 0, t: "GUILD_CREATE", d: guilde() });
    expect((await lu)?.["id"]).toBe(G);
    expect(f.prise.ferme).toBe(true);
  });
  it("jeton refusé, présentation refusée ou silence : null, sans jamais écrire le jeton", async () => {
    const dits: string[] = [];
    const f = faussePrise();
    const a = lirePasserelle("jeton-secret", G, () => f.prise, (m) => dits.push(m));
    f.prise.onclose?.({ code: 4004 });
    expect(await a).toBeNull();
    const g = faussePrise();
    const b = lirePasserelle("jeton-secret", G, () => g.prise, (m) => dits.push(m));
    g.recoit({ op: 9, d: false });
    expect(await b).toBeNull();
    expect(await lirePasserelle("jeton-secret", G, () => faussePrise().prise, (m) => dits.push(m), 5)).toBeNull();
    expect(dits).toHaveLength(3);
    expect(dits.join()).not.toContain("jeton-secret");
  });
});

function deps(o: { prendre?: boolean; reste?: number | null } = {}) {
  const rpc = vi.fn<(nom: string, args: unknown) => Promise<unknown>>((nom) => Promise.resolve(nom === "vocaux_prendre" ? { ok: true, prendre: o.prendre ?? true } : { ok: true }));
  const passerelle = vi.fn(() => Promise.resolve(guilde() as Record<string, unknown>));
  const discord = vi.fn((_m: string, chemin: string) =>
    Promise.resolve({ status: 200, body: chemin === "/gateway/bot" ? { session_start_limit: o.reste === null ? {} : { remaining: o.reste ?? 900 } } : { approximate_presence_count: 265 } }),
  );
  return { rpc, passerelle, d: { guildId: G, projectUrl: "https://abcdefghijklmnopqrst.supabase.co", rpc, passerelle, discord, log: () => undefined } as unknown as Deps };
}
describe("la porte vocaux/tic", () => {
  it("relève et note", async () => {
    const { rpc, d } = deps();
    expect(await (await vocauxTic(d)).json()).toEqual({ ok: true, releve: true });
    expect(rpc.mock.calls[1]).toMatchObject(["vocaux_noter", { p_en_ligne: 265 }]);
  });
  it("ne se présente pas à Discord quand la base ne le demande pas, ni près de la limite du jour, ni sans la connaître", async () => {
    for (const o of [{ prendre: false }, { reste: RESTE_MIN - 1 }, { reste: null }]) {
      const { passerelle, d } = deps(o);
      await vocauxTic(d);
      expect(passerelle).not.toHaveBeenCalled();
    }
  });
});

describe("le serveur", () => {
  type R = Record<string, unknown>;
  const TIC = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/code-discord/vocaux/tic";
  let db: PGlite;
  const appel = async (requete: string, params: unknown[] = []): Promise<R> => (await db.query<{ r: R }>(`select ${requete} as r`, params)).rows[0]!.r;
  const reveils = async () => Number((await db.query<{ n: string }>("select count(*) as n from net.appels")).rows[0]!.n);
  const vieillir = (minutes: number) =>
    db.query("update internal.vocaux set pris_le = pris_le - make_interval(mins => $1), releve_le = releve_le - make_interval(mins => $1), demande_le = demande_le - make_interval(mins => $1) where id", [minutes]);
  beforeAll(async () => {
    db = await baseDeTest();
    await db.exec(`create table net.appels (url text);
      create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.appels values (url) returning 1::bigint $$;`);
  }, 300_000);

  it("suit un relevé, de la première visite à l'oubli", async () => {
    expect(await appel("public.get_vocaux()")).toMatchObject({ ok: true, salons: null, bientot: false });
    // Une adresse étrangère ne se garde pas ; deux appels ensemble ne font qu'un relevé.
    expect(await appel("public.vocaux_prendre('https://ailleurs.example/vocaux/tic')")).toEqual({ ok: true, prendre: true });
    expect((await db.query<{ url: string | null }>("select url from internal.vocaux")).rows[0]!.url).toBeNull();
    expect(await appel("public.vocaux_prendre($1)", [TIC])).toEqual({ ok: true, prendre: false });
    // Un toutes les deux minutes de l'horloge : le réveil qui arrive une seconde trop tôt ne perd pas son tour.
    // Dans une transaction, `now()` ne bouge pas : la minute ne change pas entre les deux lignes.
    const pris = (secondes: number): Promise<boolean> =>
      db.transaction(async (t) => {
        await t.query("update internal.vocaux set pris_le = date_trunc('minute', now()) - make_interval(secs => $1) where id", [secondes]);
        return (await t.query<{ p: boolean }>("select (public.vocaux_prendre($1) ->> 'prendre')::boolean as p", [TIC])).rows[0]!.p;
      });
    expect([await pris(1), await pris(60), await pris(61)]).toEqual([false, false, true]);

    const [valide, attente] = [await nouveauMembre(db), await nouveauMembre(db, { valide: false })];
    const [dv, da] = [await discordDe(db, valide), await discordDe(db, attente)];
    const salons = [{ id: V2, nom: "Vocal 2", places: 25, afk: false, membres: [{ discord: dv, nom: "Anne", direct: true }, { discord: da, nom: "Bob", direct: false }, { discord: CHEF, nom: "Inconnu", direct: false }] }, { id: AFK, nom: "afk", places: 0, afk: true, membres: [{ discord: BOB, nom: "Dort", direct: false }] }];
    expect(await appel("public.vocaux_noter($1::jsonb, 265)", [JSON.stringify(salons)])).toEqual({ ok: true });
    const lu = await appel("public.get_vocaux()");
    const noms = (lu["salons"] as { membres: R[] }[])[0]!.membres;
    expect(noms.map((m) => [m["nom"], m["direct"], m["tenue"] !== null])).toEqual([["Anne", true, true], ["Bob", false, false], ["Inconnu", false, false]]);
    for (const id of [dv, da, CHEF]) expect(JSON.stringify(lu)).not.toContain(id);
    expect((await db.query<{ s: string }>("select salons::text as s from internal.vocaux")).rows[0]!.s).not.toContain(dv);
    const vocaux = lireVocaux(lu)!.vocaux!;
    expect([nombreEnVocal(vocaux), vocaux.enLigne, vocaux.salons[0]!.membres[1]!.tenue]).toEqual([3, 265, null]);

    // Frais : aucun réveil. Trois minutes : un seul pour deux visites. Onze : plus rien à montrer, pseudos effacés.
    expect(await reveils()).toBe(0);
    await vieillir(3);
    expect(await appel("public.get_vocaux()")).toMatchObject({ bientot: true, il_y_a: 180 });
    expect(await appel("public.get_vocaux()")).toMatchObject({ bientot: true });
    expect(await reveils()).toBe(1);
    await vieillir(8);
    expect(lireVocaux(await appel("public.get_vocaux()"))).toEqual({ vocaux: null, bientot: true });
    expect((await db.query("select 1 from internal.vocaux where salons is null")).rows).toHaveLength(1);
  });

  it("refuse un relevé vide de sens, et n'ouvre aux visiteurs que la lecture", async () => {
    expect(await appel("public.vocaux_noter(null, null)")).toEqual({ ok: false, error: "invalid_request" });
    const droit = async (role: string, f: string) => (await db.query<{ d: boolean }>("select has_function_privilege($1, $2, 'execute') as d", [role, f])).rows[0]!.d;
    for (const role of ["anon", "authenticated"]) {
      expect(await droit(role, "public.get_vocaux()")).toBe(true);
      expect(await droit(role, "public.vocaux_prendre(text)")).toBe(false);
      expect(await droit(role, "public.vocaux_noter(jsonb, integer)")).toBe(false);
    }
  });
});
