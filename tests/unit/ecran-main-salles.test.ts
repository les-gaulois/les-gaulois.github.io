/**
 * L'écran des salles de « La main de Gaulois » (`src/lib/village/ecran-main-salles.ts`) : l'écran qui va, les paquets
 * qu'on emporte et leur deck, la raison d'une salle fermée (toujours dite), le paquet tiré au sort d'un match misé, le
 * rapport remis de ton côté, l'issue en mots.
 */
import { describe, expect, it } from "vitest";
import { ECONOME, PAQUET_DE_DEPART, cartesDuPaquet, duelEntier, hasardDe } from "../../supabase/functions/code-discord/duel/main/index.ts";
import { paquetRiche } from "../../scripts/essai-main-de-gaulois.ts";
import type { EtatDesSallesDeLaMain, MatchDeLaMain } from "../../src/lib/village/contrat-main-salles";
import {
  deckEnMots, ecranDesSallesDeLaMain, issueDuMatch, nomDeLaCarte, nomDeLaSalle, paquetTireEnMots, paquetsPourLesSalles, raisonDeLaSalle,
  rapportDeMonCote,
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

  it("dit les paquets à emporter, et pourquoi une salle est fermée ; plus de bourse en salle misée", () => {
    const p = paquetsPourLesSalles(main);
    expect(p.map((x) => [x.numero, x.cartes.length, x.refus !== null])).toEqual([[0, 20, false], [1, riche.length, false], [2, 20, true]]);
    const e = etat();
    expect(raisonDeLaSalle(e, 0, p[1]!)).toBeNull();
    // un paquet riche entre en salle misée : le sort y choisit le paquet que les deux jouent
    expect(raisonDeLaSalle(e, 25, p[1]!)).toBeNull();
    expect(raisonDeLaSalle(e, 1000, p[1]!)).toBeNull();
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

  it("dit le deck d'un paquet tel qu'il joue, et le paquet que le sort a choisi", () => {
    expect(deckEnMots({ deck: null })).toEqual({ joue: ["Sans doctrine", "sans chef", "sans fétiche", "sans réserve"], parDefaut: true });
    const d = deckEnMots({ deck: { doctrine: 1, chef: 3, fetiche: PAQUET_DE_DEPART[2]!, reserve: ["a", "b"] } });
    expect(d.parDefaut).toBe(false);
    expect(d.joue).toEqual(["Doctrine Pirate", "chef Contre-espion", `fétiche ${nomDeLaCarte(PAQUET_DE_DEPART[2]!)}`, "réserve de 2 cartes"]);
    const m = (paquet_tire: MatchDeLaMain["paquet_tire"], nom: string | null = "Brennos", essai = false) =>
      ({ paquet_tire, essai, adversaire: nom === null ? null : { nom }, moi: { paquet: riche } }) as unknown as MatchDeLaMain;
    expect(paquetTireEnMots(m(null))).toBeNull();
    expect(paquetTireEnMots(m(undefined))).toBeNull();
    expect(paquetTireEnMots(m("moi"))).toBe(`Le sort a choisi ton paquet : vous jouez tous les deux ses ${riche.length} cartes, avec ton deck.`);
    expect(paquetTireEnMots(m("autre"))).toBe(`Le sort a choisi le paquet de Brennos : vous jouez tous les deux ses ${riche.length} cartes, avec son deck.`);
    expect(paquetTireEnMots(m("autre", null))).toMatch(/^Le sort a choisi le paquet d'en face/);
    expect(paquetTireEnMots(m("autre", "Ambiorix"))).toMatch(/^Le sort a choisi le paquet d'Ambiorix :/);
    // un essai : la machine joue son paquet sans deck
    expect(paquetTireEnMots(m("autre", null, true))).toBe(`Le sort a choisi le paquet de la machine : vous jouez tous les deux ses ${riche.length} cartes, sans deck.`);
    expect(paquetTireEnMots(m("moi", null, true))).toMatch(/avec ton deck\.$/);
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
