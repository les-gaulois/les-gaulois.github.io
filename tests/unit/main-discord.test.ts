/**
 * La plus belle combinaison sur Discord (« La main de Gaulois », phase 5) : les mots, la lecture de la file du serveur, le
 * passage du robot et la place de chaque chose sur l'image.
 */
import { describe, expect, it } from "vitest";
import {
  MAINS_PAR_PASSAGE, TROP_ANCIEN_MS, lireReponseDesMains, mainPayload, mainsPass, serveurDesMains, titreDeLaVictoire, victoireEnMots,
  victoireImageAlt, type LectureDesMains, type MainsSendState, type ServeurDesMains, type VictoireSurLeBoss,
} from "../../src/lib/main-discord";
import { HEIGHT, WIDTH, mainCard, titreSurLImage } from "../../src/lib/main-image";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index";

const SITE = "https://x.test/";
const NOW = new Date("2026-11-29T21:00:00.000Z");
const ligne = (partie: number, extra: Record<string, unknown> = {}) => ({
  partie,
  le: "2026-11-29T20:15:00+00:00",
  boss: "dragon",
  titre: "Le Dragon rouge",
  manches: 9,
  belle: { manche: 7, score: 342, combinaison: 4, cartes: ["epee-or", "casque-or", "armure-dragon", "bottes-ecarlates", "braies-flammes"] },
  vainqueur: { nom: "Le chef du QG", pseudo: "Brennos", tenue: TENUE_DE_DEPART, banniere: null, familier: FAMILIERS[0]!.id },
  ...extra,
});
const lu = (...lignes: unknown[]) => lireReponseDesMains({ ok: true, annonces: lignes })!;
const v1 = (): VictoireSurLeBoss => lu(ligne(1)).victoires[0]!;

describe("les mots d'une victoire sur le boss", () => {
  it("dit qui bat quel boss, la combinaison, son score et ses cartes, jamais un solde", () => {
    const v = v1();
    expect(titreDeLaVictoire(v)).toBe("Brennos bat le Dragon rouge en 9 manches");
    const mots = victoireEnMots(v).join(" ");
    expect(mots).toContain("armée complète, 342 de score");
    expect(mots).toContain("Épée d'or (légendaire, arme)");
    expect(mots).not.toMatch(/statère|solde|Le chef du QG/);
    expect(victoireImageAlt(v).length).toBeLessThanOrEqual(1024);
  });
  it("garde la majuscule de la bombe H, et nomme « Un Gaulois » sans pseudo public", () => {
    const v = lu(ligne(2, { belle: { manche: 3, score: 500, combinaison: 5, cartes: ["ogive"] }, vainqueur: { pseudo: null, tenue: TENUE_DE_DEPART } })).victoires[0]!;
    expect(victoireEnMots(v)[1]).toContain("bombe H");
    expect(titreDeLaVictoire(v)).toMatch(/^Un Gaulois bat/);
  });
  it("le message : l'image et un bouton, ou le texte de secours", () => {
    expect(JSON.stringify(mainPayload(v1(), SITE, { alt: "x", filename: "main-1.png" }))).toContain("Mon Gaulois");
    expect(JSON.stringify(mainPayload(v1(), SITE, null))).toContain("Brennos bat le Dragon rouge");
  });
});

describe("lireReponseDesMains", () => {
  it("lit une victoire, et laisse une ligne illisible (boss, carte ou tenue inconnus) en gardant son numéro", () => {
    const r = lu(ligne(3), ligne(4, { boss: "golem" }), ligne(5, { belle: { manche: 1, score: 1, combinaison: 0, cartes: ["inconnue"] } }), ligne(6, { vainqueur: { pseudo: "x", tenue: {} } }), { rien: 1 });
    expect(r.victoires.map((v) => v.id)).toEqual([3]);
    expect(r.illisibles).toEqual([4, 5, 6]);
    expect(r.victoires[0]!.belle.cartes.map((c) => c.rarete)).toEqual(["legendaire", "legendaire", "legendaire", "mystique", "mystique"]);
  });
  it("refuse une réponse sans ok", () => {
    expect(lireReponseDesMains({ annonces: [] })).toBeNull();
  });
});

