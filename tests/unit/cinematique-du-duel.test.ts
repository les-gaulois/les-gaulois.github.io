import { describe, expect, it } from "vitest";
import { COMBINAISONS, familierDuDuel } from "../../supabase/functions/code-discord/duel/main/regles";
import { BOSS_DE_LA_MAIN } from "../../supabase/functions/code-discord/duel/main/boss";
import { CLE_MODELE, TENUE_DE_DEPART, TENUE_NUE, modeleDuGaulois } from "../../supabase/functions/code-discord/gaulois";
import { SIGNES_FRAPPES, largeurFrappee } from "../../src/lib/jeu/ecriture";
import {
  DUREES_DES_PLANS, MARGE_AVANT_LA_POSE, TITRE_AU_PLUS, adversaireDuDuel, deVantLeTitre, emplacementDeLObjet, estUneGrandeCombinaison, faceAFaceAuDebut,
  familierDuBoss, nomDuFilm, partDeLaJauge, plansDeLaManche, plansVusDeCote, tientAvantLaPose, titreEnLignes,
} from "../../src/lib/village/cinematique-du-duel";
import { DIT, type DonneesDuFilm } from "../../src/components/village/main/cine/index";
import { SECONDES_DE_REVELATION_DE_LA_MAIN, SECONDES_D_ENTREE_DE_LA_MAIN } from "../../src/lib/village/contrat-main-salles";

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

  it("vu de côté : la combinaison du gagnant d'abord, une seule par manche, et la victoire du vainqueur", () => {
    expect(plansVusDeCote({ combinaisons: [ARMEE, BOMBE], gagnant: 1, fini: false, vainqueur: null })).toEqual({ combinaison: 1, coup: 1, victoire: null });
    expect(plansVusDeCote({ combinaisons: [ARMEE, BOMBE], gagnant: -1, fini: false, vainqueur: null })).toEqual({ combinaison: 0, coup: null, victoire: null });
    expect(plansVusDeCote({ combinaisons: [0, ARMEE], gagnant: 0, fini: false, vainqueur: null })).toEqual({ combinaison: 1, coup: null, victoire: null });
    expect(plansVusDeCote({ combinaisons: [ASSAUT3, 0], gagnant: 0, fini: false, vainqueur: null })).toEqual({ combinaison: null, coup: null, victoire: null });
    expect(plansVusDeCote({ combinaisons: [0, 0], gagnant: 1, fini: true, vainqueur: 1 })).toEqual({ combinaison: null, coup: 1, victoire: 1 });
    expect(plansVusDeCote({ combinaisons: [0, 0], gagnant: -1, fini: true, vainqueur: null })).toEqual({ combinaison: null, coup: null, victoire: null });
  });

  it("dans les salles, un plan ne prend jamais sur les 30 secondes de pose", () => {
    expect(tientAvantLaPose("coup", DUREES_DES_PLANS.coup + MARGE_AVANT_LA_POSE)).toBe(true);
    expect(tientAvantLaPose("coup", DUREES_DES_PLANS.coup + MARGE_AVANT_LA_POSE - 1)).toBe(false);
    expect(tientAvantLaPose("ouverture", -500)).toBe(false);
    expect(tientAvantLaPose("ouverture", Number.NaN)).toBe(false);
    // Avec une seconde de relecture du serveur : la combinaison puis le coup tiennent dans la révélation, le face-à-face dans l'entrée.
    const revelation = SECONDES_DE_REVELATION_DE_LA_MAIN * 1000 - 1000;
    expect(tientAvantLaPose("combinaison", revelation)).toBe(true);
    expect(tientAvantLaPose("coup", revelation - DUREES_DES_PLANS.combinaison - 180)).toBe(true);
    expect(tientAvantLaPose("ouverture", SECONDES_D_ENTREE_DE_LA_MAIN * 1000 - 1000)).toBe(true);
  });

  it("un nom s'écrit en pixels s'il le peut, sinon le repli", () => {
    expect(nomDuFilm("La machine", "L'ADVERSAIRE")).toBe("LA MACHINE");
    expect(nomDuFilm("Jod", "L'ADVERSAIRE")).toBe("JOD");
    expect(nomDuFilm("Gaulois ☃", "L'ADVERSAIRE")).toBe("L'ADVERSAIRE");
    expect(nomDuFilm("   ", "UN GAULOIS")).toBe("UN GAULOIS");
    expect(nomDuFilm(null, "UN GAULOIS")).toBe("UN GAULOIS");
    expect(nomDuFilm("M".repeat(40), "L'ADVERSAIRE")).toBe("L'ADVERSAIRE");
  });

  it("contre la machine, le lecteur d'écran dit toujours « ton Gaulois » ; en regardant, chacun par son nom", () => {
    const d = { nomLui: "LA MACHINE", combinaison: "ARMÉE COMPLÈTE", fois: "FOIS 4", attaquant: 0 } as DonneesDuFilm;
    expect(DIT.ouverture(d)).toBe("Face-à-face : ton Gaulois contre la machine");
    expect(DIT.combinaison(d)).toBe("Ta combinaison : armée complète, fois 4");
    expect(DIT.coup(d)).toBe("Ton Gaulois charge et frappe");
    expect(DIT.coup({ ...d, attaquant: 1 })).toBe("Le Gaulois de la machine charge et frappe");
    expect(DIT.victoire(d)).toBe("Victoire de ton Gaulois");
    const vu = { ...d, nomToi: "JOD", nomLui: "ASTRID", fois: "SCORE 120" };
    expect(DIT.ouverture(vu)).toBe("Face-à-face : jod contre astrid");
    expect(DIT.combinaison(vu)).toBe("La combinaison de jod : armée complète, score 120");
    expect(DIT.coup(vu)).toBe("Le Gaulois de jod charge et frappe");
    expect(DIT.victoire(vu)).toBe("Victoire du Gaulois de jod");
  });
});

