import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gardesDesPortes, LIEN_DISCORD, LIENS_DE_L_EN_TETE, PORTES } from "../../src/lib/menu";

describe("le menu du site", () => {
  const liens = [...LIENS_DE_L_EN_TETE, ...PORTES.flatMap((p) => p.pages)].map((l) => l.href);

  it("ne mène qu'à des pages qui existent, et chaque porte a son décor", () => {
    for (const href of liens.filter((h) => h !== LIEN_DISCORD)) expect(existsSync(`src/pages${href === "/" ? "/index" : href}.astro`), href).toBe(true);
    for (const porte of PORTES) expect(existsSync(`public/menu/${porte.decor}`), porte.decor).toBe(true);
  });

  it("ne montre jamais deux fois la même page dans les portes", () => {
    const pages = PORTES.flatMap((p) => p.pages.map((l) => l.href));
    expect(new Set(pages).size).toBe(pages.length);
  });

  it("place trois Gaulois par porte sans répéter personne, même quand il en manque", () => {
    expect(gardesDesPortes([1, 2, 3, 4, 5])).toEqual([[1, 2, 3], [4, 5], []]);
  });
});