describe("serveurDesMains et mainsPass", () => {
  const serveur = (lecture: LectureDesMains, notes: number[][] = []): ServeurDesMains => ({ lire: async () => lecture, noter: async (p) => void notes.push([...p]) });
  it("sans réglage, ne demande rien ; une migration pas collée n'est pas une panne", async () => {
    expect((await serveurDesMains({}).lire()).etat).toBe("sans-reglage");
    const absent = serveurDesMains({ SUPABASE_URL: "https://s.test", SUPABASE_SECRET_KEY: "sb_secret_abc" }, { lire: async () => { throw Object.assign(new Error("x"), { code: "PGRST202" }); }, noter: async () => ({}) });
    expect((await absent.lire()).etat).toBe("fonction-absente");
  });
  it("envoie, garde chaque envoi, puis le note ; laisse les illisibles et les trop vieilles ; cinq images au plus", async () => {
    const vieille = lu(ligne(20, { le: new Date(NOW.getTime() - TROP_ANCIEN_MS - 60_000).toISOString() })).victoires[0]!;
    const lecture: LectureDesMains = { etat: "lu", victoires: [vieille, ...[1, 2, 3, 4, 5, 6].map((i) => lu(ligne(i)).victoires[0]!)], illisibles: [9] };
    const notes: number[][] = [], gardes: MainsSendState[] = [], envoyees: number[] = [];
    const r = await mainsPass({ serveur: serveur(lecture, notes), stored: null, now: NOW, send: async (v) => (envoyees.push(v.id), true), note: (s) => gardes.push(s), log: () => {} });
    expect(r).toEqual({ failed: false, envoyees: MAINS_PAR_PASSAGE });
    expect(envoyees).toEqual([1, 2, 3, 4, 5]);
    expect(notes[0]).toEqual([9, 20]);
    expect(gardes.at(-1)!.envoyees.map((e) => e.id)).toEqual([1, 2, 3, 4, 5]);
  });
  it("une victoire déjà envoyée n'est que notée ; un refus de Discord ne note rien", async () => {
    const lecture: LectureDesMains = { etat: "lu", victoires: [v1()], illisibles: [] };
    const notes: number[][] = [];
    const deja = await mainsPass({ serveur: serveur(lecture, notes), stored: { envoyees: [{ id: 1, le: v1().le }] }, now: NOW, send: async () => true, note: () => {}, log: () => {} });
    expect(deja.envoyees).toBe(0);
    expect(notes).toEqual([[1]]);
    const notes2: number[][] = [];
    const refus = await mainsPass({ serveur: serveur(lecture, notes2), stored: null, now: NOW, send: async () => false, note: () => {}, log: () => {} });
    expect(refus).toEqual({ failed: true, envoyees: 0 });
    expect(notes2).toEqual([]);
  });
});

describe("l'image", () => {
  const mesure = (t: string, _f: string, s: number) => t.length * s * 0.55;
  it("tient dans 1 200 × 762, une vitrine par carte, aucun texte hors de l'image", () => {
    for (const cartes of [["fronde"], ["epee-or", "casque-or", "armure-dragon", "bottes-ecarlates", "braies-flammes"], ["telecommande-de-tir", "ogive", "lance-patates", "tunique-etoilee", "espadrilles", "calecon-pois"]]) {
      const v = lu(ligne(1, { belle: { manche: 2, score: 99, combinaison: 1, cartes } })).victoires[0]!;
      const card = mainCard(v, mesure);
      expect([card.width, card.height]).toEqual([WIDTH, HEIGHT]);
      expect(card.dessins).toHaveLength(cartes.length);
      for (const r of card.rects) expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= WIDTH && r.y + r.height <= HEIGHT, JSON.stringify(r)).toBe(true);
      for (const t of card.texts) expect(t.x >= 0 && t.x <= WIDTH && t.y > 0 && t.y < HEIGHT).toBe(true);
    }
    expect(titreSurLImage(v1())).toBe("Brennos bat le Dragon rouge");
  });
});
