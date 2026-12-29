import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { BOSS_DE_L_ACCUEIL, fabriquerLArmee, placerLesCavaliers, type MembreDeLArmee } from "../../src/lib/armee-accueil";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";

const membre = (nom: string, plus: Partial<MembreDeLArmee> = {}): MembreDeLArmee => ({ nom, victoires: 10, tenue: TENUE_DE_DEPART, familier: null, geste: false, ...plus });

describe("l'armée du haut de l'accueil", () => {
  it("fait tenir chaque dessin dans la planche, sans que deux se touchent", async () => {
    const { planche, donnees: d } = await fabriquerLArmee([membre("A", { geste: true }), membre("B", { victoires: null }), membre("C", { familier: "loup-gris" })]);
    const { width, height } = await sharp(planche).metadata();
    expect([width, height]).toEqual([d.L, d.H]);
    for (const [x, y, w, h] of d.f) expect(x > 0 && y > 0 && x + w < d.L && y + h < d.H).toBe(true);
    const touche = d.f.some(([x, y, w, h], i) => d.f.slice(i + 1).some(([X, Y, W, H]) => x < X + W && X < x + w && y < Y + H && Y < y + h));
    expect(touche).toBe(false);
    // Repos et huit images de course pour chacun, quatorze de plus pour une arme qui s'anime
    expect(d.f).toHaveLength(d.gens.length * 9 + 14);
    for (const g of d.gens) expect(d.f[g.i + 8]).toBeDefined();
    // Un nombre de victoires inconnu n'est pas zéro
    expect(d.gens.find((g) => g.n === "B")?.v).toBeNull();
  });
  it("met le membre sur sa monture, et ne donne pas de nom de joueur aux autres cavaliers", async () => {
    const { donnees: d } = await fabriquerLArmee([membre("A"), membre("C", { familier: "loup-gris", victoires: 42 })]);
    const cavaliers = d.gens.filter((g) => g.cav);
    expect(d.gens.filter((g) => !g.cav).map((g) => g.n)).toEqual(["A"]);
    expect(cavaliers).toHaveLength(10);
    expect(cavaliers.filter((g) => !g.anonyme).map((g) => [g.n, g.v, g.id])).toEqual([["C", 42, "loup-gris"]]);
    expect(cavaliers.filter((g) => g.anonyme).every((g) => g.v === null)).toBe(true);
  });
  it("donne une place à terre à une monture sans place à elle, jamais deux fois la même", () => {
    const p = placerLesCavaliers([membre("A", { familier: "loup-gris" }), membre("B", { familier: "loup-gris" }), membre("C", { familier: "ane-gris" }), membre("D", { familier: "hibou" })]);
    expect([...p.values()].map((m) => m.nom).sort()).toEqual(["A", "B", "C"]);
    expect(p.get("loup-gris")?.nom).toBe("A");
    expect(p.has("dragon-rouge") || p.has("griffon")).toBe(false);
  });
  it("sans aucun Gaulois relevé, garde ses cavaliers et ses boss", async () => {
    const { donnees: d } = await fabriquerLArmee([]);
    expect(d.gens.every((g) => g.anonyme === 1)).toBe(true);
    expect(d.boss.map((b) => b.id)).toEqual([...BOSS_DE_L_ACCUEIL]);
    for (const b of d.boss) {
      expect([b.c.length, b.nu.length]).toEqual([48 * 64, 48 * 64]);
      expect(b.titre).not.toBe("");
    }
  });
});
