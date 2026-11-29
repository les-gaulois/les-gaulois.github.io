import { describe, expect, it } from "vitest";
import { lireLeMatchVuDeCote, lireLesMatchsEnDirect, texteDesPosees } from "../../src/lib/village/contrat-main-direct";

const joueur = (nom: string) => ({ nom, tenue: { peau: "claire" }, banniere: null, vie: 180, vie_max: 200 });
const camp = (nom: string, posees = 0) => ({ ...joueur(nom), familier: null, main: 8 - posees, pioche: 9, defausse: 3, posees, jetees: 1 });
const regard = (camps: unknown[], derniere: unknown = null) => ({
  ok: true,
  maintenant: "2026-11-28T20:00:00Z",
  match: { match: 41, mise: 100, essai: false, manche: 3, ouverte_le: "2026-11-28T19:59:55Z", limite: "2026-11-28T20:00:25Z", fini: false, vainqueur: null, camps, derniere },
});

describe("regarder un match de la main de Gaulois : ce que l'écran accepte", () => {
  it("la liste des matchs en cours", () => {
    const l = lireLesMatchsEnDirect({ ok: true, maintenant: "2026-11-28T20:00:00Z", matchs: [{ match: 41, mise: 0, essai: false, manche: 2, camps: [joueur("A"), joueur("B")] }] });
    expect(l?.matchs).toHaveLength(1);
    // la machine d'un essai : ni nom ni tenue
    const machine = { nom: null, tenue: null, banniere: null, vie: 200, vie_max: 200 };
    expect(lireLesMatchsEnDirect({ ok: true, maintenant: "x", matchs: [{ match: 42, mise: 0, essai: true, manche: 1, camps: [joueur("A"), machine] }] })?.matchs[0]!.camps[1].nom).toBeNull();
    expect(lireLesMatchsEnDirect({ ok: true, maintenant: "x", matchs: [{ match: 41, mise: 0, essai: false, manche: 2, camps: [joueur("A")] }] })).toBeNull();
    expect(lireLesMatchsEnDirect({ ok: false })).toBeNull();
  });

  it("un match vu de côté, sa dernière manche révélée, ou plus de match", () => {
    expect(lireLeMatchVuDeCote(regard([camp("A", 3), camp("B")]))?.match?.camps[0].posees).toBe(3);
    const d = { num: 2, cartes: [["epee"], ["casque"]], scores: [40, 20], combinaisons: [0, 0], gagnant: 0, degats: 20, vieAvant: [200, 200], vieApres: [200, 180] };
    expect(lireLeMatchVuDeCote(regard([camp("A"), camp("B")], d))?.match?.derniere?.num).toBe(2);
    expect(lireLeMatchVuDeCote({ ok: true, maintenant: "2026-11-28T20:00:00Z", match: null })?.match).toBeNull();
  });

  it("refuse une réponse qui montrerait une main ou une pose cachée : seulement des nombres", () => {
    expect(lireLeMatchVuDeCote(regard([{ ...camp("A"), main: ["epee", "casque"] }, camp("B")]))).toBeNull();
    expect(lireLeMatchVuDeCote(regard([{ ...camp("A"), posees: ["epee"] }, camp("B")]))).toBeNull();
  });

  it("une pose pas encore révélée se dit en nombre", () => {
    expect(texteDesPosees(0)).toBe("PAS ENCORE POSÉ");
    expect(texteDesPosees(1)).toBe("1 POSÉE");
    expect(texteDesPosees(4, 2)).toBe("4 POSÉES, 2 JETÉES");
  });
});
