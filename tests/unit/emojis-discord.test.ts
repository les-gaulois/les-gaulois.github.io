import { describe, expect, it } from "vitest";
import { DISCORD_EMOJIS, EMOJIS_DES_BOOSTERS, EMOJIS_DES_ROLES, EMOJI_SIZE, emojiEntries, emojiSvg, roleSvg, tousLesEmojis, VIGNETTE_ICONES, VIGNETTE_SIZE, vignetteEntries, vignetteSvg } from "../../src/lib/emojis-discord";
import { ICONES_PARTIES, ICONE_DEMI, ICONE_PLEIN } from "../../src/lib/icones-parties";
import { PANEL_ROLES as SITE_PANEL_ROLES } from "../../src/lib/roles-discord";

const count = (svg: string, needle: string) => svg.split(needle).length - 1;

describe("les émojis et les vignettes que dessine le site", () => {
  it("un émoji par bouton du panneau et des tickets, chacun d'une icône du site, nommé comme Discord l'accepte", () => {
    const names = DISCORD_EMOJIS.map((e) => e.name);
    expect(new Set(names).size).toBe(names.length);
    for (const emoji of DISCORD_EMOJIS) {
      expect(emoji.name).toMatch(/^[a-z_]{2,32}$/);
      expect(ICONES_PARTIES[emoji.icone], emoji.name).toBeDefined();
    }
  });

  it("dessine chaque case de l'icône, en blanc, la demi-teinte à moitié transparente, dans 128 pixels", () => {
    for (const emoji of DISCORD_EMOJIS) {
      const svg = emojiSvg(emoji.icone);
      expect(svg).toContain(`width="${EMOJI_SIZE}" height="${EMOJI_SIZE}"`);
      // Autant de rectangles que de suites de cases ; chaque demi-teinte porte la transparence, et rien d'autre ne l'a.
      const lines = ICONES_PARTIES[emoji.icone];
      const runs = (shade: string) => lines.reduce((sum, line) => sum + (line.match(new RegExp(`[${shade === ICONE_PLEIN ? "#" : "+"}]+`, "g"))?.length ?? 0), 0);
      expect(count(svg, "<rect "), emoji.name).toBe(runs(ICONE_PLEIN) + runs(ICONE_DEMI));
      expect(count(svg, 'fill-opacity="0.55"'), emoji.name).toBe(runs(ICONE_DEMI));
      for (const [, x, w] of svg.matchAll(/<rect x="(\d+)" y="\d+" width="(\d+)"/g)) expect(Number(x) + Number(w)).toBeLessThanOrEqual(EMOJI_SIZE);
    }
  });

  it("dessine les quatre rôles en couleurs, cernés de sombre, sous des noms que Discord ne connaît pas encore", () => {
    expect(EMOJIS_DES_ROLES.map((e) => e.icone)).toEqual(SITE_PANEL_ROLES.map((role) => role.icone));
    for (const { name, icone } of EMOJIS_DES_ROLES) {
      // Un nom déjà déposé ne l'est jamais une seconde fois : les anciens, blancs, seraient gardés.
      expect(name).toBe(`gal_role_${icone}`);
      const couleurs = new Set([...roleSvg(icone).matchAll(/fill="(#[0-9A-F]{6})"/gi)].map((m) => m[1]));
      expect(couleurs.size, icone).toBeGreaterThanOrEqual(4);
      expect(couleurs.has("#1A0F1E"), icone).toBe(true);
    }
  });

  it("dessine les vignettes dans la case sombre des images, et donne leur adresse versionnée à l'index", () => {
    for (const icone of VIGNETTE_ICONES) expect(vignetteSvg(icone)).toContain(`width="${VIGNETTE_SIZE}"`);
    expect(emojiEntries().map((e) => e.name)).toEqual([...DISCORD_EMOJIS, ...EMOJIS_DES_BOOSTERS, ...EMOJIS_DES_ROLES].map((e) => e.name));
    expect(tousLesEmojis().at(-1)!.svg).toContain(`width="${EMOJI_SIZE}" height="${EMOJI_SIZE}"`);
    expect(new Set(tousLesEmojis().map((e) => e.name)).size).toBe(tousLesEmojis().length);
    for (const entry of emojiEntries()) expect(entry.image).toMatch(new RegExp(`^/commandes/emojis/${entry.name}\\.png\\?v=[0-9a-f]{12}$`));
    for (const entry of vignetteEntries()) expect(entry.image).toMatch(new RegExp(`^/commandes/vignettes/${entry.name}\\.png\\?v=[0-9a-f]{12}$`));
  });
});
