/** Le suivi des joueurs, hors du serveur : le calcul, l'image, un passage de l'Action et la porte du robot. */
import { describe, expect, it } from "vitest";
import { GazetteFonts } from "../../src/lib/gazette-image";
import type { ApiPlayerSession, ApiVictoryGame, StoredSession } from "../../src/lib/schemas";
import { COLONNES_MAX, descriptionDuDossier, dossierSvg, renderDossier } from "../../src/lib/suivi-image";
import { chanceDAuPlus, chancesDuClan, enPoints, juger, partiesDepuis, partiesDuSuivi, somme, type PartieSuivie } from "../../src/lib/suivi-joueurs";
import { passerLeSuivi, type EtatSuivi, type PassageSuivi } from "../../src/lib/suivi-passage";
import { robotDuSuivi, type EnvoiDuDossier } from "../../src/lib/suivi-robot";

const NOW = new Date("2026-12-27T12:00:00.000Z");
const il = (heures: number) => new Date(NOW.getTime() - heures * 3_600_000).toISOString();
const partie = (o: Partial<PartieSuivie> = {}): PartieSuivie => ({ id: "p", debut: il(1), gagnee: false, points: -10, solo: true, chance: 0.3, ...o });
const plusieurs = (n: number, o: (i: number) => Partial<PartieSuivie>) => Array.from({ length: n }, (_, i) => partie({ id: `p${i}`, debut: il(n - i), ...o(i) }));
const session = (id: string, heures: number, o: Partial<StoredSession> = {}): StoredSession => ({ gameId: id, clanPlayerCount: 1, hasWon: false, numTeams: 7, playerTeams: "7", totalPlayerCount: 40, gameStart: il(heures), score: -0.1, ...o });
const ligne = (id: string, heures: number, o: Partial<ApiPlayerSession> = {}): ApiPlayerSession => ({ gameId: id, gameStart: il(heures), gameType: "Public", gameMode: "Team", gameRankedType: "unranked", clanTag: "GAL", hasWon: false, ...o });

describe("les critères", () => {
  it("calcule la chance exacte d'avoir si peu de victoires", () => {
    expect(chanceDAuPlus(0, [0.5, 0.5])).toBeCloseTo(0.25);
    expect(chanceDAuPlus(1, [0.5, 0.2])).toBeCloseTo(0.9);
    expect(chanceDAuPlus(3, [0.1, 0.2, 0.3])).toBeCloseTo(1);
  });
  it("orange : peu de points ET nettement moins de victoires que le clan", () => {
    const perd = plusieurs(12, () => ({}));
    expect(juger(perd)).toBe("orange");
    // Autant de défaites, mais un gros gain : le total passe au-dessus de 0,50.
    expect(juger(perd.map((p, i) => (i === 0 ? { ...p, gagnee: true, points: 300 } : p)))).not.toBe("orange");
  });
  it("ne signale jamais un joueur en dessous de dix parties, ni sur une série de défaites", () => {
    expect(juger(plusieurs(9, () => ({})))).toBeNull();
    expect(juger(plusieurs(3, () => ({})))).toBeNull();
  });
  it("vert : trois parties sur quatre en solo, et il gagne comme les autres, même avec un total faible", () => {
    const normal = (solo: (i: number) => boolean) => plusieurs(12, (i) => ({ gagnee: i % 4 === 0, points: i % 4 === 0 ? 20 : -10, solo: solo(i) }));
    expect(somme(normal(() => true)).total).toBeLessThanOrEqual(50);
    expect(juger(normal(() => true))).toBe("vert");
    expect(juger(normal((i) => i < 9))).toBe("vert");
    expect(juger(normal((i) => i < 8))).toBeNull();
  });
  it("tire les chances du clan de ses parties au même format, et de toutes quand un format est rare", () => {
    const solos = Array.from({ length: 40 }, (_, i) => session(`s${i}`, i + 1, { hasWon: i % 4 === 0 }));
    const team = Array.from({ length: 40 }, (_, i) => session(`t${i}`, i + 1, { hasWon: i % 2 === 0, clanPlayerCount: 5 }));
    const ch = chancesDuClan([...solos, ...team, session("robots", 1, { totalPlayerCount: 1, hasWon: true })], NOW.toISOString())!;
    expect(ch({ numTeams: 7, clanPlayerCount: 1 })).toBeCloseTo(0.25);
    expect(ch({ numTeams: 6, clanPlayerCount: 9 })).toBeCloseTo(0.5);
    expect(ch({ numTeams: 2, clanPlayerCount: 1 })).toBeCloseTo(30 / 80);
    expect(chancesDuClan([], NOW.toISOString())).toBeNull();
  });
});

