import { describe, expect, it } from "vitest";
import { FAMILLES, PAGES, familleDe, famillesPour, pageDeLAdresse, permise, type PageId } from "../../src/components/direction/pages";

const TOUTES = Object.keys(PAGES) as PageId[];

describe("le plan de la Direction", () => {
  it("range chaque page dans une seule famille, sauf « À faire », qui a sa propre entrée", () => {
    const rangees = FAMILLES.flatMap((f) => f.pages);
    expect([...rangees].sort()).toEqual(TOUTES.filter((p) => p !== "afaire").sort());
    expect(familleDe("afaire")).toBeNull();
    expect(familleDe("sondages")?.id).toBe("publier");
  });

  it("ouvre les anciennes adresses à leur nouvelle place, et une adresse inconnue à « À faire »", () => {
    expect(pageDeLAdresse("#demandes")).toEqual({ page: "demandes", ouvrir: "" });
    expect(pageDeLAdresse("#annonces")).toEqual({ page: "envoyes", ouvrir: "site" });
    expect(pageDeLAdresse("#revient")).toEqual({ page: "village", ouvrir: "membres" });
    expect(pageDeLAdresse("#dons")).toEqual({ page: "reglages", ouvrir: "dons" });
    for (const h of ["", "#", "#alliance", "#toString", "#constructor"]) expect(pageDeLAdresse(h), h).toEqual({ page: "afaire", ouvrir: "" });
  });

  it("ne montre à un officier ni le journal, ni les images, ni les salons du robot", () => {
    const pages = (rang: number) => famillesPour(rang).flatMap((f) => f.pages);
    expect(TOUTES.filter((p) => !permise(p, 2))).toEqual(["journal", "images", "salons"]);
    expect(pages(2)).not.toContain("salons");
    expect(famillesPour(2).map((f) => f.id)).not.toContain("robot");
    expect(pages(3)).toHaveLength(TOUTES.length - 1);
    expect(pages(1)).toEqual([]);
  });
});
