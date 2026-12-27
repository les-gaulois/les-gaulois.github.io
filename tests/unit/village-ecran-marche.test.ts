import { describe, expect, it } from "vitest";
import { OBJETS } from "../../src/lib/gaulois";
import { BANNIERES, estDeLaPochette } from "../../supabase/functions/code-discord/bannieres/index";
import { BANNIERES_DU_BOOSTER } from "../../src/lib/village/bannieres-du-booster";
import { ERROR_MESSAGES } from "../../src/lib/compte/errors";
import { PRIX_PAR_RARETE } from "../../src/lib/village/contrat";
import type { RefusMarche } from "../../src/lib/village/contrat";
import {
  MESSAGES_DU_MARCHE,
  NOMS_DES_GENRES,
  choseDuMarche,
  cosmetiqueDuMarche,
  estCosmetique,
  examinerAchat,
  finDeLOffre,
  lireBoutique,
  lireDoubles,
  lireMarche,
  lirePrix,
  mesOffres,
  messageDuMarche,
  objetDuMarche,
  offresAAcheter,
  seVend,
} from "../../src/lib/village/ecran-marche";

const offre = (id: number, emplacement: string, objet: string, prix: number, aMoi = false) => ({ id, emplacement, objet, prix, vendeur: `Vendeur ${id}`, a_moi: aMoi, expire_le: "2026-11-27T12:00:00.000Z" });
const MARCHE = {
  ok: true,
  solde: 300,
  offres_max: 5,
  offres: [offre(1, "tete", "casque-or", 2000), offre(2, "arme", "hache", 120, true), offre(3, "tete", "bandeau", 60), offre(4, "arme", "poele", 90)],
};

describe("la lecture du marché", () => {
  it("reconnaît un objet payant du catalogue, et lui seul", () => {
    expect(objetDuMarche("tete", "casque-or")).toEqual({ emplacement: "tete", objet: "casque-or", nom: "Casque du chevalier d'or", rarete: "legendaire" });
    // Un objet gratuit, une case « rien », le corps, un objet inconnu : rien de tout cela ne se vend.
    expect(objetDuMarche("tete", "bonnet")).toBeNull();
    expect(objetDuMarche("tete", "aucun")).toBeNull();
    expect(objetDuMarche("cheveux", "courts")).toBeNull();
    expect(objetDuMarche("tete", "inconnu")).toBeNull();
    expect(objetDuMarche("ailleurs", "casque-or")).toBeNull();
    expect(objetDuMarche("tete", 3)).toBeNull();
  });

  it("garde les offres lisibles, dans l'ordre du serveur", () => {
    const marche = lireMarche({ ...MARCHE, offres: [...MARCHE.offres, offre(5, "tete", "inconnu", 10), offre(6, "tete", "bonnet", 10), { id: 7 }, null, offre(8, "tete", "beret", 0)] });
    expect(marche?.solde).toBe(300);
    expect(marche?.offresMax).toBe(5);
    expect(marche?.offres.map((o) => o.id)).toEqual([1, 2, 3, 4]);
    expect(marche?.offres[0]).toMatchObject({ nom: "Casque du chevalier d'or", rarete: "legendaire", prix: 2000, vendeur: "Vendeur 1", a_moi: false });
  });

  it("refuse une réponse qui n'a pas la forme du contrat", () => {
    expect(lireMarche(null)).toBeNull();
    expect(lireMarche({ ok: true, offres: [], offres_max: 5 })).toBeNull();
    expect(lireMarche({ ok: true, solde: -1, offres: [], offres_max: 5 })).toBeNull();
    expect(lireMarche({ ok: true, solde: 10, offres_max: 5 })).toBeNull();
    expect(lireMarche({ ok: true, solde: 10, offres: [] })).toBeNull();
  });

  it("lit les prix de la boutique et l'inventaire, du plus rare au plus courant", () => {
    const boutique = lireBoutique({
      ok: true,
      solde: 300,
      peut_acheter: true,
      prix: PRIX_PAR_RARETE,
      pochette: { prix: 200, chances: {} },
      inventaire: [
        { emplacement: "tete", objet: "bandeau", quantite: 2, origine: "pochette", acquis_le: "2026-11-13T10:00:00.000Z" },
        { emplacement: "tete", objet: "casque-or", quantite: 1, origine: "marche", acquis_le: "2026-11-13T10:00:00.000Z" },
        { emplacement: "tete", objet: "bonnet", quantite: 1, origine: "achat", acquis_le: "2026-11-13T10:00:00.000Z" },
        { emplacement: "arme", objet: "hache", quantite: 0, origine: "achat", acquis_le: "2026-11-13T10:00:00.000Z" },
      ],
    });
    expect(boutique?.prix).toEqual(PRIX_PAR_RARETE);
    expect(boutique?.inventaire.map((p) => [p.objet, p.quantite])).toEqual([
      ["casque-or", 1],
      ["bandeau", 2],
    ]);
    expect(lireBoutique({ ok: true, prix: { commun: 100 }, inventaire: [] })).toBeNull();
    expect(lireBoutique({ ok: true, prix: PRIX_PAR_RARETE })).toBeNull();
  });
});

