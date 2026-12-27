/** Les quatre premiers de la vitrine pour le panneau des rôles : la fonction SQL (migration 20261227000500) et sa lecture. */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-premiers-vitrine";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { journalDesPremiers, lirePremiers, lirePremiersDeLaVitrine, premiersDuCache } from "../../src/lib/premiers-vitrine";
import { baseDeTest, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const h = (j: string) => createHash("sha256").update(j).digest("hex");

describe("premiers_de_la_vitrine", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await baseDeTest();
  }, LONG);
  afterAll(async () => db?.close());

  /** Un membre au pseudo public (sauf `public: false`), et ses `n` objets payants. */
  const membre = async (pseudo: string, n: number, o: { valide?: boolean; public?: boolean } = {}): Promise<string> => {
    const uid = await nouveauMembre(db, { empreinte: h(pseudo), valide: o.valide ?? true });
    await db.query("insert into public.clan_roster (public_id_hash, username, game_role) values ($1, $2, 'member')", [h(pseudo), (o.public ?? true) ? pseudo : null]);
    await db.query(
      "insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine) select $1, emplacement, objet, 1, 'pochette' from internal.gaulois_objets where rarete = 'commun' and not gratuit order by emplacement, objet limit $2",
      [uid, n],
    );
    return uid;
  };
  const lire = async () => (await db.query<{ r: { ok: boolean; premiers: Record<string, unknown>[] } }>("select public.premiers_de_la_vitrine() as r")).rows[0]!.r;

  it("donne les quatre plus hauts, dans l'ordre, sans les anonymes ni les comptes non validés, et rien d'autre que ce qu'ils montrent", { timeout: LONG }, async () => {
    expect(await lire()).toEqual({ ok: true, premiers: [] });
    await membre("Cinquieme", 1);
    await membre("Troisieme", 3);
    const premier = await membre("Premier", 5);
    await membre("Quatrieme", 2);
    await membre("Deuxieme", 4);
    await membre("Anonyme", 9, { public: false });
    await membre("Pas valide", 9, { valide: false });
    await db.query("insert into internal.gaulois_familiers (user_id, familier) select $1, familier from internal.familiers order by familier limit 1", [premier]);
    const r = await lire();
    expect(r.premiers.map((p) => p["pseudo"])).toEqual(["Premier", "Deuxieme", "Troisieme", "Quatrieme"]);
    for (const p of r.premiers) expect(Object.keys(p).sort()).toEqual(["familier", "pseudo", "tenue"]);
  });

  it("n'est ouverte qu'à la clé de service", { timeout: LONG }, async () => {
    const droit = async (role: string) => (await db.query<{ r: boolean }>("select has_function_privilege($1, 'public.premiers_de_la_vitrine()', 'execute') as r", [role])).rows[0]!.r;
    expect([await droit("service_role"), await droit("anon"), await droit("authenticated")]).toEqual([true, false, false]);
  });
});

it("le fichier à coller s'installe après les migrations qui le précèdent, se recolle sans rien changer, et le dit", { timeout: LONG }, async () => {
  const base = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
  const controle = async () => ((await base.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle;
  expect(await controle()).toBe(ATTENDU);
  expect(await controle()).toBe(ATTENDU);
  await base.close();
});

describe("la lecture avant la construction", () => {
  const bon = { pseudo: "Alix", tenue: TENUE_DE_DEPART, familier: "phenix" };

  it("garde quatre Gaulois au plus, saute une tenue ou un pseudo illisible, ignore un familier inconnu", () => {
    expect(lirePremiers({ premiers: [bon, { ...bon, tenue: null }, { ...bon, pseudo: " " }, { ...bon, familier: "dragon-inconnu" }, bon, bon, bon] })?.map((p) => p.familier)).toEqual(["phenix", null, "phenix", "phenix"]);
    for (const v of [null, [], {}, { premiers: "non" }]) expect(lirePremiers(v)).toBeNull();
  });

  it("dit pourquoi elle ne rend rien, sans jamais lever ni écrire un pseudo au journal", async () => {
    const lire = (appel: () => Promise<unknown>) => lirePremiersDeLaVitrine("https://x.test", "cle", appel);
    const erreur = (code: string) => () => Promise.reject(Object.assign(new Error("non"), { code }));
    expect((await lirePremiersDeLaVitrine(undefined, "cle")).etat).toBe("sans-reglage");
    expect((await lire(erreur("PGRST202"))).etat).toBe("fonction-absente");
    expect((await lire(erreur("57014"))).etat).toBe("panne");
    expect((await lire(async () => ({ ok: false }))).etat).toBe("panne");
    const lu = await lire(async () => ({ ok: true, premiers: [bon] }));
    expect(lu).toEqual({ etat: "lu", premiers: [bon] });
    expect(journalDesPremiers(lu)).toBe("Panneau des rôles : 1 premiers de la vitrine.");
    expect(journalDesPremiers({ etat: "panne", premiers: [] })).toMatch(/^::warning::/);
  });

  it("un fichier absent ou abîmé ne donne personne", () => {
    const dossier = mkdtempSync(join(tmpdir(), "gal-"));
    try {
      const f = join(dossier, "p.json");
      expect(premiersDuCache(f)).toEqual([]);
      writeFileSync(f, "{");
      expect(premiersDuCache(f)).toEqual([]);
      writeFileSync(f, JSON.stringify({ premiers: [bon] }));
      expect(premiersDuCache(f)).toEqual([bon]);
    } finally {
      rmSync(dossier, { recursive: true });
    }
  });
});
