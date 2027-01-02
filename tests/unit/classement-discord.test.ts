import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { classementPublie, coupure } from "../../src/lib/classement-discord";
import type { StoredMemberResult, StoredMembers } from "../../src/lib/schemas";
import { mondayOf, parisParts, parisStartOf } from "../../src/lib/time";
import { animer } from "../../supabase/functions/code-discord/atelier/gif";
import { lirePaysage } from "../../supabase/functions/code-discord/atelier/paysage";
import { classementInteraction, classementTic, enPoints, pageDuClassement, parseClassement, poserClassement, PREFIXE, ranger, type Classement, type ClassementDeps } from "../../supabase/functions/code-discord/classement";
import { TENUE_DE_DEPART } from "../../supabase/functions/code-discord/gaulois";
import { lireLeClic, type Loose } from "../../supabase/functions/code-discord/reponses";
import { baseDeTest } from "./banc-pglite";
import { banc, clic, numero, rpcDe, type Rpc } from "./robot-banc";

const empreinte = (id: string): string => createHash("sha256").update(id).digest("hex");
const membre = (publicId: string | null, username: string | null, parties = 1): StoredMembers["members"][number] => ({ role: "member", joinedAt: "2026-05-01T00:00:00.000Z", publicId, username, team: { wins: parties, losses: 0 } });
const entree = (games: StoredMemberResult["games"], plus: Partial<StoredMemberResult> = {}): StoredMemberResult => ({ seen: games.length, readAt: "2027-01-02T05:00:00.000Z", older: null, games, ...plus });

describe("ce que le site publie", () => {
  const sessions = new Map([["a", { score: 1.81 }], ["b", { score: 0.1 }], ["c", { score: 0.2 }], ["d", { score: -4 }], ["e", { score: 50 }]]);
  const membres: StoredMembers = { fetchedAt: "2027-01-02T05:54:00.000Z", total: 4, members: [membre("idZoe", "Zoé", 5), membre("idAbe", "Abe", 1), membre(null, null, 9), membre("idNeuf", "Neuf", 0)] };
  const resultats = {
    idZoe: entree([["e", "2027-01-01T00:30:00.000Z", 1], ["d", "2026-12-20T10:00:00.000Z", 0], ["c", "2026-12-31T22:59:59.999Z", 1], ["b", "2026-11-02T10:00:00.000Z", 1], ["a", "2026-04-10T08:00:00.000Z", 1]]),
    idAbe: entree([["b", "2026-11-02T10:00:00.000Z", 1]], { older: "suite" }),
  };
  const o = { membres, resultats, sessions, coveredUntil: "2027-01-02T09:00:00.000Z" };

  it("coupe au premier du mois de la veille, à Paris", () => {
    expect(coupure(Date.parse("2027-01-02T05:54:00.000Z"))).toBe("2026-12-31T23:00:00.000Z");
    expect(coupure(Date.parse("2027-01-01T05:54:00.000Z"))).toBe("2026-11-30T23:00:00.000Z");
    expect(coupure(Date.parse("2027-07-15T05:54:00.000Z"))).toBe("2027-06-30T22:00:00.000Z");
  });

  it("donne les points d'avant la coupure, en centièmes, sans anonyme, et dit ce qui reste à lire", () => {
    const c = classementPublie(o)!;
    expect(c).toMatchObject({ depuis: "2026-04-10T08:00:00.000Z", avant: "2026-12-31T23:00:00.000Z", aLire: 1 });
    expect(c.joueurs).toEqual([["idAbe", "Abe", 10], ["idNeuf", "Neuf", 0], ["idZoe", "Zoé", 211]]);
    expect(classementPublie(o)!.v).toBe(c.v);
    expect(classementPublie({ ...o, sessions: new Map([...sessions, ["a", { score: 2 }]]) })!.v).not.toBe(c.v);
  });

  it("ne publie rien sans données", () => {
    expect(classementPublie({ ...o, membres: null })).toBeNull();
    expect(classementPublie({ ...o, coveredUntil: null })).toBeNull();
    expect(classementPublie({ ...o, resultats: {} })).toBeNull();
  });

  it("se relit par la fonction, qui écarte une ligne mal formée et refuse un autre fichier", () => {
    const c = classementPublie(o)!;
    const lu = parseClassement(JSON.parse(JSON.stringify(c)))!;
    expect(lu.joueurs).toEqual([{ id: "idAbe", nom: "Abe", avant: 10 }, { id: "idNeuf", nom: "Neuf", avant: 0 }, { id: "idZoe", nom: "Zoé", avant: 211 }]);
    expect(parseClassement({ ...c, joueurs: [["id/../x", "Abe", 1], ["ok", "Abe", -1], ["ok", "", 1], ["ok", "Abe", 1.5], null, ["ok", "Abe", 1]] })!.joueurs).toHaveLength(1);
    for (const faux of [null, {}, { ...c, v: "x" }, { ...c, avant: "hier" }, { ...c, joueurs: {} }, { ...c, aLire: -1 }]) expect(parseClassement(faux)).toBeNull();
  });
});

