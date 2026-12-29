import { describe, expect, it } from "vitest";
import { dansCombien, heureAuClavier, heureLue, jourLu, prochainRendezVous, rangDeLHeure, semaineDuClan, type Semaine } from "../../src/lib/quand-jouer";
import type { StoredSession } from "../../src/lib/schemas";
import { buildHeatmap, type Slot } from "../../src/lib/sessions";

const vide = () => Array.from({ length: 7 }, () => Array<number>(24).fill(0));
const semaine = (cases: [number, number, number, number, number][]): Semaine => {
  const s = { parties: vide(), gaulois: vide(), victoires: vide() };
  for (const [j, h, n, g, v] of cases) {
    s.parties[j]![h] = n;
    s.gaulois[j]![h] = g;
    s.victoires[j]![h] = v;
  }
  return s;
};
const slot = (weekday: number, hour: number): Slot => ({ weekday, hour, games: 9, avgPlayers: 2 });

describe("la semaine du clan", () => {
  it("compte parties, Gaulois et victoires à l'heure de Paris", () => {
    const partie = (gameId: string, gameStart: string, hasWon: boolean, clanPlayerCount: number): StoredSession => ({
      gameId, gameStart, hasWon, clanPlayerCount, numTeams: 2, playerTeams: "2", totalPlayerCount: 10, score: 1,
    });
    // Le 4 novembre 2026 à 23 h 30 en temps universel : jeudi 0 h 30 à Paris.
    const liste = [partie("a", "2026-11-04T23:30:00.000Z", true, 3), partie("b", "2026-11-04T23:40:00.000Z", false, 1), partie("c", "2026-05-04T23:40:00.000Z", true, 1)];
    const jusqua = "2026-11-05T12:00:00.000Z";
    const s = semaineDuClan(liste, buildHeatmap(liste, jusqua)!, jusqua);
    expect([s.parties[3]![0], s.gaulois[3]![0], s.victoires[3]![0]]).toEqual([2, 4, 1]);
    expect(s.victoires.flat().reduce((a, b) => a + b, 0)).toBe(1);
  });
  it("n'écrit ni moyenne ni taux sur trop peu de parties", () => {
    const s = semaine([[0, 1, 4, 8, 4], [0, 2, 5, 10, 5], [0, 3, 20, 50, 5]]);
    expect(heureLue(s, { jour: 0, heure: 1 })).toEqual({ parties: 4, victoires: 4, gaulois: null, taux: null });
    expect(heureLue(s, { jour: 0, heure: 2 })).toMatchObject({ gaulois: 2, taux: null });
    expect(heureLue(s, { jour: 0, heure: 3 })).toMatchObject({ gaulois: 2.5, taux: 25 });
    expect(jourLu(s, 0)).toMatchObject({ parties: 29, victoires: 14, gaulois: 68 / 29 });
  });
  it("classe une heure, à égalité comprise, et pas une heure sans partie", () => {
    const s = semaine([[0, 1, 4, 0, 0], [1, 2, 9, 0, 0], [2, 3, 4, 0, 0]]);
    expect(rangDeLHeure(s, { jour: 1, heure: 2 })).toBe(1);
    expect(rangDeLHeure(s, { jour: 0, heure: 1 })).toBe(2);
    expect(rangDeLHeure(s, { jour: 2, heure: 3 })).toBe(2);
    expect(rangDeLHeure(s, { jour: 5, heure: 5 })).toBeNull();
  });
});

describe("le prochain rendez-vous", () => {
  it("prend le premier à venir, la semaine d'après s'il est passé", () => {
    const slots = [slot(6, 20), slot(1, 21)];
    expect(prochainRendezVous(slots, { jour: 1, heure: 12 })).toMatchObject({ slot: { weekday: 1 }, dans: 9 });
    expect(prochainRendezVous(slots, { jour: 1, heure: 21 })).toMatchObject({ slot: { weekday: 1 }, dans: 0 });
    expect(prochainRendezVous(slots, { jour: 6, heure: 21 })).toMatchObject({ slot: { weekday: 1 }, dans: 48 });
    expect(prochainRendezVous([], { jour: 0, heure: 0 })).toBeNull();
  });
  it("dit dans combien de temps", () => {
    expect([9, 24, 27, 50].map(dansCombien)).toEqual(["Dans 9\u00a0h", "Dans 1\u00a0jour", "Dans 1\u00a0jour et 3\u00a0h", "Dans 2\u00a0jours et 2\u00a0h"]);
  });
});

it("les flèches s'arrêtent aux bords de la semaine", () => {
  expect(heureAuClavier("ArrowLeft", { jour: 0, heure: 0 })).toEqual({ jour: 0, heure: 0 });
  expect(heureAuClavier("ArrowRight", { jour: 0, heure: 22 })).toEqual({ jour: 0, heure: 23 });
  expect(heureAuClavier("ArrowDown", { jour: 6, heure: 4 })).toEqual({ jour: 6, heure: 4 });
  expect(heureAuClavier("End", { jour: 2, heure: 4 })).toEqual({ jour: 2, heure: 23 });
  expect(heureAuClavier("Tab", { jour: 2, heure: 4 })).toBeNull();
});
