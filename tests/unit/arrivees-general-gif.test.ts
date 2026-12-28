import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AMBIANCES, ambianceDe, GENERAL_TIPS, generalFilename, MOTS_D_ACCUEIL, motsDAccueil } from "../../src/lib/arrivees-general";
import { axesDesGaulois, GIF_DU_SALUT, lignesDuPanneau, ouvertureDeLaPorte, PANNEAU, quiSalue, renderSalutGif, TEXTE_DU_PANNEAU } from "../../src/lib/arrivees-general-gif";
import { GENERAL_GAULOIS_MAX, GENERAL_HEIGHT, GENERAL_WIDTH } from "../../src/lib/arrivees-general-image";
import { WarriorAssets } from "../../src/lib/arrivees-image";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { GazetteFonts } from "../../src/lib/gazette-image";
import { PAYSAGES, paysageEnCases, pourLaBoucle } from "../../src/lib/paysage-cases";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index";

const root = process.cwd();
const fonts = new GazetteFonts(root);
const DUREE = GIF_DU_SALUT.vues * GIF_DU_SALUT.ms;
const ids = Array.from({ length: 300 }, (_, i) => String(1_354_000_000_000_000_000n + BigInt(i) * 7_919_000_003n));

describe("l'ambiance et les mots", () => {
  it("seize ambiances, toutes tirées un jour, jamais deux arrivées de suite au même lieu", () => {
    expect(AMBIANCES).toHaveLength(16);
    const tirees = ids.map((id, i) => ambianceDe(id, ids.slice(Math.max(0, i - 40), i).reverse()));
    expect(new Set(tirees.map((a) => `${a.lieu}:${a.nuit}`)).size).toBe(16);
    tirees.slice(1).forEach((a, i) => expect(a.lieu).not.toBe(tirees[i]!.lieu));
  });
  it("des mots différents pour chaque Gaulois, d'autres à l'arrivée suivante, et tous s'écrivent", () => {
    const [a, b] = [motsDAccueil(ids[0]!, 5), motsDAccueil(ids[1]!, 5)];
    expect(new Set(a).size).toBe(5);
    expect(a).not.toEqual(b);
    expect(new Set(MOTS_D_ACCUEIL).size).toBe(MOTS_D_ACCUEIL.length);
    for (const mot of MOTS_D_ACCUEIL) for (const c of mot.replace(/\s/g, "")) expect(fonts.draws(c, "strong"), mot).toBe(true);
  });
});

describe("les panneaux et la ronde", () => {
  it("écrit les deux conseils en entier, dans leur panneau", () => {
    for (const tip of GENERAL_TIPS) {
      const { titre, lignes } = lignesDuPanneau(tip, fonts.width);
      expect(titre.text).toBe(tip.titre);
      expect(lignes.map((l) => l.text).join(" ")).toBe(tip.texte);
      expect(lignes.length).toBeLessThanOrEqual(2);
      expect(fonts.width(titre.text, "strong", titre.size)).toBeLessThanOrEqual(TEXTE_DU_PANNEAU.width);
      for (const l of lignes) expect(fonts.width(l.text, "body", l.size)).toBeLessThanOrEqual(TEXTE_DU_PANNEAU.width);
    }
    // La flèche vers le bouton, en bas à droite du premier panneau, ne passe sur aucun mot.
    const derniere = lignesDuPanneau(GENERAL_TIPS[0]!, fonts.width).lignes.at(-1)!;
    expect(TEXTE_DU_PANNEAU.x + fonts.width(derniere.text, "body", derniere.size)).toBeLessThanOrEqual(PANNEAU.width - 46 - 8);
    expect(PANNEAU.gauche + PANNEAU.width).toBeLessThan(PANNEAU.droite);
    expect(PANNEAU.gauche).toBe(GENERAL_WIDTH - PANNEAU.droite - PANNEAU.width);
  });
  it("chaque Gaulois a son tour, un seul à la fois, et la porte s'ouvre case par case", () => {
    const tours = Array.from({ length: GIF_DU_SALUT.vues }, (_, v) => quiSalue(v, GENERAL_GAULOIS_MAX)?.rang).filter((r) => r !== undefined);
    expect([0, 1, 2, 3, 4].map((r) => tours.filter((t) => t === r).length)).toEqual([5, 5, 5, 5, 5]);
    expect(quiSalue(0, 0)).toBeNull();
    for (let v = 0; v < GIF_DU_SALUT.vues; v++) expect(Math.abs(ouvertureDeLaPorte(v) - ouvertureDeLaPorte((v + 1) % GIF_DU_SALUT.vues))).toBeLessThanOrEqual(1);
    expect(axesDesGaulois(5)).toEqual([152, 376, 600, 824, 1048]);
  });
});