describe("l'ordre du classement", () => {
  it("à égalité, la même place pour chacun et l'ordre des pseudos ; personne sans point", () => {
    const j = (nom: string, centiemes: number) => ({ id: nom, nom, centiemes });
    expect(ranger([j("Zoé", 5), j("Éric", 9), j("Abe", 5), j("Rien", 0), j("Luc", 1)]).map((l) => `${l.place} ${l.nom}`)).toEqual(["1 Éric", "2 Abe", "2 Zoé", "4 Luc"]);
  });

  it("écrit les points à la française", () => {
    expect([5, 181, 123456, 258300, 100000000].map(enPoints)).toEqual(["0,05", "1,81", "1 234,56", "2 583,00", "1 000 000,00"]);
  });
});

/** Les boutons d'une page, à plat. */
const boutonsDe = (body: Loose): Loose[] => (body["components"] as { type: number; components?: Loose[] }[]).flatMap((c) => (c.type === 1 ? c.components! : []));
const nomDe = (b: Loose): string => String(b["label"]).replace(/[\s\u2800]+/g, " ").trim();

describe("le message et ses boutons", () => {
  const fichier = (n: number): Classement => ({ v: "0123456789ab", depuis: "2026-04-10T08:00:00.000Z", avant: "2026-12-31T23:00:00.000Z", aLire: 0, joueurs: Array.from({ length: n }, (_, i) => ({ id: `id${i}`, nom: `Joueur ${i}`, avant: 1000 - i })) });
  const faux = (n: number, points: Loose = {}): ReturnType<typeof banc> & { deps: ClassementDeps } => {
    const rpc: Rpc = async (nom) => (nom === "classement_points" ? { ok: true, points, releve: 1798900000 } : nom === "gaulois_des_joueurs" ? { ok: true, gaulois: {} } : null);
    const b = banc(rpc);
    return { ...b, deps: { ...b.deps, classement: async () => fichier(n) } };
  };

  it("un clic dans le salon ouvre une copie privée, un clic dans la copie la remplace", async () => {
    const b = faux(235);
    const r = classementInteraction(lireLeClic(clic(numero(9), `${PREFIXE}s:toujours:1:0`))!, 0, b.deps);
    expect(await r.json()).toMatchObject({ type: 5, data: { flags: 64 } });
    await b.fini();
    const body = b.reponses.at(-1)!.body;
    const boutons = boutonsDe(body);
    expect(boutons.map(nomDe)).toEqual(["Aujourd'hui", "Semaine", "Mois", "Toujours", "Précédent", "Page 1 sur 11", "Suivant"]);
    expect(boutons.map((x) => x["style"])).toEqual([2, 2, 2, 1, 2, 2, 2]);
    expect(boutons.map((x) => x["disabled"] === true)).toEqual([false, false, false, false, true, true, false]);
    expect(new Set(boutons.map((x) => x["custom_id"])).size).toBe(7);
    const suivant = String(boutons[6]!["custom_id"]);
    expect(suivant).toBe(`${PREFIXE}p:toujours:2:2`);
    expect(JSON.stringify(body)).toContain("depuis le <t:1775808000:D>");
    expect(JSON.stringify(body)).toContain("Mis à jour <t:1798900000:R>");
    const r2 = classementInteraction(lireLeClic(clic(numero(9), suivant))!, 0, b.deps);
    expect(await r2.json()).toEqual({ type: 6 });
    await b.fini();
    expect(boutonsDe(b.reponses.at(-1)!.body).map(nomDe)).toContain("Page 2 sur 11");
  });

  it("le message du salon ouvre des copies, et une page disparue devient la dernière", async () => {
    const b = faux(30);
    const salon = await pageDuClassement("jour", 1, "s", b.deps);
    for (const bloc of salon.blocs) if ("boutons" in bloc) for (const x of bloc.boutons) expect(String(x["custom_id"])).toMatch(/^classement:(s:|page$)/);
    expect(JSON.stringify(await pageDuClassement("toujours", 99, "p", b.deps))).toContain("Page 2 sur 2");
  });

  it("personne aujourd'hui : l'image le dit, et une seule page", async () => {
    const page = JSON.stringify(await pageDuClassement("jour", 1, "s", faux(12).deps));
    expect(page).toContain("Personne n'a encore rapporté de points aujourd'hui.");
    expect(page).toContain("Page 1 sur 1");
  });

  it("sans le fichier du site, la copie dit la panne et le salon ne change pas ; un vieux bouton est refusé", async () => {
    const b = faux(3);
    const deps: ClassementDeps = { ...b.deps, classement: async () => null };
    classementInteraction(lireLeClic(clic(numero(9), `${PREFIXE}s:jour:1:0`))!, 0, deps);
    await b.fini();
    expect(b.derniere()).toContain("rien n'a changé");
    expect(await poserClassement(numero(1), deps)).toBe(false);
    expect(b.appels).toEqual([]);
    expect(await classementInteraction(lireLeClic(clic(numero(9), `${PREFIXE}s:siecle:1:0`))!, 0, deps).json()).toMatchObject({ type: 4, data: { flags: 64 } });
  });

  it("le podium porte le vrai Gaulois de chacun, retrouvé par l'empreinte de sa fiche, et l'ombre pour qui n'en a pas", async () => {
    const paysage = lirePaysage(new Uint8Array(readFileSync("public/salons/p4j.bin")));
    const dessiner = async (gaulois: Loose) => {
      const demandes: unknown[] = [];
      const b = banc(async (nom, args) => (nom === "classement_points" ? { ok: true, points: {}, releve: null } : (demandes.push(args["p_empreintes"]), { ok: true, gaulois })));
      const bloc = (await pageDuClassement("toujours", 1, "s", { ...b.deps, classement: async () => fichier(5) })).blocs[0]!;
      return { gif: "image" in bloc ? Buffer.from(animer(bloc.image, paysage)).toString("base64") : "", demandes };
    };
    const [avec, sans] = [await dessiner({ [empreinte("id1")]: TENUE_DE_DEPART }), await dessiner({})];
    expect(avec.demandes).toEqual([[empreinte("id0"), empreinte("id1"), empreinte("id2")]]);
    expect(avec.gif === sans.gif).toBe(false);
  });

  it("toutes les pages se dessinent, tous les joueurs une fois", async () => {
    const b = faux(235);
    const deps: ClassementDeps = { ...b.deps, paysage: async (nom) => lirePaysage(new Uint8Array(readFileSync(`public/salons/${nom}.bin`))) };
    const noms = new Set<string>();
    for (let p = 1; p <= 11; p++) {
      const image = (await pageDuClassement("toujours", p, "p", deps)).blocs[0]!;
      const alt = "image" in image ? image.alt : "";
      for (const m of alt.matchAll(/Joueur \d+/g)) noms.add(m[0]);
      expect(alt.length).toBeLessThanOrEqual(1024);
    }
    expect(noms.size).toBe(235);
    classementInteraction(lireLeClic(clic(numero(9), `${PREFIXE}p:toujours:11:2`))!, 0, deps);
    await b.fini();
    expect(b.reponses.at(-1)!.fichiers).toEqual(["gaulois-1.gif"]);
  });
});

