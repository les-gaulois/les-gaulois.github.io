/**
 * La palissade ardente et la course à plusieurs couloirs (maquette validée par le pilote le 28 novembre 2026) : les règles
 * du site, sur toutes les issues, rendent exactement la mise ; l'écran dit ce qui est sorti ; la plaque d'une coupe dit le
 * gain de la table du statère qui y tombe ; le robot des gros gains relit et recompte ces coups avec les règles du site.
 * Le serveur, lui, est comparé au TypeScript dans casino-palissade-course-serveur.test.ts.
 */
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { casinoCard, vignetteDuGain } from "../../src/lib/casino-image";
import { aDuTirage, chanceDuCoup, gainEnMots, lireReponseDuCasino, titreDuGain, type GrosGain } from "../../src/lib/casino-discord";
import { fmtInt } from "../../src/lib/format";
import { GazetteFonts } from "../../src/lib/gazette-image";
import { motsDesParis, motsDuPari } from "../../src/lib/jeu/casino-course";
import { vignette } from "../../src/lib/jeu/casino-hall";
import { RANGS_PAR_TABLE, SceneDeLaPalissade, chancesDuRangDeLaTable, coupesEnMots, dixiemesDe, mesurerLaPalissade, peindrePlaque, rangDeLaCoupe, xDeLaCoupe } from "../../src/lib/jeu/casino-palissade";
import type { FabriqueDImages, ImageDeLaScene, Pinceau } from "../../src/lib/jeu/casino-scene";
import { Toile } from "../../src/lib/jeu/casino-toile";
import { COULOIRS, TOTAL_DES_PARTS, couloirPour, couloirsDesMises, payerLaCourse, renduDeLaCourse } from "../../src/lib/village/casino/course";
import { foisEcrit } from "../../src/lib/village/casino/commun";
import { CHANCES_DES_COUPES, DIXIEMES_PAR_TABLE, coupeDe, dixiemesSur256, renduDeLaCoupe } from "../../src/lib/village/casino/palissade";
import { MISE_DE_DEPART_AU_PLUS, PARIS_DE_LA_COURSE, TABLES_DE_LA_PALISSADE, type CoupDuCasino } from "../../src/lib/village/contrat-casino";
import { resumeDeLaPartie, resumeDuCoup } from "../../src/lib/village/ecran-casino";
import { graine } from "./casino-essai";

/** Les 256 chemins possibles du statère. */
const CHEMINS = Array.from({ length: 256 }, (_, n) => Array.from({ length: 8 }, (_, r) => (n >> r) & 1));
/** Toutes les mises d'un lâcher : 10 à 200. */
const MISES = Array.from({ length: MISE_DE_DEPART_AU_PLUS / 10 }, (_, i) => 10 * (i + 1));

