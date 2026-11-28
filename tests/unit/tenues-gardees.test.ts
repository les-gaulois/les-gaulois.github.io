import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OBJETS } from "../../src/lib/gaulois";
import { joursAvantLeTirage, motsAvantLeTirage } from "../../src/lib/village/loterie";
import { collectionDuRayon, motsDeLaCollection } from "../../src/lib/village/vestiaire-rayons";

// La collection d'un rayon et les jours avant le tirage : ce que l'écran lit et compte.

const MIGRATION = readFileSync("supabase/migrations/20261117000300_tenues_gardees.sql", "utf8");

// Les tenues gardées n'ont plus d'écran depuis le 28 novembre 2026 ; leurs fonctions restent au serveur, fermées aux visiteurs.
describe("les tenues gardées, au serveur", () => {
  it("n'ouvre ses fonctions qu'aux comptes connectés", () => {
    for (const fonction of ["public.get_mes_tenues()", "public.garder_tenue(integer, jsonb)"]) {
      expect(MIGRATION).toContain(`revoke all on function ${fonction} from public, anon, authenticated;`);
      expect(MIGRATION).toContain(`grant execute on function ${fonction} to authenticated;`);
    }
    expect(MIGRATION).toContain("revoke all on table internal.gaulois_tenues from public, anon, authenticated;");
    // Elle ne fait qu'ajouter.
    expect(MIGRATION).not.toMatch(/\b(drop|truncate|delete from)\b/i);
  });
});

describe("la collection d'un rayon", () => {
  const payants = Object.entries(OBJETS.tete).filter(([, o]) => !o.gratuit && o.rarete);

  it("compte les objets payants possédés sur ceux qui existent", () => {
    const [premier, deuxieme] = payants;
    const miens = new Set([premier?.[0], deuxieme?.[0]]);
    expect(collectionDuRayon("tete", (id) => (miens.has(id) ? 2 : 0))).toEqual({ possedes: 2, existants: payants.length });
    expect(collectionDuRayon("tete", () => 0)).toEqual({ possedes: 0, existants: payants.length });
  });

  it("ne compte pas les objets gratuits, que tout le monde a", () => {
    const gratuits = Object.entries(OBJETS.tete).filter(([, o]) => o.gratuit).map(([id]) => id);
    expect(gratuits.length).toBeGreaterThan(0);
    expect(collectionDuRayon("tete", (id) => (gratuits.includes(id) ? 1 : 0)).possedes).toBe(0);
  });

  it("s'écrit en mots, et ne dit rien d'un rayon sans objet payant", () => {
    expect(motsDeLaCollection({ possedes: 12, existants: 62 })).toBe("12 sur 62");
    expect(motsDeLaCollection({ possedes: 0, existants: 0 })).toBeNull();
  });
});

describe("les jours avant le tirage du mardi à 21 h 30, heure de Paris", () => {
  it("compte de mercredi à lundi", () => {
    expect(joursAvantLeTirage(new Date("2026-11-18T10:00:00Z"))).toBe(6); // mercredi
    expect(joursAvantLeTirage(new Date("2026-11-21T22:00:00Z"))).toBe(3); // samedi soir
    expect(joursAvantLeTirage(new Date("2026-11-22T12:00:00Z"))).toBe(2); // dimanche
    expect(joursAvantLeTirage(new Date("2026-11-23T12:00:00Z"))).toBe(1); // lundi
  });

  it("vaut zéro le mardi avant le tirage, sept après", () => {
    expect(joursAvantLeTirage(new Date("2026-11-17T08:00:00Z"))).toBe(0);
    // 21 h 29 à Paris, en hiver : 20 h 29 UTC.
    expect(joursAvantLeTirage(new Date("2026-11-17T20:29:00Z"))).toBe(0);
    expect(joursAvantLeTirage(new Date("2026-11-17T20:30:00Z"))).toBe(7);
  });

  it("suit l'heure de Paris, pas celle de l'appareil", () => {
    // Lundi 23 h 30 UTC : déjà mardi 0 h 30 à Paris.
    expect(joursAvantLeTirage(new Date("2026-11-23T23:30:00Z"))).toBe(0);
    // En été, 21 h 30 à Paris tombe à 19 h 30 UTC.
    expect(joursAvantLeTirage(new Date("2026-07-07T19:29:00Z"))).toBe(0);
    expect(joursAvantLeTirage(new Date("2026-07-07T19:30:00Z"))).toBe(7);
  });

  it("s'écrit en mots", () => {
    expect(motsAvantLeTirage(0)).toBe("ce soir");
    expect(motsAvantLeTirage(1)).toBe("demain");
    expect(motsAvantLeTirage(6)).toBe("6 jours");
  });
});
