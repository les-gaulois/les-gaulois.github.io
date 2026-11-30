/**
 * Les boosters des cadres et des effets, côté page (`src/lib/village/boosters-cosmetiques.ts`) : le prix et les chances sont
 * ceux de la migration, la valeur moyenne reste au-dessus du prix, et les réponses du serveur se lisent ou s'écartent.
 */
import { describe, expect, it } from "vitest";
import { SORTES_DE_BOOSTER, paquetDuBooster } from "../../src/lib/jeu/boosters-dessins";
import {
  BOOSTER_COSMETIQUES,
  RARETES_COSMETIQUES,
  lireBoostersCosmetiques,
  lireOuvertureCosmetique,
  refusDuBoosterCosmetique,
  valeurMoyenne,
} from "../../src/lib/village/boosters-cosmetiques";
import { BANNIERES, estDeLaPochette } from "../../supabase/functions/code-discord/bannieres/index";
import { BANNIERES_DU_BOOSTER, banniereDuBoosterParId } from "../../src/lib/village/bannieres-du-booster";
import { NOMBRE_DE_BANNIERES_DU_BOOSTER, choseDuCatalogue } from "../../src/lib/village/boosters-cosmetiques";
import { CADRES } from "../../src/lib/village/cadres";
import { CARTES } from "../../src/lib/village/cartes";
import { texteDeMigration } from "./banc-pglite";

const MIGRATION = texteDeMigration("20261130000100_boosters_des_cadres_et_des_effets.sql");
const VALEURS = { commun: 200, "peu-commun": 500, epique: 1000, mystique: 2000, legendaire: 5000 };

const reponse = (o: Record<string, unknown> = {}) => ({
  ok: true,
  solde: 1200,
  peut_acheter: true,
  god: false,
  prix: 400,
  chances: { commun: 50, "peu-commun": 30, epique: 13, mystique: 5, legendaire: 2 },
  valeurs: { ...VALEURS, divin: 10000 },
  cadre: { possedes: ["corde", "soleil"], doubles: { corde: 2 } },
  carte: { possedes: [], doubles: {} },
  banniere: { possedes: ["ligne-de-front"], doubles: {} },
  ...o,
});

describe("les boosters des cadres et des effets", () => {
  it("ont le prix et les chances du serveur", () => {
    expect(MIGRATION).toContain(`select ${BOOSTER_COSMETIQUES.prix}\n`);
    RARETES_COSMETIQUES.forEach((rarete, i) => {
      expect(MIGRATION).toContain(`('${rarete}', ${i + 1}, ${BOOSTER_COSMETIQUES.chances[rarete]}::numeric)`);
    });
    expect(RARETES_COSMETIQUES.reduce((s, r) => s + BOOSTER_COSMETIQUES.chances[r], 0)).toBe(100);
  });

  it("restent un pari juste aux prix d'aujourd'hui : 580 statères en moyenne pour 400", () => {
    expect(valeurMoyenne(BOOSTER_COSMETIQUES.chances, VALEURS)).toBeCloseTo(580, 6);
    expect(valeurMoyenne(BOOSTER_COSMETIQUES.chances, VALEURS)).toBeGreaterThanOrEqual(BOOSTER_COSMETIQUES.prix);
  });

  it("ont chacun des cadres et des effets de chaque rareté à donner", () => {
    for (const rarete of RARETES_COSMETIQUES) {
      expect(CADRES.some((c) => c.rarete === rarete), `cadre ${rarete}`).toBe(true);
      expect(CARTES.some((c) => c.rarete === rarete), `effet ${rarete}`).toBe(true);
    }
  });

  it("ont leurs deux paquets, à la taille des autres", () => {
    expect(SORTES_DE_BOOSTER).toContain("cadres");
    expect(SORTES_DE_BOOSTER).toContain("effets");
    for (const sorte of ["cadres", "effets"] as const) {
      const p = paquetDuBooster(sorte);
      expect([p.width, p.height]).toEqual([60, 88]);
    }
  });

  it("lisent la réponse de get_boosters_cosmetiques", () => {
    const mes = lireBoostersCosmetiques(reponse());
    expect(mes).not.toBeNull();
    expect(mes!.prix).toBe(400);
    expect(mes!.peutAcheter).toBe(true);
    expect(mes!.valeurs.legendaire).toBe(5000);
    expect(mes!.cadre).toEqual({ possedes: ["corde", "soleil"], doubles: { corde: 2 } });
    expect(lireBoostersCosmetiques(reponse({ ok: false }))).toBeNull();
    expect(lireBoostersCosmetiques(reponse({ chances: { commun: 50, "peu-commun": 30, epique: 13, mystique: 5, legendaire: 3 } }))).toBeNull();
    expect(lireBoostersCosmetiques(reponse({ cadre: { possedes: ["Corde"], doubles: {} } }))).toBeNull();
    expect(lireBoostersCosmetiques(reponse({ carte: { possedes: [], doubles: { bulles: 0 } } }))).toBeNull();
    expect(lireBoostersCosmetiques(reponse({ solde: -1 }))).toBeNull();
  });

  it("lisent une ouverture, et écartent une chose inconnue ou mal rangée", () => {
    const bon = { ok: true, solde: 800, genre: "cadre", chose: "soleil", rarete: "legendaire", double: false, doubles: 0 };
    expect(lireOuvertureCosmetique(bon)).toEqual({ solde: 800, genre: "cadre", chose: "soleil", rarete: "legendaire", double: false, doubles: 0 });
    expect(lireOuvertureCosmetique({ ...bon, genre: "carte", chose: "supernova" })).not.toBeNull();
    expect(lireOuvertureCosmetique({ ...bon, double: true, doubles: 2 })?.doubles).toBe(2);
    expect(lireOuvertureCosmetique({ ...bon, double: true, doubles: 0 })).toBeNull();
    expect(lireOuvertureCosmetique({ ...bon, chose: "inconnu" })).toBeNull();
    expect(lireOuvertureCosmetique({ ...bon, rarete: "commun" })).toBeNull();
    expect(lireOuvertureCosmetique({ ...bon, genre: "banniere" })).toBeNull();
  });

  it("disent chaque refus en mots", () => {
    for (const code of ["solde_insuffisant", "prix_change", "mode_god", "not_validated", "no_gaulois", "rate_limited", "suspended", "not_signed_in", "network"]) {
      expect(refusDuBoosterCosmetique(code).length).toBeGreaterThan(10);
    }
    expect(refusDuBoosterCosmetique("mode_god")).toMatch(/GOD/);
  });
});