describe("les paysages sans navigateur", () => {
  it("chacun se dessine, de jour comme de nuit, et bouge", () => {
    for (const lieu of PAYSAGES) {
      const [jour, nuit] = [false, true].map((n) => paysageEnCases(root, lieu, { largeur: 240, hauteur: 176, nuit: n, boucle: DUREE }));
      const a = jour!(20_000);
      expect(a.length, lieu).toBe(240 * 176 * 4);
      for (let i = 3; i < a.length; i += 4) if (a[i] !== 255) throw new Error(`${lieu} : un trou dans le paysage`);
      expect(a.equals(jour!(21_500)), lieu).toBe(false);
      expect(a.equals(nuit!(20_000)), lieu).toBe(false);
    }
  }, 60_000);
  it("les passages remis en boucle existent toujours dans les paysages", () => {
    for (const [lieu, passage] of Object.entries(pourLaBoucle(DUREE))) expect(readFileSync(join(root, "public", "paysages", `${lieu}.js`), "utf8").split(passage[0]), lieu).toHaveLength(2);
  });
});

describe("le GIF", () => {
  const warrior = new WarriorAssets(root);
  const gaulois = ["Luern", "Catumar", "Divico", "Segomar", "Adiatun"].map((nom, i) => ({ nom, tenue: TENUE_DE_DEPART, familier: i === 1 ? null : FAMILIERS[i * 20]!.id }));
  it("trente vues en boucle à la taille de l'image fixe, sous un mégaoctet et demi", async () => {
    const photo = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 230, g: 160, b: 20 } } }).png().toBuffer();
    const gif = await renderSalutGif({ name: "Brennos", tips: GENERAL_TIPS, ambiance: { lieu: "p5-plaine", nuit: false }, gaulois, mots: motsDAccueil("1", 5) }, fonts, warrior, photo, root);
    const meta = await sharp(gif, { animated: true }).metadata();
    expect([meta.format, meta.width, meta.pageHeight, meta.pages, meta.loop]).toEqual(["gif", GENERAL_WIDTH, GENERAL_HEIGHT, GIF_DU_SALUT.vues, 0]);
    expect(new Set(meta.delay)).toEqual(new Set([GIF_DU_SALUT.ms]));
    expect(gif.length).toBeLessThan(1_500_000);
    expect(generalFilename(gif)).toBe("bienvenue-gaulois.gif");
  }, 60_000);
  it("se dessine aussi sans Gaulois, sans photo lisible, et laisse de côté une tenue ou un familier inconnus", async () => {
    const base = { name: "nx", tips: GENERAL_TIPS, ambiance: { lieu: "p1-camp", nuit: true } as const, mots: motsDAccueil("2", 5) };
    const [vide, bizarre] = await Promise.all([
      renderSalutGif({ ...base, gaulois: [] }, fonts, warrior, Buffer.from("pas une image"), root),
      renderSalutGif({ ...base, gaulois: [{ nom: String.fromCodePoint(0x1f409), tenue: TENUE_DE_DEPART, familier: null }, { nom: "Luern", tenue: TENUE_DE_DEPART, familier: "inconnu" }] }, fonts, warrior, null, root),
    ]);
    for (const gif of [vide, bizarre]) expect((await sharp(gif).metadata()).pages).toBe(GIF_DU_SALUT.vues);
  }, 60_000);
});
