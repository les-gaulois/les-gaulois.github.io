import { describe, expect, it } from "vitest";
import {
  ARMEES,
  BLOCUS,
  CARTES_DE_LA_MAIN,
  CHEFS,
  CORSAIRE,
  DEFENSES,
  DIVIN,
  DOCTRINES,
  ECONOME,
  FAMILLES,
  GENRES_EN_BREF,
  JOUEUR,
  MINES,
  MIRV,
  MOTS,
  NOMS_DES_GENRES,
  NOMS_DES_SORTES,
  PAQUET_DE_DEPART,
  PAQUET_MIN,
  PIEGE,
  REGLES,
  SILO,
  SORTES_EN_BREF,
  V3,
  bonusDe,
  duelEntier,
  enFois as enFoisDuMoteur,
  hasardDe,
  nouveauDuel,
  cartesDuPaquet,
  refusDeLaPose,
  refusDuPaquet,
  scoreDe,
  GLOUTON,
  type Piege,
} from "../../supabase/functions/code-discord/duel/main/index";
import { graineEparpillee, paquetRiche } from "../../scripts/essai-main-de-gaulois";
import {
  CAUSES,
  COULEURS_DES_FAMILLES,
  NOMS_DES_EFFETS,
  annonceDuPiege,
  combinaisonsDeLaMain,
  enFois,
  famillesEnJeu,
  ficheDeLaMain,
  masqueDesPlaces,
  nomDeLaFamille,
  piegesArmesEnMots,
  refusDeLAjout,
  reglesDuDeck,
  sansPoint,
  texteDuBonus,
  texteDuCompagnon,
  usureDe,
} from "../../src/lib/village/ecran-main";

