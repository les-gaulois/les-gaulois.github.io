import { describe, expect, it } from "vitest";
import { bilan30Jours, lireBilans30Jours } from "../../src/lib/bilan-30-jours";
import type { ApiPlayerSession } from "../../src/lib/schemas";

const session = (gameId: string, jour: string, score: number, totalPlayerCount = 20) => ({ gameId, gameStart: `2026-12-${jour}T12:00:00.000Z`, score, hasWon: score > 0, totalPlayerCount });
const PARTIE = session("fin", "26", 4.9);
const SESSIONS = new Map([PARTIE, session("a", "10", 1.1), session("b", "11", 2.2), session("c", "12", -0.33), session("robots", "13", 9, 1), session("apres", "27", 5)].map((s) => [s.gameId, s]));
const ligne = (gameId: string, jour: string, hasWon: boolean, autre: Partial<ApiPlayerSession> = {}): ApiPlayerSession => ({ gameId, gameStart: `2026-12-${jour}T12:00:00.000Z`, gameType: "Public", gameMode: "Team", gameRankedType: "unranked", clanTag: "GAL", hasWon, ...autre });
const LISTE = [
  ligne("apres", "27", true),
  ligne("robots", "13", true),
  ligne("c", "12", false),
  ligne("b", "11", true),
  ligne("b", "11", true),
  ligne("a", "10", true),
  // Hors du compte : autre tag, chacun pour soi, sans session du clan, trop vieille.
  ligne("autre", "09", true, { clanTag: "UN" }),
  ligne("ffa", "09", true, { gameMode: "Free For All" }),
  ligne("inconnue", "09", true),
  { ...ligne("vieille", "01", true), gameStart: "2026-11-20T12:00:00.000Z" },
];

describe("les points d'un Gaulois sur 30 jours", () => {
  it("additionne les points des sessions du clan, la partie de l'image comprise même si sa liste ne la donne pas encore", () => {
    const attendu = { victoires: 3, defaites: 1, gagnes: 8.2, perdus: -0.33, total: 7.87 };
    expect(bilan30Jours(LISTE, SESSIONS, PARTIE, "GAL")).toEqual(attendu);
    expect(bilan30Jours([ligne("fin", "26", true), ...LISTE], SESSIONS, PARTIE, "GAL")).toEqual(attendu);
  });
  it("suit les pages jusqu'aux 30 jours, et laisse sans bilan un joueur illisible, sans écrire son identifiant", async () => {
    const chemins: string[] = [];
    const lignes: string[] = [];
    const get = async (chemin: string) => {
      chemins.push(chemin);
      if (chemin.includes("secret")) throw new Error(`HTTP 500 sur ${chemin}`);
      return chemin.includes("cursor") ? { results: LISTE.slice(4), nextCursor: "encore" } : { results: LISTE.slice(0, 4), nextCursor: "p 2" };
    };
    const lus = await lireBilans30Jours(["bon", "secret", "bon"], PARTIE, { api: { get } as never, sessions: SESSIONS, tag: "GAL", jusqua: Date.now() + 10_000, log: (l) => lignes.push(l) });
    expect([...lus.keys()]).toEqual(["bon"]);
    expect(lus.get("bon")!.total).toBe(7.87);
    expect(chemins.filter((c) => c.includes("bon"))).toEqual(["/player/bon/sessions", "/player/bon/sessions?cursor=p%202"]);
    expect(lignes.join()).toContain("1 Gaulois sur 2");
    expect(lignes.join()).not.toContain("secret");
  });
  it("passé l'heure, ne demande plus rien", async () => {
    const lus = await lireBilans30Jours(["bon"], PARTIE, { api: { get: () => Promise.reject(new Error("demandé")) } as never, sessions: SESSIONS, tag: "GAL", jusqua: 0, log: () => {} });
    expect(lus.size).toBe(0);
  });
});
