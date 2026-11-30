import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { WIN_TIERS } from "../../src/lib/paliers";
import { chiffresDesCartes, lireChiffresDuJoueur, tauxDeVictoire, victoiresEnMots } from "../../src/lib/jeu/chiffres-de-carte";
import { CONTRASTE_DES_BANDES, CORPS_FRAPPE, DESSINS_FRAPPES, SIGNES_CONNUS, SIGNES_FRAPPES, bandesDeLaFrappee, contraste, ecrireFrappe, enCapitales, largeurDuTexte, largeurFrappee, lignesDuTexte, masqueDuTexte, nombreEcrit, signesInconnus, tailleFrappee } from "../../src/lib/jeu/ecriture";
import { GRANDES_ICONES, PETITES_ICONES, grandeIcone, petiteIcone } from "../../src/lib/jeu/icones";
import { logo } from "../../src/lib/jeu/logo";
import { JETONS_DES_PIECES } from "../../src/lib/jeu/palette";
import { NOMS_DES_INSIGNES, PALIERS_DE_VICTOIRES, cheminDesPaliers, insigne, rangDuPalier } from "../../src/lib/jeu/paliers-de-victoires";
import { BORDS_DE_LA_PLAQUE, BORDS_DU_BOUTON, BORDS_DU_RUBAN, HAUTEUR_D_ETIQUETTE, PIECES_EN_NEUF_PARTS, compteur, etiquette } from "../../src/lib/jeu/pieces";
import { COULEURS_D_ECRITURE, fondDeContraste } from "../../src/lib/jeu/dans-la-page";
import { Planche, R, cerne, lireCouleur, rr } from "../../src/lib/jeu/planche";
import type { RecordPersonnel, SerieEnCours } from "../../src/lib/serie-en-cours";
import type { StoredMember } from "../../src/lib/schemas";

// Le kit en pixels de « Mon Gaulois » (src/lib/jeu/, 21 novembre 2026) : la planche, l'écriture, les pièces, les icônes, les
// quatorze insignes et les chiffres de « Ma carte ».

describe("la planche du kit", () => {
  it("lit les couleurs du kit, et refuse une couleur illisible", () => {
    expect(lireCouleur("#ffd84a")).toEqual([255, 216, 74, 1]);
    expect(lireCouleur("#fff")).toEqual([255, 255, 255, 1]);
    expect(lireCouleur("rgba(4,7,22,.75)")).toEqual([4, 7, 22, 0.75]);
    expect(lireCouleur("hsl(200 88% 72%)")[3]).toBe(1);
    expect(() => lireCouleur("bleu")).toThrow();
  });

  it("peint comme une toile : un plein remplace, une couleur transparente se pose par-dessus", () => {
    const p = new Planche(4, 4);
    R(p, 0, 0, 4, 4, "#000000");
    R(p, 1, 1, 1, 1, "rgba(255,255,255,.5)");
    expect(p.couleur(1, 1)?.[0]).toBeGreaterThan(120);
    expect(p.couleur(1, 1)?.[0]).toBeLessThan(135);
    p.clearRect(0, 0, 1, 1);
    expect(p.couleur(0, 0)).toBeNull();
  });

  it("taille les coins en marches et pose le cerne d'encre autour du dessin", () => {
    const p = new Planche(10, 10);
    rr(p, 1, 1, 8, 8, 2, "#ffd84a");
    expect(p.pleine(1, 1)).toBe(false);
    expect(p.pleine(3, 1)).toBe(true);
    cerne(p);
    expect(p.couleur(3, 0)?.slice(0, 3)).toEqual([7, 11, 31]);
  });
});

