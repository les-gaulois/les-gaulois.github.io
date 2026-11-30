/**
 * La version 3 de « La main de Gaulois » (29 novembre 2026, maquette « mille decks » validée par le pilote), dans le moteur
 * TypeScript seul : l'effet de chaque carte tiré de son nom, les 13 sortes de pièges, les 13 genres de bonus, les doctrines,
 * les chefs, la fétiche et la réserve. La comparaison au serveur est dans `main-parite.test.ts`.
 */
import { describe, expect, it } from "vitest";
import {
  AUTOMATE, AXOLOTL, BATISSEUR, BLOCUS, BOMBARDIER, BOUCLIER, CALME, CAPITALE, CARTES_DE_LA_MAIN, CARTE_DE_LA_MAIN, CHAINE, CIBLE,
  CLASSIQUE, CONDITIONS, CONTRE_ESPION, CORSAIRE, DEBARQUEMENT, DERNIER_CARRE, DIPLOMATE, DIVIN, DRAGON, ECHO, ECONOME, EMBARGO,
  FAMILLES, GENRES, GIVRE, GRAND_COUP, GUERRE_TOTALE, HOMME_DU_FRONT, LEURRE, LEZARD, LOUP, MAGMA, MINES, MIROIR, MIRV, MONTEE, NAVIRE,
  PAQUET_DE_DEPART, PARI, PIEGE, PIRATE, PORT, RAVITAILLEMENT, RELANCE, RETOUR, REVANCHE, SAM, SANGLIER, SILO, SORTES_PAR_RARETE,
  SOUFFLE, SQUELETTE, TRAHISON, USINE, V3, VERSION_DE_LA_MAIN, VISITEUR, GENRES_DE_L_EMPLACEMENT, avantLaPose, campDeLaV3, carteDeLaMain, cartesDuPaquet,
  debutDeManche, defausser, duelEntier, echangerReserve, effetEnBref, hasardDe, nouveauDuel, paquetModeste, relancer, resoudre, scoreDe,
  texteDeLEffet,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Camp, CarteDeLaMain, Duel } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { graineEparpillee, paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";

const base = (slot: number): CarteDeLaMain => CARTES_DE_LA_MAIN.find((c) => c.rar === 0 && c.slot === slot)!;
let n = 0;
/** Un piège d'essai de cette sorte, à cet emplacement. */
const piege = (slot: number, sorte: number): CarteDeLaMain =>
  ({ ...base(slot), id: `piege-${n++}`, effet: PIEGE, sorte, genre: CLASSIQUE, fam: -1, pieces: 0, rar: 0, rarE: 0, rare: false, fetiche: false });
/** Une carte d'essai de ce genre (classique : sous la condition « 3 cartes ou moins »), de cette rareté, de cette famille. */
const bonus = (slot: number, genre = CLASSIQUE, rar = 3, fam = -1, o: Partial<CarteDeLaMain> = {}): CarteDeLaMain => ({
  ...base(slot), id: `bonus-${n++}`, effet: CONDITIONS.indexOf("petite"), sorte: -1, genre, frontDuGenre: GUERRE_TOTALE, rar, rarE: rar,
  fam, pieces: fam >= 0 ? FAMILLES[fam]!.pieces : 0, rare: rar >= 5, fetiche: false, ...o,
});
/** Un camp d'essai : ce paquet, tout en main ; la manche 1, front calme. */
function campDe(paquet: CarteDeLaMain[], o: Partial<Camp> = {}): Camp {
  return {
    paquet, pioche: [], main: paquet.map((_, i) => i), defausse: [], vie: 230, vieMax: 230, elan: 0, elanP: 0, gelP: 0, saign: 0,
    basUses: 0, pan: -1, coupBonus: 0, fuseeFaite: false, limite: 5, machine: ECONOME, moins: 0, moinsP: 0, perte: 0, defausses: 1,
    comp: -1, compN: 0, num: 1, front: CALME, issue: 0, ...campDeLaV3(), ...o,
  };
}
const duel = (c: Camp, a: Camp, num = 1, front = CALME): Duel => {
  for (const x of [c, a]) { x.front = front; x.num = num; }
  return { camps: [c, a], num, hasard: hasardDe(3), fini: null };
};
/** Une manche d'essai entre ces deux camps, tout posé par défaut. */
const manche = (c: Camp, a: Camp, o: { front?: number; num?: number; masks?: [number, number] } = {}) =>
  resoudre(duel(c, a, o.num ?? 1, o.front ?? CALME), o.masks ?? [(1 << c.main.length) - 1, (1 << a.main.length) - 1]);
/** Une épique « 3 cartes ou moins » (fois 2,5 posée seule ou à deux), en face. */
const proie = (slot = 1): CarteDeLaMain => bonus(slot);

describe("les cartes de la version 3", () => {
  it("tirent leur effet du nom et de l'emplacement, le même pour tous (règles lisibles)", () => {
    expect(VERSION_DE_LA_MAIN).toBe(4);
    for (const c of CARTES_DE_LA_MAIN) {
      expect(carteDeLaMain(c.id)).toEqual(c);
      if (c.effet === PIEGE) {
        expect(SORTES_PAR_RARETE[c.rar], c.id).toContain(c.sorte);
        expect(c.genre).toBe(CLASSIQUE);
      } else {
        expect(c.sorte).toBe(-1);
        expect(c.genre).toBeGreaterThanOrEqual(0);
        expect(c.genre).toBeLessThan(GENRES.length);
        // deux genres par emplacement, le second pour une légendaire, de saison ou divine (une chaîne sans famille devient un écho)
        const deux = GENRES_DE_L_EMPLACEMENT[c.slot]!;
        if (c.rare) expect(c.genre === deux[1] || (deux[1] === CHAINE && c.genre === ECHO)).toBe(true);
        else expect([CLASSIQUE, ...deux, ...(deux.includes(CHAINE) ? [ECHO] : [])]).toContain(c.genre);
        if (c.genre === CHAINE) expect(c.fam).toBeGreaterThanOrEqual(0);
        expect(c.frontDuGenre).toBeGreaterThanOrEqual(1);
        expect(c.frontDuGenre).toBeLessThanOrEqual(6);
      }
      expect(c.rarE).toBe(c.rar);
    }
    // une carte ordinaire sans piège sur deux, à peu près, garde son bonus classique ; toutes les sortes servent
    const ordinaires = CARTES_DE_LA_MAIN.filter((c) => c.effet !== PIEGE && !c.rare);
    const classiques = ordinaires.filter((c) => c.genre === CLASSIQUE).length / ordinaires.length;
    expect(classiques).toBeGreaterThan(0.4);
    expect(classiques).toBeLessThan(0.6);
    expect(new Set(CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE).map((c) => c.sorte))).toEqual(new Set(SORTES_PAR_RARETE.flat()));
    expect(new Set(SORTES_PAR_RARETE.flat()).size).toBe(6);
  });
  it("comptent la fétiche une rareté au-dessus, jamais un piège", () => {
    const ids = [...PAQUET_DE_DEPART];
    const autre = ids.find((id) => CARTE_DE_LA_MAIN.get(id)!.effet !== PIEGE)!, trappe = CARTES_DE_LA_MAIN.find((c) => c.effet === PIEGE)!;
    const P = cartesDuPaquet(ids, autre);
    expect(P.filter((c) => c.fetiche)).toHaveLength(1);
    expect(P.find((c) => c.fetiche)!.rarE).toBe(CARTE_DE_LA_MAIN.get(autre)!.rar + 1);
    expect(cartesDuPaquet([trappe.id], trappe.id)[0]!.fetiche).toBe(false);
    const divine = CARTES_DE_LA_MAIN.find((c) => c.rar === DIVIN)!;
    expect(carteDeLaMain(divine.id, true).rarE).toBe(DIVIN);
    expect(texteDeLEffet(carteDeLaMain(autre, true))).toMatch(/^Fétiche : une rareté au-dessus\. /);
  });
  it("disent leur effet en mots", () => {
    expect(effetEnBref(piege(0, MIRV))).toBe("MIRV");
    expect(effetEnBref(bonus(0, USINE))).toBe("Usine");
    expect(texteDeLEffet(piege(0, SILO))).toBe(`Piège armé : à la manche suivante, ${V3.silo} de territoire en moins en face, sauf si l’autre pose un leurre.`);
    expect(texteDeLEffet(bonus(0, USINE, 3))).toBe("Usine : fois 1,75 ; fois 0,25 de plus par carte de base de la pose.");
    expect(texteDeLEffet(bonus(0, PARI, 3))).toBe("Pari : fois 3 ; si tu perds la manche, 10 de territoire en moins.");
  });
});

