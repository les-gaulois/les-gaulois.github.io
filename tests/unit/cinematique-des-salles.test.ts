/**
 * Les cinématiques dans les salles en direct (`src/lib/village/cinematique-des-salles.ts`) : le face-à-face d'un match neuf
 * seulement, les plans de chaque manche révélée vus de ton côté (camp 0 ou 1 du moteur), les vraies jauges, la victoire
 * (dernière manche ou abandon), rien de rejoué après un rechargement, et toujours l'heure où la pose commence.
 */
import { describe, expect, it } from "vitest";
import type { Rapport } from "../../supabase/functions/code-discord/duel/main/index";
import { COMBINAISONS } from "../../supabase/functions/code-discord/duel/main/regles";
import { jaugesDuCoup, matchSuivi, suiteDesSalles, type SuiviDuMatch } from "../../src/lib/village/cinematique-des-salles";
import type { MancheDeSalle, MatchDeLaMain } from "../../src/lib/village/contrat-main-salles";

const ARMEE = COMBINAISONS.indexOf("armee");
const ASSAUT2 = COMBINAISONS.indexOf("assaut2");

/** Un rapport du moteur réduit à ce que lisent les cinématiques, dans l'ordre du moteur (camp 0, camp 1). */
const rapport = (o: Partial<Rapport>): Rapport =>
  ({
    num: 1, front: 0, poses: [[0], [0]], scores: [10, 5], combinaisons: [0, 0], gagnant: 0, melee: false, diff: 5, defense: 0, perce: 0, degats: 20,
    mirv: false, mouvements: [], vieAvant: [150, 150], vieApres: [150, 130], alliances: [], usure: [0, 0], farces: [false, false], chances: [[], []],
    pieges: [], fini: null, ...o,
  }) as Rapport;
const manche = (r: Rapport, cartes: MancheDeSalle["cartes"] = [["epee-or"], ["hache"]]): MancheDeSalle => ({ jetees: [0, 0], cartes, rapport: r });
const match = (o: Partial<MatchDeLaMain> = {}): MatchDeLaMain =>
  ({
    match: 7, mise: 0, essai: false, compte: true, cote: 0, adversaire: null, manche: 1, ouverte_le: "2026-11-30T20:00:08Z", limite: "2026-11-30T20:00:38Z",
    fini: false, verdict: null, fin: null, gain: null, cagnotte: null, jeton: null, commence_le: "", fini_le: null,
    moi: { vie: 150, vie_max: 150 }, autre: { vie: 150, vie_max: 150 }, manches: [], ...o,
  }) as unknown as MatchDeLaMain;
const vu = (o: Partial<SuiviDuMatch> = {}): SuiviDuMatch => ({ match: 7, manches: 0, fini: false, maxs: [150, 150], ...o });

