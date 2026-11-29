import { describe, expect, it } from "vitest";
import { Artillerie, BOMBES_NOTEES, bombesLancees } from "../../scripts/rejeu-openfront/artillerie";
import { BOMBES } from "../../src/lib/rejeu/journal-ecran";

/** Une unité telle que le moteur d'OpenFront la donne : ses méthodes, et son état qui reste une fois retirée du jeu. */
interface FausseUnite {
  numero: number;
  genre: string;
  lanceur: number;
  cible: number;
  active: boolean;
  arrivee: boolean;
}

/**
 * Une fausse partie de 10 cases sur 10, avec ce que le moteur d'OpenFront offre au rejeu : les joueurs 1 et 2 de l'équipe A
 * (1 lance les bombes), 3 et 4 de l'équipe B. Rien du vrai moteur : seulement la forme de ses réponses.
 */
function partie() {
  const L = 10;
  const proprio = new Uint16Array(L * L);
  const unites: FausseUnite[] = [];
  const equipes = new Map([
    [1, "A"],
    [2, "A"],
    [3, "B"],
    [4, "B"],
  ]);
  const enObjet = (u: FausseUnite) => ({
    id: () => u.numero,
    type: () => u.genre,
    isActive: () => u.active,
    reachedTarget: () => u.arrivee,
    targetTile: () => u.cible,
    tile: () => u.cible,
    owner: () => ({ smallID: () => u.lanceur }),
  });
  const objets = new Map<FausseUnite, ReturnType<typeof enObjet>>();
  const jeu = {
    width: () => L,
    height: () => L,
    ref: (x: number, y: number) => y * L + x,
    x: (r: number) => r % L,
    y: (r: number) => Math.floor(r / L),
    ownerID: (r: number) => proprio[r]!,
    playerBySmallID: (n: number) => ({ team: () => equipes.get(n) ?? null }),
    config: () => ({ nukeMagnitudes: (type: string) => ({ inner: 1, outer: type === "Hydrogen Bomb" ? 4 : 2 }) }),
    // Chaque joueur ne donne que ses unités encore là ; le même objet d'une étape à l'autre.
    allPlayers: () =>
      [1, 2, 3, 4].map((n) => ({
        smallID: () => n,
        clientID: () => `c${n}`,
        units: () =>
          unites
            .filter((u) => u.active && u.lanceur === n)
            .map((u) => {
              if (!objets.has(u)) objets.set(u, enObjet(u));
              return objets.get(u)!;
            }),
      })),
  };
  // Le joueur 3 tient les rangées 0 à 6, son coéquipier 4 la rangée 7, le coéquipier 2 du lanceur la rangée 8.
  for (let r = 0; r < L * L; r++) proprio[r] = r < 70 ? 3 : r < 80 ? 4 : r < 90 ? 2 : 0;
  const lancer = (o: Partial<FausseUnite>): FausseUnite => {
    const u = { numero: unites.length + 1, genre: "Atom Bomb", lanceur: 1, cible: jeu.ref(5, 5), active: true, arrivee: false, ...o };
    unites.push(u);
    return u;
  };
  /** Une étape : les cases changent, puis le moteur annonce les cases changées. */
  const etape = (changes: [number, number][], format: "paires" | "64" = "paires") => {
    for (const [r, o] of changes) proprio[r] = o;
    const packedTileUpdates =
      format === "paires" ? Uint32Array.from(changes.flatMap(([r, o]) => [r, o])) : BigUint64Array.from(changes.map(([r, o]) => (BigInt(r) << 16n) | BigInt(o)));
    return { updates: { 1: [] }, packedTileUpdates };
  };
  const exploser = (u: FausseUnite) => Object.assign(u, { active: false, arrivee: true });
  return { jeu, proprio, etape, lancer, exploser, ref: jeu.ref };
}
/** La fiche de la partie, telle que le jeu l'écrit : les bombes arrivées dans la deuxième case, en texte. */
const fiche = (arrivees: Record<string, Record<string, string[]>>) => ({ info: { players: Object.entries(arrivees).map(([clientID, bombs]) => ({ clientID, stats: { bombs } })) } });

