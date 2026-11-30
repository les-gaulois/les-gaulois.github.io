/**
 * « La main lisible » (30 novembre 2026) : ce que la révélation et les cartes disent pour qu'on comprenne chaque chiffre
 * (`src/lib/village/ecran-main-lisible.ts`). Les parts du coup sont comparées aux dégâts de vrais duels du moteur.
 */
import { describe, expect, it } from "vitest";
import {
  BOUCLIER, CAPITALE, CARTES_DE_LA_MAIN, CHAINE, CLASSIQUE, CONDITION_DE_L_EMPLACEMENT, CORSAIRE, ECONOME, GLOUTON, LEURRE, MINES, MIROIR,
  MONTEE, PIEGE, REGLES, REVANCHE, SILO, TRAHISON, V3, cartesDuPaquet, duelEntier, hasardDe, paquetModeste,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { CarteDeLaMain, EffetPose } from "../../supabase/functions/code-discord/duel/main/index.ts";
import {
  bilanDuDuel, cibleDesPieges, effetEnClair, etiquetteDeCarte, partsDuCoup, raisonDeLEffet, recitDuPiege,
} from "../../src/lib/village/ecran-main-lisible";
import { graineEparpillee } from "../../scripts/essai-main-de-gaulois.ts";

const une = (f: (c: CarteDeLaMain) => boolean): CarteDeLaMain => {
  const c = CARTES_DE_LA_MAIN.find(f);
  if (!c) throw new Error("aucune carte");
  return c;
};
const effet = (fois: number, o: Partial<EffetPose> = {}): EffetPose => ({ fois, double: false, piege: false, plus: 0, genre: 0, sorte: -1, ...o });
const sansCompteur = { poseesId: {}, serieP: 0 };

describe("les parts du coup", () => {
  it("disent qui gagne, la force de sa combinaison, son avance, le plafond et les bonus", () => {
    expect(partsDuCoup({ gagnant: 0, scores: [400, 100], combinaisons: [4, 0], diff: 300, degats: 58 })).toEqual(["TU GAGNES DE 300", "ARMÉE COMPLÈTE : 40", "TON AVANCE : PLUS 18", "COUP 58"]);
    expect(partsDuCoup({ gagnant: 0, scores: [400, 100], combinaisons: [4, 0], diff: 300, degats: 63 })).toEqual(["TU GAGNES DE 300", "ARMÉE COMPLÈTE : 40", "TON AVANCE : PLUS 18", "BONUS : PLUS 5", "COUP 63"]);
    expect(partsDuCoup({ gagnant: 1, scores: [10, 1000], combinaisons: [0, 5], diff: 990, degats: 70 })).toEqual(["LA MACHINE GAGNE DE 990", "BOMBE H : 50", "SON AVANCE : PLUS 24", `PLAFOND : ${REGLES.plafond}`, "COUP 70"]);
    expect(partsDuCoup({ gagnant: 0, scores: [11, 10], combinaisons: [0, 0], diff: 1, degats: 12 })).toEqual(["TU GAGNES DE 1", "TES CARTES : 10", "TON AVANCE : PLUS 2", "COUP 12"]);
    expect(partsDuCoup({ gagnant: -1, scores: [50, 50], combinaisons: [1, 1], diff: 0, degats: 0 })).toEqual(["ÉGALITÉ", "PERSONNE NE FRAPPE"]);
  });

  it("retombent toujours sur les dégâts du moteur, dans de vrais duels", () => {
    let vus = 0;
    for (let g = 0; g < 40; g++) {
      const h = hasardDe(graineEparpillee(g + 7));
      const { manches } = duelEntier({ paquets: [paquetModeste(h), paquetModeste(h)], machines: [ECONOME, GLOUTON], graine: graineEparpillee(500 + g) });
      for (const { rapport: r } of manches) {
        const l = partsDuCoup(r);
        if (r.gagnant < 0) {
          expect(l).toEqual(["ÉGALITÉ", "PERSONNE NE FRAPPE"]);
          continue;
        }
        vus++;
        expect(l.at(-1)).toBe(`COUP ${r.degats}`);
        // la combinaison, plus l'avance, au plafond, plus les bonus : les dégâts, ni plus ni moins
        const n = (prefixe: RegExp): number => Number(l.find((x) => prefixe.test(x))?.split(" ").at(-1) ?? 0);
        const brut = Math.min(REGLES.plafond, Number(l[1]!.split(" ").at(-1)) + n(/AVANCE/));
        expect(brut + n(/^BONUS/)).toBe(r.degats);
      }
    }
    expect(vus).toBeGreaterThan(300);
  });
});

describe("la raison de chaque multiplicateur", () => {
  const classique = une((c) => c.effet !== PIEGE && c.genre === CLASSIQUE && c.slot === 0 && c.rar === 1);
  const T = REGLES.foisToujours[classique.rarE]!, S = REGLES.foisSousCondition[classique.rarE]!;

  it("dit la condition de l'emplacement, tenue ou non, avec le multiplicateur qui en sort", () => {
    expect(classique.effet).toBe(CONDITION_DE_L_EMPLACEMENT[0]);
    expect(raisonDeLEffet(classique, effet(S, { double: true }), 0, [classique], sansCompteur)).toEqual({ titre: "TON ARME", raison: "SI TU ES DEVANT", verdict: `OUI : FOIS ${S / 100}`.replace(".", ","), ton: "oui" });
    const non = raisonDeLEffet(classique, effet(T), 0, [classique], sansCompteur);
    expect(non.ton).toBe("non");
    expect(non.verdict).toMatch(/^NON : FOIS [\d,]+ AU LIEU DE [\d,]+$/);
  });

  it("lit les vrais compteurs du camp, avec leurs plafonds", () => {
    const montee = une((c) => c.effet !== PIEGE && c.genre === MONTEE);
    expect(raisonDeLEffet(montee, effet(200), 0, [montee], { poseesId: { [montee.id]: 2 }, serieP: 0 }).raison).toBe("DÉJÀ POSÉE 2 FOIS");
    expect(raisonDeLEffet(montee, effet(200), 0, [montee], { poseesId: { [montee.id]: 9 }, serieP: 0 }).raison).toBe(`DÉJÀ POSÉE ${V3.monteeMax} FOIS (AU PLUS)`);
    expect(raisonDeLEffet(montee, effet(200), 0, [montee], sansCompteur)).toMatchObject({ raison: "PREMIÈRE POSE : ELLE GRANDIRA", ton: "non" });
    const revanche = une((c) => c.effet !== PIEGE && c.genre === REVANCHE);
    expect(raisonDeLEffet(revanche, effet(200), 0, [revanche], { poseesId: {}, serieP: 1 }).raison).toBe("1 MANCHE PERDUE D'AFFILÉE");
    expect(raisonDeLEffet(revanche, effet(200), 0, [revanche], { poseesId: {}, serieP: 5 }).raison).toBe(`${V3.revancheMax} MANCHES PERDUES D'AFFILÉE (AU PLUS)`);
  });

  it("compte la chaîne dans la pose, et ne colore pas un bonus sans condition comme raté", () => {
    const chaine = une((c) => c.effet !== PIEGE && c.genre === CHAINE && c.fam >= 0);
    const soeur = une((c) => c.fam === chaine.fam && c.id !== chaine.id);
    expect(raisonDeLEffet(chaine, effet(150), 1, [soeur, chaine], sansCompteur)).toMatchObject({ raison: "1 CARTE DE SA FAMILLE AVANT ELLE", ton: "oui" });
    expect(raisonDeLEffet(chaine, effet(150), 0, [chaine, soeur], sansCompteur)).toMatchObject({ ton: "non" });
    for (const g of [CAPITALE, BOUCLIER]) expect(raisonDeLEffet(une((c) => c.effet !== PIEGE && c.genre === g), effet(125), 0, [], sansCompteur).ton).toBe("neutre");
  });
});

describe("les pièges", () => {
  const arme = une((c) => c.effet !== PIEGE && c.slot === 0), pieds = une((c) => c.effet !== PIEGE && c.slot === 3);
  const leurre = une((c) => c.effet === PIEGE && c.sorte === LEURRE), corsaire = une((c) => c.effet === PIEGE && c.sorte === CORSAIRE);

  it("visent le plus gros multiplicateur de ta pose, protégé ou non", () => {
    const E = [effet(150), effet(200), effet(100, { piege: true })];
    expect(cibleDesPieges([arme, pieds, corsaire], E)).toMatchObject({ k: 1, marque: "CIBLE DES PIÈGES", protege: null, ligne: "UN PIÈGE VISERAIT : FOIS 2 DE TES PIEDS" });
    expect(cibleDesPieges([arme, pieds, leurre], E)).toMatchObject({ k: 1, marque: "CIBLE, PROTÉGÉE", protege: "TON LEURRE LE PARERAIT" });
    expect(cibleDesPieges([corsaire], [effet(100, { piege: true })])).toBeNull();
  });

  it("racontent ce qu'ils ont fait, sur quelle carte, et les scores avant et après", () => {
    const P = [[arme, pieds], [corsaire]] as const;
    expect(recitDuPiege({ camp: 1, k: 0, carte: 1, fois: 150, sorte: CORSAIRE, issue: "prend", apres: [300, 450] }, P, [450, 300]))
      .toEqual(["SON CORSAIRE", "VOLE LE FOIS 1,5 DE TES PIEDS", "TOI : 450 DEVIENT 300", "MACHINE : 300 DEVIENT 450"]);
    expect(recitDuPiege({ camp: 1, k: 0, carte: -1, fois: 100, sorte: CORSAIRE, issue: "bouclier", apres: [450, 300] }, P, [450, 300]))
      .toEqual(["SON CORSAIRE", "TON BOUCLIER LE PARE", "LES SCORES NE BOUGENT PAS"]);
    expect(recitDuPiege({ camp: 0, k: 0, carte: 0, fois: 200, sorte: LEURRE, issue: "prend", apres: [600, 50] }, [[leurre], [arme]], [300, 100]))
      .toEqual(["TON LEURRE", "RIEN À PARER : IL VOLE", "LE FOIS 2 DE SON ARME", "TOI : 300 DEVIENT 600", "MACHINE : 100 DEVIENT 50"]);
    expect(recitDuPiege({ camp: 0, k: 0, carte: 0, fois: 200, sorte: MIROIR, issue: "prend", apres: [1200, 100] }, [[leurre], [arme]], [300, 100])[1]).toBe("COPIE DEUX FOIS LE FOIS 2");
    expect(recitDuPiege({ camp: 1, k: 0, carte: 0, fois: 200, sorte: TRAHISON, issue: "prend", apres: [75, 100] }, P, [300, 100])[2]).toBe("IL DIVISE AU LIEU DE MULTIPLIER");
    expect(recitDuPiege({ camp: 1, k: 0, carte: -1, fois: 100, sorte: MINES, issue: "arme", apres: [300, 100] }, P, [300, 100]))
      .toEqual(["SON CHAMP DE MINES", "CACHÉ SOUS LA PLANCHE", "TA PROCHAINE COMBINAISON SAUTERA"]);
    expect(recitDuPiege({ camp: 0, k: -1, carte: -1, fois: 100, sorte: SILO, issue: "explose", apres: [300, 100] }, P, [300, 100]))
      .toEqual(["TON SILO À MISSILES", `MOINS ${V3.silo} DE TERRITOIRE POUR LA MACHINE`]);
  });
});

describe("la carte elle-même", () => {
  it("écrit dans sa bande ce qu'elle donnerait posée maintenant, et le piège en deux mots", () => {
    const classique = une((c) => c.effet !== PIEGE && c.genre === CLASSIQUE && c.slot === 2 && c.rar === 0);
    const T = REGLES.foisToujours[0]!, S = REGLES.foisSousCondition[0]!;
    expect(etiquetteDeCarte(classique, effet(S, { double: true }))).toEqual({ haut: `Fois ${String(S / 100).replace(".", ",")}`, bas: "tu es derrière", ton: "actif" });
    expect(etiquetteDeCarte(classique, null)).toEqual({ haut: `Fois ${String(T / 100).replace(".", ",")}`, bas: `${String(S / 100).replace(".", ",")} si derrière`, ton: "repos" });
    expect(etiquetteDeCarte(une((c) => c.effet === PIEGE && c.sorte === CORSAIRE), null)).toEqual({ haut: "Corsaire", bas: "vole", ton: "piege" });
  });

  it("dit l'effet de chaque carte en clair, en entier", () => {
    for (const c of [...CARTES_DE_LA_MAIN, ...cartesDuPaquet([CARTES_DE_LA_MAIN.find((x) => x.effet !== PIEGE)!.id], CARTES_DE_LA_MAIN.find((x) => x.effet !== PIEGE)!.id)]) {
      const { gras, texte } = effetEnClair(c);
      expect(gras.length, c.id).toBeGreaterThan(0);
      expect(texte.length, c.id).toBeGreaterThan(20);
      expect(texte, c.id).not.toMatch(/undefined|NaN/);
      expect(texte.charAt(0), c.id).toBe(texte.charAt(0).toUpperCase());
    }
  });
});

describe("le bilan de fin", () => {
  it("compte les manches gagnées, le plus gros coup, les vols, les parades et les vols subis", () => {
    const pg = (camp: number, issue: string) => ({ camp, k: 0, carte: 0, fois: 150, sorte: CORSAIRE, issue, apres: [0, 0] as [number, number] });
    expect(bilanDuDuel([
      { rapport: { gagnant: 0, degats: 40, pieges: [pg(0, "prend"), pg(1, "bouclier")] } },
      { rapport: { gagnant: 1, degats: 55, pieges: [pg(1, "prend")] } },
      { rapport: { gagnant: 0, degats: 61, pieges: [pg(1, "leurre"), pg(0, "vide")] } },
      { rapport: { gagnant: -1, degats: 0, pieges: [] } },
    ])).toEqual({ manches: [2, 1], plusGrosCoup: 61, vols: 1, parades: 2, volesChezToi: 1 });
  });
});