describe("les cadres et les effets au marché (29 novembre 2026)", () => {
  it("reconnaît un cadre et un effet du catalogue, et eux seuls, nommés « cadre » et « effet »", () => {
    expect(cosmetiqueDuMarche("cadre", "corde")).toEqual({ emplacement: "cadre", objet: "corde", nom: "Corde", rarete: "commun" });
    expect(cosmetiqueDuMarche("carte", "arc-en-ciel")).toEqual({ emplacement: "carte", objet: "arc-en-ciel", nom: "Arc-en-ciel", rarete: "commun" });
    for (const [e, o] of [["cadre", "inconnu"], ["carte", "corde"], ["banniere", "corde"], ["tete", "casque-or"], ["cadre", 3]] as const) expect(cosmetiqueDuMarche(e, o), `${e}/${o}`).toBeNull();
    expect(choseDuMarche("cadre", "corde")?.nom).toBe("Corde");
    // Le nom du catalogue de la garde-robe, quel qu'il soit (renommé le 30 novembre 2026).
    expect(choseDuMarche("tete", "casque-or")?.nom).toBe(OBJETS.tete["casque-or"]!.nom);
    // Un objet de la garde-robe reste un objet : objetDuMarche ne connaît ni cadre ni effet.
    expect(objetDuMarche("cadre", "corde")).toBeNull();
    expect(estCosmetique({ emplacement: "carte" })).toBe(true);
    expect(estCosmetique({ emplacement: "tete" })).toBe(false);
    expect(NOMS_DES_GENRES.cadre.un).toBe("Cadre");
    expect(NOMS_DES_GENRES.carte.un).toBe("Effet");
  });

  it("lit les doubles de l'appelant et saute ce qui est mal formé", () => {
    const lus = lireDoubles([
      { emplacement: "cadre", objet: "corde", nombre: 2, prix_max: 200 },
      { emplacement: "carte", objet: "arc-en-ciel", nombre: 1, prix_max: 200 },
      { emplacement: "cadre", objet: "inconnu", nombre: 1, prix_max: 200 },
      { emplacement: "tete", objet: "casque-or", nombre: 1, prix_max: 2500 },
      { emplacement: "cadre", objet: "bois", nombre: 0, prix_max: 200 },
      { emplacement: "cadre", objet: "bois", nombre: 1 },
      null,
    ]);
    expect(lus).toEqual([
      { emplacement: "cadre", objet: "corde", nom: "Corde", rarete: "commun", quantite: 2, prixReference: 200 },
      { emplacement: "carte", objet: "arc-en-ciel", nom: "Arc-en-ciel", rarete: "commun", quantite: 1, prixReference: 200 },
    ]);
    expect(lireDoubles(undefined)).toEqual([]);
  });

  it("le marché de la boutique garde ses offres d'objets, compte toutes les siennes, et dit les doubles", () => {
    const marche = lireMarche({
      ...MARCHE,
      offres: [...MARCHE.offres, offre(9, "cadre", "corde", 150, true), offre(10, "carte", "arc-en-ciel", 100), offre(11, "cadre", "inconnu", 10, true)],
      doubles: [{ emplacement: "cadre", objet: "corde", nombre: 1, prix_max: 200 }],
    })!;
    expect(marche.offres.map((o) => o.id)).toEqual([1, 2, 3, 4]);
    // Les offres de cadres et d'effets à part, pour le bandeau du vendeur de « Le marché ».
    expect(marche.offresDeCosmetiques.map((o) => [o.id, o.nom, o.vendeur, o.a_moi])).toEqual([
      [9, "Corde", "Vendeur 9", true],
      [10, "Arc-en-ciel", "Vendeur 10", false],
    ]);
    // L'offre 2 (une hache) et l'offre 9 (un cadre) sont à soi ; l'offre 11, d'un cadre inconnu, ne compte pas.
    expect(marche.mesOffresOuvertes).toBe(2);
    expect(marche.doubles).toEqual([expect.objectContaining({ objet: "corde", quantite: 1, prixReference: 200 })]);
    // Un serveur d'avant : aucun double.
    expect(lireMarche(MARCHE)!.doubles).toEqual([]);
    expect(lireMarche(MARCHE)!.mesOffresOuvertes).toBe(1);
  });

  it("dit en mots le refus d'un exemplaire qui n'est pas un double", () => {
    expect(messageDuMarche("pas_de_double")).toMatch(/double/);
  });
});