describe("les cases ennemies détruites par les bombes, au rejeu", () => {
  it("compte, dans le rayon d'une bombe arrivée, les cases ennemies rendues à personne : ni celles d'un coéquipier, ni une prise", () => {
    const p = partie();
    p.proprio[p.ref(5, 6)] = 2;
    const a = new Artillerie(p.jeu);
    const bombe = p.lancer({});
    // Une bombe abattue par un SAM disparaît sans arriver.
    const abattue = p.lancer({ cible: p.ref(0, 8) });
    a.noter(p.etape([]));
    // La bombe de 1 tombe en (5, 5), rayon 2 : 4 cases de 3, 1 de 4 (rangée 7), 1 du coéquipier 2 ; une case de 3 hors du
    // rayon est rendue à la même étape ; et 1 prend une case de 3.
    p.exploser(bombe);
    const rendues: [number, number][] = [p.ref(5, 5), p.ref(4, 5), p.ref(5, 4), p.ref(6, 6), p.ref(5, 7), p.ref(5, 6), p.ref(9, 0)].map((r) => [r, 0]);
    a.noter(p.etape([...rendues, [p.ref(0, 0), 1]]));
    abattue.active = false;
    a.noter(p.etape([[p.ref(0, 8), 0]]));
    a.noter(p.etape([]));
    expect(a.resultat(fiche({ c1: { abomb: ["2", "1", "1"] } }))).toEqual([[1, 5]]);
  });

  it("lit aussi l'ancienne forme des cases changées, et donne une case à la bombe la plus proche", () => {
    const p = partie();
    const a = new Artillerie(p.jeu);
    const bombe1 = p.lancer({});
    const bombe3 = p.lancer({ lanceur: 3, genre: "Hydrogen Bomb", cible: p.ref(1, 8) });
    a.noter(p.etape([], "64"));
    // La bombe de 3, en (1, 8), détruit 2 cases de 2 ; celle de 1, en (5, 5), 1 case de 3.
    p.exploser(bombe1);
    p.exploser(bombe3);
    a.noter(p.etape([[p.ref(1, 8), 0], [p.ref(2, 8), 0], [p.ref(5, 6), 0]], "64"));
    expect(a.resultat(fiche({ c1: { abomb: ["1", "1"] }, c3: { hbomb: ["1", "1"] } }))).toEqual([
      [1, 1],
      [3, 2],
    ]);
  });

  it("compte chaque ogive de MIRV qui arrive", () => {
    const p = partie();
    const a = new Artillerie(p.jeu);
    const ogives = [p.ref(2, 2), p.ref(7, 2)].map((cible) => p.lancer({ genre: "MIRV Warhead", cible }));
    a.noter(p.etape([]));
    ogives.forEach(p.exploser);
    a.noter(p.etape([[p.ref(2, 2), 0], [p.ref(7, 3), 0]]));
    expect(a.resultat(fiche({ c1: { mirv: ["1", "1"], mirvw: ["2", "2"] } }))).toEqual([[1, 2]]);
  });

  it("ne donne rien quand le compte ne se vérifie pas : explosions qui ne sont pas celles de la fiche, ou case changée sans annonce", () => {
    const p = partie();
    const a = new Artillerie(p.jeu);
    const bombe = p.lancer({});
    a.noter(p.etape([]));
    p.exploser(bombe);
    a.noter(p.etape([[p.ref(5, 5), 0]]));
    expect(a.resultat(fiche({ c1: { abomb: ["1", "1"] } }))).toEqual([[1, 1]]);
    // La fiche compte une ogive de MIRV arrivée de plus que le rejeu.
    expect(a.resultat(fiche({ c1: { abomb: ["1", "1"], mirvw: ["1", "1"] } }))).toBeUndefined();
    // Une case changée que le moteur n'a pas annoncée : les propriétaires suivis ne sont plus les siens.
    p.proprio[p.ref(9, 9)] = 4;
    expect(a.resultat(fiche({ c1: { abomb: ["1", "1"] } }))).toBeUndefined();
  });

  it("ne donne rien d'un moteur qui annonce ses cases autrement, ou sans rayon pour ses bombes", () => {
    const p = partie();
    const a = new Artillerie(p.jeu);
    a.noter({ updates: {}, packedTileUpdates: [1, 2] });
    expect(a.resultat(fiche({}))).toBeUndefined();
    const q = partie();
    const b = new Artillerie({ ...q.jeu, config: () => ({}) });
    const bombe = q.lancer({});
    b.noter(q.etape([]));
    q.exploser(bombe);
    b.noter(q.etape([[q.ref(5, 5), 0]]));
    expect(b.resultat(fiche({ c1: { abomb: ["1", "1"] } }))).toBeUndefined();
  });

  it("sans bombe : un compte vide, vérifié, qui n'est pas « pas de données »", () => {
    const p = partie();
    const a = new Artillerie(p.jeu);
    a.noter(p.etape([[p.ref(0, 0), 1]]));
    expect(a.resultat(fiche({ c1: {} }))).toEqual([]);
  });
});

describe("les bombes lancées, notées au journal d'après l'état du jeu", () => {
  it("note chaque bombe une fois, au lancement, avec le joueur qui tient la case visée ; pas les ogives d'une MIRV", () => {
    const p = partie();
    const vues = new Set<number>();
    p.lancer({});
    p.lancer({ lanceur: 3, genre: "Hydrogen Bomb", cible: p.ref(5, 8) });
    p.lancer({ genre: "MIRV", cible: p.ref(0, 9) });
    p.lancer({ genre: "MIRV Warhead" });
    // Dans une même étape, joueur par joueur, comme le moteur range ses unités.
    expect(bombesLancees(p.jeu, vues)).toEqual([
      { lanceur: 1, cible: 3, genre: 0 },
      // La case visée n'est à personne.
      { lanceur: 1, cible: 0, genre: 2 },
      { lanceur: 3, cible: 2, genre: 1 },
    ]);
    // Encore en vol à l'étape suivante : déjà notées.
    expect(bombesLancees(p.jeu, vues)).toEqual([]);
    p.lancer({ cible: p.ref(2, 7) });
    expect(bombesLancees(p.jeu, vues)).toEqual([{ lanceur: 1, cible: 4, genre: 0 }]);
  });

  it("garde l'ordre des bombes du journal du site", () => {
    expect(BOMBES_NOTEES).toHaveLength(BOMBES.length);
    expect(BOMBES_NOTEES[0]).toBe("Atom Bomb");
    expect(BOMBES[0]).toBe("une bombe atomique");
    expect(BOMBES_NOTEES[2]).toBe("MIRV");
    expect(BOMBES[2]).toBe("une MIRV");
  });
});