describe("la palissade : deux tables", () => {
  it("rend exactement la mise en moyenne à chaque table, sur les 256 chemins et pour chaque mise, en statères entiers", () => {
    for (const table of TABLES_DE_LA_PALISSADE) {
      expect(dixiemesSur256(table), table).toBe(2560);
      for (const m of MISES) {
        let total = 0;
        for (const c of CHEMINS) {
          const r = renduDeLaCoupe(m, coupeDe(c), table);
          expect(Number.isInteger(r)).toBe(true);
          total += r;
        }
        expect(total, `${table} ${m}`).toBe(256 * m);
      }
    }
  });

  it("paie à l'ardente 50, 8, 0,5, 0, 0, 0, 0,5, 8 et 50 fois la mise, et garde la sage telle quelle", () => {
    expect(DIXIEMES_PAR_TABLE.ardente).toEqual([500, 80, 5, 0, 0, 0, 5, 80, 500]);
    expect(DIXIEMES_PAR_TABLE.sage).toEqual([190, 40, 15, 5, 2, 5, 15, 40, 190]);
    expect(CHANCES_DES_COUPES.reduce((a, b) => a + b, 0)).toBe(256);
    expect(Array.from({ length: 9 }, (_, k) => renduDeLaCoupe(200, k, "ardente"))).toEqual([10000, 1600, 100, 0, 0, 0, 100, 1600, 10000]);
    // sans table, la sage : l'appel d'avant
    for (let k = 0; k <= 8; k++) expect(renduDeLaCoupe(30, k)).toBe(renduDeLaCoupe(30, k, "sage"));
    // l'ardente gagne moins souvent : elle ne rend rien 182 fois sur 256, paie plus que la mise 18 fois sur 256
    expect(RANGS_PAR_TABLE.ardente.map((d) => chancesDuRangDeLaTable("ardente", d))).toEqual([2, 16, 56, 182]);
    expect(CHANCES_DES_COUPES.reduce((s, c, k) => s + (DIXIEMES_PAR_TABLE.ardente[k]! > 10 ? c : 0), 0)).toBe(18);
    expect(CHANCES_DES_COUPES.reduce((s, c, k) => s + (DIXIEMES_PAR_TABLE.sage[k]! > 10 ? c : 0), 0)).toBe(74);
  });

  it("montre chaque coupe avec son chiffre et ses mots, d'après les règles du serveur", () => {
    for (const table of TABLES_DE_LA_PALISSADE)
      for (let k = 0; k <= 8; k++) expect(rangDeLaCoupe(k, table).signe, `${table} ${k}`).toBe(foisEcrit(DIXIEMES_PAR_TABLE[table][k]!));
    expect(coupesEnMots("ardente")).toBe("50 fois la mise, 8 fois, la moitié, rien, rien, rien, la moitié, 8 fois, 50 fois");
    expect(resumeDeLaPartie({ jeu: "palissade", coupe: 0, table: "ardente" })).toBe("Ardente : 50 fois la mise");
    expect(resumeDeLaPartie({ jeu: "palissade", coupe: 4, table: "ardente" })).toBe("Ardente : rien");
    expect(resumeDeLaPartie({ jeu: "palissade", coupe: 4 })).toBe("Le cinquième");
    const coup = (x: Record<string, unknown>) => ({ ok: true, partie: 1, mise: 10, rendu: 0, god: false, solde_apres: 0, mise_du_jour: 10, reste_du_jour: null, ...x }) as CoupDuCasino & Record<string, unknown>;
    expect(resumeDuCoup(coup({ jeu: "palissade", table: "ardente", chemin: [], coupe: 8 }))).toEqual({ jeu: "palissade", coupe: 8, table: "ardente" });
    expect(resumeDuCoup(coup({ jeu: "palissade", table: "sage", chemin: [], coupe: 8 }))).toEqual({ jeu: "palissade", coupe: 8 });
  });

  it("garde à la plaque d'une coupe le gain du statère qui y tombe, même si la table a changé pendant sa chute", () => {
    // Des images qui gardent leur toile, un pinceau qui note chaque image posée et où.
    const fabrique: FabriqueDImages = {
      image: (t: Toile) => ({ width: t.w, height: t.h, toile: t }) as unknown as ImageDeLaScene,
      surface: (w: number, h: number) => ({ image: { width: w, height: h } as unknown as ImageDeLaScene, pinceau: pinceau([]) }),
    };
    const poses: { toile?: Toile; x: number; y: number; a: number }[] = [];
    function pinceau(liste: typeof poses): Pinceau {
      const rien = (): void => undefined;
      const p = { fillStyle: "", globalAlpha: 1, imageSmoothingEnabled: true, clearRect: rien, save: rien, restore: rien, beginPath: rien, rect: rien, clip: rien, fillRect: rien } as Record<string, unknown>;
      p["drawImage"] = (im: { toile?: Toile }, x: number, y: number) => void liste.push({ toile: im.toile, x, y, a: p["globalAlpha"] as number });
      return p as unknown as Pinceau;
    }
    const W = 1044;
    const G = mesurerLaPalissade(W);
    const plaque = (k: number, table: "sage" | "ardente"): Uint8ClampedArray => {
      const t = new Toile(G.DX - 2, 11);
      peindrePlaque(t, 0, 0, G.DX - 2, dixiemesDe(k, table));
      return t.d;
    };
    const posee = (k: number) => poses.filter((p) => p.x === xDeLaCoupe(G, k) - (G.DX - 2) / 2 && p.y === G.yPlaque && p.toile && p.toile.w === G.DX - 2 && p.toile.h === 11);
    const sc = new SceneDeLaPalissade<number>(W, fabrique, (v) => renduDeLaCoupe(v.m, v.k, v.table ?? "sage"), { alea: graine(9) });
    sc.preparer(W, false, "ardente");
    // Un statère ardent part vers la coupe 4 (rien à l'ardente) ; la sage est choisie pendant sa chute.
    sc.lancer(CHEMINS[15]!, 4, 20, 1);
    sc.preparer(W, false, "sage");
    let pas = 0;
    while (sc.volees.length && pas++ < 60 * 10) sc.pas(1 / 60);
    poses.length = 0;
    sc.dessiner(pinceau(poses), false);
    // La plaque de l'ardente (« 0 ») est posée sur celle de la sage (« 0,2 ») de la coupe 4, et sur aucune autre.
    expect(posee(4).map((p) => [...p.toile!.d])).toEqual([[...plaque(4, "ardente")]]);
    for (const k of [0, 1, 2, 3, 5, 6, 7, 8]) expect(posee(k), String(k)).toEqual([]);
    // Elle s'efface avec la lueur de la coupe, et la plaque du décor revient.
    for (let i = 0; i < 60 * 4; i++) sc.pas(1 / 60);
    poses.length = 0;
    sc.dessiner(pinceau(poses), false);
    expect(posee(4)).toEqual([]);
    // Un statère de la table du panneau : rien n'est posé sur sa plaque.
    sc.poserUnStatere(CHEMINS[0]!, 0, 10, 2, "sage");
    poses.length = 0;
    sc.dessiner(pinceau(poses), true);
    expect(posee(0)).toEqual([]);
    // Posé sans mouvement à l'ardente, puis la sage choisie : la plaque de l'ardente reste sur la coupe où il est posé.
    sc.poserUnStatere(CHEMINS[255]!, 8, 10, 3, "ardente");
    poses.length = 0;
    sc.dessiner(pinceau(poses), true);
    expect(posee(8).map((p) => [...p.toile!.d])).toEqual([[...plaque(8, "ardente")]]);
  });
});

