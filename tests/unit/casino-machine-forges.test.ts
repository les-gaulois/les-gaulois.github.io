/**
 * Les trois forges et la fournaise de la machine du forgeron (maquette « plus d'adrénaline » du 28 novembre 2026, validée
 * par le pilote), côté règles du site (`src/lib/village/casino/machine.ts`) et de ceux qui lisent ses coups : le
 * rendement exact de chaque forge, compté en entiers ; la fournaise, ses tables au chiffre près et ses règles rejouées sur
 * beaucoup de tirages ; la lecture des neuf cases ; le robot de Discord qui recompte un coup avant de l'annoncer (avec la
 * chance de la fournaise, 1 sur 100) et son image ; la ligne de « Vos dernières parties ». Le serveur :
 * `casino-machine-serveur.test.ts`.
 */
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { casinoCard, vignetteDuGain } from "../../src/lib/casino-image";
import { chanceDuCoup, chanceEnMots, gainEnMots, lireReponseDuCasino, titreDuGain, type GrosGain } from "../../src/lib/casino-discord";
import { fmtInt } from "../../src/lib/format";
import { GazetteFonts } from "../../src/lib/gazette-image";
import { vignette } from "../../src/lib/jeu/casino-hall";
import { symbole } from "../../src/lib/jeu/casino-machine";
import {
  BRAISE,
  BRAISES_A_LA_FIN,
  COUPS_DE_MARTEAU,
  FOIS_AU_PLUS_DE_LA_FOURNAISE,
  FOIS_MOYENNES_DE_LA_FOURNAISE,
  FORGES,
  FORGE_BLANCHE,
  FOURNAISE,
  FOURNAISE_SUR_DIX_MILLE,
  SUR_DIX_MILLE,
  TABLES_DES_FORGES,
  VALEURS_DES_BRAISES,
  casesDeLaForge,
  estUneForge,
  foisDeLaForge,
  foisDeLaFournaise,
  lireLaFournaise,
  lireLesCases,
  renduMoyenDeLaForge,
  resultatDeLaForge,
  surDixMilleDeLaForge,
  tirerLaFournaise,
} from "../../src/lib/village/casino/machine";
import type { FournaiseDeLaMachine, ResultatDeLaMachine } from "../../src/lib/village/contrat-casino";
import { resumeDeLaPartie, resumeDuCoup } from "../../src/lib/village/ecran-casino";
import { graine } from "./casino-essai";

const entierDe = (h: () => number) => (n: number) => Math.floor(h() * n);
const RESULTATS: ResultatDeLaMachine[] = [-1, 0, 1, 2, 3, 4, 5];
type Cases = [number, number, number][];

/** Un hasard écrit d'avance pour les premiers appels, puis celui de `suite` ; et la liste des bornes demandées. */
function hasardEcrit(debut: readonly number[], suite: (n: number) => number): { entier: (n: number) => number; bornes: number[] } {
  const bornes: number[] = [];
  return {
    bornes,
    entier: (n) => {
      bornes.push(n);
      return bornes.length <= debut.length ? debut[bornes.length - 1]! : suite(n);
    },
  };
}

/** Les cases qui portent une braise, de 0 à 8 (rouleau × 3 + rangée). */
const braisesDes = (cases: readonly (readonly number[])[]): number[] => cases.flatMap((r, i) => r.flatMap((s, j) => (s === BRAISE ? [i * 3 + j] : [])));

/**
 * Les règles d'une fournaise, rejouées coup après coup sans passer par `lireLaFournaise` : la première règle cassée, ou
 * `null`.
 */
