import { describe, expect, it } from "vitest";
import { OBJETS } from "../../supabase/functions/code-discord/gaulois";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index";
import { modeleParId } from "../../supabase/functions/code-discord/modeles/index";
import { INSPIRATIONS, inspirationDeLaChose, mentionDInspiration } from "../../src/lib/village/inspirations";
import { cleDeLObjet, cleDuFamilier, cleDuModele } from "../../src/lib/village/fonds-objets";

/** La chose qu'une clé de carte désigne, ou `null`. */
function choseDe(cle: string): { nom: string } | null {
  const [genre, a, b] = cle.split("/");
  if (genre === "objet" && a && b) return (OBJETS as Record<string, Record<string, { nom: string }>>)[a]?.[b] ?? null;
  if (genre === "familier" && a) return familierDe(a);
  if (genre === "modele" && a) return modeleParId(a);
  return null;
}

describe("les mentions « Inspiré de »", () => {
  it("désignent des choses qui existent, avec un texte court", () => {
    for (const [cle, texte] of Object.entries(INSPIRATIONS)) {
      expect(choseDe(cle), cle).not.toBeNull();
      expect(texte.trim(), cle).toBe(texte);
      expect([...texte].length, cle).toBeGreaterThan(1);
      expect([...texte].length, cle).toBeLessThanOrEqual(40);
    }
  });

  it("se lisent par la clé de la carte, et rien pour une idée du village", () => {
    expect(inspirationDeLaChose(cleDeLObjet("tete", "chapeau-paille"))).toBe("Luffy (One Piece)");
    expect(inspirationDeLaChose(cleDuFamilier("loup-gris"))).toBe("Le Petit Chaperon rouge");
    expect(inspirationDeLaChose(cleDuModele("squelette"))).toBe("L'Étrange Noël de M. Jack");
    expect(inspirationDeLaChose(cleDeLObjet("arme", "carnyx"))).toBeNull();
  });

  it("n'écrit jamais le nom d'un personnage, « Luffy (One Piece) », dans le nom de l'objet : seulement dans la mention", () => {
    for (const [cle, texte] of Object.entries(INSPIRATIONS)) {
      if (!/\(.*\)$/.test(texte)) continue;
      const personnage = texte.replace(/\s*\(.*\)$/, "").toLowerCase().replace(/^(le |la |les |l')/, "");
      expect(choseDe(cle)?.nom.toLowerCase().includes(personnage), `${cle} : « ${personnage} »`).toBe(false);
    }
  });

  it("se disent avec l'article contracté : du, des, de", () => {
    expect(mentionDInspiration(cleDeLObjet("tete", "chapeau-paille"))).toBe("Inspiré de Luffy (One Piece)");
    expect(mentionDInspiration(cleDeLObjet("arme", "cor-guerre"))).toBe("Inspiré du Seigneur des anneaux");
    expect(mentionDInspiration(cleDuFamilier("tortue-des-mares"))).toBe("Inspiré des Tortues Ninja");
    expect(mentionDInspiration(cleDeLObjet("tete", "couronne-givre"))).toBe("Inspiré de La Reine des neiges");
    expect(mentionDInspiration(cleDeLObjet("arme", "carnyx"))).toBeNull();
    for (const cle of Object.keys(INSPIRATIONS)) expect(mentionDInspiration(cle), cle).not.toMatch(/ de (Le|Les) /);
  });

  it("ne cite ni Astérix ni Tintin", () => {
    for (const texte of Object.values(INSPIRATIONS)) expect(texte.toLowerCase()).not.toMatch(/ast[ée]rix|ob[ée]lix|tintin|haddock|milou/);
  });
});