describe("l'écriture en pixels", () => {
  it("écrit tout ce que montre le cadre du jeu, accents compris, sans signe inconnu", () => {
    const mots = ["Ma carte", "Vestiaire", "Pass", "Forge", "Boutique", "Boosters", "Vitrine", "Loterie", "Mes chiffres", "Victoires", "Points au clan", "Série", "Utilité", "Niveau", "Habiller", "Prestige 1", "Sans prestige", "Légende", "Record 9", "Palier 12", "12 480", "137 / 200", "Nouveau", "+90", "Ce soir", "Demain", "5 jours"];
    for (const m of mots) expect(signesInconnus(enCapitales(m)), m).toEqual([]);
    expect(enCapitales("« Œuvre » d’or")).toBe('"OEUVRE" D\'OR');
  });

  it("mesure un texte en cases : une case entre deux signes", () => {
    expect(largeurDuTexte("A")).toBe(5);
    expect(largeurDuTexte("AB")).toBe(11);
    expect(largeurDuTexte("I")).toBe(3);
    const m = masqueDuTexte("MA CARTE");
    expect(m.width).toBe(largeurDuTexte("MA CARTE"));
    expect(m.height).toBe(8);
  });

  it("coupe en lignes sans couper un mot, et écrit les nombres à la française", () => {
    expect(lignesDuTexte("LE CASQUE DE BRONZE", 60)).toEqual(["LE CASQUE", "DE BRONZE"]);
    expect(nombreEcrit(12480)).toBe("12 480");
    expect(nombreEcrit(3000)).toBe("3 000");
    expect(nombreEcrit(42)).toBe("42");
  });
});

describe("la frappée, l'écriture du cadre du jeu (29 novembre 2026)", () => {
  it("sait tracer tous les signes des petites capitales", () => {
    expect([...SIGNES_CONNUS].filter((ch) => !SIGNES_FRAPPES.has(ch))).toEqual([]);
  });

  it("dessine chaque signe sur 10 rangées de même largeur, sans colonne vide au bord, accents dans la hauteur", () => {
    for (const [ch, g] of DESSINS_FRAPPES) {
      expect(g.lignes, ch).toHaveLength(CORPS_FRAPPE);
      for (const l of g.lignes) expect(l, ch).toHaveLength(g.largeur);
      if (g.sous) expect(g.sous, ch).toHaveLength(g.largeur);
      if (ch === " ") continue;
      const colonne = (i: number): boolean => g.lignes.some((l) => l[i] === "#") || g.sous?.[i] === "#";
      expect(colonne(0) && colonne(g.largeur - 1), `« ${ch} » a une colonne vide au bord`).toBe(true);
    }
  });

  it("garde chaque lettre courante à la hauteur des autres, sur la première et la dernière rangée", () => {
    for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ÉÈÀÇ") {
      const g = DESSINS_FRAPPES.get(ch)!;
      expect(g.lignes[0]!.includes("#"), ch).toBe(true);
      expect(g.lignes[CORPS_FRAPPE - 1]!.includes("#"), ch).toBe(true);
    }
  });

  it("ne confond pas le A et le R, ni le S et le 5", () => {
    const ecart = (a: string, b: string): number => {
      const [x, y] = [DESSINS_FRAPPES.get(a)!, DESSINS_FRAPPES.get(b)!];
      return x.lignes.reduce((n, l, r) => n + [...l].filter((c, i) => c !== y.lignes[r]![i]).length, 0);
    };
    expect(ecart("A", "R")).toBeGreaterThanOrEqual(5);
    expect(ecart("S", "5")).toBeGreaterThanOrEqual(4);
  });

  it("tient VESTIAIRE entre les bords d'une tuile du hall (66 cases, bords de 5), et mesure sa planche comme `tailleFrappee`", () => {
    expect(largeurFrappee("VESTIAIRE")).toBeLessThanOrEqual(66 - 2 * 5);
    for (const relief of ["plat", "ombre", "cerne"] as const) {
      const p = ecrireFrappe("MA CARTE", "#f6f1e3", relief);
      expect({ largeur: p.width, hauteur: p.height }).toEqual(tailleFrappee("MA CARTE", relief));
    }
    expect(tailleFrappee("A", "cerne")).toEqual({ largeur: 7, hauteur: 14 });
  });

  it("frappe en bandes, de la plus claire en haut à la plus sombre en bas, avec un éclat au coin", () => {
    const bandes = bandesDeLaFrappee("#ffd84a");
    const lum = (c: string): number => lireCouleur(c).slice(0, 3).reduce((s, x) => s + x, 0);
    for (let i = 1; i < bandes.length; i++) expect(lum(bandes[i - 1]!), `bande ${i}`).toBeGreaterThanOrEqual(lum(bandes[i]!));
    expect(bandesDeLaFrappee("#2b3140")[3]).toBe("#2b3140");
    const p = ecrireFrappe("H", "#ffd84a");
    expect(p.couleur(0, 0)?.slice(0, 3)).toEqual(lireCouleur(bandes[0]).slice(0, 3));
    expect(p.couleur(1, 9)?.slice(0, 3)).toEqual(lireCouleur(bandes[4]).slice(0, 3));
    expect(p.pleine(2, 0)).toBe(false);
  });

  it("garde chaque bande lisible sur son fond : l'AA, ou le contraste de la couleur seule s'il est plus faible", () => {
    for (const couleur of Object.keys(COULEURS_D_ECRITURE) as (keyof typeof COULEURS_D_ECRITURE)[]) {
      for (const theme of ["clair", "sombre"] as const) {
        const fond = fondDeContraste(couleur, theme);
        if (!fond) continue;
        const c = COULEURS_D_ECRITURE[couleur];
        const coul = typeof c === "string" ? c : c[theme];
        const vise = Math.min(CONTRASTE_DES_BANDES, contraste(coul, fond)) - 0.01;
        for (const b of bandesDeLaFrappee(coul, fond)) expect(contraste(b, fond), `${couleur} ${theme} ${b}`).toBeGreaterThanOrEqual(vise);
      }
    }
  });

  it("pose le cerne d'encre tout autour et son ombre une case plus bas", () => {
    const p = ecrireFrappe("I", "#f6f1e3", "cerne");
    expect(p.couleur(0, 0)?.slice(0, 3)).toEqual([7, 11, 31]);
    expect(p.couleur(1, 1)?.slice(0, 3)).not.toEqual([7, 11, 31]);
    expect(p.couleur(1, 12)?.[3]).toBeLessThan(1);
    expect(p.pleine(1, 12)).toBe(true);
  });
});