describe("l'adversaire du film et de la planche", () => {
  // Une tenue quelconque tient lieu de celle de la machine (TENUE_DE_LA_MACHINE est dans un composant de l'écran).
  const MACHINE = { ...TENUE_DE_DEPART, arme: "hache" };

  it("contre la machine, rien ne change : « LA MACHINE » et sa tenue", () => {
    expect(adversaireDuDuel(null, MACHINE)).toEqual({ nom: "LA MACHINE", carte: "MACHINE", qui: "La machine", de: "de la machine", sujet: "Le Gaulois de la machine", tenue: MACHINE });
  });

  it("contre chaque boss du jour : son Gaulois unique seul et son titre", () => {
    expect(BOSS_DE_LA_MAIN).toHaveLength(11);
    for (const b of BOSS_DE_LA_MAIN) {
      const a = adversaireDuDuel({ id: b.id, titre: b.titre }, MACHINE);
      expect(modeleDuGaulois(a.tenue)?.id).toBe(b.id);
      expect(a.tenue).toEqual({ ...TENUE_NUE, [CLE_MODELE]: b.id });
      expect(a.nom).toBe(b.titre.toUpperCase());
      expect(a.carte).toBe(a.nom);
      expect(a.sujet).toBe(b.titre);
      expect(a.qui).toBe(b.titre);
      // « de » contracté : jamais « de le ».
      expect(a.de).not.toMatch(/^de le /i);
      // Chaque signe du nom se trace dans l'écriture frappée de la cinématique.
      expect([...a.nom].filter((ch) => ch !== " " && !SIGNES_FRAPPES.has(ch))).toEqual([]);
    }
    expect(adversaireDuDuel({ id: "ovni", titre: "Le Visiteur des étoiles" }, MACHINE).nom).toBe("LE VISITEUR DES ÉTOILES");
  });

  it("« de » se contracte devant le titre", () => {
    expect(deVantLeTitre("Le Dragon rouge")).toBe("du Dragon rouge");
    expect(deVantLeTitre("L'Axolotl du lagon")).toBe("de l'Axolotl du lagon");
    expect(deVantLeTitre("La Reine")).toBe("de la Reine");
    expect(deVantLeTitre("Les Jumeaux")).toBe("des Jumeaux");
    expect(deVantLeTitre("Brennos")).toBe("de Brennos");
  });

  it("le familier du boss, seulement si la partie confirme sa famille et sa rareté", () => {
    for (const b of BOSS_DE_LA_MAIN) {
      const cote = familierDuDuel(b.familier)!;
      expect(familierDuBoss({ id: b.id, titre: b.titre, familier: b.familier }, cote)).toBe(b.familier);
      expect(familierDuBoss({ id: b.id, titre: b.titre, familier: b.familier }, [cote[0], cote[1] + 1])).toBe(null);
      expect(familierDuBoss({ id: b.id, titre: b.titre }, cote)).toBe(null);
    }
    expect(familierDuBoss(null, [0, 0])).toBe(null);
    expect(familierDuBoss({ id: "dragon", titre: "Le Dragon rouge", familier: "rien-du-tout" }, [0, 0])).toBe(null);
  });

  it("les titres de la planche : la machine sur une ligne, un long nom de boss sur deux lignes qui tiennent", () => {
    expect(titreEnLignes("LA MACHINE")).toEqual(["LA MACHINE"]);
    expect(titreEnLignes("LA MACHINE GAGNE")).toEqual(["LA MACHINE GAGNE"]);
    expect(titreEnLignes("LE VISITEUR DES ÉTOILES GAGNE")).toEqual(["LE VISITEUR DES", "ÉTOILES GAGNE"]);
    for (const b of BOSS_DE_LA_MAIN) {
      const nom = adversaireDuDuel({ id: b.id, titre: b.titre }, MACHINE).nom;
      for (const titre of [nom, `${nom} GAGNE`]) {
        const lignes = titreEnLignes(titre);
        expect(lignes.length).toBeLessThanOrEqual(2);
        expect(lignes.join(" ")).toBe(titre);
        for (const l of lignes) expect(largeurFrappee(l), l).toBeLessThanOrEqual(TITRE_AU_PLUS);
      }
    }
  });

  it("un boss au corps inconnu ou sans titre se montre comme la machine", () => {
    const machine = adversaireDuDuel(null, MACHINE);
    expect(adversaireDuDuel({ id: "rien-du-tout", titre: "Le Dragon rouge" }, MACHINE)).toEqual(machine);
    expect(adversaireDuDuel({ id: "dragon", titre: "  " }, MACHINE)).toEqual(machine);
  });
});