describe("les parties comptées", () => {
  const sessions = new Map([session("a", 48, { score: 1.25, hasWon: true, clanPlayerCount: 3 }), session("b", 24), session("vieux", 31 * 24), session("robots", 20, { totalPlayerCount: 1 }), session("fin", 1)].map((s) => [s.gameId, s]));
  const liste = [ligne("a", 48, { hasWon: true }), ligne("b", 24), ligne("vieux", 31 * 24), ligne("robots", 20), ligne("autre", 10), ligne("b2", 5, { clanTag: "UN" })];
  const lire = (apres: string | null = null) => partiesDuSuivi(liste, sessions, sessions.get("fin")!, "GAL", () => 0.3, apres);
  it("garde les 30 jours sous le tag, et la dernière même absente de sa liste", () => {
    expect(lire().map((p) => p.id)).toEqual(["a", "b", "fin"]);
    expect(somme(lire())).toEqual({ parties: 3, victoires: 1, gagnes: 125, perdus: -20, total: 105 });
    expect(lire().map((p) => p.solo)).toEqual([false, true, true]);
  });
  it("oublie ce qui précède une exclusion", () => {
    expect(lire(il(30)).map((p) => p.id)).toEqual(["b", "fin"]);
    expect(partiesDepuis(liste, sessions, il(30), "GAL", () => 0.3).map((p) => p.id)).toEqual(["b"]);
  });
  it("écrit les points avec leur signe", () => {
    expect([324, -50, 0].map(enPoints)).toEqual(["+3,24", "−0,50", "0,00"]);
  });
});

describe("l'image", () => {
  const fonts = new GazetteFonts(process.cwd());
  const textes: string[] = [];
  const espion = { width: fonts.width, paths: (t: Parameters<GazetteFonts["paths"]>[0]) => (textes.push(t.text), fonts.paths(t)) };
  const ecrits = (n: number, sorte: "orange" | "vert" = "orange", gain = 40) => {
    textes.length = 0;
    dossierSvg({ id: "AbCd1234", nom: "Essai", sorte, parties: plusieurs(n, (i) => ({ gagnee: i % 5 === 0, points: i % 5 === 0 ? gain : -10, solo: i % 3 > 0 })) }, espion as unknown as GazetteFonts);
    return [...textes];
  };
  it("montre les points, une lettre par partie, et les mots du pilote", () => {
    const t = ecrits(12);
    expect(t).toEqual(expect.arrayContaining(["NE RAPPORTE PRESQUE RIEN", "AbCd1234", "Total pour le clan", "gagnés", "perdus", "en solo, 8 parties", "en team, 4 parties", "En solo", "En team"]));
    expect(t.filter((x) => x === "V" || x === "D")).toHaveLength(12);
    expect(t.join(" ")).not.toMatch(/ordinaire|équipes|attendu/);
    // « rapporte » ne se dit que passé 0,50 point.
    expect(ecrits(12, "vert", 100)).toContain("JOUE EN SOLO, ET RAPPORTE");
    expect(ecrits(12, "vert")).toContain("JOUE SURTOUT EN SOLO");
  });
  it("s'arrête aux quarante dernières parties, et le dit", () => {
    const t = ecrits(53);
    expect(t.filter((x) => x === "V" || x === "D")).toHaveLength(COLONNES_MAX);
    expect(t).toContain("Les 40 dernières parties sur 53");
  });
  it("se dessine, même toutes les parties à zéro point et un pseudo impossible à écrire", async () => {
    const d = { id: "AbCd1234", nom: "Essai 🐗", sorte: "orange" as const, parties: plusieurs(10, () => ({ points: 0 })) };
    const png = await renderDossier(d, fonts, process.cwd());
    expect([...png.subarray(1, 4)].map((c) => String.fromCharCode(c)).join("")).toBe("PNG");
    expect(descriptionDuDossier(d)).toContain("10 parties, 10 en solo");
  });
});

