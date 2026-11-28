/**
 * Le moteur de « La grande table » (src/lib/village/casino/grande-table.ts) : des parties entières jouées au hasard, où
 * aucun jeton ne se perd ni ne se crée ; les mains et leurs noms ; les blindes ; les pots d'à-côté. Le serveur SQL est
 * comparé à ce moteur dans grande-table-serveur.test.ts.
 */
import { describe, expect, it } from "vitest";
import { blindesDeLaDonne, DONNES_AU_PLUS, gestesPermis, jouer, meilleureMain, nomDeLaMain, ouvrirLaDonne, potsDeLaDonne, type Geste } from "../../src/lib/village/casino/grande-table";
import type { CarteDuPoker } from "../../src/lib/village/casino/poker";

const c = (r: number, e: number): CarteDuPoker => ({ r, e });
function hasard(graine: number): () => number {
  let g = graine;
  return () => {
    g = (g * 1103515245 + 12345) % 2147483648;
    return g / 2147483648;
  };
}
const battre = (rnd: () => number): number[] => {
  const a = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

describe("le moteur de la grande table", () => {
  it("1 000 parties au hasard : les jetons ne se perdent ni ne se créent, chaque donne finit", () => {
    const rnd = hasard(42);
    let abattages = 0;
    let cotes = 0;
    for (let k = 0; k < 1000; k++) {
      let tapis: (number | null)[] = [0, 1, 2, 3, 4, 5].map((p) => (p < 2 || rnd() < 0.6 ? 200 : null));
      const total = tapis.reduce<number>((s, t) => s + (t ?? 0), 0);
      let bouton = -1;
      for (let n = 1; n <= DONNES_AU_PLUS && tapis.filter((t) => t && t > 0).length >= 2; n++) {
        const d = ouvrirLaDonne(tapis, n, bouton, battre(rnd));
        for (let garde = 0; !d.fini; garde++) {
          expect(garde).toBeLessThan(200);
          const p = d.aQui!;
          const g = gestesPermis(d, p)!;
          const r = rnd();
          let geste: Geste = g.parole ? "parole" : g.suivre !== null ? "suivre" : "tapis";
          let montant = 0;
          if (r < 0.15 && g.coucher) geste = "coucher";
          else if (r < 0.3 && g.relancer) {
            geste = "relancer";
            montant = g.relancer.min + Math.floor(rnd() * (g.relancer.max - g.relancer.min));
          } else if (r < 0.36) geste = "tapis";
          expect(jouer(d, p, geste, montant)).toBe(true);
        }
        if (d.gains.some((x) => x.main)) abattages++;
        if (new Set(d.gains.map((x) => x.pot)).size > 1) cotes++;
        tapis = d.joueurs.map((j) => (j ? j.tapis : null));
        expect(tapis.reduce<number>((s, t) => s + (t ?? 0), 0)).toBe(total);
        bouton = d.bouton;
      }
    }
    expect(abattages).toBeGreaterThan(1000);
    expect(cotes).toBeGreaterThan(100);
  });

  it("les mains et leurs noms", () => {
    const nom = (cs: CarteDuPoker[]): string => nomDeLaMain(meilleureMain(cs));
    expect(nom([c(0, 0), c(0, 1), c(12, 2), c(12, 3), c(4, 0), c(5, 1), c(7, 2)])).toBe("Deux paires, as et rois");
    expect(nom([c(0, 0), c(1, 0), c(2, 0), c(3, 0), c(4, 0), c(9, 1), c(9, 2)])).toBe("Quinte flush au 5");
    expect(nom([c(11, 0), c(11, 1), c(11, 2), c(3, 0), c(3, 1), c(9, 1), c(8, 2)])).toBe("Full aux dames par les 4");
    expect(nom([c(0, 0), c(9, 0), c(10, 0), c(11, 0), c(12, 0), c(1, 1), c(2, 2)])).toBe("Quinte flush royale");
    expect(nom([c(8, 0), c(7, 1), c(6, 2), c(5, 3), c(4, 0), c(0, 1), c(12, 2)])).toBe("Quinte au 9");
    expect(nom([c(0, 0), c(0, 1), c(0, 2), c(0, 3), c(4, 0)])).toBe("Carré d'as");
    expect(nom([c(12, 1), c(3, 1), c(5, 1), c(7, 1), c(9, 1), c(1, 0), c(2, 2)])).toBe("Couleur au roi");
    // Une paire d'as bat une paire de rois ; à paire égale, la plus haute carte d'à côté.
    expect(meilleureMain([c(0, 0), c(0, 1), c(2, 2), c(5, 0), c(8, 1)]).valeur).toBeGreaterThan(meilleureMain([c(12, 0), c(12, 1), c(2, 2), c(5, 0), c(8, 1)]).valeur);
    expect(meilleureMain([c(4, 0), c(4, 1), c(12, 2), c(5, 0), c(8, 1)]).valeur).toBeGreaterThan(meilleureMain([c(4, 2), c(4, 3), c(11, 2), c(5, 1), c(8, 3)]).valeur);
  });

  it("les blindes doublent toutes les trois donnes", () => {
    expect([1, 3, 4, 6, 7, 10, 13, 15].map(blindesDeLaDonne)).toEqual([[5, 10], [5, 10], [10, 20], [10, 20], [20, 40], [40, 80], [80, 160], [80, 160]]);
  });

  it("un tapis court fait un pot d'à-côté que le court ne peut pas gagner", () => {
    // Tout le monde à tapis avant le flop.
    const e = ouvrirLaDonne([50, 300, 300, null, null, null], 1, -1, [...Array(52).keys()]);
    while (!e.fini) jouer(e, e.aQui!, "tapis");
    const pots = potsDeLaDonne(e);
    expect(pots.map((p) => [p.montant, p.places])).toEqual([
      [150, [0, 1, 2]],
      [500, [1, 2]],
    ]);
    expect(e.gains.reduce((s, g) => s + g.montant, 0)).toBe(650);
  });
});