describe("les cinématiques des salles", () => {
  it("un match neuf joue le face-à-face avant que la pose ne compte ; un match retrouvé en cours, rien", () => {
    expect(suiteDesSalles(null, match())).toEqual({ suivi: vu(), plans: [{ plan: "ouverture" }], avant: "2026-11-30T20:00:08Z" });
    const enCours = match({ manches: [manche(rapport({}))] });
    expect(suiteDesSalles(null, enCours).plans).toEqual([]);
    expect(suiteDesSalles(vu({ match: 6, fini: true }), enCours).plans).toEqual([]);
  });

  it("une relecture sans rien de neuf ne joue rien", () => {
    expect(suiteDesSalles(vu({ manches: 1 }), match({ manches: [manche(rapport({}))] })).plans).toEqual([]);
  });

  it("une manche ordinaire ne joue rien ; ta grande combinaison joue tes cartes, son score, puis ton coup", () => {
    expect(suiteDesSalles(vu(), match({ manches: [manche(rapport({ combinaisons: [ASSAUT2, 0] }))] })).plans).toEqual([]);
    const r = rapport({ combinaisons: [ARMEE, 0], scores: [480, 90], vieAvant: [150, 100], degats: 40 });
    const s = suiteDesSalles(vu(), match({ manches: [manche(r, [["a", "b", "c", "d", "e"], ["x"]])] }));
    expect(s.avant).toBe("2026-11-30T20:00:08Z");
    expect(s.plans).toEqual([
      { plan: "combinaison", cartes: ["a", "b", "c", "d", "e"], combinaison: ARMEE, score: 480 },
      { plan: "coup", attaquant: 0, jauges: { toi: [1, 1], lui: [100 / 150, 60 / 150] } },
    ]);
  });

  it("vu du camp 1 du moteur, tout est remis de ton côté", () => {
    // Dans l'ordre du moteur, l'autre (camp 0) a posé « x » ; toi (camp 1), l'armée complète, et tu gagnes la manche.
    const r = rapport({ combinaisons: [0, ARMEE], scores: [90, 480], gagnant: 1, vieAvant: [120, 150], degats: 30 });
    const s = suiteDesSalles(vu(), match({ cote: 1, manches: [manche(r, [["x"], ["a", "b", "c", "d", "e"]])] }));
    expect(s.plans).toEqual([
      { plan: "combinaison", cartes: ["a", "b", "c", "d", "e"], combinaison: ARMEE, score: 480 },
      { plan: "coup", attaquant: 0, jauges: { toi: [1, 1], lui: [120 / 150, 90 / 150] } },
    ]);
  });

  it("le coup qui finit le match, puis ta victoire, sans limite de temps", () => {
    const r = rapport({ gagnant: 1, vieAvant: [20, 150], degats: 25 });
    const perdu = suiteDesSalles(vu({ manches: 3 }), match({ fini: true, verdict: -1, manches: [1, 2, 3, 4].map(() => manche(r)) }));
    expect(perdu.avant).toBeNull();
    expect(perdu.plans).toEqual([{ plan: "coup", attaquant: 1, jauges: { toi: [20 / 150, 0], lui: [1, 1] } }]);
    const g = rapport({ gagnant: 0, vieAvant: [150, 10], degats: 25 });
    const gagne = suiteDesSalles(vu({ manches: 3 }), match({ fini: true, verdict: 1, manches: [1, 2, 3, 4].map(() => manche(g)) }));
    expect(gagne.plans.map((p) => p.plan)).toEqual(["coup", "victoire"]);
  });

  it("l'autre quitte ou laisse passer son temps : ta victoire seule, une fois", () => {
    const fini = match({ fini: true, verdict: 1, manches: [manche(rapport({}))] });
    expect(suiteDesSalles(vu({ manches: 1 }), fini).plans).toEqual([{ plan: "victoire" }]);
    expect(suiteDesSalles(vu({ manches: 1, fini: true }), fini).plans).toEqual([]);
    expect(suiteDesSalles(vu({ manches: 1 }), { ...fini, verdict: 0 }).plans).toEqual([]);
    expect(suiteDesSalles(vu({ manches: 1 }), { ...fini, verdict: -1 }).plans).toEqual([]);
  });

  it("les jauges suivent les maximums d'avant la manche et restent entre vide et pleine", () => {
    expect(jaugesDuCoup([150, 150], 40, 0, [150, 200])).toEqual({ toi: [1, 1], lui: [0.75, 110 / 200] });
    expect(jaugesDuCoup([10, 150], 40, 1, [150, 150])).toEqual({ toi: [10 / 150, 0], lui: [1, 1] });
    const s = suiteDesSalles(vu({ maxs: [200, 150] }), match({ moi: { vie_max: 999 } as MatchDeLaMain["moi"], manches: [manche(rapport({ combinaisons: [0, 0], gagnant: 0 }))], fini: true, verdict: 1 }));
    expect(s.plans[0]).toEqual({ plan: "coup", attaquant: 0, jauges: { toi: [0.75, 0.75], lui: [1, 130 / 150] } });
  });

  it("le match suivi : celui en cours, ou celui qui vient de finir s'il était suivi", () => {
    const enCours = match({ match: 8 }), fini = match({ fini: true });
    expect(matchSuivi({ match: enCours, dernier: fini }, vu())).toBe(enCours);
    expect(matchSuivi({ match: null, dernier: fini }, vu())).toBe(fini);
    expect(matchSuivi({ match: null, dernier: fini }, null)).toBeNull();
    expect(matchSuivi({ match: null, dernier: fini }, vu({ match: 3 }))).toBeNull();
  });
});
