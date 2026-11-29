/**
 * Les énigmes et les boss du jour de « La main de Gaulois » (phase 5) : chaque énigme est juste (aucune chance, une solution
 * qui gagne, autant de poses gagnantes que dit la liste, le niveau tenu) ; chaque boss a un paquet permis, un familier connu,
 * la rareté de son Gaulois unique, et le même boss que « Coup pour coup » chaque jour.
 */
import { describe, expect, it } from "vitest";
import { BOSS_DE_LA_MAIN, bossDuJourDeLaMain, cartesDuBoss, rangDuBossDuJour } from "../../supabase/functions/code-discord/duel/main/boss";
import { bossDuJour } from "../../supabase/functions/code-discord/duel/contenu/boss";
import { RARETES_DES_MODELES } from "../../supabase/functions/code-discord/modeles/index";
import { REGLES, refusDuPaquet } from "../../supabase/functions/code-discord/duel/main/index";
import {
  ENIGMES, indiceDe, jouerLEnigme, plusGrosScore, posesDeLEnigme, refusDeLEnigme, refusDeLaPoseDEnigme, scoreDeLEnigme,
} from "../../src/lib/village/main-enigmes";

describe("les énigmes de la main de Gaulois", () => {
  it("trente énigmes, dix par niveau, aux identifiants uniques", () => {
    expect(ENIGMES).toHaveLength(30);
    for (const n of [1, 2, 3]) expect(ENIGMES.filter((e) => e.niveau === n)).toHaveLength(10);
    expect(new Set(ENIGMES.map((e) => e.id)).size).toBe(30);
  });

  it("chacune est juste : aucune chance, sa solution gagne, ses poses gagnantes sont celles du moteur, son niveau tient", () => {
    for (const e of ENIGMES) {
      expect(refusDeLEnigme(e), e.id).toBeNull();
      const { permises, gagnantes } = posesDeLEnigme(e);
      expect([permises.length, gagnantes.length], e.id).toEqual([e.permises, e.gagnantes]);
      const ratio = e.gagnantes / e.permises, gros = jouerLEnigme(e, plusGrosScore(e)).gagne;
      if (e.niveau === 1) expect(ratio >= 0.1 && ratio <= 0.35, e.id).toBe(true);
      if (e.niveau === 2) expect(gros && ratio <= 0.06, e.id).toBe(true);
      if (e.niveau === 3) expect(!gros && ratio <= 0.1, e.id).toBe(true);
      expect(indiceDe(e)).toMatch(/\.$/);
    }
  });

  it("une pose qui ne gagne pas est dite perdue, une pose trop grande est refusée", () => {
    const e = ENIGMES.find((x) => x.niveau === 3)!;
    expect(jouerLEnigme(e, plusGrosScore(e)).gagne).toBe(false);
    expect(refusDeLaPoseDEnigme(e, [0, 1, 2, 3, 4, 5].slice(0, e.toi.cartes.length))).not.toBeNull();
    expect(refusDeLaPoseDEnigme(e, [])).not.toBeNull();
    // le score montré est celui d'avant les pièges (version 2), qui le multiplient ou le divisent
    const [score] = scoreDeLEnigme(e, e.solution), r = jouerLEnigme(e, e.solution).rapport;
    let attendu = score;
    for (const pg of r.pieges) attendu = pg.camp === 0 ? Math.floor((attendu * pg.fois) / 100) : Math.floor((attendu * 100) / pg.fois);
    expect(attendu).toBe(r.scores[0]);
  });
});

describe("les boss du jour de la main de Gaulois", () => {
  it("onze boss : un paquet permis, un familier connu, la rareté de leur Gaulois unique", () => {
    expect(BOSS_DE_LA_MAIN).toHaveLength(11);
    for (const b of BOSS_DE_LA_MAIN) {
      expect(refusDuPaquet(b.paquet), b.id).toBeNull();
      expect(b.rarete, b.id).toBe(RARETES_DES_MODELES[b.id]);
      expect(cartesDuBoss(b).length, b.id).toBe(b.paquet.length);
      expect(b.territoire).toBeGreaterThanOrEqual(-200);
      expect(REGLES.territoire + b.territoire).toBeGreaterThan(100);
    }
  });

  it("le même boss que « Coup pour coup », chaque jour, pour tous", () => {
    for (let i = 0; i < 40; i++) {
      const d = new Date(Date.UTC(2026, 10, 20 + i, 12));
      const jour = d.toISOString().slice(0, 10);
      expect(bossDuJourDeLaMain(jour).id, jour).toBe(bossDuJour(d).id);
    }
    expect(rangDuBossDuJour("2026-11-23")).toBe(0);
    expect(rangDuBossDuJour("2026-11-22")).toBe(10);
  });
});
