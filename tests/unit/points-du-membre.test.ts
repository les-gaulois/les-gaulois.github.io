import { describe, expect, it } from "vitest";
import { pointsDuMembre, pointsEnMots } from "../../src/lib/points-du-membre";
import type { StoredMemberResult } from "../../src/lib/schemas";

const entree = (games: StoredMemberResult["games"], older: string | null = null): StoredMemberResult => ({ seen: games.length, readAt: "2026-11-29T10:00:00.000Z", older, games });
const sessions = new Map([
  ["g1", { score: 1.81 }],
  ["g2", { score: 0.1 }],
  ["g3", { score: 0.2 }],
  ["g4", { score: -1 }],
  ["g5", { score: 13.42 }],
]);
const JUSQUA = "2026-11-29T00:00:00.000Z";

describe("les points rapportés au clan par un membre", () => {
  it("additionne tous les points de chaque partie jouée, en centièmes exacts, depuis sa première partie lue", () => {
    const e = entree([
      ["g2", "2026-11-02T10:00:00.000Z", 1],
      ["g1", "2026-11-01T10:00:00.000Z", 1],
      ["g3", "2026-11-03T10:00:00.000Z", 1],
    ]);
    // 0,1 + 0,2 vaut 0,30000000000000004 en virgule flottante : pas ici.
    expect(pointsDuMembre(e, sessions, JUSQUA)).toEqual({ points: 2.11, parties: 3, luesDepuis: "2026-11-01T10:00:00.000Z" });
  });

  it("une partie qui fait perdre des points ne retire rien, une partie sans session du clan ne compte pas, une partie lue deux fois une fois", () => {
    const e = entree([
      ["g4", "2026-11-01T10:00:00.000Z", 0],
      ["inconnue", "2026-11-02T10:00:00.000Z", 0],
      ["g5", "2026-11-03T10:00:00.000Z", 1],
      ["g5", "2026-11-03T10:00:00.000Z", 1],
    ]);
    expect(pointsDuMembre(e, sessions, JUSQUA)).toEqual({ points: 13.42, parties: 1, luesDepuis: "2026-11-01T10:00:00.000Z" });
  });

  it("une partie plus récente que les sessions relevées attend le passage suivant", () => {
    const e = entree([
      ["g1", "2026-11-01T10:00:00.000Z", 1],
      ["g5", "2026-11-29T10:00:00.000Z", 1],
    ]);
    expect(pointsDuMembre(e, sessions, JUSQUA)?.points).toBe(1.81);
  });

  it("pas de données n'est pas zéro ; des parties lues sans point, si", () => {
    expect(pointsDuMembre(undefined, sessions, JUSQUA)).toBeNull();
    expect(pointsDuMembre(entree([["g1", "2026-11-01T10:00:00.000Z", 1]]), sessions, null)).toBeNull();
    expect(pointsDuMembre(entree([]), sessions, JUSQUA)).toBeNull();
    expect(pointsDuMembre(entree([["g4", "2026-11-01T10:00:00.000Z", 0]]), sessions, JUSQUA)).toEqual({ points: 0, parties: 0, luesDepuis: "2026-11-01T10:00:00.000Z" });
  });

  it("s'écrit au singulier sous 2, comme sur l'image de la victoire", () => {
    const fmt = (n: number) => String(n).replace(".", ",");
    expect(pointsEnMots(1.5, fmt)).toBe("1,5 point");
    expect(pointsEnMots(0, fmt)).toBe("0 point");
    expect(pointsEnMots(152.37, fmt)).toBe("152,37 points");
  });
});