describe("un passage", () => {
  const vieilles = Array.from({ length: 60 }, (_, i) => session(`v${i}`, 30 + i, { hasWon: i % 2 === 0 && i > 14, score: i % 2 === 0 && i > 14 ? 0.5 : -0.1 }));
  const nouvelle = session("neuve", 1);
  const perdant = [ligne("neuve", 1), ...Array.from({ length: 14 }, (_, i) => ligne(`v${i}`, 30 + i))];
  const jeu = (joueurs: { id: string; nom: string; tag?: string }[]) => ({ info: { players: joueurs.map((j) => ({ publicID: j.id, username: j.nom, clanTag: j.tag ?? "GAL", hasStats: true, clientID: j.id })) } }) as unknown as ApiVictoryGame;
  function passage(o: Partial<PassageSuivi> & { libres?: ReadonlyMap<string, string | null> | null; envoi?: EnvoiDuDossier } = {}) {
    const vu = { postes: [] as string[], notes: [] as EtatSuivi[], journal: [] as string[], bilans: [] as unknown[] };
    const p: PassageSuivi = {
      etat: { done: [] },
      sessions: [...vieilles, nouvelle],
      members: null,
      tag: "GAL",
      now: NOW,
      jusqua: Date.now() + 60_000,
      lirePartie: async () => jeu([{ id: "Perd0001", nom: "[GAL] Brennos" }, { id: "Autre001", nom: "X", tag: "UN" }]),
      estMembre: async () => true,
      lireListe: async () => perdant,
      robot: { aRegarder: async (ids) => (o.libres === undefined ? new Map(ids.map((i) => [i, null])) : o.libres), poster: async () => ({ etat: "poste" }), bilansAFaire: async () => [], noterBilan: async (...a) => (vu.bilans.push(a), true) },
      poster: async (d) => (vu.postes.push(`${d.sorte} ${d.nom} ${d.id}`), o.envoi ?? { etat: "poste" }),
      noter: (e) => void vu.notes.push(structuredClone(e)),
      log: (l) => void vu.journal.push(l),
      ...o,
    };
    return { p, vu };
  }
  it("note les parties du moment au premier passage, sans rien poster", async () => {
    const { p, vu } = passage({ etat: null });
    expect(await passerLeSuivi(p)).toBe(true);
    expect(vu.postes).toEqual([]);
    expect(vu.notes.at(-1)!.done.map(([id]) => id)).toEqual(["neuve"]);
  });
  it("poste le dossier d'un joueur du clan, une fois, sans nom ni identifiant au journal", async () => {
    const { p, vu } = passage();
    expect(await passerLeSuivi(p)).toBe(true);
    expect(vu.postes).toEqual(["orange Brennos Perd0001"]);
    expect(vu.journal.join("\n")).not.toMatch(/Brennos|Perd0001/);
    const encore = passage({ etat: vu.notes.at(-1)! });
    await passerLeSuivi(encore.p);
    expect(encore.vu.postes).toEqual([]);
  });
  it("laisse tranquille qui a déjà un dossier, qui n'est pas du clan, et qui repart de zéro", async () => {
    for (const o of [{ libres: new Map() }, { estMembre: async () => false }, { libres: new Map([["Perd0001", il(2)]]) }]) {
      const { p, vu } = passage(o);
      expect(await passerLeSuivi(p)).toBe(true);
      expect(vu.postes).toEqual([]);
      expect(vu.notes).toHaveLength(1);
    }
  });
  it("réessaie au passage suivant si le dossier ne part pas, si la base ou la partie ne répond pas", async () => {
    const refuse = passage({ envoi: { etat: "refuse", raison: "réponse 503" } });
    expect(await passerLeSuivi(refuse.p)).toBe(false);
    expect(refuse.vu.notes).toEqual([]);
    const base = passage({ libres: null });
    expect(await passerLeSuivi(base.p)).toBe(false);
    expect(base.vu.notes).toEqual([]);
    const api = passage({ lirePartie: async () => Promise.reject(new Error("HTTP 503")) });
    await passerLeSuivi(api.p);
    expect(api.vu.notes).toEqual([]);
  });
  it("écrit le bilan des parties en team depuis la décision", async () => {
    const team = session("team", 40, { clanPlayerCount: 4, hasWon: true, score: 1.5 });
    const { p, vu } = passage({ etat: { done: [["neuve", nouvelle.gameStart]] }, sessions: [...vieilles, team, nouvelle], lireListe: async () => [ligne("team", 40, { hasWon: true }), ligne("neuve", 1)] });
    p.robot.bilansAFaire = async () => [{ id: 7, joueur: "Perd0001", depuis: il(100) }];
    expect(await passerLeSuivi(p)).toBe(true);
    expect(vu.bilans).toEqual([[7, 1, 150]]);
  });
});

describe("la porte du robot", () => {
  const faux = (status: number, corps: unknown) => robotDuSuivi({ url: "https://p.supabase.co/", key: "cle", salon: "555566667777888899", fetch: (async () => new Response(JSON.stringify(corps), { status })) as typeof fetch });
  const D = { joueur: "Perd0001", nom: "Brennos", sorte: "orange" as const, points: 1, parties: 12, alt: "x" };
  it("dit si le dossier est posté, déjà là, ou refusé, sans montrer le joueur", async () => {
    expect(await faux(200, { ok: true }).poster(D, new Uint8Array(1))).toEqual({ etat: "poste" });
    expect(await faux(200, { ok: true, deja: true }).poster(D, new Uint8Array(1))).toEqual({ etat: "deja" });
    for (const [s, c] of [[404, {}], [200, { ok: false, error: "discord", statut: 403 }], [503, { ok: false, error: "serveur" }]] as const) {
      const r = await faux(s, c).poster(D, new Uint8Array(1));
      expect(r.etat).toBe("refuse");
      expect(JSON.stringify(r)).not.toMatch(/Brennos|Perd0001|cle"/);
    }
  });
  it("lit les joueurs libres, ou `null` sans la migration", async () => {
    expect(await faux(200, { ok: true, joueurs: [{ joueur: "Perd0001", apres: null }] }).aRegarder(["Perd0001"])).toEqual(new Map([["Perd0001", null]]));
    expect(await faux(404, {}).aRegarder(["Perd0001"])).toBeNull();
    expect(await faux(404, {}).bilansAFaire()).toEqual([]);
  });
});
