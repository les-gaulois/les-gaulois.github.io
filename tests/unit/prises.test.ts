import { describe, expect, it } from "vitest";
import { casesDuGaulois, changerObjet, couleursDeBase, GAULOIS_LARGEUR as L, OBJETS, TENUE_DE_DEPART, vignetteDeLObjet, type Tenue } from "../../supabase/functions/code-discord/gaulois";
import { MODELES } from "../../supabase/functions/code-discord/modeles/index";
import { armeTenue, MAIN, POING_SERRE, PRISES, SOL } from "../../supabase/functions/code-discord/prises";
import { poseDeMarche, sansArme } from "../../src/lib/village/poses";

const ARMES = Object.keys(OBJETS.arme).filter((id) => id !== "aucune");
const avec = (arme: string, tenue: Tenue = TENUE_DE_DEPART): Tenue => changerObjet(tenue, "arme", arme);
const tenue = (id: string) => armeTenue(OBJETS.arme[id]!.dessin!, PRISES[id]!);

/** Les rangées occupées d'un calque de 64 rangées. */
const rangees = (lignes: readonly string[]) => {
  const pleines = lignes.map((l, y) => (/[^.]/.test(l) ? y : -1)).filter((y) => y >= 0);
  return { haut: Math.min(...pleines), bas: Math.max(...pleines) };
};

/** Le nombre de cases pleines d'un dessin. */
const cases = (lignes: readonly string[]) => lignes.join("").replace(/\./g, "").length;

describe("la prise des armes", () => {
  it("donne une prise à chaque arme du catalogue, et à rien d'autre", () => {
    expect(ARMES.filter((id) => !PRISES[id])).toEqual([]);
    expect(Object.keys(PRISES).filter((id) => !ARMES.includes(id))).toEqual([]);
  });

  it("pose sur le sol les hampes et ce qui est posé, et rien ne passe sous le sol ni ne sort de la grille", () => {
    for (const id of ARMES) {
      const { calque } = tenue(id);
      expect(calque.lignes).toHaveLength(64);
      const { bas } = rangees(calque.lignes);
      if (PRISES[id]!.sol) expect(bas, id).toBe(SOL);
      else expect(bas, id).toBeLessThanOrEqual(SOL);
      // Rien de l'objet n'est perdu en le déplaçant : la main dessinée s'en va, le bois qu'elle cachait revient, et la
      // hampe s'allonge.
      const avant = OBJETS.arme[id]!.dessin!.lignes.join("").replace(/[sS.]/g, "").length;
      if (PRISES[id]!.sol === "hampe") expect(cases(calque.lignes), id).toBeGreaterThan(avant);
      else if (PRISES[id]!.main === "dessinee") expect(cases(calque.lignes), id).toBe(cases(OBJETS.arme[id]!.dessin!.lignes));
      else expect(calque.lignes.join("").replace(/[sS.]/g, "").length, id).toBeGreaterThanOrEqual(avant);
      expect(calque.lignes.join(""), id).not.toMatch(PRISES[id]!.main === "dessinee" ? /$^/ : /[sS]/);
    }
  });

  it("ne laisse aucun contour ouvert hors du poing, pas plus qu'au catalogue (là où la main cachait le manche)", () => {
    // Un trait de cases qui ne commence ou ne finit pas par le contour : une encoche, un bord perdu.
    const ouverts = (lignes: readonly string[], y0: number) =>
      lignes.reduce((n, l, dy) => {
        const y = y0 + dy;
        if (y >= POING_SERRE.haut && y <= POING_SERRE.bas) return n;
        return n + (l.match(/[^.]+/g) ?? []).filter((trait) => !trait.startsWith("k") || !trait.endsWith("k")).length;
      }, 0);
    for (const id of ARMES.filter((a) => PRISES[a]!.main !== "dessinee")) {
      const dessin = OBJETS.arme[id]!.dessin!;
      expect(ouverts(tenue(id).calque.lignes, 0), id).toBeLessThanOrEqual(ouverts(dessin.lignes, dessin.y));
    }
  });

  it("prolonge le bois d'une hampe jusqu'au sol, sans trou, son bout dessiné posé sur le sol", () => {
    for (const id of ARMES.filter((a) => PRISES[a]!.sol === "hampe")) {
      const { calque, manche } = tenue(id);
      expect(manche, id).not.toBeNull();
      for (let y = POING_SERRE.haut; y <= SOL - 2; y++) expect(calque.lignes[y]!.slice(manche!.gauche, manche!.droite + 1), `${id} rangée ${y}`).toMatch(/^k[^.]*k$/);
      const dessin = OBJETS.arme[id]!.dessin!;
      expect(calque.lignes[SOL], id).toBe(dessin.lignes.at(-1));
    }
  });

  it("serre le manche dans le poing : sur le Gaulois, la main passe devant le manche, qui ressort au-dessus ou dessous", () => {
    for (const id of ARMES.filter((a) => PRISES[a]!.main === "serre")) {
      const tenu = tenue(id);
      expect(tenu.main, id).toBe("serre");
      const { gauche, droite } = tenu.manche!;
      expect(droite - gauche + 1, id).toBeLessThanOrEqual(8);
      expect(gauche, id).toBeGreaterThanOrEqual(MAIN.droite - 3);
      // Sur le Gaulois dessiné, la rangée du milieu du poing est de la main d'un bord à l'autre du manche.
      const gaulois = casesDuGaulois(avec(id));
      const peau = new Set(["s", "S"].map((l) => couleursDeBase(TENUE_DE_DEPART)[l]));
      for (let x = MAIN.gauche + 1; x < droite; x++) expect(peau.has(gaulois[47 * L + x] ?? ""), `${id} colonne ${x}`).toBe(true);
      const ressort = [POING_SERRE.haut - 1, POING_SERRE.bas + 1].some((y) => /[^.]/.test(tenu.calque.lignes[y]!.slice(gauche, droite + 1)));
      expect(ressort, id).toBe(true);
    }
  });

  it("tient une lame juste sous sa garde : la garde touche le haut du poing", () => {
    for (const id of ARMES.filter((a) => PRISES[a]!.garde)) {
      const { calque, manche } = tenue(id);
      const garde = calque.lignes[POING_SERRE.haut]!.replace(/\./g, "").length;
      expect(garde, id).toBeGreaterThan(manche!.droite - manche!.gauche + 1);
    }
  });

  it("tient un bouclier par sa poignée du milieu : le milieu du bouclier est à hauteur de la main, qu'il cache", () => {
    for (const id of ARMES.filter((a) => PRISES[a]!.centre)) {
      const { calque, main } = tenue(id);
      const { haut, bas } = rangees(calque.lignes);
      expect(Math.abs((haut + bas) / 2 - 47), id).toBeLessThanOrEqual(1);
      expect(main, id).toBe("derriere");
    }
  });

  it("ne rapproche rien du visage : aucune arme ne couvre plus du visage qu'avant", () => {
    const visage = (lignes: readonly string[], y0: number) =>
      lignes.reduce((n, l, dy) => (y0 + dy >= 10 && y0 + dy <= 33 ? n + [...l.slice(0, 38)].filter((c) => c !== ".").length : n), 0);
    for (const id of ARMES) {
      const dessin = OBJETS.arme[id]!.dessin!;
      expect(visage(tenue(id).calque.lignes, 0), id).toBeLessThanOrEqual(visage(dessin.lignes, dessin.y));
    }
  });
});

