import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { familierDeLArene, gauloisDeLArene } from "../../src/lib/accueil-scenes";
import { courseAvecLeVoisin, groupesDuMat, heuresDuVoyage, partieDuReplay, recordsDuVoyage, utilesDuVoyage } from "../../src/lib/accueil-voyage";
import { PAR_RANG, cartesACollectionner, dessinDeLaCarte, melanger, rangsDuDefile } from "../../src/lib/cartes-de-l-accueil";
import { loadMembers } from "../../src/lib/data";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { saitPorter } from "../../src/lib/jeu/porteurs";
import { photoDeGroupe } from "../../src/lib/photo-de-groupe";
import type { LigneDuClassement } from "../../src/lib/rejeu/bilan";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index";

const membre = (id: string, rarete: string | null, victoires: number | null) => ({ id, pseudo: id.toUpperCase(), rarete, victoires });

describe("les Gaulois du haut de l'accueil", () => {
  it("ne prend que des Gaulois relevés, et n'écrit pas un nombre de victoires inconnu", () => {
    const l = gauloisDeLArene([membre("a", "divin", 1), membre("b", "commun", null), membre("c", "legendaire", 1200)], (id) => (id === "c" ? null : TENUE_DE_DEPART), () => null);
    expect(l.map((g) => [g.nom, g.sous])).toEqual([["A", "1 victoire avec le clan"], ["B", ""]]);
  });
  it("écrit un familier en palette et en cases, sans rien perdre", () => {
    const f = familierDeLArene(FAMILIERS[0]!.id)!;
    expect(f.cases).toHaveLength(f.w * f.h);
    expect(Math.max(...[...f.cases].filter((c) => c !== ".").map((c) => c.charCodeAt(0) - 48))).toBe(f.palette.length - 1);
    expect(familierDeLArene("inconnu")).toBeNull();
  });
});

describe("les cartes à collectionner", () => {
  it("chaque carte n'y est qu'une fois et a son dessin", () => {
    const l = cartesACollectionner();
    expect(l.length).toBeGreaterThan(300);
    expect(new Set(l.map((c) => JSON.stringify(c))).size).toBe(l.length);
    for (const c of l) expect(dessinDeLaCarte(c)).toBeTruthy();
  });
  it("mélange sans perdre ni ajouter, toujours pareil", () => {
    const l = Array.from({ length: 50 }, (_, i) => i);
    expect([...melanger(l)].sort((a, b) => a - b)).toEqual(l);
    expect(melanger(l)).toEqual(melanger(l));
  });
  it("fait défiler toutes les cartes d'une rareté, chacune dite une seule fois, sur deux rangs assez longs", () => {
    expect(rangsDuDefile([])).toEqual([]);
    for (const n of [1, 2, 11, 12, 20, 25, 106]) {
      const l = Array.from({ length: n }, (_, i) => i);
      const rangs = rangsDuDefile(l);
      expect(rangs).toHaveLength(2);
      for (const rang of rangs) expect(rang.length).toBeGreaterThanOrEqual(PAR_RANG);
      expect(rangs.flat().filter((x) => !x.copie).map((x) => x.c).sort((a, b) => a - b)).toEqual(l);
    }
  });
  it("a de quoi faire porter les cartes par des familiers de toutes sortes", () => {
    const l = FAMILIERS.filter(saitPorter);
    expect(l.length).toBeGreaterThan(20);
    expect(new Set(l.map((f) => f.famille)).size).toBeGreaterThan(3);
  });
});

