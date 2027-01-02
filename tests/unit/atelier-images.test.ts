import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ecrireFrappe } from "../../src/lib/jeu/ecriture";
import { enEncre, largeurEcrite, texteEcrit } from "../../supabase/functions/code-discord/atelier/encre";
import { FIGURANTS, gaulois, photoEnCases } from "../../supabase/functions/code-discord/atelier/gens";
import { animer, LARGEUR, type ImageAnimee } from "../../supabase/functions/code-discord/atelier/gif";
import * as I from "../../supabase/functions/code-discord/atelier/images";
import { enFrappee, mot } from "../../supabase/functions/code-discord/atelier/lettres";
import { ecrirePaysage, lirePaysage, NOMS_DES_PAYSAGES, PAYSAGE } from "../../supabase/functions/code-discord/atelier/paysage";
import { VIDE } from "../../supabase/functions/code-discord/atelier/toile";

const fichier = (nom: string): Uint8Array => new Uint8Array(readFileSync(`public/salons/${nom}.bin`));
const chef = gaulois(FIGURANTS.chef);
const jod = { nom: "Jod", gaulois: chef };
const inconnu = { nom: "Un nom vraiment très long à écrire", gaulois: null };
const ligne = (n: number) => Array.from({ length: n }, (_, i) => ({ place: i + 1, nom: `Joueur ${i + 1}`, points: "1 234,56" }));

describe("les lettres du robot", () => {
  it("sont celles du jeu, case pour case", () => {
    for (const [texte, couleur] of [["VOCAL DE JOD", "#ffffff"], ["1 000 +-!?'", "#ffe07a"], ["ÇA (QUOI), OUI.", "#ff7a88"]] as const) {
      const jeu = ecrireFrappe(texte, couleur, "plat");
      const m = mot(texte, couleur);
      expect([m.w, m.h], texte).toEqual([jeu.width, jeu.height]);
      const cases = Array.from({ length: m.w * m.h }, (_, i) => (jeu.data[i * 4 + 3] === 0 ? VIDE : (jeu.data[i * 4]! << 16) | (jeu.data[i * 4 + 1]! << 8) | jeu.data[i * 4 + 2]!));
      expect([...m.d]).toEqual(cases);
    }
  });

  it("posent l'accent au-dessus d'une capitale entière", () => {
    const [nu, accent] = [mot("FERME", "#ffffff"), mot("FERMÉ", "#ffffff")];
    expect(accent.haut).toBe(3);
    expect([...accent.d.slice(accent.w * 3)]).toEqual([...nu.d]);
  });

  it("gardent ce qu'elles savent écrire d'un pseudo, et laissent le reste", () => {
    expect(enFrappee("Łuka ✨ Élodie_š")).toBe("UKA ÉLODIE S");
    expect(enEncre("Zoé ✨ 𝕁od")).toBe("Zoé Jod");
  });

  it("coupent un pseudo trop long par des points", () => {
    const t = texteEcrit({ texte: inconnu.nom, x: 0, y: 0, taille: 42, couleur: "#ffffff", max: 300 });
    expect(t.endsWith("…")).toBe(true);
    expect(largeurEcrite(t, 42, true)).toBeLessThanOrEqual(300);
  });
});

describe("les paysages rangés", () => {
  it("se relisent tous, 13 vues de 400 cases sur 238", () => {
    for (const nom of NOMS_DES_PAYSAGES) {
      const p = lirePaysage(fichier(nom));
      expect(p.vues.length, nom).toBe(PAYSAGE.vues);
      for (const v of p.vues) expect(v.every((c) => c < p.couleurs.length)).toBe(true);
    }
  });

  it("disent ce qu'on y a mis, et refusent un autre fichier", () => {
    const vues = [0, 1, 2].map((k) => Uint8Array.from({ length: PAYSAGE.largeur * PAYSAGE.hauteur }, (_, i) => (i % 97 === k ? 1 : 0)));
    const lu = lirePaysage(ecrirePaysage([0x123456, 0xabcdef], vues));
    expect([...lu.couleurs]).toEqual([0x123456, 0xabcdef]);
    expect(lu.vues).toEqual(vues);
    expect(() => lirePaysage(new TextEncoder().encode("<!doctype html> une page d'erreur"))).toThrow();
  });
});

