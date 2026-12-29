import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POSTE } from "../../src/lib/guide-clan";

const chapitre = (fichier: string) => readFileSync(`content/guide-clan/${fichier}`, "utf8").replaceAll(String.fromCharCode(0xa0), " ");

describe("des mots, pas des signes", () => {
  it("aucun chapitre n'écrit le signe de division : une division se lit « divisé par » (demande du pilote, 14 novembre 2026)", () => {
    for (const fichier of readdirSync("content/guide-clan")) expect(chapitre(fichier), fichier).not.toContain(String.fromCharCode(0xf7));
  });
});

describe("le poste de défense", () => {
  it("a la portée et les multiplicateurs de l'aide-mémoire", () => {
    const ligne = chapitre("10-memo-combat.md").split(/\r?\n/).find((l) => l.startsWith("| Poste"));
    expect(ligne).toContain(`portée ${POSTE.portee}, pertes ×${POSTE.pertes}, coût de vitesse ×${POSTE.vitesse}`);
  });
});