describe("le Gaulois qui tient son arme", () => {
  it("garde le dessin du catalogue pour la case du vestiaire et pour l'arme seule du duel", () => {
    for (const id of ["lance", "epee", "bouclier-bois", "balai"]) {
      const dessin = OBJETS.arme[id]!.dessin!;
      const seule = casesDuGaulois(avec(id), { seulement: ["arme"] });
      dessin.lignes.forEach((ligne, dy) => {
        for (let x = 0; x < L; x++) expect(seule[(dessin.y + dy) * L + x] !== null, `${id} ${x},${dessin.y + dy}`).toBe(ligne[x] !== ".");
      });
      expect(vignetteDeLObjet("arme", id)!.hauteur).toBe(dessin.lignes.length);
    }
  });

  it("serre la lance avec un poing aux couleurs de sa main : la peau, celle d'un Gaulois unique, jamais une cape", () => {
    const poing = (t: Tenue) => [40, 41].map((x) => casesDuGaulois(t)[47 * L + x]);
    const humain = avec("lance");
    const peau = couleursDeBase(TENUE_DE_DEPART);
    expect(poing(humain)).toEqual([peau["s"], peau["S"]]);
    // Chaque Gaulois unique serre avec une couleur de sa propre main, dessinée sans haut ni arme : jamais la peau humaine.
    const nu = changerObjet(changerObjet(humain, "haut", "aucun"), "arme", "aucune");
    for (const m of MODELES) {
      const main = casesDuGaulois({ ...nu, modele: m.id });
      const sesCouleurs = new Set<string | null>();
      for (let y = MAIN.haut; y <= MAIN.bas; y++) for (let x = MAIN.gauche; x <= MAIN.droite; x++) sesCouleurs.add(main[y * L + x] ?? null);
      for (const c of poing({ ...humain, modele: m.id })) expect(sesCouleurs.has(c ?? null), m.id).toBe(true);
      expect(poing({ ...humain, modele: m.id }), m.id).not.toEqual(poing(humain));
    }
    // Une cape couvre la main : le poing sort de la cape, à la couleur de la peau.
    const cape = changerObjet(humain, "haut", "cape-capuche");
    expect(casesDuGaulois(changerObjet(cape, "arme", "aucune"))[46 * L + 35]).not.toBe(peau["s"]);
    expect(poing(cape)).toEqual(poing(humain));
  });

  it("lève la jambe sous l'arme qui marche avec lui : le bouclier, l'oie, le tambour restent entiers", () => {
    for (const id of ["bouclier-bronze", "bouclier-bois", "oie", "tambour", "arbalete", "balai"]) {
      const debout = casesDuGaulois(avec(id));
      const corps = casesDuGaulois(sansArme(avec(id)));
      for (const pied of ["gauche", "droite"] as const) {
        const pose = poseDeMarche(debout, pied, [], corps);
        debout.forEach((c, i) => {
          if (c !== corps[i]) expect(pose[i], `${id} ${pied} case ${i}`).toBe(c);
        });
        expect(pose, `${id} ${pied}`).not.toEqual(debout);
      }
    }
  });

  it("pose la main sur l'oie et la harpe, posées au sol à côté de lui", () => {
    for (const id of ["oie", "harpe-or"]) {
      const sans = casesDuGaulois(avec("aucune"));
      const avecObjet = casesDuGaulois(avec(id));
      for (let y = MAIN.haut; y <= MAIN.bas; y++) {
        for (let x = MAIN.gauche; x <= MAIN.droite; x++) if (sans[y * L + x]) expect(avecObjet[y * L + x], `${id} ${x},${y}`).toBe(sans[y * L + x]);
      }
    }
  });
});
