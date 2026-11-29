import { describe, expect, it } from "vitest";
import {
  CARTES_DE_LA_MAIN,
  FAMILLES,
  JOUEUR,
  MOTS,
  PAQUET_DE_DEPART,
  PAQUET_MIN,
  bonusDe,
  nouveauDuel,
  cartesDuPaquet,
  refusDeLaPose,
  refusDuPaquet,
  scoreDe,
  GLOUTON,
} from "../../supabase/functions/code-discord/duel/main/index";
import {
  COULEURS_DES_FAMILLES,
  NOMS_DES_EFFETS,
  combinaisonsDeLaMain,
  enFois,
  famillesEnJeu,
  ficheDeLaMain,
  masqueDesPlaces,
  nomDeLaFamille,
  refusDeLAjout,
  sansPoint,
  texteDuBonus,
  texteDuCompagnon,
  usureDe,
} from "../../src/lib/village/ecran-main";

describe("écran de la main de Gaulois : les cartes en mots", () => {
  it("chaque carte du catalogue a sa fiche : force 10 (11 pour un navire de guerre), un rôle, ses effets nommés", () => {
    for (const c of CARTES_DE_LA_MAIN) {
      const f = ficheDeLaMain(c.id);
      expect(f, c.id).not.toBeNull();
      expect(f!.force).toBe(10 + c.k[MOTS.indexOf("lourd")]!);
      expect(f!.role.length).toBeGreaterThan(0);
      expect(f!.nom.length).toBeGreaterThan(0);
      for (const e of f!.effets) {
        expect(e.nom).toBe(NOMS_DES_EFFETS[e.mot]);
        expect(e.texte).toMatch(/\.$/);
      }
      // Chaque mot-clé de la carte (chiffre au-dessus de 0) est écrit, et un seul fois.
      const mots = MOTS.filter((_, i) => c.k[i]! > 0);
      expect(new Set(f!.effets.map((e) => e.mot))).toEqual(new Set(mots));
      expect(f!.famille).toBe(c.fam);
      if (c.fam >= 0) expect(f!.nomDeFamille).toBe(nomDeLaFamille(c.fam));
    }
    expect(ficheDeLaMain("pas-un-objet")).toBeNull();
  });

  it("le bonus de chaque famille redit celui de la maquette v21 validée", () => {
    const v21: Record<string, string> = {
      forge: "Tes attaques ont 1 de force en plus.",
      mer: "Ton ravitaillement rend 1 de plus.",
      cuisine: "Ton ravitaillement rend 1 de plus.",
      armee: "L'armée complète compte fois 5.",
      neige: "L'usure te coûte 1 de moins.",
      bronze: "Ta défense arrête 2 de plus.",
      fer: "Ta défense arrête 1 de plus.",
      fete: "3 de territoire en plus, et autant de plus au maximum.",
      plumes: "Chaque transport donne 1 de force de plus.",
      fanfare: "Une manche gagnée donne 1 de force en plus à la suivante.",
      sauvage: "1 de force en plus quand tu as moins de territoire que l'autre.",
      or: "Les alliances comptent fois 2.",
      introuvable: "3 de territoire en plus, et autant de plus au maximum.",
      vache: "Ton ravitaillement rend 1 de plus.",
      atomique: "L'usure te coûte 1 de moins, et 2 de plus à l'autre.",
      fusee: "Ta pose suivante a 5 de force en plus, une fois par duel.",
    };
    FAMILLES.forEach((f, i) => expect(texteDuBonus(bonusDe(i)), f.id).toBe(v21[f.id]));
  });

  it("écrit les multiplicateurs en mots", () => {
    expect(enFois(100)).toBe("1");
    expect(enFois(150)).toBe("1,5");
    expect(enFois(105)).toBe("1,05");
    expect(enFois(110)).toBe("1,1");
    expect(enFois(500)).toBe("5");
    expect(sansPoint("6 places au plus cette manche.")).toBe("6 places au plus");
  });
});

