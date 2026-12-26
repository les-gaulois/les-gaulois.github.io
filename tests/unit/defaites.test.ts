import { describe, expect, it, vi } from "vitest";
import { bilanDe, defaitesAAnnoncer, lireParties, passerLesDefaites, totalDuBilan, type Defaite, type EtatDefaites, type PassageDefaites } from "../../src/lib/defaites";
import type { ApiPlayerSession, ApiVictoryGame, StoredMembers, StoredSession } from "../../src/lib/schemas";

const NOW = new Date("2026-12-26T18:00:00.000Z");
const ilYA = (heures: number) => new Date(NOW.getTime() - heures * 3_600_000).toISOString();
const session = (gameId: string, heures: number, score: number, plus: Partial<StoredSession> = {}): StoredSession => ({ gameId, clanPlayerCount: 2, hasWon: score > 0, numTeams: 4, playerTeams: "4", totalPlayerCount: 24, gameStart: ilYA(heures), score, ...plus });
const ligne = (gameId: string, heures: number, hasWon: boolean | null, plus: Partial<ApiPlayerSession> = {}): ApiPlayerSession => ({ gameId, gameStart: ilYA(heures), gameType: "Public", gameMode: "Team", gameRankedType: "unranked", clanTag: "GAL", hasWon, ...plus });
const parId = (s: StoredSession[]) => new Map(s.map((x) => [x.gameId, x]));

describe("defaitesAAnnoncer", () => {
  it("prend les défaites récentes pas encore passées, la plus ancienne d'abord, cinq au plus", () => {
    const sessions = [session("neuve", 1, -0.2), session("vue", 2, -0.2), session("gagnee", 1, 1), session("vieille", 7, -0.2), session("avant", 3, -0.3), session("seul", 1, 0, { totalPlayerCount: 1 })];
    expect(defaitesAAnnoncer({ done: [["vue", ilYA(2)]] }, sessions, NOW).map((s) => s.gameId)).toEqual(["avant", "neuve"]);
    expect(defaitesAAnnoncer(null, sessions, NOW)).toEqual([]);
    expect(defaitesAAnnoncer({ done: [] }, Array.from({ length: 9 }, (_, i) => session(`d${i}`, 1, -1)), NOW)).toHaveLength(5);
  });
});

describe("bilanDe", () => {
  const defaite = session("la", 1, -0.58);
  it("compte les points entiers de chaque partie, et la défaite annoncée une seule fois", () => {
    const sessions = parId([defaite, session("g", 5, 1.23), session("p", 6, -0.4)]);
    const b = bilanDe([ligne("la", 1, false), ligne("g", 5, true), ligne("p", 6, false), ligne("p", 6, false)], sessions, defaite, "GAL");
    expect(b).toEqual({ victoires: 1, defaites: 2, gagnes: 123, perdus: -98 });
    expect(totalDuBilan(b)).toBe(25);
    expect(bilanDe([ligne("g", 5, true), ligne("p", 6, false)], sessions, defaite, "GAL")).toEqual(b);
  });
  it("une partie perdue pendant que d'autres Gaulois gagnaient ne donne aucun point", () => {
    expect(bilanDe([ligne("g", 5, false)], parId([defaite, session("g", 5, 1.23)]), defaite, "GAL")).toEqual({ victoires: 0, defaites: 2, gagnes: 0, perdus: -58 });
  });
  it("écarte les autres modes, les autres tags, le classé, l'inconnu du clan, l'indécis, l'après et plus de trente jours", () => {
    const sessions = parId([defaite, ...["a", "b", "c", "d", "e"].map((id) => session(id, 5, 1)), session("apres", 0.5, 1), session("vieux", 24 * 31, 1)]);
    const lignes = [ligne("a", 5, true, { gameMode: "Free For All" }), ligne("b", 5, true, { clanTag: "FR" }), ligne("c", 5, true, { gameRankedType: "1v1" }), ligne("d", 5, null), ligne("e", 5, true, { gameType: "Private" }), ligne("inconnue", 5, true), ligne("apres", 0.5, true), ligne("vieux", 24 * 31, true)];
    expect(bilanDe(lignes, sessions, defaite, "GAL")).toEqual({ victoires: 0, defaites: 1, gagnes: 0, perdus: -58 });
  });
});

