/**
 * Le moteur de « La main de Gaulois » (`supabase/functions/code-discord/duel/main/`), en TypeScript seul : le hasard, les
 * cartes et les familles, le paquet, le score (version 2 : l'effet de chaque carte, les pièges, les fronts, dos au mur, le
 * coup et la mêlée), la machine et le duel entier. La version 3 (sortes de pièges, genres, deck) : `main-moteur-v3.test.ts`. La comparaison au serveur est dans `main-parite.test.ts`.
 */
import { describe, expect, it } from "vitest";
import {
  ASSAUT_GENERAL, BOMBARDEMENT, CALME, CARTES_DE_LA_MAIN, CONDITIONS, DROLES, ECONOME, FAMILLES, FAMILLES_DE_FAMILIERS, FERME,
  GLOUTON, GUERRE_TOTALE, HASARD, LEGENDES, MOTS, PAQUET_DE_DEPART, PIEGE, PILLAGE, REGLES,
  CLASSIQUE, CORSAIRE, allianceDe, campDeLaV3, cartesDuPaquet, chance, choisir, choisirDefausse, debutDeManche, defausser, detailDuScore, duelEntier,
  effetEnBref, effetDeLaCarte, entier, familierDeLaMachine, familierDuDuel, hasardDe, meilleurePose, melanger, nouveauDuel,
  paquetModeste, placesDeLaPose, poserFamilier, refusDeLaDefausse, refusDeLaPose, refusDuPaquet, resoudre, scoreDe,
  texteDeLEffet, texteDeLaRarete, texteDuFamilier, CONDITION_DE_L_EMPLACEMENT, DERNIER_CARRE,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Camp, CarteDeLaMain, Duel } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { PANOPLIES } from "../../supabase/functions/code-discord/duel/effets.ts";