function regleCassee(cases: readonly (readonly number[])[], f: FournaiseDeLaMachine): string | null {
  const depart = braisesDes(cases);
  if (depart.length !== 3) return "trois braises au départ";
  if (f.braises.length < 3 || f.braises.length > 9) return "de 3 à 9 braises";
  if (depart.some((c, i) => f.braises[i]!.case !== c)) return "les trois premières sont celles des cases";
  if (new Set(f.braises.map((b) => b.case)).size !== f.braises.length || f.braises.some((b) => b.case < 0 || b.case > 8)) return "une braise par case";
  const valeurs = new Set(VALEURS_DES_BRAISES.map(([v]) => v));
  if (f.braises.some((b) => !valeurs.has(b.fois))) return "une valeur de la table";
  let posees = 3;
  let reste = COUPS_DE_MARTEAU;
  let vides = 0;
  for (const coup of f.coups) {
    if (reste === 0 || posees === 9) return "un coup après la fin";
    if (coup.length) {
      const attendu = f.braises.slice(posees, posees + coup.length).map((b) => b.case);
      if (attendu.join() !== coup.join() || [...coup].sort((a, b) => a - b).join() !== coup.join()) return "un coup pose les braises qui suivent, dans l'ordre des cases";
      posees += coup.length;
      reste = COUPS_DE_MARTEAU;
      vides = 0;
    } else {
      reste--;
      vides++;
    }
  }
  if (posees !== f.braises.length) return "chaque braise est posée par un coup";
  if (posees < 9 && (reste !== 0 || vides !== COUPS_DE_MARTEAU)) return "trois coups vides éteignent le feu";
  if (posees === 9 && vides !== 0) return "les neuf cases remplies, c'est fini";
  if (f.blanche !== (posees === 9)) return "la forge blanche, les neuf cases";
  return null;
}

describe("les trois forges", () => {
  it("rendent chacune exactement la mise, compté en entiers sur les 10 000 tirages", () => {
    // ce que rend la fournaise en moyenne, en dix-millièmes de la mise : braises × valeurs (sur 100 × 100), et la forge blanche
    const neuf = BRAISES_A_LA_FIN.find(([k]) => k === 9)![1];
    const fournaise = BRAISES_A_LA_FIN.reduce((a, [k, n]) => a + k * n, 0) * VALEURS_DES_BRAISES.reduce((a, [v, n]) => a + v * n, 0) + neuf * FORGE_BLANCHE * 100;
    expect(fournaise).toBe(165_000);
    expect(FOIS_MOYENNES_DE_LA_FOURNAISE).toBe(16.5);
    expect(BRAISES_A_LA_FIN.reduce((a, [, n]) => a + n, 0)).toBe(100);
    expect(VALEURS_DES_BRAISES.reduce((a, [, n]) => a + n, 0)).toBe(100);
    for (const forge of FORGES) {
      let ligne = 0;
      const comptes = new Map<number, number>();
      for (let r = 0; r < SUR_DIX_MILLE; r++) {
        const res = resultatDeLaForge(r, forge);
        comptes.set(res, (comptes.get(res) ?? 0) + 1);
        ligne += foisDeLaForge(forge, res);
      }
      const fournaises = comptes.get(FOURNAISE) ?? 0;
      expect(fournaises, forge).toBe(FOURNAISE_SUR_DIX_MILLE);
      expect(ligne, forge).toBe(8350);
      // 10 000 tirages d'une mise rendent 10 000 mises, ni plus ni moins
      expect(ligne * 10_000 + fournaises * fournaise, forge).toBe(SUR_DIX_MILLE * 10_000);
      expect(renduMoyenDeLaForge(forge), forge).toBe(1);
      for (const res of RESULTATS) expect(comptes.get(res) ?? 0, `${forge} ${res}`).toBe(surDixMilleDeLaForge(forge, res));
    }
  });

  it("tirent du plus rare au plus courant, puis la fournaise, puis rien", () => {
    expect(resultatDeLaForge(0, "vive")).toBe(0);
    expect(resultatDeLaForge(19, "vive")).toBe(0);
    expect(resultatDeLaForge(20, "vive")).toBe(1);
    expect(resultatDeLaForge(3249, "vive")).toBe(4);
    expect(resultatDeLaForge(3250, "vive")).toBe(FOURNAISE);
    expect(resultatDeLaForge(3349, "vive")).toBe(FOURNAISE);
    expect(resultatDeLaForge(3350, "vive")).toBe(-1);
    expect(resultatDeLaForge(9999, "ardente")).toBe(-1);
    expect(foisDeLaForge("ardente", 0)).toBe(250);
    expect(foisDeLaForge("douce", FOURNAISE)).toBe(0);
    expect(FOIS_AU_PLUS_DE_LA_FOURNAISE * 200).toBe(46_000);
    expect(Math.max(...FORGES.map((f) => TABLES_DES_FORGES[f].fois[0]!)) * 200).toBe(50_000);
    expect(FORGES.every(estUneForge)).toBe(true);
    for (const v of ["tiede", "", null, 1, "Vive"]) expect(estUneForge(v)).toBe(false);
  });
});

