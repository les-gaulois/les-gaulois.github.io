import { describe, expect, it } from "vitest";
import { POCHETTES_GAGNEES } from "../../src/lib/village/contrat";
import { NOMS_ENTIERS, NOMS_SUR_L_ETAL, POCHETTES_DE_L_ETAL, boostersGagnesEnMots, gagneesDe, motsDesGagnees, pochetteDOuverture } from "../../src/lib/village/etal";

// L'étal des pochettes : ce qu'il range, ce qu'il ouvre à l'arrivée, ce qu'il écrit sur une étiquette.

describe("l'étal des pochettes", () => {
  it("porte toutes les pochettes que la loterie peut faire gagner et les boosters des cadres et des effets, chacune une fois, avec ses deux noms", () => {
    expect([...POCHETTES_DE_L_ETAL].sort()).toEqual([...POCHETTES_GAGNEES, "cadres", "effets", "fanions"].sort());
    expect(new Set(POCHETTES_DE_L_ETAL).size).toBe(POCHETTES_DE_L_ETAL.length);
    for (const id of POCHETTES_DE_L_ETAL) {
      expect(NOMS_SUR_L_ETAL[id].length).toBeGreaterThan(0);
      // L'étiquette tient sous une pochette sur un téléphone de 360 px.
      expect(NOMS_SUR_L_ETAL[id].length).toBeLessThanOrEqual(9);
      // « Les pochettes » s'appellent « Les boosters » à l'écran depuis le 21 novembre 2026 (fiche de projet « Mon Gaulois »).
      expect(NOMS_ENTIERS[id]).toMatch(/^Le booster /);
    }
  });

  it("ouvre la pochette surprise, ou la première gagnée à la loterie qui reste à ouvrir", () => {
    expect(pochetteDOuverture({})).toBe("surprise");
    expect(pochetteDOuverture({ familiers: 0 })).toBe("surprise");
    expect(pochetteDOuverture({ bannieres: 1 })).toBe("bannieres");
    expect(pochetteDOuverture({ modeles: 1, familiers: 2 })).toBe("familiers");
  });

  it("écrit les boosters offerts en mots, et rien sans aucun", () => {
    expect(motsDesGagnees(undefined)).toBeNull();
    expect(motsDesGagnees(0)).toBeNull();
    expect(motsDesGagnees(1)).toBe("1 offert");
    expect(motsDesGagnees(3)).toBe("3 offerts");
    expect(boostersGagnesEnMots({ surprise: 2, stateres: 1, modeles: 0 })).toEqual(["2 boosters surprises", "un booster de statères"]);
    expect(boostersGagnesEnMots({})).toEqual([]);
  });
});

describe("les boosters des cadres et des effets sur l'étal", () => {
  it("ne se gagnent jamais : aucun n'est offert, quoi que dise une réponse", () => {
    const bons = { cadres: 3, effets: 1, fanions: 2 } as unknown as Parameters<typeof gagneesDe>[0];
    expect(gagneesDe(bons, "fanions")).toBe(0);
    expect(gagneesDe(bons, "cadres")).toBe(0);
    expect(gagneesDe(bons, "effets")).toBe(0);
    expect(gagneesDe({ surprise: 2 }, "surprise")).toBe(2);
    expect(pochetteDOuverture(bons)).toBe("surprise");
    expect(boostersGagnesEnMots(bons)).toEqual([]);
  });
});