describe("lireParties", () => {
  const depuis = NOW.getTime() - 30 * 86_400_000;
  it("lit les pages jusqu'à trente jours", async () => {
    const get = vi.fn().mockResolvedValueOnce({ results: [ligne("a", 1, true)], nextCursor: "x y" }).mockResolvedValueOnce({ results: [ligne("b", 24 * 31, true)], nextCursor: "z" });
    expect((await lireParties({ get }, "j1", depuis)).map((l) => l.gameId)).toEqual(["a", "b"]);
    expect(get.mock.calls.map((c) => c[0])).toEqual(["/player/j1/sessions", "/player/j1/sessions?cursor=x%20y"]);
  });
  it("ne rend jamais une liste partielle, et son erreur ne nomme pas le joueur", async () => {
    const sansFin = vi.fn().mockResolvedValue({ results: [ligne("a", 1, true)], nextCursor: "x" });
    await expect(lireParties({ get: sansFin }, "secret1", depuis)).rejects.toThrow("liste des parties d'un joueur illisible");
    const panne = vi.fn().mockRejectedValue(new Error("HTTP 500 sur /player/secret1/sessions"));
    await expect(lireParties({ get: panne }, "secret1", depuis)).rejects.toThrow(/^liste des parties d'un joueur illisible$/);
  });
});

const joueur = (n: string, plus: object = {}) => ({ clientID: `c-${n}`, username: `[GAL] ${n}`, clanTag: "GAL", publicID: `p-${n}`, hasStats: true, ...plus });
const partie = (players: object[]): ApiVictoryGame => ({ info: { config: { gameMap: "World" }, duration: 600, winner: ["team", "Red", "x"], players } }) as unknown as ApiVictoryGame;
const membres = { members: [{ publicId: "p-Alix", username: "Alix" }] } as unknown as StoredMembers;

describe("passerLesDefaites", () => {
  const monter = (plus: Partial<PassageDefaites> = {}) => {
    const lignes: string[] = [];
    const etats: EtatDefaites[] = [];
    const parties: Defaite[] = [];
    const deps: PassageDefaites = {
      etat: { done: [] },
      sessions: [session("perdue", 1, -0.5), session("g", 5, 2)],
      members: membres,
      tag: "GAL",
      official: [],
      now: NOW,
      lirePartie: async () => partie([joueur("Alix"), joueur("Bran"), joueur("Intrus"), joueur("Autre", { clanTag: "FR" })]),
      estMembre: async (id) => id !== "p-Intrus",
      lireParties: async (id) => (id === "p-Alix" ? [ligne("g", 5, true)] : []),
      envoyer: async (d) => (parties.push(d), true),
      pause: async () => {},
      noter: (e) => etats.push(structuredClone(e)),
      attend: () => false,
      log: (l) => lignes.push(l),
      ...plus,
    };
    return { deps, lignes, etats, parties };
  };
  it("nomme les seuls membres, du total le plus bas au plus haut, et note l'envoi", async () => {
    const m = monter();
    expect(await passerLesDefaites(m.deps)).toBe(true);
    expect(m.parties[0]!.perdus).toBe(-50);
    expect(m.parties[0]!.joueurs).toEqual([
      { nom: "Bran", client: "c-Bran", id: null, bilan: { victoires: 0, defaites: 1, gagnes: 0, perdus: -50 } },
      { nom: "Alix", client: "c-Alix", id: "p-Alix", bilan: { victoires: 1, defaites: 1, gagnes: 200, perdus: -50 } },
    ]);
    expect(m.etats.at(-1)!.done).toEqual([["perdue", ilYA(1)]]);
    expect(m.lignes.join("\n")).not.toMatch(/Alix|Bran|Intrus|p-/);
  });
  it("au premier passage, note sans rien envoyer", async () => {
    const m = monter({ etat: null });
    await passerLesDefaites(m.deps);
    expect(m.parties).toEqual([]);
    expect(m.etats).toEqual([{ done: [["perdue", ilYA(1)]] }]);
  });
  it("un refus de Discord, un rejeu en attente ou une fiche illisible laissent la défaite à envoyer", async () => {
    const refus = monter({ envoyer: async () => false });
    expect(await passerLesDefaites(refus.deps)).toBe(false);
    const attente = monter({ attend: () => true });
    await passerLesDefaites(attente.deps);
    const illisible = monter({ estMembre: async () => { throw new Error("p-Bran"); } });
    await passerLesDefaites(illisible.deps);
    for (const m of [refus, attente, illisible]) expect(m.etats).toEqual([]);
    expect(illisible.lignes.join("\n")).not.toContain("p-Bran");
  });
  it("sans la liste d'un joueur, il est nommé sans bilan, en dernier", async () => {
    const m = monter({ lireParties: async (id) => { if (id === "p-Bran") throw new Error("illisible"); return []; } });
    await passerLesDefaites(m.deps);
    expect(m.parties[0]!.joueurs.map((j) => [j.nom, j.bilan === null])).toEqual([["Alix", false], ["Bran", true]]);
  });
});