describe("les chiffres des dernières scènes", () => {
  it("additionne les jours, heure par heure ; sans données, rien et non zéro", () => {
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(2));
    expect(heuresDuVoyage({ grid, players: grid, total: 336, max: 2, from: "", to: "" })).toEqual(Array(24).fill(14));
    expect(heuresDuVoyage(null)).toEqual([]);
  });
  it("suit le voisin le mieux classé et saute les jours sans relevé", () => {
    const points = [{ date: "2026-12-01", value: -3.4 }, { date: "2026-12-02", value: null }, { date: "2026-12-03", value: 12.6 }];
    expect(courseAvecLeVoisin([{ clanTag: "FR", rank: 4, points: [] }, { clanTag: "ITA", rank: 2, points }])).toEqual({ rival: "ITA", ecarts: [["1er décembre", -3], ["3 décembre", 13]] });
    expect(courseAvecLeVoisin([{ clanTag: "ITA", rank: 2, points: points.slice(0, 2) }]).ecarts).toEqual([]);
    expect(courseAvecLeVoisin(null).ecarts).toEqual([]);
  });
  it("ne montre un record que s'il existe", () => {
    const p = { place: 1, id: "a", username: "A", value: 32, from: "2026-12-01", to: "2026-12-02" };
    const r = recordsDuVoyage({ streaks: [p], days: [] }, [{ id: "a", pseudo: "A", victoires: null }, { id: "b", pseudo: "B", victoires: 1974 }], () => null);
    expect(r.map((x) => [x.nom, x.valeur.replace(/\s/g, " "), x.mot])).toEqual([["A", "32", "victoires d'affilée"], ["B", "1 974", "victoires sous le tag"]]);
    expect(recordsDuVoyage(null, [], () => null)).toEqual([]);
  });
  it("garde le rang du classement de l'utilité, égalités comprises, et un axe jamais compté reste vide", () => {
    const l = (nom: string, utilite: number) => ({ nom, parties: 6, utilite, axes: { economie: 90, combat: null, soutien: 120 }, artillerie: 140, titres: {} }) as unknown as LigneDuClassement;
    const lignes = [l("A", 130), l("B", 120), l("C", 120)];
    const u = utilesDuVoyage(lignes, new Map([["A", 1], ["B", 2], ["C", 2]]), new Map(), () => null);
    expect(u.map((x) => x.rang)).toEqual(["1er", "2e", "2e"]);
    expect(u[0]!.axes).toEqual([120, null, 90, 140]);
    expect(utilesDuVoyage(lignes.slice(0, 2), new Map(), new Map(), () => null)).toEqual([]);
  });
  it("reprend les tailles de groupe du site, avec leur nombre de parties", () => {
    const g = groupesDuMat({ sizes: [{ label: "Seul sous le tag", games: 7130, wins: 1500, winRate: 21 }, { label: "8 joueurs du clan ou plus", games: 90, wins: 80, winRate: 88.9 }], games: 7220, soloShare: 98 });
    expect(g.map((x) => [x.n, x.taux, x.parties])).toEqual([[1, 21, 7130], [9, 88.9, 90]]);
    expect(groupesDuMat(null)).toEqual([]);
  });
  it("dit la partie filmée telle que les relevés la donnent, et rien quand ils ne l'ont pas", () => {
    const s = { gameId: "a", clanPlayerCount: 8, hasWon: true, numTeams: 7, playerTeams: "7", totalPlayerCount: 52, gameStart: "2026-12-28T17:16:15.396Z", score: 2.64 };
    const g = { id: "a", map: "Aegean", seconds: 757, win: 0, clans: [] };
    expect(partieDuReplay("a", [s], [g])).toEqual({ carte: "Mer Égée", sous: "7 équipes · Lundi 28 décembre à 18:16", gaulois: 8, joueurs: 52, points: 2.64, secondes: 757 });
    expect(partieDuReplay("b", [s], [g])).toBeNull();
    expect(partieDuReplay("a", [s], [])).toBeNull();
  });
  it("ne publie aucun identifiant de joueur dans le fil du replay", () => {
    const { f } = JSON.parse(readFileSync("public/accueil/voyage/replay.json", "utf8")) as { f: unknown[][] };
    expect(f.length).toBeGreaterThan(0);
    for (const fait of f) expect(fait.map((v) => typeof v)).toEqual(["number", "string", "string", "string", "string"]);
    const ids = (loadMembers()?.members ?? []).flatMap((m) => m.publicId ?? []);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => JSON.stringify(f).includes(`"${id}"`))).toEqual([]);
  });
  it("dit que « Tirer une carte » n'est qu'un exemple", () => {
    const source = readFileSync("src/components/accueil/LesCartes.tsx", "utf8");
    expect(/MOT_DU_TIRAGE = "Tirage d'exemple : rien n'est gagné/.test(source)).toBe(true);
    expect(/<dialog[\s\S]*\{MOT_DU_TIRAGE\}[\s\S]*<\/dialog>/.test(source)).toBe(true);
  });
});

describe("la photo de groupe des vocaux", () => {
  const m = (tenue: object | null, familier: string | null = null) => ({ tenue, familier });
  it("met devant ceux qui ont leur Gaulois, au fond les autres, sans rien de flou ni hors du cadre", () => {
    for (const largeur of [328, 700, 1200])
      for (const n of [1, 3, 5, 9]) {
        const { hauteur, places } = photoDeGroupe([m(null), ...Array.from({ length: n }, () => m({}))], largeur);
        expect(places.filter((p) => p.rang === "fond")).toHaveLength(1);
        expect(places.filter((p) => p.rang !== "fond")).toHaveLength(largeur < 560 ? Math.min(5, n) : n);
        for (const p of places) {
          expect([p.x, p.sol, p.e].every(Number.isInteger)).toBe(true);
          expect(p.milieu).toBeGreaterThan(0);
          expect(p.milieu).toBeLessThan(largeur);
          expect(p.sol).toBeLessThan(hauteur);
        }
      }
  });
  it("place les familiers au premier rang, et ne dessine rien sans personne", () => {
    const { places } = photoDeGroupe([m({}), m({}), m({}), m({}), m({}), m({}, "hibou")], 1000);
    expect(places.find((p) => p.membre.familier)?.rang).toBe("devant");
    expect(photoDeGroupe([], 1000)).toEqual({ hauteur: 0, places: [] });
  });
});
