/** Les calculs des parties du clan de « Mon Gaulois » (src/lib/village/clan.ts, 28 novembre 2026). */
import { describe, expect, it } from "vitest";
import type { PlanHour } from "../../src/lib/compte/outils";
import type { QgEvent } from "../../src/lib/compte/qg";
import { basculerMaVenue, cleDuNom, deplacerMonHeure, monVisage, nomsEnPhrase, parNomSansDouble } from "../../src/lib/village/clan";

const visage = (name: string) => ({ name, role: "member" as const, avatar: null });
const H20 = "2026-11-28T19:00:00+00:00";
const H21 = "2026-11-28T20:00:00+00:00";
const H22 = "2026-11-28T21:00:00+00:00";

describe("les Gaulois par nom", () => {
  it("retrouve un nom sans tenir compte de la casse ni des espaces", () => {
    expect(cleDuNom("  Tarvos ")).toBe("tarvos");
    const parNom = parNomSansDouble([{ nom: "Tarvos", t: 1 }, { nom: "Belen", t: 2 }]);
    expect(parNom.get(cleDuNom("TARVOS"))?.t).toBe(1);
  });

  it("écarte un nom que deux comptes portent : aucun des deux ne reçoit le Gaulois de l'autre", () => {
    const parNom = parNomSansDouble([{ nom: "Tarvos", t: 1 }, { nom: "tarvos ", t: 2 }, { nom: "Belen", t: 3 }]);
    expect(parNom.has("tarvos")).toBe(false);
    expect(parNom.get("belen")?.t).toBe(3);
    expect(parNom.size).toBe(1);
  });
});

describe("les noms en une phrase", () => {
  it("dit un, deux, trois noms, puis le reste en nombre", () => {
    expect(nomsEnPhrase(["Tarvos"], 1)).toBe("Tarvos");
    expect(nomsEnPhrase(["Tarvos", "Belen"], 2)).toBe("Tarvos et Belen");
    expect(nomsEnPhrase(["Tarvos", "Belen", "Ogmios"], 3)).toBe("Tarvos, Belen et Ogmios");
    expect(nomsEnPhrase(["Tarvos", "Belen", "Ogmios", "Epona"], 6)).toBe("Tarvos, Belen, Ogmios et 3 autres");
    expect(nomsEnPhrase(["Tarvos"], 2)).toBe("Tarvos et 1 autre");
  });

  it("compte ceux que le serveur ne nomme pas, sans en inventer", () => {
    expect(nomsEnPhrase([], 4)).toBe("4 Gaulois");
  });
});

describe("son heure de jeu, tout de suite à l'écran", () => {
  const heures: PlanHour[] = [
    { at: H20, count: 2, faces: [visage("Moi"), visage("Belen")] },
    { at: H21, count: 1, faces: [visage("Ogmios")] },
  ];
  const moi = monVisage("Moi");

  it("quitte l'ancienne heure et paraît devant, à la nouvelle", () => {
    const apres = deplacerMonHeure(heures, H20, H21, moi);
    expect(apres).toEqual([
      { at: H20, count: 1, faces: [visage("Belen")] },
      { at: H21, count: 2, faces: [visage("Moi"), visage("Ogmios")] },
    ]);
  });

  it("crée une heure qui n'avait personne, dans l'ordre des heures, et retire une heure vidée", () => {
    const apres = deplacerMonHeure([{ at: H21, count: 1, faces: [visage("Moi")] }], H21, H22, moi);
    expect(apres).toEqual([{ at: H22, count: 1, faces: [visage("Moi")] }]);
    expect(deplacerMonHeure(apres, H22, null, moi)).toEqual([]);
  });

  it("sans nom, ne fait que compter", () => {
    expect(monVisage(null)).toBeNull();
    expect(deplacerMonHeure([], null, H20, null)).toEqual([{ at: H20, count: 1, faces: [] }]);
  });

  it("ne touche pas aux heures reçues", () => {
    deplacerMonHeure(heures, H20, H21, moi);
    expect(heures[0]!.count).toBe(2);
    expect(heures[0]!.faces).toHaveLength(2);
  });
});

describe("« Je viens », tout de suite à l'écran", () => {
  const evenement: QgEvent = { id: 1, title: "Soirée", description: null, url: null, starts_at: H21, going: 2, mine: false, series: null, faces: [visage("Belen")] };

  it("ajoute son Gaulois devant et un de plus ; le retirer rend l'état d'avant", () => {
    const vient = basculerMaVenue(evenement, monVisage("Moi"));
    expect(vient).toMatchObject({ mine: true, going: 3, faces: [visage("Moi"), visage("Belen")] });
    expect(basculerMaVenue(vient, monVisage("Moi"))).toEqual(evenement);
  });

  it("ne descend jamais sous zéro", () => {
    expect(basculerMaVenue({ ...evenement, mine: true, going: 0, faces: [] }, null).going).toBe(0);
  });
});