describe("les neuf cases", () => {
  it("lisent trois braises n'importe où comme la fournaise, une au plus comme la ligne du milieu, deux braises jamais (pas de « presque la fournaise »), le reste jamais", () => {
    const h = entierDe(graine(5));
    const autres = [0, 2, 3, 5, 6, 8];
    let vus = 0;
    for (let l = 0; l < 216; l++) {
      const milieu = [l % 6, Math.floor(l / 6) % 6, Math.floor(l / 36)];
      for (let masque = 0; masque < 64; masque++) {
        const plat = Array.from({ length: 9 }, () => h(5));
        [1, 4, 7].forEach((c, k) => (plat[c] = milieu[k]!));
        autres.forEach((c, k) => masque & (1 << k) && (plat[c] = BRAISE));
        const cases = [plat.slice(0, 3), plat.slice(3, 6), plat.slice(6, 9)];
        const [a, b, d] = milieu as [number, number, number];
        const ligne = a === b && b === d && a < 4 ? a : a === 4 && !(b === 4 && d === 4) ? 4 : -1;
        const braises = plat.filter((s) => s === BRAISE).length;
        const attendu = braises === 2 || braises > 3 ? null : braises === 3 ? (ligne === -1 ? FOURNAISE : null) : ligne;
        expect(lireLesCases(cases), plat.join()).toBe(attendu);
        vus++;
      }
    }
    expect(vus).toBe(216 * 64);
    expect(lireLesCases([[0, 5, 1], [2, 5, 3], [1, 5, 0]])).toBe(FOURNAISE); // trois braises sur la ligne
    expect(lireLesCases([[5, 3, 5], [2, 3, 0], [5, 3, 1]])).toBeNull(); // trois amphores et trois braises : jamais tiré
    expect(lireLesCases([[5, 4, 0], [2, 1, 0], [1, 2, 0]])).toBe(4); // le gui, une braise
    expect(lireLesCases([[5, 4, 5], [2, 1, 0], [1, 2, 0]])).toBeNull(); // deux braises : jamais tiré
    expect(lireLesCases([[5, 0, 1], [2, 1, 0], [1, 2, 5]])).toBeNull(); // deux braises sur un tirage perdu : jamais tiré
    expect(lireLesCases([[5, 0, 5], [5, 1, 5], [0, 2, 1]])).toBeNull(); // quatre braises
  });

  it("se tirent pour chaque résultat parmi celles qui le montrent, des six symboles, sans plus de braises que permis", () => {
    const h = entierDe(graine(9));
    for (const r of RESULTATS)
      for (let i = 0; i < 2000; i++) {
        const c = casesDeLaForge(r, h);
        expect(lireLesCases(c)).toBe(r);
        expect(c.flat().every((s) => Number.isInteger(s) && s >= 0 && s <= BRAISE)).toBe(true);
        expect(braisesDes(c).length).toBeLessThanOrEqual(r === FOURNAISE ? 3 : 1);
        if (r === FOURNAISE) expect(braisesDes(c).length).toBe(3);
      }
  });
});

