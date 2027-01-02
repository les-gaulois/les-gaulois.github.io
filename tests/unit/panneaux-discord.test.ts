import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { leRobotSalue } from "../../src/lib/arrivees-robot";
import { eventTic, soirDEvent } from "../../supabase/functions/code-discord/event";
import { oublierLesEffaces, panneauCommand, PANNEAU_OPTION, poserUnPanneau, redescendreUnPanneau, salonsTic, TACHES, tachesDeLaMinute } from "../../supabase/functions/code-discord/panneaux";
import { lireLesLieux, poserPanneau } from "../../supabase/functions/code-discord/reponses";
import { baseDeTest } from "./banc-pglite";
import { banc, clic, numero, ROBOT, rpcDe, SERVEUR, type Rpc } from "./robot-banc";

/** Les panneaux se posent seuls après /ranger, et le réveil du robot fait chaque chose à son tour : sur un vrai Postgres. */
describe("le réveil des salons", () => {
  let db: PGlite;
  let rpc: Rpc;
  let reveil: Request;
  beforeAll(async () => {
    db = await baseDeTest();
    rpc = rpcDe(db);
    const jeton = (await db.query<{ jeton: string }>("select jeton from internal.salons_reveil")).rows[0]!.jeton;
    reveil = new Request("https://exemple.test/salons/tic", { method: "POST", headers: { "x-reveil": jeton } });
  }, 60_000);
  beforeEach(async () => {
    await db.exec("delete from internal.salons_panneaux where true; delete from internal.salons_lieux where true; update internal.salons_reveil set pris_le = null where id;");
  });
  const LIEUX = { roles: numero(1), tickets: numero(2), boosters: numero(3), opl: numero(4), classement: numero(5), creer: numero(6), panel: numero(7) };

  it("sans /ranger, ne pose rien et n'écrit nulle part", async () => {
    const b = banc(rpc);
    expect(await (await salonsTic(reveil, b.deps)).json()).toEqual({ ok: true, fait: true });
    expect(b.appels.filter((a) => a.methode !== "GET")).toEqual([]);
    // Quelqu'un d'autre que la base : rien ne se passe, et le réveil garde son tour.
    await db.exec("update internal.salons_reveil set pris_le = null where id;");
    expect(await (await salonsTic(new Request("https://exemple.test/salons/tic", { method: "POST" }), b.deps)).json()).toEqual({ ok: true, fait: false });
    expect(await (await salonsTic(reveil, b.deps)).json()).toEqual({ ok: true, fait: true });
  });

  it("pose un panneau par minute, chacun chez lui, et celui qui échoue n'arrête pas les autres", async () => {
    await rpc("salons_lieux_noter", { p_lieux: LIEUX });
    // Le classement n'a pas son fichier, et aucun guichet n'est à reprendre dans « ticket ».
    const b = banc(rpc, { discord: (methode, chemin) => (methode === "GET" && /\/(channels|messages\?limit=50)$/.test(chemin) ? { status: 200, body: [] } : undefined) });
    const poses = async (): Promise<Record<string, string>> => Object.fromEntries((await db.query<{ cle: string; salon: string }>("select cle, salon from internal.salons_panneaux order by cle")).rows.map((l) => [l.cle, l.salon]));
    for (let i = 0; i < 40; i++) {
      const avant = Object.keys(await poses()).length;
      await poserUnPanneau(b.deps);
      expect(Object.keys(await poses()).length - avant).toBeLessThanOrEqual(1);
      b.avancer(60);
    }
    expect(await poses()).toEqual({ boosters: LIEUX.boosters, opl: LIEUX.opl, panel: LIEUX.panel, roles: LIEUX.roles, vocaux: LIEUX.creer });
    expect(b.appels.filter((a) => a.methode === "POST")).toHaveLength(5);
  });

  it("un passage qui vient de dessiner un panneau ne garde que les vocaux", async () => {
    await rpc("salons_lieux_noter", { p_lieux: { roles: LIEUX.roles, general: numero(20), nouveaux: numero(21) } });
    const b = banc(rpc);
    await salonsTic(reveil, b.deps);
    const lit = (): boolean => b.appels.some((a) => a.chemin.startsWith(`/channels/${numero(21)}/messages`));
    expect([b.appels.some((a) => a.methode === "POST"), lit()]).toEqual([true, false]);
    b.avancer(60);
    await db.exec("update internal.salons_reveil set pris_le = null where id;");
    await salonsTic(reveil, b.deps);
    expect(lit()).toBe(true);
  });

  it("deux tâches qui dessinent sans arrêt ne tombent jamais la même minute", () => {
    const chaqueMinute = TACHES.filter((t) => t.toutes === 1).map((t) => t.nom);
    expect(chaqueMinute).toEqual(["vocaux", "accueil"]);
    for (let m = 0; m < 10; m++) expect(tachesDeLaMinute(m).filter((t) => t.toutes >= 5).length, String(m)).toBeLessThanOrEqual(1);
    expect(tachesDeLaMinute(6).map((t) => t.nom)).toEqual(["vocaux", "accueil", "en bas"]);
    for (const t of TACHES) expect(Array.from({ length: 10 }, (_, m) => tachesDeLaMinute(m)).flat()).toContain(t);
  });

  it("efface le vieux panneau du même salon, jamais un autre message", async () => {
    const panneau = (id: number, auteur: string, bouton: string) => ({ id: numero(id), author: { id: auteur }, components: [{ type: 1, components: [{ type: 2, custom_id: bouton }] }] });
    const messages = [panneau(50, ROBOT, "roles:bascule:1"), panneau(51, numero(9), "roles:bascule:1"), panneau(52, ROBOT, "tickets:ouvrir")];
    const b = banc(rpc, { discord: (methode) => (methode === "GET" ? { status: 200, body: messages } : undefined) });
    await poserPanneau("roles", LIEUX.roles, { blocs: [{ texte: "Mes rôles" }] }, b.deps);
    expect(b.appels.filter((a) => a.methode === "DELETE").map((a) => a.chemin)).toEqual([`/channels/${LIEUX.roles}/messages/${numero(50)}`]);
  });

  it("« Ranger » remet un panneau effacé à la main, et seulement celui-là", async () => {
    await rpc("salons_lieux_noter", { p_lieux: { roles: LIEUX.roles, opl: LIEUX.opl } });
    await rpc("salons_panneau_noter", { p_cle: "roles", p_salon: LIEUX.roles, p_message: numero(50) });
    await rpc("salons_panneau_noter", { p_cle: "opl", p_salon: LIEUX.opl, p_message: numero(51) });
    const notes = async () => (await db.query<{ cle: string }>("select cle from internal.salons_panneaux order by cle")).rows.map((r) => r.cle);
    // Discord ne répond pas : rien ne s'oublie.
    for (const [status, reste] of [[500, ["opl", "roles"]], [404, ["opl"]]] as const) {
      const b = banc(rpc, { discord: (methode, chemin) => (methode !== "GET" ? undefined : { status: chemin.endsWith(numero(50)) ? status : 200, body: chemin.includes("?limit=") ? [] : {} }) });
      await oublierLesEffaces(b.deps);
      expect(await notes()).toEqual(reste);
      expect(b.appels.filter((a) => a.methode !== "GET")).toEqual([]);
      expect(await poserUnPanneau(b.deps)).toBe(status === 404);
    }
    expect(await notes()).toEqual(["opl", "roles"]);
    const droits = await db.query<{ n: number }>("select count(*)::int as n from unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'public.salons_panneau_oublier(text, text)', 'execute')");
    expect(droits.rows[0]!.n).toBe(0);
  });

  describe("un panneau que d'autres messages cachent", () => {
    const T = 1_800_000_000;
    /** Un numéro de message, `age` secondes avant T. */
    const il = (age: number): string => String((BigInt((T - age) * 1000) - 1_420_070_400_000n) << 22n);
    const faire = async (recents: Record<string, unknown>[], o: { efface?: boolean; cle?: "boosters" | "classement"; note?: boolean; lieux?: Record<string, string> } = {}) => {
      const cle = o.cle ?? "boosters";
      await rpc("salons_lieux_noter", { p_lieux: o.lieux ?? LIEUX });
      await rpc("salons_panneau_noter", { p_cle: cle, p_salon: LIEUX[cle], p_message: il(3600) });
      const sans: Rpc = async (nom, args) => (nom === "salons_panneau_noter" && o.note === false ? null : rpc(nom, args));
      const b = banc(sans, {
        maintenant: T,
        discord: (methode, chemin) => (methode !== "GET" ? undefined : chemin.includes("?limit=") ? { status: 200, body: recents } : { status: o.efface ? 404 : 200, body: {} }),
      });
      await redescendreUnPanneau(b.deps);
      const pose = (await db.query<{ message: string }>("select message from internal.salons_panneaux where cle = $1", [cle])).rows[0]!.message;
      return { pose, faits: b.appels.filter((a) => a.methode !== "GET").map((a) => [a.methode, a.chemin]), envoi: b.appels.find((a) => a.methode === "POST") };
    };
    const achat = { id: il(20), webhook_id: numero(70), author: { id: numero(70), bot: true } };

    it("redescend sous un achat, sans notifier, et l'ancien s'efface après", async () => {
      const r = await faire([achat]);
      expect(r.faits).toEqual([["POST", `/channels/${LIEUX.boosters}/messages`], ["DELETE", `/channels/${LIEUX.boosters}/messages/${il(3600)}`]]);
      expect(Number(r.envoi!.body["flags"]) & 4096).toBe(4096);
      expect(JSON.stringify(r.envoi!.body)).toContain("Me prévenir");
      expect(r.pose).not.toBe(il(3600));
    });
    it("ne bouge pas s'il est déjà en bas, ni quand quelqu'un vient d'écrire", async () => {
      const joueur = (age: number) => ({ id: il(age), author: { id: numero(9) } });
      // Un achat après une phrase ne fait pas oublier la phrase.
      for (const recents of [[{ id: il(3600), author: { id: ROBOT, bot: true } }], [{ id: il(7200), author: { id: numero(70), bot: true } }], [joueur(60)], [achat, joueur(60)], []]) expect((await faire(recents)).faits).toEqual([]);
      expect((await faire([joueur(700)])).faits).toHaveLength(2);
    });
    it("effacé à la main, il ne revient pas ; et le classement, où personne n'écrit, n'est pas regardé", async () => {
      expect((await faire([achat], { efface: true })).faits).toEqual([]);
      await db.exec("delete from internal.salons_panneaux where true;");
      expect((await faire([achat], { cle: "classement" })).faits).toEqual([]);
    });
    it("après « Tout remettre », ou si /ranger l'attend ailleurs, il reste où il est", async () => {
      for (const lieux of [{}, { ...LIEUX, boosters: numero(8) }]) expect((await faire([achat], { lieux })).faits).toEqual([]);
    });
    it("si la base ne le note pas, c'est le neuf qui s'en va, jamais l'ancien", async () => {
      const r = await faire([achat], { note: false });
      expect(r.faits.map(([m]) => m)).toEqual(["POST", "DELETE"]);
      expect(r.faits[1]![1]).not.toContain(il(3600));
      expect(r.pose).toBe(il(3600));
    });
    it("un panneau resté en double, parce que Discord n'avait pas répondu, s'efface au passage suivant", async () => {
      const double = { id: il(300), author: { id: ROBOT, bot: true }, components: [{ type: 1, components: [{ type: 2, custom_id: "boosters:ouvrir" }] }] };
      const r = await faire([achat, double]);
      expect(r.faits.map(([m, chemin]) => [m, chemin!.split("/").at(-1)])).toEqual([["POST", "messages"], ["DELETE", il(3600)], ["DELETE", il(300)]]);
    });
    it("le panel redescend avec ses vrais nombres", async () => {
      await rpc("salons_lieux_noter", { p_lieux: LIEUX });
      await rpc("salons_panneau_noter", { p_cle: "panel", p_salon: LIEUX.panel, p_message: il(3600) });
      const b = banc(rpc, { maintenant: T, discord: (methode, chemin) => (methode !== "GET" ? undefined : { status: 200, body: chemin.includes("?limit=") ? [achat] : chemin.endsWith("/channels") ? [] : {} }) });
      await redescendreUnPanneau(b.deps);
      expect(b.appels.filter((a) => a.methode !== "GET").map((a) => a.methode)).toEqual(["POST", "DELETE"]);
      expect(JSON.stringify(b.appels.find((a) => a.methode === "POST")!.body)).toContain("panel:demande");
    });
  });

  describe("/panneau", () => {
    const taper = (lequel: string, droits: bigint, app = 8n) => ({ ...clic(numero(9), "", { droits, salon: numero(30) }), type: 2, app_permissions: String(app), data: { name: "panneau", options: [{ name: PANNEAU_OPTION, value: lequel }] } });
    it("le pose où on la tape, et il y habite désormais", async () => {
      await rpc("salons_lieux_noter", { p_lieux: { ...LIEUX, general: numero(20) } });
      const b = banc(rpc);
      expect(await panneauCommand(taper("opl", 32n), b.maintenant(), b.deps).json()).toMatchObject({ type: 5, data: { flags: 64 } });
      await b.fini();
      expect(b.derniere()).toContain("Le panneau est posé.");
      expect(await lireLesLieux(b.deps)).toEqual({ ...LIEUX, general: numero(20), opl: numero(30) });
    });
    it("refuse qui ne gère pas le serveur, un panneau inconnu, et dit ce qui manque au robot", async () => {
      const b = banc(rpc);
      const dit = async (i: Record<string, unknown>): Promise<string> => JSON.stringify(await panneauCommand(i, b.maintenant(), b.deps).json());
      expect(await dit(taper("opl", 0n))).toContain("gérer le serveur");
      expect(await dit(taper("toString", 32n))).toContain("Choisis un panneau");
      expect(await dit(taper("opl", 32n, 1n << 10n))).toContain("Joindre des fichiers");
      await b.fini();
      expect(b.appels).toEqual([]);
    });
  });
});

