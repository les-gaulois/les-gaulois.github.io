import { describe, expect, it } from "vitest";
import { cheminDeLAire, cheminLisse, plusProche, type PointDuTrait } from "../../src/lib/village/trace-lisse";

/** Les morceaux du chemin : le départ, puis chaque courbe de Bézier (deux points de contrôle et l'arrivée). */
function morceaux(chemin: string): { depart: [number, number]; courbes: [number, number][][] } {
  const nombres = (t: string) => t.trim().split(/[\s,]+/).map(Number);
  const [m, ...c] = chemin.split("C");
  const [x, y] = nombres(m!.replace("M", ""));
  return {
    depart: [x!, y!],
    courbes: c.map((t) => {
      const n = nombres(t);
      return [
        [n[0]!, n[1]!],
        [n[2]!, n[3]!],
        [n[4]!, n[5]!],
      ];
    }),
  };
}

/** Un point de la courbe de Bézier cubique, à `t` de 0 à 1. */
const bezier = (a: number, b: number, c: number, d: number, t: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;

describe("le trait lisse des courbes du marché", () => {
  it("ne trace rien sans point, et un seul départ pour un seul point", () => {
    expect(cheminLisse([])).toBe("");
    expect(cheminLisse([[3, 4]])).toBe("M3 4");
    expect(cheminDeLAire([], 50)).toBe("");
  });

  it("passe par chaque point, dans l'ordre", () => {
    const points: PointDuTrait[] = [
      [0, 40],
      [10, 12],
      [25, 30],
      [40, 30],
      [60, 5],
    ];
    const { depart, courbes } = morceaux(cheminLisse(points));
    expect(depart).toEqual([0, 40]);
    expect(courbes.map((c) => c[2])).toEqual(points.slice(1));
  });

  it("ne montre jamais un prix au-dessus ou au-dessous de deux ventes voisines : pas de bosse inventée", () => {
    const points: PointDuTrait[] = [
      [0, 40],
      [4, 10],
      [30, 12],
      [34, 44],
      [80, 44],
      [90, 2],
    ];
    const { depart, courbes } = morceaux(cheminLisse(points));
    let avant = depart;
    courbes.forEach(([c1, c2, arrivee], i) => {
      const bas = Math.min(avant[1], arrivee![1]) - 1e-6;
      const haut = Math.max(avant[1], arrivee![1]) + 1e-6;
      for (let t = 0; t <= 1; t += 0.02) {
        const y = bezier(avant[1], c1![1], c2![1], arrivee![1], t);
        expect(y, `entre la vente ${i} et la suivante`).toBeGreaterThanOrEqual(bas);
        expect(y, `entre la vente ${i} et la suivante`).toBeLessThanOrEqual(haut);
      }
      avant = arrivee!;
    });
  });

  it("garde plat un prix qui ne change pas", () => {
    const { courbes } = morceaux(
      cheminLisse([
        [0, 20],
        [10, 20],
        [20, 20],
      ]),
    );
    for (const c of courbes) for (const [, y] of c) expect(y).toBe(20);
  });

  it("ferme l'aire au bas du dessin", () => {
    expect(
      cheminDeLAire(
        [
          [2, 10],
          [8, 4],
        ],
        30,
      ),
    ).toMatch(/ L8 30 L2 30 Z$/);
  });

  it("trouve le point le plus proche du viseur", () => {
    expect(plusProche([], 3)).toBe(-1);
    expect(plusProche([0, 10, 20], 14)).toBe(1);
    expect(plusProche([0, 10, 20], 16)).toBe(2);
  });
});