describe("les pièges", () => {
  it("embargo : vole, et les autres multiplicateurs d'en face comptent à moitié", () => {
    const r = manche(campDe([piege(0, EMBARGO)]), campDe([proie(1), bonus(2, CLASSIQUE, 1)]));
    // en face : 20, fois 2,5 puis 1,5 : 75 ; le vol de 2,5 : 30, puis 1,5 à 1,25 : 25 ; toi : 10 fois 2,5 = 25
    expect(r.pieges).toMatchObject([{ camp: 0, sorte: EMBARGO, issue: "prend", carte: 0, fois: 250 }]);
    expect(r.scores).toEqual([25, 25]);
  });
  it("leurre : arrête les pièges d'en face ; sans rien à arrêter, vole", () => {
    const r = manche(campDe([piege(0, LEURRE), proie(1)]), campDe([piege(0, CORSAIRE), proie(2)]));
    expect(r.pieges).toMatchObject([{ camp: 1, sorte: CORSAIRE, issue: "leurre" }]);
    const r2 = manche(campDe([piege(0, LEURRE)]), campDe([proie(1)]));
    expect(r2.pieges).toMatchObject([{ camp: 0, sorte: LEURRE, issue: "prend", fois: 250 }]);
    expect(r2.scores).toEqual([25, 10]);
  });
  it("SAM : arrête le premier piège d'en face et le renvoie ; désamorce un silo", () => {
    const r = manche(campDe([piege(0, SAM), proie(1)]), campDe([piege(0, CORSAIRE), proie(2)]));
    expect(r.pieges).toMatchObject([{ camp: 1, issue: "sam" }, { camp: 0, k: -1, sorte: CORSAIRE, issue: "prend", renvoi: true }]);
    const c = campDe([piege(0, SILO)]), a = campDe([proie(1), piege(2, SAM)]);
    const r2 = manche(c, a, { masks: [1, 1] });
    expect(r2.pieges).toMatchObject([{ camp: 0, sorte: SILO, issue: "arme" }]);
    expect(c.armes).toHaveLength(1);
    a.main = [0, 1];
    const r3 = resoudre(duel(c, a, 2), [0, 0b10]);
    expect(r3.pieges.find((p) => p.sorte === SILO)).toMatchObject({ issue: "desamorce" });
    expect(c.armes).toHaveLength(0);
    expect(c.defausse).toContain(0);
  });
  it("silo : explose à la manche suivante, 30 de territoire en moins en face", () => {
    const c = campDe([piege(0, SILO), bonus(1, CLASSIQUE, 0)]), a = campDe([bonus(2, CLASSIQUE, 0), bonus(3, CLASSIQUE, 0)]);
    resoudre(duel(c, a, 1), [1, 1]);
    expect(c.armes).toEqual([{ place: 0, sorte: SILO, depuis: 1 }]);
    const r = resoudre(duel(c, a, 2), [1, 1]);
    expect(r.pieges.find((p) => p.sorte === SILO)).toMatchObject({ issue: "explose", k: -1 });
    expect(r.mouvements).toContainEqual({ camp: 1, n: -V3.silo, cause: "silo" });
  });
  it("champ de mines : reste armé, la combinaison d'en face ne compte plus, et prend une place de pose", () => {
    const c = campDe([piege(0, MINES)]), a = campDe([bonus(1, CLASSIQUE, 0), bonus(1, CLASSIQUE, 0)]);
    const r = manche(c, a);
    // en face : un assaut groupé (fois 2) de 20, fois 1,25 deux fois : 62 ; sans l'assaut : 31
    expect(r.pieges).toMatchObject([{ camp: 0, sorte: MINES, issue: "arme" }, { camp: 0, sorte: MINES, issue: "saute", de: 1, vers: 0 }]);
    expect(r.scores[1]).toBe(31);
    expect(c.armes).toHaveLength(0);
    const c2 = campDe([piege(0, MINES), bonus(1, CLASSIQUE, 0)], { pioche: [] }), a2 = campDe([bonus(2, CLASSIQUE, 0)]);
    resoudre(duel(c2, a2, 1), [1, 1]);
    expect(c2.armes).toHaveLength(1);
    debutDeManche(duel(c2, a2, 1));
    expect(c2.limite).toBe(4);
  });
  it("miroir : copie deux fois le plus gros multiplicateur d'en face, sans le lui prendre", () => {
    const r = manche(campDe([piege(0, MIROIR)]), campDe([proie(1)]));
    expect(r.scores).toEqual([62, 25]);
  });
  it("piège ciblé : vise son emplacement et compte une fois et demie", () => {
    const r = manche(campDe([piege(1, CIBLE)]), campDe([proie(1), bonus(2, CLASSIQUE, 4)]));
    // la tête d'en face (fois 2,5) et non le haut mystique (fois 3) : fois 3,25 pour toi
    expect(r.pieges).toMatchObject([{ sorte: CIBLE, carte: 0, fois: 325 }]);
  });
  it("blocus : vole, et l'autre ne défausse pas à la manche suivante", () => {
    const c = campDe([piege(0, BLOCUS), bonus(1, CLASSIQUE, 0)]), a = campDe([proie(2), bonus(3, CLASSIQUE, 0)]);
    resoudre(duel(c, a), [1, 1]);
    expect(a.sansDefausse).toBe(true);
    debutDeManche(duel(c, a, 1));
    expect(a.defausses).toBe(0);
    expect(c.defausses).toBe(1);
  });
  it("débarquement : vole et prend la carte une manche, une carte de moins à sa pioche ; puis elle rentre", () => {
    const c = campDe([piege(0, DEBARQUEMENT), bonus(4, CLASSIQUE, 0)]), a = campDe([proie(2), bonus(3, CLASSIQUE, 0)]);
    const r = resoudre(duel(c, a), [1, 1]);
    expect(r.otages).toEqual([{ camp: 0, j: 0 }]);
    expect(c.paquet).toHaveLength(3);
    expect(c.main).toEqual([1, 2]);
    expect(c.otages).toEqual([{ place: 2, origine: 0, depuis: 1 }]);
    expect(c.piocheMoins).toBe(1);
    expect(a.defausse).not.toContain(0);
    // la manche suivante : la carte prise rentre chez elle, d'où qu'elle soit
    defausser(duel(c, a, 2), 0, 0b10);
    resoudre(duel(c, a, 2), [1, 1]);
    expect(c.otages).toEqual([]);
    expect([...c.main, ...c.defausse, ...c.pioche]).not.toContain(2);
    expect(a.defausse).toContain(0);
  });
  it("débarquement : une carte prise reprise par son camp rentre sans repartir", () => {
    const c = campDe([piege(0, DEBARQUEMENT), bonus(4, CLASSIQUE, 0)]), a = campDe([proie(2), piege(3, DEBARQUEMENT), bonus(1, CLASSIQUE, 0)]);
    resoudre(duel(c, a), [1, 1]);
    // c pose la carte prise ; a la reprend par un autre débarquement
    c.main = [2];
    a.main = [1, 2];
    const r = resoudre(duel(c, a, 2), [1, 0b01]);
    expect(r.pieges.find((p) => p.camp === 1 && p.sorte === DEBARQUEMENT)).toMatchObject({ issue: "prend" });
    expect(r.otages).toEqual([]);
    expect(a.otages).toEqual([]);
    expect(a.paquet).toHaveLength(3);
    expect(a.defausse.filter((p) => p === 0)).toHaveLength(1);
  });
  it("trahison, MIRV et retour de flamme", () => {
    expect(manche(campDe([piege(0, TRAHISON)]), campDe([proie(1)])).scores).toEqual([10, 4]);
    const m = manche(campDe([piege(0, MIRV)]), campDe([proie(1), bonus(2, CLASSIQUE, 1)]));
    expect(m.pieges).toMatchObject([{ sorte: MIRV, fois: 250, fois2: 125 }]);
    const c = campDe([piege(0, RETOUR)]), a = campDe([proie(1), proie(2)]);
    const r = manche(c, a);
    expect(r.gagnant).toBe(1);
    expect(r.mouvements).toEqual([{ camp: 0, n: -r.degats, cause: "coup" }, { camp: 1, n: -r.degats, cause: "retour" }]);
  });
  it("bouclier : arrête le premier piège d'en face", () => {
    const r = manche(campDe([piege(0, CORSAIRE), piege(1, CORSAIRE)]), campDe([bonus(2, BOUCLIER), proie(3)]));
    expect(r.pieges).toMatchObject([{ issue: "bouclier" }, { issue: "prend" }]);
  });
});