describe("« Vocal EVENT », les soirs d'événement", () => {
  const EVENT = numero(40);
  const T = 1_800_000_000;
  const prevu = (dans: number, plus = {}) => ({ id: numero(41), channel_id: EVENT, status: 1, scheduled_start_time: new Date((T + dans) * 1000).toISOString(), ...plus });

  it("commence une heure avant, et finit avec lui", () => {
    const soir = (e: unknown[]): boolean => soirDEvent(e, EVENT, T);
    expect([soir([prevu(3500)]), soir([prevu(3700)]), soir([prevu(-7200)]), soir([prevu(-4 * 3600)])]).toEqual([true, false, true, false]);
    expect([soir([prevu(-9 * 3600, { status: 2 })]), soir([prevu(-60, { status: 3 })]), soir([prevu(60, { channel_id: numero(1) })]), soir([])]).toEqual([true, false, false, false]);
  });

  it("ne change que le droit de voir de tout le monde, et seulement quand il le faut", async () => {
    const faire = async (evenements: unknown, deny: bigint) => {
      const salon = { id: EVENT, permission_overwrites: [{ id: SERVEUR, type: 0, allow: "0", deny: String(deny) }, { id: numero(8), type: 0, allow: "1024", deny: "0" }] };
      const b = banc(async () => ({ ok: true, lieux: { event: EVENT } }), {
        maintenant: T,
        discord: (methode, chemin) => (methode !== "GET" ? undefined : chemin.endsWith("/scheduled-events") ? { status: evenements === null ? 500 : 200, body: evenements } : { status: 200, body: salon }),
      });
      await eventTic(b.deps);
      return b.appels.filter((a) => a.methode !== "GET").map((a) => [a.chemin, a.body]);
    };
    const ici = `/channels/${EVENT}/permissions/${SERVEUR}`;
    // 1 024 : voir le salon ; 2 048 : y écrire, à laisser tel quel.
    expect(await faire([prevu(60)], 3072n)).toEqual([[ici, { type: 0, allow: "0", deny: "2048" }]]);
    expect(await faire([], 2048n)).toEqual([[ici, { type: 0, allow: "0", deny: "3072" }]]);
    expect(await faire([prevu(60)], 2048n)).toEqual([]);
    expect(await faire([], 3072n)).toEqual([]);
    expect(await faire(null, 2048n)).toEqual([]);
  });
});

it("l'ancien salut du salon général se tait dès que le robot salue, et reprend sans réponse", async () => {
  const rend = (body: unknown, status = 200): typeof fetch => async () => new Response(JSON.stringify(body), { status });
  const salue = (f: typeof fetch, key = "cle"): Promise<boolean> => leRobotSalue("https://exemple.test/", key, f);
  expect(await salue(rend({ ok: true, lieux: { general: numero(1), nouveaux: numero(2) } }))).toBe(true);
  expect(await salue(rend({ ok: true, lieux: {} }))).toBe(false);
  expect(await salue(rend({ message: "absente" }, 404))).toBe(false);
  expect(await salue(async () => Promise.reject(new Error("panne")))).toBe(false);
  expect(await salue(rend({ ok: true, lieux: { general: numero(1), nouveaux: numero(2) } }), "")).toBe(false);
});