describe("écran de la main de Gaulois : les cartes en mots", () => {
  it("chaque carte du catalogue a sa fiche : force 10 (35 pour une ultra rare), son emplacement, son effet, plus de mots-clés", () => {
    for (const c of CARTES_DE_LA_MAIN) {
      const f = ficheDeLaMain(c.id);
      expect(f, c.id).not.toBeNull();
      expect(f!.force).toBe(c.rar >= 5 ? 35 : 10);
      expect(f!.role).toBe(["Arme", "Tête", "Haut", "Pieds", "Bas"][c.slot]);
      expect(f!.roleTexte).toMatch(c.effet === PIEGE ? /^Piège( armé| qui défend)? : / : /fois [0-9]/i);
      // Version 3 : en bref, le nom court du piège ou du genre de bonus ; « Fois … » pour un bonus classique.
      expect(f!.effetBref).toBe(c.effet === PIEGE ? SORTES_EN_BREF[c.sorte] : c.genre ? GENRES_EN_BREF[c.genre] : `Fois ${enFoisDuMoteur(REGLES.foisToujours[c.rar]!)}`);
      expect(f!.fetiche).toBe(false);
      expect(f!.effets).toEqual([]);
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

  it("ne donne plus de bonus aux familles (version 2 des règles)", () => {
    FAMILLES.forEach((f, i) => expect(texteDuBonus(bonusDe(i)), f.id).toBe(""));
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

  it("compte l'usure de la manche", () => {
    expect(usureDe(11, { pan: -1 }, { pan: -1 })).toBe(0);
    expect(usureDe(12, { pan: -1 }, { pan: -1 })).toBe(8);
    expect(usureDe(13, { pan: -1 }, { pan: -1 })).toBe(16);
    // les familles ne changent plus l'usure (version 2)
    const neige = FAMILLES.findIndex((f) => f.id === "neige"), atomique = FAMILLES.findIndex((f) => f.id === "atomique");
    expect(usureDe(12, { pan: neige }, { pan: atomique })).toBe(8);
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

describe("écran de la main de Gaulois : la version 3", () => {
  it("chaque carte écrit le nom de son piège ou de son genre, puis son effet sans ce nom ni « Piège : »", () => {
    let pieges = 0, genres = 0, classiques = 0;
    for (const c of CARTES_DE_LA_MAIN) {
      const f = ficheDeLaMain(c.id)!;
      const t = f.texteDeLaCarte;
      expect(t.charAt(0), c.id).toBe(t.charAt(0).toUpperCase());
      expect(t).not.toMatch(/undefined|^Piège/);
      if (c.effet === PIEGE) {
        pieges++;
        expect(f.nomDeLEffet).toBe(NOMS_DES_SORTES[c.sorte]);
        expect(t).toMatch(ARMEES.includes(c.sorte) ? /^Armé : / : DEFENSES.includes(c.sorte) ? /^Défend : / : /^[A-ZÉ]/);
      } else if (c.genre) {
        genres++;
        expect(f.nomDeLEffet).toBe(NOMS_DES_GENRES[c.genre]);
        expect(t.startsWith(`${f.nomDeLEffet} : `)).toBe(false);
        expect(f.roleTexte).toContain(`${f.nomDeLEffet} : `);
      } else {
        classiques++;
        expect(f.nomDeLEffet).toBeNull();
        expect(t).toBe(f.roleTexte);
      }
    }
    expect(pieges * genres * classiques).toBeGreaterThan(0);
  });

  it("la fétiche compte une rareté au-dessus sur sa carte, sans changer la fiche de la carte ordinaire ; un piège ne l'est jamais", () => {
    const classique = CARTES_DE_LA_MAIN.find((c) => c.effet !== PIEGE && !c.genre && c.rar < DIVIN)!;
    const f = ficheDeLaMain(classique.id, true)!;
    expect(f.fetiche).toBe(true);
    expect(f.texteDeLaCarte).toMatch(/^Fétiche : une rareté au-dessus\. Le score compte fois/);
    expect(f.effetBref).toBe(`Fois ${enFoisDuMoteur(REGLES.foisToujours[classique.rar + 1]!)}`);
    // La fiche ordinaire reste la même, avant comme après.
    const o = ficheDeLaMain(classique.id)!;
    expect(o.fetiche).toBe(false);
    expect(o.effetBref).toBe(`Fois ${enFoisDuMoteur(REGLES.foisToujours[classique.rar]!)}`);
    expect(ficheDeLaMain(classique.id, true)).toBe(f);
    // Un genre : la fétiche le dit d'abord, puis le texte sans le nom.
    const genre = CARTES_DE_LA_MAIN.find((c) => c.effet !== PIEGE && c.genre && c.rar < DIVIN)!;
    const g = ficheDeLaMain(genre.id, true)!;
    expect(g.texteDeLaCarte.startsWith("Fétiche : une rareté au-dessus. ")).toBe(true);
    expect(g.texteDeLaCarte).not.toContain(`${g.nomDeLEffet} : `);
    expect(g.texteDeLaCarte.charAt(32)).toBe(g.texteDeLaCarte.charAt(32).toUpperCase());
    // Un piège : rien ne change.
    const piege = CARTES_DE_LA_MAIN.find((c) => c.effet === PIEGE)!;
    expect(ficheDeLaMain(piege.id, true)).toEqual(ficheDeLaMain(piege.id));
    expect(ficheDeLaMain("pas-un-objet", true)).toBeNull();
  });

  it("annonce chaque piège avec ce qu'il a fait, de ton côté, sans dire la sorte d'un piège armé d'en face", () => {
    const pg = (x: Partial<Piege>): Piege => ({ camp: 0, k: 0, carte: 1, fois: 150, sorte: CORSAIRE, issue: "prend", apres: [10, 10], ...x });
    expect(annonceDuPiege(pg({}))).toEqual({ lignes: [{ t: "TON PIÈGE : CORSAIRE", ton: "violet" }, { t: "TU VOLES FOIS 1,5", ton: "creme" }], fort: true, pirates: true });
    expect(annonceDuPiege(pg({ camp: 1 })).lignes.map((l) => l.t)).toEqual(["PIÈGE EN FACE : CORSAIRE", "ON TE VOLE FOIS 1,5"]);
    expect(annonceDuPiege(pg({ camp: 1, sorte: SILO, issue: "arme" })).lignes.map((l) => l.t)).toEqual(["PIÈGE EN FACE", "UN PIÈGE ARMÉ ATTEND"]);
    expect(annonceDuPiege(pg({ sorte: MINES, issue: "arme" })).lignes.map((l) => l.t)).toEqual(["TON PIÈGE : CHAMP DE MINES", "IL RESTE ARMÉ SUR LA PLANCHE"]);
    expect(annonceDuPiege(pg({ camp: 1, sorte: SILO, issue: "explose" })).lignes[1]!.t).toBe(`TU PERDS ${V3.silo} DE TERRITOIRE`);
    expect(annonceDuPiege(pg({ issue: "sam" })).lignes[1]!.t).toBe("SON SAM L'ARRÊTE ET TE LE RENVOIE");
    expect(annonceDuPiege(pg({ camp: 1, k: -1, renvoi: true })).lignes.map((l) => l.t)).toEqual(["SON SAM RENVOIE : CORSAIRE", "ON TE VOLE FOIS 1,5"]);
    expect(annonceDuPiege(pg({ issue: "leurre" })).lignes[1]!.t).toBe("SON LEURRE : TON PIÈGE RATE");
    expect(annonceDuPiege(pg({ camp: 1, issue: "bouclier" })).lignes[1]!.t).toBe("TON BOUCLIER L'ARRÊTE");
    expect(annonceDuPiege(pg({ issue: "vide", carte: -1 })).lignes[1]!.t).toBe("RIEN À PRENDRE");
    expect(annonceDuPiege(pg({ camp: 1, k: -1, sorte: -2, issue: "gel", chef: true })).lignes.map((l) => l.t)).toEqual(["SON CHEF : GRAND GEL", "TES MULTIPLICATEURS À MOITIÉ"]);
    expect(annonceDuPiege(pg({ k: -1, chef: true })).lignes.map((l) => l.t)).toEqual(["TON CHEF", "RAYON : TU VOLES FOIS 1,5"]);
    expect(annonceDuPiege(pg({ sorte: BLOCUS, carte: -1, fois: 100 })).lignes[1]!.t).toBe("PAS DE DÉFAUSSE POUR LUI");
    expect(annonceDuPiege(pg({ sorte: MIRV, carte2: 2, fois2: 120 })).lignes[1]!.t).toBe("TU VOLES FOIS 1,5 ET FOIS 1,2");
    expect(annonceDuPiege(pg({ sorte: MIRV, carte2: -1, fois2: 100 })).lignes[1]!.t).toBe("TU VOLES FOIS 1,5");
    // Une partie commencée avant la version 3 : ni sorte ni issue, le piège a volé.
    expect(annonceDuPiege({ camp: 0, k: 1, carte: 0, fois: 200 }).lignes.map((l) => l.t)).toEqual(["TON PIÈGE", "TU VOLES FOIS 2"]);
  });

  it("dit tous les pièges et tous les mouvements des vrais duels du moteur, en capitales, sans trou", () => {
    const vus = new Set<string>();
    for (let g = 1; g <= 40; g++) {
      const h = hasardDe(graineEparpillee(g));
      const { manches } = duelEntier({
        paquets: [paquetRiche(h), paquetRiche(h)], machines: [ECONOME, ECONOME], graine: graineEparpillee(g + 1000),
        doctrines: [g % DOCTRINES.length, (g * 3) % DOCTRINES.length], chefs: [1 + (g % (CHEFS.length - 1)), 1 + ((g * 5) % (CHEFS.length - 1))],
      });
      for (const { rapport: r } of manches) {
        for (const p of r.pieges) {
          vus.add(p.issue);
          const a = annonceDuPiege(p);
          expect(a.lignes).toHaveLength(2);
          for (const l of a.lignes) {
            expect(l.t.length).toBeGreaterThan(0);
            expect(l.t).toBe(l.t.toUpperCase());
            expect(l.t).not.toMatch(/undefined|NaN/);
          }
          // Un piège armé d'en face garde sa sorte cachée.
          if (p.camp === 1 && p.issue === "arme") expect(a.lignes[0]!.t).toBe("PIÈGE EN FACE");
        }
        for (const m of r.mouvements) expect(CAUSES[m.cause], m.cause).toBeDefined();
      }
    }
    expect(vus.size).toBeGreaterThan(3);
  });

  it("dit les pièges armés sous la carte : leurs noms pour les tiens, leur nombre pour ceux d'en face", () => {
    expect(piegesArmesEnMots([], true)).toBeNull();
    expect(piegesArmesEnMots([{ sorte: MINES }], true)).toBe("MINES ARMÉ");
    expect(piegesArmesEnMots([{ sorte: MINES }, { sorte: SILO }], true)).toBe("MINES ET SILO ARMÉS");
    expect(piegesArmesEnMots([{ sorte: -1 }], false)).toBe("1 PIÈGE ARMÉ");
    expect(piegesArmesEnMots([{ sorte: -1 }, { sorte: -1 }], false)).toBe("2 PIÈGES ARMÉS");
  });

  it("écrit les règles du deck depuis le moteur : 6 pièges et leurs raretés, 10 bonus et leur emplacement, 6 doctrines, 14 chefs", () => {
    const R = reglesDuDeck();
    expect(R.doctrines).toHaveLength(DOCTRINES.length - 1);
    expect(R.chefs).toHaveLength(CHEFS.length - 1);
    expect([R.pieges.length, R.genres.length, R.doctrines.length, R.chefs.length]).toEqual([6, 10, 6, 14]);
    expect(R.pieges.map((x) => x.nom)).toEqual(["Corsaire", "Leurre", "Miroir", "Champ de mines", "Trahison", "Silo à missiles"]);
    expect(R.genres.map((x) => x.precision)).toEqual(["Arme", "Arme", "Tête", "Tête", "Haut", "Haut", "Pieds", "Pieds", "Bas", "Bas"]);
    for (const x of [...R.pieges, ...R.genres, ...R.doctrines, ...R.chefs]) {
      expect(x.nom.length).toBeGreaterThan(0);
      expect(x.texte.length).toBeGreaterThan(0);
      expect(x.texte.charAt(0)).toBe(x.texte.charAt(0).toUpperCase());
      expect(`${x.nom} ${x.texte} ${x.precision}`).not.toMatch(/undefined|NaN/);
    }
    for (const x of R.pieges) expect(x.precision).toMatch(/^(base|commune|peu commune|épique|mystique)(, (base|commune|peu commune|épique|mystique))*$/);
    expect(R.chefs.slice(0, 3).map((x) => x.precision)).toEqual(["Tout Gaulois", "Tout Gaulois", "Tout Gaulois"]);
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