describe("écran de la main de Gaulois : la main", () => {
  const duel = (graine: number) => nouveauDuel({ paquets: [cartesDuPaquet(PAQUET_DE_DEPART), cartesDuPaquet(PAQUET_DE_DEPART)], machines: [JOUEUR, GLOUTON], graine });

  it("propose des poses permises, au score que le moteur leur donne, sans pose sans combinaison", () => {
    let vues = 0;
    for (let g = 1; g < 60; g++) {
      const G = duel(g * 7919);
      const [c, a] = G.camps;
      const idees = combinaisonsDeLaMain(c, a, 6);
      for (const x of idees) {
        const m = masqueDesPlaces(c.main, x.places);
        expect(m).toBeGreaterThan(0);
        expect(refusDeLaPose(c, m)).toBeNull();
        const [score, k] = scoreDe(x.places.map((p) => c.paquet[p]!), c, a);
        expect(score).toBe(x.score);
        expect(k).toBeGreaterThan(0);
        vues++;
      }
      // La première est la meilleure.
      for (let i = 1; i < idees.length; i++) expect(idees[i - 1]!.score).toBeGreaterThanOrEqual(idees[i]!.score);
      expect(combinaisonsDeLaMain(c, a, 2).length).toBeLessThanOrEqual(2);
    }
    expect(vues).toBeGreaterThan(0);
  });

  it("le masque d'une pose suit l'ordre de la main ; une place hors de la main ou en double est refusée", () => {
    expect(masqueDesPlaces([4, 9, 2], [2, 4])).toBe(0b101);
    expect(masqueDesPlaces([4, 9, 2], [7])).toBe(-1);
    expect(masqueDesPlaces([4, 9, 2], [9, 9])).toBe(-1);
  });

  it("range la main par famille d'au moins deux pièces, une couleur chacune", () => {
    const deux = CARTES_DE_LA_MAIN.filter((c) => c.fam === 0).slice(0, 3).map((c) => c.id);
    const une = CARTES_DE_LA_MAIN.find((c) => c.fam === 1)!.id;
    const f = famillesEnJeu([...deux, une, deux[0]!]);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ fam: 0, n: 4, couleur: COULEURS_DES_FAMILLES[0], prete: true });
    expect(famillesEnJeu([deux[0]!, une])).toEqual([]);
  });

  it("compte l'usure de la manche avec les familles", () => {
    expect(usureDe(11, { pan: -1 }, { pan: -1 })).toBe(0);
    expect(usureDe(12, { pan: -1 }, { pan: -1 })).toBe(8);
    expect(usureDe(13, { pan: -1 }, { pan: -1 })).toBe(16);
    const neige = FAMILLES.findIndex((f) => f.id === "neige"), atomique = FAMILLES.findIndex((f) => f.id === "atomique");
    expect(usureDe(12, { pan: neige }, { pan: atomique })).toBe(8 - 1 + 2);
  });

  it("un paquet court accepte un ajout permis et refuse une seconde copie", () => {
    const rare = CARTES_DE_LA_MAIN.find((c) => c.rar === 1)!.id;
    expect(refusDeLAjout([rare], refusDuPaquet, PAQUET_MIN)).toBeNull();
    expect(refusDeLAjout([rare, rare], refusDuPaquet, PAQUET_MIN)).toBe("Une carte va une seule fois.");
    const base = CARTES_DE_LA_MAIN.find((c) => c.rar === 0)!.id;
    expect(refusDeLAjout([base, base, base], refusDuPaquet, PAQUET_MIN)).toBeNull();
    expect(refusDeLAjout([base, base, base, base], refusDuPaquet, PAQUET_MIN)).toMatch(/3 fois au plus/);
    const quatre = CARTES_DE_LA_MAIN.filter((c) => c.rare).slice(0, 4).map((c) => c.id);
    expect(refusDeLAjout(quatre, refusDuPaquet, PAQUET_MIN)).toMatch(/3 cartes légendaires/);
  });
});

describe("écran de la main de Gaulois : le familier inconnu", () => {
  it("le bonus d'un familier connu se dit ; un familier inconnu du moteur ne fait pas tomber l'écran (29 novembre 2026)", () => {
    expect(texteDuCompagnon(0, 0)).toMatch(/territoire/);
    expect(texteDuCompagnon(4, 4)).toMatch(/chance/);
    expect(texteDuCompagnon(-1, 0)).toBeNull();
    expect(texteDuCompagnon(5, 0)).toBeNull();
    expect(texteDuCompagnon(3, 5)).toBeNull();
    expect(texteDuCompagnon(3, null)).toBeNull();
    expect(texteDuCompagnon(null, 0)).toBeNull();
  });
});