import { graineSuivante } from "../../supabase/functions/code-discord/duel/machine.ts";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index.ts";
import { graineEparpillee, paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";

const base = (slot: number): CarteDeLaMain => CARTES_DE_LA_MAIN.find((c) => c.rar === 0 && c.slot === slot)!;
/** Une carte d'essai : la carte de base de cet emplacement, avec cet effet (un piège par défaut), cette rareté, sans famille. */
const carte = (slot: number, effet = PIEGE, rar = 0, fam = -1): CarteDeLaMain =>
  ({ ...base(slot), id: `essai-${slot}-${effet}-${rar}-${fam}`, rar, effet, fam, pieces: fam >= 0 ? FAMILLES[fam]!.pieces : 0, rare: rar >= 5, sorte: effet === PIEGE ? CORSAIRE : -1, genre: CLASSIQUE, frontDuGenre: 1, rarE: rar, fetiche: false });
const COND = (nom: (typeof CONDITIONS)[number]): number => CONDITIONS.indexOf(nom);

/** Un camp d'essai : ce paquet, tout en main, rien d'autre ; la manche 1, front calme. */
function campDe(paquet: CarteDeLaMain[], o: Partial<Camp> = {}): Camp {
  return {
    paquet, pioche: [], main: paquet.map((_, i) => i), defausse: [], vie: 230, vieMax: 230, elan: 0, elanP: 0, gelP: 0, saign: 0,
    basUses: 0, pan: -1, coupBonus: 0, fuseeFaite: false, limite: 5, machine: ECONOME, moins: 0, moinsP: 0, perte: 0, defausses: 1,
    comp: -1, compN: 0, num: 1, front: CALME, issue: 0, ...campDeLaV3(), ...o,
  };
}
/** Une manche d'essai entre ces deux camps (tout posé par défaut), au front et à la manche donnés. */
function manche(c: Camp, a: Camp, o: { front?: number; num?: number; masks?: [number, number] } = {}) {
  for (const x of [c, a]) { x.front = o.front ?? CALME; x.num = o.num ?? 1; }
  const G: Duel = { camps: [c, a], num: o.num ?? 1, hasard: hasardDe(3), fini: null };
  return resoudre(G, o.masks ?? [(1 << c.main.length) - 1, (1 << a.main.length) - 1]);
}
const toutes = (c: Camp): CarteDeLaMain[] => c.main.map((p) => c.paquet[p]!);

/**
 * Des duels entre machines, avec des paquets et des familiers variés : chaque manche, une fois piochée, avec les camps
 * d'avant. Qui la reçoit peut la jouer lui-même (et le dire par `jouee`) ; sinon les machines la jouent.
 */
function* manchesDEssai(n: number): Generator<{ G: Duel; avant: [Camp, Camp]; jouee: boolean }> {
  for (let g = 0; g < n; g++) {
    const rp = hasardDe(graineEparpillee(g + 1));
    const d0 = g % 3 === 0 ? paquetRiche(rp) : paquetModeste(rp), d1 = paquetModeste(rp);
    const G = nouveauDuel({ paquets: [d0, d1], machines: [[ECONOME, GLOUTON, HASARD][g % 3]!, [GLOUTON, ECONOME][g % 2]!], graine: graineEparpillee(1000 + g), familiers: [[g % 5, (g >> 1) % 5], [(g + 2) % 5, g % 2]] });
    while (!G.fini) {
      debutDeManche(G);
      const etape = { G, avant: [structuredClone(G.camps[0]), structuredClone(G.camps[1])] as [Camp, Camp], jouee: false };
      yield etape;
      if (etape.jouee) continue;
      for (let ci = 0; ci < 2; ci++) {
        const m = choisirDefausse(G.camps[ci]!, G.camps[1 - ci]!);
        if (m) defausser(G, ci, m);
      }
      resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
    }
  }
}

describe("le hasard de la main de Gaulois", () => {
  it("suit le générateur de Park et Miller de « Coup pour coup »", () => {
    const h = hasardDe(12345);
    let g = 12345;
    for (let i = 0; i < 50; i++) {
      const k = 1 + (i % 30);
      const x = entier(h, k);
      g = graineSuivante(g);
      expect(h.graine).toBe(g);
      expect(x).toBe(Math.floor((g * k) / 2147483647));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(k);
    }
  });
  it("tire une chance de 1 sur n à peu près une fois sur n", () => {
    const h = hasardDe(777);
    for (const n of [5, 6, 10, 20, 50]) {
      let k = 0;
      for (let i = 0; i < 60000; i++) if (chance(h, n)) k++;
      expect(k / 60000).toBeGreaterThan(0.85 / n);
      expect(k / 60000).toBeLessThan(1.15 / n);
    }
  });
  it("mélange sans perdre ni doubler une carte, toujours pareil pour une même graine", () => {
    const a = melanger([...Array(30).keys()], hasardDe(42)), b = melanger([...Array(30).keys()], hasardDe(42));
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual([...Array(30).keys()]);
    expect(a).not.toEqual([...Array(30).keys()]);
  });
  it("refuse une graine hors de 1 à 2 147 483 646", () => {
    for (const g of [0, -1, 2147483647, 1.5, NaN]) expect(() => hasardDe(g)).toThrow();
  });
});

describe("les cartes et les familles", () => {
  it("lisent tout le catalogue du duel, sans mots-clés, chacune avec son effet", () => {
    expect(CARTES_DE_LA_MAIN.length).toBeGreaterThanOrEqual(270);
    CARTES_DE_LA_MAIN.forEach((c, i) => {
      expect(c.rang).toBe(i + 1);
      expect(c.k).toHaveLength(MOTS.length);
      expect(c.k.every((v) => v === 0)).toBe(true);
      expect(c.rare).toBe(c.rar >= 5);
      if (c.fam >= 0) expect(c.pieces).toBe(FAMILLES[c.fam]!.pieces);
      expect(c.effet).toBe(effetDeLaCarte(c.id, c.rar, c.slot));
      // les règles lisibles : la condition d'une carte suit son emplacement
      if (c.effet !== PIEGE) expect(c.effet).toBe(CONDITION_DE_L_EMPLACEMENT[c.slot]);
      expect(c.effet >= PIEGE && c.effet < CONDITIONS.length).toBe(true);
      if (c.rar > 4) expect(c.effet).not.toBe(PIEGE);
    });
    // les cinq conditions des emplacements servent, et elles seules ; à peu près une carte sur trois de la base au mystique est un piège
    expect(new Set(CARTES_DE_LA_MAIN.filter((c) => c.effet !== PIEGE).map((c) => c.effet))).toEqual(new Set(CONDITION_DE_L_EMPLACEMENT));
    const ordinaires = CARTES_DE_LA_MAIN.filter((c) => c.rar <= 4);
    expect(ordinaires.filter((c) => c.effet === PIEGE).length / ordinaires.length).toBeGreaterThan(0.25);
  });
  it("ont les pièces des panoplies du catalogue, et assez de cartes pour une alliance", () => {
    expect(FAMILLES.map((f) => f.id)).toEqual(Object.keys(PANOPLIES));
    FAMILLES.forEach((f, i) => {
      expect(f.pieces).toBe(PANOPLIES[f.id as keyof typeof PANOPLIES].pieces);
      expect(CARTES_DE_LA_MAIN.filter((c) => c.fam === i).length).toBeGreaterThanOrEqual(f.pieces);
    });
  });
  it("donnent à chaque familier sa famille et sa rareté", () => {
    for (const f of FAMILIERS) {
      const r = familierDuDuel(f.id);
      expect(r, f.id).not.toBeNull();
      expect(FAMILLES_DE_FAMILIERS[r![0]]).toBe(f.famille);
    }
    expect(familierDuDuel("inconnu")).toBeNull();
  });
  it("disent les effets et les bonus en mots", () => {
    for (let r = 0; r < 8; r++) expect(texteDeLaRarete(r)).toBeNull();
    expect(texteDeLEffet(carte(0, PIEGE))).toBe("Piège : vole le plus gros multiplicateur d’en face.");
    expect(effetEnBref(carte(0, PIEGE))).toBe("Corsaire");
    expect(texteDeLEffet(carte(0, COND("paire"), 3))).toBe("Le score compte fois 1,75 ; fois 2,5 avec une autre arme.");
    expect(effetEnBref(carte(0, COND("paire"), 3))).toBe("Fois 1,75");
    expect(texteDeLEffet(carte(3, COND("seule"), 7))).toBe("Plus 25 de force. Le score compte fois 2,5 ; fois 4 si ce sont tes seuls pieds.");
    expect(texteDeLEffet(carte(1, COND("tot"), 0))).toBe("Le score compte fois 1,15 ; fois 1,25 aux manches 1 à 3.");
    expect(texteDuFamilier(FERME, 4)).toBe("26 de territoire en plus au départ");
    expect(texteDuFamilier(LEGENDES, 0)).toBe("Quand tu es derrière : fois 1,05");
    expect(texteDuFamilier(LEGENDES, 4)).toBe("Quand tu es derrière : fois 1,1");
    expect(texteDuFamilier(DROLES, 0)).toBe("1 chance sur 50 de doubler ton score");
  });
});

describe("le paquet", () => {
  it("de départ et ceux de la machine sont permis", () => {
    expect(refusDuPaquet(PAQUET_DE_DEPART)).toBeNull();
    for (let g = 1; g <= 30; g++) {
      const p = paquetModeste(hasardDe(graineEparpillee(g)));
      expect(refusDuPaquet(p.map((c) => c.id))).toBeNull();
      expect(p.every((c) => c.rar <= 2)).toBe(true);
      for (let s = 0; s < 5; s++) expect(p.filter((c) => c.slot === s)).toHaveLength(4);
      expect(refusDuPaquet(paquetRiche(hasardDe(graineEparpillee(g))).map((c) => c.id))).toBeNull();
    }
  });
  it("refuse ce que les règles interdisent, avec la raison", () => {
    const ok = PAQUET_DE_DEPART.slice();
    expect(refusDuPaquet(ok.slice(0, 19))).toBe("Il faut au moins 20 cartes.");
    expect(refusDuPaquet([...ok, ...ok])).toBe("30 cartes au plus.");
    expect(refusDuPaquet([...ok.slice(1), "inconnue"])).toBe("Carte inconnue : inconnue");
    const b = base(0).id, commune = CARTES_DE_LA_MAIN.find((c) => c.rar === 1)!.id;
    expect(refusDuPaquet([...ok.slice(4), b, b, b, b])).toBe("Une carte de base va 3 fois au plus.");
    expect(refusDuPaquet([...ok.slice(2), commune, commune])).toBe("Une carte va une seule fois.");
    const rares = CARTES_DE_LA_MAIN.filter((c) => c.rare).slice(0, 4).map((c) => c.id);
    expect(refusDuPaquet([...ok.slice(4), ...rares])).toBe("3 cartes légendaires, de saison ou divines au plus.");
  });
  it("de la machine a un familier commun ou peu commun", () => {
    const h = hasardDe(99);
    for (let i = 0; i < 200; i++) {
      const [f, r] = familierDeLaMachine(h);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(5);
      expect([0, 1]).toContain(r);
    }
  });
});

describe("le score", () => {
  it("compte la force, les combinaisons et l'effet de chaque carte, en centièmes arrondis vers le bas", () => {
    const a = campDe([]);
    // deux pièges du même emplacement : 20 de force, assaut groupé fois 2, aucun multiplicateur de carte
    expect(scoreDe([carte(0), carte(0)], campDe([]), a)).toEqual([40, 1]);
    expect(scoreDe([carte(0), carte(0), carte(0)], campDe([]), a)).toEqual([90, 2]);
    // une carte de chaque emplacement : 50, armée complète fois 4
    const armee = [0, 1, 2, 3, 4].map((s) => carte(s));
    expect(scoreDe(armee, campDe([]), a)).toEqual([200, 4]);
    // deux cartes de base « avec une autre arme » : fois 1,25 chacune (40, puis fois 1,25 deux fois : 156 centièmes) ; « seule » : fois 1,15
    expect(scoreDe([carte(0, COND("paire")), carte(0, COND("paire"))], campDe([]), a)).toEqual([62, 1]);
    expect(scoreDe([carte(0, COND("seule")), carte(0, COND("seule"))], campDe([]), a)).toEqual([52, 1]);
    // une légendaire seule, « 3 cartes ou moins » : 10 plus 25 de force, fois 3,25
    expect(scoreDe([carte(1, COND("petite"), 5)], campDe([]), a)).toEqual([113, 0]);
    // le familier des légendes, quand on est derrière : fois 1,05 ; dos au mur, seulement avec la doctrine du dernier carré
    // depuis les règles lisibles (100 ou moins, et derrière) : fois 1,5 de plus
    expect(scoreDe(armee, campDe([], { comp: LEGENDES, compN: 105, vie: 150 }), a)).toEqual([210, 4]);
    expect(scoreDe(armee, campDe([], { comp: LEGENDES, compN: 105, vie: 230 }), a)).toEqual([200, 4]);
    expect(scoreDe(armee, campDe([], { vie: 60 }), a)).toEqual([200, 4]);
    expect(scoreDe(armee, campDe([], { vie: 100, doctrine: DERNIER_CARRE }), a)).toEqual([300, 4]);
    expect(scoreDe(armee, campDe([], { vie: 101, doctrine: DERNIER_CARRE }), a)).toEqual([200, 4]);
    expect(scoreDe(armee, campDe([], { comp: LEGENDES, compN: 105, vie: 60, doctrine: DERNIER_CARRE }), a)).toEqual([314, 4]);
    // l'assaut général : les assauts groupés comptent une fois de plus
    expect(scoreDe([carte(0), carte(0)], campDe([], { front: ASSAUT_GENERAL }), a)).toEqual([60, 1]);
    // les alliances ne donnent plus de bonus
    expect(scoreDe(armee, campDe([], { pan: FAMILLES.findIndex((f) => f.id === "armee") }), a)).toEqual([200, 4]);
    expect(scoreDe([], campDe([]), a)).toEqual([0, 0]);
  });
  it("tient chaque condition au bon moment", () => {
    const a = campDe([]), seul = (cond: string, o: Partial<Camp> = {}, n = 1): number =>
      scoreDe([carte(0, COND(cond as (typeof CONDITIONS)[number]), 4), ...[1, 2, 3, 4].slice(0, n - 1).map((s) => carte(s))], campDe([], o), a)[0];
    // un mystique : fois 3 quand sa condition tient, fois 2 sinon
    expect(seul("derriere", { vie: 100 })).toBe(30);
    expect(seul("derriere")).toBe(20);
    expect(seul("devant", { vie: 231, vieMax: 231 })).toBe(30);
    expect(seul("gagne", { issue: 1 })).toBe(30);
    expect(seul("gagne", { issue: -1 })).toBe(20);
    expect(seul("perdu", { issue: -1 })).toBe(30);
    expect(seul("tard", { num: 6 })).toBe(30);
    expect(seul("tard", { num: 5 })).toBe(20);
    expect(seul("tot", { num: 3 })).toBe(30);
    expect(seul("impaire", { num: 7 })).toBe(30);
    expect(seul("paire-manche", { num: 8 })).toBe(30);
    expect(seul("quatre", {}, 4)).toBe(120);
    expect(seul("pleine", {}, 5)).toBe(600);
    expect(seul("pleine", {}, 4)).toBe(80);
  });
  it("arrondit l'alliance vers le bas (fois 1,5)", () => {
    const fer = FAMILLES.findIndex((f) => f.id === "fer");
    const pose = [0, 1, 2].map((s) => carte(s, PIEGE, 1, fer));
    const c = campDe([]), a = campDe([]);
    expect(scoreDe(pose, c, a)).toEqual([45, 3]);
    expect(allianceDe(pose, c)).toBe(fer);
  });
  it("donne le même score dans son détail", () => {
    for (const { G } of manchesDEssai(20)) {
      const c = G.camps[0], a = G.camps[1];
      const d = detailDuScore(toutes(c), c, a);
      expect(d.score).toBe(scoreDe(toutes(c), c, a)[0]);
    }
  });
});

describe("la machine", () => {
  it("trouve la meilleure pose : celle du plus gros score, puis du moins de places", () => {
    let vus = 0;
    for (const { avant } of manchesDEssai(12)) {
      for (const [c, a] of [[avant[0], avant[1]], [avant[1], avant[0]]] as const) {
        const n = c.main.length;
        let best = -1, bestMask = 0, bestPlaces = 99;
        for (let m = 1; m < 1 << n; m++) {
          if (refusDeLaPose(c, m)) continue;
          const P = c.main.filter((_, i) => m & (1 << i)).map((p) => c.paquet[p]!);
          const sc = scoreDe(P, c, a)[0], pl = placesDeLaPose(P);
          // la machine compte voler : 60 centièmes de son score par piège posé
          const s = sc + Math.floor((sc * P.filter((x) => x.effet === PIEGE).length * 60) / 100);
          if (s > best || (s === best && pl < bestPlaces)) { best = s; bestMask = m; bestPlaces = pl; }
        }
        expect(meilleurePose(c, a, 0)).toBe(bestMask);
        vus++;
      }
    }
    expect(vus).toBeGreaterThan(100);
  });
  it("pose toujours une pose permise, et jette de 0 à 3 cartes", () => {
    for (const { avant } of manchesDEssai(15)) {
      for (const [c, a] of [[avant[0], avant[1]], [avant[1], avant[0]]] as const) {
        const m = choisir(structuredClone(c), a, hasardDe(5));
        expect(refusDeLaPose(c, m)).toBeNull();
        const d = choisirDefausse(c, a);
        if (d) expect(refusDeLaDefausse(c, d)).toBeNull();
      }
    }
  });
});

describe("la manche et le duel", () => {
  it("défausse : jette, pioche autant, une fois par manche", () => {
    const G = nouveauDuel({ paquets: [cartesDuPaquet(PAQUET_DE_DEPART), cartesDuPaquet(PAQUET_DE_DEPART)], machines: [ECONOME, ECONOME], graine: 31 });
    debutDeManche(G);
    const c = G.camps[0], avant = c.main.slice();
    expect(refusDeLaDefausse(c, 0b1111)).toBe("3 cartes au plus.");
    expect(refusDeLaDefausse(c, 0)).toBe("Choisis au moins une carte de ta main.");
    const pioche = defausser(G, 0, 0b101);
    expect(c.main).toHaveLength(8);
    expect(pioche).toHaveLength(2);
    expect(c.defausse).toEqual([avant[0], avant[2]]);
    expect(refusDeLaDefausse(c, 1)).toBe("Plus de défausse cette manche.");
  });
  it("donne à la ferme son territoire, et le rapport tombe juste", () => {
    let manches = 0;
    const G0 = nouveauDuel({ paquets: [cartesDuPaquet(PAQUET_DE_DEPART), cartesDuPaquet(PAQUET_DE_DEPART)], machines: [ECONOME, ECONOME], graine: 7, familiers: [[FERME, 4], null] });
    expect(G0.camps[0].vie).toBe(256);
    expect(G0.camps[1].vie).toBe(230);
    for (const etape of manchesDEssai(40)) {
      const { G, avant } = etape;
      for (let ci = 0; ci < 2; ci++) {
        const m = choisirDefausse(G.camps[ci]!, G.camps[1 - ci]!);
        if (m) defausser(G, ci, m);
      }
      const r = resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
      etape.jouee = true;
      for (let i = 0; i < 2; i++) {
        const bouge = r.mouvements.filter((x) => x.camp === i).reduce((s, x) => s + x.n, 0);
        expect(r.vieApres[i]).toBe(Math.min(avant[i]!.vieMax, r.vieAvant[i]! + bouge));
      }
      // ce qui a été posé est passé à la défausse, sauf un piège armé (sur la planche), une carte prise par l'autre et une
      // carte prise qui est rentrée chez elle
      for (const p of r.poses[0]) {
        const ou = G.camps[0].defausse.includes(p) || G.camps[0].armes.some((a) => a.place === p) || G.camps[1].otages.some((o) => o.origine === p) || avant[0].otages.some((o) => o.place === p);
        expect(ou, `place ${p}`).toBe(true);
      }
      // un camp garde ses 20 cartes, entre pioche, main, défausse et planche, moins celles prises chez l'autre, plus les siennes
      // prises par l'autre ; aucune place deux fois
      for (const [i, c] of G.camps.entries()) {
        const places = [...c.pioche, ...c.main, ...c.defausse, ...c.armes.map((a) => a.place)];
        expect(new Set(places).size).toBe(places.length);
        expect(places.length - c.otages.length + G.camps[1 - i]!.otages.length).toBe(20);
      }
      manches++;
      // le duel est fini quand un camp n'a plus de territoire
      if (G.fini) expect(Math.min(...r.vieApres) <= 0 || r.num === REGLES.manchesMax).toBe(true);
    }
    expect(manches).toBeGreaterThan(300);
  });
  it("rejoue le même duel avec la même graine, et dure de 8 à 14 manches en moyenne", () => {
    const o = (g: number): Parameters<typeof duelEntier>[0] => {
      const rp = hasardDe(graineEparpillee(g));
      return { paquets: [paquetModeste(rp), paquetModeste(rp)], machines: [ECONOME, GLOUTON], graine: graineEparpillee(g + 500), familiers: [familierDeLaMachine(rp), familierDeLaMachine(rp)] };
    };
    expect(JSON.stringify(duelEntier(o(3)).manches)).toBe(JSON.stringify(duelEntier(o(3)).manches));
    let total = 0;
    for (let g = 0; g < 200; g++) total += duelEntier(o(g)).manches.length;
    expect(total / 200).toBeGreaterThan(8);
    expect(total / 200).toBeLessThan(14);
  });
  it("double parfois le score : la farce des Drôles, plus jamais la chance des cartes rares", () => {
    let farces = 0, chances = 0;
    for (let g = 0; g < 60; g++) {
      const rp = hasardDe(graineEparpillee(g + 9));
      const { manches } = duelEntier({ paquets: [paquetRiche(rp), paquetModeste(rp)], machines: [ECONOME, ECONOME], graine: graineEparpillee(g + 77), familiers: [[DROLES, 4], [DROLES, 0]] });
      for (const m of manches) {
        farces += m.rapport.farces.filter(Boolean).length;
        chances += m.rapport.chances[0].length + m.rapport.chances[1].length;
      }
    }
    expect(farces).toBeGreaterThan(0);
    expect(chances).toBe(0);
  });
  it("fait voler par un piège le plus gros multiplicateur d'en face", () => {
    // ton piège contre une épique seule, « 3 cartes ou moins » (fois 2,5) : 10 contre 25, puis 25 contre 10
    const r = manche(campDe([carte(0)]), campDe([carte(1, COND("petite"), 3)]));
    expect(r.pieges).toMatchObject([{ camp: 0, k: 0, carte: 0, fois: 250, sorte: CORSAIRE, issue: "prend", apres: [25, 10] }]);
    expect(r.scores).toEqual([25, 10]);
    expect(r.gagnant).toBe(0);
    // le coup : la force de la combinaison (rien : 10), plus 25 fois l'écart divisé par le score du gagnant
    expect(r.degats).toBe(10 + Math.floor((25 * 15) / 25));
    expect(r.vieApres).toEqual([230, 230 - 25]);
    // deux pièges ne volent pas deux fois la même carte ; un piège sans multiplicateur en face ne prend rien
    const r2 = manche(campDe([carte(0), carte(1)]), campDe([carte(2, COND("petite"), 3), carte(3, COND("petite"), 1)]));
    expect(r2.pieges).toMatchObject([{ camp: 0, k: 0, carte: 0, fois: 250, issue: "prend" }, { camp: 0, k: 1, carte: 1, fois: 150, issue: "prend" }]);
    expect(manche(campDe([carte(0)]), campDe([carte(1)])).pieges).toMatchObject([{ camp: 0, k: 0, carte: -1, issue: "vide" }, { camp: 1, k: 0, carte: -1, issue: "vide" }]);
  });
  it("ne fait plus de mêlée (règles lisibles) : une égalité ne frappe pas, et le plus gros score gagne même de peu", () => {
    const r = manche(campDe([carte(0), carte(0)]), campDe([carte(1)]), { masks: [0b11, 0b1] });
    expect(r.melee).toBe(false);
    expect(r.gagnant).toBe(0);
    // 40 contre 40 : une égalité, personne ne frappe
    const m = manche(campDe([carte(0), carte(0)]), campDe([carte(1), carte(1)]));
    expect(m.melee).toBe(false);
    expect(m.gagnant).toBe(-1);
    expect(m.mouvements).toEqual([]);
  });
  it("change le coup selon le front : guerre totale, bombardement, pillage", () => {
    // une arme épique seule contre une tête de base « dès la manche 6 » (fois 1,15) : 25 contre 11, 10 plus 14 de coup
    const pose = (): [Camp, Camp] => [campDe([carte(0, COND("petite"), 3)]), campDe([carte(1, COND("tard"))])];
    expect(manche(...pose()).scores).toEqual([25, 11]);
    expect(manche(...pose()).degats).toBe(24);
    expect(manche(...pose(), { front: GUERRE_TOTALE }).degats).toBe(48);
    expect(manche(...pose(), { front: BOMBARDEMENT }).degats).toBe(24 + 8);
    const p = manche(...pose(), { front: PILLAGE });
    expect(p.mouvements).toEqual([{ camp: 1, n: -24, cause: "coup" }, { camp: 0, n: 12, cause: "pillage" }]);
    // 70 au plus : une bombe H (50) et un gros écart (plus 24) frapperaient 74
    const fer = FAMILLES.findIndex((x) => x.id === "fer");
    const fort = manche(campDe([0, 1, 2, 3, 4].map((s) => carte(s, PIEGE, 1, fer))), campDe([carte(1, COND("tard"))]));
    expect(fort.combinaisons[0]).toBe(5);
    expect(fort.degats).toBe(REGLES.plafond);
  });
  it("joue toutes les manches au calme (règles lisibles) : plus de front, cinq places", () => {
    for (let g = 1; g < 400; g += 5) {
      const G = nouveauDuel({ paquets: [cartesDuPaquet(PAQUET_DE_DEPART), cartesDuPaquet(PAQUET_DE_DEPART)], machines: [ECONOME, ECONOME], graine: 5 });
      debutDeManche(G, g);
      expect(G.hasard.graine).toBe(g);
      expect(G.camps.map((c) => [c.front, c.num])).toEqual([[0, 1], [0, 1]]);
      expect(G.camps[0].limite).toBe(5);
    }
  });
  it("pose le familier choisi, et refuse un familier inconnu", () => {
    const c = campDe([]);
    poserFamilier(c, DROLES, 2);
    expect([c.comp, c.compN]).toEqual([DROLES, 30]);
    expect(() => poserFamilier(c, 5, 0)).toThrow();
    expect(() => poserFamilier(c, 0, 5)).toThrow();
  });
  it("refuse une pose trop large, sauf à la mobilisation", () => {
    const c = campDe([0, 0, 1, 1, 2, 2].map(base));
    expect(refusDeLaPose(c, 0b111111)).toBe("5 places au plus cette manche.");
    expect(refusDeLaPose(c, 0b11111)).toBeNull();
    expect(refusDeLaPose(c, 0)).toBe("Choisis au moins une carte de ta main.");
    expect(refusDeLaPose(campDe([0, 0, 1, 1, 2, 2].map(base), { limite: 6 }), 0b111111)).toBeNull();
  });
});
