/**
 * Les cotes des paris : le jeu paie chaque mise dès la semaine du 11 janvier 2027 (migration 20270102000100) ; celle du
 * 4 janvier se partage la cagnotte (20261229000400). Le calcul de l'écran, puis le même au serveur, sur le banc PGlite de
 * toutes les migrations du dépôt.
 */
import { describe, expect, it } from "vitest";
import { COTES, COTES_DE_LA_CAGNOTTE, JEU_PAIE_DEPUIS, coteDe, gainALaCote, gainDuPari, gainPossible, jeuPaie, partageAvecCotes } from "../../src/lib/pronostics-cotes";
import { PREDICTION_STAKE_MAX } from "../../src/lib/compte/outils";
import { partageDeLaCagnotte } from "../../src/lib/pronostics-reglement";
import { baseDeTest, nouveauMembre } from "./banc-pglite";

/** Un générateur fixe, pour rejouer les mêmes tirages. */
function tirages(graine: number): (n: number) => number {
  let g = graine;
  return (n) => {
    g = (g * 1103515245 + 12345) % 2147483648;
    return Math.floor((g / 2147483648) * n);
  };
}
const somme = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0);

describe("les paris payés par le jeu", () => {
  it("la grille du pilote : pile 10, à 3 près 5, à 5 près 3, à 10 près 1,5, plus loin 0,6", () => {
    expect([0, 1, 3, 4, 5, 6, 10, 11, 500].map((ecart) => gainDuPari(100, ecart))).toEqual([1000, 500, 500, 300, 300, 150, 150, 60, 60]);
    expect(COTES.map((c) => gainALaCote(PREDICTION_STAKE_MAX, c.fois))).toEqual([10_000, 5_000, 3_000, 1_500, 600]);
  });

  it("des statères entiers, arrondis au-dessous ; l'honneur ne rapporte rien", () => {
    expect([gainDuPari(5, 8), gainDuPari(1, 50), gainDuPari(7, 50), gainDuPari(0, 0)]).toEqual([7, 0, 4, 0]);
  });

  it("commence un lundi, après la semaine du 4 janvier déjà pariée", () => {
    expect(new Date(`${JEU_PAIE_DEPUIS}T12:00:00Z`).getUTCDay()).toBe(1);
    expect([jeuPaie("2027-01-04"), jeuPaie("2027-01-11"), jeuPaie("2027-02-01")]).toEqual([false, true, true]);
  });
});

describe("les cotes dans la limite de la cagnotte (semaine du 4 janvier 2027)", () => {
  it("plus on est près, plus la cote est haute", () => {
    expect([0, 1, 3, 4, 10, 11, 500].map(coteDe)).toEqual([10, 5, 5, 3, 3, 2, 2]);
  });

  it("qui mise plus gagne plus : 50 rapportent 250, 1 000 prennent la cagnotte", () => {
    expect(partageAvecCotes([{ dit: 90, mise: 50 }, { dit: 60, mise: 1000 }], 92)).toEqual([250, 800]);
    expect(partageAvecCotes([{ dit: 60, mise: 50 }, { dit: 90, mise: 1000 }], 92)).toEqual([0, 1050]);
  });

  it("à égalité d'écart, chacun selon sa mise ; pour l'honneur, rien ne se prend ni ne se bloque", () => {
    expect(partageAvecCotes([{ dit: 90, mise: 50 }, { dit: 94, mise: 100 }, { dit: 10, mise: 1000 }], 92)).toEqual([250, 500, 400]);
    expect(partageAvecCotes([{ dit: 92, mise: 0 }, { dit: 80, mise: 100 }, { dit: 10, mise: 100 }], 92)).toEqual([0, 200, 0]);
    expect(partageAvecCotes([{ dit: 92, mise: 0 }], 92)).toEqual([0]);
  });

  it("le gain annoncé sur le billet est celui que verse le partage, seul au plus près", () => {
    const autres = [{ dit: 400, mise: 700 }, { dit: 300, mise: 400 }];
    for (const [ecart, mise] of [[0, 10], [0, 500], [2, 100], [9, 1000], [50, 250]] as const)
      expect(partageAvecCotes([...autres, { dit: 100 + ecart, mise }], 100)[2]).toBe(gainPossible(mise, 1100, coteDe(ecart)));
  });

  it("résiste au hasard : rien n'est créé ni perdu, le plus près garde au moins sa mise, un autre ne reçoit jamais plus que la sienne", () => {
    const hasard = tirages(20261229);
    for (let essai = 0; essai < 5000; essai++) {
      const resultat = hasard(200);
      const paris = Array.from({ length: 1 + hasard(12) }, () => ({ dit: hasard(200), mise: hasard(4) === 0 ? 0 : 1 + hasard(1000) }));
      const parts = partageAvecCotes(paris, resultat);
      expect(somme(parts)).toBe(somme(paris.map((p) => p.mise)));
      const mieux = Math.min(...paris.filter((p) => p.mise > 0).map((p) => Math.abs(p.dit - resultat)));
      paris.forEach((p, i) => {
        if (p.mise === 0) expect(parts[i]).toBe(0);
        else if (Math.abs(p.dit - resultat) === mieux) expect(parts[i]).toBeGreaterThanOrEqual(p.mise);
        else expect(parts[i]).toBeLessThanOrEqual(p.mise);
      });
    }
  });
});