describe("les bonus", () => {
  const sc = (P: CarteDeLaMain[], o: Partial<Camp> = {}): number => scoreDe(P, campDe(P, o), campDe([]))[0];
  it("chaîne, écho, montée, usine, pari, revanche, homme du front", () => {
    const fam = FAMILLES.findIndex((f) => f.pieces === 3);
    // la chaîne : fois 1,75, plus 0,25 par carte de sa famille posée avant elle
    expect(sc([bonus(0, CLASSIQUE, 0, fam), bonus(1, CHAINE, 3, fam)])).toBe(Math.floor((20 * 125 / 100) * 200 / 100));
    // l'écho : le multiplicateur de la carte de gauche
    expect(sc([proie(0), bonus(2, ECHO)])).toBe(Math.floor(20 * 625 / 100));
    // la montée : 0,15 de plus par pose déjà faite
    const m = bonus(0, MONTEE);
    expect(sc([m], { poseesId: { [m.id]: 2 } })).toBe(Math.floor(10 * 205 / 100));
    // l'usine : 0,25 de plus par carte de base
    expect(sc([bonus(0, USINE), bonus(1, CLASSIQUE, 0), bonus(2, CLASSIQUE, 0)])).toBe(Math.floor(30 * Math.floor(Math.floor(225 * 125 / 100) * 125 / 100) / 100));
    // le pari : tout le palier, plus 0,5
    expect(sc([bonus(0, PARI)])).toBe(30);
    // la revanche : 0,5 de plus par manche perdue d'affilée, 3 au plus
    expect(sc([bonus(0, REVANCHE)], { serieP: 5 })).toBe(Math.floor(10 * 325 / 100));
    // l'homme du front : fois 2 fois le palier, moins 1, sous son front
    expect(sc([bonus(0, HOMME_DU_FRONT)], { front: GUERRE_TOTALE })).toBe(40);
    expect(sc([bonus(0, HOMME_DU_FRONT)])).toBe(17);
  });
  it("port et navire de guerre font les combinaisons", () => {
    const fam = FAMILLES.findIndex((f) => f.pieces === 3);
    const P = [bonus(0, CLASSIQUE, 0, fam), bonus(1, CLASSIQUE, 0, fam), bonus(2, PORT, 0)];
    expect(scoreDe(P, campDe(P), campDe([]))[1]).toBe(3);
    const N = [bonus(0, NAVIRE, 0), bonus(1, CLASSIQUE, 0)];
    expect(scoreDe(N, campDe(N), campDe([]))[1]).toBe(1);
  });
  it("capitale, ravitaillement, pari perdu, dernier souffle", () => {
    const r = manche(campDe([bonus(0, CAPITALE), bonus(1, RAVITAILLEMENT)]), campDe([bonus(2, PARI, 0)]));
    expect(r.gagnant).toBe(0);
    expect(r.mouvements).toContainEqual({ camp: 0, n: V3.ravitaillement, cause: "ravitaillement" });
    expect(r.mouvements).toContainEqual({ camp: 1, n: -V3.pariPerte, cause: "pari" });
    const c = campDe([bonus(0, SOUFFLE), bonus(1)], { pioche: [] });
    const G = duel(c, campDe([]));
    defausser(G, 0, 1);
    expect(c.souffle).toBe(V3.souffle);
  });
});