describe("chaque modèle d'image", () => {
  const MODELES: Record<string, ImageAnimee> = {
    panneau: I.panneau({ titre: "Choisis tes rôles", paysage: "p6j", gaulois: chef, plaque: "5 en attente", fete: true }),
    etat: I.etat({ titre: "Rassemblement", etat: "Activé", paysage: "p3j", gaulois: null, teinte: "vert" }),
    fiche: I.fiche({ titre: "Demande", qui: inconnu, lignes: [{ nom: "Attend depuis", valeur: "2 jours" }, { nom: "Liste officielle", valeur: "Absent", alerte: true }], paysage: "p8n" }),
    equipe: I.equipe({ titre: "Victoire !", gens: [jod, inconnu, jod, jod], paysage: "p4j", plaque: "3 parties gagnées" }),
    bandeau: I.bandeauDeVocal({ nom: "Vocal de Jod", chef: jod, ferme: true }),
    ligne: I.ligneDeVocal({ nom: inconnu.nom, chef: inconnu, etat: "Sur demande, 3 sur 5", cadenas: true, rang: 7 }),
    cherche: I.cherchentUneEquipe([jod, inconnu, jod, jod, jod, jod, jod]),
    bienvenue: I.bienvenue({ nom: "Boïen", photo: chef, clan: [jod, inconnu, jod, jod] }),
    accueilli: I.bienvenue({ nom: inconnu.nom, photo: chef, clan: [], parrain: jod }),
    ensemble: I.ensemble({ titre: "On t'attend", parrain: jod, nouveau: inconnu, paysage: "p8j", minutes: 12, attendu: true }),
    engagement: I.engagement({ parrain: jod, gain: "1 000", perte: "500" }),
    gagne: I.finDuParrain({ parrain: jod, nouveau: inconnu, somme: "1 000", perdu: false }),
    perdu: I.finDuParrain({ parrain: jod, nouveau: inconnu, somme: "500", perdu: true }),
    classement: I.classement({ titre: "Aujourd'hui", lignes: ligne(40), page: 1, paysage: "p6j" }),
    suite: I.classement({ titre: "Depuis toujours", lignes: ligne(40), page: 2, paysage: "p1j" }),
    vide: I.classement({ titre: "Aujourd'hui", lignes: [], page: 1, paysage: "p6j" }),
    grade: I.grade({ grade: "Sergent", qui: jod }),
    prix: I.prixDuBooster({ sorte: "stateres", titre: "Statères", prix: "200", paysage: "p5j" }),
    ouvert: I.boosterOuvert({ sorte: "surprise", titre: "Surprise", paysage: "p1j", gaulois: null }),
    choisis: I.boostersAOuvrir({ sortes: ["surprise", "loterie"], gaulois: chef }),
    etal: I.etalDesBoosters(["surprise", "stateres", "fanions", "cadres", "effets", "familiers", "bannieres", "modeles"]),
  };

  it("donne un GIF de 1 200 points de large, à peu de couleurs", () => {
    for (const [nom, image] of Object.entries(MODELES)) {
      const o = animer(image, lirePaysage(fichier(image.paysage)), 2);
      expect(String.fromCharCode(...o.subarray(0, 6)), nom).toBe("GIF89a");
      expect([o[6]! | (o[7]! << 8), o[8]! | (o[9]! << 8)], nom).toEqual([LARGEUR * 3, image.h * 3]);
      expect(o.at(-1), nom).toBe(0x3b);
    }
  });

  it("garde tous les joueurs du classement, une seule fois chacun", () => {
    expect([0, 3, 11, 12, 35, 36].map(I.pagesDuClassement)).toEqual([1, 1, 1, 2, 2, 3]);
    const lignes = ligne(40);
    const noms = [1, 2, 3].flatMap((page) => (I.classement({ titre: "Mois", lignes, page, paysage: "p5j" }).ecrits ?? []).map((e) => e.texte).filter((t) => t.startsWith("Joueur")));
    expect(noms).toEqual(lignes.map((l) => l.nom));
  });
});

it("la photo d'un nouveau devient 72 cases de côté, à peu de couleurs", () => {
  const image = { largeur: 100, hauteur: 60, rgba: Uint8Array.from({ length: 100 * 60 * 4 }, (_, i) => (i % 4 === 3 ? (i < 9000 ? 0 : 255) : (i * 7) % 256)) };
  const p = photoEnCases(image);
  expect([p.w, p.h, p.d.length]).toEqual([72, 72, 72 * 72]);
  expect(new Set(p.d).size).toBeLessThanOrEqual(40);
});
