import { describe, expect, it } from "vitest";
import { bandesDeJours, colonne, finDeLOrdre, hauteurDuPrix, jourEnMots, joursEntre, lireCoursDuMarche, lireFicheDuCours, lireMesEchanges, mediane, partDuPrixBoutique, placeDuJour, pointsDuCours, rangee, variation, variationEnPoints, vendeurDeLObjet } from "../../src/lib/village/cours-du-marche";
import type { OffreDuMarche } from "../../src/lib/village/contrat";

describe("le cours du marché, en mots", () => {
  it("dit un prix en part du prix de la boutique, et rien quand l'un des deux manque", () => {
    expect(partDuPrixBoutique(150, 200)).toBe(75);
    expect(partDuPrixBoutique(200, 200)).toBe(100);
    expect(partDuPrixBoutique(1, 3)).toBe(33);
    expect(partDuPrixBoutique(2, 3)).toBe(66);
    expect(partDuPrixBoutique(199, 200)).toBe(99);
    // Plus de plafond : un prix peut passer la référence.
    expect(partDuPrixBoutique(500, 200)).toBe(250);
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

describe("le dessin des courbes lisses", () => {
  it("pose un point par jour de vente, à la médiane du jour comme au serveur, et rien hors des jours du cours", () => {
    expect(pointsDuCours([], "2026-11-14", "2026-11-29", 160, 52, 100)).toEqual([]);
    const points = pointsDuCours(
      [
        { jour: "2026-11-25", prix: 50 },
        { jour: "2026-11-20", prix: 80 },
        { jour: "2026-11-20", prix: 90 },
        { jour: "2026-11-01", prix: 10 },
      ],
      "2026-11-14",
      "2026-11-29",
      160,
      52,
      100,
    );
    expect(points.map((p) => [p.jour, p.prix])).toEqual([
      ["2026-11-20", 85],
      ["2026-11-25", 50],
    ]);
    expect(points[0]!.x).toBeCloseTo(placeDuJour("2026-11-20", "2026-11-14", "2026-11-29", 160));
    expect(points[0]!.y).toBeCloseTo(hauteurDuPrix(85, 100, 52));
    expect(points[1]!.y).toBeGreaterThan(points[0]!.y);
  });

  it("met le prix de la boutique en haut, zéro en bas, et garde les marges ; à la case près pour les mots", () => {
    expect(rangee(0, 100, 52)).toBe(49);
    expect(rangee(100, 100, 52)).toBe(2);
    expect(rangee(150, 100, 52)).toBe(2);
    expect(hauteurDuPrix(50, 100, 52)).toBeCloseTo(25.5);
    expect(colonne("2026-11-14", "2026-11-14", "2026-11-29", 160)).toBe(2);
    expect(colonne("2026-11-29", "2026-11-14", "2026-11-29", 160)).toBe(157);
    expect(placeDuJour("2026-11-15", "2026-11-14", "2026-11-29", 160)).toBeCloseTo(2 + 155 / 15);
    // Un cours d'un seul jour ne divise pas par zéro.
    expect(colonne("2026-11-29", "2026-11-29", "2026-11-29", 160)).toBe(2);
  });
});

describe("le vendeur au-dessus de la carte", () => {
  const offre = (id: number, objet: string, prix: number, vendeur: string): OffreDuMarche => ({ id, emplacement: "tete", objet, prix, vendeur, a_moi: false, expire_le: "2026-12-05T10:00:00Z" });
  const offres = [offre(4, "casque", 120, "Belen"), offre(2, "casque", 90, "Tarvos"), offre(7, "casque", 90, "Ogmios"), offre(3, "bonnet", 40, "Belen")];

  it("montre l'offre la moins chère de l'objet, à prix égal la plus ancienne, et compte les autres", () => {
    expect(vendeurDeLObjet(offres, { emplacement: "tete", objet: "casque" })).toEqual({ offre: offres[1], autres: 2 });
    expect(vendeurDeLObjet(offres, { emplacement: "tete", objet: "bonnet" })).toEqual({ offre: offres[3], autres: 0 });
  });

  it("ne montre personne pour un objet qu'on ne vend pas, même à un autre emplacement", () => {
    expect(vendeurDeLObjet(offres, { emplacement: "haut", objet: "casque" })).toBeNull();
    expect(vendeurDeLObjet([], { emplacement: "tete", objet: "casque" })).toBeNull();
  });

  it("dit les jours qui restent à une offre", () => {
    const maintenant = Date.parse("2026-11-29T10:00:00Z");
    expect(finDeLOrdre("2026-12-08T10:00:00Z", maintenant)).toBe("9 jours");
    expect(finDeLOrdre("2026-11-30T09:00:00Z", maintenant)).toBe("Dernier jour");
    expect(finDeLOrdre("2026-11-29T11:00:00Z", maintenant)).toBe("Dernier jour");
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

  it("lit les cadres et les effets (29 novembre 2026) : leur cours, leur fiche, ses doubles", () => {
    const lu = lireCoursDuMarche({ ...COURS, objets: [{ emplacement: "cadre", objet: "corde", prix_boutique: 200, ventes: [{ jour: "2026-11-29", prix: 150 }], offres: 1, meilleure_offre: 180, demandes: 0, exemplaires: 4, en_rayon: true }, ...COURS.objets] })!;
    expect(lu.objets).toEqual([expect.objectContaining({ emplacement: "cadre", objet: "corde", prixBoutique: 200, meilleureOffre: 180, exemplaires: 4, enRayon: true })]);
    const fiche = lireFicheDuCours({ ok: true, emplacement: "carte", objet: "arc-en-ciel", prix_boutique: 200, jours_en_rayon: ["2026-11-29"], offres: [], demandes: [{ prix: 120, nombre: 1 }], demande: { id: 7, prix: 120 }, possede: 3, vendables: 2 })!;
    expect(fiche).toMatchObject({ objet: { emplacement: "carte", objet: "arc-en-ciel" }, prixBoutique: 200, demande: { id: 7, prix: 120 }, possede: 3, vendables: 2 });
    expect(lireFicheDuCours({ ok: true, emplacement: "carte", objet: "inconnue", prix_boutique: 200 })).toBeNull();
    const miens = lireMesEchanges({
      ok: true,
      solde: 300,
      mis_de_cote: 0,
      offres: [{ id: 3, emplacement: "cadre", objet: "corde", prix: 180, expire_le: "2026-12-13T10:00:00+00:00" }],
      demandes: [],
      historique: [{ jour: "2026-11-29", emplacement: "carte", objet: "arc-en-ciel", prix: 150, sens: "achat" }],
      doubles: [{ emplacement: "cadre", objet: "corde", nombre: 1, prix_max: 200 }],
    })!;
    expect(miens.offres).toEqual([expect.objectContaining({ nom: "Corde", prix: 180 })]);
    expect(miens.historique).toEqual([expect.objectContaining({ nom: "Arc-en-ciel", sens: "achat" })]);
    expect(miens.doubles).toEqual([expect.objectContaining({ objet: "corde", quantite: 1, prixReference: 200 })]);
    // Un serveur d'avant : aucun double.
    expect(lireMesEchanges({ ok: true, solde: 0, mis_de_cote: 0 })!.doubles).toEqual([]);
  });

  it("refuse une réponse illisible ou un refus", () => {
    expect(lireCoursDuMarche(null)).toBeNull();
    expect(lireCoursDuMarche({ ok: false, error: "not_validated" })).toBeNull();
    expect(lireCoursDuMarche({ ...COURS, semaine: { ventes: -1 } })).toBeNull();
    expect(lireFicheDuCours({ ok: true, emplacement: "tete", objet: "inconnu", prix_boutique: 100 })).toBeNull();
    expect(lireMesEchanges({ ok: true, solde: "beaucoup", mis_de_cote: 0 })).toBeNull();
  });
});
