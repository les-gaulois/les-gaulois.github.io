import { describe, expect, it } from "vitest";
import { estAffichable, nomsDesAutres } from "../../src/lib/pseudos-affichables";

describe("les pseudos des autres joueurs sur le GIF d'une victoire", () => {
  it("laisse passer des pseudos ordinaires, même s'ils contiennent un bout de mot refusé", () => {
    for (const nom of ["AnonThistle9", "T0M", "boihOle", "Zombie Nation", "Montenegro", "Nigeria", "Unique", "Reputation", "Computer", "Classic", "Cocktail", "Abricot", "Therapist", "Tourniquet", "Essex", "Hoferj", "FantasticKraken.596j", "Анатолий", "Nazim", "Adolfo", "Scunthorpe", "Shiitake", "Mr. Tv"]) expect(estAffichable(nom), nom).toBe(true);
  });
  it("refuse les injures et les codes de haine, aussi déguisés", () => {
    for (const nom of ["Hitler", "h1tl3r", "H i t l e r", "H.I.T.L.E.R", "hltler", "Hîtler", "xXnaziXx", "1488", "14/88", "Kev88", "SS", "KKK", "n1gger", "niiiigger", "FUCK you", "fuuuuck", "f.u.c.k", "SexyBoy", "BigCock", "fdp", "enculé", "пидор", "hіtler", "希特勒", "pédé", "gouine", "bamboula", "negresse", "gazlesjuifs", "6MWE", "IRapeKids", "pedobear", "suckmydick", "ta gueule", "bullshit", "fvck", "f*ck", "n*gger", "1 4 8 8", "twitch.tv/x", "www.site.com", "Nazim nazi"]) expect(estAffichable(nom), nom).toBe(false);
  });
  it("garde le tag officiel seul quand le pseudo ne passe pas, jamais un tag libre ni le nôtre sur un inconnu", () => {
    const joueur = (clientID: string, clanTag: string | null, username: string) => ({ clientID, clanTag, username });
    const fiche = { info: { players: [joueur("a", "UN", "[UN] aloha"), joueur("b", "UN", "Hitler"), joueur("c", "SS", "[SS] Paul"), joueur("d", null, "1488"), joueur("e", "GAL", "[GAL] Faux"), joueur("f", "GAL", "Vrai"), joueur("g", null, ""), joueur("h", null, "🔥🔥"), joueur("i", null, "🔥Léo")] } };
    expect([...nomsDesAutres(fiche, new Set(["f"]), ["UN", "GAL"], "GAL", (n) => n)]).toEqual([["a", "[UN] aloha"], ["b", "[UN]"], ["c", "Paul"], ["e", "Faux"], ["i", "Léo"]]);
    expect(nomsDesAutres({ info: {} }, new Set(), [], "GAL", (n) => n).size).toBe(0);
  });
});
