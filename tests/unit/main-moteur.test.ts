/**
 * Le moteur de « La main de Gaulois » (`supabase/functions/code-discord/duel/main/`), en TypeScript seul : le hasard, les
 * cartes et les familles, le paquet, le score, la machine et le duel entier. La comparaison au serveur est dans
 * `main-parite.test.ts`.
 */
import { describe, expect, it } from "vitest";
import {
  BAS, CARTES_DE_LA_MAIN, DROLES, ECONOME, FAMILLES, FAMILLES_DE_FAMILIERS, FERME, GLOUTON, HASARD, LEGENDES,
  MOTS, MOTS_A_UN, PAQUET_DE_DEPART, REGLES, allianceDe, bonusDe, cartesDuPaquet, chance, choisir, choisirDefausse,
  debutDeManche, defausser, detailDuScore, duelEntier, entier, familierDeLaMachine, familierDuDuel, hasardDe, meilleurePose,
  melanger, nouveauDuel, paquetModeste, placesDeLaPose, poserFamilier, refusDeLaDefausse, refusDeLaPose, refusDuPaquet,
  resoudre, scoreDe, texteDeLaRarete, texteDuFamilier,
} from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Camp, CarteDeLaMain, Duel } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { PANOPLIES } from "../../supabase/functions/code-discord/duel/effets.ts";
import { graineSuivante } from "../../supabase/functions/code-discord/duel/machine.ts";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index.ts";
import { graineEparpillee, paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";

const base = (slot: number): CarteDeLaMain => CARTES_DE_LA_MAIN.find((c) => c.rar === 0 && c.slot === slot)!;

/** Un camp d'essai : ce paquet, tout en main, rien d'autre. */
function campDe(paquet: CarteDeLaMain[], o: Partial<Camp> = {}): Camp {
  return {
    paquet, pioche: [], main: paquet.map((_, i) => i), defausse: [], vie: 200, vieMax: 200, elan: 0, elanP: 0, gelP: 0, saign: 0,
    basUses: 0, pan: -1, coupBonus: 0, fuseeFaite: false, limite: 5, machine: ECONOME, moins: 0, moinsP: 0, perte: 0, defausses: 1,
    comp: -1, compN: 0, ...o,
  };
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
  it("lisent tout le catalogue du duel, les mots ordinaires à 1 au plus", () => {
    expect(CARTES_DE_LA_MAIN.length).toBeGreaterThanOrEqual(270);
    CARTES_DE_LA_MAIN.forEach((c, i) => {
      expect(c.rang).toBe(i + 1);
      expect(c.k).toHaveLength(MOTS.length);
      for (const m of MOTS_A_UN) expect(c.k[MOTS.indexOf(m)]).toBeLessThanOrEqual(1);
      expect(c.rare).toBe(c.rar >= 5);
      if (c.fam >= 0) expect(c.pieces).toBe(FAMILLES[c.fam]!.pieces);
    });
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
  it("disent les bonus en mots", () => {
    expect(texteDeLaRarete(0)).toBe("4 de force en plus");
    expect(texteDeLaRarete(4)).toBe("1 chance sur 10 de doubler le score");
    expect(texteDeLaRarete(7)).toBe("1 chance sur 5 de doubler le score");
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
  it("compte la force et les combinaisons, en centièmes arrondis vers le bas", () => {
    const a = campDe([]);
    // deux cartes de base du même emplacement : (10 + 4) fois 2, assaut groupé fois 2
    expect(scoreDe([base(0), base(0)], campDe([]), a)).toEqual([56, 1]);
    expect(scoreDe([base(0), base(0), base(0)], campDe([]), a)).toEqual([126, 2]);
    // une carte de chaque emplacement : 70, armée complète fois 4
    const armee = [0, 1, 2, 3, 4].map(base);
    expect(scoreDe(armee, campDe([]), a)).toEqual([280, 4]);
    // le familier des légendes, quand on est derrière : fois 1,05
    expect(scoreDe(armee, campDe([], { comp: LEGENDES, compN: 105, vie: 150 }), a)).toEqual([294, 4]);
    expect(scoreDe(armee, campDe([], { comp: LEGENDES, compN: 105, vie: 200 }), a)).toEqual([280, 4]);
    // la troupe en alliance : l'armée complète compte fois 5
    expect(scoreDe(armee, campDe([], { pan: FAMILLES.findIndex((f) => f.id === "armee") }), a)).toEqual([350, 4]);
    expect(scoreDe([], campDe([]), a)).toEqual([0, 0]);
  });
  it("arrondit l'alliance vers le bas (fois 1,5)", () => {
    const fer = FAMILLES.findIndex((f) => f.id === "fer");
    const trois = CARTES_DE_LA_MAIN.filter((c) => c.fam === fer && c.k.every((v, i) => i === MOTS.indexOf("lourd") || v === 0 || MOTS_A_UN.includes(MOTS[i]!)));
    const pose: CarteDeLaMain[] = [];
    for (const c of trois) if (pose.length < 3 && !pose.some((x) => x.slot === c.slot)) pose.push(c);
    expect(pose).toHaveLength(3);
    const c = campDe([]), a = campDe([]);
    const force = pose.reduce((s, x) => s + 10 + x.k[MOTS.indexOf("lourd")]! + REGLES.rareteForce[x.rar]!, 0) + c.elan;
    expect(scoreDe(pose, c, a)).toEqual([Math.floor((force * 150) / 100), 3]);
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
          const s = scoreDe(P, c, a)[0], pl = placesDeLaPose(P);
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
    expect(G0.camps[0].vie).toBe(226);
    expect(G0.camps[1].vie).toBe(200);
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
        const famille = r.alliances.filter((x) => x.camp === i).reduce((s, x) => s + bonusDe(x.fam).vie, 0);
        expect(r.vieApres[i]).toBe(Math.min(avant[i]!.vieMax, r.vieAvant[i]! + bouge) + famille);
      }
      // ce qui a été posé est passé à la défausse
      expect(G.camps[0].defausse.slice(-r.poses[0].length)).toEqual(r.poses[0]);
      // un camp a toujours 20 cartes, entre pioche, main et défausse
      for (const c of G.camps) expect(c.pioche.length + c.main.length + c.defausse.length).toBe(c.paquet.length);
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
  it("double parfois le score : la farce des Drôles et la chance des cartes rares", () => {
    let farces = 0, chances = 0;
    for (let g = 0; g < 60; g++) {
      const rp = hasardDe(graineEparpillee(g + 9));
      const { manches } = duelEntier({ paquets: [paquetRiche(rp), paquetModeste(rp)], machines: [ECONOME, ECONOME], graine: graineEparpillee(g + 77), familiers: [[DROLES, 4], [DROLES, 0]] });
      for (const m of manches) {
        farces += m.rapport.farces.filter(Boolean).length;
        chances += m.rapport.chances[0].length;
      }
    }
    expect(farces).toBeGreaterThan(0);
    expect(chances).toBeGreaterThan(0);
  });
  it("garde les ravitaillements : 2 la première fois, 1 la deuxième, puis plus rien", () => {
    const c = campDe([base(BAS), base(BAS), base(BAS)]), a = campDe([base(0)]);
    const G: Duel = { camps: [c, a], num: 1, hasard: hasardDe(3), fini: null };
    const r = resoudre(G, [0b111, 0b1]);
    expect(r.mouvements.filter((x) => x.camp === 0 && x.cause === "bas").reduce((s, x) => s + x.n, 0)).toBe(3);
    expect(c.basUses).toBe(3);
  });
  it("pose le familier choisi, et refuse un familier inconnu", () => {
    const c = campDe([]);
    poserFamilier(c, DROLES, 2);
    expect([c.comp, c.compN]).toEqual([DROLES, 30]);
    expect(() => poserFamilier(c, 5, 0)).toThrow();
    expect(() => poserFamilier(c, 0, 5)).toThrow();
  });
  it("refuse une pose trop large, sauf renfort", () => {
    const c = campDe([0, 0, 1, 1, 2, 2].map(base));
    expect(refusDeLaPose(c, 0b111111)).toBe("5 places au plus cette manche.");
    expect(refusDeLaPose(c, 0b11111)).toBeNull();
    expect(refusDeLaPose(c, 0)).toBe("Choisis au moins une carte de ta main.");
    const vif = CARTES_DE_LA_MAIN.find((x) => x.k[MOTS.indexOf("vif")]! > 0 && !x.k[MOTS.indexOf("lourd")])!;
    const c2 = campDe([vif, ...[0, 0, 1, 1, 2].map(base)]);
    expect(refusDeLaPose(c2, 0b111111)).toBeNull();
  });
});
