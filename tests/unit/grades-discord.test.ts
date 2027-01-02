import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { lirePaysage } from "../../supabase/functions/code-discord/atelier/paysage";
import { GRADES, gradesDeLEntree, gradesTic, rangDuRole } from "../../supabase/functions/code-discord/grades";
import type { Deps } from "../../supabase/functions/code-discord/index";
import type { Loose } from "../../supabase/functions/code-discord/reponses";
import { baseDeTest } from "./banc-pglite";
import { banc, numero, ROBOT, rpcDe, SERVEUR, type Rpc } from "./robot-banc";

const NOMS = ["🪖 - Soldat", "🎖️ -  Caporal", "🏅-  Sergent", "Adjudant", "— Major", "⭐ Lieutenant", "Capitaine ", "⚔️ - Commandant d'OpenFront", "Colonel", "👑 - Général", "🐉 Légende d’OpenFront"];
const ROLES = [...NOMS.map((name, i) => ({ id: numero(900 + i + 1), name })), { id: numero(950), name: "Membres [GAL]" }];
const role = (rang: number) => ROLES[rang - 1]!;
const AUTRE = ROLES.at(-1)!;
const [jod, zoe, abe] = [numero(1), numero(2), numero(3)] as [string, string, string];
const RAPPORT = numero(70);

