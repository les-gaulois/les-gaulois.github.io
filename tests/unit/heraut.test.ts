import { describe, expect, it } from "vitest";
import { TENUE_DE_DEPART, casesDuGaulois } from "../../src/lib/gaulois";
import { dessinDuHeraut, rgbaDeLaPlanche } from "../../src/lib/heraut/dessin";

describe("le héraut des plaques de nouveautés", () => {
  const planche = dessinDuHeraut();

  it("est le Gaulois de départ, un carnyx en main, en quatre images de 48 × 64 cases", () => {
    expect([planche.largeur, planche.hauteur, planche.images.length]).toEqual([48, 64, 4]);
    expect(planche.images[0]).toEqual(casesDuGaulois({ ...TENUE_DE_DEPART, arme: "carnyx" }));
    for (const image of planche.images) {
      expect(image.length).toBe(48 * 64);
      for (const couleur of image) if (couleur !== null) expect(couleur).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("ne change que les jambes pour marcher, et que les yeux pour les fermer", () => {
    const [debout, gauche, droite, ferme] = planche.images as [(string | null)[], (string | null)[], (string | null)[], (string | null)[]];
    const rangees = (b: readonly (string | null)[]): number[] => debout.flatMap((c, i) => (c === b[i] ? [] : [Math.floor(i / 48)]));
    expect(gauche).not.toEqual(droite);
    for (const pose of [gauche, droite]) expect(Math.min(...rangees(pose))).toBeGreaterThanOrEqual(48);
    expect(Math.min(...rangees(ferme))).toBeGreaterThanOrEqual(18);
    expect(Math.max(...rangees(ferme))).toBeLessThanOrEqual(24);
  });

  it("se peint en planche, ses images côte à côte, transparent là où la case est vide", () => {
    const rgba = rgbaDeLaPlanche(planche);
    expect(rgba.length).toBe(48 * 4 * 64 * 4);
    planche.images.forEach((cases, rang) => {
      cases.forEach((couleur, i) => {
        const o = (Math.floor(i / 48) * 48 * 4 + rang * 48 + (i % 48)) * 4;
        const pixel = [...rgba.subarray(o, o + 4)];
        if (couleur === null) expect(pixel[3]).toBe(0);
        else expect(pixel).toEqual([parseInt(couleur.slice(1, 3), 16), parseInt(couleur.slice(3, 5), 16), parseInt(couleur.slice(5, 7), 16), 255]);
      });
    });
  });
});