describe("le booster des bannières de la boutique (30 novembre 2026)", () => {
  it("a la liste légère des 40 bannières de la boutique, telle que le catalogue, sans un trésor", () => {
    const duCatalogue = BANNIERES.filter((b) => !estDeLaPochette(b)).map((b) => ({ id: b.id, nom: b.nom, rarete: b.rarete }));
    expect(BANNIERES_DU_BOOSTER).toEqual(duCatalogue);
    expect(NOMBRE_DE_BANNIERES_DU_BOOSTER).toBe(40);
    for (const t of BANNIERES.filter((b) => estDeLaPochette(b))) expect(banniereDuBoosterParId(t.id), t.id).toBeNull();
  });

  it("a de chaque rareté à donner, et la même valeur moyenne que les cadres", () => {
    for (const rarete of RARETES_COSMETIQUES) expect(BANNIERES_DU_BOOSTER.some((b) => b.rarete === rarete), rarete).toBe(true);
    expect(valeurMoyenne(BOOSTER_COSMETIQUES.chances, VALEURS)).toBeCloseTo(580, 6);
  });

  it("lit une bannière reçue, et jamais un trésor", () => {
    const b = BANNIERES_DU_BOOSTER[0]!;
    const bon = { ok: true, solde: 800, genre: "banniere", chose: b.id, rarete: b.rarete, double: false, doubles: 0 };
    expect(lireOuvertureCosmetique(bon)?.chose).toBe(b.id);
    expect(choseDuCatalogue("banniere", b.id)?.nom).toBe(b.nom);
    const tresor = BANNIERES.find((x) => estDeLaPochette(x))!;
    expect(lireOuvertureCosmetique({ ...bon, chose: tresor.id, rarete: tresor.rarete })).toBeNull();
    expect(lireBoostersCosmetiques(reponse())?.banniere).toEqual({ possedes: ["ligne-de-front"], doubles: {} });
    // Un serveur d'avant le booster des bannières : les deux autres boosters se lisent, la bannière est absente.
    const ancien = lireBoostersCosmetiques(reponse({ banniere: undefined }));
    expect(ancien?.banniere).toBeNull();
    expect(ancien?.cadre.possedes).toEqual(["corde", "soleil"]);
    expect(lireBoostersCosmetiques(reponse({ banniere: { possedes: ["Mal"], doubles: {} } }))).toBeNull();
  });

  it("a son paquet, à la taille des autres", () => {
    expect(SORTES_DE_BOOSTER).toContain("fanions");
    const p = paquetDuBooster("fanions");
    expect([p.width, p.height]).toEqual([60, 88]);
  });
});
