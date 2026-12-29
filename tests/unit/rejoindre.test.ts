import { describe, expect, it } from "vitest";
import { taillesDeRejoindre } from "../../src/lib/rejoindre";
import type { StoredSession } from "../../src/lib/schemas";
import { groupStats } from "../../src/lib/sessions";

/** `parties` parties à `joueurs` Gaulois, dont `victoires` gagnées. */
const lot = (joueurs: number, parties: number, victoires: number): StoredSession[] =>
  Array.from({ length: parties }, (_, i) => ({ gameId: `${joueurs}-${i}`, clanPlayerCount: joueurs, hasWon: i < victoires }) as StoredSession);

describe("les tailles de groupe de Rejoindre", () => {
  it("couvre de 1 à 8 Gaulois sans trou ni doublon, avec les chiffres de groupStats", () => {
    const stats = groupStats([1, 2, 3, 4, 6, 9].flatMap((n) => lot(n, 40, 4 * n)));
    const tailles = taillesDeRejoindre(stats);
    // Une ligne renommée dans groupStats se perdrait ici sans bruit.
    expect(tailles).toHaveLength(stats!.sizes.length);
    for (let n = 1; n <= 8; n++) expect(tailles.filter((t) => n >= t.de && n <= t.a), String(n)).toHaveLength(1);
    expect(tailles[0]).toMatchObject({ mot: "Seul sous le tag", games: 40, wins: 4, winRate: 10 });
    expect(tailles.at(-1)).toMatchObject({ mot: "À 8 Gaulois ou plus", games: 40, wins: 36, winRate: 90 });
  });

  it("laisse de côté une taille sans assez de parties, et tout sans données", () => {
    const tailles = taillesDeRejoindre(groupStats([...lot(1, 40, 4), ...lot(2, 5, 5), ...lot(9, 40, 30)]));
    expect(tailles.map((t) => t.de)).toEqual([1, 8]);
    expect(taillesDeRejoindre(null)).toEqual([]);
  });
});
