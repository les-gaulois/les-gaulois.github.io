import { describe, expect, it } from "vitest";
import { bandesDeJours, colonne, jourEnMots, joursEntre, lireCoursDuMarche, lireFicheDuCours, lireMesEchanges, marches, mediane, partDuPrixBoutique, rangee, trait, variation, variationEnPoints } from "../../src/lib/village/cours-du-marche";

describe("le cours du marché, en mots", () => {
  it("dit un prix en part du prix de la boutique, et rien quand l'un des deux manque", () => {
    expect(partDuPrixBoutique(150, 200)).toBe(75);
    expect(partDuPrixBoutique(200, 200)).toBe(100);
    expect(partDuPrixBoutique(1, 3)).toBe(33);
    expect(partDuPrixBoutique(2, 3)).toBe(66);
    expect(partDuPrixBoutique(199, 200)).toBe(99);
    expect(partDuPrixBoutique(0, 200)).toBe(0);
    expect(partDuPrixBoutique(-5, 200)).toBeNull();
    expect(partDuPrixBoutique(null, 200)).toBeNull();
    expect(partDuPrixBoutique(150, null)).toBeNull();
    expect(partDuPrixBoutique(150, 0)).toBeNull();
  });

  it("dit une tendance en mots, jamais avec des signes, et rien sans comparaison", () => {
    expect(variation(100, 112)).toEqual({ sens: "hausse", mots: "12 % plus cher", ecart: 12 });
    expect(variation(100, 92)).toEqual({ sens: "baisse", mots: "8 % moins cher", ecart: -8 });
    expect(variation(100, 100)?.mots).toBe("Sans changement");
    expect(variation(null, 100)).toBeNull();
    expect(variation(100, null)).toBeNull();
    expect(variationEnPoints(80, 88)).toEqual({ sens: "hausse", mots: "8 points de plus" });
    expect(variationEnPoints(80, 79)).toEqual({ sens: "baisse", mots: "1 point de moins" });
    for (const v of [variation(100, 112), variation(100, 92), variationEnPoints(80, 88)]) expect(v!.mots).not.toMatch(/[+=÷>]/);
  });

  it("dit les jours comme on les dit", () => {
    expect(jourEnMots("2026-11-29", "2026-11-29")).toBe("aujourd'hui");
    expect(jourEnMots("2026-11-28", "2026-11-29")).toBe("hier");
    expect(jourEnMots("2026-11-14", "2026-11-29")).toBe("le 14 nov.");
    expect(jourEnMots("2026-12-01", "2026-12-02")).toBe("hier");
    expect(joursEntre("2026-11-28", "2026-12-02")).toBe(4);
  });

  it("prend la médiane, arrondie, et rien pour une liste vide", () => {
    expect(mediane([])).toBeNull();
    expect(mediane([80, 90])).toBe(85);
    expect(mediane([3, 1, 2])).toBe(2);
  });

  it("range les jours en rayon en bandes de jours qui se suivent", () => {
    expect(bandesDeJours([])).toEqual([]);
    expect(bandesDeJours(["2026-11-25", "2026-11-14", "2026-11-15", "2026-11-26", "2026-11-15"])).toEqual([
      { de: "2026-11-14", a: "2026-11-15" },
      { de: "2026-11-25", a: "2026-11-26" },
    ]);
  });
});

describe("le dessin des courbes en cases", () => {
  it("trace un trait case par case, sans trou, d'un bout à l'autre", () => {
    const cases = trait(0, 0, 5, 2);
    expect(cases[0]).toEqual([0, 0]);
    expect(cases.at(-1)).toEqual([5, 2]);
    for (let i = 1; i < cases.length; i++) {
      expect(Math.abs(cases[i]![0] - cases[i - 1]![0])).toBeLessThanOrEqual(1);
      expect(Math.abs(cases[i]![1] - cases[i - 1]![1])).toBeLessThanOrEqual(1);
    }
  });

  it("trace le dernier prix connu en marches, la médiane d'un jour comme au serveur, jusqu'à aujourd'hui", () => {
    expect(marches([], "2026-11-14", "2026-11-29", 160, 52, 100)).toEqual([]);
    const points = marches(
      [
        { jour: "2026-11-20", prix: 80 },
        { jour: "2026-11-20", prix: 90 },
        { jour: "2026-11-25", prix: 50 },
        { jour: "2026-11-01", prix: 10 },
      ],
      "2026-11-14",
      "2026-11-29",
      160,
      52,
      100,
    );
    const y85 = rangee(85, 100, 52);
    const y50 = rangee(50, 100, 52);
    expect(points).toEqual([
      [colonne("2026-11-20", "2026-11-14", "2026-11-29", 160), y85],
      [colonne("2026-11-25", "2026-11-14", "2026-11-29", 160), y85],
      [colonne("2026-11-25", "2026-11-14", "2026-11-29", 160), y50],
      [157, y50],
    ]);
  });

  it("met le prix de la boutique en haut, zéro en bas, et garde les marges", () => {
    expect(rangee(0, 100, 52)).toBe(49);
    expect(rangee(100, 100, 52)).toBe(2);
    expect(rangee(150, 100, 52)).toBe(2);
    expect(colonne("2026-11-14", "2026-11-14", "2026-11-29", 160)).toBe(2);
    expect(colonne("2026-11-29", "2026-11-14", "2026-11-29", 160)).toBe(157);
    // Un cours d'un seul jour ne divise pas par zéro.
    expect(colonne("2026-11-29", "2026-11-29", "2026-11-29", 160)).toBe(2);
  });
});

describe("la lecture des réponses du serveur", () => {
  const COURS = {
    ok: true,
    lu_le: "2026-11-29T13:05:00+00:00",
    depuis: "2026-11-14",
    aujourdhui: "2026-11-29",
    semaine: { ventes: 2, stateres: 170, ventes_avant: 1, stateres_avant: 60 },
    par_jour: [{ jour: "2026-11-29", ventes: 2, stateres: 170 }, { jour: "pas un jour" }],
    par_rarete: [{ rarete: "commun", part_7: 85, part_avant: null, jours: [{ jour: "2026-11-29", part: 85, ventes: 2 }] }, { rarete: "divin", part_7: 1, jours: [] }],
    objets: [
      { emplacement: "tete", objet: "inconnu-du-catalogue", ventes: [] },
      { emplacement: "ailleurs", objet: "x" },
    ],
  };

  it("lit le cours, et saute ce qui n'est pas au catalogue du marché", () => {
    const lu = lireCoursDuMarche(COURS)!;
    expect(lu.semaine).toEqual({ ventes: 2, stateres: 170, ventesAvant: 1, stateresAvant: 60 });
    expect(lu.parJour).toEqual([{ jour: "2026-11-29", ventes: 2, stateres: 170 }]);
    expect(lu.parRarete.map((r) => r.rarete)).toEqual(["commun"]);
    expect(lu.objets).toEqual([]);
  });

  it("refuse une réponse illisible ou un refus", () => {
    expect(lireCoursDuMarche(null)).toBeNull();
    expect(lireCoursDuMarche({ ok: false, error: "not_validated" })).toBeNull();
    expect(lireCoursDuMarche({ ...COURS, semaine: { ventes: -1 } })).toBeNull();
    expect(lireFicheDuCours({ ok: true, emplacement: "tete", objet: "inconnu", prix_boutique: 100 })).toBeNull();
    expect(lireMesEchanges({ ok: true, solde: "beaucoup", mis_de_cote: 0 })).toBeNull();
  });
});
