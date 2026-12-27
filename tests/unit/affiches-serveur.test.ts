/**
 * Les affiches de la loterie et du pass, côté serveur (migration 20261220000200), sur le banc PGlite : ce que le robot lit,
 * ce qu'il note, et qui a le droit d'appeler.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { lireReponseDesAffiches } from "../../src/lib/affiches-discord";
import { baseDeTest, nouveauMembre } from "./banc-pglite";

let db: PGlite;
const lire = async () => (await db.query<{ r: unknown }>("select public.affiches_a_envoyer() as r")).rows[0]!.r;

beforeAll(async () => {
  db = await baseDeTest();
}, 120_000);

describe("affiches_a_envoyer et noter_affiches", () => {
  it("ne donne rien sans tirage ni bout de pass", async () => {
    expect(await lire()).toEqual({ ok: true, loteries: [], pass: [], premieres: [] });
  });

  it("donne le podium d'un tirage récent, puis plus rien une fois noté", async () => {
    const or = await nouveauMembre(db);
    const argent = await nouveauMembre(db);
    const sansRang = await nouveauMembre(db);
    await db.query("insert into internal.loterie_tirages (tirage, billets) values ('2026-12-15', 9)");
    await db.query("insert into internal.loterie_parts (tirage, user_id, gratuits, achetes, rang, billet) values ('2026-12-15', $1, 3, 0, 1, 0), ('2026-12-15', $2, 3, 0, 2, 1), ('2026-12-15', $3, 3, 0, null, null)", [or, argent, sansRang]);
    // Un tirage de plus de 48 heures ne s'annonce plus.
    await db.query("insert into internal.loterie_tirages (tirage, tire_le, billets) values ('2026-12-08', now() - interval '3 days', 1)");
    await db.query("insert into internal.loterie_parts (tirage, user_id, gratuits, achetes, rang, billet) values ('2026-12-08', $1, 1, 0, 1, 0)", [or]);

    const lu = lireReponseDesAffiches(await lire())!;
    expect(lu.loteries.map((l) => l.ref)).toEqual(["loterie/2026-12-15"]);
    expect(lu.loteries[0]!.gagnants.map((g) => [g.rang, g.gain, g.boosters])).toEqual([
      [1, 3000, 5],
      [2, 1500, 2],
    ]);
    expect(lu.loteries[0]!.gagnants[0]!.nom).toMatch(/^Gaulois n° \d+$/);
    // Jamais un identifiant de compte ni un solde dans la réponse.
    expect(JSON.stringify(await lire())).not.toMatch(new RegExp(`${or}|solde`));

    const note = (await db.query<{ r: { ok: boolean; notees: number } }>("select public.noter_affiches(array['loterie/2026-12-15', 'n''importe quoi']) as r")).rows[0]!.r;
    expect(note).toEqual({ ok: true, notees: 1 });
    expect(lireReponseDesAffiches(await lire())!.loteries).toEqual([]);
  });

  it("donne le dernier palier du pass, pas les autres", async () => {
    const uid = await nouveauMembre(db);
    const saison = (await db.query<{ saison: string; paliers: number }>("select saison, paliers from internal.sentier_saisons order by debut limit 1")).rows[0]!;
    const objet = (await db.query<{ emplacement: string; objet: string }>("select emplacement, objet from internal.gaulois_objets where objet = 'couronne-solstice'")).rows[0]!;
    await db.query("insert into internal.sentier_pris (user_id, saison, palier, emplacement, objet) values ($1, $2, $3, $4, $5), ($1, $2, 1, $4, $5)", [uid, saison.saison, saison.paliers, objet.emplacement, objet.objet]);
    const lu = lireReponseDesAffiches(await lire())!;
    expect(lu.pass).toHaveLength(1);
    expect(lu.pass[0]).toMatchObject({ paliers: saison.paliers, emplacement: "tete", objet: "couronne-solstice" });
    await db.query("select public.noter_affiches($1::text[])", [[lu.pass[0]!.ref]]);
    expect(lireReponseDesAffiches(await lire())!.pass).toEqual([]);
  });

  it("ne se lance qu'avec la clé de service", async () => {
    const droits = (
      await db.query<Record<string, boolean>>(
        `select has_function_privilege('service_role', 'public.affiches_a_envoyer()', 'execute') as lire_service,
                has_function_privilege('service_role', 'public.noter_affiches(text[])', 'execute') as noter_service,
                has_function_privilege('authenticated', 'public.affiches_a_envoyer()', 'execute') as lire_membre,
                has_function_privilege('anon', 'public.affiches_a_envoyer()', 'execute') as lire_anonyme,
                has_function_privilege('authenticated', 'public.noter_affiches(text[])', 'execute') as noter_membre`,
      )
    ).rows[0]!;
    expect(droits).toEqual({ lire_service: true, noter_service: true, lire_membre: false, lire_anonyme: false, noter_membre: false });
  });
});