describe("la course : plusieurs couloirs", () => {
  it("rend exactement la mise en moyenne, couloir par couloir, sur les 24 tirages", () => {
    expect(COULOIRS.reduce((s, c) => s + c.parts, 0)).toBe(TOTAL_DES_PARTS);
    for (const [v, c] of COULOIRS.entries()) {
      expect(c.fois * c.parts, String(v)).toBe(TOTAL_DES_PARTS);
      for (const m of MISES) expect(Array.from({ length: TOTAL_DES_PARTS }, (_, n) => renduDeLaCourse(m, v, couloirPour(n))).reduce((a, b) => a + b, 0)).toBe(TOTAL_DES_PARTS * m);
    }
  });

  it("paie seul le couloir gagnant, et rend en moyenne exactement la mise de toute table de paris", () => {
    const alea = graine(20261129);
    for (let i = 0; i < 2000; i++) {
      const paris: Record<string, number> = {};
      let reste = MISE_DE_DEPART_AU_PLUS;
      for (const id of PARIS_DE_LA_COURSE)
        if (alea() < 0.5 && reste >= 10) {
          const m = 10 * (1 + Math.floor(alea() * Math.min(5, reste / 10)));
          paris[id] = m;
          reste -= m;
        }
      if (!Object.keys(paris).length) paris["c0"] = 10;
      const mise = Object.values(paris).reduce((a, b) => a + b, 0);
      let total = 0;
      for (let n = 0; n < TOTAL_DES_PARTS; n++) {
        const g = couloirPour(n);
        const r = payerLaCourse(paris, g);
        expect(r.total).toBe((paris[`c${g}`] ?? 0) * COULOIRS[g]!.fois);
        expect(Object.entries(r.parPari).filter(([, x]) => x > 0).map(([id]) => id)).toEqual(paris[`c${g}`] ? [`c${g}`] : []);
        total += r.total;
      }
      expect(total, JSON.stringify(paris)).toBe(TOTAL_DES_PARTS * mise);
    }
  });

  it("lit les couloirs des paris et le dit au croupier, sans jamais additionner deux victoires", () => {
    expect(couloirsDesMises({ c5: 20, c1: 40, c3: 0, x: 10 })).toEqual([1, 5]);
    expect(motsDesParis({ c2: 70 })).toEqual(motsDuPari(2, 70));
    expect(motsDesParis({ c1: 40, c3: 20, c5: 20 })).toEqual(["Couloirs 2, 4 et 6", "80 misés, de 160 à 480 si l'un gagne"]);
    expect(motsDesParis({ c0: 40, c1: 30 })).toEqual(["Couloirs 1 et 2", "70 misés, 120 si l'un gagne"]);
    const coup = { ok: true, partie: 1, jeu: "course", mise: 60, rendu: 0, god: false, solde_apres: 0, mise_du_jour: 60, reste_du_jour: null, gagnant: 3, par_pari: { c0: 0 } } as CoupDuCasino & Record<string, unknown>;
    expect(resumeDuCoup(coup)).toEqual({ jeu: "course", gagnant: 3 });
    expect(resumeDeLaPartie({ jeu: "course", gagnant: 3 })).toBe("Couloir 4");
  });
});

/* ---------- Le robot des gros gains ---------- */

