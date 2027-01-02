import { describe, expect, it } from "vitest";
import { NATURES, filtrerLeReleve, ligneDuReleve, lireReleve, totauxParFamille } from "../../src/lib/village/releve-stateres";

// Les sortes de mouvements relevées sur le vrai projet le 20 décembre 2026 (connecteur Supabase, agrégat sans nom), hors
// essais du mode GOD et des tests, que le serveur ne rend pas au relevé.
const NATURES_DU_SERVEUR = [
  "casino_mise", "victoire", "casino_gain", "pochette", "coffre_mise", "loterie_pochette", "pochette_stateres", "pochette_stateres_gain", "achat",
  "duel_mise", "points_doubles", "duel_gain", "marche_achat", "marche_vente", "coffre_gain", "pronostic_mise", "don", "loterie_lot", "coffre_part",
  "loterie_billet", "coffre_prime", "revente", "coffre_indice", "pronostic_gain", "marche_demande_rendue", "marche_demande", "gravure",
  "prix_baisse_rendu", "duel_rendu", "grande_table_cave", "grande_table_cave_rendue", "main_jeton",
  "parrain_mise", "parrain_rendu", "parrain_gain",
];

const reponse = {
  ok: true,
  jours_lus: 30,
  solde: 4820,
  gagne: 1380,
  depense: 1100,
  jours: [
    { jour: "2026-12-20", lignes: [{ nature: "pochette", n: 2, montant: -800 }, { nature: "victoire", n: 3, montant: 1200 }] },
    { jour: "2026-12-19", lignes: [{ nature: "casino_mise", n: 6, montant: -300 }, { nature: "casino_gain", n: 1, montant: 180 }, { nature: "x_inconnue", n: 1, montant: 0 }] },
    { jour: "pas une date", lignes: [{ nature: "don", n: 1, montant: 5 }] },
  ],
};

describe("le relevé de « Mes statères »", () => {
  it("nomme chaque sorte que le serveur écrit, sans « Autre mouvement »", () => {
    for (const nature of NATURES_DU_SERVEUR) expect(NATURES[nature], nature).toBeDefined();
  });

  it("garde une sorte inconnue, comptée sous « Autre »", () => {
    expect(ligneDuReleve("nouvelle_sorte", 2, -50)).toEqual({ nature: "nouvelle_sorte", famille: "autre", mot: "Autre mouvement", n: 2, montant: -50 });
  });

  it("lit la réponse du serveur et laisse de côté une ligne ou un jour illisible", () => {
    const r = lireReleve(reponse)!;
    expect(r).toMatchObject({ joursLus: 30, solde: 4820, gagne: 1380, depense: 1100 });
    expect(r.jours.map((j) => j.jour)).toEqual(["2026-12-20", "2026-12-19"]);
    expect(r.jours[1]!.lignes.map((l) => l.nature)).toEqual(["casino_mise", "casino_gain"]);
    expect(lireReleve({ ok: true })).toBeNull();
    expect(lireReleve(null)).toBeNull();
  });

  it("additionne chaque famille, la plus grosse dépense d'abord", () => {
    const t = totauxParFamille(lireReleve(reponse)!);
    expect(t.map((f) => [f.famille, f.depense, f.gagne])).toEqual([
      ["boosters", 800, 0],
      ["casino", 300, 180],
      ["victoires", 0, 1200],
    ]);
  });

  it("filtre les dépenses ou les gains, et retire un jour vide", () => {
    const jours = lireReleve(reponse)!.jours;
    expect(filtrerLeReleve(jours, "tout")).toEqual(jours);
    expect(filtrerLeReleve(jours, "gains").flatMap((j) => j.lignes.map((l) => l.montant))).toEqual([1200, 180]);
    expect(filtrerLeReleve(jours, "depenses").flatMap((j) => j.lignes.map((l) => l.montant))).toEqual([-800, -300]);
    expect(filtrerLeReleve([{ jour: "2026-12-18", lignes: [ligneDuReleve("don", 1, 10)] }], "depenses")).toEqual([]);
  });
});
