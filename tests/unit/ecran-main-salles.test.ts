/**
 * L'écran des salles de « La main de Gaulois » (`src/lib/village/ecran-main-salles.ts`) : l'écran qui va, les paquets
 * qu'on emporte et leur bourse, la raison d'une salle fermée (toujours dite), le rapport remis de ton côté, l'issue en mots.
 */
import { describe, expect, it } from "vitest";
import { ECONOME, PAQUET_DE_DEPART, cartesDuPaquet, duelEntier, hasardDe } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";
import type { EtatDesSallesDeLaMain, MatchDeLaMain } from "../../src/lib/village/contrat-main-salles";
import {
  ecranDesSallesDeLaMain, issueDuMatch, nomDeLaCarte, nomDeLaSalle, paquetsPourLesSalles, raisonDeLaSalle, rapportDeMonCote,
} from "../../src/lib/village/ecran-main-salles";

const riche = paquetRiche(hasardDe(7)).map((c) => c.id);
const main = {
  depart: { cartes: PAQUET_DE_DEPART, familier: null },
  paquets: [
    { numero: 1 as const, cartes: riche, familier: "x", defense: true, maj_le: "", refus: null },
    { numero: 2 as const, cartes: PAQUET_DE_DEPART, familier: null, defense: false, maj_le: "", refus: "paquet_non_possede" as const },
  ],
};
const etat = (o: Partial<EtatDesSallesDeLaMain> = {}): EtatDesSallesDeLaMain => ({
  ok: true, ouvert: true, maintenant: "", solde: 1000, god: false,
  salles: [0, 25, 50, 100, 250, 500, 1000].map((mise) => ({ mise: mise as 0, attente: false, permise: true })),
  regles: { secondes: 30, revelation: 8, entree: 4, part_cagnotte: 10, par_jour: 10, bourse: 28, points: [] },
  jour: { jour: "", joues: 0, au_plus: 10 }, jetons: { stateres: 100, au_plus: 6, gagnes: 0, en_attente: 0 }, cagnotte: { saison: "", nom: null, montant: 0 }, attente: null, match: null, dernier: null,
  ...o,
});

describe("l'écran des salles de la main", () => {
  it("montre le match d'abord, puis l'attente, puis la fin pas encore vue, sinon le hall", () => {
    const m = { match: 3 } as MatchDeLaMain;
    expect(ecranDesSallesDeLaMain(etat({ match: m, attente: { mise: 25, numero: 0, depuis: "" } }), new Set())).toEqual({ kind: "match", match: m });
    expect(ecranDesSallesDeLaMain(etat({ attente: { mise: 25, numero: 0, depuis: "" } }), new Set())).toEqual({ kind: "attente", mise: 25 });
    expect(ecranDesSallesDeLaMain(etat({ dernier: m }), new Set())).toEqual({ kind: "fin", match: m });
    expect(ecranDesSallesDeLaMain(etat({ dernier: m }), new Set([3]))).toEqual({ kind: "hall" });
  });

  it("dit les paquets à emporter, leur bourse, et pourquoi une salle est fermée", () => {
    const p = paquetsPourLesSalles(main);
    expect(p.map((x) => [x.numero, x.bourse <= 28, x.refus !== null])).toEqual([[0, true, false], [1, false, false], [2, true, true]]);
    expect(p[0]!.refusMise).toBeNull();
    expect(p[1]!.refusMise).toMatch(/points : 28 au plus/);
    const e = etat();
    expect(raisonDeLaSalle(e, 0, p[1]!)).toBeNull();
    expect(raisonDeLaSalle(e, 25, p[1]!)).toBe(p[1]!.refusMise);
    expect(raisonDeLaSalle(e, 0, p[2]!)).toBe(p[2]!.refus);
    expect(raisonDeLaSalle(e, 25, p[0]!)).toBeNull();
    expect(raisonDeLaSalle(etat({ god: true }), 25, p[0]!)).toMatch(/mode GOD/);
    expect(raisonDeLaSalle(etat({ god: true }), 0, p[0]!)).toBeNull();
    expect(raisonDeLaSalle(etat({ solde: 40 }), 50, p[0]!)).toMatch(/Il te faut 50/);
    expect(raisonDeLaSalle(etat({ jour: { jour: "", joues: 10, au_plus: 10 } }), 25, p[0]!)).toMatch(/reviens demain/);
    // la main fermée : l'essai du titulaire n'a ni mise, ni limite du jour
    expect(raisonDeLaSalle(etat({ ouvert: false, solde: 0 }), 1000, p[0]!)).toBeNull();
    expect(nomDeLaSalle(0)).toBe("Sans mise");
    expect(nomDeLaSalle(1000)).toMatch(/^1.000.statères$/);
    expect(nomDeLaCarte(PAQUET_DE_DEPART[0]!)).not.toBe(PAQUET_DE_DEPART[0]);
  });

  it("remet un rapport du moteur de ton côté, et le rend tel quel au camp 0", () => {
    const d = cartesDuPaquet(PAQUET_DE_DEPART);
    const { manches } = duelEntier({ paquets: [d, d], machines: [ECONOME, ECONOME], graine: 2026 });
    for (const { rapport: r } of manches) {
      expect(rapportDeMonCote(r, 0)).toBe(r);
      const v = rapportDeMonCote(r, 1);
      expect(rapportDeMonCote(v, 1)).toEqual(r);
      expect(v.scores).toEqual([r.scores[1], r.scores[0]]);
      expect(v.vieApres).toEqual([r.vieApres[1], r.vieApres[0]]);
      expect(v.gagnant).toBe(r.gagnant < 0 ? -1 : 1 - r.gagnant);
      expect(v.mouvements.map((x) => x.camp)).toEqual(r.mouvements.map((x) => 1 - x.camp));
    }
    expect(manches.at(-1)!.rapport.fini).not.toBeNull();
  });

  it("dit l'issue d'un match en mots, sans argent dans la salle sans mise", () => {
    expect(issueDuMatch({ verdict: 1, fin: "combat", gain: 180, mise: 100, essai: false })).toEqual({ titre: "Gagné", argent: "Tu reçois 180 statères.", raison: null });
    expect(issueDuMatch({ verdict: -1, fin: "temps", gain: 0, mise: 0, essai: false })).toMatchObject({ titre: "Perdu", argent: null, raison: expect.stringMatching(/Temps écoulé/) });
    expect(issueDuMatch({ verdict: 0, fin: "ferme", gain: 25, mise: 25, essai: false }).argent).toMatch(/rendue/);
    expect(issueDuMatch({ verdict: 1, fin: "combat", gain: null, mise: 100, essai: true }).argent).toMatch(/Essai/);
    for (const v of [-1, 0, 1] as const) for (const fin of ["combat", "temps", "quitte", "ferme"] as const) {
      const i = issueDuMatch({ verdict: v, fin, gain: 0, mise: 50, essai: false });
      expect(`${i.titre} ${i.argent ?? ""} ${i.raison ?? ""}`).not.toMatch(/[<>=÷×%]/);
    }
  });
});
