import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { courseDesRivaux, ecartDuVoisin } from "../../src/lib/course-rivaux";
import { comptesParPrestige, prestigeIndex, prestigeKey } from "../../src/lib/niveau";
import { SECTIONS } from "../../src/lib/nav";
import { barres, bilanDeLaPeriode } from "../../src/lib/progression";
import { SCENES_DES_PAGES, sceneDeLaPage } from "../../src/lib/scenes-des-pages";
import { baseDeLaPyramide, pyramide, rangeesDesEquipes } from "../../src/lib/scenes-des-records";
import type { LeaderboardEntry, RivalsSnapshot } from "../../src/lib/schemas";
import type { DayStat } from "../../src/lib/sessions";

describe("les paysages des pages en scène", () => {
  it("ne vise que des pages qui existent, avec un paysage du jeu qui existe", () => {
    for (const [route, scene] of Object.entries(SCENES_DES_PAGES)) {
      expect(existsSync(`src/pages${route}.astro`), route).toBe(true);
      expect(existsSync(`public/paysages/${scene.paysage}.js`), scene.paysage).toBe(true);
    }
  });
  it("habille chaque page du plan, sauf le jeu, la Carte et le guide, qui ont leur propre écran", () => {
    const sans = SECTIONS.flatMap((s) => s.pages.map((p) => p.href)).filter((h) => sceneDeLaPage(h) === null);
    expect(sans.sort()).toEqual(["/carte", "/debuter", "/village"]);
  });
});

describe("la course des rivaux", () => {
  const clan = (clanTag: string, weightedWins: number) => ({ clanTag, weightedWins, games: 10, wins: 5, losses: 5, weightedLosses: 1, weightedWLRatio: 1, playerSessions: 1 }) as unknown as LeaderboardEntry;
  const releve = (date: string, ...clans: [string, number][]) => ({ date, clans: clans.map(([t, s]) => clan(t, s)) }) as unknown as RivalsSnapshot;
  const releves = [releve("2026-12-01", ["AAA", 120], ["GAL", 100]), releve("2026-12-02", ["GAL", 130], ["AAA", 125]), releve("2026-12-03", ["GAL", 140])];

  it("garde les scores relevés tels quels, dit les dépassements, et ne devine pas un jour manquant", () => {
    const course = courseDesRivaux([clan("GAL", 140), clan("AAA", 126)], releves, "GAL")!;
    expect(course.dates).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(course.coureurs.map((c) => [c.tag, c.nous, c.scores, c.rangs])).toEqual([
      ["GAL", true, [100, 130, 140], [2, 1, 1]],
      ["AAA", false, [120, 125, null], [1, 2, null]],
    ]);
    expect(course.passages).toEqual([{ jour: 1, tag: "AAA", nousDevant: true }]);
  });
  it("n'existe pas avec un seul relevé ni sans le clan", () => {
    expect(courseDesRivaux([clan("GAL", 140), clan("AAA", 126)], releves.slice(0, 1), "GAL")).toBeNull();
    expect(courseDesRivaux([clan("AAA", 126)], releves, "GAL")).toBeNull();
  });
  it("mesure l'écart d'aujourd'hui et ce qu'il a bougé en sept jours, sinon rien", () => {
    const serie = (valeurs: (number | null)[]) => ({ clanTag: "AAA", points: valeurs.map((value, i) => ({ date: `2026-12-${i + 10}`, value })) }) as unknown as Parameters<typeof ecartDuVoisin>[0];
    expect(ecartDuVoisin(serie([1, 2, 3, 4, 5, 6, 7, 11]))).toEqual({ ecart: 11, bouge: 10 });
    expect(ecartDuVoisin(serie([4, 5]))).toEqual({ ecart: 5, bouge: null });
    expect(ecartDuVoisin(serie([4, null]))).toBeNull();
  });
});

describe("la progression", () => {
  const jour = (i: number, wins: number, losses: number, partial = false) =>
    ({ date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), wins, losses, games: wins + losses, partial }) as unknown as DayStat;
  const jours = [...Array.from({ length: 40 }, (_, i) => jour(i, i % 5, 1)), jour(40, 99, 99, true)];

  it("compte des jours finis, contre la période d'avant de même longueur", () => {
    const b = bilanDeLaPeriode(jours, "7");
    expect(b.jours.map((j) => j.date)).toEqual(jours.slice(33, 40).map((j) => j.date));
    expect([b.parties, b.victoires]).toEqual([7 + b.jours.reduce((n, j) => n + j.wins, 0), b.jours.reduce((n, j) => n + j.wins, 0)]);
    expect(b.avant?.parties).toBe(jours.slice(26, 33).reduce((n, j) => n + j.games, 0));
    expect(b.meilleur?.wins).toBe(4);
  });
  it("ne compare pas sans assez de jours, ni toute l'histoire du clan", () => {
    expect(bilanDeLaPeriode(jours, "30").avant).toBeNull();
    expect(bilanDeLaPeriode(jours, "all").avant).toBeNull();
    expect(bilanDeLaPeriode([], "7")).toMatchObject({ parties: 0, meilleur: null });
  });
  it("fait une barre par jour, ou par mois pour toute l'histoire, sans perdre une partie", () => {
    expect(barres(jours.slice(0, 7), "7")).toHaveLength(7);
    const mois = barres(jours, "all");
    expect(mois.map((b) => b.cle)).toEqual(["2026-11", "2026-12"]);
    expect(mois.reduce((n, b) => n + b.wins + b.losses, 0)).toBe(jours.reduce((n, j) => n + j.games, 0));
  });
});

describe("les scènes de « Tout le clan »", () => {
  it("montrent exactement le chiffre du record", () => {
    for (const n of [0, 1, 2, 3, 7, 21, 22, 77, 125]) {
      expect(pyramide(n)).toHaveLength(n);
      expect(rangeesDesEquipes(n).reduce((t, x) => t + x, 0)).toBe(n);
      expect(Math.min(...rangeesDesEquipes(n))).toBeGreaterThanOrEqual(0);
    }
    expect([baseDeLaPyramide(1), baseDeLaPyramide(3), baseDeLaPyramide(4)]).toEqual([1, 2, 3]);
  });
});

describe("la clé des prestiges de la liste", () => {
  it("range chaque compte visible à son prestige, et les autres nulle part", () => {
    const comptes = [
      { account: { level: 5, prestige: 0, legend: false } },
      { account: { level: 5, prestige: 3, legend: false } },
      { account: { level: 100, prestige: 10, legend: true } },
      { account: null },
      {},
    ];
    const n = comptesParPrestige(comptes);
    expect(n).toHaveLength(prestigeKey().length);
    expect([n[0], n[3], n[10], n[11]]).toEqual([1, 1, 0, 1]);
    expect(n.reduce((a, b) => a + b, 0)).toBe(3);
    prestigeKey().forEach((k, rang) => expect(prestigeIndex(k.account)).toBe(rang));
  });
});