describe("les pièces et les icônes", () => {
  it("dessine chaque pièce en neuf parts plus grande que ses bords, dans les deux thèmes", () => {
    for (const piece of PIECES_EN_NEUF_PARTS) {
      for (const theme of ["clair", "sombre"] as const) {
        const p = piece.dessin(JETONS_DES_PIECES[theme]);
        const [haut, droite, bas, gauche] = piece.bords;
        expect(p.width, piece.nom).toBeGreaterThan(gauche + droite);
        expect(p.height, piece.nom).toBeGreaterThan(haut + bas);
      }
    }
    const noms = PIECES_EN_NEUF_PARTS.map((p) => p.nom);
    for (const n of ["panneau", "ecran", "tube", "ruban", "ruban-bleu", "btn-or-repos", "btn-or-survol", "btn-or-enfonce", "btn-bleu-repos", "btn-bleu-survol", "btn-bleu-enfonce"]) expect(noms).toContain(n);
    for (const t of ["or", "bleu", "clair", "rouge"]) for (const e of ["repos", "survol", "enfonce"]) expect(noms).toContain(`plaque-${t}-${e}`);
  });

  it("donne à la feuille les bords des boutons, des plaques et des rubans en bronze et émail", () => {
    const taille = (nom: string): [number, number] => {
      const p = PIECES_EN_NEUF_PARTS.find((x) => x.nom === nom)!.dessin(JETONS_DES_PIECES.clair);
      return [p.width, p.height];
    };
    expect(taille("btn-bleu-repos")).toEqual([28, 23]);
    expect(taille("plaque-bleu-repos")).toEqual([20, 20]);
    expect(taille("ruban")).toEqual([40, 21]);
    const feuille = readFileSync("src/styles/feuilles/16-jeu.css", "utf8").replace(/\r\n/g, "\n");
    const lire = (debut: string): number[] => {
      const i = feuille.indexOf(`\n${debut} {\n`);
      expect(i, debut).toBeGreaterThan(-1);
      const bloc = feuille.slice(i, feuille.indexOf("}", i));
      return ["bt", "br", "bb", "bl"].map((v) => Number(new RegExp(`--${v}: (\\d+);`).exec(bloc)?.[1] ?? NaN));
    };
    expect(lire(".jeu-btn")).toEqual([...BORDS_DU_BOUTON]);
    expect(lire(".jeu-ruban")).toEqual([...BORDS_DU_RUBAN]);
    // La plaque reprend le haut et le bas du bouton, et n'a que ses propres côtés.
    expect([BORDS_DE_LA_PLAQUE[0], BORDS_DE_LA_PLAQUE[2]]).toEqual([BORDS_DU_BOUTON[0], BORDS_DU_BOUTON[2]]);
    const plaque = lire(":is(.jeu-btn-ic, .jeu-tuile).jeu-btn");
    expect([plaque[1], plaque[3]]).toEqual([BORDS_DE_LA_PLAQUE[1], BORDS_DE_LA_PLAQUE[3]]);
  });

  it("un écran du jeu garde le fond de page du thème en son centre", () => {
    const ecran = PIECES_EN_NEUF_PARTS.find((p) => p.nom === "ecran")!;
    expect(ecran.dessin(JETONS_DES_PIECES.clair).couleur(16, 16)?.slice(0, 3)).toEqual([255, 255, 255]);
    expect(ecran.dessin(JETONS_DES_PIECES.sombre).couleur(16, 16)?.slice(0, 3)).toEqual([10, 18, 48]);
  });

  it("dessine les grandes icônes sur 24 cases (48 pour les fines et les parties du corps) et les petites sur 16, sans rien laisser vide", () => {
    for (const nom of GRANDES_ICONES) {
      const p = grandeIcone(nom);
      // Les icônes fines du hall (28 novembre 2026) et les parties du corps du vestiaire (29 novembre 2026) : 48 cases,
      // montrées à la même taille, une case par pixel d'écran.
      const cote = nom.endsWith("-fine") || nom.startsWith("trait-") ? 48 : 24;
      expect([p.width, p.height], nom).toEqual([cote, cote]);
      let pleines = 0;
      for (let y = 0; y < cote; y++) for (let x = 0; x < cote; x++) if (p.pleine(x, y)) pleines++;
      expect(pleines, nom).toBeGreaterThan(cote === 48 ? 400 : 100);
    }
    for (const nom of PETITES_ICONES) expect([petiteIcone(nom).width, petiteIcone(nom).height], nom).toEqual([16, 16]);
    for (const n of ["ma-carte", "vestiaire", "sentier", "forge", "boutique", "pochettes", "vitrine", "loterie", "retour"]) expect(GRANDES_ICONES).toContain(n);
  });

  it("dessine le logo, plus fin et avec son filet tricolore en grand", () => {
    const petit = logo(false);
    const grand = logo(true);
    expect(grand.width).toBeGreaterThan(petit.width * 1.8);
    expect(grand.height).toBeGreaterThan(petit.height * 1.8);
  });

  it("met un mot frappé dans une étiquette d'émail assez large, et un rouleau par chiffre au compteur", () => {
    expect(etiquette("3", "rouge").width).toBe(17);
    expect(etiquette("NOUVEAU", "rouge").width).toBe(largeurFrappee("NOUVEAU") + 12);
    for (const ton of ["rouge", "bleu", "or"] as const) expect(etiquette("PALIER 6", ton).height).toBe(HAUTEUR_D_ETIQUETTE);
    expect(compteur(1925).width).toBe(10 * 4 + 3 - 1);
  });
});