describe("les offres à l'écran", () => {
  const offres = lireMarche(MARCHE)!.offres;

  it("met ses offres à part de celles des autres", () => {
    expect(mesOffres(offres).map((o) => o.id)).toEqual([2]);
    expect(offresAAcheter(offres, "tout").map((o) => o.id)).toEqual([1, 3, 4]);
  });

  it("filtre par emplacement", () => {
    expect(offresAAcheter(offres, "tete").map((o) => o.id)).toEqual([1, 3]);
    expect(offresAAcheter(offres, "arme").map((o) => o.id)).toEqual([4]);
    expect(offresAAcheter(offres, "bas")).toEqual([]);
  });

  it("annonce le solde après l'achat, ou ce qui l'empêche", () => {
    expect(examinerAchat(offres[2]!, 300, [])).toEqual({ soldeApres: 240, refus: null, manque: 0 });
    expect(examinerAchat(offres[2]!, 60, null)).toEqual({ soldeApres: 0, refus: null, manque: 0 });
    expect(examinerAchat(offres[0]!, 300, [])).toEqual({ soldeApres: -1700, refus: "solde_insuffisant", manque: 1700 });
    expect(examinerAchat(offres[2]!, 300, [{ emplacement: "tete", objet: "bandeau" }])).toMatchObject({ refus: "deja_possede" });
    // Un inventaire pas lu : l'écran ne devine rien, le serveur décidera.
    expect(examinerAchat(offres[2]!, 300, null).refus).toBeNull();
  });

  it("dit avant le clic qu'on a déjà cet objet en vente, même sans inventaire lu", () => {
    const mienne = { emplacement: "tete" as const, objet: "bandeau" };
    expect(examinerAchat(offres[2]!, 300, [], [mienne])).toEqual({ soldeApres: 240, refus: "deja_en_vente", manque: 0 });
    expect(examinerAchat(offres[2]!, 300, null, [mienne]).refus).toBe("deja_en_vente");
    // Avant même le solde : l'achat serait refusé de toute façon.
    expect(examinerAchat(offres[2]!, 10, [], [mienne]).refus).toBe("deja_en_vente");
    // Une offre à soi d'un autre objet ne change rien.
    expect(examinerAchat(offres[2]!, 300, [], [{ emplacement: "arme", objet: "hache" }]).refus).toBeNull();
  });

  it("n'accepte qu'un prix entier d'au moins 1 statère, sans plafond de rareté", () => {
    expect(lirePrix("1")).toBe(1);
    expect(lirePrix(" 250000 ")).toBe(250_000);
    expect(lirePrix("1000000")).toBe(1_000_000);
    expect(lirePrix("1000001")).toBeNull();
    expect(lirePrix("0")).toBeNull();
    expect(lirePrix("-5")).toBeNull();
    expect(lirePrix("12,5")).toBeNull();
    expect(lirePrix("12.5")).toBeNull();
    expect(lirePrix("1e2")).toBeNull();
    expect(lirePrix("")).toBeNull();
  });

  it("ne laisse pas remettre en vente le seul exemplaire d'un objet acheté au marché", () => {
    expect(seVend({ quantite: 1, origine: "marche" })).toBe(false);
    expect(seVend({ quantite: 1, origine: "achat" })).toBe(true);
    expect(seVend({ quantite: 1, origine: "pochette" })).toBe(true);
    // Plusieurs exemplaires : l'écran ne sait pas d'où vient chacun, le serveur décide.
    expect(seVend({ quantite: 2, origine: "marche" })).toBe(true);
  });

  it("dit la fin d'une offre en mots", () => {
    const maintenant = new Date("2026-11-13T12:00:00.000Z");
    expect(finDeLOffre("2026-11-27T12:00:00.000Z", maintenant)).toBe("Fin dans 14 jours");
    expect(finDeLOffre("2026-11-15T11:00:00.000Z", maintenant)).toBe("Fin dans 1 jour");
    expect(finDeLOffre("2026-11-14T11:00:00.000Z", maintenant)).toBe("Fin dans moins d'un jour");
    expect(finDeLOffre("2026-11-13T11:00:00.000Z", maintenant)).toBe("Offre finie");
    expect(finDeLOffre("pas une date", maintenant)).toBe("");
  });

});