describe("la fournaise", () => {
  const cases: Cases = [
    [5, 0, 1],
    [2, 5, 3],
    [1, 0, 5],
  ];

  it("tire le nombre de braises puis leurs valeurs selon leurs tables, au chiffre près", () => {
    const suite = entierDe(graine(1));
    const fins = new Map<number, number>();
    for (let u = 0; u < 100; u++) {
      const { entier, bornes } = hasardEcrit([u], suite);
      const f = tirerLaFournaise(cases, entier);
      fins.set(f.braises.length, (fins.get(f.braises.length) ?? 0) + 1);
      expect(bornes.slice(0, 1 + f.braises.length)).toEqual(Array(1 + f.braises.length).fill(100));
    }
    expect([...fins].sort((a, b) => a[0] - b[0])).toEqual(BRAISES_A_LA_FIN.map(([k, n]) => [k, n]));
    const valeurs = new Map<number, number>();
    for (let w = 0; w < 100; w++) {
      // 0 : trois braises seulement ; puis leurs trois valeurs
      const f = tirerLaFournaise(cases, hasardEcrit([0, w, w, w], suite).entier);
      expect(f.braises).toHaveLength(3);
      expect(new Set(f.braises.map((b) => b.fois)).size).toBe(1);
      valeurs.set(f.braises[0]!.fois, (valeurs.get(f.braises[0]!.fois) ?? 0) + 1);
    }
    expect([...valeurs].sort((a, b) => a[0] - b[0])).toEqual(VALEURS_DES_BRAISES.map(([v, n]) => [v, n]));
    // trois braises : rien ne tombe, trois coups vides ; neuf : la forge blanche, sans coup vide à la fin
    expect(tirerLaFournaise(cases, hasardEcrit([0, 0, 0, 0], suite).entier)).toEqual({
      braises: [
        { case: 0, fois: 1 },
        { case: 4, fois: 1 },
        { case: 8, fois: 1 },
      ],
      coups: [[], [], []],
      blanche: false,
    });
    const blanche = tirerLaFournaise(cases, hasardEcrit([99], suite).entier);
    expect(blanche.blanche).toBe(true);
    expect(blanche.coups.at(-1)!.length).toBeGreaterThan(0);
    expect(foisDeLaFournaise(blanche)).toBe(blanche.braises.reduce((a, b) => a + b.fois, 0) + FORGE_BLANCHE);
  });

  it("suit ses règles sur 60 000 fournaises tirées au hasard, et rend en moyenne 16,5 fois la mise", () => {
    const h = entierDe(graine(2026));
    const N = 60_000;
    const fins = new Map<number, number>();
    const formes = new Map<string, number>();
    let total = 0;
    let cassees = 0;
    let malLues = 0;
    let premiere: string | null = null;
    for (let essai = 0; essai < N; essai++) {
      const c = casesDeLaForge(FOURNAISE, h);
      const f = tirerLaFournaise(c, h);
      const cassee = regleCassee(c, f);
      if (cassee) {
        cassees++;
        premiere ??= cassee;
      }
      if (JSON.stringify(lireLaFournaise(c, JSON.parse(JSON.stringify(f)))) !== JSON.stringify(f)) malLues++;
      fins.set(f.braises.length, (fins.get(f.braises.length) ?? 0) + 1);
      total += foisDeLaFournaise(f);
      if (f.braises.length === 5) {
        const forme = f.coups.map((k) => k.length).join("");
        formes.set(forme, (formes.get(forme) ?? 0) + 1);
      }
    }
    expect(premiere).toBeNull();
    expect(cassees).toBe(0);
    expect(malLues).toBe(0);
    // chaque nombre de braises à sa chance : à moins de cinq écarts types de ce que dit la table
    for (const [k, n] of BRAISES_A_LA_FIN) {
      const p = n / 100;
      expect(Math.abs((fins.get(k) ?? 0) - N * p), `${k} braises`).toBeLessThan(5 * Math.sqrt(N * p * (1 - p)));
    }
    expect(Math.abs(total / N - FOIS_MOYENNES_DE_LA_FOURNAISE)).toBeLessThan(0.3);
    // deux braises nouvelles : les douze suites possibles (en un coup ou en deux, 0 à 2 coups vides avant chacun) à chances égales
    expect(formes.size).toBe(12);
    const cinq = fins.get(5)!;
    for (const [forme, n] of formes) expect(Math.abs(n - cinq / 12), forme).toBeLessThan(5 * Math.sqrt((cinq / 12) * (11 / 12)));
  });

  it("refuse, à la relecture, une fournaise qui ne suit pas ses règles", () => {
    const juste: FournaiseDeLaMachine = {
      braises: [
        { case: 0, fois: 2 },
        { case: 4, fois: 1 },
        { case: 8, fois: 20 },
        { case: 3, fois: 5 },
        { case: 1, fois: 3 },
        { case: 6, fois: 10 },
      ],
      coups: [[], [3], [], [], [1, 6], [], [], []],
      blanche: false,
    };
    expect(regleCassee(cases, juste)).toBeNull();
    expect(lireLaFournaise(cases, juste)).toEqual(juste);
    const autre = (o: Partial<FournaiseDeLaMachine>): unknown => ({ ...juste, ...o });
    const mauvaises: unknown[] = [
      null,
      "x",
      autre({ blanche: true }),
      autre({ coups: [[], [3], [], [], [1, 6], [], []] }), // le feu n'est pas éteint
      autre({ coups: [[], [3], [], [], [1, 6], [], [], [], []] }), // un coup après la fin
      autre({ coups: [[], [], [], [3], [1, 6], [], [], []] }), // trois coups vides avant une braise
      autre({ coups: [[], [3], [], [], [6, 1], [], [], []] }), // les cases d'un coup hors d'ordre
      autre({ coups: [[], [1], [], [], [3, 6], [], [], []] }), // pas les braises qui suivent
      autre({ coups: [[], [3], [], [], [1], [], [], []] }), // une braise jamais posée
      autre({ braises: [juste.braises[1]!, juste.braises[0]!, ...juste.braises.slice(2)] }), // pas l'ordre des cases
      autre({ braises: juste.braises.map((b, i) => (i === 3 ? { case: 3, fois: 4 } : b)) }), // une valeur hors de la table
      autre({ braises: juste.braises.map((b, i) => (i === 5 ? { case: 3, fois: 10 } : b)) }), // deux braises dans une case
      autre({ braises: juste.braises.map((b, i) => (i === 5 ? { case: 9, fois: 10 } : b)) }), // une case hors des neuf
    ];
    for (const m of mauvaises) expect(lireLaFournaise(cases, m), JSON.stringify(m)).toBeNull();
    // des cases qui ne montrent pas la fournaise
    expect(lireLaFournaise([[5, 0, 1], [2, 0, 3], [1, 0, 5]], juste)).toBeNull();
  });
});