describe("les rôles de grade", () => {
  it("se reconnaissent à leur nom, sans la décoration du début", () => {
    expect(NOMS.map(rangDuRole)).toEqual(GRADES.map((_, i) => i + 1));
    expect(["Membres [GAL]", "Sergent-recruteur", "Grand Général", "Commandant du Discord", "", "🏅", null].map(rangDuRole)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("se lisent dans une entrée du journal, et rien d'autre", () => {
    const e = { id: numero(5), target_id: jod, changes: [{ key: "$add", new_value: [role(3), AUTRE] }, { key: "$remove", new_value: [role(2)] }, { key: "nick", new_value: "x" }] };
    expect(gradesDeLEntree(e)).toEqual([{ joueur: jod, rang: 3, entree: numero(5), gagne: true }, { joueur: jod, rang: 2, entree: numero(5), gagne: false }]);
    expect(gradesDeLEntree({ ...e, target_id: null })).toEqual([]);
    expect(gradesDeLEntree({ id: numero(5), target_id: jod })).toEqual([]);
  });
});

describe("les annonces, avec un faux Discord et un vrai Postgres", () => {
  let db: PGlite;
  let rpc: Rpc;
  let journal: Loose[];
  let portes: Map<string, number[]>;
  let salon: Loose[];
  let pannes: { journal?: number; envoi?: number | "perdu"; image?: boolean };
  let n = 0;

  /** Une entrée du journal, il y a `minutes` : ce que le joueur gagne et perd. */
  const entree = (joueur: string, gagne: number[], perd: number[] = [], minutes = 0) => {
    const id = String((BigInt(Date.now() - minutes * 60_000 - 1420070400000) << 22n) + BigInt(++n));
    const liste = (rangs: number[]) => rangs.map(role);
    journal.push({ id, target_id: joueur, action_type: 25, changes: [...(gagne.length ? [{ key: "$add", new_value: liste(gagne) }] : []), ...(perd.length ? [{ key: "$remove", new_value: liste(perd) }] : [])] });
    portes.set(joueur, [...(portes.get(joueur) ?? []).filter((r) => !perd.includes(r)), ...gagne]);
  };
  const b = () => {
    const faux = banc(rpc, {
      discord: (methode, chemin, body) => {
        if (chemin.startsWith(`/guilds/${SERVEUR}/audit-logs?action_type=25&`)) {
          const apres = BigInt(new URLSearchParams(chemin.split("?")[1]).get("after")!);
          return pannes.journal ? { status: pannes.journal } : { status: 200, body: { audit_log_entries: journal.filter((e) => BigInt(String(e["id"])) > apres) } };
        }
        if (chemin === `/guilds/${SERVEUR}/roles`) return { status: 200, body: ROLES };
        const joueur = /\/members\/(\d+)$/.exec(chemin)?.[1];
        if (joueur) return portes.has(joueur) ? { status: 200, body: { nick: `Joueur ${joueur.slice(-1)}`, roles: [AUTRE.id, ...portes.get(joueur)!.map((r) => role(r).id)] } } : { status: 404 };
        if (methode === "GET" && chemin === `/channels/${RAPPORT}/messages?limit=50`) return { status: 200, body: salon };
        if (methode === "POST" && chemin === `/channels/${RAPPORT}/messages`) {
          if (typeof pannes.envoi === "number") return { status: pannes.envoi };
          salon.push({ id: numero(9000 + salon.length), author: { id: ROBOT }, components: body["components"] });
          return pannes.envoi === "perdu" ? { status: 504 } : undefined;
        }
        return undefined;
      },
    });
    const paysage = lirePaysage(new Uint8Array(readFileSync("public/salons/p7n.bin")));
    return { ...faux, deps: { ...faux.deps, paysage: async () => (pannes.image ? null : paysage) } as Deps };
  };
  const dits = () => salon.map((m) => /<@(\d+)> passe \*\*(.+?)\*\* ! Bravo !/.exec(JSON.stringify(m["components"]))!).map((m) => `${m[1]!.slice(-1)} ${m[2]}`);
  /** Un passage, cinq minutes après le précédent. */
  const passage = async () => {
    await db.query("update internal.grades_lecture set pris_le = now() - interval '5 minutes' where id and pris_le is not null");
    const un = b();
    await gradesTic(un.deps);
    return un;
  };

  beforeAll(async () => {
    db = await baseDeTest();
    rpc = rpcDe(db);
  }, 60_000);
  beforeEach(async () => {
    await db.query("delete from internal.grades_vus where true");
    await db.query("update internal.grades_lecture set derniere = null, pris_le = null where id");
    await rpc("salons_lieux_noter", { p_lieux: { rapport: RAPPORT } });
    [journal, portes, salon, pannes] = [[], new Map(), [], {}];
  });
  /** Le point de départ, posé il y a deux jours. */
  const depart = async () => {
    await passage();
    await db.query("update internal.grades_lecture set derniere = $1 where id", [String(BigInt(Date.now() - 2 * 86_400_000 - 1420070400000) << 22n)]);
  };

  it("le premier passage ne pose que le point de départ, et rien ne se lit sans gal-rapport", async () => {
    await db.query("delete from internal.salons_lieux where true");
    expect((await passage()).appels).toEqual([]);
    expect((await db.query<{ d: string | null }>("select derniere as d from internal.grades_lecture")).rows[0]!.d).toBeNull();
    await rpc("salons_lieux_noter", { p_lieux: { rapport: RAPPORT } });
    entree(jod, [3], [], 60);
    expect((await passage()).appels).toEqual([]);
    await passage();
    expect(dits()).toEqual([]);
  });

  it("annonce une montée, avec l'image et la mention du joueur, une seule fois", async () => {
    await depart();
    entree(jod, [3], [2]);
    const un = await passage();
    expect(dits()).toEqual(["1 Sergent"]);
    const envoi = un.appels.find((a) => a.methode === "POST")!;
    expect(envoi.body["allowed_mentions"]).toEqual({ parse: [], users: [jod], roles: [] });
    expect(envoi.fichiers).toEqual(["gaulois-1.gif"]);
    await passage();
    // Le même rôle retiré puis redonné.
    entree(jod, [], [3]);
    entree(jod, [3]);
    await passage();
    expect(dits()).toEqual(["1 Sergent"]);
    entree(jod, [8], [3]);
    await passage();
    expect(dits()).toEqual(["1 Sergent", "1 Commandant"]);
  });

  it("un seul passage toutes les cinq minutes", async () => {
    await depart();
    await passage();
    entree(jod, [1]);
    const un = b();
    await gradesTic(un.deps);
    expect(un.appels).toEqual([]);
  });

  it("n'annonce ni une descente, ni un grade sous un autre, ni un rôle déjà perdu, ni un joueur parti", async () => {
    await depart();
    entree(jod, [2], [3]);
    // La même descente, en deux gestes et dans l'autre sens.
    entree(zoe, [4]);
    entree(zoe, [], [5]);
    // Déjà Colonel avant que le robot ne regarde.
    portes.set(abe, [9]);
    entree(abe, [6]);
    const parti = numero(4);
    entree(parti, [1]);
    portes.delete(parti);
    for (let i = 0; i < 3; i++) await passage();
    expect(dits()).toEqual([]);
    expect((await db.query("select 1 from internal.grades_vus where etat = 'attente'")).rows).toEqual([]);
  });

  it("de plusieurs grades donnés d'un coup, seul le plus haut se fête", async () => {
    await depart();
    for (const r of [1, 2, 3]) entree(jod, [r]);
    await passage();
    await passage();
    expect(dits()).toEqual(["1 Sergent"]);
  });

  it("oublie une montée de plus d'une journée", async () => {
    await depart();
    entree(jod, [3], [2], 25 * 60);
    entree(zoe, [3], [2], 23 * 60);
    await passage();
    expect(dits()).toEqual(["2 Sergent"]);
  });

  it("deux annonces par passage, les autres au suivant, aucune de perdue", async () => {
    await depart();
    const joueurs = Array.from({ length: 5 }, (_, i) => numero(i + 1));
    joueurs.forEach((j, i) => entree(j, [4], [3], 10 - i));
    await passage();
    expect(dits()).toEqual(["1 Adjudant", "2 Adjudant"]);
    await passage();
    await passage();
    expect(dits()).toEqual(joueurs.map((j) => `${j.slice(-1)} Adjudant`));
  });

  it("refait ce qui a échoué au passage suivant, image ou envoi, sans doublon", async () => {
    await depart();
    entree(jod, [5]);
    pannes = { image: true };
    await passage();
    expect(dits()).toEqual([]);
    pannes = { envoi: 500 };
    await passage();
    expect(dits()).toEqual([]);
    // Parti, mais Discord n'a pas su le dire.
    pannes = { envoi: "perdu" };
    await passage();
    expect(dits()).toEqual(["1 Major"]);
    pannes = {};
    await passage();
    await passage();
    expect(dits()).toEqual(["1 Major"]);
    expect((await db.query("select etat from internal.grades_vus where joueur = $1 and rang = 5", [jod])).rows).toEqual([{ etat: "annonce" }]);
  });

  it("une annonce qui n'aboutit pas n'arrête pas les autres", async () => {
    await depart();
    entree(jod, [5], [], 5);
    entree(zoe, [5], [], 4);
    pannes = { envoi: 500 };
    await passage();
    pannes = {};
    entree(abe, [6], [], 1);
    await passage();
    expect(dits()).toContain("3 Lieutenant");
    await passage();
    expect(dits().sort()).toEqual(["1 Major", "2 Major", "3 Lieutenant"]);
  });

  it("si Discord refuse le journal, une ligne et rien d'autre ; rien n'est perdu", async () => {
    await depart();
    entree(jod, [7]);
    pannes = { journal: 403 };
    const un = await passage();
    expect(un.appels.length).toBe(1);
    expect(un.journal).toEqual(["grades : il manque au robot le droit « Voir les logs du serveur »"]);
    pannes = {};
    await passage();
    expect(dits()).toEqual(["1 Capitaine"]);
  });

  it("le serveur refuse ce qui n'a pas la bonne forme", async () => {
    const bon = { joueur: jod, rang: 3, entree: numero(5), gagne: true };
    for (const faux of [{ ...bon, rang: 12 }, { ...bon, rang: 0 }, { ...bon, joueur: "toto" }, { ...bon, gagne: "oui" }, { ...bon, entree: null }]) expect(await rpc("grades_noter", { p_derniere: numero(5), p_vus: [faux] })).toEqual({ ok: false, error: "invalid_request" });
    expect(await rpc("grades_noter", { p_derniere: "toto", p_vus: [] })).toMatchObject({ ok: false });
    expect(await rpc("grades_regler", { p_joueur: jod, p_rang: 3, p_etat: "attente" })).toMatchObject({ ok: false });
  });
});
