import { describe, expect, it } from "vitest";
import type { Bilan30Jours } from "../../src/lib/bilan-30-jours";
import { defaitesAAnnoncer, passerLesDefaites, type Defaite, type EtatDefaites, type PassageDefaites } from "../../src/lib/defaites";
import type { ApiVictoryGame, StoredMembers, StoredSession } from "../../src/lib/schemas";

const NOW = new Date("2026-12-26T18:00:00.000Z");
const ilYA = (heures: number) => new Date(NOW.getTime() - heures * 3_600_000).toISOString();
const session = (gameId: string, heures: number, score: number, plus: Partial<StoredSession> = {}): StoredSession => ({ gameId, clanPlayerCount: 2, hasWon: score > 0, numTeams: 4, playerTeams: "4", totalPlayerCount: 24, gameStart: ilYA(heures), score, ...plus });

describe("defaitesAAnnoncer", () => {
  it("prend les défaites récentes pas encore passées, la plus ancienne d'abord, cinq au plus", () => {
    const sessions = [session("neuve", 1, -0.2), session("vue", 2, -0.2), session("gagnee", 1, 1), session("vieille", 7, -0.2), session("avant", 3, -0.3), session("seul", 1, 0, { totalPlayerCount: 1 })];
    expect(defaitesAAnnoncer({ done: [["vue", ilYA(2)]] }, sessions, NOW).map((s) => s.gameId)).toEqual(["avant", "neuve"]);
    expect(defaitesAAnnoncer(null, sessions, NOW)).toEqual([]);
    expect(defaitesAAnnoncer({ done: [] }, Array.from({ length: 9 }, (_, i) => session(`d${i}`, 1, -1)), NOW)).toHaveLength(5);
  });
});

const bilan = (total: number): Bilan30Jours => ({ victoires: 1, defaites: 1, gagnes: total + 0.5, perdus: -0.5, total });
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
      lireBilans: async (ids) => new Map(ids.map((id) => [id, bilan(id === "p-Alix" ? 1.5 : -0.5)])),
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
    expect(m.parties[0]!.perdus).toBe(-0.5);
    expect(m.parties[0]!.joueurs).toEqual([
      { nom: "Bran", client: "c-Bran", id: null, bilan: bilan(-0.5) },
      { nom: "Alix", client: "c-Alix", id: "p-Alix", bilan: bilan(1.5) },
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
    const m = monter({ lireBilans: async () => new Map([["p-Alix", bilan(3)]]) });
    await passerLesDefaites(m.deps);
    expect(m.parties[0]!.joueurs.map((j) => [j.nom, j.bilan === null])).toEqual([["Alix", false], ["Bran", true]]);
  });
});