describe("les points du serveur, sur un vrai Postgres", () => {
  let db: PGlite;
  let rpc: Rpc;
  const [zoe, abe, anonyme] = ["idZoe", "idAbe", "idAnonyme"];
  const maintenant = new Date();
  const jour = parisParts(maintenant).date;
  const debuts = { jour: parisStartOf(jour), semaine: parisStartOf(mondayOf(jour)), mois: parisStartOf(`${jour.slice(0, 7)}-01`) };
  const avant = coupure(maintenant.getTime());
  const fichier: Classement = { v: "0123456789ab", depuis: "2026-04-10T08:00:00.000Z", avant, aLire: 2, joueurs: [{ id: abe!, nom: "Abe", avant: 0 }, { id: zoe!, nom: "Zoé", avant: 100000 }] };
  const noter = async (partie: string, debut: string, points: number, ids: string[]) => {
    await db.query("insert into internal.stateres_victoires (partie, debut, points, gaulois) values ($1, $2, $3, $4)", [partie, debut, points, ids.length]);
    for (const id of ids) await db.query("insert into internal.stateres_presences (partie, empreinte) values ($1, $2)", [partie, empreinte(id)]);
  };
  const bancAvec = (): ReturnType<typeof banc> & { deps: ClassementDeps } => {
    const b = banc(rpc);
    return { ...b, deps: { ...b.deps, classement: async () => fichier } };
  };

  beforeAll(async () => {
    db = await baseDeTest();
    rpc = rpcDe(db);
    await db.query("insert into internal.stateres_releve (id, le) values (true, to_timestamp(1798900000))");
  }, 60_000);
  beforeEach(async () => {
    await db.query("delete from internal.stateres_victoires where true");
    await db.query("delete from internal.salons_panneaux where true");
    await db.query("update internal.classement_pose set etat = null, essai_le = null where id");
  });

  it("additionne chaque période à l'heure de Paris, tous les points à chacun, et ne dit rien d'un anonyme", async () => {
    const parties: [string, string, number, string[]][] = [
      ["aujourdhui", debuts.jour, 1.81, [zoe!, abe!, anonyme!]],
      ["hierausoir", new Date(Date.parse(debuts.jour) - 1000).toISOString(), 10, [zoe!]],
      ["cettesemaine", debuts.semaine, 100, [abe!]],
      ["cemois", debuts.mois, 0.1, [zoe!]],
      ["avantlacoupure", new Date(Date.parse(avant) - 1).toISOString(), 500, [zoe!]],
    ];
    for (const p of parties) await noter(...p);
    const somme = (id: string, depuis: string) => parties.filter(([, debut, , ids]) => ids.includes(id) && debut >= depuis).reduce((s, p) => s + Math.round(p[2] * 100), 0);
    const attendu = (id: string) => [debuts.jour, debuts.semaine, debuts.mois, avant].map((d) => somme(id, d));
    const r = await rpc("classement_points", { p_empreintes: [zoe!, abe!].map(empreinte), p_avant: avant });
    expect(r).toEqual({ ok: true, releve: 1798900000, points: { [empreinte(zoe!)]: attendu(zoe!), [empreinte(abe!)]: attendu(abe!) } });
    // Sur « toujours », le site apporte ce qui est d'avant la coupure, une seule fois.
    const page = JSON.stringify(await pageDuClassement("toujours", 1, "p", bancAvec().deps));
    expect(page).toContain(`1. Zoé ${enPoints(100000 + somme(zoe!, avant))} ; 2. Abe ${enPoints(somme(abe!, avant))}.`);
    expect(page).toContain("Il reste des parties à lire pour 2 joueurs.");
  });

  it("refuse une demande mal formée, et un fichier plus vieux que ce que le serveur garde", async () => {
    expect(await rpc("classement_points", { p_empreintes: ["toto"], p_avant: avant })).toMatchObject({ error: "invalid_request" });
    expect(await rpc("classement_points", { p_empreintes: [], p_avant: "2026-04-01T00:00:00.000Z" })).toMatchObject({ error: "trop_vieux" });
  });

  it("ne remet le message à jour que s'il a changé, cinq minutes après au plus tôt", async () => {
    const b = bancAvec();
    const attendre = () => db.query("update internal.classement_pose set essai_le = now() - interval '5 minutes' where id");
    await classementTic(b.deps);
    expect(b.appels).toEqual([]);
    expect(await poserClassement(numero(10), b.deps)).toBe(true);
    const envois = (): string[] => b.appels.map((a) => a.methode).filter((m) => m !== "GET");
    expect(envois()).toEqual(["POST"]);
    for (let i = 0; i < 3; i++) {
      await classementTic(b.deps);
      await attendre();
    }
    expect(envois()).toEqual(["POST", "PATCH"]);
    await noter("nouvelle", debuts.jour, 1, [abe!]);
    await classementTic(b.deps);
    expect(envois().length).toBe(3);
    await noter("encoreune", debuts.jour, 1, [abe!]);
    await classementTic(b.deps);
    expect(envois().length).toBe(3);
  });

  it("rate un envoi sans l'oublier", async () => {
    await rpc("salons_panneau_noter", { p_cle: "classement", p_salon: numero(10), p_message: numero(11) });
    let casse = true;
    const b = banc(rpc, { discord: () => (casse ? { status: 500 } : undefined) });
    const deps: ClassementDeps = { ...b.deps, classement: async () => fichier };
    await classementTic(deps);
    await classementTic(deps);
    expect(b.appels.length).toBe(1);
    casse = false;
    await db.query("update internal.classement_pose set essai_le = now() - interval '5 minutes' where id");
    await classementTic(deps);
    await classementTic(deps);
    expect(b.appels.length).toBe(2);
  });

  it("rien de tout cela n'est ouvert au site", async () => {
    const r = await db.query<{ n: number }>("select count(*)::int as n from unnest(array['classement_points(text[], timestamptz)', 'classement_prendre(text)', 'classement_noter(text)', 'grades_prendre()', 'grades_noter(text, jsonb)', 'grades_regler(text, integer, text)']) f, unnest(array['anon', 'authenticated']) q where has_function_privilege(q, ('public.' || f)::regprocedure, 'execute')");
    expect(r.rows[0]!.n).toBe(0);
  });
});
