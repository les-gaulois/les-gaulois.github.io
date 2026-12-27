/**
 * Le marché sans plafond de prix (27 décembre 2026) : le fichier à coller (`scripts/a-coller-marche-sans-plafond.ts`), deux
 * fois de suite sur le banc PGlite de toutes les migrations d'avant, puis des ventes et des demandes au-dessus du prix de
 * référence. Rien ne part vers le vrai projet.
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-marche-sans-plafond";
import { PRIX_MAX_DU_MARCHE } from "../../src/lib/village/ecran-marche";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";

type Reponse = Record<string, unknown> & { ok: boolean; error?: string };

describe("le marché sans plafond de prix", () => {
  it("collé deux fois, laisse vendre et demander au-dessus du prix de référence, sans créer de statère", { timeout: 300_000 }, async () => {
    const db = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
    const [a, b] = [await nouveauMembre(db), await nouveauMembre(db)];
    const appeler = (uid: string, fn: string, args: unknown[]) => commeMembre<Reponse>(db, uid, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as r`, args);
    const solde = async (uid: string) => Number((await db.query<{ s: string }>("select coalesce(sum(montant), 0)::text as s from internal.stateres_mouvements where user_id = $1", [uid])).rows[0]!.s);
    const objets = (await db.query<{ emplacement: string; objet: string; prix: number }>("select o.emplacement, o.objet, p.prix from internal.gaulois_objets o join internal.village_prix p on p.rarete = o.rarete where not o.gratuit and o.rarete = 'commun' order by 1, 2 limit 3")).rows;
    for (const o of objets) await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche) values ($1, $2, $3, 1, 'achat', 0)", [a, o.emplacement, o.objet]);
    await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', 50000, 'essai')", [b]);
    const [x, y, z] = objets as [(typeof objets)[0], (typeof objets)[0], (typeof objets)[0]];
    const cher = x.prix * 20;

    // Avant : le plafond de la rareté.
    expect((await appeler(a, "vendre_au_marche", [x.emplacement, x.objet, cher])).error).toBe("prix_invalide");
    for (let fois = 0; fois < 2; fois++) expect(((await db.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle).toBe(ATTENDU);

    // Une offre, achetée au prix du vendeur, en entier.
    expect((await appeler(a, "vendre_au_marche", [x.emplacement, x.objet, cher])).ok).toBe(true);
    const achat = await appeler(b, "demander_au_marche", [x.emplacement, x.objet, cher + 5]);
    expect(achat["croise"]).toMatchObject({ sens: "achat", prix: cher });
    // Une demande, servie au prix de l'acheteur ; la lecture du marché ne la ferme plus.
    expect((await appeler(b, "demander_au_marche", [y.emplacement, y.objet, cher])).ok).toBe(true);
    await appeler(a, "get_marche", []);
    const vente = await appeler(a, "vendre_au_marche", [y.emplacement, y.objet, 1]);
    expect(vente["croise"]).toMatchObject({ sens: "vente", prix: cher });
    expect([await solde(a), await solde(b)]).toEqual([2 * cher, 50_000 - 2 * cher]);
    // Le cours lit ces ventes : une part de plus de 100 %, face au prix de référence.
    const cours = await appeler(b, "get_cours_du_marche", []);
    expect(cours.ok, JSON.stringify(cours).slice(0, 200)).toBe(true);
    expect((await appeler(b, "get_cours_d_un_objet", [x.emplacement, x.objet]))["prix_boutique"]).toBe(x.prix);

    // La borne technique, celle de l'écran, et une baisse des prix de référence qui ne ferme plus d'offre.
    expect((await appeler(a, "vendre_au_marche", [z.emplacement, z.objet, PRIX_MAX_DU_MARCHE + 1])).error).toBe("prix_invalide");
    expect((await appeler(a, "vendre_au_marche", [z.emplacement, z.objet, PRIX_MAX_DU_MARCHE])).ok).toBe(true);
    expect((await db.query<{ n: number }>("select internal.marche_fermer_au_dessus_des_prix() as n")).rows[0]!.n).toBe(0);
    // On ne demande pas plus que son solde.
    expect((await appeler(b, "poser_demande", [z.emplacement, z.objet, 100_000])).error).toBe("solde_insuffisant");
    // Un divin ne passe toujours pas.
    expect((await db.query<{ n: number }>("select count(*)::int as n from internal.gaulois_objets o where o.rarete in ('divin', 'saison') and internal.marche_prix_max(o.emplacement, o.objet) is not null")).rows[0]!.n).toBe(0);
  });
});
