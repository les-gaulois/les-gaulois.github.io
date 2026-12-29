import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CASINO } from "../../src/lib/jeu/scenes/salle-du-casino.js";
import { JEUX } from "../../src/lib/jeu/scenes/scenes-du-hall.js";

// Le hall vivant de « Mon Gaulois » (29 décembre 2026) : ses scènes sont en JavaScript, leurs types écrits à part. Ce test
// tient les deux ensemble, sans navigateur : il ne dessine rien.
const TYPES = readFileSync("src/lib/jeu/scenes/types.ts", "utf8");
const SCENES = ["scenes-du-hall", "arene-du-duel", "theatre-de-la-loterie", "salle-du-tresor"].map((f) => readFileSync(`src/lib/jeu/scenes/${f}.js`, "utf8")).join("\n");

describe("les scènes du hall", () => {
  it("chaque partie dessinée à part a sa scène", () => {
    for (const id of ["duel", "boosters", "marche", "pass", "forge", "loterie", "vitrine"]) expect(typeof JEUX[id], id).toBe("function");
  });

  it("chaque outil promis par les types existe", () => {
    const outils = /export interface Outils \{([\s\S]*?)\n\}/.exec(TYPES)![1]!;
    const noms = [...outils.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]!);
    expect(noms.length).toBeGreaterThan(15);
    for (const nom of noms) expect((JEUX.G2 as unknown as Record<string, unknown>)[nom], nom).toBeDefined();
  });

  it("la salle du casino répond à ses types", () => {
    for (const nom of ["taille", "dessiner", "plus"] as const) expect(typeof CASINO[nom], nom).toBe("function");
  });

  it("chaque paysage d'une scène est publié", () => {
    const noms = [...SCENES.matchAll(/(?:decor\(x, W, H, |fond\()"([\w-]+)"/g)].map((m) => m[1]!);
    // Le camp (le duel depuis qu'il se joue sur la terre ferme), la plaine, et le village derrière le théâtre de la loterie.
    expect(new Set(noms).size).toBe(3);
    for (const nom of noms) expect(existsSync(`public/paysages/scenes/${nom}.webp`), nom).toBe(true);
  });
});
