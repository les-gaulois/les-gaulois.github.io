/** Les tailles de groupe d'une partie du clan (src/lib/taille-de-groupe.ts). */
import { describe, expect, it } from "vitest";
import { GROUP_LABELS, GROUP_SIZES, groupOf } from "../../src/lib/taille-de-groupe";

describe("la taille de groupe", () => {
  it("range une partie selon le nombre de Gaulois, quatre et plus ensemble", () => {
    expect([0, 1, 2, 3, 4, 9].map(groupOf)).toEqual(["1", "1", "2", "3", "4", "4"]);
  });

  it("a un nom pour chaque taille", () => {
    expect(GROUP_SIZES.map((t) => GROUP_LABELS[t])).toEqual(["Seul", "À 2", "À 3", "À 4 et plus"]);
  });
});
