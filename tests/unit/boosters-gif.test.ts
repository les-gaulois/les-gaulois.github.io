import { describe, expect, it } from "vitest";
import { EVENTAIL } from "../../src/lib/boosters-discord";
import { ordreDuManege, OUVERTURES, SCENE, vuesDuPanneau } from "../../src/lib/boosters-gif";
import { objetsDesBoosters } from "../../src/lib/boosters-objets";

describe("le panneau des boosters en GIF", () => {
  it("montre les neuf boosters, et n'ouvre que sur de vrais objets de leur sorte", () => {
    expect([...ordreDuManege()].sort()).toEqual([...EVENTAIL].sort());
    // Les trois qui s'ouvrent sont à un tiers de tour l'un de l'autre.
    expect(OUVERTURES.map((o) => ordreDuManege().indexOf(o.sorte))).toEqual([0, 3, 6]);
    const objets = objetsDesBoosters();
    for (const o of OUVERTURES) expect(objets.some((x) => x.genre === o.genre && x.id === o.id), o.id).toBe(true);
    const genres = { familiers: "familier", modeles: "modele" } as const;
    for (const o of OUVERTURES) if (o.sorte !== "surprise") expect(o.genre).toBe(genres[o.sorte]);
  });
  it("chaque vue remplit toute l'image, et la boucle reste entre 5 et 20 secondes", () => {
    const { vues, durees } = vuesDuPanneau();
    expect(durees).toHaveLength(vues.length);
    const total = durees.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(5000);
    expect(total).toBeLessThan(20_000);
    for (const v of vues) {
      expect([v.width, v.height]).toEqual([SCENE.largeur, SCENE.hauteur]);
      expect(v.data.every((x, i) => i % 4 !== 3 || x === 255)).toBe(true);
    }
  });
});
