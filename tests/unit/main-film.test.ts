/**
 * Le GIF de l'annonce d'une victoire sur le boss (« La main de Gaulois », 30 novembre 2026) : les images du film, ce que
 * la page reçoit, l'en-tête, le mot d'or qui tient dans l'image, et l'envoi du GIF à Discord. Le film lui-même (navigateur,
 * mise en GIF) se tourne pendant l'envoi : `scripts/film-de-la-main.ts`.
 */
import { describe, expect, it, vi } from "vitest";
import {
  DUREE_DE_LA_VICTOIRE_MS, HAUTEUR_DE_L_EN_TETE_DU_FILM, HAUTEUR_DU_GIF, LARGEUR_DU_GIF, PAS_DU_FILM_MS, POIDS_MAX_DU_GIF, TENUE_DE_LA_COMBINAISON_MS, donneesDuFilm, dureeDuFilm,
  fichierDuFilm, imagesDuFilm,
} from "../../src/lib/main-film";
import { lireReponseDesMains, sendMain, type VictoireSurLeBoss } from "../../src/lib/main-discord";
import { enTeteDuFilm, titreDuFilm } from "../../src/lib/main-image";
import { DUREES_DES_PLANS, HAUTEUR_DU_PLAN, LARGEUR_DU_PLAN, adversaireDuDuel, placeDuMotDOr } from "../../src/lib/village/cinematique-du-duel";
import { CLE_MODELE, TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { W, H } from "../../src/components/village/main/cine/moteur";
import { ecrireFrappe } from "../../src/lib/jeu/ecriture";
import { drawnWidth, GazetteFonts } from "../../src/lib/gazette-image";

const ligne = (extra: Record<string, unknown> = {}) => ({
  partie: 1,
  le: "2026-11-29T20:15:00+00:00",
  boss: "dragon",
  manches: 9,
  belle: { manche: 7, score: 342, combinaison: 4, cartes: ["epee-or", "casque-or", "armure-dragon", "bottes-ecarlates", "braies-flammes"] },
  vainqueur: { pseudo: "Brennos", tenue: TENUE_DE_DEPART, familier: null },
  ...extra,
});
const victoire = (extra: Record<string, unknown> = {}): VictoireSurLeBoss => lireReponseDesMains({ ok: true, annonces: [ligne(extra)] })!.victoires[0]!;

describe("les images du film", () => {
  const images = imagesDuFilm();
  it("commence par la combinaison finie, tenue une seconde : ce qu'on voit quand le GIF ne s'anime pas", () => {
    expect(images[0]).toEqual({ plan: "combinaison", t: DUREES_DES_PLANS.combinaison, ms: TENUE_DE_LA_COMBINAISON_MS });
  });
  it("joue la victoire puis la combinaison, et revient à la première image sans saut", () => {
    const victoires = images.filter((i) => i.plan === "victoire");
    expect(victoires[0]!.t).toBe(0);
    expect(victoires.at(-1)!.t).toBeLessThan(DUREE_DE_LA_VICTOIRE_MS);
    expect(images.indexOf(victoires.at(-1)!) + 1).toBe(images.findIndex((i, n) => n > 0 && i.plan === "combinaison"));
    const derniere = images.at(-1)!;
    expect(derniere.plan).toBe("combinaison");
    expect(derniere.t).toBeLessThan(DUREES_DES_PLANS.combinaison);
    expect(DUREES_DES_PLANS.combinaison - derniere.t).toBeLessThanOrEqual(PAS_DU_FILM_MS);
  });
  it("un GIF compte en centièmes : chaque image dure un nombre entier de centièmes ; la boucle dure 6,5 secondes", () => {
    for (const i of images) expect(i.ms % 10).toBe(0);
    expect(dureeDuFilm(images)).toBe(TENUE_DE_LA_COMBINAISON_MS + Math.ceil(DUREE_DE_LA_VICTOIRE_MS / PAS_DU_FILM_MS) * PAS_DU_FILM_MS + Math.ceil(DUREES_DES_PLANS.combinaison / PAS_DU_FILM_MS) * PAS_DU_FILM_MS);
    expect(dureeDuFilm(images) / 1000).toBeCloseTo(6.5, 0);
    expect(images.length).toBeLessThan(120);
  });
  it("à la moitié des plans, que Discord montre dans 550 × 350 : au moins une fois et demie plus large que haut", () => {
    expect([W, H]).toEqual([LARGEUR_DU_PLAN, HAUTEUR_DU_PLAN]);
    expect([LARGEUR_DU_GIF, HAUTEUR_DU_GIF]).toEqual([640, 422]);
    expect(LARGEUR_DU_GIF / HAUTEUR_DU_GIF).toBeGreaterThanOrEqual(1.5);
    expect(POIDS_MAX_DU_GIF).toBeLessThan(10 * 1024 * 1024);
  });
});

describe("ce que la page du film reçoit", () => {
  it("rien que l'annonce : le Gaulois du gagnant, ses cartes, sa combinaison et son score ; le boss comme dans la cinématique du jeu", () => {
    const v = victoire();
    const d = donneesDuFilm(v)!;
    expect(d.toi).toBe(v.vainqueur.tenue);
    expect(d.cartes).toEqual(v.belle.cartes.map((c) => ({ emp: c.emplacement, id: c.objet })));
    expect(d.combinaison).toBe("ARMÉE COMPLÈTE");
    expect(d.fois).toBe("SCORE 342");
    expect(d.nomLui).toBe("LE DRAGON ROUGE");
    expect(d.lui[CLE_MODELE]).toBe("dragon");
    expect(d.lui).toEqual(adversaireDuDuel({ id: "dragon", titre: "Le Dragon rouge" }, TENUE_DE_DEPART).tenue);
    expect(JSON.stringify(d)).not.toMatch(/Brennos|statère|solde/);
    expect(fichierDuFilm(v)).toBe("main-1.gif");
  });
  it("un boss sans corps connu : pas de film, l'image fixe part", () => {
    expect(donneesDuFilm({ ...victoire(), boss: "golem" })).toBeNull();
  });
});

describe("le mot d'or du plan « combinaison »", () => {
  const largeur = (t: string) => ecrireFrappe(t, "#ffd84a", "cerne").width;
  it("« FOIS 4 » reste où la maquette choisie l'a mis, à 9 pixels par case", () => {
    const o = placeDuMotDOr(largeur("FOIS 4"));
    expect(o.k).toBe(9);
    expect(Math.round(o.x)).toBe(Math.round(LARGEUR_DU_PLAN * 0.86));
  });
  it("un mot long (multiplicateur ou score) se resserre et recule : il reste dans l'image", () => {
    for (const t of ["FOIS 12", "FOIS 12,25", "FOIS 128,5", "SCORE 342", "SCORE 1500", "SCORE 1000000"]) {
      const l = largeur(t), o = placeDuMotDOr(l);
      expect(o.k, t).toBeGreaterThanOrEqual(5);
      expect(o.k, t).toBeLessThanOrEqual(9);
      expect(o.x + (l * o.k) / 2, t).toBeLessThanOrEqual(LARGEUR_DU_PLAN - 22 + 1e-9);
      expect(o.x - (l * o.k) / 2, t).toBeGreaterThan(LARGEUR_DU_PLAN / 2);
    }
  });
});

describe("l'en-tête du GIF", () => {
  const fonts = new GazetteFonts(process.cwd());
  it("celui des images du robot, à la largeur des plans ; le titre dit aussi les manches, aucun texte ne sort", () => {
    const v = victoire();
    expect(titreDuFilm(v)).toBe("Brennos bat le Dragon rouge en 9 manches");
    for (const pseudo of ["Brennos", "Vercingétorix le très grand chef des Arvernes", null]) {
      const card = enTeteDuFilm({ ...v, vainqueur: { ...v.vainqueur, pseudo } }, fonts.width, (c) => fonts.draws(c, "strong"));
      expect([card.width, card.height]).toEqual([LARGEUR_DU_PLAN, HAUTEUR_DE_L_EN_TETE_DU_FILM]);
      expect(card.dessins).toEqual([]);
      for (const t of card.texts) {
        const w = drawnWidth(t, fonts.width);
        const gauche = t.anchor === "end" ? t.x - w : t.anchor === "middle" ? t.x - w / 2 : t.x;
        expect(gauche >= 0 && gauche + w <= card.width + 0.5, t.text).toBe(true);
        expect(t.y + 0.2 * t.size).toBeLessThan(card.height);
      }
      if (!pseudo) expect(card.texts.some((t) => t.text.startsWith("Un Gaulois bat"))).toBe(true);
    }
  });
});

describe("l'envoi du GIF", () => {
  const WEBHOOK = "https://discord.com/api/webhooks/1/abc";
  const envoyer = async (format?: "gif" | "png") => {
    const post = vi.fn(async () => new Response(null, { status: 200 }));
    const ok = await sendMain({
      link: WEBHOOK, victoire: victoire(), siteUrl: "https://x.test/", fetch: post as unknown as typeof fetch, log: () => undefined,
      renderImage: async () => ({ png: Uint8Array.of(71, 73, 70), alt: "Description.", ...(format ? { format } : {}) }),
    });
    const [, init] = post.mock.calls[0] as unknown as [string, RequestInit];
    const form = init.body as FormData;
    return { ok, fichier: form.get("files[0]") as File, joint: JSON.parse(String(form.get("payload_json"))).attachments[0] };
  };
  it("un GIF part en image/gif, sous son nom en .gif, avec la même description", async () => {
    const { ok, fichier, joint } = await envoyer("gif");
    expect(ok).toBe(true);
    expect(fichier.name).toBe("main-1.gif");
    expect(fichier.type).toBe("image/gif");
    expect(joint).toEqual({ id: 0, filename: "main-1.gif", description: "Description." });
  });
  it("l'image fixe de secours part toujours en PNG", async () => {
    const { fichier } = await envoyer();
    expect(fichier.name).toBe("main-1.png");
    expect(fichier.type).toBe("image/png");
  });
});
