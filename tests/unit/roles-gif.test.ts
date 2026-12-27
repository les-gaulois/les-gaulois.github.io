import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { GazetteFonts } from "../../src/lib/gazette-image";
import type { PremierDeLaVitrine } from "../../src/lib/premiers-vitrine";
import { PANEL_ROLES } from "../../src/lib/roles-discord";
import { altDuGif, axeDuRole, dessinerLePanneauDesRoles, ETENDARD, GIF_DES_ROLES, placerLesPremiers, SCENES, textesDeLEnTete, textesDeLEtendard } from "../../src/lib/roles-gif";
import { PANEL_ROLES as BOUTONS } from "../../supabase/functions/code-discord/index";

const SITE = "https://les-gaulois.github.io";
const fonts = new GazetteFonts(process.cwd());
const premier = (pseudo: string, arme: string, familier: string | null = null): PremierDeLaVitrine => ({ pseudo, tenue: { ...TENUE_DE_DEPART, arme }, familier });

describe("le panneau des rôles en GIF", () => {
  it("place les premiers selon leur arme : le son au rassemblement, la lame au tournoi, le bouclier au clan", () => {
    const noms = (l: PremierDeLaVitrine[]) => placerLesPremiers(l).map((p) => p?.pseudo ?? null);
    expect(noms([premier("A", "cornemuse"), premier("B", "carnyx"), premier("C", "epee"), premier("D", "bouclier-bois")])).toEqual(["B", "A", "C", "D"]);
    // Chacun a une place, une seule, quelle que soit son arme.
    expect([...noms([premier("A", "epee"), premier("B", "epee"), premier("C", "epee"), premier("D", "epee")])].sort()).toEqual(["A", "B", "C", "D"]);
    expect(noms([premier("A", "bouclier-bois")])).toEqual([null, null, null, "A"]);
    expect(noms([])).toEqual([null, null, null, null]);
  });

  it("garde chaque texte dans l'image, et ceux d'un étendard dans son étendard", () => {
    for (const t of textesDeLEnTete(SITE, fonts.width)) {
      const large = fonts.width(t.text, t.font, t.size);
      const gauche = t.anchor === "end" ? t.x - large : t.x;
      expect(gauche, t.text).toBeGreaterThanOrEqual(0);
      expect(gauche + large, t.text).toBeLessThanOrEqual(GIF_DES_ROLES.width);
    }
    PANEL_ROLES.forEach((role, i) => {
      const textes = textesDeLEtendard(i, ETENDARD.y, fonts.width);
      expect(textes[0]!.text).toBe(role.label);
      for (const t of textes) expect(fonts.width(t.text, t.font, t.size), t.text).toBeLessThanOrEqual(ETENDARD.width - 24);
    });
  });

  it("a un étendard par bouton, dans le même ordre, sans se toucher ni sortir de l'image", () => {
    expect(BOUTONS.map((b) => b.key)).toEqual(PANEL_ROLES.map((r) => r.key));
    expect(BOUTONS.map((b) => SCENES[b.key]!.icone)).toEqual(BOUTONS.map((b) => b.icone));
    const bords = PANEL_ROLES.map((_, i) => [axeDuRole(i) - ETENDARD.width / 2, axeDuRole(i) + ETENDARD.width / 2] as const);
    expect(bords[0]![0]).toBeGreaterThanOrEqual(0);
    expect(bords.at(-1)![1]).toBeLessThanOrEqual(GIF_DES_ROLES.width);
    for (let i = 1; i < bords.length; i++) expect(bords[i]![0]).toBeGreaterThan(bords[i - 1]![1]);
  });

  it("écrit en blanc sur des fonds assez sombres, au repos comme à son tour (WCAG AA)", () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const t of PANEL_ROLES.flatMap((_, i) => textesDeLEtendard(i, 0, fonts.width))) expect(t.color).toBe("#FFFFFF");
    for (const [cle, s] of Object.entries(SCENES)) for (const fond of [s.fond, s.clair]) expect(1.05 / (luminance(fond) + 0.05), `${cle} ${fond}`).toBeGreaterThanOrEqual(4.5);
  });

  it("se décrit avec les membres qu'on y voit, sans dépasser la limite de Discord", () => {
    expect(altDuGif([premier("Alix", "carnyx")], SITE)).toContain("les premiers de la vitrine : Alix.");
    expect(altDuGif([], SITE)).not.toContain("vitrine");
    expect(altDuGif(Array.from({ length: 4 }, () => premier("W".repeat(300), "epee")), SITE).length).toBeLessThanOrEqual(1024);
  });

  it("se dessine, avec des Gaulois sans nom s'il en manque : large, animé en boucle, et sous la limite que lit la fonction", { timeout: 180_000 }, async () => {
    const gif = await dessinerLePanneauDesRoles([premier("Alix", "epee", "phenix")], SITE, fonts, process.cwd());
    const m = await sharp(gif, { animated: true }).metadata();
    expect([m.format, m.width, m.pageHeight, m.pages, m.loop]).toEqual(["gif", GIF_DES_ROLES.width, GIF_DES_ROLES.height, GIF_DES_ROLES.parRole * PANEL_ROLES.length, 0]);
    expect(m.delay?.every((d) => d === GIF_DES_ROLES.ms)).toBe(true);
    expect(gif.length).toBeLessThan(3_000_000);
  });
});
