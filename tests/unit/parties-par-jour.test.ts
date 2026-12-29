import { describe, expect, it } from "vitest";
import type { JournalRow } from "../../src/lib/journal";
import { lePlusUtile, partiesParJour, rangDansLaSemaine } from "../../src/lib/parties-par-jour";
import type { GauloisDuBilan } from "../../src/lib/rejeu/bilan-ecran";

const partie = (id: string, at: string, won: boolean): JournalRow => ({ id, at, won, format: "4", gaulois: 2, players: 20, map: null, seconds: null, allies: [], rivals: [] });
const gaulois = (nom: string | null, or: number): GauloisDuBilan => ({ nom, enPartie: false, or, attaque: 0, prises: 0, eliminations: 0, troupesDonnees: 0, orDonne: 0 });

describe("les parties jour par jour", () => {
  it("range à l'heure de Paris, pas à celle de l'API, et compte les victoires", () => {
    // 23 h 30 en temps universel : déjà le lendemain à Paris.
    const jours = partiesParJour([partie("c", "2026-12-28T23:30:00.000Z", true), partie("b", "2026-12-28T22:30:00.000Z", false), partie("a", "2026-12-28T10:00:00.000Z", true)]);
    expect(jours.map((j) => [j.jour, j.parties.map((p) => p.id), j.victoires])).toEqual([
      ["2026-12-29", ["c"], 1],
      ["2026-12-28", ["b", "a"], 1],
    ]);
    expect(partiesParJour([])).toEqual([]);
  });

  it("dit le jour de la semaine, lundi d'abord", () => {
    expect(rangDansLaSemaine("2026-12-28")).toBe(0);
    expect(rangDansLaSemaine("2026-12-27")).toBe(6);
  });
});

describe("le plus utile d'une partie", () => {
  it("est celui du bilan, à égalité tous ; rien pour un seul Gaulois ou un premier sans nom", () => {
    expect(lePlusUtile([gaulois("Athos", 30), gaulois("Nocxs", 10)])).toEqual({ noms: ["Athos"], utilite: 150 });
    expect(lePlusUtile([gaulois("Athos", 10), gaulois("Nocxs", 10)])).toEqual({ noms: ["Athos", "Nocxs"], utilite: 100 });
    expect(lePlusUtile([gaulois("Athos", 30)])).toBeNull();
    expect(lePlusUtile([gaulois(null, 30), gaulois("Nocxs", 10)])).toBeNull();
    expect(lePlusUtile([gaulois("Athos", 0), gaulois("Nocxs", 0)])).toBeNull();
  });

  it("ne publie jamais le nom porté dans la partie par un membre sans pseudo public", () => {
    const anonyme = (or: number): GauloisDuBilan => ({ ...gaulois("NomDePartie", or), enPartie: true });
    expect(lePlusUtile([anonyme(30), gaulois("Nocxs", 10)])).toBeNull();
    expect(lePlusUtile([anonyme(10), gaulois("Nocxs", 10)])).toBeNull();
    expect(lePlusUtile([gaulois("Nocxs", 30), anonyme(10)])).toEqual({ noms: ["Nocxs"], utilite: 150 });
  });
});