describe("les refus du marché", () => {
  const REFUS: RefusMarche[] = [
    "not_validated",
    "pas_possede",
    "objet_porte",
    "achete_au_marche",
    "objet_grave",
    "prix_invalide",
    "trop_d_offres",
    "offre_fermee",
    "offre_a_soi",
    "deja_possede",
    "solde_insuffisant",
    // Les demandes d'achat (19 novembre 2026).
    "unknown_objet",
    "deja_demande",
    "trop_de_demandes",
    "demandes_du_jour",
    "demande_fermee",
    "demande_a_soi",
    "mode_god",
    // Les cadres et les effets (29 novembre 2026) : seuls leurs doubles se vendent.
    "pas_de_double",
  ];

  it("ont chacun leur message, en français, sans signe à la place d'un mot", () => {
    expect(Object.keys(MESSAGES_DU_MARCHE).sort()).toEqual([...REFUS].sort());
    for (const code of REFUS) {
      const message = messageDuMarche(code);
      expect(message, code).toBeTruthy();
      expect(message!.length, code).toBeGreaterThan(15);
      expect(message, code).not.toMatch(/[<>=÷×]/);
    }
    expect(new Set(REFUS.map((code) => messageDuMarche(code))).size).toBe(REFUS.length);
  });

  it("gardent dans errors.ts les refus qui n'existent qu'au marché", () => {
    for (const code of ["pas_possede", "objet_porte", "achete_au_marche", "objet_grave", "prix_invalide", "trop_d_offres", "offre_fermee", "offre_a_soi"] as const) {
      expect(ERROR_MESSAGES[code], code).toBe(MESSAGES_DU_MARCHE[code]);
    }
  });

  it("laissent passer un refus qui n'est pas du marché", () => {
    expect(messageDuMarche("network")).toBeNull();
    expect(messageDuMarche("rate_limited")).toBeNull();
  });
});

describe("les bannières de la boutique au marché (30 novembre 2026)", () => {
  it("reconnaît une bannière de la boutique, jamais un trésor, nommée « bannière »", () => {
    const b = BANNIERES_DU_BOOSTER[0]!;
    expect(cosmetiqueDuMarche("banniere", b.id)).toEqual({ emplacement: "banniere", objet: b.id, nom: b.nom, rarete: b.rarete });
    expect(choseDuMarche("banniere", b.id)?.nom).toBe(b.nom);
    expect(cosmetiqueDuMarche("banniere", "inconnue")).toBeNull();
    const tresor = BANNIERES.find((x) => estDeLaPochette(x))!;
    expect(cosmetiqueDuMarche("banniere", tresor.id)).toBeNull();
    expect(estCosmetique({ emplacement: "banniere" })).toBe(true);
  });
});
