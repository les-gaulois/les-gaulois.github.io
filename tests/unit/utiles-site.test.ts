import { describe, expect, it, vi } from "vitest";

const partie = (n: number, jeu: string | null) => ({ partie: `p${n}`, debut: `2026-12-2${n}T20:00:00Z`, jeu, bilan: true });
const lus: string[] = [];
vi.mock("../../src/lib/data", () => ({
  loadFilms: () => ({ fait: "2026-12-26T12:00:00Z", films: [partie(5, null), partie(4, "https://exemple.test/jeu"), { ...partie(3, null), bilan: false }] }),
  loadBilan: (p: string) => {
    lus.push(p);
    return { format: 1, partie: p, gaulois: [] };
  },
  loadMembers: () => null,
}));

describe("le classement « Les plus utiles »", () => {
  it("compte le bilan d'une partie sans replay : une panne du lecteur du jeu ne vide pas le classement", async () => {
    const { classementDuSite } = await import("../../src/lib/rejeu/utiles-site");
    const c = classementDuSite();
    expect(lus).toEqual(["p5", "p4"]);
    expect(c.depuis).toBe("2026-12-24T20:00:00Z");
  });
});
