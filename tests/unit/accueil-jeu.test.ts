import { describe, expect, it } from "vitest";
import { gauloisEnVedette, rangDeRarete, type GauloisDeLAccueil } from "../../src/lib/accueil-jeu";

const g = (id: string, rarete: string | null, victoires: number | null): GauloisDeLAccueil => ({ id, pseudo: id.toUpperCase(), rarete, victoires });

describe("les Gaulois mis en avant sur l'accueil", () => {
  it("montre les plus hautes raretés, puis le plus de victoires, sans doublon", () => {
    const vedettes = gauloisEnVedette([g("a", "legendaire", 100), g("b", "divin", 2), g("c", "legendaire", 300), g("d", "commun", 900)]);
    expect(vedettes.map((v) => v.id)).toEqual(["b", "c"]);
  });

  it("écarte les Gaulois sans rareté, et rend moins s'il en manque", () => {
    expect(gauloisEnVedette([g("a", null, 50), g("b", "commun", 1)]).map((v) => v.id)).toEqual(["b"]);
    expect(gauloisEnVedette([])).toEqual([]);
  });

  it("connaît le rang des raretés", () => {
    expect(rangDeRarete("commun")).toBe(0);
    expect(rangDeRarete("divin")).toBe(5);
    expect(rangDeRarete(null)).toBe(-1);
    expect(rangDeRarete("inconnue")).toBe(-1);
  });
});
