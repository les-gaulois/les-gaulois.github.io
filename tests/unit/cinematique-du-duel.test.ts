import { describe, expect, it } from "vitest";
import { COMBINAISONS } from "../../supabase/functions/code-discord/duel/main/regles";
import { BOSS_DE_LA_MAIN } from "../../supabase/functions/code-discord/duel/main/boss";
import { CLE_MODELE, TENUE_DE_DEPART, TENUE_NUE, modeleDuGaulois } from "../../supabase/functions/code-discord/gaulois";
import { SIGNES_FRAPPES } from "../../src/lib/jeu/ecriture";
import { DUREES_DES_PLANS, adversaireDuFilm, emplacementDeLObjet, estUneGrandeCombinaison, faceAFaceAuDebut, partDeLaJauge, plansDeLaManche } from "../../src/lib/village/cinematique-du-duel";

const ARMEE = COMBINAISONS.indexOf("armee");
const BOMBE = COMBINAISONS.indexOf("bombeH");
const ASSAUT3 = COMBINAISONS.indexOf("assaut3");

describe("les cinématiques du duel", () => {
  it("seules l'armée complète et la bombe H sont de grandes combinaisons", () => {
    expect(COMBINAISONS.filter((_, i) => estUneGrandeCombinaison(i))).toEqual(["armee", "bombeH"]);
    expect(estUneGrandeCombinaison(undefined)).toBe(false);
    expect(estUneGrandeCombinaison(COMBINAISONS.length)).toBe(false);
  });

  it("le face-à-face ne se joue qu'au début d'un duel neuf", () => {
    expect(faceAFaceAuDebut(0, false)).toBe(true);
    expect(faceAFaceAuDebut(1, false)).toBe(false);
    expect(faceAFaceAuDebut(0, true)).toBe(false);
  });

  it("une manche ordinaire ne joue rien", () => {
    expect(plansDeLaManche({ combinaisons: [ASSAUT3, 0], gagnant: 0, fini: false, verdict: null })).toEqual({ combinaison: false, coup: null, victoire: false });
  });

  it("ta grande combinaison joue la combinaison, et le coup si tu gagnes la manche", () => {
    expect(plansDeLaManche({ combinaisons: [ARMEE, 0], gagnant: 0, fini: false, verdict: null })).toEqual({ combinaison: true, coup: 0, victoire: false });
    expect(plansDeLaManche({ combinaisons: [BOMBE, ARMEE], gagnant: 1, fini: false, verdict: null })).toEqual({ combinaison: true, coup: 1, victoire: false });
    expect(plansDeLaManche({ combinaisons: [ARMEE, 0], gagnant: 1, fini: false, verdict: null }).coup).toBe(null);
  });

  it("la grande combinaison d'en face joue seulement son coup", () => {
    expect(plansDeLaManche({ combinaisons: [0, BOMBE], gagnant: 1, fini: false, verdict: null })).toEqual({ combinaison: false, coup: 1, victoire: false });
  });

  it("le coup qui finit le duel se joue toujours, et la victoire si tu gagnes", () => {
    expect(plansDeLaManche({ combinaisons: [0, 0], gagnant: 0, fini: true, verdict: 1 })).toEqual({ combinaison: false, coup: 0, victoire: true });
    expect(plansDeLaManche({ combinaisons: [0, 0], gagnant: 1, fini: true, verdict: -1 })).toEqual({ combinaison: false, coup: 1, victoire: false });
    expect(plansDeLaManche({ combinaisons: [0, 0], gagnant: -1, fini: true, verdict: 0 })).toEqual({ combinaison: false, coup: null, victoire: false });
  });

  it("chaque carte du duel retrouve son emplacement dans la garde-robe", () => {
    expect(emplacementDeLObjet("epee-or")).toBe("arme");
    expect(emplacementDeLObjet("champignon-atomique")).toBe("tete");
    expect(emplacementDeLObjet("bottes-de-decontamination")).toBe("pieds");
    expect(emplacementDeLObjet("rien-du-tout")).toBe(null);
  });

  it("la jauge reste entre vide et pleine", () => {
    expect(partDeLaJauge(75, 150)).toBe(0.5);
    expect(partDeLaJauge(-5, 150)).toBe(0);
    expect(partDeLaJauge(200, 150)).toBe(1);
    expect(partDeLaJauge(10, 0)).toBe(0);
  });

  it("les plans gardent les durées de la maquette validée", () => {
    expect(DUREES_DES_PLANS).toEqual({ ouverture: 2300, combinaison: 2100, coup: 3200, victoire: 2600 });
  });
});

describe("l'adversaire de la cinématique", () => {
  // Une tenue quelconque tient lieu de celle de la machine (TENUE_DE_LA_MACHINE est dans un composant de l'écran).
  const MACHINE = { ...TENUE_DE_DEPART, arme: "hache" };

  it("contre la machine, rien ne change : « LA MACHINE » et sa tenue", () => {
    expect(adversaireDuFilm(null, MACHINE)).toEqual({ nom: "LA MACHINE", sujet: "Le Gaulois de la machine", tenue: MACHINE });
  });

  it("contre chaque boss du jour : son Gaulois unique seul et son titre", () => {
    expect(BOSS_DE_LA_MAIN).toHaveLength(11);
    for (const b of BOSS_DE_LA_MAIN) {
      const a = adversaireDuFilm({ id: b.id, titre: b.titre }, MACHINE);
      expect(modeleDuGaulois(a.tenue)?.id).toBe(b.id);
      expect(a.tenue).toEqual({ ...TENUE_NUE, [CLE_MODELE]: b.id });
      expect(a.nom).toBe(b.titre.toUpperCase());
      expect(a.sujet).toBe(b.titre);
      // Chaque signe du nom se trace dans l'écriture frappée de la cinématique.
      expect([...a.nom].filter((ch) => ch !== " " && !SIGNES_FRAPPES.has(ch))).toEqual([]);
    }
    expect(adversaireDuFilm({ id: "ovni", titre: "Le Visiteur des étoiles" }, MACHINE).nom).toBe("LE VISITEUR DES ÉTOILES");
  });

  it("un boss au corps inconnu ou sans titre se montre comme la machine", () => {
    const machine = adversaireDuFilm(null, MACHINE);
    expect(adversaireDuFilm({ id: "rien-du-tout", titre: "Le Dragon rouge" }, MACHINE)).toEqual(machine);
    expect(adversaireDuFilm({ id: "dragon", titre: "  " }, MACHINE)).toEqual(machine);
  });
});