describe("les quatorze paliers de victoires", () => {
  it("sont ceux voulus par le pilote, chacun avec son insigne", () => {
    expect([...PALIERS_DE_VICTOIRES]).toEqual([10, 25, 50, 100, 200, 350, 500, 700, 900, 1000, 1500, 2000, 2500, 3000]);
    expect(NOMS_DES_INSIGNES).toHaveLength(14);
    for (let i = 0; i < 14; i++) expect([insigne(i).width, insigne(i).height]).toEqual([24, 24]);
    expect(() => insigne(14)).toThrow();
  });

  it("l'échelle du site (WIN_TIERS) est l'ancienne, ou celle des insignes, jamais une troisième", () => {
    // Une autre session passe WIN_TIERS aux quatorze paliers : elle doit alors reprendre PALIERS_DE_VICTOIRES.
    const ancienne = [10, 50, 100, 250, 500, 1000, 2500, 5000];
    expect([[...PALIERS_DE_VICTOIRES], ancienne]).toContainEqual([...WIN_TIERS]);
  });

  it("donne le palier atteint, le suivant et la part du chemin", () => {
    expect(rangDuPalier(9)).toBeNull();
    expect(rangDuPalier(10)).toBe(0);
    expect(rangDuPalier(137)).toBe(3);
    expect(cheminDesPaliers(0)).toEqual({ atteint: null, suivant: { rang: 0, seuil: 10 }, part: 0 });
    const c = cheminDesPaliers(137);
    expect(c.atteint).toEqual({ rang: 3, seuil: 100 });
    expect(c.suivant).toEqual({ rang: 4, seuil: 200 });
    expect(c.part).toBeCloseTo(0.37);
    expect(cheminDesPaliers(3500)).toEqual({ atteint: { rang: 13, seuil: 3000 }, suivant: null, part: 1 });
  });
});