describe("les cotes des paris, au serveur", () => {
  it("paie comme l'écran l'annonce dès le 11 janvier 2027 ; le 4 janvier, les cotes dans la cagnotte ; avant, l'ancienne règle", { timeout: 300_000 }, async () => {
    const db = await baseDeTest();
    const un = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
    for (const ecart of [0, 1, 3, 4, 10, 11, 5000]) expect(await un("select internal.prediction_cote($1) as r", [ecart])).toBe(coteDe(ecart));
    expect(COTES_DE_LA_CAGNOTTE).toHaveLength(4);
    expect(await un("select internal.prediction_jeu_paie_depuis()::text as r")).toBe(JEU_PAIE_DEPUIS);
    for (const ecart of [0, 1, 3, 4, 5, 6, 10, 11, 10_000])
      for (const mise of [1, 7, 10, 250, PREDICTION_STAKE_MAX]) expect(await un("select internal.prediction_gain($1, $2) as r", [mise, ecart])).toBe(gainDuPari(mise, ecart));
    const membres: string[] = [];
    for (let i = 0; i < 8; i++) membres.push(await nouveauMembre(db));
    const hasard = tirages(4012027);
    // Chaque essai prend sa semaine ; l'horloge du règlement avance avec elle.
    const jour = (n: number): string => new Date(Date.UTC(2026, 11, 28 + n * 7)).toISOString().slice(0, 10);
    for (let n = 0; n < 80; n++) {
      // Les vraies dates d'abord : l'ancienne règle, la semaine du 4 janvier, puis le jeu qui paie. Les vingt dernières
      // semaines repoussent ce changement, pour essayer les cotes dans la cagnotte sur plus d'un tirage.
      if (n === 60) await db.exec("create or replace function internal.prediction_jeu_paie_depuis() returns date language sql immutable as $f$ select date '2099-01-05' $f$;");
      const regle = n === 0 ? "cagnotte entière" : n === 1 || n >= 60 ? "cotes dans la cagnotte" : "payé par le jeu";
      const semaine = jour(n);
      if (n < 60) expect(jeuPaie(semaine)).toBe(regle === "payé par le jeu");
      await db.exec(`create or replace function internal.prediction_now() returns timestamptz language sql stable as $f$ select timestamptz '${jour(n + 1)} 06:00:00+00' $f$;`);
      const resultat = 90 + hasard(20);
      const etendue = [4, 20, 200][n % 3]!;
      const paris = membres.slice(0, 1 + hasard(8)).map((id, i) => ({ id, dit: Math.max(0, resultat - Math.floor(etendue / 2) + hasard(etendue + 1)), mise: hasard(5) === 0 ? 0 : 1 + hasard(1000), pose: i }));
      for (const p of paris)
        await db.query("insert into internal.predictions (week, user_id, wins, mise, updated_at) values ($1, $2, $3, $4, timestamptz '2026-12-20 00:00:00+00' + make_interval(secs => $5))", [semaine, p.id, p.dit, p.mise, p.pose]);
      const avant = await un<number>("select coalesce(sum(montant), 0)::int as r from internal.stateres_mouvements");
      const cagnotte = somme(paris.map((p) => p.mise));
      const reponse = await un<Record<string, unknown>>("select public.settle_predictions($1, $2) as r", [semaine, resultat]);
      expect(reponse).toMatchObject({ ok: true, already: false, pot: cagnotte });
      const attendu =
        n === 0
          ? paris.map((p) => partageDeLaCagnotte(paris.map((q) => ({ id: q.id, wins: q.dit, stake: q.mise, placedAt: q.pose })), resultat).get(p.id) ?? 0)
          : regle === "cotes dans la cagnotte"
            ? partageAvecCotes(paris, resultat)
            : paris.map((p) => gainDuPari(p.mise, Math.abs(p.dit - resultat)));
      const verse = somme(attendu);
      expect(reponse["paid"]).toBe(verse);
      if (regle !== "payé par le jeu") expect(verse).toBe(cagnotte);
      const pres = regle !== "payé par le jeu" ? Math.min(...paris.filter((p) => p.mise > 0).map((p) => Math.abs(p.dit - resultat))) : 10;
      expect(reponse["winners"]).toBe(paris.filter((p) => p.mise > 0 && Math.abs(p.dit - resultat) <= pres).length);
      for (const [i, p] of paris.entries()) {
        expect(await un("select coalesce(gain, 0) as r from internal.predictions where week = $1 and user_id = $2", [semaine, p.id])).toBe(attendu[i]);
        const lignes = await un("select coalesce(jsonb_agg(jsonb_build_array(nature, montant)), '[]') as r from internal.stateres_mouvements where user_id = $1 and ref = $2", [p.id, `pronostic/${semaine}`]);
        expect(lignes).toEqual(attendu[i]! > 0 ? [[Math.abs(p.dit - resultat) <= pres ? "pronostic_gain" : "pronostic_rendu", attendu[i]]] : []);
      }
      expect((await un<number>("select coalesce(sum(montant), 0)::int as r from internal.stateres_mouvements")) - avant).toBe(verse);
      // Réglée une fois : un second envoi ne verse rien.
      expect(await un("select public.settle_predictions($1, $2) as r", [semaine, resultat + 1])).toMatchObject({ already: true, wins: resultat });
      expect((await un<number>("select coalesce(sum(montant), 0)::int as r from internal.stateres_mouvements")) - avant).toBe(verse);
    }
    for (const role of ["anon", "authenticated"]) expect(await un("select has_function_privilege($1, 'public.settle_predictions(date, integer)', 'execute') as r", [role])).toBe(false);
    expect(await un("select has_function_privilege('service_role', 'public.settle_predictions(date, integer)', 'execute') as r")).toBe(true);
    await db.close();
  });
});
