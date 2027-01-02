/**
 * Les cotes des paris : le jeu paie chaque mise dès la semaine du 4 janvier 2027 (migrations 20270102000100 et
 * 20270102001100) ; avant, la cagnotte allait aux plus près. Le calcul de l'écran, puis le même au serveur, sur le banc
 * PGlite de toutes les migrations du dépôt.
 */
import { describe, expect, it } from "vitest";
import { COTES, JEU_PAIE_DEPUIS, gainALaCote, gainDuPari, jeuPaie } from "../../src/lib/pronostics-cotes";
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

  it("commence un lundi, celui du 4 janvier 2027", () => {
    expect(new Date(`${JEU_PAIE_DEPUIS}T12:00:00Z`).getUTCDay()).toBe(1);
    expect([jeuPaie("2026-12-28"), jeuPaie("2027-01-04"), jeuPaie("2027-01-11")]).toEqual([false, true, true]);
  });
});

describe("les cotes des paris, au serveur", () => {
  it("paie comme l'écran l'annonce dès le 4 janvier 2027 ; avant, la cagnotte entière aux plus près", { timeout: 300_000 }, async () => {
    const db = await baseDeTest();
    const un = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
    expect(await un("select internal.prediction_jeu_paie_depuis()::text as r")).toBe(JEU_PAIE_DEPUIS);
    for (const ecart of [0, 1, 3, 4, 5, 6, 10, 11, 10_000])
      for (const mise of [1, 7, 10, 250, PREDICTION_STAKE_MAX]) expect(await un("select internal.prediction_gain($1, $2) as r", [mise, ecart])).toBe(gainDuPari(mise, ecart));
    const membres: string[] = [];
    for (let i = 0; i < 8; i++) membres.push(await nouveauMembre(db));
    const hasard = tirages(4012027);
    // Chaque essai prend sa semaine ; l'horloge du règlement avance avec elle. Dix semaines d'avant le 4 janvier, puis cinquante
    // payées par le jeu : les vraies dates, des deux côtés du changement.
    const jour = (n: number): string => new Date(Date.UTC(2027, 0, 4 + (n - 10) * 7)).toISOString().slice(0, 10);
    for (let n = 0; n < 60; n++) {
      const semaine = jour(n);
      const jeu = n >= 10;
      expect(jeuPaie(semaine)).toBe(jeu);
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
      const partage = partageDeLaCagnotte(paris.map((p) => ({ id: p.id, wins: p.dit, stake: p.mise, placedAt: p.pose })), resultat);
      const attendu = paris.map((p) => (jeu ? gainDuPari(p.mise, Math.abs(p.dit - resultat)) : (partage.get(p.id) ?? 0)));
      const verse = somme(attendu);
      expect(reponse["paid"]).toBe(verse);
      if (!jeu) expect(verse).toBe(cagnotte);
      const pres = jeu ? 10 : Math.min(...paris.filter((p) => p.mise > 0).map((p) => Math.abs(p.dit - resultat)));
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