const LE = "2026-11-29T20:05:00.000Z";
const ligne = (o: Record<string, unknown>) => ({ partie: 21, le: LE, jeu: "palissade", mise: 200, rendu: 10000, nom: "Gaulois n° 12", discord: "druide.des.bois", ...o });
const lire = (...annonces: unknown[]) => lireReponseDuCasino({ ok: true, annonces })!;
const ARDENTE = { paris: { mise: 200, table: "ardente" }, resultat: { table: "ardente", chemin: [1, 1, 1, 1, 1, 1, 1, 1], coupe: 8 } };
const PLUSIEURS = { jeu: "course", mise: 200, rendu: 2400, paris: { c0: 50, c3: 50, c5: 100 }, resultat: { gagnant: 5, par_pari: { c0: 0, c3: 0, c5: 2400 } } };

describe("le robot des gros gains", () => {
  it("relit la palissade ardente et la course à plusieurs couloirs, et les recompte avec les règles du site", () => {
    const lu = lire(ligne({ partie: 1, ...ARDENTE }), ligne({ partie: 2, ...PLUSIEURS }), ligne({ partie: 3, jeu: "course", mise: 100, rendu: 2400, paris: { couloir: 5, mise: 100 }, resultat: { couloir: 5, gagnant: 5 } }));
    expect(lu.illisibles).toEqual([]);
    expect(lu.gains.map((g) => g.tirage)).toEqual([
      { jeu: "palissade", coupe: 8, table: "ardente" },
      { jeu: "course", gagnant: 5, paris: { c0: 50, c3: 50, c5: 100 } },
      { jeu: "course", couloir: 5, gagnant: 5 },
    ]);
    const [ardente, plusieurs] = lu.gains as [GrosGain, GrosGain, GrosGain];
    expect(titreDuGain(ardente)).toBe("50 fois sa mise à la palissade ardente");
    expect(aDuTirage(plusieurs.tirage)).toBe("à la course des familiers");
    // la vraie chance : les deux coupes du bord sur 256 ; le seul couloir 6 sur 24
    expect(chanceDuCoup(ardente)).toEqual({ sur: 1, parmi: 128 });
    expect(chanceDuCoup(plusieurs)).toEqual({ sur: 1, parmi: 24 });
    expect(gainEnMots(ardente)[0]).toBe(`@druide.des.bois gagne ${fmtInt(9800)} statères à la palissade ardente.`);
  });

  it("laisse, sans les poster, les coups qui ne tombent pas juste", () => {
    const lu = lire(
      ligne({ partie: 1, ...ARDENTE, rendu: 3800 }), // 3 800, c'est la sage
      ligne({ partie: 2, ...ARDENTE, resultat: { ...ARDENTE.resultat, table: "brulante" } }), // table inconnue
      ligne({ partie: 3, ...ARDENTE, paris: { mise: 200, table: "sage" } }), // les paris et le résultat ne disent pas la même table
      ligne({ partie: 4, paris: { mise: 200 }, resultat: { chemin: [1, 1, 1, 1, 1, 1, 1, 1], coupe: 8 } }), // la sage ne rend pas 10 000
      ligne({ partie: 5, ...PLUSIEURS, mise: 150 }), // les paris ne font pas la mise
      ligne({ partie: 6, ...PLUSIEURS, resultat: { gagnant: 3, par_pari: {} } }), // le couloir 4 rend 400, pas 2 400
      ligne({ partie: 7, ...PLUSIEURS, paris: { c0: 50, c3: 50, c6: 100 } }), // pas de couloir 7
      ligne({ partie: 8, ...PLUSIEURS, paris: { c0: 50, c3: 50, c5: 105 }, mise: 205 }), // ni multiple de 10, ni sous 200
    );
    expect(lu.gains).toEqual([]);
    expect(lu.illisibles).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("dessine la table ardente dans la vignette, et laisse la sage comme avant", () => {
    const empreinte = (t: Toile): string => Buffer.from(t.d).toString("base64");
    const sage = vignette("palissade", 130, 100, false, { jeu: "palissade", coupe: 8 });
    const ardente = vignette("palissade", 130, 100, false, { jeu: "palissade", coupe: 8, table: "ardente" });
    expect(empreinte(ardente)).not.toBe(empreinte(sage));
    expect(empreinte(vignette("palissade", 130, 100, false, { jeu: "palissade", coupe: 8, table: "sage" }))).toBe(empreinte(sage));
    const [g] = lire(ligne({ ...ARDENTE })).gains;
    expect(empreinte(vignetteDuGain(g!, 130, 100))).toBe(empreinte(vignette("palissade", 130, 100, false, { jeu: "palissade", coupe: 8, table: "ardente" })));
    const fonts = new GazetteFonts(fileURLToPath(new URL("../../", import.meta.url)));
    const card = casinoCard(g!, "https://les-gaulois.github.io", fonts.width, (c) => fonts.draws(c, "strong"));
    expect(card.texts.map((t) => t.text)).toContain("50 fois sa mise à la palissade ardente");
  });
});
