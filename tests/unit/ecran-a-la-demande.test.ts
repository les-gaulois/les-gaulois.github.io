import { describe, expect, it } from "vitest";
import { ENTRE_DEUX_RECHARGEMENTS, fautIlRecharger } from "../../src/lib/ecran-a-la-demande";

describe("un écran du jeu qui ne se charge pas", () => {
  const t = 1_800_000_000_000;
  it("recharge la page la première fois", () => {
    expect(fautIlRecharger(t, null, true)).toBe(true);
    expect(fautIlRecharger(t, "illisible", true)).toBe(true);
  });
  it("ne tourne jamais en rond", () => {
    expect(fautIlRecharger(t, String(t - 2000), true)).toBe(false);
    expect(fautIlRecharger(t, String(t - ENTRE_DEUX_RECHARGEMENTS), true)).toBe(true);
  });
  it("garde la page hors ligne", () => {
    expect(fautIlRecharger(t, null, false)).toBe(false);
  });
});