describe("les chiffres de « Ma carte »", () => {
  const membre = (o: Partial<StoredMember>): StoredMember =>
    ({ role: "member", joinedAt: "2026-05-01T00:00:00.000Z", publicId: "abc", username: "Exemple", team: { wins: 137, losses: 48 }, account: { level: 42, prestige: 1, legend: false }, ...o }) as StoredMember;
  const serie: SerieEnCours = { victoires: 4, auMoins: false, depuis: "2026-11-20T10:00:00.000Z", jusqua: "2026-11-21T10:00:00.000Z", releve: "2026-11-21T11:00:00.000Z" };
  const record = { victoires: 9, auMoins: false, luesDepuis: "2026-04-10T00:00:00.000Z" } as RecordPersonnel;

  it("reprend les chiffres de la fiche, datés, sous le pseudo public, et rien des anonymes ni des homonymes", () => {
    const membres = [membre({}), membre({ publicId: null, username: null }), membre({ publicId: "x1", username: "Double" }), membre({ publicId: "x2", username: "Double" }), membre({ publicId: "z", username: "SansStats", team: null })];
    const c = chiffresDesCartes(membres, "2026-11-21T12:00:00.000Z", new Map([["abc", serie]]), new Map([["abc", record]]), {
      lignes: [{ nom: "Exemple", utilite: 118, parties: 37 }],
      ids: new Map([["Exemple", "abc"]]),
      fait: "2026-11-21T09:00:00.000Z",
    }, new Map([["abc", { points: 152.37, parties: 61, luesDepuis: "2026-04-10T00:00:00.000Z" }]]));
    expect(Object.keys(c.joueurs)).toEqual(["Exemple"]);
    expect(c.joueurs["Exemple"]).toEqual({
      victoires: 137,
      defaites: 48,
      serie: { victoires: 4, auMoins: false, releve: serie.releve },
      record: { victoires: 9, auMoins: false, luesDepuis: record.luesDepuis },
      utilite: { moyenne: 118, parties: 37 },
      niveau: { niveau: 42, prestige: 1, legende: false },
      points: { points: 152.37, luesDepuis: "2026-04-10T00:00:00.000Z" },
    });
    expect(c.liste).toBe("2026-11-21T12:00:00.000Z");
    expect(c.utilite).toBe("2026-11-21T09:00:00.000Z");
    // L'identifiant public n'est jamais publié.
    expect(JSON.stringify(c)).not.toContain("abc");
  });

  it("n'écrit pas l'utilité d'un autre membre qui porterait le même pseudo au classement", () => {
    const c = chiffresDesCartes([membre({})], null, new Map(), new Map(), { lignes: [{ nom: "Exemple", utilite: 118, parties: 37 }], ids: new Map([["Exemple", "autre"]]), fait: null });
    expect(c.joueurs["Exemple"]?.utilite).toBeNull();
  });

  it("lit le fichier publié pour le joueur connecté, et distingue un pseudo absent d'un fichier abîmé", () => {
    const points = new Map([["abc", { points: 64.5, parties: 30, luesDepuis: "2026-04-10T00:00:00.000Z" }]]);
    const fichier = JSON.parse(JSON.stringify(chiffresDesCartes([membre({})], "2026-11-21T12:00:00.000Z", new Map([["abc", serie]]), new Map([["abc", record]]), { lignes: [], ids: new Map(), fait: null }, points)));
    const lu = lireChiffresDuJoueur(fichier, "Exemple");
    expect(lu.kind).toBe("lus");
    if (lu.kind !== "lus") return;
    expect(lu.chiffres.victoires).toBe(137);
    expect(lu.chiffres.serie).toEqual({ victoires: 4, auMoins: false, releve: serie.releve });
    expect(lu.chiffres.points).toEqual({ points: 64.5, luesDepuis: "2026-04-10T00:00:00.000Z" });
    expect(lu.liste).toBe("2026-11-21T12:00:00.000Z");
    expect(lireChiffresDuJoueur(fichier, "Inconnu")).toEqual({ kind: "absent" });
    expect(lireChiffresDuJoueur(fichier, null)).toEqual({ kind: "absent" });
    expect(lireChiffresDuJoueur(fichier, "__proto__")).toEqual({ kind: "absent" });
    expect(lireChiffresDuJoueur({ joueurs: { Exemple: { victoires: -1, defaites: 0 } } }, "Exemple")).toEqual({ kind: "illisible" });
    expect(lireChiffresDuJoueur("rien", "Exemple")).toEqual({ kind: "illisible" });
    // Une série sans date ne s'affiche pas : elle se lirait comme d'aujourd'hui.
    const sansDate = { joueurs: { Exemple: { victoires: 3, defaites: 1, serie: { victoires: 2, auMoins: false } } } };
    const l2 = lireChiffresDuJoueur(sansDate, "Exemple");
    expect(l2.kind === "lus" ? l2.chiffres.serie : "?").toBeNull();
  });

  it("le taux de victoire sans partie n'est pas zéro, les points ne valent qu'avec leur jour de départ, et les victoires s'accordent", () => {
    expect(tauxDeVictoire({ victoires: 0, defaites: 0 })).toBeNull();
    expect(tauxDeVictoire({ victoires: 3, defaites: 1 })).toBe(75);
    // Sans leur jour de départ, les points passeraient pour le total de toutes ses parties ; un ancien fichier n'en a pas.
    const lus = (points: unknown) => {
      const l = lireChiffresDuJoueur({ joueurs: { Exemple: { victoires: 3, defaites: 1, points } } }, "Exemple");
      return l.kind === "lus" ? l.chiffres.points : "?";
    };
    expect(lus(undefined)).toBeNull();
    expect(lus({ points: 64.5 })).toBeNull();
    expect(lus({ points: -2, luesDepuis: "2026-11-01T00:00:00.000Z" })).toBeNull();
    expect(lus({ points: 64.5, luesDepuis: "2026-11-01T00:00:00.000Z" })).toEqual({ points: 64.5, luesDepuis: "2026-11-01T00:00:00.000Z" });
    expect(victoiresEnMots(1)).toBe("1 victoire");
    expect(victoiresEnMots(1974)).toBe("1 974 victoires");
  });
});