describe("le deck", () => {
  it("doctrines : pirate, bâtisseur, bombardier, diplomate, dernier carré", () => {
    const pi = manche(campDe([piege(0, CORSAIRE)], { doctrine: PIRATE }), campDe([proie(1)]));
    expect(pi.pieges[0]).toMatchObject({ fois: 100 + Math.floor((150 * V3.pirate) / 100) });
    const armee = [0, 1, 2, 3, 4].map((s) => bonus(s, CLASSIQUE, 0));
    // 50 de force, l'armée complète fois 5, cinq fois 1,15 (arrondi à chaque fois : 1,98)
    expect(scoreDe(armee, campDe(armee, { doctrine: BATISSEUR }), campDe([]))[0]).toBe(Math.floor((250 * 198) / 100));
    expect(scoreDe(armee, campDe(armee), campDe([]))[0]).toBe(Math.floor((200 * 198) / 100));
    const b = manche(campDe([bonus(0), bonus(0, CLASSIQUE, 0)], { doctrine: BOMBARDIER }), campDe([bonus(2, CLASSIQUE, 0)]));
    const sans = manche(campDe([bonus(0), bonus(0, CLASSIQUE, 0)]), campDe([bonus(2, CLASSIQUE, 0)]));
    expect(b.degats - sans.degats).toBe(2 * V3.bombardier);
    const fam = FAMILLES.findIndex((f) => f.pieces === 3), deux = [bonus(0, CLASSIQUE, 0, fam), bonus(1, CLASSIQUE, 0, fam)];
    expect(scoreDe(deux, campDe(deux, { doctrine: DIPLOMATE }), campDe([]))[1]).toBe(3);
    expect(scoreDe(deux, campDe(deux), campDe([]))[1]).toBe(0);
    expect(scoreDe([bonus(0)], campDe([], { vie: 90, doctrine: DERNIER_CARRE }), campDe([]))[0]).toBe(37);
  });
  it("chefs qui changent le score : grand coup, dragon, sanglier, meute, grand gel", () => {
    const P = [bonus(0), bonus(1, CLASSIQUE, 1)];
    const avec = (chef: number): number => scoreDe(P, campDe(P, { chef, chefCetteManche: true }), campDe([]))[0];
    expect(avec(0)).toBe(Math.floor(20 * 375 / 100));
    expect(avec(GRAND_COUP)).toBe(Math.floor(20 * Math.floor(1562 * 150 / 100) / 100));
    expect(avec(DRAGON)).toBe(2 * avec(0));
    expect(avec(LOUP)).toBe(Math.floor(Math.floor(20 * 140 / 100) * 375 / 100));
    const pair = [bonus(0, CLASSIQUE, 0), bonus(0, CLASSIQUE, 0)];
    expect(scoreDe(pair, campDe(pair, { chef: SANGLIER, chefCetteManche: true }), campDe([]))[0]).toBe(Math.floor(80 * 156 / 100));
    const g = manche(campDe([bonus(0, CLASSIQUE, 0)], { chef: GIVRE, chefCetteManche: true }), campDe([proie(1)]));
    expect(g.pieges[0]).toMatchObject({ issue: "gel", chef: true });
    expect(g.scores[1]).toBe(17);
  });
  it("chefs qui protègent ou soignent : contre-espion, armure de bronze, revenant, mue, régénération, éruption, rayon", () => {
    const ce = manche(campDe([piege(0, CORSAIRE)]), campDe([proie(1)], { chef: CONTRE_ESPION, chefCetteManche: true }));
    expect(ce.pieges).toMatchObject([{ issue: "chef" }]);
    const a = campDe([proie(1), proie(2)], { chef: AUTOMATE, chefCetteManche: true });
    manche(campDe([piege(0, CORSAIRE)]), a, { masks: [1, 1] });
    expect(a.automate).toBe(1);
    a.main = [1];
    const r2 = resoudre(duel(campDe([piege(0, CORSAIRE)]), a, 2), [1, 1]);
    expect(r2.pieges).toMatchObject([{ issue: "chef" }]);
    expect(a.automate).toBe(0);
    const sq = manche(campDe([proie(1), proie(2)]), campDe([bonus(0, CLASSIQUE, 0)], { chef: SQUELETTE, chefCetteManche: true }));
    expect(sq.vieApres[1]).toBe(230);
    expect(sq.mouvements).toContainEqual({ camp: 1, n: 0, cause: "revenant" });
    const lz = manche(campDe([proie(1)]), campDe([bonus(0, CLASSIQUE, 0)], { chef: LEZARD, chefCetteManche: true, vie: 150 }));
    expect(lz.mouvements).toContainEqual({ camp: 1, n: V3.lezard, cause: "chef" });
    const ax = manche(campDe([proie(1)]), campDe([bonus(0, CLASSIQUE, 0)], { chef: AXOLOTL, chefCetteManche: true, vie: 150, perte: 45 }));
    expect(ax.mouvements).toContainEqual({ camp: 1, n: V3.axolotlMax, cause: "chef" });
    const mg = manche(campDe([proie(1)], { chef: MAGMA, chefCetteManche: true }), campDe([bonus(0, CLASSIQUE, 0)]));
    const sansMg = manche(campDe([proie(1)]), campDe([bonus(0, CLASSIQUE, 0)]));
    expect(mg.degats).toBe(2 * sansMg.degats);
    const v = manche(campDe([bonus(0, CLASSIQUE, 0)], { chef: VISITEUR, chefCetteManche: true }), campDe([proie(1), bonus(2, CLASSIQUE, 1)]));
    expect(v.pieges).toMatchObject([{ camp: 0, k: -1, chef: true, fois: 250 }, { camp: 0, k: -1, chef: true, fois: 150 }]);
  });
  it("relance et réserve : une fois par duel", () => {
    const ids = paquetModeste(hasardDe(5)).map((c) => c.id);
    const G = nouveauDuel({ paquets: [cartesDuPaquet(ids), cartesDuPaquet(ids)], machines: [ECONOME, ECONOME], graine: 11, chefs: [RELANCE, 0], reserves: [[CARTES_DE_LA_MAIN.find((c) => c.rar === 4)!], []] });
    debutDeManche(G);
    const avant = [...G.camps[0].main];
    const piochees = relancer(G, 0);
    expect(piochees).toHaveLength(8);
    expect(G.camps[0].defausse).toEqual(avant);
    expect(() => relancer(G, 0)).toThrow();
    const np = echangerReserve(G, 0, 0, 0);
    expect(np).toBe(20);
    expect(G.camps[0].paquet[20]!.rar).toBe(4);
    expect(G.camps[0].reserve[0]!.id).toBe(G.camps[0].paquet[piochees[0]!]!.id);
    expect(() => echangerReserve(G, 0, 1, 0)).toThrow();
  });
  it("joue des duels entiers avec doctrines, chefs et réserves, chacun à sa fin", () => {
    let manches = 0;
    for (let g = 0; g < 60; g++) {
      const rp = hasardDe(graineEparpillee(g + 3));
      const o = {
        paquets: [g % 2 ? paquetRiche(rp) : paquetModeste(rp), paquetModeste(rp)] as [CarteDeLaMain[], CarteDeLaMain[]], machines: [ECONOME, ECONOME] as [number, number],
        graine: graineEparpillee(g + 400), doctrines: [g % 7, (g + 3) % 7] as [number, number], chefs: [g % 15, (g * 5) % 15] as [number, number],
        reserves: [CARTES_DE_LA_MAIN.filter((c) => c.rar === 3).slice(g % 5, (g % 5) + 3), []] as [CarteDeLaMain[], CarteDeLaMain[]],
      };
      const a = duelEntier(o), b = duelEntier(o);
      expect(JSON.stringify(a.manches)).toBe(JSON.stringify(b.manches));
      expect(a.duel.fini).not.toBeNull();
      manches += a.manches.length;
    }
    expect(manches / 60).toBeGreaterThan(6);
    // avantLaPose est ce que la machine fait avant de poser
    expect(typeof avantLaPose).toBe("function");
  });
});
