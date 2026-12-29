import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GROUPES, morceauxGras } from "../../src/lib/guide";
import { ICONES_PARTIES } from "../../src/lib/icones-parties";

describe("les chapitres du guide du clan", () => {
  const fichiers = readdirSync("content/guide-clan").filter((f) => f.endsWith(".md"));
  const enTete = (fichier: string) => readFileSync(`content/guide-clan/${fichier}`, "utf8").split(/^---\r?$/m)[1] ?? "";
  const champ = (fichier: string, nom: string) => enTete(fichier).match(new RegExp(`^${nom}: "?([^"\\r\\n]+)"?\\r?$`, "m"))?.[1];

  it("ont chacun un numéro à leur place, un nom court, un groupe et une icône qui existent", () => {
    expect(fichiers.length).toBeGreaterThan(0);
    const groupes: string[] = GROUPES.map((g) => g.id);
    fichiers.sort().forEach((fichier, i) => {
      expect(Number(champ(fichier, "order")), fichier).toBe(i + 1);
      expect(champ(fichier, "court"), fichier).toBeTruthy();
      expect(groupes, fichier).toContain(champ(fichier, "groupe"));
      expect(Object.keys(ICONES_PARTIES), fichier).toContain(champ(fichier, "icone"));
    });
  });

  it("se suivent groupe par groupe : le sommaire ne mélange pas leurs numéros", () => {
    const ordre = fichiers.sort().map((fichier) => GROUPES.findIndex((g) => g.id === champ(fichier, "groupe")));
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
  });
});

describe("morceauxGras", () => {
  it("marque ce qui est entre deux paires d'astérisques", () => {
    expect(morceauxGras("**Tuile :** une case.")).toEqual([
      { texte: "Tuile :", gras: true },
      { texte: " une case.", gras: false },
    ]);
    expect(morceauxGras("entre **35 % et 42 %** de la capacité")).toEqual([
      { texte: "entre ", gras: false },
      { texte: "35 % et 42 %", gras: true },
      { texte: " de la capacité", gras: false },
    ]);
  });
  it("rend une phrase sans gras telle quelle, et rien pour une phrase vide", () => {
    expect(morceauxGras("Une phrase simple.")).toEqual([{ texte: "Une phrase simple.", gras: false }]);
    expect(morceauxGras("")).toEqual([]);
  });
  it("n'interprète rien d'autre : une balise reste du texte", () => {
    expect(morceauxGras("<b>non</b> et *une* étoile")).toEqual([{ texte: "<b>non</b> et *une* étoile", gras: false }]);
  });
});