/* ---------- Ceux qui lisent les coups de la machine ---------- */

const LE = "2026-11-29T20:05:00.000Z";
const ligneDeLaFile = (resultat: unknown, mise: number, rendu: number, partie = 40) => ({
  partie,
  le: LE,
  jeu: "machine",
  mise,
  rendu,
  paris: { mise },
  resultat,
  nom: "Gaulois n° 7",
  discord: "forgeron.du.village",
});
const lire = (...annonces: unknown[]) => lireReponseDuCasino({ ok: true, seuil: 1000, annonces })!;

/** Une fournaise tirée au hasard qui rend au moins `fois` fois la mise (et la forge blanche, si `blanche`), avec ses cases. */
function fournaiseQuiRend(fois: number, blanche = false): { cases: Cases; fournaise: FournaiseDeLaMachine } {
  const h = entierDe(graine(3));
  for (;;) {
    const cases = casesDeLaForge(FOURNAISE, h);
    const fournaise = tirerLaFournaise(cases, h);
    if (foisDeLaFournaise(fournaise) >= fois && (!blanche || fournaise.blanche)) return { cases, fournaise };
  }
}

describe("le robot de Discord", () => {
  it("recompte chaque forge avec sa table et dit la chance du résultat dans sa forge", () => {
    const lu = lire(
      ligneDeLaFile({ resultat: 0, forge: "vive", cases: [[5, 0, 2], [1, 0, 4], [2, 0, 3]], fournaise: null }, 20, 2000, 1),
      ligneDeLaFile({ resultat: 0, forge: "douce", cases: [[3, 0, 2], [1, 0, 5], [2, 0, 3]], fournaise: null }, 200, 5000, 2),
      ligneDeLaFile({ resultat: 0, forge: "ardente", cases: [[3, 0, 2], [1, 0, 4], [2, 0, 3]], fournaise: null }, 200, 50000, 3),
      ligneDeLaFile({ resultat: 2, forge: "ardente", cases: [[3, 2, 2], [1, 2, 4], [2, 2, 3]], fournaise: null }, 200, 2000, 4),
    );
    expect(lu.illisibles).toEqual([]);
    expect(lu.gains.map((g) => [g.tirage, chanceEnMots(chanceDuCoup(g)), titreDuGain(g)])).toEqual([
      [{ jeu: "machine", resultat: 0, ligne: [0, 0, 0], forge: "vive" }, "1 sur 500", "100 fois sa mise à la machine du forgeron"],
      [{ jeu: "machine", resultat: 0, ligne: [0, 0, 0], forge: "douce" }, "1 sur 250", "25 fois sa mise à la machine du forgeron"],
      [{ jeu: "machine", resultat: 0, ligne: [0, 0, 0], forge: "ardente" }, `1 sur ${fmtInt(2500)}`, "250 fois sa mise à la machine du forgeron"],
      [{ jeu: "machine", resultat: 2, ligne: [2, 2, 2], forge: "ardente" }, "1 sur 50", "10 fois sa mise à la machine du forgeron"],
    ]);
  });

  it("annonce la fournaise avec sa chance, 1 sur 100, et la refuse si elle ne tombe pas juste", () => {
    const { cases, fournaise } = fournaiseQuiRend(12);
    const rendu = 100 * foisDeLaFournaise(fournaise);
    const brut = JSON.parse(JSON.stringify({ resultat: 5, forge: "douce", cases, fournaise }));
    const [g] = lire(ligneDeLaFile(brut, 100, rendu)).gains as [GrosGain];
    expect(g.tirage).toEqual({ jeu: "machine", resultat: 5, ligne: [cases[0]![1], cases[1]![1], cases[2]![1]], forge: "douce", fournaise });
    expect(chanceDuCoup(g)).toEqual({ sur: 1, parmi: 100 });
    expect(titreDuGain(g)).toBe(`La fournaise, ${foisDeLaFournaise(fournaise)} fois sa mise à la machine du forgeron`);
    expect(gainEnMots(g)[2]).toBe("La fournaise s'allume une fois sur 100. La machine rend en moyenne la mise.");
    const blanche = fournaiseQuiRend(0, true);
    expect(blanche.fournaise.blanche).toBe(true);
    const gb = lire(ligneDeLaFile(JSON.parse(JSON.stringify({ resultat: 5, forge: "vive", cases: blanche.cases, fournaise: blanche.fournaise })), 20, 20 * foisDeLaFournaise(blanche.fournaise))).gains[0]!;
    expect(titreDuGain(gb)).toMatch(/^La forge blanche, \d+ fois sa mise à la machine du forgeron$/);
    // ce qui ne tombe pas juste est laissé sans être posté
    const lu = lire(
      ligneDeLaFile({ ...brut }, 100, rendu + 100, 1), // la fournaise ne rend pas cela
      ligneDeLaFile({ ...brut, fournaise: null }, 100, rendu, 2), // pas de fournaise
      ligneDeLaFile({ ...brut, fournaise: { ...fournaise, blanche: !fournaise.blanche } }, 100, rendu, 3),
      ligneDeLaFile({ ...brut, forge: "tiede" }, 100, rendu, 4), // une forge inconnue
      ligneDeLaFile({ ...brut, forge: undefined }, 100, rendu, 5), // une fournaise sans forge : jamais
      ligneDeLaFile({ resultat: 0, cases: [[5, 0, 2], [1, 0, 4], [2, 0, 3]] }, 20, 2000, 6), // une braise dans un tirage d'avant
      ligneDeLaFile({ resultat: 0, forge: "vive", cases: [[5, 0, 5], [1, 0, 4], [2, 0, 5]] }, 20, 2000, 7), // trois braises : pas un trio
      ligneDeLaFile({ resultat: 0, forge: "douce", cases: [[3, 0, 2], [1, 0, 4], [2, 0, 3]] }, 20, 2000, 8), // la douce ne rend pas 100 fois
    );
    expect(lu.gains).toEqual([]);
    expect(lu.illisibles).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("dessine la fournaise de trois braises dans les fenêtres, sans rien qui déborde de l'image", () => {
    const { cases, fournaise } = fournaiseQuiRend(12);
    const g = lire(ligneDeLaFile(JSON.parse(JSON.stringify({ resultat: 5, forge: "ardente", cases, fournaise })), 200, 200 * foisDeLaFournaise(fournaise))).gains[0]!;
    const empreinte = (t: { d: Uint8ClampedArray }) => Buffer.from(t.d).toString("base64");
    const braises = vignette("machine", 130, 100, false, { jeu: "machine", signes: [symbole(BRAISE, 12), symbole(BRAISE, 12), symbole(BRAISE, 12)] });
    expect(empreinte(vignetteDuGain(g, 130, 100))).toBe(empreinte(braises));
    expect(empreinte(braises)).not.toBe(empreinte(vignette("machine", 130, 100, false)));
    const fonts = new GazetteFonts(fileURLToPath(new URL("../../", import.meta.url)));
    const card = casinoCard(g, "https://les-gaulois.github.io", fonts.width, (c) => fonts.draws(c, "strong"));
    expect(card.texts.map((t) => t.text)).toContain(titreDuGain(g));
    for (const t of card.texts) {
      const largeur = fonts.width(t.text, t.font, t.size);
      const gauche = t.anchor === "end" ? t.x - largeur : t.x;
      expect(gauche, t.text).toBeGreaterThanOrEqual(0);
      expect(gauche + largeur, t.text).toBeLessThanOrEqual(card.width);
    }
  });
});

describe("Vos dernières parties", () => {
  it("écrit le gain de la forge du coup, la table d'avant sans forge, et « La fournaise »", () => {
    expect(resumeDeLaPartie({ jeu: "machine", resultat: 0 })).toBe("Trois statères : 100 fois");
    expect(resumeDeLaPartie({ jeu: "machine", resultat: 0, forge: "douce" })).toBe("Trois statères : 25 fois");
    expect(resumeDeLaPartie({ jeu: "machine", resultat: 1, forge: "ardente" })).toBe("Trois torques : 50 fois");
    expect(resumeDeLaPartie({ jeu: "machine", resultat: 4, forge: "ardente" })).toBe("Gui : mise rendue");
    expect(resumeDeLaPartie({ jeu: "machine", resultat: -1, forge: "vive" })).toBe("Pas de trio");
    const { fournaise } = fournaiseQuiRend(1);
    expect(resumeDeLaPartie({ jeu: "machine", resultat: 5, forge: "vive", fournaise })).toBe(`La fournaise : ${foisDeLaFournaise(fournaise)} fois`);
    expect(resumeDeLaPartie({ jeu: "machine", resultat: 5, forge: "vive" })).toBe("La fournaise");
    // le coup que le hall inscrit aussitôt garde sa forge et sa fournaise, comme get_casino les rendra
    const coup = { ok: true, partie: 3, jeu: "machine", mise: 10, rendu: 10 * foisDeLaFournaise(fournaise), god: false, solde_apres: 0, mise_du_jour: 10, reste_du_jour: null, resultat: 5, forge: "vive", cases: [], fournaise };
    expect(resumeDuCoup(coup as never)).toEqual({ jeu: "machine", resultat: 5, forge: "vive", fournaise });
    expect(resumeDuCoup({ ...coup, resultat: 2, forge: "tiede", fournaise: null } as never)).toEqual({ jeu: "machine", resultat: 2 });
  });
});
